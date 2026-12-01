# Badge Kategori dan Evaluasi Kategori Sales — Desain

Tanggal: 1 Desember 2026
Sumber: SK 001/MKT/DCM/IV/2022, tabel II (halaman 1) dan tabel karier dengan kolom keterangan (halaman 4).
Melanjutkan: [Poin Sales](2026-11-30-poin-sales-design.md), yang menunda "penentuan kategori otomatis, termasuk usulan promosi/degradasi" ke fase berikutnya. Fase ini mengerjakan usulannya, bukan penentuannya.

## Maksud dan alasan

- **Atasan** (Supervisor, BM) perlu melihat kategori setiap Sales sekilas supaya bisa **mendorong dan memotivasi**.
- **Sales** perlu melihat kategorinya sendiri sebagai **kebanggaan** sekaligus **pengingat**: di masa evaluasi bulan ke berapa, sudah berapa poin, dan berapa lagi untuk bertahan atau naik.
- **Admin** tetap yang menetapkan kategori, tapi dibantu **rekomendasi dan rincian perhitungan poin** dari sistem, sehingga tidak perlu menghitung manual dari SK.

## Tujuan

1. Badge kategori berbentuk **ikon medali berwarna + nama kategori**, tampil di tempat Sales dan atasan bekerja sehari-hari.
2. Progres masa evaluasi per Sales: bulan ke berapa, poin kumulatif, batas tetap, batas naik, dan sisa poin.
3. Peringatan "bulan tanpa penjualan" untuk Silver, Gold, dan Platinum.
4. Rekomendasi untuk Admin di akhir masa evaluasi (naik, tetap, perpanjang, turun, keluar) beserta rincian poin per bulan.
5. Semua batas evaluasi SK bisa diubah Admin, mengikuti pola aturan per bulan yang sudah ada.

## Non-goal

- Sistem **tidak** mengubah kategori sendiri. Admin menetapkan kategori lewat form yang sudah ada.
- Kategori Freelance, kolom Counter, dan proses "OUT" (menonaktifkan user). Rekomendasi "Freelance/keluar" hanya berupa teks. Tindak lanjutnya di luar sistem atau lewat nonaktifkan user yang sudah ada.
- Talent pool Supervisor untuk Platinum yang bertahan 4 periode. Fase ini hanya mencatat jumlah periode bertahan berturut-turut di rincian.
- Notifikasi atau email tentang evaluasi.
- Badge di daftar transaksi, daftar anggota tim, dan menu profil.

## Anti-goal

- Sales tanpa kategori tampil dengan badge atau progres palsu. Yang benar: "Belum ada kategori", tanpa progres.
- Poin sebelum tanggal mulai karier (1 Desember 2026) ikut terhitung dalam evaluasi.
- Mengubah batas evaluasi oleh Admin mengubah hasil masa evaluasi yang sudah mulai.
- Warna menjadi satu-satunya pembeda kategori. Nama kategori selalu ikut tampil, atau tersedia sebagai teks aksesibel di tempat yang sempit.
- Perhitungan evaluasi punya aturan atribusi DO sendiri. Poin per bulan wajib sama dengan halaman Poin Sales.

## Aturan evaluasi (keputusan pemilik, 1 Desember 2026)

Tafsiran keterangan SK, sudah dikonfirmasi pemilik:

| Kategori | Masa | Naik bila poin masa ≥ | Tetap bila poin masa ≥ | Selain itu | Setelah perpanjangan (total 4/7 bln), turun bila < |
|---|---|---|---|---|---|
| Trainee | 3 bln | 60 → Silver | — | perpanjang 1 bln | 80 → Freelance/keluar (≥ 80 → naik ke Silver) |
| Silver | 6 bln | 181 → Gold | 160 | perpanjang 1 bln | 160 → Trainee; atau Freelance/keluar bila sebelumnya pernah turun dari Silver ke Trainee |
| Gold | 6 bln | 271 → Platinum | 225 | perpanjang 1 bln | 225 → Silver |
| Platinum | 6 bln | — | 360 | perpanjang 1 bln | 360 → Gold |

- SK menulis "> 180" dan "> 270". Di sistem, semua batas disimpan sebagai "≥" supaya seragam, jadi angkanya 181 dan 271.
- Pemilik mengonfirmasi bahwa **celah** antara batas perpanjangan SK dan batas tetap (Silver 150–159, Gold 210–224, Platinum 310–359) juga berarti **perpanjang**. Karena itu, batas perpanjangan SK (150/210/310) tidak perlu disimpan: semua yang di bawah batas tetap diperpanjang.
- Pemilik mengonfirmasi bahwa Trainee **tepat 60 poin naik** ke Silver.
- **Setelah perpanjangan** *(keputusan pemilik)*:
  - Trainee dengan ≥ 80 poin dalam 4 bulan **naik ke Silver**.
  - Silver, Gold, dan Platinum yang lolos hanya **tetap**, walaupun totalnya melewati batas naik. Perpanjangan adalah kesempatan bertahan, dan Sales bisa naik di masa berikutnya.
- **Tanpa penjualan:** untuk Silver, Gold, dan Platinum, 2 bulan kalender berturut-turut tanpa DO (0 unit) dalam kategori itu menghasilkan rekomendasi **Freelance/keluar**, kapan pun terjadinya, tidak menunggu akhir masa.
- **Mulai masa evaluasi** *(usulan Claude, tidak dikoreksi pemilik)*: bulan mulai berlaku kategori, tapi paling awal bulan mulai karier dealer (`sales_points_career_starts_on`, Desember 2026). Masa berikutnya langsung mulai sesudah masa sebelumnya selesai, termasuk bulan perpanjangan, selama kategori tidak berubah. Penetapan kategori baru oleh Admin selalu memulai masa baru.

## Pendekatan yang dipertimbangkan

| | Cara | Trade-off |
|---|---|---|
| **A (dipilih)** | Batas disimpan di aturan kategori per bulan yang sudah ada; progres dan rekomendasi dihitung langsung saat halaman dibuka dari poin DO yang sudah difoto dan riwayat kategori | Tanpa tabel baru atau job. Stabil karena poin dan aturan sudah dibekukan. DO yang dibatalkan ikut mengubah hasil, dan itu memang benar. |
| B | Batas SK ditulis di kode | Paling sedikit kode, tapi melanggar keputusan bahwa semua angka SK bisa diubah Admin. |
| C | Rekap tutup bulan disimpan ke tabel | Ada catatan permanen, tapi perlu job terjadwal dan aturan buka ulang. Sudah ditolak di desain Poin Sales karena alasan yang sama. |

Pemilik memilih **A** (1 Desember 2026).

## Desain

### 1. Batas evaluasi di aturan kategori

Setiap kategori di `sales_point_rule_sets.categories` menjadi:

| Kunci | Trainee | Silver | Gold | Platinum | Arti |
|---|---|---|---|---|---|
| `monthly_target` | 20 | 30 | 45 | 65 | sudah ada |
| `evaluation_months` | 3 | 6 | 6 | 6 | sudah ada |
| `promote_minimum` | 60 | 181 | 271 | null | naik bila poin masa ≥ |
| `stay_minimum` | null | 160 | 225 | 360 | tetap bila poin masa ≥ |
| `extended_minimum` | 80 | 160 | 225 | 360 | setelah perpanjangan, turun bila < |

- `evaluation_minimum` (60/150/225/360) belum pernah dipakai dan **digantikan** oleh tiga kunci di atas. Migrasi data menulis ulang JSON **semua** baris rule set dealer: membuang `evaluation_minimum` dan mengisi tiga kunci baru dengan nilai SK. Penulisan ulang ini aman karena kunci lama belum pernah memengaruhi angka apa pun. *(Keputusan Claude.)*
- Nilai null berarti tahap itu tidak ada untuk kategori tersebut: Platinum tidak bisa naik, dan Trainee tidak punya status "tetap".
- Admin mengubah batas-batas ini di form aturan yang sudah ada (Pengaturan Dealer → Kategori & Poin Sales), dengan validasi yang sama seperti kolom lain (bilangan bulat 0–999, atau kosong untuk tahap yang tidak ada). Label form memakai bahasa SK: "Naik bila ≥", "Tetap bila ≥", "Setelah perpanjangan, turun bila <".
- **Aturan yang dipakai satu masa evaluasi** adalah rule set yang berlaku di **bulan pertama** masa itu. Perubahan Admin di tengah masa tidak menggeser target yang sedang dikejar Sales. *(Keputusan Claude.)*

### 2. Perhitungan evaluasi

Layanan baru (mis. `SalesEvaluation`) menghitung untuk satu Sales pada bulan acuan M:

1. Ambil kategori yang berlaku di M dan bulan mulainya (riwayat `sales_category_assignments`). Tanpa kategori → tidak ada evaluasi.
2. Mulai = max(bulan mulai kategori, bulan mulai karier). Potong menjadi masa-masa berurutan sepanjang `evaluation_months` (+1 bulan bila masa itu diperpanjang) sampai ketemu masa yang memuat M.
3. Poin per bulan diambil dengan **cara rekap yang sama dengan `SalesPoints`** (DO terealisasi, foto poin, aturan Fleet per bulan). Hasilnya per Sales per bulan, dan dihitung sekali untuk semua Sales yang tampil, bukan per Sales per bulan.
4. Status masa:
   - **Berjalan:** M belum akhir masa. Tampilkan poin kumulatif, sisa poin untuk tetap dan untuk naik, dan bulan ke-x dari n.
   - **Akhir masa** (bulan ke-n sudah selesai): rekomendasi naik, tetap, atau perpanjang sesuai tabel aturan.
   - **Perpanjangan:** bulan ke-n+1. Setelah selesai, poin total masa dibandingkan dengan `extended_minimum`:
     - Trainee: ≥ 80 naik ke Silver; di bawah itu Freelance/keluar.
     - Kategori lain: di atas batas tetap; di bawah batas turun. Silver turun ke Trainee, atau Freelance/keluar bila riwayatnya sudah pernah Silver → Trainee.
     - `promote_minimum` tidak diperiksa lagi.
5. Pemeriksaan "tanpa penjualan" (Silver, Gold, Platinum): ada 2 bulan kalender lengkap berturut-turut dengan 0 unit sejak masa mulai → rekomendasi Freelance/keluar. Bila bulan terakhir yang lengkap bernilai 0 unit, tampilkan peringatan dini: "Satu bulan lagi tanpa penjualan = keluar".
6. Bulan berjalan (belum selesai) dihitung untuk progres, tapi rekomendasi akhir masa baru keluar setelah bulan terakhir masa itu selesai.

**Cakupan poin evaluasi** *(keputusan Claude)*: evaluasi memakai **semua DO Sales itu di dealer**, tanpa saringan visibilitas penonton, supaya Supervisor, BM, Admin, dan Sales melihat hasil yang sama walaupun Sales pernah pindah tim. Cakupan peran hanya menentukan **Sales mana** yang tampil, bukan poin mana yang dihitung. Kolom poin bulanan di halaman Poin Sales tetap mengikuti saringan yang ada. Jadi untuk Sales yang pindah tim, Supervisor bisa melihat poin bulanan yang lebih kecil daripada poin di kolom Evaluasi. Itu wajar dan diberi keterangan di rincian. Konsekuensinya, rekap poin per bulan di `SalesPoints` dipisah menjadi rekap dealer-wide (dipakai bersama) ditambah saringan visibilitas untuk tabel bulanan.

**Tanpa penjualan** *(keputusan Claude)*: bulan-bulan nol dihitung berturut-turut **dalam kategori yang sama** sejak mulai (paling awal bulan mulai karier), melintasi batas masa. Pemeriksaan ini tidak mengakhiri masa. Rekomendasinya muncul di samping status masa dan diprioritaskan di atas rekomendasi akhir masa.

**Riwayat "pernah turun dari Silver ke Trainee"** *(keputusan Claude)*: dibaca dari baris `sales_category_assignments` yang tersimpan. Pasangan berurutan Silver → Trainee di mana pun dalam riwayat dihitung, termasuk Gold → Silver → Trainee. Penimpaan di bulan yang sama tidak meninggalkan baris, jadi tidak dihitung.

**Beban query:** status masa sekarang bergantung pada apakah masa-masa sebelumnya diperpanjang. Karena itu, poin per bulan dimuat **sekali** untuk rentang dari mulai kategori terlama yang relevan sampai M, untuk semua Sales yang tampil, lalu masa-masa disusun di PHP.

Penjualan dihitung dari **unit DO**, bukan poin. DO dengan model bernilai 0 poin tetap dihitung sebagai penjualan. *(Keputusan Claude.)*

Rekomendasi menunggu Admin. Kalau Admin tidak mengubah kategori, masa berikutnya tetap dimulai sesudah masa itu selesai, dan rekomendasi lama tetap terlihat di riwayat rincian. *(Keputusan Claude.)*

### 3. Badge medali

Komponen bersama `SalesCategoryBadge` berisi ikon `Medal` (lucide, sudah dipakai di navigasi) yang diwarnai, ditambah nama kategori.

| Kategori | Warna medali |
|---|---|
| Trainee | abu-abu |
| Silver | perak |
| Gold | emas |
| Platinum | biru muda keperakan |

Warna harus terbaca di tema terang dan gelap. Di tempat sempit, badge boleh hanya ikon, dengan nama kategori sebagai teks aksesibel dan tooltip.

### 4. Tempat tampil

| Tempat | Siapa | Isi |
|---|---|---|
| Kartu "Poin bulan ini" di dashboard | Sales | Badge, poin/target bulanan (sudah ada), bilah progres masa evaluasi dengan penanda "tetap" dan "naik", sisa poin, dan peringatan tanpa penjualan |
| Grafik kinerja per Sales di dashboard | Supervisor, BM | Badge di samping nama Sales (field kategori ditambahkan ke baris `TeamPerformance` per Sales) |
| Tabel halaman Poin Sales | Semua peran sesuai cakupan yang ada | Teks kategori diganti badge, ditambah kolom **Evaluasi** ringkas, mis. "Bulan 2/6 · 62 poin · tetap ≥ 160". Rincian baris menampilkan poin per bulan masa itu. |
| Pengaturan Dealer → Kategori & Poin Sales | Admin | Bagian **Rekomendasi**: Sales aktif yang perlu tindakan, yaitu rekomendasi **naik, turun, atau keluar** dari masa yang sudah selesai atau dari aturan tanpa penjualan. Rekomendasi "tetap" dan "perpanjang" tidak masuk daftar karena tidak butuh tindakan, tapi tetap terlihat di kolom Evaluasi. Isinya rekomendasi, alasan (angka vs batas), poin per bulan, dan riwayat kategori. Admin menindaklanjuti lewat form penetapan kategori yang sudah ada. Rekomendasi hilang dari daftar setelah Admin membuat penetapan apa pun (kategori sama atau berbeda) dengan bulan mulai sesudah masa itu selesai, atau setelah Sales dinonaktifkan. Kalau diabaikan, rekomendasi tetap tampil. *(Keputusan Claude.)* |

Gambaran kartu Sales:

```
🏅 Silver · Evaluasi Des 2026 – Mei 2027 · bulan ke-2 dari 6
██████░░░░░░░░░░░░░░  62 poin
                 ▲ tetap 160    ▲ naik ke Gold 181
⚠ Bulan lalu tanpa penjualan. Satu bulan lagi tanpa penjualan = keluar.
```

Akses mengikuti halaman Poin Sales yang ada: Sales hanya dirinya sendiri, Supervisor hanya timnya, BM dan Admin semua Sales di dealer.

## Batasan

- Poin per bulan wajib memakai rekap `SalesPoints` yang sama, bukan query baru dengan aturan sendiri.
- Data per dealer (`dealer_id`).
- Migrasi data di production dijalankan sebelum rilis, dengan backup lebih dulu (aturan repo).
- Dashboard tidak boleh menjadi lambat: evaluasi dihitung sekali per request untuk semua Sales yang tampil.

## Sisa untuk builder

- Nama layanan, bentuk props, dan susunan kolom tepat di halaman Poin Sales.
- Kode warna tepat medali di tema terang dan gelap.
- Apakah perhitungan poin per bulan diambil dengan memperluas `SalesPoints` ke rentang bulan atau memanggilnya per bulan, selama hasilnya sama dan jumlah query tetap kecil.
- Pembaruan dokumen agent (PRD requirement ID, `knowledge.md` untuk "masa evaluasi", "perpanjangan", "rekomendasi kategori", `memory.md`), sesuai `AGENTS.md`.
- Pembaruan selector browser test bila tampilan yang diuji berubah.
- Test minimal:
  - Batas tepat di setiap ambang (Trainee 59/60, Silver 159/160/180/181).
  - Celah menghasilkan perpanjang.
  - Setelah perpanjangan: turun dan tetap.
  - Silver turun ke Trainee untuk kedua kalinya → Freelance/keluar.
  - 2 bulan tanpa DO.
  - Poin sebelum Desember 2026 tidak dihitung.
  - Perubahan aturan di tengah masa tidak mengubah masa itu.
  - Sales tanpa kategori tidak mendapat badge atau progres.
  - Batas akses per peran.
