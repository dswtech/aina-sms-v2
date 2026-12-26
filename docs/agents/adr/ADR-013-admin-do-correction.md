# ADR 013 — Admin mengoreksi data DO tanpa membatalkannya

| Item | Keterangan |
|---|---|
| Status | Dipilih pemilik, 26 Desember 2026 |
| Mengubah | PIP-07 dan kontrak snapshot DO: data DO tidak lagi terkunci penuh bagi Admin |

## Konteks

DO yang salah input hanya dapat diperbaiki dengan Batalkan DO lalu dicatat ulang. Jalur itu menggeser tanggal DO, membutuhkan Sales atau Supervisor, dan tertutup setelah bulan berganti. Laporan membaca poin, area, dan pembiayaan dari salinan di baris DO, jadi mengubah transaksinya saja membuat angka laporan salah.

## Keputusan

- Admin mengoreksi kendaraan, warna, Ownership, area, dan pembiayaan lewat satu form dengan alasan wajib.
- Batasnya DO bulan Asia/Jakarta berjalan dan satu bulan sebelumnya. Batalkan DO tetap bulan berjalan karena mengubah jumlah unit.
- Hanya bagian yang dikoreksi difoto ulang di baris DO, memakai master saat koreksi. Tanggal DO, tahap, Sales, dan jumlah unit tetap.
- Audit `transaction.do_corrected` pada pelanggan menyimpan pelaku, alasan, nilai lama dan baru, dan menjadi sumber kejadian "Koreksi DO" di riwayat transaksi. Tidak ada baris baru di `stage_histories`, karena baris itu dihitung sebagai kejadian tahap.

## Alternatif yang ditolak

- **Edit langsung per kolom.** Alasan diminta berulang dan salah klik mudah mengubah poin Sales.
- **Batal lalu catat ulang otomatis.** Tanggal DO, coaching, dan notifikasi ikut berubah.

## Konsekuensi

- Poin Sales, evaluasi kategori, Mapping Area, dan laporan pembiayaan bulan lalu baru final setelah bulan berjalan selesai.
- Poin dan status FOA/PMA hasil koreksi mengikuti master saat koreksi, yang bisa berbeda dari master saat DO.
- Audit `transaction.do_corrected` tidak boleh dipangkas, karena menjadi isi riwayat transaksi.
