# ADR 016: Masa tenggang tanggal SPK dan DO

| Item | Keterangan |
|---|---|
| Status | Disetujui pemilik, 29 Desember 2026 |
| Mengubah | PIP-01, PIP-07, PNT-08, dan batas "bulan berjalan" pada [ADR 014](ADR-014-stage-event-date.md) dan [ADR 015](ADR-015-stage-date-correction.md) |

## Konteks

Sales kadang baru menginput DO tanggal 31 pada tanggal 1. Bulan lalu sudah terkunci, sehingga DO itu tercatat tanggal 1 dan masuk angka bulan yang salah.

## Keputusan

- Bulan sebelumnya tetap terbuka sampai tanggal 5 pukul 23.59 Asia/Jakarta, lalu terkunci sendiri. Batasnya satu fungsi: `ReportingPeriod::earliestOpen()`.
- Berlaku untuk mencatat SPK dan DO, mengoreksi tanggalnya, dan Batalkan DO.
- Selama masa itu bulan sebelumnya belum dianggap selesai dalam evaluasi kategori, jadi rekomendasi dan notifikasinya keluar mulai tanggal 6. DO yang sudah tercatat di bulan itu tetap langsung menghapus peringatan tanpa penjualan; bila belum ada, peringatannya menyebut batas tanggal 5.
- Hapus transaksi dan Koreksi DO selain tanggal tidak berubah.

## Alternatif yang ditolak

- **Closing bulanan dengan tombol.** Perlu layar dan hak akses baru, dan bisa terlupa.
- **Rekomendasi tetap tanggal 1.** Admin dapat menyetujui perubahan kategori yang lalu keliru karena DO susulan.

## Konsekuensi

- Realisasi, target, poin, dan laporan bulan lalu masih dapat berubah sampai tanggal 5. Setelah itu, poin masih dapat berubah lewat Koreksi DO yang mengganti kendaraan (DO bulan berjalan dan bulan sebelumnya).
- Pada tanggal 1–5, Poin Sales bulan berjalan dapat menampilkan masa evaluasi baru yang pada tanggal 6 ternyata menjadi perpanjangan.
- Lead yang baru dibuat bulan ini tetap tidak dapat ber-SPK atau DO di bulan sebelumnya.
