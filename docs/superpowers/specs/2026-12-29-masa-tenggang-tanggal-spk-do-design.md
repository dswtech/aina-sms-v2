# Desain: Masa tenggang tanggal SPK dan DO

Status: menunggu persetujuan pemilik, 29 Desember 2026. Akan mengubah PIP-01, PIP-07, PNT-08, dan [ADR 015](../../agents/adr/ADR-015-stage-date-correction.md).

## Tujuan

Sales kadang baru menginput DO tanggal 31 pada tanggal 1. Bulan lalu sudah terkunci, sehingga DO itu tercatat tanggal 1 dan masuk angka bulan yang salah.

Gagal bila: bulan lalu masih berubah setelah tanggal 5, atau rekomendasi kategori keluar dari angka yang belum final.

## Keputusan pemilik

- Tanggal SPK dan DO bulan sebelumnya boleh diisi dan dikoreksi sampai tanggal 5 bulan berikutnya.
- Rekomendasi kategori Sales menunggu tanggal 6.

## Pendekatan

1. **Masa tenggang tetap sampai tanggal 5, rekomendasi menunggu tanggal 6 (dipilih).** Terkunci sendiri dan laporan tetap memakai bulan kalender. Rekomendasi keluar lima hari lebih lambat.
2. Masa tenggang yang sama, rekomendasi tetap tanggal 1. Sedikit lebih kecil, tetapi Admin dapat menyetujui perubahan kategori yang lalu keliru karena DO susulan.
3. Closing bulanan dengan tombol. Perlu layar dan hak akses baru, dan bisa terlupa.

## Aturan

- Tanggal 1–5 (sampai 23.59 Asia/Jakarta), batas awal adalah tanggal 1 bulan sebelumnya. Mulai tanggal 6, tanggal 1 bulan berjalan.
- Berlaku untuk: mencatat SPK dan DO, koreksi tanggal SPK dan DO (tanggal lama dan baru), serta Batalkan DO.
- Isian tanggal tetap terisi hari ini. Batas urutan tahap, tanggal lead dibuat, dan hari ini tidak berubah. Hak akses tidak berubah.
- Realisasi, target, poin, dan laporan mengikuti tanggal kejadian seperti sekarang, jadi angka bulan lalu masih dapat berubah sampai tanggal 5.
- Selama masa tenggang, bulan lalu belum dianggap selesai dalam evaluasi kategori: hasil masa evaluasi, hitungan bulan tanpa penjualan, daftar Rekomendasi, dan notifikasinya menunggu tanggal 6. Kategori yang disetujui tetap berlaku mulai bulan sesudah masa evaluasi berakhir.

## Tidak masuk

- Batas yang dapat diatur Admin dan tombol closing.
- Hapus transaksi: tetap hanya transaksi yang dibuat di bulan berjalan.
- Koreksi DO selain tanggal: tetap bulan berjalan dan satu bulan sebelumnya.
- Tanggal lead dan tahap lain. Lead yang baru dibuat tanggal 1 tidak dapat ber-SPK atau DO di bulan sebelumnya.
- Migration dan perubahan data lama.

## Untuk pembangun

- Satu fungsi bersama untuk awal bulan paling lama yang masih terbuka, dipakai `DealTransaction::stageDateLimits`, `StageDateCorrection` (`earliest`, `isOpen`), `DealTransactionPolicy` (`cancelDo`, `correctSpkDate`), dan `SalesEvaluation::forUsers` sebagai bulan pertama yang belum selesai.
- Pesan penolakan dan catatan form yang menyebut "bulan sebelumnya" terkunci harus tetap benar selama dan sesudah masa tenggang.
- Selama masa tenggang, halaman Poin Sales bulan berjalan dapat menampilkan masa evaluasi baru yang pada tanggal 6 ternyata menjadi perpanjangan. Ini diterima.

## Pengujian

- Tanggal 5 pukul 23.59 dan tanggal 6 pukul 00.00 Asia/Jakarta, serta pergantian tahun.
- Mencatat, mengoreksi, dan membatalkan DO bulan lalu: diterima pada tanggal 5, ditolak pada tanggal 6. Dua bulan lalu selalu ditolak.
- DO 31 Desember yang diinput 1 Januari terhitung di realisasi dan poin Desember.
- Rekomendasi dan notifikasi tidak keluar tanggal 1–5, keluar tanggal 6, dan memuat DO susulan.

## Dokumen

Ubah PIP-01, PIP-07, dan PNT-08 di PRD, tambah ADR 016, serta perbarui manual Sales dan Supervisor.

## Keputusan pembangun

Batalkan DO mengikuti masa tenggang, dan hapus transaksi tidak, adalah usulan pembangun yang sudah disampaikan ke pemilik.
