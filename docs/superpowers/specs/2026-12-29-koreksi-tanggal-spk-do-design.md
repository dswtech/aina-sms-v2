# Desain: Koreksi tanggal SPK dan DO

Status: disetujui pemilik, 29 Desember 2026. Mengubah PIP-01, PIP-07, dan [ADR 014](../../agents/adr/ADR-014-stage-event-date.md).

## Tujuan

Sales telat input, sehingga tanggal SPK atau DO yang tersimpan salah. Sampai sekarang jalannya hanya Batalkan DO lalu catat ulang. Jalur itu buntu bila transaksi sempat dimundurkan: batas awal SPK ikut tanggal kemunduran. Admin yang membatalkan juga tidak punya pilihan DO, sehingga terdorong memundurkan tahap.

Gagal bila: angka bulan sebelumnya berubah, SPK gugur dari capaian setelah dikoreksi, atau riwayat jadi membingungkan.

## Keputusan pemilik

- Supervisor dapat membetulkan tanggal SPK dan DO. Bulan sebelumnya tetap terkunci.
- Tahap sebelum SPK yang tercatat lebih akhir ikut maju.
- Hak mencatat DO dan mengubah tahap tidak berubah.

## Pendekatan

1. **Menggeser tanggal baris riwayat yang ada, tahap sebelumnya ikut (dipilih).** Laporan membaca tanggal itu, jadi langsung ikut benar. Capaian harian Prospect dan Hot Prospect dapat ikut bergeser.
2. Menolak tanggal yang melewati tahap sebelumnya. Lebih sederhana, tetapi kasus semua tahap diinput di hari yang sama tetap buntu.
3. Melonggarkan batas setelah Batalkan DO. Tetap bergantung pada Admin dan menambah baris riwayat yang membingungkan.

## Aturan

- Admin dealer, dan Supervisor untuk Sales yang saat ini aktif di timnya. Sales tidak.
- DO: isian tanggal ada di Koreksi DO. SPK yang belum DO: tombol Koreksi tanggal SPK.
- Tanggal lama dan baru harus di bulan berjalan Asia/Jakarta. SPK November dengan DO Desember: hanya tanggal DO. Kolom Koreksi DO lain tetap boleh untuk DO bulan sebelumnya.
- Paling awal tanggal lead dibuat, paling akhir hari ini, dan SPK tidak setelah DO.
- Baris Lead, Prospect, dan Hot Prospect sebelum SPK yang lebih akhir dari tanggal SPK baru ikut maju. Baris DO yang dibatalkan dan pembatalannya tetap. Form menampilkan yang ikut pindah.
- Waktu input tetap, jadi riwayat menampilkan "Diinput".
- Alasan wajib. Riwayat menampilkan satu baris koreksi berisi tanggal lama dan baru; tidak ada baris tahap baru.
- Unit, poin, salinan DO, aktivitas terakhir, coaching, dan notifikasi tidak berubah.
- Form yang dibuka sebelum koreksi lain ditolak.

## Ubah tahap untuk Admin

Pada SPK, Admin melihat petunjuk bahwa DO dicatat Sales atau Supervisor dan bahwa salah tanggal dibetulkan lewat koreksi. Pilihan awalnya kosong, bukan Lead.

## Tidak masuk

Koreksi langsung tanggal Lead, Prospect, Hot Prospect, atau Lost; perubahan hak mencatat DO; migration.

## Keputusan pembangun

Baris pembatalan tidak ikut digeser, dan batas awal tanggal lead, adalah usulan pembangun.
