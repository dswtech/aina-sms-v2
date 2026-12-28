# Desain Singkat: Tab Konversi di Capaian Sales

Tanggal: 28 Desember 2026
Status: Disetujui pemilik, 28 Desember 2026, termasuk butir bertanda **(usulan)**.

## Tujuan

Supervisor, Branch Manager, dan Admin dapat membandingkan konversi semua Sales dalam satu tampilan: siapa yang lemah, di tahap mana calon pembelinya hilang, dan apakah jumlah lead-nya cukup untuk dinilai.

Gagal bila: Sales dengan banyak lead baru atau hanya beberapa lead langsung terlihat buruk (atau bagus) tanpa keterangan.

## Keputusan pemilik

- Satu diagram garis untuk semua Sales; nama Sales dapat ditampilkan atau disembunyikan.
- Tab baru **Konversi** di `/analytics/stage-achievement`, berisi diagram dan tabel. Tab **Capaian** tetap seperti sekarang.
- Sumbu mendatar diagram adalah tahap: Lead, Prospect, Hot Prospect, SPK, DO.
- Periode awal tab Konversi 3 bulan, termasuk bulan berjalan.
- Halaman memuat panduan cara membacanya.

## Pendekatan yang dipertimbangkan

1. **Tab Konversi berisi diagram per tahap dan tabel (dipilih).** Menjawab ketiga pertanyaan, tetapi angkanya memakai dasar berbeda dari tab Capaian sehingga perlu keterangan.
2. Diagram garis saja. Lebih sederhana, tetapi jumlah lead di balik persentase tidak terlihat.
3. Tren konversi per bulan. Menunjukkan perkembangan, tetapi mudah melonjak karena lead per Sales per bulan bisa sedikit.

## Dasar hitung

- Kohort: transaksi yang **dibuat** pada periode terpilih (mode Akuisisi, PRD ANL-05), zona Asia/Jakarta, dikelompokkan menurut `sales_id` transaksi.
- Setiap transaksi dihitung sampai tahap tertinggi yang pernah dicapai, kapan pun tercapainya. Tahap sebelumnya otomatis terhitung, termasuk untuk transaksi lama yang meloncati tahap.
- Aturan "pernah dicapai" sama dengan Analisis mode Akuisisi: koreksi tidak dihitung, DO harus sah (`realizedDo`), dan transaksi tanpa riwayat memakai tahap saat ini. Transaksi yang mundur tahap tetap terhitung pernah mencapainya.
- Lost tetap menjadi bagian dari kohort dan berhenti di tahap tertinggi yang pernah dicapai.
- **Masih berjalan**: transaksi kohort yang tahap saat ini bukan DO atau Lost.
- **Rata-rata**: jumlah semua Sales dalam cakupan, misalnya total DO ÷ total lead, bukan rata-rata dari persentase. Nilainya tidak berubah saat nama disembunyikan.
- Akses dan daftar Sales sama dengan tab Capaian: Supervisor hanya timnya; Branch Manager dan Admin seluruh dealer; Sales ditolak. Data yang dikirim hanya nama dan jumlah, tanpa data pelanggan.

## Tampilan

```
Capaian Sales      [ Capaian ] [ Konversi ]      Lead dibuat: Okt – Des

[● Andi] [● Budi] [○ Citra] [● Dewi]    Tampilkan semua | Sembunyikan semua
100% ●
     │ ╲╲___
     │  ╲   ╲____ Andi
     │   ╲ ─ ─ ─ ─ Rata-rata
  0% │    ╲______ Budi
     Lead  Prospect  Hot Prospect  SPK  DO

Sales  Lead  →Prospect  →Hot   →SPK   →DO    Lead→DO          Masih berjalan
Andi    40     80%       63%    70%    86%   30% (12 dari 40)       9
```

**Diagram**
- Nilainya persentase dari lead awal, jadi semua garis mulai dari 100%.
- Semua Sales yang punya lead tampil saat halaman dibuka. Rata-rata berupa garis putus-putus yang selalu tampil.
- **(usulan)** Pilihan show/hide bertahan saat periode diganti dan kembali ke semua saat halaman dimuat ulang.
- **(usulan)** Warna tetap per Sales. Setelah 8 warna terpakai, warna berulang dengan pola garis berbeda. Menyorot nama atau garis menebalkan garis itu dan memudarkan yang lain.
- Titik menampilkan nama Sales, tahap, persentase, dan jumlahnya, misalnya "12 dari 40 lead".

**Tabel**
- Kolom tahap memakai persentase dari tahap sebelumnya. Penyebut 0 tampil "–".
- **(usulan)** Urutan awal dari Lead→DO tertinggi; Sales tanpa lead di paling bawah dan tidak muncul di diagram.
- Semua Sales tetap tampil di tabel walaupun garisnya disembunyikan.
- **(usulan)** Paling banyak satu tahap per Sales ditandai "Di bawah rata-rata": yang selisihnya terbesar, minimal 10 poin, dan penyebutnya minimal 5 transaksi.
- **(usulan)** Sales dengan kurang dari 5 lead diberi keterangan "Data sedikit".
- Di ponsel, tabel menjadi kartu per Sales seperti tab Capaian.

**Keterangan di halaman:** "Dihitung dari lead yang dibuat pada periode ini, jadi angkanya bisa berbeda dari tab Capaian. Lead yang masih berjalan masih bisa menjadi DO."

**Panduan "Cara membaca halaman ini"**

Berada di bawah tabel pada tab Konversi, memakai pola buka-tutup "Cara membaca angka" dari Beranda. **(usulan)** Awalnya tertutup agar diagram tetap utama; keterangan satu kalimat di atas selalu terlihat, diikuti tautan "Cara membaca halaman ini" yang membuka panduan. Isinya:

> **Mulai dari diagram.** Setiap garis adalah satu Sales. Semua mulai dari 100% lead, lalu turun sesuai jumlah yang sampai ke tahap berikutnya. Garis yang lebih tinggi di DO berarti lebih banyak lead menjadi penjualan.
>
> **Cari turunan yang paling curam.** Di situlah calon pembeli paling banyak berhenti. Bandingkan dengan garis putus-putus, yaitu rata-rata semua Sales yang dapat Anda lihat.
>
> **Pilih nama yang ingin dibandingkan.** Klik nama untuk menampilkan atau menyembunyikan garisnya. Rata-rata dan tabel tidak berubah.
>
> **Pastikan lewat tabel.** Kolom →Prospect sampai →DO dihitung dari tahap sebelumnya. Contoh: 20 Hot Prospect dan 14 di antaranya SPK, maka →SPK 70%. Kolom Lead→DO dihitung dari seluruh lead: 12 DO dari 40 lead sama dengan 30%.
>
> **Lihat jumlahnya sebelum menilai.** "Data sedikit" berarti lead kurang dari 5, jadi satu transaksi saja dapat mengubah persentasenya jauh. "Masih berjalan" adalah lead yang belum DO atau Lost dan masih bisa menaikkan konversi.
>
> **Gunakan tanda "Di bawah rata-rata" sebagai bahan coaching.** Tanda ini menunjukkan tahap yang paling tertinggal dari rata-rata, bukan penyebabnya. Buka transaksinya dan bicarakan dengan Sales.
>
> **Mengapa berbeda dari tab Capaian?** Capaian menghitung tahap yang terjadi pada periode ini. Konversi mengikuti lead yang dibuat pada periode ini, termasuk bila DO-nya terjadi sesudahnya.

Angka batas di panduan (5 lead) harus sama dengan aturan tabel.

**Kosong:** bila tidak ada lead, diagram diganti "Belum ada lead pada periode ini."

**Aksesibilitas:** tombol nama memakai `aria-pressed` dan target sentuh 44px. Tab dapat dipakai dengan panah kiri/kanan. Tabel menjadi padanan teks diagram, dan tanda selalu disertai teks.

## Rancangan perubahan

- Tab tersimpan di URL sebagai `?view=conversion`. Periode yang dipilih pengguna terbawa saat pindah tab. Bila belum memilih, Capaian memakai bulan berjalan dan Konversi 3 bulan. Batas 24 bulan tetap berlaku.
- `ReportController::stageAchievement` memvalidasi `view` dan hanya menghitung laporan untuk tab yang dibuka.
- `StageAchievements` mendapat perhitungan konversi dan memakai ulang daftar Sales yang ada.
- Komponen baru untuk diagram dan tabel konversi, dengan SVG seperti grafik lain. Tanpa package, migration, atau route baru.
- PRD: DSH-02 menyebut tab Konversi; ANL-05 tetap berlaku. Manual dan catatan rilis diperbarui.

## Pengujian

- Feature test: kohort menurut tanggal dibuat, DO di luar periode tetap terhitung, loncatan tahap, mundur tahap, Lost, DO dibatalkan, transaksi tanpa riwayat, batas tim Supervisor, penolakan Sales, periode awal tiap tab, dan `view` tidak valid.
- Rekonsiliasi: total lead dan DO sama dengan Analisis mode Akuisisi pada periode dan cakupan yang sama.
- Unit test frontend: persentase, penyebut 0, dan aturan penandaan.
- Browser: pindah tab, show/hide, buka panduan dari tautan, tampilan ponsel, serta mode terang dan gelap.

## Tidak masuk

Tren per bulan, target konversi, ekspor PNG/CSV, menyimpan pilihan show/hide per pengguna, dan membuka daftar transaksi dari diagram.
