# PRD — Sistem Pengelolaan Sales Dealer

| Item | Keterangan |
|---|---|
| Dokumen | PRD — Sistem Pengelolaan Sales Dealer |
| Versi | v1.0 |
| Tanggal | 28 Oktober 2026 |
| Disetujui | 30 Oktober 2026 |
| Disusun oleh | Product Owner dan Product Engineering |
| Audiens | Product Owner, operasional dealer, engineering, dan QA |
| Status | Disetujui sebagai baseline produk |

| Item | Keterangan |
|---|---|
| Nama kerja | DealDrive Supervisor |
| Cakupan | Fondasi dan MVP inti |
| Requirement | 94 aktif |
| Prasyarat | Tidak ada aplikasi sebelumnya di repository |
| Aturan ID | ID asli dipertahankan dan tidak boleh digunakan ulang |

---

## 1. Ringkasan Eksekutif

Produk ini adalah web app internal dealer mobil untuk menyatukan pekerjaan Admin, Branch Manager, Supervisor, dan Sales dalam mengelola hubungan pelanggan serta proses penjualan. Nilai utamanya adalah memberi visibilitas yang sama kepada pihak yang tepat tanpa mengandalkan rekap spreadsheet atau permintaan pembaruan melalui chat satu per satu.

Sales mempunyai “Buku Pelanggan Saya” sebagai phonebook kerja: bukan hanya daftar nomor, tetapi tempat melihat riwayat hubungan, transaksi, kontak terakhir, dan tindak lanjut berikutnya. Sales mencatat lead dan memperbarui perkembangannya. Supervisor melihat pipeline tim, menemukan lead yang stagnan, memberi coaching pada transaksi yang memerlukan arahan, dan memantau target. Branch Manager membaca kinerja serta forecast lintas tim. Admin mengelola akun dan struktur organisasi.

MVP juga menyediakan weighted sales forecasting serta Analisis Sumber dan Model. Forecast bukan janji penjualan, melainkan perkiraan berbobot yang membantu Supervisor dan Branch Manager melihat risiko kekurangan target lebih awal. Analisis membantu dealer memahami asal lead dan model kendaraan yang menghasilkan kemajuan penjualan.

## 2. Latar Belakang & Permasalahan

Supervisor saat ini perlu meminta pembaruan melalui chat atau telepon untuk mengetahui posisi setiap calon pelanggan. Informasi lead, hasil follow-up, status SPK, dan alasan lost mudah tersebar pada percakapan pribadi atau file yang berbeda. Akibatnya, lead dapat terlupakan, coaching tidak terdokumentasi, dan laporan untuk Branch Manager membutuhkan penggabungan manual.

Target hanya menunjukkan apa yang ingin dicapai, sedangkan realisasi baru menjelaskan apa yang sudah terjadi. Tanpa forecast, Supervisor mengetahui risiko kekurangan target terlalu terlambat. Sistem yang dibangun harus menunjukkan pekerjaan yang perlu ditindaklanjuti hari ini sekaligus perkiraan hasil akhir periode.

UI referensi yang diperiksa membuktikan pola filter, tabel transaksi, status, pagination, dan floating detail sesuai dengan pekerjaan ini. Namun tampilan mobile referensi menyempitkan tabel dan dialog. Produk baru mengambil pola interaksinya tanpa membawa kelemahan responsif tersebut.

## 3. Tujuan & Batasan

### 3.1 Tujuan

| Sasaran | Ukuran keberhasilan |
|---|---|
| Memberi visibilitas pipeline tim | Supervisor dapat melihat seluruh lead tim beserta tahap dan aktivitas terakhir dari satu layar. |
| Membantu Sales mengelola relasi pelanggan | Sales dapat mengetahui siapa yang harus dihubungi, percakapan terakhir, dan langkah berikutnya dari Buku Pelanggan Saya. |
| Mencegah lead terlupakan | Lead tanpa aktivitas lebih dari tiga hari ditandai dan dapat difilter. |
| Mempercepat pembaruan lapangan | Sales dapat memperbarui satu lead dalam waktu maksimal 60 detik pada ponsel. |
| Mendokumentasikan coaching | Arahan dan balasan terkait transaksi tersimpan dalam timeline yang dapat diaudit. |
| Memberi peringatan target lebih awal | Dashboard menampilkan target, realisasi, forecast, dan gap per Sales serta tim. |
| Mengurangi pekerjaan rekap | Branch Manager dapat membaca kinerja lintas tim tanpa meminta rekap manual dari setiap Supervisor. |
| Menjelaskan pola penjualan | Supervisor dan Branch Manager dapat membandingkan sumber lead dan model kendaraan berdasarkan periode yang sama. |

### 3.2 Batasan

| Batasan | Keterangan |
|---|---|
| Satu dealer | MVP menangani satu dealer dengan banyak tim; multi-cabang/grup dealer belum termasuk. |
| Web app online | MVP bukan aplikasi native, bukan PWA, dan tidak menyediakan offline sync. |
| Forecast berbobot | MVP tidak menggunakan AI dan belum belajar otomatis dari data historis. |
| Coaching berbasis teks | Lampiran gambar dan dokumen belum didukung pada conversation MVP. |
| Belum menggantikan DMS | Stok kendaraan, akuntansi, pembayaran, dan master kendaraan lengkap bukan cakupan MVP. |
| Modul operasional lanjutan | Leasing, document tracker, delivery calendar, dan laporan otomatis lengkap masuk fase berikutnya. |
| Tidak ada registrasi publik | Akun dibuat melalui undangan Admin untuk menjaga keanggotaan dealer. |

## 4. Pengguna & Peran

Hierarki organisasi: `Admin → Branch Manager → Supervisor → Sales`.

| Peran | Cakupan | Larangan kritis |
|---|---|---|
| Admin | Mengelola akun, role, tim, penempatan pengguna, dan konfigurasi dealer; membaca conversation untuk audit. | Tidak boleh melihat atau menyimpan password pengguna dalam bentuk terbaca. |
| Branch Manager | Membaca dashboard, forecast, dan laporan seluruh tim dalam dealer. | Tidak boleh mengubah lead, pipeline, target operasional, atau membaca conversation coaching. |
| Supervisor | Mengelola target, pembagian lead, pipeline, dan coaching pada tim yang ditugaskan. | Tidak boleh membaca atau mengubah data tim Supervisor lain. |
| Sales | Membuat dan memperbarui lead/transaksi yang ditugaskan kepadanya; membaca dan membalas coaching terkait. | Tidak boleh melihat data Sales lain kecuali transaksi resmi ditugaskan kepadanya. |

Kewenangan selalu ditentukan server dari user yang login dan hubungan organisasinya. Client tidak boleh menentukan cakupan akses dengan mengirim dealer atau team ID yang tidak diverifikasi.

## 5. Konsep Utama

| Konsep | Penjelasan |
|---|---|
| Lead | Calon pelanggan yang baru tercatat. |
| Transaksi | Rekam perjalanan satu peluang penjualan milik pelanggan, kendaraan yang diminati, Sales penanggung jawab, dan tahap saat ini. |
| Pipeline stage | Lead, Prospect, Hot Prospect, SPK, DO, atau Lost. |
| Aktivitas | Tindakan bermakna pada transaksi, misalnya follow-up, perubahan tahap, penugasan, atau komentar. |
| Stagnant | Transaksi aktif tanpa aktivitas lebih dari tiga hari kalender. |
| Target | Hasil penjualan yang ingin dicapai pada periode tertentu. |
| Realisasi | Transaksi dengan kejadian DO yang sah pada periode tersebut. |
| Forecast | Perkiraan hasil akhir dari realisasi ditambah nilai berbobot transaksi aktif. |
| Conversation | Timeline komentar Sales/Supervisor dan aktivitas sistem pada satu transaksi. |
| Coaching | Arahan Supervisor yang terkait dengan keadaan nyata sebuah transaksi. |
| Customer | Identitas orang atau badan yang menjadi pusat hubungan pelanggan dan dapat mempunyai lebih dari satu transaksi. |
| Buku Pelanggan Saya | Daftar pelanggan yang sedang ditugaskan kepada seorang Sales, dilengkapi riwayat, kontak terakhir, dan tindak lanjut berikutnya. |
| Customer assignment | Penugasan pengelolaan hubungan pelanggan kepada Sales; data tetap merupakan aset dealer dan bukan milik pribadi Sales. |
| Next follow-up | Waktu dan rencana tindakan berikutnya untuk menjaga pelanggan tidak terlupakan. |

### Target, realisasi, dan forecast

| Istilah | Menjawab |
|---|---|
| Target | Berapa unit yang ingin dicapai? |
| Realisasi | Berapa unit yang sudah selesai? |
| Forecast | Berapa unit yang kemungkinan tercapai berdasarkan pipeline sekarang? |
| Gap | Berapa selisih yang masih harus dikejar? |

## 6. Alur Proses

### 6.1 Undangan dan penempatan pengguna

| # | Pelaku | Tindakan | Keadaan sesudahnya |
|---:|---|---|---|
| 1 | Admin | Membuat undangan dengan role dan penempatan organisasi. | Undangan aktif dan belum digunakan. |
| 2 | Sistem | Mengirim tautan undangan melalui email. | Penerima memperoleh tautan sekali pakai. |
| 3 | Pengguna | Membuka undangan dan menetapkan password. | Akun aktif dengan role dan cakupan yang sudah ditetapkan. |
| 4 | Admin | Mengubah tim atau menonaktifkan akun bila diperlukan. | Akses berikutnya mengikuti penempatan terbaru. |

Undangan kedaluwarsa atau sudah digunakan harus ditolak. Tidak ada registrasi mandiri.

### 6.2 Lead sampai hasil akhir

| # | Pelaku | Tindakan | Keadaan sesudahnya |
|---:|---|---|---|
| 1 | Sales/Supervisor | Mencatat lead atau mengimpor data yang valid. | Transaksi berada pada tahap Lead dan mempunyai Sales penanggung jawab. |
| 2 | Sales | Mencatat follow-up dan mengubah tahap sesuai hasil nyata. | Timeline dan aktivitas terakhir diperbarui. |
| 3 | Supervisor | Memantau transaksi serta memberi coaching. | Sales menerima notifikasi dan dapat membalas di transaksi yang sama. |
| 4 | Sales/Supervisor | Mendorong transaksi melalui Prospect, Hot Prospect, dan SPK. | Riwayat tahap tersimpan tanpa menimpa kejadian sebelumnya. |
| 5 | Sales/Supervisor | Mencatat DO setelah PO, DP, dan Unit dikonfirmasi, atau menutup peluang sebagai Lost. | Transaksi keluar dari pipeline aktif. DO masuk realisasi dan Lost menyimpan alasan. |
| 6 | — | Dihapus: konfirmasi Delivery bukan lingkup kerja pengguna saat ini ([ADR 010](adr/ADR-010-remove-delivery-stage.md)). | — |

### 6.3 Forecast dan tindak lanjut

| # | Pelaku | Tindakan | Keadaan sesudahnya |
|---:|---|---|---|
| 1 | Sistem | Mengambil realisasi, transaksi aktif, dan bobot tahap untuk periode terpilih. | Forecast dihitung dari sumber yang sama dengan dashboard. |
| 2 | Supervisor | Membaca gap dan transaksi berpeluang closing. | Supervisor menentukan prioritas follow-up dan coaching. |
| 3 | Branch Manager | Membaca forecast lintas tim. | Risiko pencapaian dapat dibahas sebelum akhir periode. |

### 6.4 Hubungan pelanggan dan peluang baru

| # | Pelaku | Tindakan | Keadaan sesudahnya |
|---:|---|---|---|
| 1 | Sales/Supervisor | Membuka atau mencari pelanggan sebelum membuat lead. | Sistem menampilkan kemungkinan data pelanggan yang sudah ada. |
| 2 | Sales | Membuka Buku Pelanggan Saya. | Sales melihat pelanggan yang ditugaskan, kontak terakhir, dan tindak lanjut berikutnya. |
| 3 | Sales | Menghubungi pelanggan melalui telepon/WhatsApp lalu mencatat hasilnya. | Aktivitas hubungan dan waktu kontak terakhir diperbarui. |
| 4 | Sales | Menjadwalkan follow-up atau membuat peluang baru untuk pelanggan lama. | Satu pelanggan dapat mempunyai beberapa transaksi tanpa menggandakan identitasnya. |
| 5 | Supervisor/Admin | Menugaskan ulang pelanggan bila terjadi perpindahan tanggung jawab. | Sales baru memperoleh akses dan riwayat penugasan lama tetap dapat diaudit. |

### 6.5 Jalur yang tidak berakhir normal

- Lead duplikat diperingatkan sebelum disimpan; pengguna dapat membatalkan atau melanjutkan bila memang pelanggan mempunyai transaksi berbeda.
- Perubahan tahap yang tidak diizinkan ditolak dan tidak membuat riwayat baru.
- Lost tanpa alasan ditolak.
- CSV dengan baris tidak valid tidak langsung disimpan; pengguna melihat preview dan kesalahan per baris.
- Komentar dari pengguna tanpa akses ditolak tanpa membocorkan keberadaan transaksi.
- Undangan kedaluwarsa, sudah digunakan, atau untuk akun nonaktif ditolak.
- Kegagalan email tidak membatalkan komentar yang sudah tersimpan; notifikasi email dapat dicoba ulang.

## 7. Kebutuhan Fungsional

### 7.1 Authentication & Identity (`IAM`)

| ID | Kebutuhan | Prioritas |
|---|---|---|
| IAM-01 | **Pengguna wajib login sebelum mengakses data dealer.** Semua route produk dilindungi server-side agar URL langsung tidak melewati autentikasi. | M |
| IAM-02 | **Admin dapat mengundang pengguna dengan role dan penempatan yang sudah ditentukan.** Penerima tidak memilih sendiri role atau timnya. | M |
| IAM-03 | **Tautan undangan hanya dapat digunakan satu kali dan memiliki masa berlaku.** Undangan yang tidak lagi sah harus ditolak tanpa mengaktifkan akun. | M |
| IAM-04 | **Admin dapat menonaktifkan akun tanpa menghapus riwayat pekerjaannya.** Data audit harus tetap menunjuk pelaku aslinya, termasuk saat Admin "login sebagai" (IAM-09). | M |
| IAM-05 | **Setiap request data wajib melewati pemeriksaan role dan cakupan organisasi.** Menyembunyikan menu saja tidak dianggap sebagai pengamanan. | M |
| IAM-06 | **Password tidak pernah dapat dibaca kembali oleh Admin atau role lain.** Reset menggunakan alur token, bukan menampilkan password lama. | M |
| IAM-07 | **Registrasi publik tidak disediakan pada MVP.** Keanggotaan dealer hanya berasal dari undangan Admin. | W |
| IAM-08 | **Username akun baru dibuat otomatis dari nama lengkap saat undangan dibuat.** Hasilnya diawali huruf, 6–12 karakter huruf/digit, unik global, dan tidak memuat nama sistem atau brand; generator tidak mengganti username akun lama. Setiap pengguna boleh mengganti username-nya sendiri satu kali dari halaman Profil dengan aturan bentuk yang sama; nama lama tetap ditahan. Keputusan teknis: [ADR 007](adr/ADR-007-generated-usernames.md), [ADR 009](adr/ADR-009-user-chosen-username.md). | M |
| IAM-09 | **Admin dapat "login sebagai" pengguna aktif non-Admin di dealernya untuk melihat aplikasi persis seperti pengguna itu, hanya lihat.** Semua aksi tulis dan export ditolak di server, banner selalu tampil dengan tombol "Kembali ke Admin", dan mulai/selesai tercatat di audit dengan Admin sebagai pelaku. Keputusan teknis: [ADR 011](adr/ADR-011-read-only-impersonation.md). | S |
| IAM-10 | **Admin dapat membaca siapa mengubah apa di dealernya, beserta nilai sebelum dan sesudahnya, di halaman Log Audit.** Isinya perubahan transaksi, perpindahan tahap, pelanggan, kendaraan, poin Sales, target, akun, tim, dan pengaturan dealer; dapat dicari dan disaring menurut tanggal, pelaku, dan jenis, bawaan 30 hari terakhir. Perubahan poin mobil terakhir juga menampilkan DO yang poinnya terkunci di angka lain. Halaman hanya dibaca. Angka target management, markup, dan benchmark tidak ditampilkan (ORG-06). Login, export, ganti password, dan nilai lama sebelum pencatatan ini ada tidak termasuk. | S |

### 7.2 Organization & Team (`ORG`)

| ID | Kebutuhan | Prioritas |
|---|---|---|
| ORG-01 | **Sistem menyimpan satu dealer dengan banyak tim.** Struktur ini cukup untuk MVP tanpa memperkenalkan multi-cabang yang belum diperlukan. | M |
| ORG-02 | **Admin dapat membuat, mengubah nama, dan menonaktifkan tim.** Tim nonaktif tidak menerima transaksi baru tetapi riwayatnya tetap tersedia. Tim yang masih mempunyai Sales aktif tidak dapat dinonaktifkan sebelum semua Sales itu dipindahkan (keputusan pemilik, 25 November 2026). | M |
| ORG-03 | **Admin menempatkan Supervisor dan Sales ke tim.** Perubahan penempatan berlaku untuk akses berikutnya dan tidak mengubah penulis riwayat lama. Sales selalu mempunyai tim: Sales hanya dapat dipindahkan, tidak dilepas; Supervisor tetap dapat dilepas (keputusan pemilik, 25 November 2026). | M |
| ORG-04 | **Branch Manager dapat membaca kinerja seluruh tim.** Hak ini read-only dan tidak memberi kemampuan mengubah transaksi. | M |
| ORG-05 | **Supervisor hanya mengelola tim yang ditugaskan.** Penugasan lintas tim harus dilakukan Admin. | M |
| ORG-06 | **Target bulanan mengikuti target management → markup SPV → benchmark tim → alokasi personal Sales.** Supervisor mencatat target management bagi timnya, menetapkan markup nonnegatif, dan membagi benchmark secara rata sebagai default target personal desimal. SPV dapat menyesuaikan alokasi naik/turun dengan total minimal 100% dari benchmark; hitungan UI langsung diperbarui dan server memvalidasi ulang saat simpan. Pembagian ulang memerlukan aksi eksplisit. Perubahan anggota tidak mengubah target tersimpan: Sales keluar mempertahankan alokasi historis dan Sales baru menerima alokasi manual tanpa mengurangi target anggota lama, dengan saran prorata hari kerja Senin–Sabtu yang dapat disesuaikan masa adaptasi. Periode baru memakai anggota aktif sebagai dasar pembagian awal. Target belum diisi dibedakan dari nol; audit mencatat sebelum/sesudah, pelaku, dan waktu. Angka target management sebelum markup hanya boleh dibaca Supervisor dan Branch Manager; Admin dan Sales tidak menerima angka tersebut (kecuali Admin yang sedang "login sebagai" Supervisor/Branch Manager, IAM-09) maupun gap, selisih, persentase pencapaian, atau metadata markup yang dapat mengungkapnya. Sales tetap menerima target personalnya. Admin mendukung administrasi; Branch Manager tetap hanya baca. | S |
| ORG-07 | **Admin dapat melihat status undangan dan akun.** Tampilan membedakan invited, active, dan inactive. | S |

### 7.3 Customer & Lead (`CRM`)

| ID | Kebutuhan | Prioritas |
|---|---|---|
| CRM-01 | **Sales dapat membuat lead dengan identitas dan kebutuhan minimum pelanggan.** Form utama memuat nama, nomor telepon, kendaraan yang diminati, estimasi bulan pembelian/closing, sumber, dan catatan. Lead baru buatan Sales otomatis menjadi tanggung jawab Sales tersebut; Supervisor/Admin wajib memilih Sales aktif dalam cakupan organisasinya. Pembuat tetap tercatat sebagai pelaku, bukan otomatis sebagai PIC. Konfirmasi pelanggan lama mempertahankan penugasan yang sudah ada; pelanggan tanpa Sales aktif memerlukan pembaruan penugasan sebelum peluang baru dibuat. | M |
| CRM-02 | **Sistem memperingatkan kemungkinan duplikat berdasarkan nomor telepon ternormalisasi sebelum data pelanggan atau transaksi baru disimpan.** Pengguna dapat membatalkan atau memilih identitas pelanggan yang sudah ada untuk membuat transaksi berbeda tanpa menggandakan identitas maupun mengubah penugasan. Kandidat hanya ditampilkan sesuai akses terkini; jika pelanggan berada di luar akses Sales, penyimpanan ditahan dengan arahan ke Supervisor/Admin untuk pemeriksaan dan penugasan tanpa membuka identitas pelanggan. Server memeriksa ulang akses dan kecocokan nomor saat konfirmasi. | S |
| CRM-03 | **Sales hanya dapat melihat dan memperbarui lead yang ditugaskan kepadanya.** Data Sales lain tidak ikut terkirim ke client. | M |
| CRM-04 | **Supervisor dapat melihat dan menugaskan ulang lead dalam timnya.** Riwayat penugasan lama tetap tersimpan untuk audit. | M |
| CRM-05 | **Admin dapat membaca data yang diperlukan untuk audit dan dukungan.** Akses tersebut tidak menghapus batas akses role operasional lain. | M |
| CRM-06 | **Lead dapat dicari dan difilter berdasarkan periode, tahap, Sales, sumber, dan status stagnan.** Filter periode memakai tanggal tahap sah, dan filter tahap berarti transaksi pernah mencapai tahap itu dalam periode. Filter harus mempertahankan konteks ketika detail ditutup. | M |
| CRM-07 | **Data kontak sensitif tidak muncul pada dashboard agregat Branch Manager.** Branch Manager melihat metrik, bukan daftar kontak pelanggan pada MVP. | S |
| CRM-08 | **Customer disimpan terpisah dari transaksi dan dapat mempunyai lebih dari satu transaksi.** Peluang repeat order atau kebutuhan baru tidak boleh membuat identitas pelanggan terduplikasi. | M |
| CRM-09 | **Sales mempunyai layar “Buku Pelanggan Saya” yang hanya memuat pelanggan yang ditugaskan kepadanya.** Daftar dapat dicari berdasarkan nama atau nomor telepon dan difilter berdasarkan kebutuhan tindak lanjut. | M |
| CRM-10 | **Setiap item Buku Pelanggan menampilkan informasi kerja minimum.** Informasi mencakup identitas kontak, status hubungan, transaksi aktif, kontak terakhir, dan tindak lanjut berikutnya. | M |
| CRM-11 | **Sales dapat melakukan aksi cepat dari profil pelanggan.** Aksi minimum adalah telepon, membuka percakapan WhatsApp melalui tautan perangkat, mencatat aktivitas, menjadwalkan follow-up, membuat transaksi baru, dan melihat riwayat. | M |
| CRM-12 | **Profil pelanggan menyatukan riwayat transaksi dan aktivitas hubungan yang boleh dibaca pengguna.** Conversation coaching tetap berada pada transaksi dan mengikuti batas akses coaching. | M |
| CRM-13 | **Data pelanggan merupakan aset dealer, sedangkan Sales menerima penugasan pengelolaan.** Penugasan ulang tidak menghapus riwayat Sales sebelumnya, aktivitas, atau transaksi. Transaksi yang masih terbuka dan follow-up yang tertunda ikut pindah ke Sales baru beserta timnya; transaksi DO dan Lost tetap milik Sales lama. Supervisor hanya memindahkan transaksi Sales di timnya. Perpindahan tercatat di audit (keputusan pemilik, 28 Desember 2026). | M |
| CRM-14 | **Supervisor dapat melihat pelanggan timnya, Admin dapat mengelola penugasan dan audit, dan Branch Manager hanya menerima agregat.** Nomor telepon, alamat, dan catatan hubungan tidak dikirim kepada Branch Manager. | M |
| CRM-15 | **Sistem mencatat izin atau penolakan pelanggan untuk dihubungi pada kanal yang relevan.** MVP memakai satu status penolakan seluruh kontak ditambah kanal pilihan WhatsApp, telepon, keduanya, atau belum ditentukan. Penolakan menonaktifkan seluruh aksi kontak; jika tidak menolak, aksi mengikuti kanal pilihan. Pengguna yang berwenang memperbarui Customer dapat memperbarui status ini dengan audit. Nilai legacy tanpa penolakan/pilihan kanal bukan bukti persetujuan eksplisit. Sinkronisasi otomatis ke kontak pribadi, broadcast massal, dan ekspor phonebook tidak disediakan pada MVP. | S |
| CRM-16 | **Sales dan Supervisor mempunyai kalender kegiatan bulanan dan harian.** Kalender menampilkan rencana (follow-up terjadwal, ditandai terlambat bila lewat waktu dan masih tertunda) dan realisasi (aktivitas telepon, WhatsApp, kunjungan, pertemuan, catatan; tanpa event sistem) pada hari kalender Asia/Jakarta, dengan keterangan per kegiatan. Sales hanya melihat kegiatannya sendiri. Supervisor melihat grid Sales aktif di tim yang ia supervisi beserta filter tim. Branch Manager dan Admin tidak memiliki halaman ini. Hari libur nasional belum ditandai; akhir pekan diarsir. | S |
| CRM-17 | **Follow-up terjadwal dapat diselesaikan atau dibatalkan.** Follow-up selesai hanya bersama aktivitas yang mencatat hasilnya (dari form catat aktivitas atau kalender) dan menyimpan tautan ke aktivitas tersebut. Pembatalan memerlukan alasan. Follow-up tertunda pada transaksi yang menjadi Lost atau DO dibatalkan otomatis dengan alasan sistem; follow-up yang sudah selesai tidak berubah. Follow-up baru tidak dapat dijadwalkan pada transaksi DO atau Lost; follow-up tanpa transaksi tetap boleh. Kalender menampilkan rencana selesai berbeda dari rencana tertunda dan menyembunyikan rencana batal. | S |

### 7.4 Sales Pipeline (`PIP`)

| ID | Kebutuhan | Prioritas |
|---|---|---|
| PIP-01 | **Transaksi mempunyai satu tahap aktif dan riwayat tahap yang tidak ditimpa.** Perubahan selalu mencatat tahap asal, tahap tujuan, pelaku, dan waktu. Transaksi maju satu tahap setiap kali (Lead, Prospect, Hot Prospect, SPK, DO) dan tidak boleh meloncat; mundur boleh ke tahap aktif mana pun dengan alasan, dan Lost boleh dari semua tahap aktif. Waktu kejadian tahap adalah waktu input, kecuali SPK dan DO, yang tanggal kejadiannya boleh diisi (bawaan hari ini): paling awal yang lebih akhir antara awal bulan terbuka dan tanggal masuk tahap saat ini, paling akhir hari ini, menurut kalender Asia/Jakarta. Bulan berjalan selalu terbuka, dan bulan sebelumnya tetap terbuka sampai tanggal 5 pukul 23.59; setelah DO dibatalkan, batas awalnya tetap tanggal SPK. Server menolak tanggal di luar batas. Laporan, target, poin, dan umur di tahap mengikuti tanggal kejadian; aktivitas terakhir, penutupan coaching, dan notifikasi mengikuti waktu input. Riwayat menyimpan keduanya dan menampilkan hari input bila berbeda. Admin dealer, serta Supervisor untuk transaksi Sales yang saat ini aktif di timnya, dapat mengoreksi tanggal SPK dan DO yang tersimpan dengan alasan wajib: tanggal lama dan baru harus di bulan yang masih terbuka, tidak sebelum lead dibuat, tidak setelah hari ini, dan SPK tidak setelah DO. Tahap aktif sebelum SPK yang lebih akhir dari tanggal SPK baru ikut maju. Koreksi tampil di riwayat dan tidak menambah baris tahap ([ADR 014](adr/ADR-014-stage-event-date.md), [ADR 015](adr/ADR-015-stage-date-correction.md), [ADR 016](adr/ADR-016-previous-month-grace.md)). | M |
| PIP-02 | **Tahap MVP adalah Lead, Prospect, Hot Prospect, SPK, DO, dan Lost.** DO adalah tahap akhir transaksi yang berhasil; tahap Delivery dihapus ([ADR 010](adr/ADR-010-remove-delivery-stage.md)). Nama tahap menjadi bahasa bersama dashboard, filter, dan forecast. | M |
| PIP-03 | **Perubahan ke SPK memerlukan konfirmasi booking fee sesuai kebijakan operasional.** Sistem tidak boleh menyatakan SPK tanpa bukti kondisi minimum yang disepakati. | S |
| PIP-04 | **Perubahan ke Lost memerlukan alasan.** Alasan dipilih dari katalog dan dapat diberi catatan agar penyebab kehilangan dapat dievaluasi. | M |
| PIP-05 | **Transaksi aktif tanpa aktivitas lebih dari tiga hari ditandai stagnant.** Status ini dihitung dari aktivitas terakhir, bukan disimpan sebagai status manual. | M |
| PIP-06 | **Sales dan Supervisor dapat mencatat aktivitas follow-up tanpa mengubah tahap.** Aktivitas memperbarui waktu aktivitas terakhir dan muncul pada timeline. | M |
| PIP-07 | **DO menutup transaksi dari pipeline aktif dan mencatat realisasi.** Sales terkait atau Supervisor berwenang hanya dapat menetapkan DO dari SPK setelah mengonfirmasi PO, DP, dan Unit. Histori DO menyimpan ketiga konfirmasi, tanggal kejadian, waktu input, dan pelaku. Hanya Admin dealer dapat membatalkan DO, dengan alasan wajib, dan hanya selama bulan kejadian DO aktif masih terbuka menurut PIP-01. Pembatalan mengembalikan transaksi ke SPK, menambahkan histori koreksi yang merujuk kejadian DO asli, dan mengeluarkan kejadian itu dari realisasi. DO berikutnya memerlukan checklist baru. Setelah DO, perubahan tahap dikunci; satu-satunya jalan lain adalah penghapusan PIP-09. Admin dealer, serta Supervisor untuk transaksi Sales yang saat ini aktif di timnya, dapat mengoreksi kendaraan, warna, Ownership, area, dan pembiayaan DO yang salah input dengan alasan wajib, untuk DO bulan Asia/Jakarta berjalan dan satu bulan sebelumnya. Tanggal SPK dan DO dikoreksi di form yang sama menurut PIP-01. Koreksi tidak mengubah jumlah unit, tahap, atau Sales, dan tampil di riwayat transaksi ([ADR 013](adr/ADR-013-admin-do-correction.md), [ADR 014](adr/ADR-014-stage-event-date.md), [ADR 015](adr/ADR-015-stage-date-correction.md)). | M |
| PIP-08 | **Transaksi mencatat warna kendaraan dan Ownership unit.** Warna berupa teks bebas, opsional sampai SPK dan wajib saat DO dicatat; Ownership dipilih dari First Buyer, Additional, atau Trade In. Keduanya diisi bersama kendaraan dan dapat diubah sampai SPK; Ownership wajib saat DO dicatat, dan DO menutup keduanya dari pengubahan. | M |
| PIP-09 | **Admin dealer dan Supervisor dapat menghapus transaksi ganda atau salah input, satu per satu dengan alasan wajib.** Supervisor hanya untuk transaksi Sales di timnya. Semua tahap boleh, tetapi hanya transaksi yang dibuat pada bulan Asia/Jakarta berjalan, sehingga angka bulan lampau tetap. Transaksi terhapus hilang dari daftar, laporan, export dan notifikasi; follow-up tertundanya dibatalkan. Riwayat tahap, komentar, aktivitas dan pelanggan tetap tersimpan, dan audit mencatat pelaku serta alasan. Aplikasi tidak menyediakan pemulihan. Keputusan teknis: [ADR 012](adr/ADR-012-soft-delete-transactions.md). | M |

### 7.5 Conversation & Coaching (`CVS`)

| ID | Kebutuhan | Prioritas |
|---|---|---|
| CVS-01 | **Setiap transaksi mempunyai timeline kronologis yang menggabungkan komentar dan aktivitas sistem.** Pengguna dapat memahami perjalanan tanpa berpindah tempat. | M |
| CVS-02 | **Sales terkait dan Supervisor terkait dapat menulis komentar.** Komentar selalu terkait satu transaksi dan tahap saat dikirim, dan ditutup saat transaksi DO atau Lost (CVS-16). | M |
| CVS-03 | **Admin dapat membaca conversation untuk audit.** Akses audit tidak memberi kemampuan menulis atas nama penulis lain; "login sebagai" (IAM-09) hanya untuk melihat. | M |
| CVS-04 | **Branch Manager tidak dapat membaca isi conversation coaching.** Laporan tidak boleh membawa komentar atau cuplikannya. | M |
| CVS-05 | **Komentar dapat membalas satu komentar sebelumnya tanpa thread bertingkat.** Reply hanya memberi konteks dan timeline tetap kronologis. | S |
| CVS-06 | **Penulis dapat mengedit komentar selama lima menit.** Setelah batas waktu, koreksi dilakukan melalui komentar baru. | M |
| CVS-07 | **Setiap edit menyimpan versi sebelumnya, waktu, dan pelaku.** Audit revision tidak ditampilkan sebagai chat baru tetapi dapat diperiksa Admin. | M |
| CVS-08 | **Komentar tidak dapat dihapus permanen melalui aplikasi.** Kebutuhan moderasi di masa depan harus menggunakan penandaan yang tetap meninggalkan audit. Komentar pada transaksi yang dihapus (PIP-09) tetap tersimpan tetapi tidak dapat dibuka. | M |
| CVS-09 | **Komentar baru menghasilkan notifikasi in-app dan email kepada pihak conversation lainnya.** Email hanya memuat metadata aman dan tautan, bukan isi coaching. | M |
| CVS-10 | **Lampiran komentar tidak disediakan pada MVP.** Dokumen transaksi akan dikelola oleh modul dokumen pada fase berikutnya. | W |
| CVS-11 | **Sales dan Supervisor dapat melihat riwayat notifikasi in-app 3 hari terakhir, terbaca maupun belum.** Notifikasi hanya menampilkan transaksi yang masih dapat diakses penerima. | M |
| CVS-12 | **Supervisor menerima notifikasi in-app saat Sales timnya mengubah tahap transaksi.** Isinya hanya tahap lama dan baru, tanpa data pelanggan. | M |
| CVS-13 | **Sales menerima notifikasi per transaksi yang baru menjadi stagnan; Supervisor menerima satu ringkasan harian berisi jumlahnya.** | M |
| CVS-14 | **Semua pengguna menerima notifikasi in-app saat versi baru dirilis dan dapat membuka halaman Riwayat Rilis.** Versi aplikasi yang berjalan tampil di menu pengguna; isi rilis berbahasa awam. | M |
| CVS-17 | **Notifikasi in-app lebih tua dari 90 hari dihapus otomatis setiap hari, terbaca maupun belum.** Intent email coaching yang masih menunggu antrean atau sedang diantre tidak dihapus sampai terkirim atau gagal. Komentar dan audit tidak terpengaruh (CVS-08). Keputusan pemilik 28 November 2026. | S |
| CVS-15 | **Halaman Coaching mendaftar semua percakapan yang boleh dibaca pengguna beserta transaksinya.** Percakapan adalah transaksi yang mempunyai komentar. Giliran dihitung dari penulis komentar terakhir: komentar Sales menunggu Supervisor, selain itu menunggu Sales; tidak ada batas umur. Daftar dan percakapan menampilkan pelanggan, kendaraan, tahap, Sales, pembiayaan, serta tautan ke transaksi itu. Pencarian mencocokkan nama pelanggan dan kendaraan di semua status. Admin hanya membaca; Branch Manager tidak mempunyai akses. | M |
| CVS-16 | **Supervisor tim menandai percakapan selesai atau membukanya lagi; status dipakai bersama.** Selama transaksi aktif, komentar baru dari siapa pun membuka percakapan selesai. Penandaan ditolak bila ada komentar yang belum terlihat oleh Supervisor. Masuk tahap DO atau Lost otomatis menandai percakapan selesai dan menutup komentar: tidak ada komentar baru, balasan, edit, atau pembukaan lagi. Pembatalan DO membuka lagi komentar, juga percakapan yang ditutup DO itu. Transaksi yang sudah DO atau Lost saat fitur ini dirilis dimulai sebagai selesai. Penandaan tercatat di audit tanpa isi komentar. | M |

### 7.6 CSV Import (`IMP`)

| ID | Kebutuhan | Prioritas |
|---|---|---|
| IMP-01 | **Admin atau Supervisor dapat mengunggah CSV sesuai template yang disediakan.** Supervisor hanya dapat mengimpor ke timnya. File boleh memakai pemisah koma atau titik koma, termasuk CSV dari Excel, dan paling banyak 1.000 baris. | M |
| IMP-02 | **Import menampilkan preview dan kesalahan per baris sebelum penyimpanan.** Pengguna harus mengetahui data mana yang akan masuk. | M |
| IMP-03 | **Baris tidak valid tidak disimpan secara diam-diam.** Pengguna dapat memperbaiki file dan mengulangi import tanpa menebak kegagalannya. | M |
| IMP-04 | **Import menyimpan ringkasan pelaku, waktu, file, jumlah diterima, dan jumlah ditolak.** Ringkasan diperlukan untuk audit dan penyelesaian masalah. Ringkasan disimpan tanpa batas; file CSV yang diunggah dihapus otomatis 30 hari setelah diunggah (keputusan pemilik 28 November 2026). | S |
| IMP-05 | **Template CSV dapat diunduh dari layar import.** Header dan contoh nilai harus menggunakan istilah yang sama dengan form manual. | C |

### 7.7 Dashboard & Reporting (`DSH`)

| ID | Kebutuhan | Prioritas |
|---|---|---|
| DSH-01 | **Dashboard Supervisor menampilkan target, realisasi, forecast, gap, dan jumlah transaksi per tahap untuk timnya.** Semua angka mengikuti periode yang sama. | M |
| DSH-02 | **Dashboard menampilkan kinerja per Sales tanpa membuka data tim lain.** Urutan dapat membantu coaching tetapi bukan satu-satunya ukuran evaluasi. Capaian per tahap per Sales (berdasarkan tanggal tahap sah) ditampilkan di Analisis > Capaian Sales dan di Beranda Supervisor. Tab Konversi di Capaian Sales membandingkan konversi per tahap setiap Sales dari kohort lead (ANL-05). Tab Kontribusi Sales di Target (Supervisor, Admin) dan Kinerja Tim (Branch Manager) membandingkan porsi DO setiap Sales dalam timnya dengan porsi target personalnya untuk satu bulan; porsi DO tidak disesuaikan dengan target, porsi target hanya tampil bila semua target personal tim terisi, dan angka target management maupun benchmark tidak dikirim (ORG-06). | M |
| DSH-03 | **Dashboard menampilkan daftar tindakan yang membutuhkan perhatian.** Minimal mencakup stagnant lead, komentar belum dibaca, dan transaksi berpeluang closing. | M |
| DSH-04 | **Branch Manager melihat agregat seluruh tim dan dapat membandingkan tim.** Tampilan tidak membuka conversation atau kontak pelanggan. | M |
| DSH-05 | **Admin dapat memeriksa dashboard untuk dukungan dan audit.** Akses Admin tidak mengubah angka atau kepemilikan transaksi. | S |
| DSH-06 | **Ekspor dashboard lengkap dan distribusi laporan terjadwal ditunda ke fase berikutnya.** Ekspor agregat khusus menu Analisis tetap mengikuti ANL-08. | C |
| DSH-07 | **Dashboard menunjukkan pace bulan berjalan.** Realisasi dan forecast menampilkan persen terhadap target. Target "seharusnya s.d. hari ini" = target × hari kerja berjalan ÷ hari kerja bulan, dibulatkan satu desimal; hari kerja adalah Senin–Sabtu zona Asia/Jakarta dan hari ini ikut dihitung (keputusan pemilik, 23 November 2026). Tanda pace tampil di KPI dan batang target hanya pada bulan berjalan. Libur nasional belum dikecualikan (Keputusan Terbuka 7). Persentase target management mengikuti batas akses ORG-06. | S |
| DSH-08 | **Supervisor dan Branch Manager melihat riwayat pencapaian target per bulan.** Halaman Analisis > Riwayat Target menampilkan target, realisasi DO, dan persentase per tim dan per Sales; awalnya 6 bulan termasuk bulan berjalan, paling banyak 24 bulan. Supervisor melihat tim aktif yang sedang dipegang; Branch Manager melihat semua tim dan total dealer. Angka tim dan dealer sama dengan dashboard bulan itu. Rata-rata adalah total realisasi dibagi total target dari paling banyak tiga bulan selesai terakhir dalam rentang, hanya bulan dengan target lebih dari nol. Target belum diisi dibedakan dari nol, dan bulan sebelum tim dibuat atau di luar masa keanggotaan Sales tidak ditandai belum diisi. Di atas tabel, grafik garis menampilkan realisasi DO, target, dan persentase per bulan, ditambah rata-rata bulan selesai dalam rentang (total realisasi dibagi total target, hanya bulan dengan target lebih dari nol), untuk total dealer (Supervisor: tim pertama); garis benchmark dapat ditampilkan atau disembunyikan dan awalnya tersembunyi; tombol grafik di baris tim memindahkan grafik ke tim itu, dan grafik dapat diunduh sebagai PNG dan CSV. Admin dan Sales tidak menerima laporan ini (ORG-06). | S |
| DSH-09 | **Supervisor diingatkan bila target bulan berjalan belum lengkap.** Pengingat muncul bila target tim belum diisi atau ada Sales aktif yang belum mendapat target, sejak tanggal 1 Asia/Jakarta sampai lengkap. Pengingat tidak memblokir halaman, dapat ditutup untuk hari itu per pengguna dan perangkat, dan tidak tampil di editor rencana target maupun saat "login sebagai" (IAM-09). | S |

### 7.8 Sales Forecasting (`FCT`)

| ID | Kebutuhan | Prioritas |
|---|---|---|
| FCT-01 | **Forecast bulanan menghitung realisasi ditambah bobot transaksi aktif dengan estimasi bulan closing pada periode terpilih.** Estimasi bulan closing dapat diisi saat membuat lead/transaksi dan diperbarui Sales terkait atau Supervisor berwenang pada transaksi aktif. Estimasi kosong ditampilkan sebagai kekurangan data. DO dan Lost tidak masuk pipeline berbobot. Realisasi menghitung transaksi unik berdasarkan kejadian DO yang belum dibatalkan dalam bulan Asia/Jakarta. DO tanpa riwayat DO ditandai sebagai kekurangan data. Forecast bulan berjalan dan mendatang memakai pipeline terkini. Forecast dan gap forecast bulan lampau tidak tersedia karena snapshot historis belum disimpan. Rumus dan presisi konsisten di seluruh dashboard dan rincian. | M |
| FCT-02 | **Setiap tahap aktif mempunyai bobot peluang yang dikelola melalui konfigurasi server.** Bobot final diputuskan bersama operasional dealer sebelum forecast production diaktifkan. | M |
| FCT-03 | **Dashboard membedakan target, realisasi, dan forecast secara tegas.** Forecast tidak boleh disajikan seolah-olah hasil pasti. | M |
| FCT-04 | **Supervisor melihat forecast serta gap terhadap realisasi dan forecast per Sales serta tim.** Gap adalah target dikurangi realisasi/forecast dan boleh negatif ketika target terlampaui. Agregasi tim memakai tim yang tercatat pada transaksi, sedangkan alokasi Sales tersimpan mengikuti tim dan periode rencananya; perpindahan Sales tidak memindahkan histori transaksi atau target. Target management menjadi acuan utama tim; benchmark mempunyai pencapaian dan gap tersendiri, dan laporan menunjukkan total alokasi serta alokasi anggota aktif. Target legacy dipertahankan hingga ditinjau SPV tanpa pembagian ulang otomatis. Branch Manager melihat agregat dan perbandingan tim tersanitasi. Transaksi tanpa tim ditampilkan terpisah di agregat dealer. Kelengkapan target dealer tidak mensyaratkan target baru untuk tim nonaktif maupun untuk bulan sebelum tim dibuat (keputusan pemilik, 24 November 2026); target historis tim tersebut tetap tersedia. | S |
| FCT-05 | **Sistem menampilkan transaksi yang paling berkontribusi pada forecast.** Daftar membantu menentukan prioritas follow-up, bukan menjamin closing. | S |
| FCT-06 | **Pembelajaran bobot otomatis atau AI tidak disediakan pada MVP.** Pengembangan tersebut menunggu data historis yang cukup dan evaluasi model. | W |

### 7.9 User Experience (`UIX`)

| ID | Kebutuhan | Prioritas |
|---|---|---|
| UIX-01 | **Seluruh fungsi utama dapat digunakan pada lebar 390px tanpa horizontal page scroll.** Mobile adalah antarmuka kerja utama Sales di lapangan. | M |
| UIX-02 | **Tabel desktop berubah menjadi list dua baris atau kartu pada mobile.** Field penting dipindahkan, bukan dihilangkan. | M |
| UIX-03 | **Detail transaksi tampil sebagai dialog besar pada desktop dan full-screen dialog/sheet pada mobile.** Pengguna kembali ke daftar dengan filter dan posisi sebelumnya. | M |
| UIX-04 | **Filter mobile tidak mendorong daftar keluar dari layar pertama.** Filter lanjutan dapat dibuka melalui sheet. | S |
| UIX-05 | **Setiap target sentuh minimal 44px dan mempunyai nama aksesibel.** Aksi icon-only tetap dapat dipahami pembaca layar. | M |
| UIX-06 | **Loading, empty, error, dan stale state tersedia untuk setiap blok data utama.** Kegagalan satu blok tidak mengosongkan seluruh halaman. | M |
| UIX-07 | **PWA dan offline sync tidak disediakan pada MVP.** Kehilangan koneksi harus ditampilkan, bukan menyimpan perubahan lokal tersembunyi. | W |
| UIX-08 | **Aplikasi native Android/iOS tidak dibangun pada MVP.** Satu web app responsif menjadi basis kode tunggal. | W |

### 7.10 Analisis Penjualan (`ANL`)

| ID | Kebutuhan | Prioritas |
|---|---|---|
| ANL-01 | **MVP menyediakan menu Analisis dengan tampilan Sumber dan Model.** Menu menggunakan filter periode yang konsisten dengan dashboard. | M |
| ANL-02 | **Analisis Sumber menampilkan jumlah dan porsi transaksi menurut sumber lead serta perjalanan tahapnya.** Pengguna dapat melihat sumber yang menghasilkan lead dan kemajuan penjualan. | M |
| ANL-03 | **Analisis Model menampilkan jumlah dan porsi transaksi menurut model kendaraan.** Tahap SPK dan DO dapat dibandingkan untuk periode terpilih. | M |
| ANL-04 | **Analisis menampilkan jumlah, porsi, dan conversion rate dengan penyebut yang dijelaskan.** Angka harus dapat direkonsiliasi ke transaksi sumber. | M |
| ANL-05 | **Filter tanggal mempunyai mode Akuisisi dan Pencapaian.** Bulan mengikuti Asia/Jakarta dengan batas awal inklusif dan akhir eksklusif. Akuisisi memakai tanggal pembuatan lead dan menghitung conversion dari proporsi transaksi dengan DO yang sah. Pencapaian menghitung transaksi unik yang mempunyai kejadian tahap pada periode tanpa conversion lintas-kohort. Pencapaian memakai tanggal tahap sah: tanggal tahap yang gugur karena transaksi mundur ke tahap lebih awal tidak dihitung, berlaku surut pada bulan sebelumnya. Realisasi DO mode Pencapaian dan dashboard memakai kejadian serta cakupan laporan yang sama. | M |
| ANL-06 | **Pengguna dapat membuka drilldown berupa daftar transaksi yang sudah membawa filter analisis.** Menutup detail mempertahankan periode, mode tanggal, dan dimensi yang dipilih. | S |
| ANL-07 | **Cakupan Analisis mengikuti role dan atribusi tim transaksi yang sama dengan dashboard.** Perpindahan Sales tidak memindahkan angka histori transaksi ke tim barunya. Supervisor melihat tim aktif yang ditugaskan kepadanya, Admin melihat dealer, dan Branch Manager melihat drilldown tersanitasi tanpa nomor telepon, alamat, catatan hubungan, atau coaching. Izin laporan tidak memperluas izin operasional atau coaching. | M |
| ANL-08 | **Analisis dapat diekspor sebagai CSV dan PDF agregat.** Ekspor tidak memuat kontak pelanggan atau isi coaching. | S |
| ANL-09 | **Analisis Area dan pembiayaan memakai data terstruktur sesuai kontrak tambahan bagian 8.** Cutover laporan mengikuti gerbang integrasi backend dan UI; MSCP ditutup: porsi per leasing pada laporan pembiayaan sudah memenuhi kebutuhan (keputusan pemilik, 9 November 2026). | W |
| ANL-10 | **Mapping Area mengharuskan area transaksi lengkap sebelum DO.** Kecamatan harus sesuai kabupaten/kotanya; pilihan khusus Kota Lain tidak meminta kecamatan, dan nama kotanya opsional. Laporan DO memisahkan FOA (kecamatan FOA dealer, ukuran penilaian dealer) dan PMA (Primary Market Area, kab/kota yang masih digarap dealer, termasuk FOA), tanpa kategori kecamatan belum diisi. Rincian master, validasi dan snapshot mengikuti kontrak tambahan bagian 8; preview sintetis tidak menjadi sumber data laporan nyata. | M |
| ANL-11 | **Analisis menampilkan Profil Pembeli dari DO sah: umur saat DO, pekerjaan, gender, cara bayar, dan kepemilikan, dengan filter periode dan model.** Hanya agregat; DO yang datanya kosong tidak dihitung pada grafik itu dan jumlah dasarnya disebutkan. | S |

### 7.11 Poin Sales (`PNT`)

| ID | Kebutuhan | Prioritas |
|---|---|---|
| PNT-01 | **Setiap DO terealisasi menghasilkan poin menurut model kendaraannya, dan poin itu difoto saat DO dicatat.** Poin dasar per model disimpan di Master Kendaraan (bilangan bulat ≥ 0, default 0) dan diubah Admin di Pengaturan Dealer → Kendaraan. Nilai awal mengikuti SK 001/MKT/DCM/IV/2022 kolom Salesman; Veloz, Vios, Camry, dan Hiace bernilai 0 sampai Admin mengisinya. Poin difoto pada baris DO di `stage_histories` sehingga mengubah master tidak mengubah poin bulan lalu. Atribusi DO ke Sales, tim, dan bulan Jakarta sama dengan realisasi unit Laporan Pencapaian Target (DSH-08); poin tidak punya aturan atribusi sendiri dan angka unit harus sama dengan laporan itu. | M |
| PNT-02 | **Aturan Fleet: 3 DO terealisasi atau lebih untuk `customer_id` yang sama dalam satu bulan kalender Jakarta masing-masing bernilai 15 poin.** Dihitung di seluruh dealer tanpa melihat Sales yang menjual, menggantikan poin model, dan diterapkan saat rekap (tidak difoto per DO). Nilai 15 dan ambang 3 unit (minimum 2) adalah bagian aturan dealer yang bisa diubah Admin. | M |
| PNT-03 | **Admin menentukan kategori setiap Sales (Trainee, Silver, Gold, Platinum) beserta riwayatnya, dan aturan kategori berlaku per bulan.** Aturan per kategori (target poin bulanan 20/30/45/65, masa evaluasi 3/6/6/6 bulan, batas poin naik, tetap, dan setelah perpanjangan per kategori sesuai PNT-07) dan nilai Fleet disimpan sebagai rule set dengan bulan mulai berlaku; perubahan hanya berlaku mulai bulan berjalan atau sesudahnya; menyimpan rule set untuk bulan berlaku yang sudah ada menggantikan rule set bulan itu. Kategori suatu bulan adalah baris riwayat terakhir yang mulai berlaku pada atau sebelum bulan itu. Kategori pertama Sales boleh mulai dari November 2026; perubahan sesudahnya mulai bulan berjalan atau sesudahnya. Menetapkan kategori untuk bulan mulai yang sama menggantikan baris bulan itu; bulan-bulan sebelumnya tidak diubah. Baris hanya boleh dihapus bila bulan mulainya setelah bulan berjalan, atau bila itu satu-satunya baris kategori Sales tersebut, bertanggal November 2026 atau sesudahnya, dan dibuat pada bulan berjalan (jendela salah ketik saat penyiapan). Setiap perubahan tercatat di audit log (`sales_points.rules_saved`, `sales_points.category_assigned`, `sales_points.category_deleted`). Aturan tiap kategori juga memuat batas evaluasi (masa, naik, tetap, setelah perpanjangan) yang dipakai PNT-07. | M |
| PNT-04 | **Grading bulanan per Sales: poin, unit, target, capaian, dan pita.** Capaian = poin ÷ target kategori bulan itu; pita: di bawah 100%, ≥100%, ≥110%, ≥120%. Sales tanpa kategori pada bulan itu menampilkan poin dengan "belum ada kategori", bukan 0%. Halaman "Poin Sales" di bawah Analisis (Supervisor: Sales timnya berdasarkan tim pada deal; Branch Manager dan Admin: Sales dealer yang punya kategori atau DO pada bulan itu; Sales nonaktif hanya muncul pada bulan yang punya DO) dengan pemilih bulan, rincian DO per Sales, dan tautan ke halaman "Aturan Poin Sales" (hanya baca, semua role) yang menampilkan target dan batas poin per masa evaluasi serta aturan karier (PNT-07, PNT-08) dari rule set yang berlaku bulan itu; Sales melihat hanya dirinya lewat "Poin Saya" dan kartu poin bulan ini di Beranda. Admin mengatur kategori dan aturan di halaman "Kategori & Poin Sales" (Pengaturan Dealer). Angka poin bukan angka target management sehingga ORG-06 tidak berlaku. | M |
| PNT-05 | **Tanggal mulai poin dihitung untuk karier disimpan sebagai 1 Desember 2026 dan hanya ditampilkan.** Poin sebelum tanggal itu tetap dihitung dan tampil, tetapi tidak dipakai untuk keputusan karier. Sistem tidak pernah mengubah kategori sendiri; usulan naik, turun, atau keluar hanya rekomendasi (PNT-08). | S |
| PNT-06 | **Badge kategori: ikon medali berwarna dan nama kategori, tampil di tempat Sales dan atasan bekerja.** Warna tidak pernah menjadi satu-satunya pembeda; di tempat sempit nama kategori tersedia sebagai teks aksesibel. Sales tanpa kategori tampil "Belum ada kategori", tanpa badge atau progres. Rincian di [spec](../superpowers/specs/2026-12-01-evaluasi-kategori-sales-design.md). | M |
| PNT-07 | **Progres masa evaluasi per Sales.** Masa dimulai pada bulan mulai kategori, paling awal tanggal mulai karier (PNT-05), memanjang 1 bulan bila poin di bawah batas tetap, dan terus berlanjut selama kategori tidak berubah. Progres menampilkan bulan ke berapa, poin kumulatif, sisa poin untuk tetap dan naik, dan peringatan bila bulan terakhir tanpa penjualan untuk Silver, Gold, dan Platinum. Dihitung saat dibuka dari poin DO yang difoto, memakai aturan bulan pertama masa itu; tanpa tabel atau job. | M |
| PNT-08 | **Rekomendasi kategori untuk Admin; sistem tidak mengubah kategori.** Bagian "Rekomendasi" di Kategori & Poin Sales mendaftar Sales aktif yang rekomendasi terakhirnya naik, turun, atau Freelance/keluar (termasuk 2 bulan berturut-turut tanpa penjualan), dengan alasan, poin per bulan, dan riwayat kategori; tetap, perpanjang, dan Sales nonaktif tidak muncul. "Tetapkan" (per Sales) dan "Setujui semua" menyimpan kategori tujuan atas klik Admin, berlaku mulai bulan sesudah masa itu berakhir walaupun Admin menetapkannya belakangan; penetapan manual tetap tidak boleh mulai sebelum bulan berjalan. Rekomendasi keluar hanya teks. Rekomendasi hilang setelah Admin menetapkan kategori dengan bulan mulai sesudah masa itu berakhir. Bulan sebelumnya baru dihitung selesai mulai tanggal 6, setelah terkunci (PIP-01), jadi rekomendasi dan hitungan bulan tanpa penjualan menunggu sampai saat itu ([ADR 016](adr/ADR-016-previous-month-grace.md)). Setiap rekomendasi baru dilaporkan sekali lewat notifikasi lonceng: ke Admin (tautan ke Kategori & Poin Sales), ke Branch Manager, dan ke Supervisor untuk Sales di timnya (tautan ke Poin Sales). | M |

## 8. Gambaran Model Data

### Kontrak tambahan Transaksi, pembiayaan dan area (disetujui 8 November 2026)

Ketentuan berikut memperinci CRM-01/02/06/08, PIP-01/07 dan ANL-09/10 untuk implementasi end-to-end yang disetujui:

- Pelanggan baru boleh mempunyai satu `social_media_account` teks opsional maksimal 255 karakter. Identitas, akun medsos dan assignment pelanggan lama dipertahankan. Catatan umum transaksi terpisah dari catatan hubungan pelanggan dan coaching; tidak ada penyalinan otomatis.
- Sumber Digital Ad wajib kanal `facebook,instagram,tiktok,website,other`; sumber lain mengosongkan kanal. Input manual dan impor memakai aturan bersama, atomik dengan identitas, assignment, Lead, histori awal dan audit. Kolom CSV baru opsional; Digital Ad baru tetap wajib kanal. Impor menolak baris yang sumbernya di luar daftar pilihan form.
- Progress hanya mengikuti histori perubahan tahap, termasuk pembatalan DO. Lead baru memakai waktu dibuat. Data lama memakai histori tahap terbaru atau waktu dibuat bila tanpa histori; aktivitas, coaching dan edit metadata tidak mengubah progress.
- Tanggal tahap sah adalah tanggal kejadian (PIP-01) transaksi masuk ke suatu tahap, dipakai filter daftar Transaksi. Koreksi tidak dihitung; DO harus terealisasi; tanggal gugur bila transaksi kemudian turun di bawah tahap itu, termasuk surut ke bulan sebelumnya (retroaktif). Transaksi tanpa histori memakai tahap saat ini pada waktu dibuat.
- Area transaksi KTP/STNK terpisah dari alamat profil, boleh kosong seluruhnya sebelum DO; wilayah parsial ditolak. Kecamatan harus cocok parent. `region_code=other` mengosongkan kecamatan dengan nama kota opsional (kosong disimpan `null`, tampil "Kota Lain"), selalu di luar FOA dan PMA.
- Master resmi 185 kecamatan dari delapan kabupaten/kota (Bandung Raya, Sumedang, Purwakarta, Cianjur, Subang) mempunyai kode/nama immutable. FOA (kecamatan) dan PMA (kab/kota) per dealer hanya dikelola Admin dengan audit; bawaan FOA seluruh Kabupaten Bandung Barat, bawaan PMA Kota Bandung, Kab. Bandung, Kab. Bandung Barat, Kota Cimahi, Kab. Purwakarta, Kab. Cianjur dan Kab. Subang. Master leasing per dealer diawali MayBank, Mandiri Utama Finance, ACC, TAF, Mandiri Tunas Finance, BCA Finance, Niaga Finance dan Adira Finance; Admin mengatur aktif/pantauan dengan audit tanpa hard-delete referensi.
- Pembiayaan `null|cash|credit`; cash/belum ditentukan mengosongkan leasing. Kredit boleh belum memilih leasing. Pilihan `leasing_id=other` wajib nama bebas `other_name`; pilihan master memakai ID integer leasing aktif dealer. DO mensyaratkan unit, warna, dan jenis pembiayaan terisi; kredit juga mensyaratkan leasing (atau nama leasing lain) dan jenis asuransi. Tenor tidak menjadi syarat DO.
- DO wajib area lengkap dan membuat snapshot area/pembiayaan atomik setelah row lock. Snapshot menyimpan kode/nama wilayah, status FOA dan PMA, jenis pembiayaan, identitas/nama leasing dan status pantauan saat DO dicatat, juga bila tanggal DO dimundurkan. Perubahan master tidak menulis ulang histori. Dua pengecualian: Koreksi DO oleh Admin atau Supervisor (PIP-07), yang memfoto ulang hanya bagian yang dikoreksi (poin untuk kendaraan, area, atau jenis/leasing pembiayaan) memakai master saat koreksi, dan patcher rilis `2026_11_21_100000_reset_foa_pma_and_resnapshot_do`, yang atas keputusan pemilik menetapkan FOA = seluruh Kabupaten Bandung Barat dan PMA = tujuh kab/kota untuk semua dealer lalu menghitung ulang `is_foa`/`is_pma` semua snapshot DO. Area/pembiayaan terkunci pada DO selain lewat Koreksi DO, dibuka kembali setelah pembatalan ke SPK; DO ulang membuat snapshot baru.
- Laporan pembiayaan Prospek memakai kejadian pertama masuk Prospect dalam rentang, sekali per transaksi, dengan pembiayaan terkini. DO memakai kejadian sah beserta snapshot. Leasing non-pantauan/nama bebas masuk Kredit Lain (kedua terakhir), Leasing belum dipilih terakhir. Mapping Area hanya DO sah: kelompok FOA, lalu PMA di luar FOA, lalu luar PMA (snapshot `is_foa` menang atas `is_pma`); porsi PMA = FOA + PMA di luar FOA. Halaman memuat satu batang porsi DO (FOA, PMA di luar FOA, luar PMA), peta dan peringkat DO per kecamatan FOA (seluruh kecamatan FOA tampil; yang tanpa DO ditandai), tren porsi FOA dan PMA per bulan (paling sedikit enam bulan sampai bulan akhir, tanpa mengubah angka rentang), dan DO per kab/kota dalam dan luar PMA dengan bagian FOA; kab/kota PMA tanpa DO tetap tampil 0. DO luar FOA tampil sebagai jumlah dan tidak memengaruhi skala kecamatan. Halaman menyebut cakupan: tim Anda bagi Supervisor, seluruh dealer bagi Branch Manager dan Admin. Porsi, kecamatan, tren, dan kab/kota dapat diunduh PNG dan CSV; CSV kecamatan menggabungkan non-FOA ke Kecamatan lain (termasuk Kota Lain). Tidak ada kategori area kosong. Scope dan sanitasi Branch Manager mengikuti laporan existing. MSCP dipenuhi oleh porsi per leasing pada laporan ini; tidak ada konsep MSCP terpisah.
- Master kendaraan ringkas per dealer (bukan master DMS lengkap): jenis kendaraan dan model di bawahnya, dengan kisaran harga opsional sebagai petunjuk. Hanya Admin yang mengelola, dengan audit; nama unik per dealer tanpa membedakan huruf besar/kecil, harga maksimum tidak boleh di bawah minimum, dan yang sudah dipakai hanya dinonaktifkan. Kendaraan opsional pada Lead, Prospect dan Hot Prospect, wajib terisi dari master aktif saat transaksi masuk SPK (bisa dipilih pada langkah pindah tahap) dan tidak boleh dikosongkan setelahnya. Transaksi menyimpan nama sebagai salinan teks sehingga histori, impor CSV dan Analisis Model tidak berubah; perubahan master tidak menulis ulang transaksi lama. Impor CSV belum memakai master.

### Kontrak tambahan profil pelanggan dan detail kredit (10 November 2026)

Ketentuan berikut memperinci CRM-01/08/14 dan PIP-01 untuk data pelanggan yang diwajibkan bertahap, serta pembiayaan kredit:

- Profil Customer memuat nama, telepon, gender (`L`/`P`), alamat, kecamatan, pekerjaan, akun media sosial, email dan tanggal lahir. Media sosial dan email selalu opsional; tanggal lahir opsional sampai SPK dan wajib saat DO. Tanggal lahir yang membuat pembeli berumur di bawah 17 tahun ditolak saat diisi dan saat DO. Nama dan telepon wajib sejak Lead; gender wajib saat Lead dibuat (form dan impor CSV, kolom `gender`).
- Kewajiban per tahap tujuan: alamat dan gender wajib untuk Prospect, Hot Prospect dan SPK; kecamatan dan pekerjaan wajib untuk SPK. DO (hanya dari SPK) mewajibkan tanggal lahir, gender dan pekerjaan; Lost tidak menambah kewajiban. Urutan tahap mengikuti PIP-01.
- Kekurangan data diisi di dialog pindah tahap (blok `customer`); dialog hanya menampilkan isian yang belum terisi, dan data tersimpan atomik bersama perubahan tahap. Isian kosong tidak pernah menimpa data tersimpan. Customer lama tidak di-backfill; ia ditagih saat naik tahap. Customer existing yang dipakai ulang oleh Lead baru tidak diubah.
- Kecamatan Customer memakai master 185 kecamatan; pilihan Kota Lain tanpa kecamatan dengan nama kota opsional. Ini terpisah dari area transaksi KTP/STNK. Pekerjaan memakai daftar tetap `farmer`, `employee`, `civil-servant`, `teacher`, `entrepreneur`, `others` (label Indonesia: Petani, Karyawan, PNS, Guru, Wiraswasta, Lainnya). Field baru hanya lewat route Customer/Transaksi sehingga tetap tertutup bagi Branch Manager (CRM-14).
- Pembiayaan Kredit wajib tenor (12, 24, 36, 48 atau 60 bulan) dan jenis asuransi (`tlo`, `all_risk`, `combination`: TLO, All Risk, Kombinasi) sejak Kredit dipilih; Cash atau belum ditentukan mengosongkan keduanya. Kewajiban hanya berlaku saat blok pembiayaan dikirim (buat, impor, ubah pembiayaan); mengubah properti lain pada transaksi kredit lama tanpa tenor tidak ditolak. Impor CSV memakai kolom `tenor_months` dan `insurance_type` yang wajib bila `financing_type=credit`.

- Kecamatan Customer tidak menggantikan area transaksi KTP/STNK dan tidak masuk laporan Area. Ia hanya menjadi nilai awal: area transaksi yang masih kosong terisi dari kecamatan Customer saat transaksi dibuat untuk Customer existing atau saat pindah tahap; area yang sudah terisi tidak pernah ditimpa dan tetap dapat diubah.

### Kontrak modal detail sebagai ruang kerja (10 November 2026)

Modal Detail pada halaman Transaksi menjadi satu tempat kerja per transaksi dan pelanggannya:

- Ubah tahap, Batalkan DO dan Hapus transaksi dikerjakan di modal (mode Tahap pada panel kanan); halaman Transaksi tidak lagi memiliki dialog tahap sendiri, dan Buku Pelanggan membuka modal yang sama untuk Ubah Tahap (dialog tahap duplikatnya dihapus). Ubah tahap meminta konfirmasi yang menyebut tahap asal dan tujuan sebelum disimpan; membatalkannya tidak mengubah apa pun. Aturan tahap, gerbang profil dan otorisasi tidak berubah.
- Isian yang baru wajib di tahap tertentu (gender, alamat, pekerjaan, kecamatan, kendaraan, tenor/asuransi) tampil dan dapat diedit di modal sejak tahap awal, dengan penanda "wajib di <tahap>" selagi kosong. Profil pelanggan disimpan lewat `PATCH /customers/{customer}/profile` dengan aturan yang sama seperti blok `customer` pada pindah tahap: nilai kosong tidak pernah menimpa data tersimpan. Telepon juga dapat dikoreksi dari modal: wajib, divalidasi dan disimpan dinormalkan (E.164), dan ditolak bila sudah dipakai pelanggan lain pada dealer yang sama tanpa menyebut nama pelanggan itu.
- Panel kiri modal dikelompokkan menjadi kartu Pelanggan (di atas) dan kartu Transaksi (termasuk Keterangan) yang berdampingan dengan Pergerakan tahap; pada panel yang sempit (tablet, ponsel) semuanya menumpuk satu kolom dan label berada di atas nilai. Nilai panjang (area, pembiayaan, alamat) membungkus dan tidak dipotong; tenor dan asuransi tampil pada baris kedua pembiayaan.
- Fitur detail Buku Pelanggan tersedia di modal: catat aktivitas, jadwalkan follow-up, preferensi kontak, ganti PIC Sales (Admin, dan Supervisor untuk Sales timnya), riwayat pelanggan, serta tombol Telepon dan WhatsApp di header yang mengikuti kanal pilihan dan penolakan kontak. Branch Manager tetap tanpa komentar, riwayat dan penulisan data pelanggan.

Laporan/master/form operasional dan cutover preview mengikuti gerbang rencana end-to-end. Data preview tidak dianggap data dealer atau aktivasi laporan nyata.

| Entitas | Peran | Catatan |
|---|---|---|
| Dealer | Batas organisasi utama | Satu dealer pada MVP. |
| User | Identitas login | Password hanya disimpan dalam bentuk hash. |
| Team | Kelompok Supervisor dan Sales | Dapat dinonaktifkan tanpa menghapus riwayat. |
| Team membership | Penempatan user ke tim dan peran | Periode keanggotaan menjaga riwayat perpindahan. |
| Invitation | Undangan aktivasi akun | Token disimpan aman, sekali pakai, dan kedaluwarsa. |
| Customer | Identitas pelanggan | Nomor telepon dinormalisasi untuk peringatan duplikat. |
| Customer assignment history | Riwayat Sales penanggung jawab pelanggan | Menjaga jejak perpindahan tanpa menjadikan data sebagai milik pribadi Sales. |
| Sale/Lead | Peluang penjualan | Menyimpan tahap aktif, pemilik, sumber, dan kendaraan yang diminati. |
| Stage history | Riwayat perpindahan pipeline | Append-only untuk kejadian tahap. |
| Activity | Follow-up dan system event | Menjadi dasar aktivitas terakhir dan stagnant. |
| Follow-up plan | Rencana tindakan berikutnya | Mencakup waktu, kanal, status, dan hubungan ke customer/transaksi bila ada. |
| Contact preference | Izin atau penolakan kanal komunikasi | Mencegah tindak lanjut yang bertentangan dengan preferensi pelanggan. |
| Comment | Pesan coaching pada transaksi | Tidak dihapus permanen. |
| Comment revision | Versi lama komentar | Menyimpan isi sebelum edit dan waktu perubahan. |
| Notification | Status notifikasi in-app | Email delivery dicatat terpisah dari status baca. |
| Target | Rencana target tim per bulan dan alokasi personal | Memuat target management, markup, benchmark, versi, serta alokasi Sales yang mempertahankan tim/periode asal. |
| Forecast weight | Bobot peluang per tahap | Konfigurasi server dengan riwayat efektif. |
| Import batch | Audit satu proses CSV | Menyimpan ringkasan dan hasil validasi. |

Nilai berikut tidak mempunyai tabel sumber tersendiri: status stagnant, conversion rate, forecast, dan gap. Semuanya dihitung dari data kanonik agar tidak tersimpan dalam versi yang saling berbeda.

## 9. Aturan Bisnis Kritis

| Aturan | Yang terjadi bila tidak ditegakkan | Penegakan | Rujukan |
|---|---|---|---|
| Data tidak boleh bocor antar-tim atau antar-Sales. | Data pelanggan dan strategi penjualan terlihat pihak yang tidak berhak; kebocoran tidak dapat ditarik kembali. | Policy/query scope server dan feature test akses. | IAM-05, CRM-03, ORG-05 |
| Branch Manager tidak membaca coaching. | Percakapan arahan yang sensitif tersebar ke tingkat yang tidak disepakati. | Policy server, Inertia prop filtering, dan feature test. | CVS-04 |
| Riwayat tahap tidak boleh hilang ketika tahap berubah. | Audit perjalanan transaksi dan dasar evaluasi tidak dapat dipulihkan. | Transaksi database, foreign key, dan service test. | PIP-01 |
| Lost wajib mempunyai alasan. | Penyebab kehilangan tidak dapat dianalisis setelah peluang ditutup. | Validasi aplikasi dan constraint status/alasan pada desain database. | PIP-04 |
| Revisi komentar wajib mempertahankan versi sebelumnya. | Arahan kerja dapat diubah tanpa jejak dan menimbulkan sengketa yang tidak dapat dibuktikan. | Transaksi aplikasi, revision table, dan feature test. | CVS-06, CVS-07 |
| Isi coaching tidak boleh masuk email. | Informasi internal tersebar ke inbox di luar kontrol akses aplikasi. | Template email tanpa body komentar dan test render email. | CVS-09 |
| Password dan secret tidak boleh dikirim ke client. | Credential dapat disalin dari browser atau bundle dan tidak dapat dianggap rahasia lagi. | Konfigurasi server, serializer allowlist, dan security test. | IAM-06 |
| Customer adalah aset dealer, bukan phonebook pribadi Sales. | Data dapat dibawa keluar, hilang saat Sales pindah, atau digunakan tanpa pengawasan. | Assignment history, policy server, larangan bulk export/sinkronisasi pribadi, dan audit. | CRM-13, CRM-14, CRM-15 |
| Branch Manager hanya menerima data pelanggan tersanitasi. | Kontak dan catatan hubungan tersebar ke role yang hanya memerlukan agregat. | Query projection/allowlist, export agregat, dan feature test negatif. | CRM-07, CRM-14, ANL-07, ANL-08 |

Aturan jendela edit komentar lima menit hanya dapat ditegakkan lapisan aplikasi karena bergantung pada waktu, pelaku, dan intent operasi. Database tetap menjaga revision record ketika edit yang sah dilakukan.

## 10. Integrasi

| Modul/Sistem | Arah ketergantungan | Yang dipertukarkan |
|---|---|---|
| Penyedia email | Aplikasi bergantung pada penyedia | Undangan dan metadata notifikasi; tidak ada isi coaching. |
| CSV pengguna | Pengguna memasok file ke aplikasi | Lead sesuai template, setelah preview dan validasi. |
| Browser | Client bergantung pada server Laravel | Halaman Inertia dan aksi terautentikasi pada origin yang sama. |
| Sistem dealer lama | Tidak berlaku pada MVP | Integrasi API belum disepakati; CSV menjadi jalur data awal. |

## 11. Kebutuhan Non-Fungsional

| Area | Target |
|---|---|
| Responsive | Acceptance test pada viewport 390px, 768px, dan 1440px; tidak ada horizontal page scroll pada alur utama. |
| Touch | Target interaktif minimal 44×44px pada mobile. |
| Kecepatan input | Pembaruan tahap atau aktivitas lead dapat diselesaikan maksimal 60 detik oleh pengguna terlatih. |
| Respons aplikasi | p95 navigasi Inertia dan operasi CRUD utama di bawah 2 detik pada beban MVP setelah server menerima request, di luar waktu pengiriman email. |
| Dashboard | p95 pemuatan dashboard periode bulanan di bawah 3 detik pada volume sampai 100.000 transaksi dealer. |
| Notifikasi | 95% email yang diterima penyedia antrean dikirim atau tercatat gagal dalam 5 menit. |
| Keamanan akses | 100% route data bisnis mempunyai autentikasi dan pemeriksaan kewenangan server-side. |
| Secret | 0 secret atau server environment value pada JavaScript bundle, Inertia props, log aplikasi, dan repository. |
| Aksesibilitas | Alur utama dapat digunakan dengan keyboard; label, focus state, dan kontras memenuhi WCAG 2.2 AA. |
| Ketersediaan | Target availability production 99,5% per bulan, tidak termasuk maintenance terjadwal. |
| Audit waktu | Semua timestamp bisnis disimpan dalam UTC dan ditampilkan dalam zona waktu Asia/Jakarta. |
| Pengujian | Setiap aturan bisnis non-trivial mempunyai unit atau feature test sebelum dianggap selesai. |

Angka di atas adalah target acceptance produk v1.0 dan harus dievaluasi kembali setelah data volume serta lingkungan deployment ditetapkan.

## 12. Tahapan Rilis

Urutan detail, dependensi, dan checklist gerbang fase berada di [`roadmap.md`](roadmap.md). Tahap berikut tidak dimulai penuh sebelum gerbang kritis tahap sebelumnya lulus.

| Fase | Cakupan minimum | Gerbang keluar |
|---|---|---|
| 0 — Persiapan produk | Persetujuan PRD, alur per role, model data, matriks akses, wireframe utama, keputusan package, dan backlog. | Keputusan penghambat dicatat; rencana test tersedia; package belum dipasang tanpa persetujuan. |
| 1 — Fondasi akses | Bootstrap aplikasi, login, undangan, role, dealer, tim, penempatan pengguna, shell responsif, dan fondasi audit/test. | Seluruh matriks akses role lulus feature test; tidak ada registrasi publik atau secret di client. |
| 2 — Buku Pelanggan dan pipeline | Customer master, Buku Pelanggan Saya, aksi cepat, follow-up, lead/transaksi, penugasan, riwayat tahap, activity, stagnant, dan dialog adaptif. | Customer–transaksi tidak terduplikasi; alur Lead sampai DO/Lost lulus; akses lintas tim ditolak; viewport utama lulus. |
| 3 — Pekerjaan harian dan coaching | Prioritas follow-up, conversation timeline, reply, edit lima menit, audit revision, in-app notification, dan email metadata. | Test akses, edit boundary, revision, non-deletion, queue retry, dan email tanpa isi coaching lulus. |
| 4 — Target, dashboard, dan forecast | Target, realisasi, weighted forecast, gap, tindakan prioritas, serta dashboard Branch Manager. | Angka dashboard direkonsiliasi dengan data sumber; bobot forecast disetujui; target performa dashboard tercapai. |
| 5 — Analisis dan laporan | Analisis Sumber dan Model, mode tanggal Akuisisi/Pencapaian, drilldown, serta ekspor agregat CSV/PDF. | Metrik dan drilldown merekonsiliasi data sumber; sanitasi Branch Manager dan ekspor lulus test. |
| 6 — Import, hardening, dan pilot | CSV import, keamanan, aksesibilitas, performa, rekonsiliasi data, pelatihan, dan pilot pengguna. | UAT per role lulus, temuan kritis ditutup, runbook operasional siap, dan keputusan go-live diberikan. |
| 7 — Pasca-MVP | Analisis Area, dokumen, delivery calendar, laporan terjadwal, dan pembelajaran bobot historis. | Memerlukan kebutuhan dan acceptance tambahan; bukan bagian acceptance MVP awal. |

## 13. Ukuran Keberhasilan

| Ukuran | Kriteria |
|---|---|
| Kelengkapan pipeline | Minimal 90% lead aktif memiliki aktivitas dalam tujuh hari terakhir setelah satu bulan penggunaan. |
| Lead stagnan | Jumlah lead aktif yang tidak tersentuh lebih dari tiga hari menurun dibanding baseline dua minggu pertama. |
| Kecepatan pembaruan | Median pembaruan lead oleh Sales di bawah 60 detik pada uji penggunaan. |
| Adopsi coaching | Minimal 80% transaksi yang ditandai membutuhkan perhatian memperoleh komentar atau aktivitas lanjutan dalam dua hari kerja. |
| Ketepatan laporan | Target, realisasi, forecast, dan jumlah per tahap merekonsiliasi 100% dengan transaksi sumber untuk periode yang sama. |
| Pengurangan rekap manual | Branch Manager dapat memperoleh tampilan kinerja lintas tim tanpa meminta spreadsheet terpisah dari Supervisor. |
| Keamanan | Tidak ada akses lintas role/tim pada seluruh skenario negatif dalam test suite dan audit pra-rilis. |
| Kedisiplinan follow-up | Minimal 90% pelanggan aktif mempunyai next follow-up atau hasil kontak yang tercatat. |
| Pemanfaatan Buku Pelanggan | Sales dapat menemukan pelanggan, memahami kontak terakhir, dan memulai tindakan berikutnya dalam maksimal 30 detik pada uji penggunaan. |
| Ketepatan Analisis | Jumlah per Sumber dan Model serta drilldown merekonsiliasi 100% dengan transaksi sumber pada periode dan mode tanggal yang sama. |

Baseline penggunaan dikumpulkan setelah dua minggu pertama; target yang bergantung baseline dinilai pada akhir bulan pertama.

## 14. Keputusan Terbuka

| No | Pertanyaan | Pemutus | Yang tertahan | Prioritas |
|---:|---|---|---|---|
| 1 | Apa nama produk final? | Product Owner | Branding, title, logo, dan alamat deployment. Ditutup 13 November 2026: nama produk final **AIna DealDrive**, dipilih Product Owner. Penerapan ke branding, title, logo dan alamat deployment dikerjakan terpisah. | S |
| 2 | Berapa bobot peluang untuk Lead, Prospect, Hot Prospect, dan SPK? | Product Owner + operasional dealer | Aktivasi forecast production dan acceptance rekonsiliasi. Ditutup 13 November 2026: pemilik, sebagai Product Owner sekaligus perwakilan operasional dealer, menyetujui bobot baseline Lead 10%, Prospect 25%, Hot Prospect 50%, SPK 75%; `config/forecast.php` approved=true. | M |
| 3 | Penyedia email apa yang digunakan? | Product Owner + IT | Development memakai Mailtrap Sandbox, dipilih pengguna 5 November 2026. Pada 7 November 2026 pengguna mula-mula memilih Gmail pribadi, lalu mengganti pengiriman awal ke Brevo SMTP. Undangan preview tercatat Delivered; credential production diisi pemilik secara langsung. Konfigurasi dan gerbang aktual mengikuti runbook deployment; kapasitas provider dievaluasi pada pilot. | M |
| 4 | Di mana aplikasi production akan dijalankan? | Product Owner + IT | Pada 7 November 2026 pengguna memilih Vercel untuk deployment awal dan Neon Free baru sebagai PostgreSQL. Implementasi dan batas kesiapan mengikuti ADR 005 serta runbook Vercel. | M |
| 5 | Bukti booking fee apa yang cukup untuk masuk SPK? | Product Owner + operasional dealer | Validasi final transisi ke SPK. Ditutup 13 November 2026: konfirmasi eksplisit bahwa booking fee sudah diterima, dengan pelaku dan waktu tercatat, sudah cukup. Nominal atau nomor kuitansi tidak diwajibkan; perilaku saat ini menjadi aturan final. | M |
| 6 | Berapa lama data pelanggan dan audit disimpan? | Product Owner + legal/operasional | Kebijakan retensi, archive, dan penghapusan. Ditutup sementara 13 November 2026: data pelanggan dan audit disimpan tanpa batas waktu; tidak ada archive atau penghapusan otomatis. Kebijakan ditinjau ulang setelah satu tahun pemakaian production. Diubah 28 November 2026 atas keputusan pemilik: file CSV impor dihapus setelah 30 hari (IMP-04) dan notifikasi in-app setelah 90 hari (CVS-17); data pelanggan, komentar dan audit tetap tanpa batas. | S |
| 7 | Apakah hari kerja (pace DSH-07 dan saran prorata ORG-06) mengecualikan libur nasional? | Product Owner + operasional dealer | Akurasi tanda pace dan saran prorata pada bulan dengan libur. Dibuka 23 November 2026; pada tanggal yang sama pemilik menyamakan saran prorata ORG-06 ke Senin–Sabtu, sama dengan DSH-07. | S |
| 8 | Bagaimana fase berikut Poin Sales dijalankan? | Product Owner | Dibuka 30 November 2026 saat PNT disetujui. Di luar fase pertama: insentif rupiah (poin × tarif dasar × faktor progresif pita PNT-04), penentuan karier otomatis (usulan promosi/degradasi di akhir masa evaluasi dan aturan dua bulan berturut-turut tanpa penjualan), kategori Sales Counter dan Freelance, serta insentif non-Toyota. | S |

Keputusan teknis yang mahal dibalik harus ditutup melalui ADR baru. Keputusan produk tetap ditutup di bagian ini dengan tanggal dan alasan, tanpa menghapus pertanyaannya.

## 15. Risiko & Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Sales tidak memperbarui data | Dashboard dan forecast tampak presisi tetapi memakai pipeline yang usang. | Tampilkan aktivitas terakhir, stagnant alert, dan freshness; ukur adopsi pembaruan. |
| Bobot forecast dianggap janji | Manajemen mengambil keputusan dari angka yang belum terkalibrasi. | Label forecast sebagai perkiraan, tampilkan komponen pembentuk, dan review bobot berkala. |
| Coaching bocor ke laporan/email | Informasi internal tersebar di luar konteks transaksi. | Policy server, email metadata-only, dan test negatif untuk Branch Manager. |
| CSV buruk memasukkan data salah | Pipeline tercemar dalam jumlah besar dan sulit dikoreksi. | Preview, validasi per baris, audit batch, dan tidak menyimpan kegagalan diam-diam. |
| UI desktop dipaksakan ke mobile | Sales tidak menggunakan aplikasi di lapangan. | Komposisi mobile khusus, dialog full-screen, list pengganti tabel, dan test 390px. |
| Hak akses hanya disembunyikan di UI | URL/request langsung membuka data yang tidak berhak. | Policy dan query scope server pada setiap operasi serta test lintas role. |
| Environment client membawa secret | Credential masuk bundle publik. | Tidak memakai client env; konfigurasi aman dikirim server melalui allowlist. |
| Email provider gagal | Undangan atau coaching terlambat diketahui. | Queue dengan retry, status kegagalan, notifikasi in-app tetap menjadi sumber utama. |
| Requirement bercabang antar dokumen | Developer mengikuti aturan lama atau berbeda. | Satu ID satu tempat, manifest dokumen, dan link ke sumber kanonik. |
| Buku Pelanggan dianggap milik pribadi Sales | Data dibawa keluar atau hilang ketika tanggung jawab berpindah. | Tetapkan data sebagai aset dealer, simpan assignment history, batasi ekspor, dan audit akses. |
| Data pelanggan diduplikasi untuk setiap transaksi | Riwayat hubungan terpecah dan tindak lanjut menjadi membingungkan. | Pisahkan Customer dari transaksi, normalisasi nomor telepon, dan tampilkan kandidat duplikat. |
| Tindak lanjut mengabaikan izin pelanggan | Pelanggan terganggu dan dealer menanggung risiko reputasi/kepatuhan. | Simpan preferensi kanal/opt-out, tampilkan peringatan, dan jangan menyediakan broadcast massal pada MVP. |
| Conversion mode Pencapaian menyesatkan | Tahap dari kohort berbeda dibandingkan seolah-olah berasal dari lead yang sama. | Tampilkan conversion hanya pada mode Akuisisi; mode Pencapaian fokus pada jumlah dan porsi event. |
