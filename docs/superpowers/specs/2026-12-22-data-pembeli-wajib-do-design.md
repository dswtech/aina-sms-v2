# Desain: Data pembeli wajib saat DO dan grafik Pekerjaan

Status: disetujui pemilik, 22 Desember 2026. Melanjutkan [desain Profil Pembeli](2026-12-22-profil-pembeli-design.md) dan menggantikan bagiannya tentang baris data kosong, dasar persentase, peringatan umur, susunan kartu, dan pengecualian pekerjaan.

## Tujuan

Profil Pembeli dipakai Supervisor untuk materi genba. Grafiknya tidak boleh memuat kategori "belum diisi", jadi datanya harus sudah lengkap saat DO dicatat. Analisis pekerjaan juga belum ada.

## Lingkup

Masuk: syarat DO, isian di form tahap DO, grafik pekerjaan, penghapusan kategori kosong dari layar, PNG, dan CSV.

Tidak masuk: patch data lama (dikerjakan terpisah oleh pemilik), migration, pilihan pekerjaan baru, kewajiban sebelum DO, perubahan impor CSV.

## Pendekatan

1. **Keluarkan data kosong per grafik (dipilih).** DO tanpa tanggal lahir hanya hilang dari grafik umur. Data terpakai maksimal, dan tidak perlu diubah lagi setelah patch. Selama data belum lengkap, dasar tiap grafik bisa berbeda.
2. Hanya DO yang lengkap semua. Dasar semua grafik sama, tetapi satu data kosong membuang DO dari semua grafik.

## Syarat DO

- Tanggal lahir, gender, dan pekerjaan pelanggan wajib saat DO. Kepemilikan dan cara bayar sudah wajib dan tidak berubah.
- Yang masih kosong diminta di form tahap DO dan tersimpan bersama perubahan tahap. Bila ada yang kurang, tahap dan data pelanggan tidak berubah.
- Pesan: "Tanggal lahir wajib diisi untuk tahap DO.", "Pekerjaan wajib diisi untuk tahap DO.", dan "Gender wajib diisi." (pesan yang sudah ada).
- Tanggal lahir tetap opsional sebelum DO, termasuk di impor CSV. Panel detail menandainya "wajib di DO" selagi kosong.
- Umur pembeli minimal 17 tahun (kalender Jakarta), diperiksa saat tanggal lahir diisi dan sekali lagi saat DO. Impor CSV tidak berubah; tanggal salah dari impor tertahan saat DO. Ditambahkan sesudah tinjauan, disetujui pemilik 22 Desember 2026.
- Alamat dan kecamatan tidak ditambahkan ke syarat DO.

## Profil Pembeli

- Tidak ada lagi kategori "Tidak diketahui", "Belum ditentukan", atau "Belum diisi".
- Persentase tiap grafik dihitung dari DO yang data untuk grafik itu terisi. "Total DO" tetap seluruh DO sah.
- Bila ada DO yang datanya kosong, kartu dan PNG menulis "Berdasarkan 40 dari 86 DO." Bila lengkap, keterangan itu tidak ada. Keterangan ini menggantikan peringatan umur.
- Bila tidak satu pun DO terisi untuk suatu grafik, kartunya menulis "Belum ada data untuk grafik ini."
- Tanggal lahir setelah tanggal DO (salah input lama) dianggap kosong.
- Pekerjaan memakai enam pilihan yang ada, urutan tetap: Petani, Karyawan, PNS, Guru, Wiraswasta, Lainnya. Dibaca dari data pelanggan saat ini, sama seperti gender dan umur.
- Ringkasan: Total DO, Umur terbanyak, Pekerjaan terbanyak ("Umur terisi" dihapus). Bila seri, kategori yang lebih dulu dalam urutan yang dipakai.

```
Total DO 86 │ Umur terbanyak 30–34 │ Pekerjaan terbanyak Karyawan

┌ Umur (9 kelompok) ────┐ ┌ Pekerjaan (6) ────────┐
│ Berdasarkan 40 dari   │ │                       │
│ 86 DO.                │ │                       │
└───────────────────────┘ └───────────────────────┘
┌ Kepemilikan ─┐ ┌ Gender ──────┐ ┌ Cara bayar ──┐
└──────────────┘ └──────────────┘ └──────────────┘
```

Ponsel tetap satu kolom, Umur paling atas.

## Catatan untuk patch data lama

Patch perlu mengisi `customers.birth_date`, `gender`, `occupation`, `deal_transactions.vehicle_ownership`, dan `stage_histories.financing_snapshot` pada baris DO. Mengisi `deal_transactions.financing_type` saja tidak mengubah grafik cara bayar. Urutan patch dan rilis bebas.

## Keputusan pembangun

Bunyi keterangan dan kartu kosong di atas, serta warna donat pekerjaan, adalah pilihan pembangun dan boleh dikoreksi.
