# Memory — Handoff Agent

| Item | Keterangan |
|---|---|
| Dokumen | Keadaan proyek dan handoff agent |
| Versi | v1.110 |
| Diperbarui | 2 Januari 2027 |
| Status | Aktif |

Memory bukan sumber requirement. Bila isi memory bertentangan dengan PRD atau ADR, ikuti PRD/ADR dan perbaiki memory.

## Pembaruan 2 Januari 2027: Log Audit untuk Admin

- Dirilis sebagai v1.29.0 pada 2 Januari 2027 (PR #256, rilis #257; commit `773cb89`), tanpa migration. Backup `aina-20270102-152456.dump` dibuat sebelum deploy; sesudahnya `/up` dan `/login` 200, `/audit-log` tanpa login diarahkan ke `/login`, queue dan scheduler aktif, notifikasi rilis terkirim ke 15 pengguna aktif. Di production, data halaman dihitung baca-saja lewat tinker: 1.014 catatan (571 dalam 30 hari terakhir), di bawah 100 ms; perubahan poin Hiace 0 → 20 → 22 tampil dan tidak ada DO Hiace yang terkunci di poin lain. Tampilannya setelah login belum diperiksa agent. Halaman `/audit-log` mengikuti [IAM-10](PRD.md) dan [desain](../superpowers/specs/2027-01-02-log-audit-design.md).
- Perpindahan tahap kini mencatat nilai lama dan baru yang ikut berubah (`transaction.stage_fields_changed`). Nilai lama dari perpindahan sebelum fitur ini dirilis tidak tersedia. Simpan transaksi atau estimasi closing tanpa perubahan tidak lagi dicatat.
- `AuditLogPresenter` hanya membaca `allocations` dari rencana target. Jangan menambahkan kunci lain: Admin tidak boleh melihat target management, markup, dan benchmark (ORG-06).
- Aksi audit baru perlu label di `AuditLogPresenter::ACTIONS`; tanpa itu tampil sebagai "Perubahan lain". Awalan aksi baru perlu jenis di `AuditLogFeed::TYPES`.
- Kecepatan di PostgreSQL 16 terisolasi dengan 10.000 transaksi dan 50.000 audit: p95 37 ms untuk halaman awal dan 93–219 ms untuk pencarian tanpa batas tanggal. Tidak perlu index baru pada ukuran ini.
- Batasan: bila satu nilai panjang berubah (catatan, daftar wilayah), ringkasan barisnya ikut panjang.
- `PostgresVolumeTest` sebelumnya gagal karena modelnya tidak ada di master kendaraan; datanya sudah dilengkapi.
- Bukti: Pest 1.003 lulus (3 dilewati) di SQLite dan PostgreSQL, 114 test frontend, PHPStan, Pint, `vp check`, dan tsc bersih. Semua 33 skrip browser lulus sebelum perbaikan review terakhir yang hanya menyentuh server (`62b30bb`), dan tidak diulang secara lokal sesudahnya. UAT manusia belum dijalankan.

## Pembaruan 29 Desember 2026: masa tenggang tanggal SPK dan DO

- Dirilis sebagai v1.28.0 pada 30 Desember 2026 (PR #253, rilis #254; commit `d773631`), tanpa migration. Backup `aina-20261230-074329.dump` dibuat sebelum deploy; sesudahnya `/up`, `/login`, dan manual 200, queue dan scheduler aktif, notifikasi rilis terkirim ke 15 pengguna aktif. Di production, `earliestOpen()` dengan jam simulasi memberi 1 Desember sampai 5 Januari 23.59 dan 1 Januari mulai tanggal 6. Pencatatan DO bulan lalu lewat layar baru dapat dicoba mulai 1 Januari 2027: [ADR-016](adr/ADR-016-previous-month-grace.md), [desain](../superpowers/specs/2026-12-29-masa-tenggang-tanggal-spk-do-design.md), [rencana](../superpowers/plans/2026-12-29-masa-tenggang-tanggal-spk-do.md), aturan di PIP-01, PIP-07, dan PNT-08 [PRD](PRD.md). Manual 1.14.0 ditulis untuk aplikasi v1.28.0.
- Batasnya satu fungsi, `ReportingPeriod::earliestOpen()`. `SalesEvaluation::forUsers` memakainya sebagai bulan pertama yang belum selesai, jadi notifikasi, halaman Admin, dan Poin Sales ikut menunggu tanggal 6.
- Review akhir menemukan peringatan tanpa penjualan yang keliru pada tanggal 1–5; sudah diperbaiki di `SalesEvaluation::evaluate` (`zero_sales.open_month`) dan teksnya. Audit sesudahnya: peringatan juga hilang bila bulan yang belum selesai sudah punya DO, tetapi rekomendasi keluar setelah 2 bulan kosong tetap tampil sampai Admin bertindak.
- Batasan: kategori yang diisi manual pada tanggal 1–5 menghilangkan rekomendasi masa itu (`pending()`); hanya ada petunjuk di halaman Admin.
- Bukti: Pest 974 lulus (3 dilewati, SQLite), test frontend, PHPStan, Pint, `vp check`, dan tsc bersih. Skrip browser `do-workflow`, `correct-stage-dates`, `sales-points`, `sales-point-settings`, dan `dashboard-layout` lulus; pemilih tanggal melintasi bulan dicoba pada lebar 390 px dengan batas dari server yang diganti. 27 skrip browser lain tidak dijalankan karena perubahan React hanya teks peringatan dan petunjuk.

## Pembaruan 29 Desember 2026: tab Kontribusi Sales

- Dirilis sebagai v1.27.0 pada 29 Desember 2026 (PR #250, rilis #251; commit `7a06c81`), tanpa migration. Backup `aina-20261229-204343.dump` dibuat sebelum deploy; sesudahnya `/up`, `/login`, dan manual 200, queue dan scheduler aktif, notifikasi rilis terkirim ke 15 pengguna aktif. Total DO per tim di production sama dengan Realisasi untuk November dan Desember 2026 (1 tim, 15 Sales, semua target terisi; perhitungan di bawah 60 ms); tampilannya setelah login belum diperiksa agent. Manual 1.13.0: [desain](../superpowers/specs/2026-12-29-kontribusi-sales-design.md), [rencana](../superpowers/plans/2026-12-29-kontribusi-sales.md), DSH-02 [PRD](PRD.md).
- `TargetHistory::contribution` memangkas laporan Riwayat Target satu bulan menjadi DO dan target personal. Admin juga membacanya, jadi angka target management dan benchmark tidak boleh ditambahkan ke situ (ORG-06).
- `PeriodPicker` kini mempertahankan `view` di URL. Kinerja Tim memakai `Dashboard` dengan prop `tabbed`; header dan tabnya digambar halaman lewat `ReportingTabs`.
- Bukti: Pest 959 lulus (3 dilewati, SQLite), 112 test frontend, PHPStan, Pint, `vp check`, dan tsc bersih; 32 skrip browser lulus dalam tiga kelompok terisolasi. Dicoba di aina.test (PostgreSQL, data lokal): total DO per tim sama dengan Realisasi untuk Oktober–Desember 2026, perhitungan 8–17 ms (pemanggilan pertama 71 ms), dan pemilik menyetujui tampilannya. Target kosong dan mantan anggota tidak ada di data lokal, jadi baru teruji dengan data buatan.
- Batasan: Sales yang keluar di tengah bulan tanpa target tetapi punya DO membuat porsi target tim itu tidak tampil untuk bulan tersebut.
- Skrip browser berbagi satu database di CI: `target-plan-recovery.js` menyimpan target sungguhan, jadi skrip sesudahnya tidak boleh menganggap target masih kosong.

## Pembaruan 29 Desember 2026: koreksi tanggal SPK dan DO

- Dirilis sebagai v1.26.0 pada 29 Desember 2026 (PR #247, rilis #248; commit `0792dde`), tanpa migration. Backup `aina-20261229-120327.dump` dibuat sebelum deploy; sesudahnya `/up`, `/login`, dan manual 200, queue dan scheduler aktif, notifikasi rilis terkirim ke 15 pengguna aktif. Koreksi sungguhan di production belum dicoba: [ADR-015](adr/ADR-015-stage-date-correction.md), [desain](../superpowers/specs/2026-12-29-koreksi-tanggal-spk-do-design.md), [rencana](../superpowers/plans/2026-12-29-koreksi-tanggal-spk-do.md), aturan di PIP-01 dan PIP-07 [PRD](PRD.md). Manual 1.12.0 ditulis untuk aplikasi v1.26.0.
- Pemicunya: Admin dapat membatalkan DO tetapi tidak punya pilihan DO, lalu memundurkan tahap; batas tanggal SPK ikut maju dan tanggal sebenarnya terkunci. Pada SPK, form Ubah tahap kini memberi petunjuk itu dan tidak memilih tahap mundur sebagai bawaan (`stageChoice`).
- Urutan id `stage_histories` bukan urutan kejadian: ada baris yang disisipkan belakangan di production. `StageDateCorrection` mengurutkan menurut `created_at`.
- Atas persetujuan pemilik, `deal_transactions.id` 236 dipatch langsung di production: DO (`stage_histories.id` 669) dari 28 menjadi 24 Desember, tahap asal SPK (557) menjadi Hot Prospect, dan baris 943–946 dihapus. Salinannya di audit `transaction.metadata_updated` tanpa pelaku.
- Bukti: Pest 954 lulus (3 dilewati, SQLite), test Pipeline (174) lulus juga di cluster PostgreSQL 16 sementara, 107 test frontend, PHPStan, Pint, `vp check`, dan tsc bersih; 31 skrip browser lulus dalam empat kelompok terisolasi.
- Screenshot manual belum menampilkan isian koreksi tanggal.

## Pembaruan 28 Desember 2026: tab Konversi di Capaian Sales

- Dirilis sebagai v1.25.0 (PR #244 dan #245, commit `1ea63da`) dan terpasang di production pada 28 Desember 2026, tanpa migration. Manual 1.11.0: [desain](../superpowers/specs/2026-12-28-konversi-sales-design.md), [rencana](../superpowers/plans/2026-12-28-konversi-sales.md), DSH-02 dan ANL-05 [PRD](PRD.md).
- `StageAchievements::conversionBySales` memakai kohort lead dan tahap tertinggi yang pernah dicapai, jadi tahap yang dulu diloncati ikut terhitung di sini walaupun tidak di tab Capaian. Transaksi terhitung pada pemiliknya sekarang, termasuk yang dipindah lewat Ganti PIC.
- Bukti: Pest 937 lulus (3 dilewati, SQLite), 106 test frontend, PHPStan, Pint, `vp check`, dan tsc bersih; 30 skrip browser lulus dalam tiga kelompok terisolasi. Dicoba di aina.test (PostgreSQL 16, data lokal): perhitungan di bawah 30 ms dan pemilik menyetujui tampilannya. Setelah rilis, perhitungan di production (15 Sales, Oktober–Desember 2026) selesai di bawah 40 ms; tampilannya setelah login belum diperiksa agent.
- Batas 10 poin dan 5 lead belum dinilai pemilik terhadap data asli. Di production setiap Sales punya 11–35 lead pada periode itu, jadi tanda "Data sedikit" belum muncul pada periode 3 bulan.

## Pembaruan 28 Desember 2026: perbaikan temuan audit

- Merged lewat PR #241 (`45b94d6`), dirilis di v1.24.0. Tanpa migration.
- Akun: ganti email langsung mengirim verifikasi; ganti atau reset password mengeluarkan perangkat lain. Bergantung pada `SESSION_DRIVER=database`; production sudah memakai `database` (diperiksa 28 Desember 2026).
- Impor: CSV dari Excel (BOM, `;`, Windows-1252) terbaca dan dibatasi 1.000 baris (IMP-01 [PRD](PRD.md)).
- Ganti PIC memindahkan transaksi terbuka dan follow-up tertunda (CRM-13). Karena laporan Pencapaian Tahap memakai pemilik transaksi sekarang, kejadian lama pada transaksi terbuka yang dipindah ikut terhitung untuk Sales baru. Transaksi yang tertinggal pada PIC lama sebelum perbaikan ini tidak diubah.
- Dua penugasan ulang bersamaan kini menyisakan satu PIC aktif, dibuktikan di PostgreSQL 16 lewat `tests/Performance/PostgresReassignRaceTest.php`. Estimasi closing kini tercatat di audit.
- `laravel/chisel`, `laravel/sail`, dan lima file frontend yang tidak dipakai dihapus. Checkout lain perlu `composer install` setelah menarik perubahan ini.
- Pembaruan keamanan paket merged lewat PR #242 dan dirilis di v1.24.0: Composer (antara lain Laravel 13.49, Fortify 1.45, Symfony 8.2) dan frontend (vite-plus 1.5.1, Inertia 3.12, es-toolkit, shadcn). `composer audit` dan `pnpm audit` bersih pada 28 Desember 2026.
- `deploy/vps/backup.sh` dapat menyalin backup terenkripsi ke luar server lewat `rclone`, tetapi **belum aktif di production**: pemilik memilih Google Drive (28 Desember 2026), tetapi izin Google belum dibuat dan skrip di server belum diganti ([panduan](../operations/backup-restore.md)).

## Pembaruan 28 Desember 2026: tanggal kejadian SPK/DO dan Koreksi DO oleh Supervisor

- Merged lewat PR #240 (`aa6e2cb`), dirilis di v1.24.0 dengan migration `recorded_at` yang sudah dijalankan di production: [ADR-014](adr/ADR-014-stage-event-date.md), [desain](../superpowers/specs/2026-12-28-tanggal-kejadian-spk-do-design.md), [rencana](../superpowers/plans/2026-12-28-tanggal-kejadian-spk-do.md), aturan di PIP-01 dan PIP-07 [PRD](PRD.md). Manual 1.10.0 ditulis untuk aplikasi v1.24.0.
- **Rilis ini membawa migration** `2026_12_28_100000_add_recorded_at_to_stage_histories_table` (kolom nullable `stage_histories.recorded_at`). Jalankan **sebelum** GitHub Release dipublikasikan: publikasi langsung men-deploy dan `deploy.sh` tidak menjalankan migration, sedangkan setiap perubahan tahap di kode baru menulis `recorded_at`. Urutannya: backup; salin file migration itu saja ke folder sementara di VPS (rilis lama belum memuatnya); dari `current`, jalankan `sudo -u www-data php artisan migrate --realpath --path=<file itu>`, dulu dengan `--pretend --force` (hanya mencetak SQL), lalu dengan `--force`; pastikan kolomnya ada; baru publikasikan release. Kolomnya aditif dan diabaikan kode lama; pertahankan saat rollback kode. Sesudah rollback kode, membatalkan DO bertanggal mundur membiarkan coaching tetap tertutup karena kode lama mencocokkan `created_at`; komentar baru membukanya lagi.
- Bukti: Pest 916 lulus (3 dilewati), 101 test frontend, PHPStan, Pint, `vp check`, dan tsc bersih. 29 skrip browser lulus pada `531d743`; empat skrip terkait lulus lagi setelah perbaikan `8cf04d2`. Pada `1c70551`, test Pipeline, Customer, Notifications, Reports, SalesPoints, dan seeder demo (481) lulus di cluster PostgreSQL 16 sementara; suite penuh hanya di SQLite.
- Screenshot manual belum menampilkan isian Tanggal SPK/DO.

## Pembaruan 28 Desember 2026 — sumber `call` digabung ke Database

- Atas persetujuan pemilik, 6 transaksi lama bersumber `call` (5 DO, 1 Hot Prospect, dibuat 18 November) diubah langsung di production menjadi `database`; Database menjadi 52 transaksi. Tanpa perubahan kode atau rilis: pilihan "Telepon Masuk" sudah dihapus di PR #138, dan filter serta Analisis membaca sumber dari data.
- Tiap transaksi punya audit `transaction.metadata_updated` tanpa aktor dengan `context.transaction_public_id` dan alasannya, jadi asalnya masih bisa dilacak. Backup sebelum perubahan: `aina-20261228-095917.dump`.
- Analisis Sumber periode lama ikut berubah; jumlah DO, target, dan poin tidak.
- Impor CSV masih menerima teks sumber apa pun sampai PR #239 merged; sesudah itu sumber di luar daftar form ditolak per baris.

## Pembaruan 28 Desember 2026 — Sumber, Media sosial, dan estimasi dapat diedit

- PR #235, dirilis di [v1.23.0](https://github.com/dswtech/aina-sms-v2/releases/tag/v1.23.0) dari `9bc87e3` (entri rilis dan manual 1.9.0 #236), `notify` true, tanpa migration. Backup production `aina-20261228-092920.dump` dibuat sebelum rilis.
- Sesudah deploy: `current` menunjuk rilis `9bc87e3`, `aina-queue` dan `aina-scheduler` aktif, `/up`, `/login`, dan manual 200, tidak ada job gagal, dan 15 pengguna aktif semuanya menerima notifikasi rilis. Tampilan belum dicek dengan login di production.
- Di detail transaksi, Sumber (dengan kanal untuk Iklan Digital), Media sosial pelanggan, Estimasi nilai, dan Estimasi closing (bulan ini sampai 12 bulan ke depan, boleh dikosongkan) dapat diubah di tempat.
- Daftar sumber pindah ke `TransactionMasters::formOptions` agar form baru dan detail memakai pilihan yang sama. Media sosial disimpan lewat `customers/{customer}/profile`, tidak dapat dikosongkan, dan tercatat di audit `customer.profile_updated`.
- Mengganti sumber mengubah angka Analisis Sumber periode lama, karena laporan membaca sumber saat ini.
- Bukti: Pest 895 lulus (3 dilewati), 100 test frontend, PHPStan, Pint, `vp check`, dan tsc bersih; sembilan skrip browser terkait lulus.
- Estimasi nilai hanya menerima rupiah utuh (`rupiahValue`); isian seperti "250 jt" ditolak server supaya nilai salah tidak tersimpan.

## Pembaruan 27 Desember 2026 — tahap berurutan dan rilis v1.22.0

- PR #232, dirilis di v1.22.0: [desain](../superpowers/specs/2026-12-27-tahap-berurutan-design.md), [rencana](../superpowers/plans/2026-12-27-tahap-berurutan.md), aturan di PIP-01 [PRD](PRD.md). Tanpa migration.
- `DealTransaction::transitionTo` menolak loncatan untuk semua peran; `canMoveTo` di `transaction-detail.ts` adalah cerminannya untuk pilihan form. Bila tahap berubah selagi form terbuka, form memuat ulang detail dan memakai tahap berikutnya yang sah (`stageChoice`).
- Simpan tahap meminta konfirmasi lewat `window.confirm`; skrip browser yang menyimpan tahap menggantinya lewat `addInitScript`.
- Riwayat lama tidak diubah: tahap yang dulu diloncati tetap tidak terhitung di capaian. Di production ada 102 dari 376 transaksi seperti itu (Lead ke Hot Prospect 59, Lead ke SPK 40, Prospect ke SPK 3; dihitung sesudah rilis).
- Bukti: Pest 892 lulus (3 dilewati), tes frontend, PHPStan, Pint, `vp check`, dan tsc bersih; 29 skrip browser lulus dalam empat kelompok terisolasi yang berjalan bersamaan.
- Rilis [v1.22.0](https://github.com/dswtech/aina-sms-v2/releases/tag/v1.22.0) dari `d970b17` (#232, entri rilis dan manual 1.8.0 #233), `notify` true, tanpa migration. Backup production `aina-20261228-000638.dump` dibuat sebelum rilis (jam server UTC+8).
- Sesudah deploy: `current` menunjuk rilis `d970b17`, `aina-queue` dan `aina-scheduler` aktif, `/up`, `/login`, dan manual 200, tidak ada job gagal, dan 15 pengguna aktif semuanya menerima notifikasi rilis. Tampilan belum dicek dengan login di production.

## Pembaruan 26 Desember 2026 — Koreksi DO dan rilis v1.21.0

- Admin dapat mengoreksi kendaraan, warna, ownership, area, dan pembiayaan DO bulan berjalan dan satu bulan sebelumnya tanpa Batalkan DO (PR #229): [ADR-013](adr/ADR-013-admin-do-correction.md), [desain](../superpowers/specs/2026-12-26-koreksi-do-design.md), [rencana](../superpowers/plans/2026-12-26-koreksi-do.md). Logikanya di `app/Services/DoCorrection.php`; patch langsung di production tidak perlu lagi untuk kasus dalam batas bulan itu.
- Hanya salinan yang dikoreksi difoto ulang. `do_version` menolak form yang dibuka sebelum koreksi lain. Riwayat membaca audit `transaction.do_corrected`; tidak ada baris `stage_histories` baru.
- Bukti: Pest 880 lulus (3 dilewati); test koreksi dan riwayat juga lulus di PostgreSQL 16 sementara; 29 skrip browser lulus. `do-workflow.js` sempat gagal di CI karena berganti login saat detail masih dimuat (gejala yang sama tercatat 22 Desember); kini skrip menunggu detail selesai dimuat.
- Rilis [v1.21.0](https://github.com/dswtech/aina-sms-v2/releases/tag/v1.21.0) dari `0895ab9` (#229, entri rilis dan manual 1.7.0 #230), `notify` true, tanpa migration. Backup production `aina-20261226-220701.dump` dibuat sebelum rilis.
- Sesudah deploy: `current` menunjuk rilis `0895ab9`, `aina-queue` dan `aina-scheduler` aktif, `/up`, `/login`, dan manual 200, tidak ada job gagal, dan 15 pengguna aktif semuanya menerima notifikasi rilis. Tampilan belum dicek dengan login di production dan belum ada koreksi sungguhan yang dicoba.

## Pembaruan 26 Desember 2026 — koreksi unit satu DO

- Atas persetujuan pemilik, DO `deal_transactions.id` 24 (`stage_histories.id` 581, 21 Desember) dikoreksi langsung di production: model Fortuner menjadi Innova Zenix, warna kosong menjadi Putih, `sales_points` 25 menjadi 15, dan varian "Unit: Innova Zenix V HV" ditambahkan ke catatan karena master tidak punya varian. Tanggal DO tidak berubah.
- Backup sebelum koreksi: `aina-20261226-114936.dump`. Audit `transaction.metadata_updated` (id 468) tanpa pelaku menyimpan nilai lama dan baru.

## Pembaruan 22 Desember 2026 — rilis v1.20.0

- Rilis [v1.20.0](https://github.com/dswtech/aina-sms-v2/releases/tag/v1.20.0) dari `0523968` (#222, #223, #224, entri rilis #225), `notify` true, tanpa migration. Backup production `aina-20261222-215904.dump` dibuat sebelum rilis.
- Sesudah deploy: `current` menunjuk rilis `0523968`, `aina-queue` dan `aina-scheduler` aktif, `/up`, `/login`, dan `/manual/index.html` 200, tidak ada job gagal, dan 15 pengguna aktif semuanya menerima notifikasi rilis. Tampilan belum dicek dengan login di production.
- Sisa untuk patch pemilik: dari 31 transaksi berstatus DO, 16 belum punya tanggal lahir dan 7 belum punya Ownership; gender dan pekerjaan sudah terisi semua.

## Pembaruan 22 Desember 2026 — data pembeli wajib saat DO dan grafik Pekerjaan

- Versi pertama halaman Profil Pembeli sudah di `main` (PR #222, `6905d62`). Lanjutannya di branch `feat/require-buyer-data-at-do`, [desain](../superpowers/specs/2026-12-22-data-pembeli-wajib-do-design.md) dan [rencana](../superpowers/plans/2026-12-22-data-pembeli-wajib-do.md). PR #223, dirilis di v1.20.0, tanpa migration.
- `Customer::assertProfileFor` menolak DO bila tanggal lahir, gender, atau pekerjaan kosong; form tahap DO meminta yang kurang (cerminan: `requiredProfileFields`). Fixture tes yang mencatat DO perlu ketiganya; `CustomerFactory` sudah mengisinya.
- Profil Pembeli ([ANL-11](PRD.md)) mendapat grafik Pekerjaan. Kategori kosong hilang; tiap grafik dihitung dari DO yang datanya terisi dan menulis "Berdasarkan X dari Y DO." selama ada yang kosong.
- Bukti: Pest 850 lulus (3 dilewati), tes frontend, PHPStan, Pint, dan tsc bersih; `PostgresImportConcurrencyTest` lulus di cluster sementara; semua 29 skrip browser terisolasi lulus (dijalankan dalam empat bagian; `do-workflow.js` sekali gagal menunggu halaman login, lalu lulus empat kali berturut-turut).
- Sesudah tinjauan: umur pembeli minimal 17 tahun (`Customer::isTooYoung`, cermin `latestBirthDate`), diperiksa saat tanggal lahir diisi dan saat DO; impor CSV tidak berubah. Manual 1.6.0 menulis versi aplikasi v1.20.0: samakan bila nomor rilisnya lain. Pest 852 lulus dan 29 skrip browser lulus.
- Skrip browser dulu gagal acak karena nama fixture acak ("Yunita" cocok dengan `/unit/`, inisial "DO" cocok dengan tahap, pencarian "a" tidak menemukan apa pun); `seed-isolated.php` kini memakai nama tetap. Tanda "Tersimpan" di detail transaksi tidak lagi dihapus timer dari simpan sebelumnya.
- Belum: patch data DO lama, dikerjakan terpisah oleh pemilik; kolom yang perlu diisi ada di desain.

## Pembaruan 22 Desember 2026 — grafik garis Riwayat Target

- Branch `feat/target-trend-line`: grafik Riwayat Target ([DSH-08](PRD.md)) berubah dari batang menjadi garis dengan kotak persen per bulan, kolom Rata-rata, dan tombol benchmark. Hanya frontend (`target-trend-chart.tsx`, `target-trend.ts`); server, tabel, dan CSV tetap.
- Kolom Rata-rata mencakup semua bulan selesai dalam rentang; kolom rata-rata di tabel tetap paling banyak tiga bulan selesai terakhir. Karena itu angka tiga bulan tidak lagi ditulis di subjudul grafik.
- Bukti: 91 test frontend, 15 test `TargetHistoryTest`, `vp check`, TypeScript, dan build lulus; 29 script browser terisolasi lulus (`transactions-financing-roles.js` lulus pada ulangan setelah timeout). Tampilan 390px dan 1440px, tema terang dan gelap, 9 dan 24 bulan, serta unduhan PNG diperiksa dengan data sintetis. Pest penuh 848 lulus (3 dilewati).
- Setelah audit: teks grafik minimal 11px di ponsel dan mengikuti Ukuran font, fokus pindah ke judul setelah "Kembali ke dealer", kolom Rata-rata menyebut jumlah bulan, dan PNG memuat legenda. Diuji ulang dengan test frontend serta script browser `target-reminder`, `accessibility`, dan `narrow-viewport-reflow`.
- Setelah review: bulan mendatang hanya menampilkan target (tanpa titik realisasi, persen "–"), dan persen grafik dibulatkan ke bawah. Tabel dan CSV masih menulis 0 untuk bulan mendatang.
- Dirilis di v1.20.0 (PR #224). Belum: dicek dengan data sungguhan.

## Pembaruan 22 Desember 2026 — rilis v1.19.0 dan patch data DO

- Rilis [v1.19.0](https://github.com/dswtech/aina-sms-v2/releases/tag/v1.19.0) dari `a94596a` (#217, #218, #219, entri rilis #220), `notify` true, tanpa migration. Backup production `aina-20261222-145506.dump` dibuat sebelum rilis.
- Sesudah deploy: `current` menunjuk rilis `a94596a`, `aina-queue` dan `aina-scheduler` aktif, `/up` dan `/login` 200, notifikasi rilis terkirim. Tampilan belum dicek dengan login di production.
- Sebelum rilis, atas persetujuan pemilik dan tanpa backup database, empat DO tanpa pembiayaan (`deal_transactions.id` 82, 131, 144, 318) dipatch langsung di production: pembiayaan (82 dan 131 kredit TAF, asuransi kombinasi; 144 dan 318 cash), warna Putih pada 131 dan 144, serta `financing_snapshot` riwayat DO. Tanggal DO dan poin tidak berubah. Audit `transaction.metadata_updated` tanpa pelaku.
- Nilai sebelum patch: pembiayaan, leasing, dan asuransi keempatnya kosong; warna 131 dan 144 kosong.
- Sisa: 19 DO November–Desember masih kosong di warna atau Ownership. Field itu terkunci pada DO; Admin hanya bisa membatalkan DO pada bulan yang sama.

## Pembaruan 22 Desember 2026 — field wajib sebelum DO

- PR #219 (`fix/require-do-fields`): `DealTransaction::transitionTo()` menolak DO bila unit, warna, atau jenis pembiayaan kosong; kredit juga wajib leasing (atau nama lain) dan asuransi. [PRD PIP-08 dan bagian 8](PRD.md) disamakan.
- Form tahap DO tidak memuat field warna/pembiayaan; pengguna mengisinya di panel detail transaksi.
- Bukti: Pest 842 lulus (3 dilewati), Pint bersih, suite browser terisolasi penuh lulus.
- Belum: data DO production Nov–Des 2026 yang belum lengkap tidak diubah; menunggu keputusan pemilik.

## Pembaruan 8 Desember 2026 — rentang bulan filter estimasi closing

- Branch `feat/closing-month-filter-range`, desain [spec](../superpowers/specs/2026-12-08-closing-month-filter-range-design.md) dan [rencana](../superpowers/plans/2026-12-08-closing-month-filter-range.md).
- Dropdown **Estimasi closing** di `resources/js/pages/transactions/index.tsx` kini memakai helper murni `closingMonthOptions` di `resources/js/lib/transaction-labels.ts` untuk menampilkan **3 bulan ke belakang, bulan berjalan, dan 6 bulan ke depan** (`Asia/Jakarta`, total 10 bulan, ditambah bulan URL di luar rentang). Tujuannya agar transaksi aktif yang estimasi closing-nya terlewat mudah ditemukan dan diperbarui.
- Backend (`DealTransaction::scopeClosingIn`, `TransactionController::filtered`) dan `TeamPerformance` tidak berubah; realisasi DO, target, gap, dan laporan Analisis bulan sebelumnya tidak terpengaruh (hanya `stageCounts` tahap aktif pada dashboard bulan lampau yang membaca `expected_closing_month`).
- Bukti: `pnpm run test:frontend` 82/82 lulus (termasuk 3 unit test baru di `tests/Frontend/closing-month-options.test.mjs`), `pnpm run types:check` dan `pnpm run check` bersih, `php artisan test --filter=TeamPerformanceTest` 27/27 lulus (515 assertions, termasuk test filter `closing_month` bulan lampau).
- Belum: pemeriksaan visual browser langsung pada `/transactions` dan suite Pest penuh.

## Pembaruan 3 Desember 2026 — label target Admin di kartu forecast dan rilis v1.18.1

- PR #212 (`288e970`): di `/targets`, Admin melihat "Belum ditetapkan" pada kotak Target kartu **Asal forecast** padahal Supervisor melihat target tim. Ini bukan masalah data: `TeamPerformance::build` sengaja tidak mengirim target management ke Admin (`$canViewManagementTarget` hanya Supervisor dan Branch Manager, ORG-06), lalu `amount(null)` menampilkannya sebagai "Belum ditetapkan". `ForecastBreakdown` di `resources/js/components/team-performance.tsx` kini menyembunyikan kotak Target dan Gap ke forecast untuk Admin, sama seperti kolom target di `PerformanceTable`; grid tidak dipaksa 5 kolom saat tersisa 3 kotak. Backend tidak berubah; Supervisor dan Branch Manager tidak terpengaruh.
- Rilis v1.18.1, 3 Desember 2026 (#212, entri rilis PR #213, `afc6b7d`): backup production (`aina-20261203-130711.dump`), tanpa migration, deploy sukses. Sesudahnya: `current` menunjuk rilis `afc6b7d`, tidak ada migration tertunda, `aina-queue` dan `aina-scheduler` aktif, `/up` dan `/login` 200.
- Entri v1.18.1 keliru memakai `notify` false (meniru patch 1.5.x), sehingga tidak ada notifikasi lonceng. Pemilik produk memutuskan membiarkannya. Aturan ke depan: `notify` true bila ada perubahan yang dirasakan pengguna, walau hanya satu role, sesuai `docs/operations/release-log.md`.
- Bukti: `vp check` pada file yang diubah, `tsc --noEmit`, dan `pnpm run build` bersih; runner browser terisolasi untuk `accessibility.js` (23/23, termasuk tes baru kartu forecast Admin vs Supervisor), `target-forecast-breakdown.js`, dan `target-role-metrics.js` lulus; Pest `--filter=Release` 26/26; CI PR dan `main` hijau.
- Belum: tampilan `/targets` sebagai Admin belum dicek langsung di production.

## Pembaruan 3 Desember 2026 — filter estimasi closing dan rilis v1.18.0

- PR #209 (`23dd531`): panel filter `/transactions` mendapat dropdown **Estimasi closing** (Semua bulan, Belum diisi, bulan berjalan + 11 bulan ke depan) yang mengirim parameter `closing_month` (`YYYY-MM` atau `missing`) yang sudah didukung backend. Memilih bulan mengosongkan rentang tanggal tahap agar tidak bentrok dengan default "bulan ini"; Reset ikut membersihkan. Hanya `resources/js/pages/transactions/index.tsx` yang berubah. Estimasi kosong tetap kekurangan data sesuai [FCT-01](PRD.md).
- Rilis v1.18.0, 3 Desember 2026 (#209, entri rilis PR #210, `a1d0b00`): backup production (`aina-20261203-115619.dump`), tanpa migration, deploy sukses, 17 pengguna diberi tahu. Sesudahnya: tidak ada migration tertunda, `aina-queue` dan `aina-scheduler` aktif, `/up` dan `/login` 200.
- Bukti: `tsc --noEmit` bersih, `pnpm run test:frontend` 79/79 lulus, CI PR dan `main` hijau. Test PHP dan browser tidak dijalankan lokal (PHP lokal 8.2, dependensi butuh 8.4).
- Belum: filter Estimasi closing dicoba langsung di production, dan belum ada test browser untuk filter ini.

## Pembaruan 2 Desember 2026 — tampilan Poin Saya dan rilis v1.17.0

- PR #206 (`70c1bd5`): `/sales-points` untuk role `sales` tidak lagi memakai tabel. Isinya kartu poin bulan ini (kategori, poin vs target, persen, unit, pita) dengan meter bergaris 100/110/120% dan teks "Kurang N poin untuk ≥ X%" atau "Pita tertinggi tercapai.", kartu Masa evaluasi (meter evaluasi, poin per bulan, catatan DO lintas tim), dan kartu DO bulan ini yang langsung terbuka. Tabel Supervisor, Branch Manager, dan Admin tidak berubah; backend tidak berubah. Requirement tetap [PNT-04](PRD.md).
- `EvaluationProgress` dipindah dari `dashboard.tsx` ke `resources/js/components/sales-evaluation-progress.tsx` dan dipakai bersama Beranda dan Poin Saya. Di bawah `sm` label 110% di meter disembunyikan karena bertumpuk; garisnya tetap.
- `tests/Browser/sales-points.js` kini juga menguji role Sales di 1280px dan 390px (tanpa tabel, meter, DO dan poin per bulan tanpa klik, tanpa scroll samping).
- Rilis v1.17.0, 2 Desember 2026 (#205, #206, entri rilis PR #207, `f57c66d`): backup production (`aina-20261202-233554.dump`), tanpa migration, deploy sukses, 17 pengguna diberi tahu. Sesudahnya: tidak ada migration tertunda, `schedule:list` menampilkan `notifications:sales-recommendations` (17:10 UTC = 00:10 WIB), `/up` dan `/login` 200, halaman login menampilkan 1.17.0.
- Bukti: `vp check` file yang diubah dan `tsc` bersih, Pest `SalesPoints` 61 lulus, `sales-points.js` dan `dashboard-layout.js` lulus lokal, CI PR dan `main` hijau. Mode gelap diperiksa lewat screenshot desktop dan 390px.
- Belum: Poin Saya dengan login Sales asli (lokal maupun production) dan tampilan notifikasi rekomendasi di lonceng setelah run pertama command harian.

## Pembaruan 2 Desember 2026 — notifikasi rekomendasi kategori

- Branch `feat/sales-recommendation-notification`. Command `notifications:sales-recommendations` (harian 00:10 WIB) mengirim notifikasi database `SalesRecommendationsSummary` (`kind` `sales_recommendation`, label "Kategori Sales") bila ada rekomendasi naik/turun/keluar yang belum pernah dilaporkan. Penerima: Admin dan Branch Manager untuk semua Sales dealer, Supervisor hanya untuk Sales di timnya saat ini. Admin ditautkan ke Kategori & Poin Sales, yang lain ke Poin Sales bulan akhir masa.
- Dedup per penerima memakai `data.keys` (`<user_id>|<period_end>`) dari notifikasi sebelumnya; karena notifikasi dipangkas setelah 90 hari, rekomendasi yang masih menunggu selama itu dilaporkan lagi sebagai pengingat. Run pertama setelah deploy melaporkan semua rekomendasi yang sedang menunggu. Tanpa migration; setelah deploy cek `schedule:list` di VPS.

## Pembaruan 2 Desember 2026 — penerapan kategori yang terlambat (v1.16.0)

- Kategori Sales berlaku sampai diganti; Admin tidak perlu menetapkannya tiap bulan, hanya saat ada rekomendasi. Catatan 1 Desember bahwa "Tetapkan" hanya mengisi form sudah tidak berlaku: sejak PR #200 "Tetapkan" dan "Setujui semua" langsung menyimpan. Aturan kanonik di [PNT-08](PRD.md).
- PR #202 (`8fa09f7`): bila Admin baru menerapkan rekomendasi lebih dari sebulan setelah masa berakhir, kategori dulu mulai di bulan berjalan dan bulan di antaranya hilang dari masa kategori baru. Kini `SalesEvaluation::pending()` membawa `apply_month` (bulan sesudah `period_end`), dipakai tombol dan `approve-all`; `SalesPointSettings::assignCategory` hanya menerima bulan lampau bila kategori dan bulannya sama dengan rekomendasi yang masih menunggu. Tanpa migration.
- Rilis v1.16.0, 2 Desember 2026 (#200–#202, entri rilis PR #203, `b10fac3`): backup production (`aina-20261202-105035.dump`), tanpa migration, deploy sukses, 17 pengguna diberi tahu. Sesudahnya: tidak ada migration tertunda, `aina-queue` dan `aina-scheduler` aktif, `/up` dan `/login` 200. Halaman Kategori & Poin Sales setelah login di production belum dilihat di browser.
- Bukti: Pest penuh lulus (839 tes, 836 lulus, 3 skip), Pint, `pnpm run check` dan `tsc` bersih, CI PR dan `main` hijau. Skrip `tests/Browser/sales-point-settings.js` diperbarui (`apply_month`) tetapi suite browser belum dijalankan lokal.
- Kebersihan repo: worktree `aina-sms-evaluation` dan branch lokal yang sudah merged dihapus; hanya `main` tersisa. File untracked `.claude/`, `docs/promo/`, `scripts/`, `skills-lock.json` di checkout utama milik pemilik dan sengaja tidak disentuh.
- Notifikasi rekomendasi baru: lihat pembaruan di atas.

## Pembaruan 1 Desember 2026 — Evaluasi kategori Sales

- Branch `feat/sales-category-evaluation`, desain [spec](../superpowers/specs/2026-12-01-evaluasi-kategori-sales-design.md); requirement di [PNT-06..08](PRD.md), istilah di [knowledge](knowledge.md). Batas evaluasi SK disimpan di aturan kategori per bulan; progres dan rekomendasi dihitung saat dibuka (`SalesEvaluation`), tanpa tabel atau job baru.
- Admin melihat bagian "Rekomendasi" di Kategori & Poin Sales; "Tetapkan" hanya mengisi form yang ada. Sistem tidak mengubah kategori dan tidak menonaktifkan user; "keluar" hanya teks.
- Fixture browser berjalan pada waktu nyata sehingga belum ada masa yang berakhir: skrip browser memeriksa keadaan kosong, lalu menyuntikkan satu rekomendasi ke props halaman nyata untuk menguji "Tetapkan" (mengisi kategori dan bulan berjalan, memindahkan fokus, dan bisa diisi ulang tanpa menyimpan). Logika rekomendasi diuji di backend.
- Migrasi `2026_12_01_100000_add_evaluation_thresholds_to_sales_point_rules`: di production jalankan `backup.sh` lalu `migrate` SEBELUM rilis (kode baru membaca kunci baru). Efek samping: di antara migrate dan deploy, form aturan lama tidak bisa menyimpan (`evaluation_minimum` dihapus sehingga validasi gagal); tidak ada kerusakan data. Rule set berbentuk lama tidak dievaluasi (hasil null), bukan error.

## Pembaruan 30 November 2026 — Poin Sales

- Branch `feat/sales-points`, desain [spec](../superpowers/specs/2026-11-30-poin-sales-design.md) dan [rencana](../superpowers/plans/2026-11-30-poin-sales.md); requirement di [PNT-01..05](PRD.md), istilah di [knowledge](knowledge.md). Pendekatan B: poin difoto pada DO, Fleet dihitung saat rekap.
- Migrasi `2026_11_30_100000_create_sales_points` wajib dijalankan di production sebelum rilis (backup lebih dulu, lalu migrate sebagai www-data). Ia menambah kolom poin model, foto poin pada DO, tabel rule set dan kategori Sales, serta mengisi poin awal dan backfill DO yang ada.
- DO yang terealisasi antara migrate dan deploy tersimpan tanpa poin; rekap membaca poinnya dari Master Kendaraan, jadi tidak perlu langkah manual setelah deploy.
- Setelah deploy, Admin harus menetapkan kategori setiap Sales dengan bulan mulai berlaku 2026-11 di Pengaturan Dealer → Kategori & Poin Sales (`/dealer-settings/sales-points`); sebelum itu Sales tampil "belum ada kategori". Halaman grading di `/sales-points`.
- Fase berikut belum dikerjakan dan dicatat di [Keputusan Terbuka 8](PRD.md): insentif rupiah, karier otomatis, Sales Counter, Freelance. Tanggal mulai karier 2026-12-01 hanya disimpan dan ditampilkan.

## Pembaruan 28 November 2026 — Analisis Sumber & Model (v1.12.0)

- Merged lewat PR #187 (`a302f01`), dirilis sebagai v1.12.0 lewat PR #188 (`f911e0b`). Hasil critique halaman Analisis: navigasi "Analisis Sumber / Analisis Model" yang tampak tab tetapi hanya anchor diganti tab sungguhan (`?view=model`, pindah di sisi klien, kedua panel tetap tercetak). Aturan visual di [DESIGN.md](../../DESIGN.md) bagian Components.
- Drilldown pindah ke Sheet (kanan di desktop, bawah di bawah 768px) dengan pilihan ganti sumber/model; menutup Sheet menghapus `dimension`/`value` dan mengembalikan fokus ke pemicu. Baris drilldown tanpa ID publik: Sales, tanggal masuk, dan umur di tahap dari `progress_at` (prop baru `analytics.drilldown.*.progress_at`) atau tanggal DO/Lost. Supervisor dan Admin membuka `/transactions?transaction=…` di tab baru; Branch Manager tanpa tautan karena tidak punya akses Transaksi.
- Analisis Model mendapat ConversionBars dan kolom Conversion (DO ÷ lead, dihitung di frontend; CSV tidak berubah). Baris "Lainnya" tidak menentukan skala `StageBars`. Porsi sumber menjadi pie penuh. Overlay `ui/sheet.tsx` disembunyikan saat print untuk semua Sheet.
- React Compiler aktif: hook di dalam object literal (`{ a: useRef() }`) ter-cache dan memicu React error #300 saat render ulang; deklarasikan hook terpisah.
- DESIGN.md disusun ulang ke judul standar (Overview, Colors, Typography, Layout, Shapes, Components, Do's and Don'ts) tanpa mengubah isi; tidak dipadatkan (`design-compact`) karena dokumen proyek merujuknya sebagai aturan visual kanonik.
- Rilis v1.12.0, 28 November 2026: backup production (`aina-20261128-220114.dump`), tanpa migration, deploy sukses, 17 pengguna diberi tahu. Sesudahnya: tidak ada migration tertunda, `aina-queue` dan `aina-scheduler` aktif, `/up` dan `/login` 200. Tampilan setelah login di production belum dilihat di browser.
- Bukti: `pnpm run check`, Pest analitik dan ekspor, serta skrip browser `analytics-recovery`, `analytics-chart-drilldown`, `analytics-export`, `accessibility`, `narrow-viewport-reflow` lulus; CI PR dan `main` hijau. Fixture `accessibility` dan `analytics-export` dimuat tanpa pilihan drilldown karena Sheet modal menutupi halaman.

## Pembaruan 28 November 2026 — audit kode dan masa simpan data

- Branch `refactor/audit-cleanup` dari audit seluruh repo. Pencarian nomor telepon (awalan 0, penuh atau sebagian) kini satu aturan lewat `PhoneNormalizer::searchDigits` di halaman Pelanggan, Transaksi dan pencarian pelanggan form transaksi.
- Dihapus: halaman `welcome` dan `module-status`, 11 file frontend yatim (termasuk `lib/area-preview.ts`), lima method model tak terpakai, font Instrument Sans, 15 package npm (13 `@radix-ui/react-*` diganti `radix-ui`, `@tabler/icons-react` diganti `lucide-react`, `concurrently`) atas persetujuan pemilik. Ekspor PNG kini memakai Inter.
- Duplikasi disatukan: filter tab Buku Pelanggan, dan `TransactionMasters::formOptions`/`assignableSales` untuk tiga halaman.
- Masa simpan baru ([IMP-04, CVS-17, keputusan 6](PRD.md)): `data:prune` harian 01:15 WIB menghapus file CSV impor > 30 hari dan notifikasi > 90 hari (kecuali intent email coaching pending/queued). Tanpa migration. Penghapusan pertama di production tidak dapat dibalik; restart `aina-scheduler` setelah deploy.
- Bukti: `composer ci:check` lulus (761 tes, 758 lulus, 3 skip) dan suite browser terisolasi lulus (`transactions-financing-roles.js` timeout dua kali lalu lulus tiga kali berturut-turut tanpa perubahan). Belum: PostgreSQL untuk `data:prune`.

## Pembaruan 25 November 2026 — halaman Coaching

- Merged lewat PR #182 (`e04c3b7`), dirilis sebagai v1.10.0 lewat PR #183 (`b1a0301`). Menambah menu Coaching dua panel ([CVS-15, CVS-16](PRD.md), [desain](../superpowers/specs/2026-11-25-coaching-inbox-design.md)). `/coaching` dan `/transactions/{transaction}/coaching` memakai satu halaman; tautan notifikasi, email dan Beranda tidak berubah. Filter `transaction` ditambahkan pada daftar Transaksi dan ekspor CSV. Manual 1.5.0. Tanpa package baru: `shadcn add bubble` mencoba menambah package npm `cn`; dibatalkan dan diganti `@/lib/utils`.
- Migration `2026_11_25_110000_add_coaching_closed_at_to_deal_transactions_table` sudah dijalankan di database lokal dan production atas perintah pemilik (25 November 2026). Lingkungan lain harus menjalankannya sebelum kode baru aktif; tanpa kolom itu halaman Coaching dan perubahan tahap ke DO atau Lost error.
- Rilis v1.10.0, 25 November 2026: backup production, migration sebelum rilis (7 transaksi DO berkomentar ditandai selesai), deploy sukses, 17 pengguna diberi tahu. Sesudahnya: tidak ada migration tertunda, layanan aktif, `/up` dan `/login` 200, tidak ada percakapan DO/Lost yang tertinggal terbuka. Tampilan setelah login di production belum dilihat di browser.
- Form estimasi closing kini terbuka otomatis hanya untuk SPK yang estimasinya kosong atau lewat; tahap lain tetap dapat dibuka manual.
- Bukti: `composer ci:check` lulus (756 tes, 753 lulus, 3 skip), 345 tes terkait lulus pada PostgreSQL 16 sekali pakai, skrip browser terisolasi lulus, dan tampilan diperiksa pada 390/768/1440px terang dan gelap dengan data demo sekali pakai.
- DO dan Lost menutup percakapan dan komentar (izin `create`); penerima notifikasi memakai izin `participate` supaya komentar terakhir sebelum transaksi tutup tetap sampai.
- Di luar cakupan: realtime, badge angka di menu, filter per Sales, pencarian isi chat. "Komentar belum dibaca" di Beranda tetap memakai notifikasi 3 hari.

## Pembaruan 25 November 2026 — hapus transaksi ganda

- Branch `feat/delete-duplicate-transactions` menambah tombol Hapus di detail transaksi untuk Admin dan Supervisor ([PIP-09](PRD.md), [ADR 012](adr/ADR-012-soft-delete-transactions.md)) dan manual 1.4.0. Tanpa package baru.
- Migration `2026_11_25_100000_add_deleted_at_to_deal_transactions_table` belum dijalankan ke database non-test. Saat rilis, jalankan sebelum kode baru aktif; tanpa kolom itu halaman transaksi dan laporan error.
- Branch yang sama memperbaiki Riwayat Pelanggan (`CustomerHistoryController`) yang error 500 di PostgreSQL: tiga `?` untuk dua tahap tertutup sejak Delivery dihapus. SQLite mengisi NULL diam-diam, sehingga CI tetap hijau.
- Bukti: `composer ci:check` lulus (736 tes, 733 lulus, 3 skip) dan 27 skrip browser terisolasi lulus (sebelum perbaikan Riwayat Pelanggan). PostgreSQL 16 sekali pakai: hanya `SalesCalendarTest` gagal pada suite penuh karena ID ditulis mati di test, sama seperti `main` (`cbd4b2a`).

## Pembaruan 25 November 2026 — Sales selalu mempunyai tim

- Branch `fix/sales-always-in-team` menolak "Lepaskan" untuk Sales dan menolak menonaktifkan tim yang masih mempunyai Sales aktif ([ORG-02 dan ORG-03](PRD.md#72-organization--team-org)). Tanpa migration dan package baru.
- Akun Sales nonaktif tidak menahan penonaktifan tim. Bila diaktifkan lagi sesudahnya, akun itu tanpa tim sampai Admin menempatkannya; sampai saat itu transaksi terbukanya tidak terlihat Supervisor.
- Belum: Sales tanpa tim di production belum diperiksa dan PostgreSQL belum dicoba.

## Pembaruan 24 November 2026 — peta FOA dan batang porsi PMA di Mapping Area

- Tata letak Mapping Area diganti setelah pemilik menyetujui wireframe "peta A": donut FOA/PMA (disetujui 20 November) menjadi satu batang porsi, ditambah peta kecamatan FOA. Aturan di [PRD bagian 8](PRD.md), tampilan di [DESIGN.md](../../DESIGN.md).
- Batas 185 kecamatan ada di `resources/js/lib/area-boundaries.ts` (dibuat dari `cahyadsn/wilayah_boundaries`, MIT, kode Kemendagri, dibaca 24 November 2026). Batas disederhanakan dan belum diperiksa orang lapangan; jangan diedit manual. Kecamatan baru di master wajib punya batas (`tests/Frontend/area-map.test.mjs`).
- `months` pada `TransactionReports::mappingArea` kini minimal enam bulan dan dapat dimulai sebelum `from`; `regions` mendapat `foa`. Tanpa migration dan package baru.

## Pembaruan 24 November 2026 — riwayat pencapaian target dan pengingat

- Branch `feat/target-history` menambah Analisis > Riwayat Target (`/analytics/target-history`, [DSH-08](PRD.md)) lewat `TargetHistory` dan pengingat Supervisor ([DSH-09](PRD.md)) lewat `TargetReminder` dan shared prop `targetReminder`. Tanpa migration dan package baru.
- `TeamPerformance` tidak lagi menuntut target dari tim untuk bulan sebelum tim itu dibuat (FCT-04); dashboard bulan lampau ikut berubah. `TargetHistory` memakai aturan yang sama dan test-nya merekonsiliasi setiap bulan dengan `TeamPerformance::build`.
- Admin belum punya layar pengisian target walaupun endpoint mengizinkan, jadi hanya Supervisor yang diingatkan.
- Belum: PostgreSQL belum dicoba (tes memakai SQLite); manual pengguna dan catatan rilis belum diperbarui.

## Pembaruan 24 November 2026 — "login sebagai" (hanya lihat)

- Branch `feat/login-sebagai` menambah tombol "Login sebagai" di halaman Pengguna sesuai [ADR 011](adr/ADR-011-read-only-impersonation.md) dan [IAM-09](PRD.md). Sesi menyimpan `impersonator_id`. `EnforceImpersonationReadOnly` menolak semua non-GET serta kedua export CSV, dan admin melihat toast "Mode lihat saja".
- Audit `impersonation.started`/`impersonation.stopped` mencatat Admin sebagai pelaku. Angka target management tetap tampil saat melihat sebagai Supervisor atau Branch Manager.
- Tanpa migration. Route GET baru tidak boleh mengubah data, karena middleware hanya memblokir non-GET dan export.

## Pembaruan 20 November 2026 — tahap Delivery dihapus

- Branch `feat/remove-delivery-stage` menghapus tahap Delivery sesuai [ADR 010](adr/ADR-010-remove-delivery-stage.md). DO kini tahap akhir; [PIP-02 dan PIP-07](PRD.md#74-sales-pipeline-pip) diperbarui.
- Migration `2026_11_20_100000_remove_delivery_stage` tidak bisa dibalik: transaksi Delivery menjadi DO, riwayat Delivery dihapus, dan follow-up tertunda pada transaksi DO dibatalkan. Production butuh backup dan perintah eksplisit pemilik sebelum `migrate`.
- Batalkan DO hanya bisa dilakukan di bulan Jakarta yang sama dengan event DO aktif. Export CSV Analytics kehilangan kolom Delivery.

## Pembaruan 19 November 2026 — warna kendaraan dan Ownership

Branch `feat/vehicle-color-ownership` (PRD PIP-08) menambah kolom `vehicle_color` (teks, maks 50) dan `vehicle_ownership` (`first_buyer`, `additional`, `trade_in`) pada transaksi lewat migration `2026_11_19_100000`. Diisi di Transaksi Baru, dialog SPK (warna bersama kendaraan), panel detail (baris Warna dan Ownership), dan dialog DO (Ownership wajib bila kosong). Kunci mulai DO memakai policy `update` yang sudah menolak tahap tertutup. Tampil di sel unit daftar (baris kedua), judul modal detail (model · warna), pencarian (warna), dan kolom CSV Warna/Ownership. Fixture test DO lama kini mengirim Ownership. Verifikasi: seluruh suite Pest, `check`, `types:check`, `test:frontend` lulus.

Belum: impor CSV belum punya kolom warna/Ownership; warna di panel detail tidak bisa dikosongkan (picker teks menolak isian kosong); suite Browser belum dijalankan.

## Pembaruan 19 November 2026 — grafik di Analisis Sumber & Model

Branch `feat/analytics-charts` (PRD ANL-02 sampai ANL-04) menambah grafik SVG tanpa dependency baru di `/analytics`: ringkasan tahap, diagram alur sumber → tahap terjauh, donut porsi, conversion per sumber, dan bar bertumpuk per model (9 teratas + Lainnya). Di mode Pencapaian, diagram alur dan conversion diganti bar kejadian tahap. Setiap baris sumber/model kini membawa `furthest` (lead/spk/do/delivery yang menjumlah ke total, hanya mode Akuisisi; `null` di Pencapaian). Tabel, kartu mobile, Drilldown, dan CSV tidak berubah; grafik disembunyikan saat cetak.

## Pembaruan 19 November 2026 — tanggal tahap sah dan Capaian Sales

Branch `feat/stage-date-achievement` ([spec](../superpowers/specs/2026-11-19-stage-date-achievement-design.md); PRD CRM-06, DSH-02, ANL-05) menerapkan aturan tanggal tahap sah: tanggal tahap yang gugur karena transaksi mundur ke tahap lebih awal tidak dihitung, berlaku surut. Hasilnya: filter Transaksi "Rentang tanggal tahap"; halaman Analisis > Capaian Sales (`/analytics/stage-achievement`); mode Pencapaian mengabaikan tahap yang gugur; Beranda Supervisor menampilkan tabel capaian per tahap dan daftar prioritas ringkas. Tanpa migration. Verifikasi: `composer test` (pint, PHPStan, seluruh suite Pest), `pnpm run check`, `types:check`, `test:frontend` dan build lulus.

Belum selesai: PostgreSQL belum dicoba (tes memakai SQLite), jadi cek `/transactions` dan `/analytics/stage-achievement` di staging; suite Browser belum dijalankan; tautan notifikasi stagnan `/transactions?tab=stagnant` masih memakai rentang bulan berjalan bawaan (sudah ada sebelumnya, tindak lanjut).

## Pembaruan 18 November 2026 — rilis log dan notifikasi rilis

Semua pengguna menerima notifikasi saat versi baru berjalan dan bisa membuka `/rilis` (CVS-14 di PRD). Riwayat rilis ada di `config/releases.php`; `deploy.sh` menjalankan `release:announce`. Tanpa migration. Proses menulis entri ada di [release-log.md](../operations/release-log.md); desain di [spec](../superpowers/specs/2026-11-18-release-log-design.md) dan [rencana](../superpowers/plans/2026-11-18-release-log.md); branch `feat/release-log`.

## Pembaruan 18 November 2026 — ganti username sendiri satu kali

Branch `feat/username-self-change` menerapkan [ADR 009](adr/ADR-009-user-chosen-username.md) (IAM-08): `PATCH settings/profile/username`, kolom `users.username_changed_at`, nama lama ditahan di `username_reservations`. Migrasi baru perlu `migrate` oleh operator saat rilis.

## Pembaruan 18 November 2026 — riwayat notifikasi in-app 3 hari

Sales dan Supervisor melihat riwayat notifikasi 3 hari di `/notifications` (CVS-11 sampai CVS-13 di PRD): perubahan tahap, komentar coaching, dan transaksi stagnan. Command `notifications:detect-stagnant` berjalan harian pukul 00:05 Jakarta lewat `aina-scheduler`. Desain dan rencana ada di [spec](../superpowers/specs/2026-11-18-in-app-notification-history-design.md) dan [rencana](../superpowers/plans/2026-11-18-in-app-notification-history.md); branch `feat/notification-history`.

## Pembaruan 18 November 2026 — v1.2.3 lewat VPS dan pembersihan Vercel

Release v1.2.3 (commit `25f44b9`, tanpa migration) adalah rilis pertama lewat workflow SSH: semua langkah hijau, `current` di VPS menunjuk commit itu, `/up` dan `/login` 200. CI berjalan di PHP 8.5; app GitHub Vercel dan secret VERCEL_TOKEN sudah dicopot pemilik. Branch chore/remove-vercel-leftovers menghapus vercel.json, Dockerfile.vercel, .dockerignore dan skrip startup Vercel serta memindahkan skrip rilis ke deploy/release. Perintah artisan app:invite-preview-admin dan app:prepare-production (bergantung variabel Vercel) dihapus bersama config/deployment.php, tes-nya, dan fallback DATABASE_URL Neon di config/database.php pada branch chore/remove-vercel-artisan-commands; admin pertama tetap lewat app:invite-first-admin.

## Pembaruan 18 November 2026 — rilis otomatis ke VPS

Workflow production-release kini men-deploy ke VPS lewat SSH, hanya saat GitHub Release stable dipublikasikan ([runbook](../operations/vps-deployment.md#deploy-otomatis-dari-github-release)); kode rilis Vercel dihapus karena akun Vercel diblokir. Key CI khusus dibatasi ke wrapper yang hanya menerima SHA. Jalur lengkap diuji dengan commit v1.2.2 (kode sama dengan production), `/up` dan `/login` 200. Secret `VPS_SSH_KEY` harus disimpan pemilik di GitHub sebelum rilis berikutnya; rilis nyata lewat workflow belum pernah dijalankan.

## Pembaruan 17 November 2026 — VPS production berjalan (fresh install)

Pemilik memindahkan production dari Vercel ke VPS ([ADR 008](adr/ADR-008-vps-hosting.md), [runbook](../operations/vps-deployment.md)) sebagai instalasi baru: tanpa migrasi data dari Neon. Server Ubuntu 26.04 (2 vCPU, 2 GB) menjalankan Nginx, PHP 8.5-FPM (PPA ondrej belum mendukung 26.04), PostgreSQL lokal, Node 24, ufw, fail2ban, backup harian, rilis v1.2.2, queue worker dan scheduler. APP_KEY dibuat di server, migration dijalankan pada database kosong, undangan Admin pertama terkirim dan emailnya diterima pemilik. DNS aiia mengarah ke VPS (A record), HTTPS Certbot aktif, `/up` dan `/login` 200 dari luar setelah port 443 dibuka di firewall penyedia. Aktivasi dan login Admin sudah dikonfirmasi pemilik; SSH password/root dimatikan; salinan `.env` disimpan manual di laptop pemilik (dump database belum di luar server). Belum ada: suite tes pada PHP 8.5, backup di luar server, hardening SSH, dan workflow production-release masih menarget Vercel.

## Pembaruan 20 November 2026 — patcher FOA/PMA untuk rilis berikutnya

Migration `2026_11_21_100000_reset_foa_pma_and_resnapshot_do` (branch `fix/foa-pma-production-patch`) menimpa pilihan Admin: setiap dealer mendapat FOA = 16 kecamatan Kabupaten Bandung Barat dan PMA = tujuh kab/kota, lalu `is_foa`/`is_pma` semua snapshot DO dihitung ulang dari kode kecamatan/kab-kota yang tercatat (field snapshot lain dan snapshot pembiayaan tidak berubah; DO tanpa snapshot tetap belum terverifikasi). Deploy VPS tidak menjalankan migration: pemilik perlu backup database lalu `php artisan migrate --force` setelah rilis. Tidak bisa dibalik selain dari backup. Di branch yang sama, nama kota untuk Kota Lain menjadi opsional di semua input area (create lead, Detail, profil pelanggan, import); Kota Lain tanpa nama tetap area lengkap untuk SPK/DO dan tampil "Kota Lain".

## Pembaruan 20 November 2026 — FOA kecamatan, PMA kab/kota

Pemilik mengoreksi catatan 17 November: FOA adalah kecamatan dealer di Kabupaten Bandung Barat dan menjadi ukuran penilaian (porsi DO dari FOA), sedangkan PMA adalah tujuh kab/kota yang masih digarap. Branch `feat/pma-region-report` mengembalikan label kecamatan ke FOA, menambah Purwakarta, Cianjur dan Subang ke master (185 kecamatan), tabel `dealer_pma_regions` yang diatur Admin, snapshot `is_pma` (DO lama diisi sekali dari kode kab/kota terhadap daftar bawaan), serta laporan Mapping Area dua bagian FOA/PMA dengan unduhan PNG/CSV per kartu. Desain dan rencana: [spec](../superpowers/specs/2026-11-20-pma-region-report-design.md), [plan](../superpowers/plans/2026-11-20-pma-region-report.md); aturan di PRD ANL-10 dan bagian 8. Kode kecamatan baru diambil dari data Kemendagri wilayah.id karena endpoint BPS SIG tidak tersedia; KBB identik dengan master lama. Screenshot manual Supervisor Mapping Area belum diperbarui.

## Pembaruan 17 November 2026 — istilah FOA menjadi PMA

Pemilik mengoreksi istilah: wilayah utama dealer disebut PMA (Primary Market Area), bukan FOA. Branch `refactor/foa-to-pma` mengganti semua teks UI (menu Area & PMA, Pengaturan Dealer, Mapping Area, catatan PNG) serta PRD ANL-10/bagian 8; arti di [knowledge](knowledge.md#analisis-penjualan). Identifier kode dan data tetap `foa` karena sudah tersimpan di snapshot DO, tabel dan audit production; tanpa migration.

## Pembaruan 15 November 2026 — kuota Vercel dan monitoring harian

- Proyek Vercel (Hobby) dijeda karena Fluid Provisioned Memory 515/360 GB-Hrs dan Active CPU 4j4m/4j; jeda berakhir sekitar 29 hari lagi. Dugaan utama dari kode: probe production-monitor tiap 15 menit membuat container tetap hidup; log Vercel Hobby hanya 1 jam sehingga belum terbukti dengan data.
- Cron production-monitor diubah menjadi sekali sehari 00:07 UTC di branch chore/daily-production-monitor; lihat [runbook](../operations/vercel-deployment.md#pemantauan-dan-penanganan-gangguan). AINA_PRODUCTION_SETUP_ENABLED production sudah false sebelum perubahan ini, jadi tidak diubah.

## Pembaruan 14 November 2026 — rilis v1.2.0, v1.2.1, v1.2.2 dan cek domain rilis

Atas perintah pemilik, migration `2026_11_14_100000_add_completion_to_follow_ups_table` dijalankan ke Neon `main` sebelum rilis, tanpa backup, lewat skrip operator yang menerima URL koneksi langsung dari pemilik di terminal (nilai tidak tercatat). Skrip mengecek host `*.neon.tech` non-pooler dan memastikan hanya migration itu yang tertunda; hasilnya Ran tanpa sisa. `vercel env pull` tidak bisa dipakai karena `DATABASE_URL*` bertanda sensitive dan hanya ditarik sebagai placeholder.

Release `v1.2.0` (commit `fd0dfcb`, PR #110) membuat `dpl_E47sJY8qrfGgXYSns6pCgJwH4PSd` dan promote berhasil: domain production melayani deployment itu, `/up` dan `/login` 200. Workflow tetap exit 1 karena `checkProduction` menunggu custom domain di field `alias` deployment, padahal Vercel hanya mencantumkan alias Git di sana. Ini juga penyebab sebenarnya exit 1 pada v1.1.0. PR #111 (`4c8ee04`) mengganti cek itu dengan membaca deployment yang dilayani hostname production.

Release `v1.2.1` (commit `4c8ee04`, hanya skrip rilis dan dokumentasi, tanpa migration) membuktikan perbaikan: workflow `production-release` hijau dari awal sampai akhir untuk pertama kalinya, `dpl_HWBUyQZ45p5evm3ohsnYotPxb6rw` melayani domain production, dan `/up` serta `/login` 200.

PR #113 (`fecbc07`) membuat `checkProduction` mencoba lagi bila satu percobaan melempar error (HTTP non-2xx dari API Vercel, probe timeout, atau redirect), alih-alih berhenti dengan exit 1 setelah rilis sudah live; setelah 12 percobaan tetap gagal dengan `ReleaseError`. Release `v1.2.2` (commit `fecbc07`, tanpa perubahan aplikasi dan tanpa migration) hijau: `dpl_Hrza2fhWYvZAAc8dxrZYsn1nCHa5` melayani domain production, `/up` dan `/login` 200. Uji pemilik di production (kalender, Catat hasil) belum dilakukan.

## Pembaruan 14 November 2026 — Kalender Kegiatan Sales

Branch `feat/sales-calendar` dari `origin/main` `5030ba5` menerapkan [CRM-16](PRD.md#73-customer--lead-crm). Route `GET /kalender` (`calendar`, role sales dan supervisor) di `SalesCalendarController` membaca `follow_ups` sebagai rencana dan `customer_activities` non-sistem sebagai realisasi pada hari Asia/Jakarta; tanpa migration dan tanpa package baru. UI di `resources/js/pages/calendar` dan `resources/js/components/calendar` mengikuti canvas desain Kalender Kegiatan Sales milik pemilik: grid Sales × hari/jam untuk Supervisor, grid bulan dan agenda per jam untuk Sales, tooltip di desktop dan bottom sheet di layar sentuh. Menu "Kalender" ada di sidebar dan menu Lainnya pada mobile. Libur nasional belum didukung.

Di branch yang sama, [CRM-17](PRD.md#73-customer--lead-crm) menambah penyelesaian follow-up: migration `2026_11_14_100000_add_completion_to_follow_ups_table` (kolom `completed_activity_id`, `cancel_reason`; status `pending|completed|cancelled`), checkbox "Selesaikan follow-up" di form Catat Aktivitas untuk follow-up yang jatuh tempo hari ini atau sebelumnya, route `customers.follow-ups.cancel`, dialog Catat hasil/Batalkan di kalender, serta pembatalan otomatis follow-up tertunda saat transaksi menjadi Lost atau Delivery. Migration belum dijalankan ke database lokal atau production.

## Pembaruan 13 November 2026 — rilis v1.1.0 dan migrasi username

Release `v1.1.0` (commit `a382758`, PR #107) dipromote ke production lewat `dpl_A4nP5sg7T65WGMhNcZeKUrMJxqBM`. Atas pilihan pemilik, rilis dilakukan sebelum migrate. Workflow berhenti dengan exit 1 setelah promote dan sebelum health check; dugaan penyebabnya respons promote tanpa body, diperbaiki di branch `fix/release-empty-promote-body`. Setelah promote, `/up` dan `/login` dicek manual dan mengembalikan 200. Nilai `autoAssignCustomDomains` setelah promote belum terverifikasi. Atas perintah pemilik dan tanpa backup, operator menjalankan `migrate` dari lokal melalui koneksi langsung Neon `main`; hanya `2026_11_13_200000_create_username_reservations_table` yang tertunda, dan migrasi itu kini tercatat Ran pada batch 2. Membuat dan menerima undangan di production belum diuji pemilik.

## Pembaruan 13 November 2026 — username otomatis untuk akun baru

Branch `feat/username-generator` menerapkan IAM-08 dan [ADR 007](adr/ADR-007-generated-usernames.md): generator murni di `App\Support\UsernameGenerator`, reservasi di `App\Services\UsernameReservations`, dan tabel `username_reservations` (migrasi schema saja). Pemakainya undangan Admin, aktivasi, pencabutan, penonaktifan tim, dan `app:invite-first-admin`. Bootstrap production kini menolak username di bawah 6 karakter, username yang diawali digit, atau yang memuat kata terlarang, jadi `AINA_PRODUCTION_ADMIN_USERNAME` dan `AINA_PREVIEW_ADMIN_USERNAME` harus memenuhi aturan itu untuk instalasi baru. Production yang sudah berjalan perlu backup dan `migrate` oleh operator sebelum rilis berikutnya, karena `app:prepare-production` menolak migrasi pada skema berisi. Test race PostgreSQL ada di `tests/Performance/PostgresUsernameRaceTest.php` dan dijalankan oleh `run-postgres.ps1`.

## Pembaruan 13 November 2026 — reset database production dan rilis v1.0.0

Atas permintaan pemilik, Neon main dikosongkan (`DROP SCHEMA public CASCADE`) tanpa backup, lalu dipasang ulang lewat `app:prepare-production`. Release GitHub `v1.0.0` (commit `6c8d767`) gagal karena `release.mjs` membuat deployment dengan `ref: sha`, sehingga `VERCEL_GIT_COMMIT_REF` bukan `main` dan setup dilewati diam-diam; `/login` sempat 500. Atas persetujuan pemilik, deployment `dpl_BeBbGZ4GoQAQ9Q2fSSFLL7PD589b` dibuat manual dari commit yang sama dengan `ref: main`, migration selesai, satu undangan Admin terkirim (instance lain menolak duplikat), lalu dipromote; `/up` dan `/login` 200. Flag setup dikembalikan `false` dan deadline `0`. Penegasan ulang auto-assign domain `false` setelah promote manual ditolak izin agent dan perlu dicek pemilik di Vercel. Branch `fix/release-ref-main` mengubah `ref` deployment rilis menjadi `main` (sha tetap mengunci build). Pemilik mengonfirmasi Admin berhasil aktivasi dan login, serta auto-assign domain sudah dimatikan di Vercel.

## Pembaruan 13 November 2026 — katalog kendaraan Toyota bawaan

- Master kendaraan berisi 20 model Toyota dalam enam tipe (MPV, SUV, Hatchback, Sedan, Pickup, Komersial) dari `TransactionMasters::TOYOTA_CATALOG`, dengan nama tanpa awalan merek (mis. "Avanza"). Harga adalah perkiraan OTR Bandung akhir 2026 (harga mulai Jabodetabek auto2000.co.id + ±Rp3 jt), bukan pricelist resmi; Admin mengoreksinya. Dealer production yang ada mendapat katalog lewat migration `2026_11_13_100000_seed_toyota_vehicle_catalog`, dealer baru lewat `app:invite-first-admin`; seeder demo memakai katalog yang sama. Nama dicocokkan tanpa membedakan huruf besar-kecil sehingga data Admin tidak ditimpa atau digandakan dan rollback tidak menghapus katalog. Migration belum dijalankan pada database non-test. Desain: [spec](../superpowers/specs/2026-11-13-toyota-vehicle-catalog-design.md).

## Pembaruan 13 November 2026 — keputusan terbuka PRD ditutup

Branch `docs/close-open-decisions`. Pemilik menutup sisa keputusan PRD bagian 14: bukti booking fee cukup konfirmasi eksplisit (perilaku sekarang, tanpa kode baru), nama produk final **AIna DealDrive**, retensi data pelanggan dan audit tanpa batas dan ditinjau setelah satu tahun production. Baris bobot forecast di PRD juga dicatat. PIP-03 kini Terverifikasi teknis dan G12 ditutup. Belum dikerjakan: penerapan nama AIna DealDrive ke `APP_NAME`, title, logo dan domain.

## Pembaruan 13 November 2026 — bobot forecast disetujui

Branch `chore/approve-forecast-weights` dari `origin/main` `d3323dc`. Pemilik memutuskan memakai bobot yang ada (Lead 10%, Prospect 25%, Hot Prospect 50%, SPK 75%). `config/forecast.php` kini `approved => true`, sehingga catatan "Bobot belum disetujui untuk production." hilang dari Dashboard dan Target; label estimasi tetap ada. Pemilik juga mewakili operasional dealer dan menyatakan FCT-02 lulus; panduan forecast, baris FCT-02 dan G12 di matriks UAT diperbarui; tes Pest baru mengunci bobot dan status persetujuan.

## Pembaruan 12 November 2026 — Rencana Target Bulanan di halaman sendiri

Branch `feat/target-plans-page` dari `origin/main` `cdbde47`. Editor rencana target pindah dari `/targets` ke `/targets/plans` (route `targets.plans`, hanya Supervisor). Menu Target Supervisor kini punya dua submenu, "Target & Forecast" dan "Rencana Target Bulanan"; Admin tetap satu tautan Target karena tidak memiliki editor. Kedua halaman memakai `TeamPerformance::build()` yang sama. Bukti: Pest 517 tes (512 lulus, lima skip), pemeriksaan frontend/PHP bersih, suite browser terisolasi lulus termasuk navigasi submenu.

## Pembaruan 12 November 2026 — rincian forecast per tahap di halaman Target

Branch `feat/target-forecast-stage-breakdown` dari `origin/main` `1768b56`. Pemilik memilih kedua wireframe: kartu "Asal forecast" (target, realisasi, pipeline berbobot, forecast, gap, lalu transaksi × bobot = unit per tahap Lead–SPK dan baris tanpa estimasi closing) di atas tabel tim, serta baris Sales yang bisa dibuka di tabel Sales. `TeamPerformance::metrics()` menghasilkan `forecast_stages` dari loop forecast yang sama (null untuk bulan lampau), sehingga jumlahnya sama dengan forecast. Rincian hanya aktif di halaman Target; dashboard tidak berubah. Bobot tetap baseline belum disetujui ([PRD FCT-02](PRD.md)).

Bukti: Pest 516 tes (511 lulus, lima skip), 51 tes frontend, `vp check`, `tsc`, Pint, PHPStan bersih, suite browser terisolasi lengkap lulus dengan skrip baru `target-forecast-breakdown.js` (desktop toggle, `details` mobile, tanpa scroll horizontal). Fixture browser tidak punya transaksi dengan estimasi closing, jadi angka bukan-nol hanya dibuktikan oleh feature test.

## Pembaruan 11 November 2026 — properti modal dalam kartu

Branch `feat/detail-modal-cards` dari `origin/main` `e451125`. Panel kiri modal: kartu Pelanggan di atas, kartu Transaksi (dengan Keterangan) di samping Pergerakan tahap; di bawah sekitar 35rem lebar panel semuanya satu kolom, dan di bawah 22rem label berada di atas nilai (container query Tailwind, bukan breakpoint jendela). `PropertyPicker` membungkus teks dan punya baris `detail`; `financingParts` memisahkan leasing dari tenor dan asuransi. Bukti: Pest 514 tes (509 lulus, lima skip), 50 tes frontend, `tsc` dan `vp check` bersih, 15 skrip browser terisolasi lulus (`transaction-detail-workspace.js` kini memeriksa susunan dan tidak ada nilai terpotong di 1440 dan 768 px), cek visual 1440, 768 dan 375 px. Satu kegagalan `transactions-financing-roles.js` pada satu putaran suite tidak muncul lagi pada dua putaran berikutnya dan saat dijalankan sendiri; diperlakukan sebagai flaky akibat beban, belum diselidiki.

## Pembaruan 11 November 2026 — Buku Pelanggan memakai modal detail

Branch `feat/customers-use-detail-modal` dari `origin/main` `722881d`, digabung dengan `main` `fdb4c4e` (PR #91 merged). Tiga tombol "Ubah Tahap" di Buku Pelanggan (tabel, kartu, detail) kini membuka `TransactionDetailModal` pada form tahap; dialog tahap duplikat dan state-nya dihapus. `customers.index` menambah props `stages`, `lostReasons` dan `leasings`. Modal mendapat prop `onCloseAutoFocus` agar fokus kembali ke tombol asal; `key` modal di halaman Transaksi tidak boleh berubah saat ditutup karena memutus pemulihan fokus. Bukti: Pest 511 tes (506 lulus, lima skip), PHPStan, `tsc`, `vp check` dan 50 tes frontend bersih, 15 skrip browser terisolasi lulus, `customer-history.js` (6) dan `accessibility.js` (22) lulus dengan mock disesuaikan. Dialog detail, aktivitas, follow-up dan penugasan ulang di Buku Pelanggan masih terpisah dari modal.

## Pembaruan 11 November 2026 — revisi modal detail

Branch `fix/detail-modal-revisions` dari `origin/main` `722881d` (PR #90 sudah merged). Keterangan minimal dua baris, ikon Telepon dan WhatsApp hijau seperti Buku Pelanggan, tombol Ubah tahap berikon, tanggal lahir memakai input date, dan telepon dapat dikoreksi lewat `PATCH /customers/{customer}/profile` (valid, dinormalkan, unik per dealer). Riwayat pelanggan sengaja dibiarkan walau sebagian tumpang tindih dengan pergerakan tahap. Bukti: Pest 513 tes (508 lulus, lima skip), PHPStan, `tsc`, `vp check` dan 50 tes frontend bersih, 15 skrip browser terisolasi lulus, cek visual 1440px dan 375px. Keunikan telepon dicek di aplikasi di bawah kunci baris dealer (kunci yang sama dengan pembuatan lead), sehingga koreksi dan pembuatan lead serentak tidak bisa merebut nomor yang sama. Tidak ada indeks unik database karena data lama belum diinventaris untuk duplikat; jalur impor CSV tidak diperiksa untuk kunci ini.

## Pembaruan 10 November 2026 — modal detail sebagai ruang kerja

Branch `feat/transaction-detail-workspace` dari `origin/main` `cea84c8`, belum ada PR. Kontrak ada di [PRD](PRD.md) bagian "Kontrak modal detail sebagai ruang kerja". Mode Tahap, Follow-up, Pelanggan dan Riwayat ditambahkan di rail modal (`transaction-detail/stage-form.tsx`, `customer-panels.tsx`); dialog tahap di halaman Transaksi dihapus; properti pelanggan dan kendaraan dapat diedit di modal; endpoint baru `PATCH /customers/{customer}/profile`; `show()` memuat data pelanggan (preferensi kontak, PIC, follow-up berikutnya, `deal_id`, `can_edit_customer`, `can_assign_customer`).

Bukti: Pest 510 tes (505 lulus, lima skip), 50 tes frontend, `tsc` dan `vp check` bersih, suite browser terisolasi lengkap lulus (15 skrip; skrip tahap diperbarui ke modal, `transaction-detail-workspace.js` baru, fixture mendapat pelanggan ber-PIC). Belum dilakukan: pemeriksaan visual manual, UAT, halaman Buku Pelanggan memakai modal yang sama (dialog tahap duplikatnya di `pages/customers` masih ada). Tanggal lahir diedit sebagai teks `YYYY-MM-DD`; profil tidak bisa dikosongkan dari modal (sama seperti pindah tahap).

## Pembaruan 10 November 2026 — profil pelanggan bertahap dan detail kredit

Branch `feat/customer-stage-fields` dari `origin/main` `31d11e2`, belum ada PR. Kontrak ada di [PRD](PRD.md) bagian "Kontrak tambahan profil pelanggan dan detail kredit". Customer mendapat gender, tanggal lahir, pekerjaan (enum `Occupation`) dan kecamatan/Kota Lain; gate di `DealTransaction::transitionTo` lewat `Customer::assertProfileFor` (alamat+gender dari Prospect, pekerjaan+kecamatan di SPK). Transaksi kredit mendapat `tenor_months` dan `insurance_type` di `TransactionMetadata::normalize`. Migration `2026_11_10_100000_add_customer_profile_and_credit_details` belum dijalankan di database non-test.

Bukti: Pest 501 tes (496 lulus, lima skip), PHPStan bersih, 50 tes frontend, tsc dan lint bersih, suite browser terisolasi lengkap lulus (`acceptance-flow.js` kini mengisi alamat di Prospect, pekerjaan dan kecamatan di SPK, tenor dan asuransi pada kredit). Tes PostgreSQL (`tests/Performance`) hanya disesuaikan fixture-nya dan tidak dijalankan. Pemeriksaan visual manual dan UAT belum dilakukan.

## Pembaruan 9 November 2026 — MSCP ditutup

Pemilik memutuskan MSCP selesai: porsi pembiayaan per leasing pada Analisis Pembiayaan (`analytics/financing`) sudah mencukupi, tanpa definisi atau laporan MSCP terpisah. Catatan "MSCP ditunda" di PRD, roadmap, UAT matrix, knowledge, PRODUCT dan ringkasan supervisor diperbarui. Catatan lama di bagian bawah file ini yang masih menyebut MSCP ditunda adalah riwayat. Analisis Area tidak termasuk keputusan ini.

## Pembaruan 9 November 2026 — modal detail transaksi

- [PR #82](https://github.com/dswtech/aina-sms-v2/pull/82) (merged 9 November 2026, sesudah #81) menggantikan modal detail transaksi dengan modal dua panel: properti diedit di tempat, keterangan, dan timeline tahap di kiri; komentar coaching atau aktivitas di kanan lewat rail ikon. Desain: [spec](../superpowers/specs/2026-11-09-transaction-detail-modal-design.md), rencana: [plan](../superpowers/plans/2026-11-09-transaction-detail-modal.md). Backend: opsi `TransactionTimeline::paginate`, payload `show()` baru (tanpa `history`), endpoint `GET /transactions/{id}/feed`.
- Bukti: Pest penuh 490 tes (485 lulus, lima skip), 45 tes frontend, `tsc` dan lint bersih untuk file modal. Skrip browser baru `tests/Browser/transaction-detail-modal.js` lulus (tujuh pemeriksaan) di fixture terisolasi, begitu juga `transaction-filter-recovery.js`, `transaction-pagination.js` dan bagian detail di `transactions-financing-roles.js`.
- Setelah #81 merged dan PR #82 di-rebase, suite browser terisolasi lengkap (`tests/Browser/run-isolated.ps1`) lulus dan CI hijau. Sebelum itu `acceptance-flow.js`, `lead-server-save.js` dan form tambah transaksi terhenti oleh pekerjaan master kendaraan yang belum merged.
- `public/hot` menunjuk ke server Vite dev; jalankan skrip browser terisolasi setelah `pnpm run build` dan dengan file itu disingkirkan sementara.

## Handover agen penerus — 8 November 2026

### Titik lanjut

Integrasi Transaksi, Pembiayaan dan Mapping Area mengikuti [rencana end-to-end](../superpowers/plans/2026-11-08-transactions-financing-area-end-to-end.md). Tahap 1–3 sudah dikerjakan dan merged; progres, bukti dan batas tiap tahap ada di ledger rencana itu (sumber utama, bukan ringkasan ini). Sisa pekerjaan ada di bagian "Masih terbuka".

### Git dan PR (revalidasi dengan `git fetch` sebelum bekerja)

- `main` = `dfbe7f2`. Semua tahap rencana sudah merged: [PR #70](https://github.com/dswtech/aina-sms-v2/pull/70) (fondasi backend), [#71](https://github.com/dswtech/aina-sms-v2/pull/71) dan [#72](https://github.com/dswtech/aina-sms-v2/pull/72) (Tahap 2), [#73](https://github.com/dswtech/aina-sms-v2/pull/73) (Tahap 3: cutover Pelanggan dan impor), [#74](https://github.com/dswtech/aina-sms-v2/pull/74) (pencarian nama tidak peka huruf besar-kecil di PostgreSQL) dan [#75](https://github.com/dswtech/aina-sms-v2/pull/75) (Tahap 4: batas rentang laporan 24 bulan, FOA bawaan Bandung Barat, perbaikan review independen, skrip browser penerimaan dan ekspor).
- Review independen dan alur penerimaan end-to-end (termasuk unduhan PNG/CSV nyata) sudah dikerjakan; hasilnya ada di ledger Tahap 4 rencana. Preview Vercel sempat gagal (`Resource provisioning failed`) karena batas jumlah branch database Neon; sudah teratasi. Bila terulang, cek batas branch Neon.
- Branch lama sudah merged dan remote-nya dihapus; jangan dijadikan basis. Mulai pekerjaan baru dari `origin/main` pada branch non-default.
- Stash lokal (termasuk `Paused worker scheduler and backup notes - 2026-11-08`) dan worktree Fase 1/Fase 2 lama jangan di-apply/drop tanpa memeriksa kepemilikannya.

### Masih terbuka

1. Inventaris data target secara read-only sebelum rollout (butuh izin pemilik untuk koneksi ke database target); bila ada DO lama tanpa snapshot/area, jangan aktifkan laporan (Mapping Area menampilkan jumlah DO tanpa snapshot sebagai peringatan). FOA sementara = seluruh Kabupaten Bandung Barat (keputusan pemilik); Admin mengubahnya dari antarmuka. Migration fondasi menambah FOA bawaan untuk dealer yang sudah ada; database yang sudah menjalankannya (mis. lokal `aina.test`) tidak mendapatkannya otomatis.
2. Temuan yang ditunda: pengecekan policy per baris di daftar Transaksi menambah query (±45 per halaman; menyimpan hasil `view()` per request berisiko memberi izin basi dalam satu proses, jadi dibiarkan); `SendCoachingEmail` dapat mengirim dua kali bila commit gagal setelah email terkirim (worker sedang ditunda); ekspor CSV transaksi memakai paging offset; tooltip tanggal progress untuk pembaca layar; FOA yang menimpa tanpa cek versi; konfirmasi meninggalkan form hanya untuk tombol Kembali dan tautan dalam aplikasi (bukan tutup tab atau muat ulang, karena dialog `beforeunload` native memblokir skrip browser).
3. File CSV impor masih disimpan di `storage/imports` dan tidak pernah dibaca atau dihapus (berisi nama dan telepon). Impor dipertahankan dulu dan keputusan penyimpanan/penghapusan fitur ditunda pemilik; bila file tidak perlu disimpan, berhenti menyimpannya (`ImportController`, `file_path`).
4. Uji manual manusia (UAT), batas tengah malam Asia/Jakarta, label panjang pada PNG, dan benchmark volume belum dilakukan.

### Bukti terakhir dan batasnya

Terakhir dijalankan 8 November 2026 pada PR #75: `composer ci:check` lulus (465 backend: 460 lulus, lima skip; 38 frontend; lint, TypeScript, Pint, PHPStan bersih); PostgreSQL terisolasi 465 tes (462 lulus, tiga skip) dan 34 assertions concurrency; seluruh 13 skrip `tests/Browser/run-isolated.ps1` lulus (PowerShell 7, `%LOCALAPPDATA%\Microsoft\WindowsApps\pwsh.exe`). `tests/Browser/accessibility.js` dan `lead-contact-filters.js` (berbasis mock, dijalankan manual) disesuaikan tetapi belum dijalankan. Ini belum membuktikan UAT manusia atau kesiapan production. Migration lokal `aina.test` sudah terpasang; migration dan seeder di database non-test lain belum pernah dijalankan.

### Batas otorisasi dan operasional

- Tidak membaca/mengubah `.env`, memasang package, menjalankan migration/seeder/write database non-test, merge, atau deploy tanpa perintah eksplisit. Commit wajib Conventional Commits setelah tes relevan lulus; delivery melalui branch non-default dan PR.
- Worker/scheduler coaching dan backup otomatis tetap ditunda pemilik. Jangan mengaktifkannya hanya karena melanjutkan integrasi; ketika migrasi server dibahas, gunakan pengingat pada bagian berikut.
- Status production, monitoring dan email pada catatan berikut adalah bukti sesi sebelumnya dan tidak diperiksa ulang. Gerbang UAT/operasional yang belum selesai tetap terbuka.

## Pembaruan 9 November 2026 — lebar konten dan kontrol desktop

Branch `codex/wide-content-compact-controls` dari `origin/main` `758d55e` (PR #77 sudah merged). Sesuai [desain](../superpowers/specs/2026-11-09-wide-content-compact-controls-design.md) dan [rencana](../superpowers/plans/2026-11-09-wide-content-compact-controls.md): sembilan halaman data memakai batas konten 1536px dan kontrol 36px aktif untuk pointer utama mouse pada lebar 1280px ke atas (klausa `any-pointer: coarse` dibuang karena Windows dapat melaporkannya tanpa layar sentuh). Form dan pengaturan tetap sempit.

Bukti: `composer ci:check` lulus (465 backend: 460 lulus, lima skip; 38 frontend; lint, TypeScript, Pint, PHPStan bersih). `tests/Browser/accessibility.js` 22 dari 22 lulus, termasuk tes baru 1024/1280/1920px; `dashboard-layout.js` lulus. Tes lama `all data tables and their mobile lists share alternating surfaces` sudah gagal sebelum perubahan ini karena fixture usang (baris Transaksi tanpa `area`, `financing`, dan lain-lain sejak Tahap 2, serta jumlah aksi per baris kini dua); fixture dan ekspektasi diperbaiki, kode aplikasi tidak berubah. Belum diverifikasi: perangkat sentuh dengan lebar 1280px ke atas, iPad dengan keyboard/trackpad, dan pemeriksaan visual manual.

## Pembaruan 9 November 2026 — alur lupa password

Branch `codex/neutral-auth-placeholders`. Placeholder login dan lupa password dibuat netral (tidak lagi menampilkan contoh nama akun). Alur reset Fortify (email → token 60 menit, jeda 60 detik → `ResetUserPassword`) kini membalas sama untuk email terkirim, tidak dikenal, dan throttled (`NeutralPasswordResetLinkResponse`, di-bind di `FortifyServiceProvider`), sehingga formulir tidak membocorkan email yang punya akun. Email reset ditulis Indonesia lewat `ResetPassword::toMailUsing` di `AppServiceProvider`; halaman `forgot-password` dan `reset-password` diterjemahkan. `APP_LOCALE` global tidak diubah.

Tindak lanjut audit login di branch yang sama: akun nonaktif tidak lagi menerima email reset (`User::sendPasswordResetNotification` hanya mengirim bila `is_active`; balasan formulir tetap netral); batas login ditambah 60 percobaan per menit per IP di samping 5 per username+IP (60 agar IP kantor bersama tetap bisa dipakai bersamaan); username tak dikenal tetap menjalankan `Hash::make` agar waktu respons tidak membedakannya. Tiap perbaikan punya tes di `AuthenticationTest` dan `PasswordResetTest`. Cek visual (server lokal SQLite sintetis, 390px dan 1440px): halaman login, lupa password dan reset password tampil benar, pesan netral muncul, tanpa overflow.

Batas yang diketahui: email yang ada dikirim sinkron lewat SMTP sedangkan email tak dikenal (dan akun nonaktif) langsung selesai, jadi selisih waktu respons masih bisa membedakannya; menutupnya butuh antrean/worker yang ditunda pemilik. Batas 60 per IP tidak menghentikan penyemprotan satu password umum ke sedikit akun; ia hanya membatasi laju.

## Keadaan terverifikasi

- Pengingat yang diminta pemilik pada 8 November 2026: ketika pembahasan pindah server production dimulai, angkat kembali dua pekerjaan yang sengaja ditunda: worker/scheduler email coaching ([runbook](../operations/coaching-notifications.md)) dan backup otomatis mingguan dengan satu versi terbaru ([runbook](../operations/backup-restore.md)). Bahas kapasitas hosting, penyimpanan privat/enkripsi, dan verifikasi pemulihan sebelum aktivasi. Jangan mengaktifkan kembali hanya karena catatan pengingat ini; pemilik menundanya. Penyimpanan CSV permanen bukan pekerjaan tertunda: dikeluarkan dari scope karena input manual, dan hanya dibahas kembali bila kebutuhan impor berubah. Saat migrasi, bawa serta konfigurasi undangan email, monitoring dan aturan rilis bernomor yang sudah ada. Ini pengingat berbasis konteks migrasi, bukan jadwal notifikasi kalender.
- Monitoring sudah aktif: PR #65 merged menjadi d9cac42; workflow production-monitor berstatus active dan pemeriksaan GitHub pertama 42399173800 sukses dengan /up serta /login HTTP 200. Domain tetap menunjuk deployment production sebelumnya. Notifikasi kegagalan Actions via email sudah aktif menurut UI; delivery alert nyata belum diuji. PR #64/rilis bernomor juga sudah merged dan main auto-deploy nonaktif. Tidak menerbitkan versi aplikasi atau mengaktifkan worker/backup untuk pemasangan monitoring. Catatan persiapan di bawah merupakan riwayat.

- 8 November 2026: pemilik menunda worker/scheduler dan backup, lalu menyetujui monitoring dasar. Draft tiga file worker beserta catatan backup disimpan dalam Git stash bernama Paused worker scheduler and backup notes - 2026-11-08 dan patch lokal di direktori artefak, tidak dibawa ke branch codex/basic-production-monitoring dari fe493bf. Branch ini tidak memiliki deklarasi daemon atau jadwal backup.
- Persiapan monitoring: empat kelompok tes Node RED/GREEN lulus; probe production /up dan /login masing-masing HTTP 200 dengan penanda benar. UI pengelola GitHub menunjukkan Email (Failed workflows only) aktif tanpa perubahan preferensi. Query runtime-errors Vercel satu jam terakhir tidak menemukan cluster; bukan bukti seluruh route bebas error. CI lokal lengkap lulus (404 backend, lima skip, 17 frontend), review independen tanpa temuan penting; workflow masih perlu merge dan eksekusi GitHub sebelum dinyatakan aktif. Lihat [rencana](../superpowers/plans/2026-11-08-production-monitoring.md) dan [runbook](../operations/vercel-deployment.md#pemantauan-dan-penanganan-gangguan).

- Pada 8 November 2026 pemilik mengonfirmasi sudah login production. PR #63 telah merged menjadi d22bbe5; deployment akhir dpl_2g1tncCejy8oKg4BdLLrrmNrpP8e READY dengan setup awal false/deadline 0. Domain aiia.toyotabandung.web.id dan HTTPS /up serta /login diverifikasi 200. Undangan production tercatat Delivered di Brevo pada 7 November pukul 23:40 WIB. Catatan lama di bawah adalah riwayat, bukan status terkini.
- Pemilik memilih input manual, sehingga penyimpanan CSV persisten tidak dikerjakan pada scope deployment ini. Pemilik memilih backup mingguan dengan satu versi terbaru; otomatisasi backup/monitoring dan worker/scheduler belum dipasang. Keputusan ini tidak menyatakan gerbang operasional sudah lulus.
- Pemilik memilih GitHub Release bernomor untuk memicu production. Branch codex/versioned-production-releases menyiapkan [ADR 006](adr/ADR-006-versioned-production-releases.md), workflow dan guard rilis. Auto-assign domain production dinonaktifkan lewat plugin Vercel. Penonaktifan Git auto-deploy main memerlukan merge konfigurasi PR; credential GitHub dan uji release nyata belum selesai. Lihat [ledger](../superpowers/plans/2026-11-08-versioned-releases.md).

- Pemilik mengonfirmasi aktivasi/login Admin preview berhasil setelah e187a21. Berikutnya pemilik meminta production dan secara eksplisit mengotorisasi migration pada Neon main tanpa reset/seeder serta undangan Admin production. Credential Brevo production diisi langsung di Vercel. Domain aiia.toyotabandung.web.id ditambahkan; zona Exabytes/CNAME/nameserver dikonfigurasi setelah pemilik menyatakan domain tidak dipakai layanan lain. Vercel mengembalikan misconfigured=false. APP_URL production memakai domain final. Setup production masih nonaktif; merge PR #63, rilis, migration aktual, delivery dan aktivasi production belum dilakukan. Persiapan guard lulus CI (404 backend, lima skip, 3.723 assertions, tujuh frontend), dan PostgreSQL test terisolasi lulus 42 tes/153 assertions. Review independen selesai tanpa temuan kritis/penting; [rencana production](../superpowers/plans/2026-11-07-production-release.md) menjadi ledger.

- Pemilik mencoba aktivasi dari email; POST aktivasi pada preview gagal HTTP 500 dengan SQLSTATE 25P02 (transaksi pooled). Perbaikan konfigurasi runtime memprioritaskan DATABASE_URL_UNPOOLED setelah DB_URL eksplisit, konsisten dengan koneksi bootstrap yang berhasil. Regresi proses konfigurasi sempat gagal karena host pooled terpilih, lalu konfigurasi diperbaiki. Pengujian dan redeploy perbaikan masih berlangsung; jangan mengirim ulang undangan atau menganggap aktivasi sudah selesai. Token/password tidak dicatat.

- **Undangan Admin preview berhasil dikirim dari Vercel pada 7 November 2026 pukul 19:02 WIB.** Commit 23b3369/deployment dpl_4BRKBKbMrRPQaMWdwZZnRKud8AuW memakai koneksi langsung Neon yang divalidasi menunjuk database sama; log menyatakan accepted by SMTP dan log Transactional Brevo menunjukkan satu email dengan event Sent serta Delivered. Flag bootstrap sudah dimatikan untuk deployment berikutnya; jendela deployment lama terbatas waktu. Pemilik perlu membuka email dan menetapkan password sendiri; aktivasi/login Admin belum terverifikasi. Jangan mencoba bootstrap lagi atau mengubah alias sebelum aktivasi dipastikan. CI terakhir: 394 backend lulus, tiga skip, 3.697 assertions dan tujuh frontend. Catatan hasil ini masih lokal agar tidak memicu deployment tambahan sebelum aktivasi; source terakhir sudah dipush ke PR #63.

- Pemilik sudah menyetujui secara khusus penonaktifan pembatasan IP SMTP Brevo; status Deactivated diverifikasi melalui UI. Percobaan ulang pada dpl_BVfpiZNjiVMsAjVR9vuwkqAqNLja READY dengan /up sehat, tetapi bootstrap gagal dengan QueryException dan belum ada email terkonfirmasi. Flag dimatikan kembali. Diagnosis SQLSTATE aman lulus CI: 393 backend lulus, tiga skip, 3.695 assertions dan tujuh frontend. Penelusuran database runtime masih berlangsung; lihat [runbook](../operations/vercel-deployment.md).

- Bootstrap undangan preview pada commit 4e829a8/deployment dpl_HskhBN4Mms6y937gmxSbQ8CobHo4 sudah dicoba; build READY dan web tetap terbuka, tetapi SMTP belum mengonfirmasi undangan. Flag bootstrap dimatikan untuk deployment berikutnya; deadline membatasi deployment lama. Operator menunjukkan notifikasi pemblokiran IP SMTP Brevo, sesuai SMTP 525 pada tes lokal. Keputusan pembatasan IP masih menunggu pemilik; belum ada perubahan kontrol keamanan Brevo. Diagnosis aman tambahan lulus CI (392 backend lulus, tiga skip, 3.694 assertions, tujuh frontend); [runbook Vercel](../operations/vercel-deployment.md) mencatat blocker dan pilihan.

- Tindak lanjut pilot: operator melaporkan migration cabang preview Neon selesai tanpa pending melalui koneksi langsung. Uji lokal Brevo ditolak SMTP 525; konfigurasi Brevo dan credential preview kemudian disimpan langsung di Vercel. Redeploy dpl_B9X6xmTfwPxo4yroCv6qiAwRdw4n READY dan halaman login terbuka. Pengguna meminta kembali jalur undangan Admin. Bootstrap preview dengan flag dan deadline maksimal 15 menit sedang disiapkan menurut [runbook Vercel](../operations/vercel-deployment.md); email aktual/aktivasi belum terverifikasi. Credential production Brevo belum diperbarui.

- Branch codex/vercel-pilot-deployment memakai baseline main 57bc972 setelah PR #62 merged dan CI GitHub lulus. [Runbook deployment Vercel](../operations/vercel-deployment.md) mencatat persiapan container, koneksi Neon, Gmail SMTP dan bootstrap undangan Admin. Project aina-sms dan Neon Free aina-sms-db di Singapore dibuat dan terhubung; cabang preview diaktifkan. Pengguna menyetujui konfigurasi proxy/server secara khusus setelah penolakan awal automatic approval review; variabel non-secret telah diterapkan. Build container Vercel dari commit 1e95dda mencapai READY dan /up menampilkan Application up. Draft PR #63 memuat source deployment. APP_KEY dan Gmail credential masih menunggu pengisian pemilik; migration Neon dan pengiriman email aktual belum dijalankan.

- CI lokal persiapan deployment lulus dengan 385 tes backend, tiga skip, 3.669 assertions dan tujuh tes frontend. PostgreSQL terisolasi lulus 31 tes/196 assertions untuk bootstrap Admin, konfigurasi deployment dan aktivasi. Review independen tidak menemukan cacat penting. Tes PostgreSQL ini memverifikasi migration dan jalur command secara berurutan; concurrency bootstrap belum diuji. Arsip CSV privat persisten, daemon/monitoring dan gerbang pilot tetap mengikuti runbook.

- Branch codex/g11-operational-form-recovery memakai baseline main 830b546. [Bukti pemulihan formulir operasional](implementation-g11-browser-verification.md#pemulihan-formulir-operasional) mencatat loading, draft, gangguan jaringan/503, retry dan reload untuk aktivitas/follow-up, impor CSV dan rencana target. Pesan sukses impor yang belum diteruskan ke frontend diperbaiki dengan regresi backend. Build, CI lokal (364 lulus, tiga skip, 3.579 assertions, tujuh tes frontend) dan sepuluh skenario browser lulus; review independen selesai. Respons commit impor yang hilang direkonsiliasi melalui riwayat. Respons yang hilang setelah write aktivitas/follow-up masih perlu pemeriksaan riwayat sebelum pengulangan; formulir lain dan UAT manusia tetap terbuka.

- Branch codex/backup-restore-drill berangkat dari origin/main 830b546. [Drill backup dan restore lokal](../operations/backup-restore.md#hasil-drill-lokal-pada-7-november-2026) memakai cluster PostgreSQL sintetis sementara. Isi 29 tabel dan sequence identik setelah restore; login dan halaman utama empat role lulus. Verifikasi composer ci:check lulus dengan 364 tes backend lulus, tiga skip, 3.572 assertions dan tujuh tes frontend. O03 production, hosting, retensi, RPO/RTO dan rollback deployment masih terbuka.

- Cakupan pilot internal mengikuti [matriks UAT G11](uat-matrix.md#g11). Uji manual pembaca layar tidak diperlukan. UAT pengguna dan pengukuran waktu tugas tetap terbuka.

- PR #59 sudah merged pada `main` `926838b`. Migrasi DO di `aina.test` diterapkan manual oleh pengguna dan statusnya terverifikasi. [Verifikasi browser lokal](implementation-g09-verification.md#verifikasi-do-dan-delivery-di-ainatest) lulus untuk checklist, pembatalan dan DO ulang, serta konfirmasi Delivery dan rekonsiliasi laporan. Dua transaksi sintetis tersimpan di development. Buffer FastCGI virtual host lokal diperbarui untuk memperbaiki 502 pada Pelanggan.

- Branch `codex/do-sales-realization` berangkat dari `main` `9012967`. [PRD Pipeline](PRD.md#74-sales-pipeline-pip) dan [skenario UAT](uat-matrix.md#s05) mengikuti definisi realisasi DO. ID kejadian tahap memblokir pengiriman ulang formulir lama setelah pembatalan dan pencatatan DO baru. CI dan suite PostgreSQL masing-masing lulus 364 tes, tiga skip dan 3.569 assertions. Uji concurrency lulus 18 assertions, termasuk dua request DO pada baris yang sama. Tujuh skenario Chrome dan 12 varian cetak lulus. Seeder baru menyiapkan 44 kejadian DO dengan checklist lengkap dan 30 konfirmasi Delivery pada database demo baru. Seeder tidak mengarang checklist untuk histori lama. Database development belum direset.

- PR #57 merged pada `main` `7b45303`. Branch `codex/g11-chrome-native-zoom` memverifikasi reflow empat halaman Supervisor dan formulir tahap pada zoom bawaan Chrome 200%. [Bukti G11](implementation-g11-browser-verification.md#zoom-bawaan-chrome-200) mencatat build, enam skenario browser dan CI lokal lulus. Pembaca layar nyata dan UAT manusia masih terbuka.

- PR #56 merged pada `main` `945e0ae`. Branch `codex/g11-narrow-viewport-reflow` memverifikasi reflow empat halaman Supervisor dan form tahap pada 320×400 dan 720×450 CSS px. [Bukti G11](implementation-g11-browser-verification.md#reflow-pada-viewport-sempit) mencatat enam skenario browser dan CI lokal lulus. Zoom browser 200% masih terbuka.

- PR #55 merged pada `main` `22d5c58`. Branch `codex/g11-transaction-pagination` menambahkan pemulihan pagination Transaksi. [Bukti G11](implementation-g11-browser-verification.md#pemulihan-pagination-transaksi) mencatat loading, 503, retry dengan filter aktif, dan preservasi draft. Lima skenario browser dan CI lokal lulus.

- PR #54 merged pada `main` `f445af3`. Branch `codex/g11-stage-save-recovery` menambahkan alert jaringan dan memverifikasi draft serta penyimpanan ulang setelah koneksi pulih. [Bukti G11](implementation-g11-browser-verification.md#pemulihan-penyimpanan-tahap-saat-offline) mencatat build, empat skenario browser dan CI lokal lulus.

- PR #53 merged pada `main` `d3b2e26`. Branch `codex/g11-transaction-stage-browser` memperbaiki validasi booking fee SPK dan memverifikasi penolakan, preservasi draft, serta penyimpanan setelah konfirmasi pada Chrome 390×844. [Bukti G11](implementation-g11-browser-verification.md#validasi-dan-penyimpanan-tahap-transaksi) mencatat build, empat skenario browser dan CI lokal lulus.

- PR #52 merged pada `main` `5e24217`. Branch `codex/g13-analytics-stage-flags` memakai flag histori SQL untuk Analisis. [Benchmark kapasitas](implementation-g13-postgres-pilot.md#flag-histori-tahap-untuk-analisis) mencatat p95 Analisis Pencapaian 0,84 detik dan kedua dashboard di bawah 3 detik. CI, suite PostgreSQL, concurrency impor dan benchmark lulus.

- PR #51 merged pada `main` `da6e3bd`. Branch `codex/g13-dashboard-report-rows` memakai baris query builder untuk laporan Branch Manager. [Benchmark kapasitas](implementation-g13-postgres-pilot.md#baris-laporan-ringan-untuk-branch-manager) mencatat p95 Dashboard Branch Manager 1,04 detik, Supervisor 2,00 detik, dan Analisis Pencapaian 2,44 detik. CI, suite PostgreSQL, concurrency impor dan benchmark lulus.

- PR #50 merged pada `main` `64128ce`. Branch baru `codex/g13-dashboard-sales-roster` menggunakan kelompok transaksi yang sudah tersedia untuk menyusun roster. [Benchmark roster](implementation-g13-postgres-pilot.md#roster-sales-dari-kelompok-transaksi) mencatat p95 Branch Manager 5,58 detik, turun dari 6,82 detik. CI, suite PostgreSQL, concurrency impor dan benchmark lulus.

- Profiling lanjutan tetap pada branch PR #50, dari `661cfc9`. [Profiling pemuatan dan agregasi](implementation-g13-postgres-pilot.md#profiling-pemuatan-dan-agregasi-dashboard) mengukur pemuatan model dan relasi Sales sebesar 2,44–2,63 detik dan penyusunan roster sebesar 0,80–0,85 detik. Eksperimen query builder dan roster berbasis kelompok memverifikasi jumlah per kelompok dan urutan ID roster pada fixture kapasitas. Instrumentasi dilepas dan 23 tes fitur lulus.

- PR #49 sudah merged pada `main` `1e51e4a`. Branch `codex/g13-manager-stagnant-count` memakai scope SQL yang sudah ada untuk menghitung stagnan Branch Manager. [Benchmark ulang kapasitas](implementation-g13-postgres-pilot.md#penghitungan-stagnan-branch-manager-di-sql) mencatat p95 turun dari 13,67 ke 6,82 detik. CI, suite PostgreSQL, uji impor serentak dan benchmark lulus. Target Branch Manager dan Analisis masih terbuka.

- PR #48 sudah merged pada `main` `eb91e3f`. Branch `codex/g13-capacity-profiling` mengukur Dashboard Branch Manager dan Analisis Pencapaian pada fixture kapasitas yang sama. [Profiling G13](implementation-g13-postgres-pilot.md#profiling-branch-manager-pada-kapasitas-100000) menunjukkan pemeriksaan stagnan sebagai tahap paling lambat pada Dashboard, dengan penghitungan tahap dua dimensi sebagai tahap gabungan paling lambat pada Analisis. Dua run diagnostik PostgreSQL lulus dan perubahan instrumentasi dilepas.

- Benchmark kapasitas G13 dari baseline `d578124` lulus 323 assertions pada 100.000 transaksi sintetis. Dashboard Supervisor p95 2,51 detik, Dashboard Branch Manager 13,67 detik dan Analisis Pencapaian 2,42 detik. [Bukti kapasitas](implementation-g13-postgres-pilot.md#hasil-profil-kapasitas-100000-transaksi) mencatat target yang terlampaui, profil dan batas pengukuran.

- PR #47/pemulihan filter Transaksi sudah merged pada `main` `d578124`. [Bukti G11](implementation-g11-browser-verification.md#pemulihan-filter-transaksi) mencatat loading, pemulihan jaringan/503 dan validasi tanggal lewat Laravel. Pagination, penyimpanan tahap, zoom, pembaca layar nyata dan UAT masih terbuka.

- PR #45/tuning dashboard sudah merged pada `main` `8eb1743`. Branch `codex/g11-main-flow-recovery` melanjutkan G11. [Bukti G11](implementation-g11-browser-verification.md#filter-pelanggan-mobile-dan-pemulihan-analisis) mencatat filter pelanggan mobile mulai terlipat, laporan Analisis bertahan ketika permintaan gagal, dan retry menuju Laravel. Regresi launcher dan CI lokal lulus. Pengujian lintas blok, zoom, pembaca layar nyata dan UAT manusia tetap terbuka.

- PR #44/G13 benchmark pilot sudah merged pada `main` `ce8c125`. Branch `codex/g13-dashboard-pilot-performance` menutup target dashboard pada profil lokal 10.000 transaksi dengan p95 Supervisor 1,01 detik dan Branch Manager 1,35 detik. Suite PostgreSQL lulus 358 tes dengan tiga skip, concurrency 13 assertions dan benchmark 323 assertions. [Hasil tuning](implementation-g13-postgres-pilot.md#tuning-dashboard-pada-profil-pilot) mencatat baseline, perubahan, dan batas bukti. Hosting pilot dan kapasitas 100.000 tetap terbuka.

- PR #43/G11 sudah merged pada `main` `64be0a5`. Regresi browser lulus di GitHub Actions. Branch `codex/g13-postgres-verification` berangkat dari baseline tersebut. [Bukti G13](implementation-g13-postgres-pilot.md) mencatat suite PostgreSQL 16.4 lulus, 13 assertions concurrency impor lulus, dan benchmark 10.000 transaksi selesai. Dashboard lokal melewati target 3 detik pada Supervisor dan Branch Manager. Langkah berikutnya profiling PHP pada dashboard dan pengukuran ulang skala pilot. Kapasitas 100.000 dan penerimaan operasional tetap terbuka.

- PR #42/G10 sudah merged di `main` `8c67ea6`. Branch `codex/g11-browser-verification` berangkat dari baseline tersebut. [Bukti awal G11](implementation-g11-browser-verification.md) mencatat simpan lead via Laravel dan SQLite test, pemulihan offline, keyboard, dan tiga viewport. CI lokal lulus. Workflow sudah memuat regresi browser dengan package yang disetujui. Eksekusi di runner GitHub menunggu PR dan G11 masih terbuka.

- G10 dikerjakan pada `codex/g10-import-export-verification` dari `main` `264d9d6`. [Rencana dan bukti G10](implementation-g10-import-export.md) serta [E31](uat-matrix.md#e31) mencatat perbaikan privasi preview dan riwayat batch, validasi impor atomik, rekonsiliasi CSV, perlindungan label formula dan PDF browser. CI lulus dengan Pest 357 lulus, tiga skip dan 3.379 assertions, tujuh tes frontend dan production build. Browser ekspor 12 kombinasi dan impor enam kombinasi lulus. Verifikasi memakai data sintetis dan database test terisolasi. UAT manusia, penerimaan cetak oleh operasional, concurrency PostgreSQL, dan p95 tetap terbuka. Langkah berikutnya G11/G13.


- Delivery G09: [PR #41](https://github.com/dswtech/aina-sms-v2/pull/41) dibuka dari branch `codex/g09-access-reporting-verification` dengan commit implementasi `3aa9ab9`, target `main`; belum merge. Server QA loopback dan kedua sesi browser sudah dihentikan, artefak lokal tetap ignored.

- G09 dikerjakan pada `codex/g09-access-reporting-verification` dari baseline bersih `main`/`origin/main` `dd93665` (PR #40 sudah merged). [Rencana dan bukti](implementation-g09-verification.md) serta [E30/matriks UAT](uat-matrix.md#e30) mencatat 28 skenario baru dan bukti lama yang digunakan kembali. Regresi menutup reassignment Customer asal di luar tim, penerima bukan Sales, akses/selector Supervisor melalui tim nonaktif, dan filter follow-up hari Jakarta. Kepemilikan transaksi tetap terpisah dari assignment Customer; atribusi laporan tidak berubah. Ledger independen menguji dua Sales, tim/dealer pembanding, dua sumber/model, periode/mode, top-five dan sanitasi seluruh props Branch Manager.
- Verifikasi G09: `composer ci:check` lulus, tujuh tes frontend dan Pest 311 tes (308 lulus/3 skip; 2.814 assertions), lint/format, TypeScript, Pint dan PHPStan. Production build lulus. Browser lead/contact/filter enam kombinasi, histori enam plus skenario izin/retry/draft, dashboard 28 dan metrik role 42 pemeriksaan lulus; nol write bisnis/pageerror, 35 submit diintersep pada dua suite pertama. Review independen tanpa temuan actionable. SQLite test in-memory; tidak ada dependency/migration/.env/write bisnis. Koreksi berwenang setelah Delivery sengaja tetap gap source; PostgreSQL baru/concurrency/p95/server-save E2E/UAT manusia dan Fase 6 belum selesai.

- PR [#40](https://github.com/dswtech/aina-sms-v2/pull/40) dikirim dengan commit implementasi `2019e82` pada branch `codex/g06-g08-history-stagnant-import`, dari `origin/main` `958e983` (PR #38/G05 dan #39/panduan forecast sudah merged). Rancangan G06–G08 disetujui pengguna untuk satu PR; [rancangan](design-g06-g08-history-stagnant-import.md), [rencana dan bukti](implementation-g06-g08.md), serta [E29/matriks UAT](uat-matrix.md#e29) memuat batas cakupan. Riwayat semua transaksi berizin dan aktivitas dipaginasi, timeline tahap/aktivitas/komentar/reply dipakai bersama pada detail dan coaching, revisi hanya untuk Admin. Payload histori lama yang tidak dibatasi dihapus. Query/accessor stagnant memakai hari kalender Jakarta bersama. Preview serta batch impor menjadi kartu lengkap pada mobile. Aksi cepat/histori menunjuk transaksi yang tepat; draft bertahan saat paging/retry sementara dan dibersihkan saat perubahan transaksi/pencabutan izin.
- Verifikasi G06–G08: `composer ci:check` lulus, tujuh tes frontend dan Pest 283 tes (280 lulus, tiga skip; 2.439 assertions), lint/format, TypeScript, Pint dan PHPStan. Production build lulus. Browser G06/G08 masing-masing enam kombinasi viewport/tema plus skenario aksi/draft/izin/retry serta impor loading/error/keyboard lulus; G04 18 kombinasi, G05 enam dan aksesibilitas 21 kelompok lulus. Semua write browser diintersep, tidak ada write bisnis/pageerror pada suite baru. Review backend/UI independen selesai setelah koreksi dengan regresi. Screenshot perwakilan diperiksa; detector impor nol FAIL, satu warning alignment angka desktop yang mengikuti tabel lama. Tanpa migration/dependency/.env atau write database bisnis. SQLite test in-memory terisolasi; PostgreSQL baru, concurrency, p95, server-save E2E dan UAT manusia belum dijalankan. Artefak QA lokal berada di `.playwright-cli` yang diabaikan Git.

- PR #37/G04 sudah merged pada `main` `86de38b`; branch `codex/g05-lead-contact-filters` berangkat dari baseline bersih tersebut. G05 mengikuti keputusan pengguna di [PRD](PRD.md): PIC Sales aktif wajib dipilih SPV/Admin, Sales self-assignment, penolakan kontak global plus kanal pilihan. Filter tanggal Jakarta/sumber, audit preferensi serta preservasi assignment/consent duplikat tersedia sesuai [catatan G05](implementation-g05-lead-contact-filters.md) dan matriks UAT. Pest 255 lulus/3 skip (2.228 assertions), tujuh tes frontend, TypeScript, lint/format, Pint, PHPStan dan production build lulus. Browser G05 enam kombinasi beserta input tiga role/error request, G04 18 kombinasi dan audit aksesibilitas 21 kelompok lulus; write diintersep tanpa write bisnis. Review runtime/fixture serta detector desain tanpa temuan actionable. Fixture aksesibilitas yang tertinggal dari perubahan target/dashboard sudah diselaraskan, tanpa mengganti UI produksi. Tidak ada migration/seeder/dependency. UAT manusia dan concurrency PostgreSQL tetap terbuka.

- Branch `codex/g04-customer-duplicate-confirmation` memakai `main`/`origin/main` `d7afd39` (PR #35/#36 sudah merged). Konfirmasi duplikat sebelum write, reuse Customer existing sesuai akses, arahan aman ke SPV/Admin serta revalidasi import mengikuti [PRD](PRD.md); bukti di [catatan G04](implementation-g04-duplicate-confirmation.md) dan [E09/matriks](uat-matrix.md#e09). Dua temuan (spasi nomor dan clipping tombol) diperbaiki dengan regresi gagal/lulus; review ulang tidak menemukan temuan actionable. Pest 231 lulus/3 skip (2.106 assertions), lima tes frontend, lint/format, TypeScript, Pint, PHPStan dan production build lulus. Browser sintetis G04 18 kombinasi plus skenario tambahan, dashboard 28 dan role/laporan 42 lulus; nol write bisnis/error JavaScript. Tidak ada migration/dependency atau write database bisnis. UAT manusia dan concurrency PostgreSQL tetap terbuka. Stash terarah pra-integrasi G04 dipertahankan sebagai backup lokal; tidak termasuk commit.

- Branch `codex/dashboard-analytics-layout` berangkat dari baseline `007d59d` (PR #35). Dashboard bagian bawah memakai grafik realisasi/forecast dan target sesuai akses, distribusi pipeline, ranking lima Sales dengan expand, kontribusi rupiah berbobot dan disclosure rincian. Kontrak API/rumus laporan/database/dependency tetap. Lima tes frontend, CI lengkap (228 lulus/3 skip, 2.082 assertions), production build, 28 kondisi browser dashboard dan 42 kondisi role/laporan lulus; nol mutasi/error JavaScript. Review independen tidak menemukan temuan actionable. Bukti, keputusan visual, batas fixture sintetis serta perubahan G04 paralel yang tidak termasuk cakupan ada pada [catatan implementasi dashboard](implementation-dashboard-analytics.md).

- PR #34 sudah merged pada `main`/`origin/main` `5b46ea0`; branch baru `codex/verify-target-role-metrics` berangkat dari baseline bersih tersebut. Verifikasi baca empat role lulus pada 42 keadaan browser sintetis, nol request mutasi/error JavaScript, dan screenshot perwakilan diperiksa langsung. Feature test tambahan membuktikan target personal/realisasi/forecast/gap yang sama pada dashboard Sales dan rincian SPV/BM. Pest 216 lulus/3 skip (1.944 assertions), tiga tes frontend, lint/format, TypeScript, Pint dan PHPStan lulus. Source aplikasi tidak berubah; tanpa build ulang atau write database bisnis. Bukti dan batas cakupan ada pada [laporan QA](accessibility-responsive-qa-2026-11-04.md#verifikasi-target-dan-forecast-empat-role--5-november-2026). Langkah fitur berikutnya tetap G04 pada matriks UAT.

- PR [#34](https://github.com/dswtech/aina-sms-v2/pull/34) menyelaraskan branch akses target dengan `origin/main` `b804a01`; konflik hanya pada catatan handoff dan kedua catatan dipertahankan. Tidak ada konflik kode aplikasi. Verifikasi ulang setelah penyelesaian: Pest 215 lulus/3 skip (1.900 assertions), tiga tes frontend, lint/format frontend, TypeScript, Pint dan PHPStan lulus. Pemeriksaan visual empat role masih menjadi langkah terpisah.

- Branch `codex/restrict-management-target-visibility` dari `main`/`origin/main` `43737a9` membatasi angka target management dan metrik turunannya ke SPV/BM sesuai [PRD](PRD.md). Admin tetap dapat membuka menu Target tetapi tidak menerima editor/markup/angka management; target personal Sales tetap tersedia. Route dan hak write tidak berubah. Regresi empat role mencakup dashboard, halaman Target, laporan BM, rencana terkelola serta target legacy. Tes baru gagal sebelum perbaikan. Pest lulus (215 lulus, 3 skip, 1.900 assertions); tiga tes frontend, lint/format frontend, TypeScript, Pint, PHPStan dan production build lulus. Pemeriksaan memakai executable dependency lokal karena shim pnpm mencoba mengunduh package manager; tidak ada dependency dipasang. Browser visual/UAT belum dijalankan untuk perubahan ini; tidak ada migration atau write database bisnis.

- Atas perintah pengguna pada 5 November 2026, migration alokasi target diterapkan pada PostgreSQL development loopback dalam batch 7 dan `DevelopmentReportingSeeder` dijalankan. Terbentuk 3 rencana Desember 2026 dengan 24 alokasi; target tim menjadi 9 dan revisi menjadi 10. Enam target tim lama dan seluruh 48 target personal legacy terverifikasi tidak berubah. Jumlah akun 29, pelanggan 72, transaksi 168 dan notifikasi 59 tetap; tidak ada pengiriman email. Laporan read-only SPV/BM/Sales periode Desember terverifikasi tanpa error; 17 tes target/seeder lulus (211 assertions) pada database test in-memory. Rincian rollout ada pada [catatan implementasi](implementation-target-allocation.md#penerapan-development-lokal).


- PR [#32](https://github.com/dswtech/aina-sms-v2/pull/32) dikirim dengan commit implementasi `d595f05`. Branch `codex/team-target-allocation` berangkat dari `main`/`origin/main` `9a13d35` yang bersih. Alur target management, markup SPV, benchmark, alokasi desimal dan editor interaktif mengikuti [PRD](PRD.md) serta [ADR-004](adr/ADR-004-monthly-target-plans.md); kontrak/bukti ada pada [catatan implementasi](implementation-target-allocation.md) dan [E28](uat-matrix.md#e28). Target legacy dipertahankan; histori alokasi tidak dipindah saat Sales keluar/pindah. Seeder menambah contoh bulan berikutnya bila belum ada, tanpa mengadopsi target lama otomatis.
- Verifikasi fitur target: `composer ci:check` lulus termasuk tiga tes frontend dan Pest 216 tes (213 lulus, 3 skip, 1.675 assertions). Suite PostgreSQL test acak lulus (213 lulus, 3 skip, 1.674 assertions), database test dibersihkan. Production build dan regresi browser sintetis enam viewport/tema plus anggota/konflik lulus, nol write bisnis/error JavaScript. Review independen selesai setelah lima koreksi dengan regresi. Pada verifikasi awal migration/seeder belum diterapkan; penerapan development lokal berikutnya dicatat di atas. Production tetap belum diterapkan. UAT manusia, concurrency multikoneksi dan p95 tetap terbuka.


- PR [#31](https://github.com/dswtech/aina-sms-v2/pull/31) dikirim dengan commit implementasi `8504ac0`. Branch `codex/g03-reporting-reconciliation` berangkat dari `main` `9e13957` (PR #30 merged). Perbaikan G03 menyatukan periode Jakarta dan scope laporan, memulihkan ID drilldown, memperbaiki total target Sales per tim, serta menetapkan sesi koneksi PostgreSQL ke UTC dan query JSON kompatibel. Rincian, tes dan batas audit timestamp ada di [catatan G03](implementation-g03-reporting-reconciliation.md) dan [E27](uat-matrix.md#e27).
- Atas perintah pengguna, dua migration G01/G02 sudah diterapkan pada PostgreSQL development lokal dalam batch 6; schema tersedia dan jumlah record bisnis tetap. Setelah izin seeder terpisah, `DevelopmentReportingSeeder` melengkapi 6 target tim, 91 estimasi closing, 92 snapshot coaching dan 41 notifikasi demo tanpa email/reset/perubahan timestamp bisnis. Snapshot fixture yang sempat salah urutan telah dikoreksi berdasarkan timeline; data non-demo tidak diubah.
- Pengguna meminta seeder development diselaraskan ketika ada migration agar fungsi/tampilan terlihat. Aturan workflow kanonik dicatat di [rules](../../rules/README.md#data-demo-development-untuk-migration); local-only/idempotensi/preservasi manual dan izin write tetap berlaku. Seeder laporan dipanggil juga saat demo dasar sudah ada, tanpa membuat ulang akun atau dataset.
- Review independen selesai dan temuannya ditangani. `composer ci:check` lulus (205 tes, 202 lulus, 3 skip, 1534 assertions); suite PostgreSQL lulus (205 tes, 202 lulus, 3 skip, 1533 assertions), production build lulus. Preview props demo lokal tersanitasi lulus 18 kombinasi tiga layar/tiga viewport/dua tema tanpa overflow/error JavaScript atau mutasi browser. Suite PostgreSQL memakai database test khusus yang dibersihkan, bukan database bisnis. UAT/concurrency/p95 volume, bobot production dan Fase 6 tetap terbuka.

- PR [#30](https://github.com/dswtech/aina-sms-v2/pull/30) dikirim dengan commit implementasi `5592a1f`. Branch `codex/g02-team-performance-targets` berangkat dari `main`/PR #29 baseline `12c8176`. Target tim independen dan audit, estimasi closing, perbandingan tim/Sales, Delivery history/batas Jakarta, data tanpa tim, prioritas dan sanitasi notifikasi tersedia sesuai [PRD](PRD.md) dan [catatan G02](implementation-g02-team-performance.md). Supervisor menetapkan target tim untuk penggunaan saat ini; BM tetap read-only. Migration sudah diterapkan pada development lokal dalam pekerjaan G03; transaksi lama tidak di-backfill. G03/Fase 6 serta UAT tetap terbuka.
- Review independen menemukan pembulatan forecast, kelengkapan target tim nonaktif, kontributor yang sempat hilang dan label development halaman Target; semuanya ditangani. Regresi browser 21 kelompok lulus/0 gagal pada fixture sintetis, termasuk tiga viewport/dua tema dan mutasi diintersep. `composer ci:check` akhir lulus (186 tes, 183 lulus, 3 skip, 1269 assertions), production build dan lint browser lulus. Rincian pemeriksaan akhir ada pada [E26](uat-matrix.md#e26); ini bukan bukti UAT/PostgreSQL/performa production.

- PR #28 sudah merged pada baseline `dc2c1d8`. Branch `codex/compact-controls-filter-panels` merapikan kontrol bersama: tinggi 36px untuk desktop mouse tanpa sentuh, tetap 44px pada mobile/sentuh, surface/border seragam, fokus pencarian combobox menyatu dan opsi aktif muted. Target aksi tabel dan footer detail tetap nyaman. Panel filter Pelanggan, Transaksi, Admin pengguna dan Analisis dapat dilipat lewat keyboard tanpa menghapus nilai/draft atau mengubah URL. Aturan berada di [`../../DESIGN.md`](../../DESIGN.md); API, dependency dan database tidak berubah.
- Regresi kontrol/filter baru gagal sebelum implementasi lalu suite browser 18 kelompok lulus/0 gagal. Bukti terukur mencakup 390/768/1440, tinggi kontrol target Sales dan toggle password, keyboard/kontras combobox, serta filter empat halaman dalam dua tema (Pelanggan diuji pada tema aktif). `composer ci:check` lulus (171 tes, 168 lulus, 3 skip, 1065 assertions), build/lint browser lulus. Review independen dan detector desain tidak menemukan masalah. Bukti dan batas cakupan ada pada [laporan QA](accessibility-responsive-qa-2026-11-04.md). Tidak menjalankan write database bisnis, migration atau pengiriman email pada perubahan ini.
- PR #27 G01 sudah merged pada baseline `6795e9c`; branch `codex/quieter-lost-badge` dibuat dari baseline tersebut. Tindak lanjut screenshot pengguna meredupkan Lost pada tema gelap dan merapikan seluruh sel aksi tabel melalui aturan CSS bersama: bentuk terlihat 32px, teks 12px, target klik tetap minimal 44px. Cakupan tabel beraksi: Pelanggan, Transaksi, Admin pengguna/undangan, Analisis Sumber dan Model. Handler, mobile cards, schema dan API tidak berubah; aturan visual dicatat di [`../../DESIGN.md`](../../DESIGN.md).
- Verifikasi tindak lanjut tabel: tes saturasi badge dan ukuran aksi gagal sebelum perbaikan, lalu 17 kelompok regresi browser lulus/0 gagal. Pemeriksaan terarah tambahan pada tablet/desktop kedua tema serta screenshot tabel Transaksi/Admin/Analisis lulus; screenshot Lost/Pelanggan gelap, Transaksi gelap dan Admin terang diperiksa langsung. `composer ci:check` lulus (171 tes, 168 lulus, 3 skip, 1065 assertions), build/lint browser lulus dan `git diff --check` bersih. Review independen dan detector desain tidak menemukan masalah. Tidak ada write database bisnis atau pengiriman email pada pekerjaan visual ini.
- PR #26 matriks UAT sudah merged; branch `codex/g01-coaching-notifications` berangkat dari `main` `d4278c0`. Perbaikan G01 membatasi write coaching, reply satu tingkat, snapshot tahap immutable/legacy null, penyaringan baca per transaksi, notifikasi metadata in-app dan email dengan intent durable, pemulihan enqueue serta retry worker. Halaman coaching khusus mengikuti izin transaksi tanpa payload Customer setelah assignment Customer berubah. Rincian bukti berada di [E25/matriks](uat-matrix.md#e25) dan [runbook G01](../operations/coaching-notifications.md).
- Pengguna memilih Mailtrap Sandbox untuk development pada 5 November 2026; keputusan development tercatat pada PRD bagian 14 dan runbook. Credential hanya di `.env` lokal yang diabaikan Git; nilainya tidak dicatat di dokumentasi. STARTTLS/auth SMTP serta resolusi konfigurasi Laravel diverifikasi; satu template email sintetis dari Laravel tertangkap di Sandbox dan metadata/URL dikonfirmasi lewat Mailtrap CLI. Provider production tetap belum ditetapkan.
- Verifikasi G01: `composer ci:check` lulus (171 tes, 168 lulus, 3 skip, 1065 assertions), build dan lint browser lulus; regresi browser 17 kelompok lulus/0 gagal. Review independen dan perbaikan dua temuan selesai; screenshot Sales mobile/Admin desktop diperiksa. Tidak menjalankan migration pada DB development, worker/scheduler bisnis, PostgreSQL/concurrency production atau UAT manusia. Migration snapshot wajib diterapkan oleh operator pada target yang telah diotorisasi sebelum write komentar memakai versi baru; Fase 6 tetap belum selesai.
- PR #25 warna baris sudah merged ke `main` pada baseline `47ff7a9`; PR #24/footer juga sudah merged. Branch dokumentasi `codex/uat-matrix-gap-review` berangkat dari baseline tersebut dengan working tree bersih. Tidak ada perubahan fitur/API/database pada pekerjaan matriks UAT.
- [`uat-matrix.md`](uat-matrix.md) memetakan seluruh 80 referensi requirement ke assertion yang diperiksa, 20 skenario UAT empat role/lintas role dan lima gerbang operasional, serta 15 kelompok gap. Seluruh hasil UAT belum dijalankan. Inspeksi source menemukan capability parsial yang belum terungkap oleh suite lulus, termasuk dispatch coaching, batas Admin/reply, perbandingan/target tim, konsistensi periode/scope forecast, duplikat sebelum simpan, consent/riwayat lengkap dan responsivitas impor. Rincian, batas bukti, pemilik serta prioritas triase ada di matriks; ini bukan keputusan produk baru atau perbaikan implementasi.
- Verifikasi baseline `47ff7a9` pada pekerjaan dokumentasi: `composer ci:check` lulus, frontend lint/format, TypeScript, Pint, PHPStan; Pest 150 tes (147 lulus, 3 skip), 896 assertions. Tes menggunakan SQLite in-memory, bukan database bisnis. Tidak menjalankan ulang browser/build/UAT; bukti browser PR #25 tetap historis. Kesiapan seluruh requirement/Fase 6 belum dapat disimpulkan dari hasil suite ini.
- Validasi matriks lulus untuk 80 referensi unik sesuai PRD, 400 tautan/anchor, nama tes, skenario/gerbang/gap/bukti dan status belum dijalankan. Review independen selesai; kriteria delivery email dan batas waktu pengguna terlatih telah diselaraskan dengan PRD. Pemeriksaan lokal `git diff --check` bersih; tidak menambahkan validator/test aplikasi permanen.
- Branch `codex/striped-data-lists` berangkat dari `origin/main` `2cef671` (PR #24/footer sudah digabungkan). Tabel dan list/kartu mobile Pelanggan, Transaksi, dashboard, Analisis/drilldown, Admin pengguna/undangan, serta preview/riwayat impor memakai baris surface/muted selang-seling sesuai [`../../DESIGN.md`](../../DESIGN.md). Tidak ada perubahan API, database, atau dependency. `composer ci:check` lulus (147 lulus, 3 skip, 896 assertions), production build lulus, lint/format regresi browser lulus, dan regresi browser kini 16 kelompok lulus/0 gagal. Bukti dan batas fixture tercatat pada [laporan QA](accessibility-responsive-qa-2026-11-04.md).
- PRD v1.0 disetujui sebagai baseline produk pada 30 Oktober 2026.
- Skill proyek `aina-sms-workflow` ditetapkan di [`.agents/skills/aina-sms-workflow/SKILL.md`](../../.agents/skills/aina-sms-workflow/SKILL.md) sebagai patokan kerja agent.
- Fondasi aplikasi Laravel monolith dengan Inertia, React, TypeScript, Tailwind CSS, dan shadcn/ui telah tersedia di repository sesuai [`adr/ADR-001-laravel-inertia-monolith.md`](adr/ADR-001-laravel-inertia-monolith.md).
- Produk adalah responsive web app internal untuk satu dealer dengan banyak tim.
- Hierarki: Admin → Branch Manager → Supervisor → Sales.
- Branch Manager membaca dashboard, forecast, dan laporan tanpa mengubah transaksi atau membaca coaching.
- MVP mencakup autentikasi, tim, Buku Pelanggan, lead pipeline, conversation/coaching, impor CSV, dashboard, weighted forecasting, serta Analisis Sumber dan Model.
- UI referensi menggunakan filter rentang tanggal, tabel transaksi, status, pagination, serta dialog detail bertab.
- Implementasi referensi mempunyai kelemahan pada mobile; yang diambil adalah pola interaksi, bukan responsivitasnya.
- Dependency PHP dan frontend telah tersedia. Baseline `main` tersinkron ke `33a1757` setelah merge PR #23; working tree bersih sebelum branch perbaikan footer dibuat.
- Fondasi akses Fase 1 telah memakai autentikasi username, empat role server-side, status akun aktif, dan shell responsif; rencana implementasi berada di [`implementation-phase-1-access-shell.md`](implementation-phase-1-access-shell.md).
- Fase 1 telah menyelesaikan dealer, tim, histori penempatan, scope organisasi, undangan sekali pakai, lifecycle Admin, dan audit aman. Gerbang PostgreSQL terisolasi, Pest, static analysis, frontend, build, serta browser tiga viewport telah lulus sesuai [`implementation-phase-1-access-shell.md`](implementation-phase-1-access-shell.md).
- PostgreSQL development telah dikonfigurasi dan seeder akun development lokal telah dijalankan. Seeder dibatasi untuk environment local/testing dan credential tidak dicatat di dokumentasi.
- Implementasi Fase 0–5, CSV import, performance index, security hardening, halaman Transaksi, kontrol panel pengguna, combobox data, dan notifikasi floating telah digabungkan ke `main`.
- PR #21 telah menggabungkan seeder demo lokal lengkap: 72 pelanggan, 168 transaksi lintas seluruh tahap, aktivitas, follow-up, coaching beserta revisi, target, batch import, notifikasi, audit log, dan undangan.
- Seeder demo dijaga hanya untuk environment `local`, deterministik, dan tidak menggandakan data bila dijalankan kembali. Pagination pelanggan dan transaksi telah diverifikasi di browser.
- Verifikasi commit `c6ed3da`: frontend check, TypeScript, Pint, PHPStan, production build, serta Pest 150 tes (147 lulus, 3 skip) berhasil.
- PR #22 menggabungkan audit `playwright-cli`: 108 kombinasi halaman/viewport empat role pada 390/768/1440 tanpa horizontal page overflow pada keadaan awal yang diukur. Enam temuan P1 dan empat P2 beserta batas cakupannya tercatat di [laporan QA](accessibility-responsive-qa-2026-11-04.md).
- PR #23 menggabungkan perbaikan sepuluh temuan tersebut: keyboard menu, nama kontak, fokus detail/dialog lanjutan, kontras normal/hover, toggle password, combobox, target sentuh, label pencarian, error form, dan landmark. Regresi browser sintetis lulus 13 kelompok; pemeriksaan ulang 108 keadaan halaman nyata tidak menemukan page overflow, dan pengukuran kontrol halaman awal pada 390px tidak menemukan target di bawah 44px. Bukti dan keterbatasan berada pada bagian verifikasi lanjutan laporan; Fase 6 belum selesai.
- Permintaan pengguna untuk badge tahap berwarna diterapkan melalui StageBadge bersama pada Pelanggan, Transaksi, dashboard, dan Analisis. Palet dan pemakaian tercatat di [`../../DESIGN.md`](../../DESIGN.md); test memeriksa tujuh tahap pada dua tema dan mobile/desktop.
- Verifikasi branch perbaikan: `composer ci:check` lulus (147 lulus, 3 skip, 896 assertions), production build lulus, lint/format test browser lulus, regresi browser 13 lulus/0 gagal, serta `git diff --check` bersih. Test browser memakai fungsi CLI dengan fixture Inertia dan intercept mutasi; tidak masuk suite Pest/CI otomatis saat ini.
- Tindak lanjut screenshot pengguna pada branch `codex/perbaikan-footer-detail-pelanggan`: footer detail memakai grid dua kolom mobile/tiga kolom tablet-desktop, label dapat membungkus, dan hanya isi dialog yang scroll. Regresi geometri baru gagal pada 18 kombinasi baseline lalu lulus setelah perbaikan; suite browser kini 14 kelompok lulus. Matrix mencakup 390/768/1440 × teks Normal/Ekstra × tujuh/enam/lima aksi pada tinggi 844px. CI lokal lulus (147 lulus, 3 skip, 896 assertions), build lulus, dan review independen tidak menemukan temuan actionable. Tidak ada perubahan API, handler aksi, atau data bisnis.
- Verifikasi ulang baseline `caf2cf5`: `composer ci:check` lulus (150 tes, 147 lulus, 3 skip, 896 assertions) dan production build lulus. Pemeriksaan memakai pnpm 11.25.0 yang sudah tersedia; PHPStan/CI dan browser Playwright berjalan di luar sandbox setelah kendala akses lokal.
- QA tidak menjalankan seeder, migration, import, atau penyimpanan data bisnis. Sesi akun demo telah di-logout; artefak screenshot/hasil DOM lokal berada di luar repository. `.playwright-cli/` adalah metadata lokal yang diabaikan Git.

## Keputusan aktif

- Backend dan server utama: Laravel.
- Frontend: React + TypeScript melalui Inertia dalam repository yang sama.
- Database: PostgreSQL.
- UI: Tailwind CSS dan komponen shadcn/ui.
- Platform MVP: web app mobile-first, bukan native app dan bukan PWA.
- Detail transaksi: dialog adaptif pada desktop dan full-screen sheet/dialog pada mobile.
- Arah visual: neutral dengan blue accent.
- Forecast MVP: weighted pipeline tanpa AI.
- Conversation: timeline kronologis, reply sederhana, teks saja.
- Komentar dapat diedit oleh penulis selama lima menit; revisi lama tetap tersimpan dan komentar tidak dihapus permanen.
- Komentar baru memicu notifikasi in-app dan email. Email hanya memuat metadata aman dan tautan, bukan isi coaching.
- Customer dipisahkan dari transaksi; satu Customer dapat mempunyai beberapa peluang penjualan.
- “Buku Pelanggan Saya” menjadi phonebook kerja Sales dengan kontak terakhir, next follow-up, riwayat, dan aksi cepat.
- Data Customer merupakan aset dealer. Sales hanya menerima assignment; reassignment mempertahankan riwayat dan tidak ada bulk export atau sinkronisasi phonebook pribadi pada MVP.
- Menu Analisis menggunakan nama “Analisis”, bukan “Mapping”. Sumber dan Model masuk MVP; Area serta MSCP ditunda sampai data prasyarat tersedia.
- Roadmap kanonik pembangunan berada di [`roadmap.md`](roadmap.md), dimulai dari fondasi akses lalu Customer/pipeline sebelum coaching, forecast, dan analisis.
- Arah navigasi dan wireframe Fase 0 telah dipilih; keputusan kanonik berada di [`../design/aina-sms-navigation/direction-approved.md`](../design/aina-sms-navigation/direction-approved.md).
- Prototipe terpilih telah diperluas menjadi runtime lokal lengkap dengan hash route, data sesi, alur empat role, autentikasi, state, dan aksesibilitas; status verifikasi berada di [`../design/aina-sms-navigation/verification.md`](../design/aina-sms-navigation/verification.md).

## Keputusan terbuka

- Preview frontend pembiayaan berada pada branch `codex/financing-ui-preview`, berbasis `main` `d9cac42`. [Rencana dan bukti preview](../superpowers/plans/2026-11-08-financing-ui-preview.md) mencatat tiga layar sintetis, akses masuk melalui Analisis/Pengaturan Dealer, agregasi teruji, review dan verifikasi browser terisolasi. Tidak menambah backend, dependency atau migration. Perubahan lokal monitoring yang sudah ada pada memory dipertahankan; preview belum merupakan modul pembiayaan production.
- Revisi UI pembiayaan: [catatan implementasi](../superpowers/plans/2026-11-08-financing-ui-preview.md#revisi-ui-berdasarkan-komentar-pengguna) mencatat submenu Analisis, ikon filter dengan tooltip dan rentang bulan frontend. Backend tetap ditunda sesuai instruksi pengguna; angka Sumber & Model belum dihitung lintas bulan. Pembiayaan sintetis sudah mendukung rentang. Verifikasi: 25 tes frontend, 404 backend/lima skip, TypeScript, lint, build dan browser lokal; perubahan berada pada PR #66.
- Ekspor grafik pembiayaan: [bukti PNG/CSV](../superpowers/plans/2026-11-08-financing-ui-preview.md#ekspor-png-dan-csv-per-grafik) mencatat unduhan per kotak di browser tanpa backend/package baru. Kedua PNG/CSV mengikuti snapshot rentang dan mode serta menyertakan Data contoh; PNG 2400px dan label panjang diverifikasi dari file unduhan. Sebanyak 32 tes frontend dan 404 backend/lima skip lulus, beserta TypeScript/lint/build; pekerjaan dilanjutkan pada PR #66.

| Keputusan | Pemutus | Dampak bila belum diputuskan |
|---|---|---|
| Nama produk final | Product Owner | Branding dan judul aplikasi tetap memakai nama kerja. |
| Bobot forecast per tahap | Product Owner + operasional dealer | Forecast produksi belum dapat diaktifkan dengan nilai final. |
| Pengiriman Gmail SMTP awal | Product Owner + IT | Pilihan provider dicatat di PRD bagian 14; credential dan verifikasi pengiriman masih diperlukan. |
| Verifikasi deployment awal | Product Owner + IT | Pilihan Vercel/Neon dicatat di PRD bagian 14 dan ADR 005; build, secret, worker dan gerbang rilis masih diperlukan. |

## Langkah berikutnya

- 12 November 2026: pemilik menyatakan UAT manual dilewati dan dianggap lolos ([G15 di matriks UAT](uat-matrix.md#g15)); bukan hasil eksekusi. Setelahnya PR #92–#94 menyatukan detail dan Ubah Tahap Buku Pelanggan ke modal transaksi bersama dan PR berikutnya juga Catat Aktivitas dan Follow-Up, mewajibkan catatan alasan saat tahap mundur (server dan form), menutup bug form estimasi closing, dan memecah Pengaturan Dealer menjadi submenu Area & FOA, Leasing, Master Kendaraan. Gerbang operasional G14 dan pilot/go-live tetap terbuka.

- Tahap 1 backend Transaksi/pembiayaan/area selesai pada `codex/transactions-core`, baseline `origin/main` `040f082` (PR #69). [Ledger implementasi](../superpowers/plans/2026-11-08-transactions-financing-area-end-to-end.md#ledger-implementasi-tahap-1--8-november-2026) mencatat schema/master, service manual-impor bersama, metadata, progress dan snapshot DO. CI lokal lulus 420 backend/lima skip dan 38 frontend; PostgreSQL test terisolasi lulus 422 backend/tiga skip serta 34 assertions concurrency, build dan sepuluh script regresi browser CI lulus, review independen tanpa temuan penting tambahan. Belum menjalankan migration/seeder non-test, inventaris data target atau deploy. Berikutnya Tahap 2–4, termasuk UI/master/report/CSV dan cutover; fondasi ini belum siap dirilis sendiri. Catatan perencanaan di bawah adalah riwayat.

- Perencanaan end-to-end Transaksi/pembiayaan/Mapping Area disimpan di [rencana 8 November 2026](../superpowers/plans/2026-11-08-transactions-financing-area-end-to-end.md). Pemilik meminta rencana dan paralelisasi untuk handoff; dua audit sub-agent selesai baca-saja. Belum ada implementasi baru/migration berjalan. Pemilik menyatakan belum ada transaksi aktif sehingga backfill historis di luar scope; tetap inventaris read-only sebelum rollout. Lanjutkan Tahap 0 (baseline/spec/kontrak) lalu Tahap 1 (backend inti), baru tiga jalur UI paralel.

- Mapping Area frontend pada branch `codex/mapping-area-preview`, PR #67 setelah #66 merged: [ledger preview](../superpowers/plans/2026-11-08-mapping-area-preview.md). Master 106 kecamatan, FOA snapshot DO dan pie penuh dengan PNG/CSV tetap sintetis tanpa backend. Koreksi wajib area sebelum DO mengikuti ANL-10; kategori kosong dihapus, seluruh contoh DO lengkap. Tes regresi RED/GREEN, 38 frontend, TypeScript, lint dan build lulus; browser merekonsiliasi 46 DO = 33 FOA + 13 Area lain. Validasi server dan integrasi transaksi sebenarnya belum dikerjakan; tidak dirilis ke production.

1. Revalidasi realisasi DO dan konfirmasi Delivery pada [matriks UAT](uat-matrix.md#g09). Konfirmasi target sebelum reset database development. Lanjutkan verifikasi G11 dan ukur performa G13 pada hosting dan beban pilot setelah lingkungan ditetapkan. Audit timestamp historis memerlukan provenance. Worker dan scheduler bisnis belum diaktifkan.
2. Tutup keputusan terbuka melalui pemutus pada PRD bagian 14; matriks hanya menunjuk keputusan tersebut, tidak menetapkan bobot forecast, bukti SPK, provider, hosting, nama atau retensi.
3. Setelah blocker ditutup, tetapkan peserta/lingkungan UAT terisolasi dan otorisasi pelaksanaannya. Jalankan skenario empat role, QA lanjutan, serta gerbang email/PostgreSQL/performa/backup/restore/monitoring; lanjutkan pilot/go-live sesuai roadmap. Semua hasil aktual UAT masih belum dijalankan.

## Larangan memory

- Jangan menaruh password, token, credential, `.env`, atau data pelanggan di sini.
- Jangan menyalin requirement lengkap dari PRD.
- Jangan mencatat keputusan baru tanpa memperbarui dokumen kanoniknya terlebih dahulu.
