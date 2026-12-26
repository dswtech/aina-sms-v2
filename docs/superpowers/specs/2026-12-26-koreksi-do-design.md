# Desain: Koreksi DO oleh Admin

Status: disetujui pemilik, 26 Desember 2026. Mengubah PIP-07 dan kontrak snapshot DO di PRD bagian 8 (area dan pembiayaan terkunci pada DO).

## Tujuan

Admin memperbaiki data DO yang salah input tanpa Batalkan DO. Jalur batal-lalu-catat-ulang menggeser tanggal DO, membutuhkan Sales atau Supervisor, dan tidak tersedia untuk bulan lalu.

Gagal bila: tampilan transaksi sudah benar tetapi poin atau laporan masih memakai data lama.

## Keputusan pemilik

- Hanya Admin.
- DO bulan berjalan dan satu bulan sebelumnya (kalender Asia/Jakarta, dari tanggal DO aktif). DO November dapat dikoreksi sampai 31 Desember.
- Memakai form Koreksi DO, bukan edit langsung per kolom.
- Data pelanggan tidak berubah: nama, email, dan media sosial tidak dibuat bisa diedit.

## Pendekatan

1. **Form Koreksi DO (dipilih).** Beberapa kolom diperbaiki sekaligus dengan satu alasan dan satu catatan. Perlu form baru.
2. Edit langsung per kolom di kartu Transaksi. Tampilannya sudah ada, tetapi alasan diminta berulang dan salah klik lebih mudah mengubah poin.

Batal lalu catat ulang otomatis tidak dipakai: tanggal DO, coaching, dan notifikasi ikut berubah.

## Form

Tombol "Koreksi DO" di sebelah Batalkan DO, terbuka di panel kanan dan terisi nilai saat ini. Tombol hanya tampil bila koreksi diizinkan.

```
Koreksi DO
Kendaraan    [Fortuner      ▾]
Warna        [Putih          ]
Ownership    [First Buyer   ▾]
Area         [Kota Cimahi ▾] [Cimahi Utara ▾]
Pembiayaan   [Kredit ▾] [Leasing ▾] [Tenor ▾] [Asuransi ▾]
Alasan *     [Salah pilih model saat DO     ]
                          [Simpan koreksi]
```

## Aturan

- Alasan wajib. Simpan tanpa perubahan ditolak.
- Kendaraan, warna, ownership, area, dan pembiayaan tidak boleh diganti menjadi kosong. Kredit mewajibkan leasing, tenor, dan asuransi.
- Hanya kolom yang berubah yang divalidasi dan disimpan. Model atau leasing lama yang sudah nonaktif, serta data lama yang kosong, tidak menghalangi koreksi kolom lain.
- Salinan pada kejadian DO diperbarui hanya untuk bagian yang dikoreksi, memakai master saat koreksi:

| Yang dikoreksi | Salinan yang diperbarui |
|---|---|
| Kendaraan | Poin Sales |
| Area | Area, FOA, PMA |
| Pembiayaan | Jenis dan leasing |
| Warna, ownership | Tidak ada |

- Transaksi, salinan, dan audit tersimpan bersama atau tidak sama sekali.
- Koreksi ditolak bila kejadian DO sudah berubah sejak form dibuka, dengan pesan untuk memuat ulang.
- Tidak berubah: jumlah unit, tanggal dan tahap DO, Sales, tim, checklist, coaching, follow-up, serta urutan di daftar Transaksi.

## Riwayat

- Setiap koreksi dicatat di audit: pelaku, waktu, alasan, serta nilai lama dan baru, termasuk salinannya.
- Riwayat transaksi menampilkan "Koreksi DO", nama Admin, waktu, alasan, dan kolom yang berubah (contoh: "Kendaraan: Agya → Fortuner"). Dibaca dari audit, jadi tidak perlu migration, dan tidak ditulis sebagai perpindahan tahap karena akan mengganggu hitungan DO.

## Konsekuensi

Poin, evaluasi kategori, Mapping Area, dan laporan pembiayaan bulan lalu baru final setelah bulan berjalan selesai.

## Tidak masuk

- Mengganti Sales, pelanggan, tanggal DO, sumber, estimasi nilai, atau keterangan.
- Perubahan batas Batalkan DO, yang tetap bulan berjalan.
- Notifikasi koreksi ke Supervisor.
- Halaman audit umum.

## Pengujian

- Hak akses per role dan dealer lain; batas bulan pada pergantian bulan dan tahun Jakarta.
- Setiap baris tabel salinan: bagian yang dikoreksi berubah, bagian lain tetap meski master sudah berubah.
- Poin dan laporan mengikuti koreksi; jumlah unit dan tanggal DO tetap.
- Alasan kosong, tanpa perubahan, isian wajib dikosongkan, dan kejadian DO usang ditolak.
- Catatan koreksi tampil di riwayat.

## Dokumen

Ubah PIP-07 dan kontrak snapshot di PRD, serta tambah ADR-013 untuk keputusan ini.

## Keputusan pembangun

Isi bagian Aturan, Riwayat, dan Tidak masuk adalah usulan pembangun, kecuali yang tercantum di Keputusan pemilik. Boleh dikoreksi.
