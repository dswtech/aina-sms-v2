# Desain: Tanggal kejadian SPK/DO dan Koreksi DO oleh Supervisor

Status: disetujui pemilik, 28 Desember 2026. Mengubah PIP-01, PIP-07, dan [ADR 013](../../agents/adr/ADR-013-admin-do-correction.md).

## Tujuan

Sales sering telat input: SPK atau DO sudah terjadi beberapa hari sebelumnya, tetapi tercatat pada tanggal form disimpan. Tanggal yang tercatat harus tanggal kejadian. Supervisor juga perlu memperbaiki data DO Sales-nya tanpa menunggu Admin.

Gagal bila: angka bulan lalu berubah karena tanggal mundur, atau SPK yang dimundurkan tidak terhitung di capaian.

## Keputusan pemilik

- Isian tanggal hanya untuk SPK dan DO, bukan Prospect atau Hot Prospect.
- Tanggal tidak boleh sebelum tanggal proses sebelumnya.
- Tanggal tidak boleh di bulan sebelumnya.
- Supervisor mendapat akses Koreksi DO, hanya untuk transaksi Sales-nya sendiri.
- Tanggal tahap yang sudah ada menjadi tanggal kejadian, ditambah satu kolom waktu input.

## Pendekatan

1. **`stage_histories.created_at` menjadi tanggal kejadian, kolom baru menyimpan waktu input (dipilih).** Semua laporan sudah membaca `created_at`, jadi langsung ikut benar. Perlu satu migration.
2. Kolom baru untuk tanggal kejadian. Arti data lama tetap, tetapi semua laporan harus diubah dan yang terlewat membuat angka tidak cocok.
3. Seperti 1, waktu input hanya di audit. Tanpa migration, tetapi riwayat harus menggabungkan dua sumber.

## Tanggal SPK dan DO

```
Tahap baru    [▲ DO            ▾]
Tanggal DO    [28/12/2026       ]
              Paling awal 22 Des 2026, tanggal SPK.
```

- Tampil hanya saat tahap tujuan SPK atau DO. Terisi hari ini.
- Paling awal: yang lebih akhir antara tanggal 1 bulan berjalan dan tanggal masuk tahap saat ini (Hot Prospect untuk SPK, SPK untuk DO). Paling akhir: hari ini. Semuanya kalender Asia/Jakarta; hari yang sama boleh.
- Server memeriksa ulang batas ini di dalam kunci baris. Tanggal di luar batas ditolak dengan pesan yang menyebut batasnya, tanpa mengubah apa pun.
- Pengisi adalah siapa pun yang sekarang boleh mencatat tahap itu. Hak akses mencatat tahap tidak berubah.
- Setelah Batalkan DO, batas awal DO berikutnya tetap tanggal SPK, bukan tanggal pembatalan.
- Transaksi lama tanpa riwayat tahap memakai tanggal transaksi dibuat sebagai batas awal.

Yang mengikuti tanggal kejadian: realisasi, target, poin, evaluasi kategori, capaian per tahap, laporan, "Tanggal Progress", dan umur di tahap. Yang tetap mengikuti waktu input: aktivitas terakhir (stagnan), penutupan coaching, dan notifikasi.

Riwayat menampilkan tanggal kejadian. Bila hari input berbeda, ditambah baris "Diinput 28 Des 2026".

## Koreksi DO oleh Supervisor

- Kolom, alasan wajib, batas bulan (berjalan dan satu bulan sebelumnya), dan pencatatan riwayat sama dengan Admin.
- Cakupan "Sales sendiri" memakai aturan akses yang ada (`visibleTo`): Sales yang saat ini aktif di tim Supervisor. Sales yang sudah pindah tim tidak termasuk.
- Batalkan DO tetap hanya Admin.

## Konsekuensi

- DO 31 Desember yang baru diinput 2 Januari masuk Januari.
- Bila Hot Prospect baru dicatat hari ini, SPK juga paling awal hari ini.
- Angka hari-hari sebelumnya dalam bulan berjalan masih bisa bertambah.
- Setelah DO dibatalkan lalu dicatat ulang dengan tanggal mundur, riwayat dapat menampilkan DO baru di bawah pembatalannya, karena urutannya mengikuti tanggal kejadian.

## Tidak masuk

- Mengubah tanggal SPK/DO yang sudah tersimpan. DO yang salah tanggal dibatalkan Admin di bulan yang sama, lalu dicatat ulang.
- Isian tanggal untuk tahap lain, Lost, atau tanggal Lead.
- Perubahan data lama.

## Untuk pembangun

- Migration: kolom nullable `stage_histories.recorded_at`. Baris baru dari `transitionTo` selalu mengisinya; kosong berarti sama dengan `created_at`. Seeder development mendapat contoh SPK/DO yang telat diinput.
- Aturan berada di `DealTransaction::transitionTo`. Batas awal dibaca dari baris riwayat terbaru yang masuk ke tahap saat ini dan bukan baris pembatalan.
- Hari ini disimpan dengan jam sekarang. Tanggal mundur disimpan pukul 12.00 Asia/Jakarta, atau jam proses sebelumnya bila itu lebih akhir, supaya urutan tahap tidak terbalik dan SPK tidak gugur di `effectiveFor`.
- `cancelDo` membuka coaching dengan mencocokkan `coaching_closed_at` dan `created_at` DO. Pencocokan harus pindah ke waktu input.
- `correctDo` di `DealTransactionPolicy` menambah Supervisor. Form Koreksi DO sudah mengikuti `can_correct_do`. Untuk Supervisor, `do_event_id` di detail sudah dikirim lewat izin itu.
- Tanpa isian tanggal, server memakai waktu sekarang seperti saat ini.

## Pengujian

- Batas: hari proses sebelumnya, sehari sebelumnya, tanggal 1, akhir bulan lalu, besok, dan pergantian hari Jakarta.
- Proses sebelumnya di bulan lalu: batas awal menjadi tanggal 1.
- SPK dan DO mundur, termasuk di hari yang sama dengan proses sebelumnya, terhitung di capaian, realisasi, dan poin pada tanggal kejadian.
- Batalkan DO bertanggal mundur membuka kembali coaching; DO ulang boleh mundur sampai tanggal SPK.
- Transaksi yang baru dicatat mundur tidak menjadi stagnan.
- Koreksi DO: Supervisor untuk Sales timnya boleh; tim lain, dealer lain, Sales, dan Branch Manager ditolak.
- Riwayat menampilkan waktu input hanya bila harinya berbeda.

## Dokumen

Ubah PIP-01 dan PIP-07 di PRD, tambah ADR 014 untuk arti `created_at` dan akses Supervisor, serta perbarui manual Sales dan Supervisor.

## Keputusan pembangun

Bagian Tidak masuk, yang tetap mengikuti waktu input, baris "Diinput", batas awal setelah pembatalan, dan batas bulan Koreksi DO untuk Supervisor adalah usulan pembangun. Boleh dikoreksi.
