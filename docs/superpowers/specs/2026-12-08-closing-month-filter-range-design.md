# Desain Singkat: Rentang Bulan Filter Estimasi Closing

Tanggal: 8 Desember 2026  
Status: Menunggu persetujuan

## Tujuan & Alasan
Menampilkan pilihan bulan lampau pada filter **Estimasi closing** di halaman Transaksi (`/transactions`) agar Sales dan Supervisor dapat menemukan transaksi aktif yang estimasi closing-nya sudah lewat (belum DO sampai saat ini) dan memperbarui estimasi closing-nya.

## Cakupan, Batasan & Non-Goal
- **Cakupan:** Daftar opsi bulan pada dropdown **Estimasi closing** di `resources/js/pages/transactions/index.tsx` diubah menjadi **3 bulan ke belakang**, **bulan berjalan**, dan **6 bulan ke depan** (zona `Asia/Jakarta`, total 10 bulan, ditambah bulan dari URL bila di luar rentang).
- **Non-goal:** Tidak mengubah logika backend `DealTransaction::scopeClosingIn` maupun `TransactionController::filtered` (sudah mendukung `closing_month=YYYY-MM` untuk bulan lampau pada transaksi non-DO/non-Lost), tidak membuat tab baru atau opsi "Sudah lewat" terpisah, dan tidak mengubah `TeamPerformance`.
- **Dampak laporan bulan sebelumnya:** Realisasi DO, Target, Gap, dan Analisis tidak terpengaruh; hanya hitungan `stageCounts` tahap aktif pada dashboard bulan lampau (`TeamPerformance::metrics`) yang membaca `expected_closing_month` saat estimasi dipindahkan.

## Pendekatan yang Dipertimbangkan
1. **Pendekatan A — Opsi "Sudah lewat" tunggal di dropdown:** Mengumpulkan seluruh transaksi aktif dengan `expected_closing_month` sebelum bulan berjalan dalam satu opsi. Tidak dipilih karena pengguna ingin melihat per bulan tertentu.
2. **Pendekatan B — Rentang bulan ke belakang dan ke depan di dropdown (Dipilih):** Mengganti rentang `closingMonthOptions` dari `0..+11` menjadi `-3..+6` bulan terhadap bulan berjalan `Asia/Jakarta`. Dipilih oleh pengguna karena cukup 3 bulan ke belakang untuk meninjau keterlambatan terbaru dan 6 bulan ke depan agar daftar dropdown tetap ringkas.

## Rancangan Perubahan
- `resources/js/pages/transactions/index.tsx`: ubah generator `closingMonthOptions` agar memakai offset `i` dari `-3` sampai `6` (10 bulan: 3 bulan lalu, bulan ini, 6 bulan ke depan) berdasar tanggal `Asia/Jakarta` saat ini.
- Pengujian: pastikan skrip/unit test frontend atau feature test terkait mencakup opsi bulan lampau dan perilaku filter `closing_month` bulan sebelumnya.
