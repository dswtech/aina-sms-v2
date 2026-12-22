# Desain: Analisis › Profil Pembeli

Status: disetujui pemilik, 22 Desember 2026. Sebagian digantikan [desain data pembeli wajib DO](2026-12-22-data-pembeli-wajib-do-design.md).

## Tujuan

Supervisor butuh statistik pembeli (terutama umur) untuk materi genba, dan bisa memakainya lagi di genba berikutnya. Sumbernya hanya data yang dicatat di AINA. Materi genba hanya acuan isi, bukan sasaran desain (koreksi pemilik, 22 Desember 2026).

## Lingkup

Masuk: umur, gender, cara bayar, status kepemilikan; filter rentang bulan dan model; ekspor tiap grafik (PNG/CSV).

Tidak masuk: persona, alasan membeli, kompetitor, market share, data BPS/TAM, pekerjaan, drilldown, pembuatan PPT otomatis, field input baru.

## Pendekatan

1. **Halaman baru (dipilih pemilik).** Bisa diekspor dan dipakai ulang; pengerjaan paling besar.
2. Bagian tambahan di Sumber & Model. Tanpa menu baru, tetapi halamannya jadi padat.
3. Kolom tambahan di export CSV transaksi. Paling kecil, tetapi diolah manual tiap kali.

## Aturan hitung

- Satuan: DO yang sah (`StageHistory::realizedDo`) dalam rentang bulan, waktu Asia/Jakarta. Satu DO = satu pembeli-unit.
- Akses: sama dengan halaman Analisis lain, memakai `visibleInReportsTo`. Halaman hanya menerima angka agregat, tanpa data pelanggan.
- Umur dihitung pada tanggal DO. Kelompok: <20, 20–24, 25–29, 30–34, 35–39, 40–44, 45–49, 50–55, >55, Tidak diketahui. Urutan tetap, tidak diurutkan menurut jumlah.
- Gender: Laki-laki, Perempuan, Tidak diketahui.
- Cara bayar: dari snapshot pembiayaan saat DO (Cash, Kredit, Belum ditentukan).
- Kepemilikan: First Buyer, Additional, Trade In, Belum diisi. (Di draft genba, "Replacement" dipadankan dengan Trade In.)
- Gender, tanggal lahir, kepemilikan, dan model dibaca dari data saat ini; tidak ada snapshot DO untuk itu.
- Persentase dari seluruh DO, termasuk yang tidak diketahui.

## Tampilan

Mode Operate, mengikuti halaman Pembiayaan: judul, `FilterPanel`, baris ringkasan, kartu `rounded-xl border bg-card`. Tidak ada warna, font, atau pustaka grafik baru.

```
Profil Pembeli
Siapa yang membeli, dari DO yang sudah terealisasi.
[Filter: Jan–Des 2026 · Semua model]

Total DO        Umur terbanyak       Umur terisi
128             30–34 th (33%)       96 dari 128

┌ Umur pembeli ─────────────── [Unduh] ┐  ┌ Gender ─────────── [Unduh] ┐
│ <20              ▏          2    2%  │  │ Laki-laki  ██████  66  52% │
│ 20–24            ██         9    7%  │  │ Perempuan  █████   60  47% │
│ 25–29            ████      16   13%  │  └────────────────────────────┘
│ 30–34            ████████  32   25%  │  ┌ Cara bayar ─────── [Unduh] ┐
│ …                                    │  │ Kredit · Cash · Belum      │
│ >55              █          5    4%  │  └────────────────────────────┘
│ ──────────────────────────────────── │  ┌ Kepemilikan ────── [Unduh] ┐
│ Tidak diketahui  ▒▒▒▒▒▒▒▒  32   25%  │  │ First · Additional · Trade │
└──────────────────────────────────────┘  └────────────────────────────┘
```

- Pengguna bisa memilih **Batang** atau **Donat** lewat satu tombol dua pilihan untuk seluruh halaman. Bawaannya Batang.
- Batang memakai `BarRow`. Donat mengikuti pola donat di Pembiayaan, dengan legenda di bawahnya. Pada keduanya label, jumlah, dan persen selalu tertulis, tidak bergantung pada warna atau hover.
- Donat umur memakai gradasi satu warna berurutan menurut usia; "Tidak diketahui" abu-abu.
- PNG mengikuti jenis grafik yang sedang dipilih (`chartPng` sudah bisa menggambar donat). CSV sama untuk keduanya.
- "Tidak diketahui" dipisah garis dan berwarna redup.
- "Umur terbanyak" dihitung dari yang umurnya diketahui dan ditulis sebagai jumlah ("6 dari 17"), bukan persen, supaya tidak bentrok dengan persen grafik.
- Bila tanggal lahir kosong pada lebih dari separuh pembeli, kartu Umur dan PNG-nya memberi peringatan.
- Skala batang umur di layar tidak memperhitungkan "Tidak diketahui", dan baris itu tampil tanpa batang.
- Di ponsel filter tertutup sejak awal.
- Ponsel: satu kolom, Umur paling atas.
- Kosong: "Belum ada DO pada periode ini. Pilih rentang bulan atau model lain."
- Tidak ada data umur: kartu Umur menjelaskan bahwa tanggal lahir belum diisi dan bisa dilengkapi di transaksi.
- Filter model: pilihan "Semua model" atau satu model yang punya DO dalam rentang.

## Terserah pembangun

Nama rute (usul `analytics/buyer-profile`), bentuk payload, dan cara memperluas `ChartExportData`. Posisi menu: di bawah Mapping Area. Tes mengikuti pola laporan Analisis yang ada (batas umur, cakupan supervisor, DO yang dibatalkan).
