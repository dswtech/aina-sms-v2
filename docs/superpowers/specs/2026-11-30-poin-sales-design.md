# Poin Penjualan dan Grading Bulanan Sales — Desain

Tanggal: 30 November 2026
Sumber: SK 001/MKT/DCM/IV/2022 tentang Kategori Target, Incentive, Remunerasi Wiraniaga (berlaku 8 Juli 2024).

## Maksud dan alasan

Dealer menilai wiraniaga dengan **poin**, bukan hanya unit. Setiap tipe mobil punya nilai poin, dan setiap sales punya kategori (Trainee, Silver, Gold, Platinum) dengan target poin per bulan. Pemilik ingin sistem menghitung poin ini supaya sales **mengejar target poin**, dan setiap sales **dinilai (grading) tiap bulan**.

Sistem sudah berjalan di production sekitar satu bulan. Realisasi saat ini dihitung dalam unit dari riwayat stage DO (`StageHistory::realizedDo`). Poin menjadi ukuran baru di samping unit, dan tidak menggantikannya.

## Tujuan

1. Setiap DO yang terealisasi menghasilkan poin sesuai model mobilnya. Sales tidak perlu input tambahan.
2. Setiap Sales punya kategori dan riwayatnya. Admin yang menentukan kategori.
3. Tampilan grading bulanan per Sales: poin bulan itu, target kategori, persentase capaian, dan pita capaian.
4. Semua angka SK (poin per model, target per kategori, minimum masa evaluasi) diisi sebagai nilai awal dan bisa diubah Admin.

## Non-goal (fase ini)

- Perhitungan rupiah insentif (poin × tarif dasar × faktor progresif). Fase berikutnya.
- Penentuan kategori otomatis, termasuk usulan promosi/degradasi di akhir masa evaluasi dan aturan "2 bulan berturut-turut tanpa penjualan". Fase berikutnya. Datanya sudah disiapkan oleh fase ini.
- Kategori Freelance, Sales Counter, insentif non-Toyota, dan gaji/tunjangan.
- Kolom target bulanan Counter yang dicoret di SK.

## Anti-goal (gagal walaupun "jalan")

- Admin mengubah poin satu model, lalu poin bulan-bulan lalu ikut berubah.
- Bulan lalu dinilai memakai kategori yang berlaku hari ini, bukan kategori yang berlaku saat itu.
- Sales tanpa kategori di suatu bulan ditampilkan 0% atau "di bawah 100%". Yang benar: "belum ada kategori".
- Angka unit DO di halaman poin berbeda dengan realisasi unit di halaman Target untuk bulan dan sales yang sama.
- Perubahan ini mengubah perilaku target unit yang sudah ada.

## Batasan

- Atribusi DO ke sales dan bulan mengikuti cara realisasi unit yang sudah ada (DO terealisasi, tidak dibatalkan, bulan dari tanggal DO). Poin tidak boleh punya aturan atribusi sendiri.
- Pola foto saat DO sudah ada (`TransactionSnapshots::capture`, kolom `area_snapshot` dan `financing_snapshot` di `stage_histories`). Poin mengikuti pola itu, termasuk kunci dealer supaya satu DO melihat konfigurasi yang konsisten.
- Data per dealer (`dealer_id`), sama seperti master kendaraan.
- Aturan repo: migrasi di production dijalankan sebelum rilis, dengan backup lebih dulu.

## Pendekatan yang dipertimbangkan

| | Cara | Trade-off |
|---|---|---|
| A | Hitung langsung tiap halaman dibuka, dari master kendaraan saat ini | Kode paling sedikit, tapi edit master mengubah riwayat. Berbahaya untuk evaluasi karier 3–6 bulan. |
| **B (dipilih)** | Simpan poin dasar model di riwayat DO saat DO; aturan Fleet diterapkan saat rekap | Riwayat stabil, memakai pola foto yang sudah ada, tanpa job tutup bulan. |
| C | Hitung langsung bulan berjalan, bekukan ke tabel rekap tiap akhir bulan | Riwayat stabil, tapi perlu job terjadwal dan aturan buka ulang kalau DO dibatalkan setelah tutup bulan. |

Pemilik memilih **B** (30 November 2026).

## Keputusan pemilik

- Hanya kolom **Salesman** di tabel poin SK yang dipakai.
- Target poin bulanan per kategori (kolom Sales tabel II): Trainee **20**, Silver **30**, Gold **45**, Platinum **65**.
- Angka di tabel karier halaman 4 adalah **minimum per kategori per masa evaluasi**: Trainee 60 (3 bulan), Silver 150 (6 bulan), Gold 225 (6 bulan), Platinum 360 (6 bulan). Kolom keterangan berisi aturan naik/turun, dan baru dipakai di fase karier.
- Semua nilai awal mengikuti SK dan bisa diubah Admin.
- Kategori setiap Sales ditentukan oleh Admin. Saat pertama deploy, Admin mengisinya manual.
- Model yang tidak ada di SK (**Veloz, Vios, Camry, Hiace**) bernilai **0** sampai Admin mengisinya.
- Poin DO sebelum deploy (bulan November) tetap dihitung dan ditampilkan, tapi **tidak dipakai untuk penentuan karier**. Poin untuk karier mulai dihitung **1 Desember 2026**.

## Desain

### 1. Poin per model (master kendaraan)

Tambahkan kolom poin (bilangan bulat ≥ 0, default 0) pada `vehicle_models`. Admin mengubahnya di halaman Pengaturan Dealer → Kendaraan yang sudah ada, di form model yang sama.

Nilai awal untuk katalog yang ada *(pemetaan diajukan Claude dan tidak dikoreksi pemilik; pemilik menetapkan nilai untuk model tanpa SK)*:

| Model katalog | Baris SK | Poin |
|---|---|---|
| Avanza | Avanza | 15 |
| Agya | Agya | 10 |
| Rush | Rush | 15 |
| Yaris, Yaris Cross | Yaris | 20 |
| Raize | Raize | 15 |
| Hilux Single Cab, Hilux Double Cab | Hilux | 20 |
| Hilux Rangga | Rangga | 15 |
| Corolla Altis, Corolla Cross | Corolla | 15 |
| Innova Zenix | Innova | 15 |
| Fortuner | Fortuner | 25 |
| Calya | Cayla | 10 |
| Voxy, Alphard | Alphard/Voxy/LC | 25 |
| Veloz, Vios, Camry, Hiace | — | 0 |

Model yang dibuat Admin belakangan mulai dari 0. Sienta dan Land Cruiser ada di SK tapi tidak ada di katalog. Kalau Admin menambahkannya, Admin juga mengisi poinnya. Pemetaan di atas hanya diterapkan ke baris yang namanya cocok (tidak peka huruf besar/kecil). Model yang sudah diganti namanya oleh Admin dibiarkan 0.

### 2. Foto poin saat DO

Saat DO terealisasi, simpan poin model saat itu di baris DO pada `stage_histories`, di tempat yang sama dengan `area_snapshot` dan `financing_snapshot`. Kalau model deal tidak ditemukan di master, poinnya 0.

Isi ulang (backfill) dalam migrasi untuk DO yang sudah ada, memakai poin master setelah nilai awal di atas diisi.

### 3. Aturan Fleet (diterapkan saat rekap)

Kalau dalam satu bulan kalender ada **3 DO terealisasi atau lebih untuk customer yang sama**, setiap DO tersebut bernilai **15 poin**, menggantikan poin modelnya. "Customer yang sama" = `customer_id` yang sama, dihitung di seluruh dealer tanpa melihat sales mana yang menjual. *(Pemilik mengonfirmasi `customer_id` sebagai "nama pemesan" di SK, 30 November 2026. Pembelian fleet dianggap tercatat sebagai satu customer.)* Nilai 15 adalah pengaturan dealer yang bisa diubah Admin, begitu juga ambang 3 unit.

Karena unit ketiga mengubah nilai dua unit sebelumnya, aturan ini tidak difoto per DO dan dihitung saat rekap dari DO bulan itu. Angka 15 dan ambang 3 unit disimpan **bersama aturan kategori yang berlaku per bulan** (lihat bagian 4), jadi perubahan oleh Admin tidak mengubah bulan-bulan lalu.

### 4. Kategori dan aturannya

**Aturan kategori per dealer**, diisi dari SK dan bisa diubah Admin:

| Kategori | Target poin/bulan | Masa evaluasi | Minimum per masa evaluasi |
|---|---|---|---|
| Trainee | 20 | 3 bulan | 60 |
| Silver | 30 | 6 bulan | 150 |
| Gold | 45 | 6 bulan | 225 |
| Platinum | 65 | 6 bulan | 360 |

Masa evaluasi dan minimum hanya disimpan di fase ini, belum dipakai.

Aturan ini (termasuk nilai dan ambang Fleet) punya **bulan mulai berlaku**. Perubahan oleh Admin berlaku mulai bulan berjalan atau bulan sesudahnya, dan bulan-bulan sebelumnya tetap dinilai dengan aturan lama. *(Keputusan Claude, supaya grading yang sudah lewat tidak berubah diam-diam.)*

**Riwayat kategori per Sales:** setiap baris berisi sales, kategori, dan **bulan mulai berlaku**. Kategori sebuah bulan adalah baris terakhir yang mulai berlaku pada atau sebelum bulan itu. Admin bisa menetapkan atau mengganti kategori dengan memilih bulan mulai berlaku. Setiap perubahan dicatat di audit log, mengikuti pola `AuditRecorder` yang sudah ada.

Untuk deploy pertama, Admin mengisi kategori semua Sales dengan bulan mulai berlaku November 2026, supaya November juga bisa dinilai.

Batas tanggal *(keputusan Claude)*:
- Kategori **pertama** seorang Sales boleh dimulai dari bulan mana pun sejak November 2026.
- Perubahan sesudahnya hanya boleh mulai bulan berjalan atau sesudahnya, supaya bulan yang sudah dinilai tidak ikut berubah.
- Baris riwayat tidak diedit atau dihapus. Untuk mengoreksi, Admin menambah baris baru. Pengecualian: baris yang bulan mulainya belum lewat boleh dihapus.

**Tanggal mulai karier:** simpan 1 Desember 2026 sebagai pengaturan dealer ("poin dihitung untuk karier mulai"). Fase ini hanya menyimpan dan menampilkannya.

### 5. Grading bulanan

Untuk setiap Sales dan setiap bulan:

- **Poin** = jumlah poin DO terealisasi bulan itu setelah aturan Fleet.
- **Unit** = jumlah DO terealisasi. Atribusinya memakai cara `TargetHistory` (Laporan Pencapaian Target): satu deal per bulan Jakarta, dikreditkan ke `sales_id` dan `team_id` pada deal. Angkanya harus sama dengan kolom realisasi per Sales di laporan itu. *(Keputusan Claude.)*
- Yang tampil di suatu bulan: Sales yang punya DO atau kategori di bulan itu, termasuk Sales yang sekarang sudah keluar atau nonaktif. Supervisor melihat Sales berdasarkan tim pada deal, seperti `TargetHistory`.
- **Target** = target poin bulanan dari kategori yang berlaku bulan itu.
- **Capaian** = poin ÷ target.
- **Pita**: di bawah 100%, ≥100%, ≥110%, ≥120%. Pita ini sama dengan tangga faktor progresif SK, jadi fase rupiah nanti bisa langsung memakainya.
- Sales tanpa kategori di bulan itu: poin tetap tampil, target dan capaian tampil "belum ada kategori".

### 6. Tampilan dan akses *(keputusan Claude, silakan dikoreksi)*

Halaman baru **"Poin Sales"** di bawah Analitik, dengan pemilih bulan. Isinya tabel per Sales: nama, kategori, unit, poin, target, capaian %, dan pita. Barisnya bisa dibuka untuk melihat rincian DO beserta poin tiap unit dan tanda Fleet.

- **Sales:** hanya baris dirinya sendiri, ditambah ringkasan kecil di Beranda: "Poin bulan ini X / target Y".
- **Supervisor:** Sales di timnya.
- **Branch Manager:** semua Sales di dealer.
- **Admin:** semua Sales, plus layar pengaturan kategori Sales dan aturan kategori.

Angka poin bukan angka target management, jadi pembatasan ORG-06 tidak berlaku.

## Sisa untuk builder

- Nama tabel, kolom, dan route. Penempatan menu tepatnya di navigasi.
- Apakah foto poin disimpan sebagai kolom angka sendiri atau di dalam snapshot JSON. Saran: kolom angka sendiri, karena dijumlahkan.
- Cara rekap yang efisien (satu query per bulan untuk semua Sales yang terlihat).
- Kalau sales menyimpan DO ulang atau DO dibatalkan lalu direalisasi lagi, ikuti perilaku realisasi unit yang ada. Foto diambil di baris DO yang terealisasi.
- Pembaruan dokumen agent (PRD requirement ID, knowledge.md untuk istilah "poin", "kategori", "Fleet", memory.md), sesuai `AGENTS.md`.
- Test: poin foto tidak berubah setelah master diedit; Fleet tepat di 2 vs 3 DO; kategori berganti di tengah tahun memakai target yang benar per bulan; sales tanpa kategori tidak tampil 0%; angka unit sama dengan halaman Target; batas akses per peran.
