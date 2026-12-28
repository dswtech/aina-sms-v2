# ADR 014: Tanggal kejadian SPK/DO dan Koreksi DO oleh Supervisor

| Item | Keterangan |
|---|---|
| Status | Disetujui pemilik, 28 Desember 2026 |
| Mengubah | PIP-01, PIP-07, dan hak akses Koreksi DO pada [ADR 013](ADR-013-admin-do-correction.md) |

## Konteks

Sales sering telat input. SPK atau DO sudah terjadi beberapa hari sebelumnya, tetapi tercatat pada tanggal form disimpan. Data DO yang salah input juga harus menunggu Admin.

## Keputusan

- `stage_histories.created_at` berarti tanggal kejadian. Kolom baru `recorded_at` menyimpan waktu input; kosong pada baris lama, artinya sama dengan `created_at`.
- Hanya SPK dan DO yang tanggalnya dapat diisi. Batasnya di PIP-01 [PRD](../PRD.md): dalam bulan berjalan, tidak sebelum masuk tahap saat ini, dan tidak setelah hari ini.
- Tanggal mundur disimpan pukul 12.00 Asia/Jakarta, atau jam proses sebelumnya bila itu lebih akhir, supaya urutan tahap tidak terbalik.
- Supervisor dapat mengoreksi DO dengan cakupan akses yang sudah ada, yaitu Sales yang saat ini aktif di timnya. Kolom, alasan wajib, dan batas bulan sama dengan Admin. Batalkan DO tetap hanya Admin. Keputusan lain ADR 013 tetap berlaku.

## Alternatif yang ditolak

- **Kolom baru untuk tanggal kejadian.** Arti data lama tetap, tetapi semua laporan harus diubah dan yang terlewat membuat angka tidak cocok.
- **Waktu input hanya di audit.** Tanpa migration, tetapi riwayat harus menggabungkan dua sumber.

## Konsekuensi

- Semua laporan yang membaca `created_at` langsung mengikuti tanggal kejadian. Yang harus mengikuti waktu input membaca `recorded_at`, atau `created_at` bila kosong.
- Angka hari-hari sebelumnya dalam bulan berjalan masih bisa bertambah. DO akhir bulan yang baru diinput bulan berikutnya masuk bulan input.
- Salinan poin, area, dan pembiayaan DO memakai master saat input, bukan saat tanggal DO.
- Tanggal SPK/DO yang sudah tersimpan tidak dapat diubah. DO yang salah tanggal dibatalkan Admin pada bulan yang sama, lalu dicatat ulang.
- Setelah DO dibatalkan lalu dicatat ulang dengan tanggal mundur, riwayat dapat menampilkan DO baru di bawah pembatalannya.
