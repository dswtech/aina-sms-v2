# Desain: Tahap transaksi berurutan

Status: disetujui pemilik, 27 Desember 2026.

## Tujuan

Capaian per tahap harus akurat. Tahap yang diloncati tidak mempunyai riwayat, sehingga tidak terhitung di Capaian Sales. Karena itu transaksi hanya boleh maju satu tahap setiap kali: Lead → Prospect → Hot Prospect → SPK → DO.

## Lingkup

Masuk: aturan di server, pilihan di form Ubah tahap, PRD, manual pengguna, dan test yang kini meloncat.

Tidak masuk: syarat atau bukti baru per tahap, jeda waktu minimum antartahap, perubahan riwayat lama, migration, package baru.

## Pendekatan

1. **Tolak loncatan (dipilih pemilik).** Setiap tahap dicatat oleh orang yang memindahkannya. Pelanggan yang langsung booking perlu tiga kali simpan.
2. Isi otomatis tahap yang dilewati. Lebih cepat, tetapi riwayat memuat tahap yang tidak pernah dijalani.

## Aturan

| Dari | Maju | Mundur (alasan wajib) | Lost |
|---|---|---|---|
| Lead | Prospect | - | Ya |
| Prospect | Hot Prospect | Lead | Ya |
| Hot Prospect | SPK | Prospect, Lead | Ya |
| SPK | DO | Hot Prospect, Prospect, Lead | Ya |

- Berlaku untuk semua peran, termasuk Admin.
- Setelah mundur, transaksi naik lagi satu per satu.
- DO dan Lost tetap terkunci. Batalkan DO tetap mengembalikan transaksi ke SPK.
- Loncatan ditolak tanpa mengubah tahap, riwayat, atau data pelanggan. Pesan: "Tahap harus berurutan. Tahap berikutnya: Prospect."
- Pesan DO yang ada, "DO hanya dapat dicatat dari tahap SPK.", tidak berubah.
- Syarat data, booking fee, dan checklist DO tidak berubah.
- Transaksi yang dulu meloncat tetap di tahapnya dan melanjutkan dari sana. Tahap yang terlewat tetap tidak terhitung.

## Form Ubah tahap

Hanya pilihan yang sah yang tampil; tahap berikutnya terpilih otomatis seperti sekarang. Contoh dari Prospect:

```
Tahap baru
  ▲ Hot Prospect    (terpilih otomatis)
  ▼ Lead            (alasan wajib)
  Lost
```

Setelah Simpan tahap, muncul konfirmasi "Ubah tahap dari Lead ke Prospect?" agar tahap tidak berubah karena salah klik (diminta pemilik, 27 Desember 2026). Untuk DO dan Lost ditambah "Setelah DO, transaksi terkunci." Memakai `window.confirm` seperti konfirmasi lain di aplikasi. Batalkan DO dan Hapus transaksi tidak berubah karena sudah mewajibkan alasan.

Server tetap memeriksa, karena form yang sudah terbuka bisa tertinggal dari tahap terbaru.

## Untuk pembangun

- Aturan berada di `DealTransaction::transitionTo`, di dalam kunci baris, memakai `PipelineStage::openRank()`. Semua perpindahan maju dari aplikasi lewat sana.
- Pilihan form disaring di `stage-form.tsx`.
- Test baru mencakup setiap loncatan yang ditolak, urutan lengkap sampai DO, mundur lebih dari satu tahap, naik lagi setelah mundur, dan Lost dari tiap tahap aktif.
- Test dan skrip browser yang meloncat diubah mengikuti urutan, bukan diberi pengecualian.
- PRD: PIP-01 memuat aturan urutan, dan kalimat "Pemindahan tahap bebas arah sehingga Lead dapat langsung ke SPK" diganti.
