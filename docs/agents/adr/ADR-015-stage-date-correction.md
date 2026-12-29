# ADR 015: Koreksi tanggal SPK dan DO

| Item | Keterangan |
|---|---|
| Status | Disetujui pemilik, 29 Desember 2026 |
| Mengubah | PIP-01, PIP-07, dan konsekuensi "tanggal tersimpan tidak dapat diubah" pada [ADR 014](ADR-014-stage-event-date.md) serta "tanggal DO tetap" pada [ADR 013](ADR-013-admin-do-correction.md) |

## Konteks

Tanggal DO yang salah hanya dapat diperbaiki dengan Batalkan DO lalu catat ulang. Admin yang membatalkan tidak dapat mencatat DO. Bila transaksi lalu dimundurkan, batas awal SPK ikut tanggal kemunduran dan tanggal sebenarnya tidak dapat dipilih lagi.

## Keputusan

- Admin dealer dan Supervisor (cakupan akses yang ada) dapat mengubah tanggal SPK dan DO yang tersimpan. Batasnya di PIP-01 [PRD](../PRD.md): tanggal lama dan baru di bulan berjalan.
- Koreksi menggeser `created_at` baris riwayat yang ada. `recorded_at` tetap, atau diisi `created_at` lama bila kosong.
- Baris Lead, Prospect, dan Hot Prospect sebelum SPK yang lebih akhir ikut maju, masing-masing berjarak satu detik sebelum SPK. Tanpa jarak itu baris ber-id lebih besar pada waktu yang sama menggugurkan SPK.
- Riwayat menampilkan koreksi dari audit, bukan sebagai baris tahap.
- Hak mencatat DO dan mengubah tahap tidak berubah.

## Alternatif yang ditolak

- **Menolak tanggal sebelum tahap sebelumnya.** Semua tahap yang diinput di hari yang sama tetap tidak dapat dibetulkan.
- **Melonggarkan batas sesudah Batalkan DO.** Tetap memerlukan Admin dan menambah baris riwayat yang membingungkan.

## Konsekuensi

- Capaian harian Prospect dan Hot Prospect dalam bulan berjalan dapat bergeser karena koreksi SPK.
- Angka bulan yang sudah lewat tidak berubah lewat koreksi ini.
- Salinan poin, area, dan pembiayaan DO tetap dari saat input.
