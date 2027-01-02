# Paket Dokumentasi Agent

| Item | Keterangan |
|---|---|
| Dokumen | Indeks dan paket serah terima dokumentasi agent |
| Versi | v1.0 |
| Tanggal | 28 Oktober 2026 |
| Status | Berlaku |

Dokumen dalam folder ini disusun untuk agent dan engineer yang tidak ikut dalam diskusi awal. Setiap keputusan kanonik hanya hidup di satu tempat.

## Manifest

| File | Jenis | Fungsi |
|---|---|---|
| [../superpowers/specs/2027-01-02-log-audit-design.md](../superpowers/specs/2027-01-02-log-audit-design.md) | Desain | Halaman Log Audit untuk Admin: perubahan semua data, nilai sebelum dan sesudah, serta DO terkait perubahan poin mobil; disetujui 2 Januari 2027. |
| [../superpowers/plans/2027-01-02-log-audit.md](../superpowers/plans/2027-01-02-log-audit.md) | Rencana | Lima task: catatan saat pindah tahap; data dari server; DO terkait; halaman; PostgreSQL dan dokumen. Dijalankan 2 Januari 2027 di branch `feat/audit-log`. |
| [../superpowers/specs/2026-12-29-masa-tenggang-tanggal-spk-do-design.md](../superpowers/specs/2026-12-29-masa-tenggang-tanggal-spk-do-design.md) | Desain | Tanggal SPK/DO bulan sebelumnya boleh diisi dan dikoreksi sampai tanggal 5; rekomendasi kategori menunggu tanggal 6; disetujui 29 Desember 2026. |
| [../superpowers/plans/2026-12-29-masa-tenggang-tanggal-spk-do.md](../superpowers/plans/2026-12-29-masa-tenggang-tanggal-spk-do.md) | Rencana | Tiga task: batas tanggal dan pembatalan; evaluasi kategori; dokumen dan pemeriksaan. |
| [../superpowers/specs/2026-12-29-kontribusi-sales-design.md](../superpowers/specs/2026-12-29-kontribusi-sales-design.md) | Desain singkat | Tab Kontribusi Sales: porsi DO dibanding porsi target per tim; disetujui 29 Desember 2026. |
| [../superpowers/plans/2026-12-29-kontribusi-sales.md](../superpowers/plans/2026-12-29-kontribusi-sales.md) | Rencana | Tiga task: laporan di server; tab, kartu, dan grafik; dokumen dan pemeriksaan. |
| [../superpowers/specs/2026-12-29-koreksi-tanggal-spk-do-design.md](../superpowers/specs/2026-12-29-koreksi-tanggal-spk-do-design.md) | Desain | Supervisor dan Admin mengoreksi tanggal SPK/DO bulan berjalan; disetujui 29 Desember 2026. |
| [../superpowers/plans/2026-12-29-koreksi-tanggal-spk-do.md](../superpowers/plans/2026-12-29-koreksi-tanggal-spk-do.md) | Rencana | Tiga task: server, form, serta uji browser dan dokumen. |
| [adr/ADR-016-previous-month-grace.md](adr/ADR-016-previous-month-grace.md) | ADR | Bulan sebelumnya tetap terbuka untuk tanggal SPK/DO sampai tanggal 5; rekomendasi kategori mulai tanggal 6 (PIP-01, PIP-07, PNT-08). |
| [adr/ADR-015-stage-date-correction.md](adr/ADR-015-stage-date-correction.md) | ADR | Tanggal SPK/DO tersimpan dapat dikoreksi dalam bulan berjalan; tahap sebelumnya ikut maju (PIP-01, PIP-07). |
| [../superpowers/specs/2026-12-28-konversi-sales-design.md](../superpowers/specs/2026-12-28-konversi-sales-design.md) | Desain singkat | Tab Konversi di Capaian Sales: diagram garis semua Sales dan tabel konversi per tahap; disetujui 28 Desember 2026. |
| [../superpowers/plans/2026-12-28-konversi-sales.md](../superpowers/plans/2026-12-28-konversi-sales.md) | Rencana | Tiga task: perhitungan di server; helper persentase dan gaya garis; tab, diagram, tabel, panduan, dan dokumen. |
| [../superpowers/specs/2026-12-28-tanggal-kejadian-spk-do-design.md](../superpowers/specs/2026-12-28-tanggal-kejadian-spk-do-design.md) | Desain | Tanggal kejadian SPK/DO diisi di form dan Supervisor dapat mengoreksi DO Sales-nya; disetujui 28 Desember 2026. |
| [../superpowers/plans/2026-12-28-tanggal-kejadian-spk-do.md](../superpowers/plans/2026-12-28-tanggal-kejadian-spk-do.md) | Rencana | Empat task: tanggal kejadian di server, akses Supervisor, tampilan, dan dokumen. |
| [../superpowers/specs/2026-12-27-tahap-berurutan-design.md](../superpowers/specs/2026-12-27-tahap-berurutan-design.md) | Desain | Transaksi maju satu tahap setiap kali tanpa loncatan; disetujui 27 Desember 2026. |
| [../superpowers/plans/2026-12-27-tahap-berurutan.md](../superpowers/plans/2026-12-27-tahap-berurutan.md) | Rencana | Dua task: aturan server; form, skrip browser, dan manual. |
| [../superpowers/specs/2026-12-26-koreksi-do-design.md](../superpowers/specs/2026-12-26-koreksi-do-design.md) | Desain | Admin mengoreksi data DO bulan berjalan dan bulan sebelumnya tanpa membatalkannya. |
| [../superpowers/plans/2026-12-26-koreksi-do.md](../superpowers/plans/2026-12-26-koreksi-do.md) | Rencana | Tiga task: endpoint dan salinan DO, riwayat, dan form Koreksi DO. |
| [../superpowers/specs/2026-12-22-data-pembeli-wajib-do-design.md](../superpowers/specs/2026-12-22-data-pembeli-wajib-do-design.md) | Desain | Tanggal lahir, gender, dan pekerjaan wajib saat DO; Profil Pembeli mendapat grafik pekerjaan tanpa kategori kosong; disetujui 22 Desember 2026. |
| [../superpowers/plans/2026-12-22-data-pembeli-wajib-do.md](../superpowers/plans/2026-12-22-data-pembeli-wajib-do.md) | Rencana | Dua task: syarat DO dan form tahap; grafik pekerjaan dan dasar persentase per grafik. |
| [../superpowers/specs/2026-12-22-profil-pembeli-design.md](../superpowers/specs/2026-12-22-profil-pembeli-design.md) | Desain | Halaman Analisis › Profil Pembeli; sebagian digantikan desain data pembeli wajib DO. |
| [../superpowers/plans/2026-12-22-profil-pembeli.md](../superpowers/plans/2026-12-22-profil-pembeli.md) | Rencana | Halaman Profil Pembeli: agregat, ekspor grafik, dan tampilan. |
| [../superpowers/specs/2026-12-08-closing-month-filter-range-design.md](../superpowers/specs/2026-12-08-closing-month-filter-range-design.md) | Desain singkat | Rentang bulan dropdown Estimasi closing di `/transactions`: 3 bulan ke belakang, bulan berjalan, dan 6 bulan ke depan (`-3..+6`). |
| [../superpowers/plans/2026-12-08-closing-month-filter-range.md](../superpowers/plans/2026-12-08-closing-month-filter-range.md) | Rencana | Dua task: helper murni `closingMonthOptions` + unit test, integrasi halaman Transaksi + feature test bulan lampau + dokumen. |
| [../superpowers/specs/2026-11-30-poin-sales-design.md](../superpowers/specs/2026-11-30-poin-sales-design.md) | Desain | Poin penjualan dan grading bulanan Sales: poin per model difoto saat DO, Fleet, kategori dan rule set berbulan mulai, halaman Poin Sales; disetujui 30 November 2026. |
| [../superpowers/plans/2026-11-30-poin-sales.md](../superpowers/plans/2026-11-30-poin-sales.md) | Rencana | Enam task: skema dan backfill, foto poin DO, rekap bulanan, pengaturan Admin, halaman Poin Sales dan kartu Beranda, dokumen. |
| [../superpowers/specs/2026-11-25-coaching-inbox-design.md](../superpowers/specs/2026-11-25-coaching-inbox-design.md) | Desain | Halaman Coaching dua panel: daftar percakapan menurut giliran, status selesai oleh Supervisor, bubble chat, pembiayaan, pencarian, dan tautan transaksi; disetujui 25 November 2026. |
| [../superpowers/plans/2026-11-25-coaching-inbox.md](../superpowers/plans/2026-11-25-coaching-inbox.md) | Rencana | Lima task: status percakapan, daftar, filter satu transaksi, tampilan, dokumen. |
| [adr/ADR-012-soft-delete-transactions.md](adr/ADR-012-soft-delete-transactions.md) | ADR | Transaksi ganda bulan berjalan dihapus Admin/Supervisor dengan soft delete, alasan wajib dan audit (PIP-09). |
| [adr/ADR-013-admin-do-correction.md](adr/ADR-013-admin-do-correction.md) | ADR | Admin mengoreksi data DO bulan berjalan dan bulan sebelumnya tanpa membatalkannya; salinan yang dikoreksi difoto ulang (PIP-07). |
| [adr/ADR-014-stage-event-date.md](adr/ADR-014-stage-event-date.md) | ADR | `created_at` riwayat tahap menjadi tanggal kejadian, `recorded_at` menyimpan waktu input, dan Supervisor dapat mengoreksi DO Sales-nya (PIP-01, PIP-07). |
| [adr/ADR-011-read-only-impersonation.md](adr/ADR-011-read-only-impersonation.md) | ADR | Admin dapat "login sebagai" pengguna aktif non-Admin di dealernya, hanya lihat; tulis dan export ditolak middleware, audit mulai/selesai, angka target management tetap tampil (IAM-09). |
| [../superpowers/specs/2026-11-24-login-sebagai-design.md](../superpowers/specs/2026-11-24-login-sebagai-design.md) | Desain | Desain "login sebagai" read-only; disetujui 24 November 2026. |
| [../superpowers/plans/2026-11-24-login-sebagai.md](../superpowers/plans/2026-11-24-login-sebagai.md) | Rencana | Empat task: mulai/berhenti, middleware read-only, tombol dan banner, dokumen. |
| [../superpowers/specs/2026-11-24-target-history-report-design.md](../superpowers/specs/2026-11-24-target-history-report-design.md) | Desain | Riwayat pencapaian target multi-bulan untuk Supervisor dan Branch Manager serta pengingat target untuk Supervisor; disetujui 24 November 2026. |
| [../superpowers/plans/2026-11-24-target-history-report.md](../superpowers/plans/2026-11-24-target-history-report.md) | Rencana | Enam task: kelengkapan target tim baru, service riwayat, halaman laporan, service dan kartu pengingat, dokumen. |
| [adr/ADR-010-remove-delivery-stage.md](adr/ADR-010-remove-delivery-stage.md) | ADR | Tahap Delivery dihapus; data lama digabung ke DO, follow-up tertunda dibatalkan saat DO, dan Batalkan DO hanya di bulan Jakarta yang sama. |
| [../superpowers/specs/2026-11-19-remove-delivery-stage-design.md](../superpowers/specs/2026-11-19-remove-delivery-stage-design.md) | Desain | Desain penghapusan tahap Delivery: migrasi data, aturan DO baru, dan halaman terdampak; disetujui 19 November 2026. |
| [../superpowers/plans/2026-11-20-remove-delivery-stage.md](../superpowers/plans/2026-11-20-remove-delivery-stage.md) | Rencana | Enam task: migrasi data, aturan DO, backend, frontend, dokumen, verifikasi. |
| [../superpowers/specs/2026-11-18-in-app-notification-history-design.md](../superpowers/specs/2026-11-18-in-app-notification-history-design.md) | Desain | Riwayat notifikasi in-app 3 hari untuk Supervisor dan Sales: perubahan tahap, komentar coaching, transaksi stagnan; halaman `/notifications` menggantikan placeholder; disetujui dan diimplementasikan. |
| [../superpowers/plans/2026-11-18-in-app-notification-history.md](../superpowers/plans/2026-11-18-in-app-notification-history.md) | Rencana | Enam task: penerima dan kelas notifikasi, pemicu perubahan tahap, command stagnan harian, endpoint riwayat dengan otorisasi baca, halaman `/notifications`, lalu dokumen; dijalankan 18 November 2026. |
| [../superpowers/specs/2026-11-13-toyota-vehicle-catalog-design.md](../superpowers/specs/2026-11-13-toyota-vehicle-catalog-design.md) | Desain singkat | Katalog bawaan 20 model Toyota dengan harga perkiraan OTR Bandung 2026 untuk demo, production berjalan (migration) dan install baru (`app:invite-first-admin`); disetujui 13 November 2026. |
| [../superpowers/plans/2026-11-13-toyota-vehicle-catalog.md](../superpowers/plans/2026-11-13-toyota-vehicle-catalog.md) | Rencana | Dua task: katalog dan `initializeVehicles()` di `TransactionMasters` dengan seeder demo, lalu migration dan bootstrap dealer pertama; dijalankan 13 November 2026. |
| [../superpowers/specs/2026-11-09-transaction-detail-modal-design.md](../superpowers/specs/2026-11-09-transaction-detail-modal-design.md) | Desain singkat | Modal detail transaksi dua panel: detail, properti dan timeline tahap di kiri; properti diedit di tempat lewat popover; panel kanan sempit, bisa digeser/dilipat, berganti mode Komentar coaching/Aktivitas lewat rail ikon; mobile satu kolom; disetujui, diimplementasikan, dan merged lewat PR #82. |
| [../superpowers/plans/2026-11-09-transaction-detail-modal.md](../superpowers/plans/2026-11-09-transaction-detail-modal.md) | Rencana | Tujuh task: opsi timeline, payload dan endpoint feed, helper murni, ekstraksi bersama, properti yang diedit di tempat, modal dua panel, lalu tes browser dan dokumen; dijalankan 9 November 2026; merged lewat PR #82. |
| [../superpowers/specs/2026-11-09-wide-content-compact-controls-design.md](../superpowers/specs/2026-11-09-wide-content-compact-controls-design.md) | Desain singkat | Batas lebar konten halaman data 1536px dan kontrol 36px untuk mouse di lebar 1280px ke atas tanpa klausa `any-pointer`; disetujui. |
| [../superpowers/plans/2026-11-09-wide-content-compact-controls.md](../superpowers/plans/2026-11-09-wide-content-compact-controls.md) | Rencana | Tiga task: tes browser gagal dulu, ubah batas lebar sembilan halaman data dan media query kontrol, lalu dokumen dan verifikasi; dijalankan 9 November 2026, PR belum dibuka. |
| [../superpowers/plans/2026-11-08-transactions-financing-area-end-to-end.md](../superpowers/plans/2026-11-08-transactions-financing-area-end-to-end.md) | Rencana end-to-end | Kontrak backend, form/list Transaksi, pembiayaan, Mapping Area, urutan dependensi dan ownership sub-agent; Tahap 1 backend terverifikasi, UI/cutover Tahap 2–4 belum diimplementasikan. |
| [../superpowers/plans/2026-11-08-mapping-area-preview.md](../superpowers/plans/2026-11-08-mapping-area-preview.md) | Preview frontend | Mapping Area, master 106 kecamatan, FOA snapshot DO dan ekspor sintetis tanpa backend (istilah diperbarui 20 November 2026). |
| [../superpowers/specs/2026-11-20-pma-region-report-design.md](../superpowers/specs/2026-11-20-pma-region-report-design.md) | Desain | FOA kecamatan vs PMA kab/kota, master Purwakarta/Cianjur/Subang, pengaturan PMA Admin, laporan FOA/PMA dengan PNG/CSV. |
| [../superpowers/plans/2026-11-20-pma-region-report.md](../superpowers/plans/2026-11-20-pma-region-report.md) | Rencana | Lima task: master wilayah, daftar PMA dan snapshot, data laporan, halaman laporan, dokumen. |
| [../superpowers/plans/2026-11-08-financing-ui-preview.md](../superpowers/plans/2026-11-08-financing-ui-preview.md) | Preview frontend | Laporan pembiayaan, master leasing dan form transaksi dengan data sintetis serta batas tanpa backend. |
| [../superpowers/plans/2026-11-08-production-monitoring.md](../superpowers/plans/2026-11-08-production-monitoring.md) | Rencana | Monitor HTTPS production, retry terbatas, notifikasi Actions dan batas cakupan. |
| [adr/ADR-009-user-chosen-username.md](adr/ADR-009-user-chosen-username.md) | ADR | Pengguna boleh mengganti username sendiri satu kali (`users.username_changed_at`); nama lama ditahan di `username_reservations`, perubahan dicatat di audit log; sebagian mengubah ADR 007. |
| [../superpowers/specs/2026-11-18-username-self-change-design.md](../superpowers/specs/2026-11-18-username-self-change-design.md) | Desain | Desain ganti username sendiri satu kali: tujuan, batasan, pendekatan A (kolom penanda + reservasi nama lama + audit). |
| [../superpowers/plans/2026-11-18-username-self-change.md](../superpowers/plans/2026-11-18-username-self-change.md) | Rencana | Tiga task: backend, UI Profil, dokumentasi ADR-009. |
| [adr/ADR-007-generated-usernames.md](adr/ADR-007-generated-usernames.md) | ADR | Username akun baru dibuat otomatis dari nama saat undangan dibuat, dengan generator murni dan tabel reservasi unik untuk mencegah race; akun lama tidak diubah. |
| [adr/ADR-008-vps-hosting.md](adr/ADR-008-vps-hosting.md) | ADR | Production dipindah ke satu VPS Ubuntu (Nginx, PHP-FPM, PostgreSQL lokal, systemd worker); Vercel dipertahankan sementara sebagai rollback DNS. |
| [adr/ADR-006-versioned-production-releases.md](adr/ADR-006-versioned-production-releases.md) | ADR | Rilis production hanya dari GitHub Release stable bernomor dengan commit main dan CI terverifikasi. |
| [../superpowers/plans/2026-11-08-versioned-releases.md](../superpowers/plans/2026-11-08-versioned-releases.md) | Rencana | Pengujian dan penerapan workflow rilis bernomor serta penghentian auto-deploy main. |
| [../superpowers/plans/2026-11-07-production-release.md](../superpowers/plans/2026-11-07-production-release.md) | Rencana production | Guard bootstrap production, migrasi terotorisasi, undangan Admin, domain final dan ledger rilis. |
| [../operations/vercel-deployment.md](../operations/vercel-deployment.md) | Runbook deployment | Audit Vercel, Neon, Gmail SMTP, bootstrap Admin, worker, scheduler, monitoring dan gerbang rilis. |
| [../operations/vps-deployment.md](../operations/vps-deployment.md) | Runbook deployment | Komponen VPS, skrip deploy, penyiapan awal oleh pemilik, cutover DNS dan rollback. |
| [adr/ADR-005-vercel-neon-pilot.md](adr/ADR-005-vercel-neon-pilot.md) | ADR | Pilihan deployment awal Vercel, Neon dan Gmail SMTP serta konsekuensi operasional. |
| [../operations/backup-restore.md](../operations/backup-restore.md) | Runbook dan bukti O03 | Prosedur backup, restore terisolasi, drill sintetis dan batas kesiapan operasional. |
| [`implementation-g13-postgres-pilot.md`](implementation-g13-postgres-pilot.md) | Bukti G13 | Profil pilot, suite PostgreSQL, concurrency impor, dan batas benchmark kapasitas. |
| [`implementation-g11-browser-verification.md`](implementation-g11-browser-verification.md) | Bukti G11 | Regresi browser dengan Laravel dan SQLite test, bukti awal X02/X03, serta status integrasi CI. |
| [`implementation-g10-import-export.md`](implementation-g10-import-export.md) | Rencana dan bukti G10 | Verifikasi impor, rollback, replay, akses dan rekonsiliasi ekspor CSV/PDF browser. |
| [`implementation-g09-verification.md`](implementation-g09-verification.md) | Rencana dan bukti historis G09 | Verifikasi akses, reassignment, coaching, follow-up Jakarta dan rekonsiliasi sebelum realisasi dipindahkan ke DO. |
| [`design-g06-g08-history-stagnant-import.md`](design-g06-g08-history-stagnant-import.md) | Rancangan G06–G08 | Rancangan disetujui untuk riwayat terpadu, audit revisi Admin, konsistensi hari kalender stagnan dan impor mobile dalam satu PR. |
| [`implementation-g06-g08.md`](implementation-g06-g08.md) | Rencana G06–G08 | Task, kontrak, verifikasi dan ledger implementasi satu PR. |
| [`../../public/manual/index.html`](../../public/manual/index.html) | Panduan pengguna | Manual book HTML publik di `/manual/`: halaman pilih peran yang menautkan [`sales.html`](../../public/manual/sales.html) dan [`supervisor.html`](../../public/manual/supervisor.html) (BM menyusul), dengan gaya bersama `manual.css` dan screenshot data demo (`img/`, `img/spv/`). v1.1.1 (19 Nov 2026, aplikasi v1.4.0; tautan Manual di menu pengguna). Satu versi untuk seluruh manual, naik setiap ada fitur atau perubahan dan dicatat di Riwayat versi pada halaman pilih peran. |
| [`../panduan-bobot-forecast.md`](../panduan-bobot-forecast.md) | Panduan pembaca | Penjelasan bobot forecast, simulasi unit/gap, pengaruh bobot dan cakupan role untuk dibaca ulang atau dibagikan. |
| [`../panduan-forecast-sederhana.md`](../panduan-forecast-sederhana.md) | Panduan pembaca | Penjelasan sederhana fungsi forecast, cara hitung dengan contoh, batasan dan hubungannya dengan menu Target. |
| [`implementation-g05-lead-contact-filters.md`](implementation-g05-lead-contact-filters.md) | Rencana dan bukti G05 | Form lead, penanggung jawab, filter transaksi dan preferensi/penolakan kontak. |
| [`implementation-dashboard-analytics.md`](implementation-dashboard-analytics.md) | Desain dan bukti | Dashboard analitik seimbang, batas role, chart tanpa dependency, serta verifikasi layout dan laporan. |
| [`implementation-g04-duplicate-confirmation.md`](implementation-g04-duplicate-confirmation.md) | Rencana dan bukti G04 | Konfirmasi duplikat sebelum write, pelanggan existing sesuai akses, serta revalidasi import. |
| [`adr/ADR-004-monthly-target-plans.md`](adr/ADR-004-monthly-target-plans.md) | ADR | Penyimpanan rencana target, presisi decimal, histori alokasi, transaksi atomik dan versi. Kalimat "realisasi dari Delivery utuh" sudah usang: realisasi kini dihitung dari DO sah (PRD Realisasi, FCT-01; ADR 010). |
| [`implementation-target-allocation.md`](implementation-target-allocation.md) | Rencana dan bukti | Implementasi target management, markup, benchmark serta editor alokasi Sales. |
| [`../../PRODUCT.md`](../../PRODUCT.md) | Konteks produk | Merangkum fakta produk untuk workflow desain tanpa menggantikan requirement kanonik di PRD. |
| [`../../DESIGN.md`](../../DESIGN.md) | Sistem desain | Mencatat keputusan visual terpilih dan aturan implementasi UI. |
| [`../../.agents/skills/aina-sms-workflow/SKILL.md`](../../.agents/skills/aina-sms-workflow/SKILL.md) | Skill proyek | Menetapkan preflight, routing skill, batas keselamatan, verifikasi, dan format handoff untuk semua agent. |
| [`PRD.md`](PRD.md) | PRD | Menetapkan apa yang dibangun, untuk siapa, batasan, requirement, dan ukuran keberhasilan. |
| [`knowledge.md`](knowledge.md) | Glosarium & katalog | Menjelaskan istilah domain, tahap pipeline, dan peta kewenangan tanpa menyalin requirement. |
| [`memory.md`](memory.md) | Runbook/handoff | Mencatat keadaan terverifikasi, keputusan aktif, keputusan terbuka, dan langkah berikutnya. |
| [`roadmap.md`](roadmap.md) | Roadmap | Menetapkan urutan pembangunan, dependensi, test wajib, dan gerbang keluar setiap fase. |
| [`uat-matrix.md`](uat-matrix.md) | Matriks UAT & gap | Memetakan 80 referensi requirement PRD ke assertion aktual, skenario empat role, batas bukti, backlog gap, serta gerbang operasional; hasil UAT per skenario belum dijalankan (UAT manual dilewati atas keputusan pemilik, lihat G15). |
| [`../operations/coaching-notifications.md`](../operations/coaching-notifications.md) | Runbook G01 | Mencatat otorisasi coaching, migration snapshot, intent/retry email, worker/scheduler, Mailtrap development dan batas bukti verifikasi. |
| [`accessibility-responsive-qa-2026-11-04.md`](accessibility-responsive-qa-2026-11-04.md) | Laporan QA | Mencatat audit Playwright empat role, tiga viewport, temuan aksesibilitas, bukti, batas cakupan, dan langkah regresi Fase 6. |
| [`implementation-phase-6-accessibility-fixes.md`](implementation-phase-6-accessibility-fixes.md) | Rencana perbaikan | Menetapkan perbaikan sepuluh temuan audit, test browser sintetis, dan verifikasi Fase 6. |
| [`implementation-g03-reporting-reconciliation.md`](implementation-g03-reporting-reconciliation.md) | Implementasi G03 | Mencatat rekonsiliasi laporan, verifikasi PostgreSQL, migration lokal G01/G02, seeder development, dan batas bukti. |
| [`implementation-g02-team-performance.md`](implementation-g02-team-performance.md) | Implementasi G02 | Mencatat rencana yang disetujui, kontrak target/closing, bukti tes, review, dan batas rollout database G02. |
| [`implementation-phase-1-access-shell.md`](implementation-phase-1-access-shell.md) | Rencana implementasi | Memecah fondasi role, matriks route, dan shell responsif Fase 1 menjadi siklus test-first. |
| [`implementation-phase-2-customer-slice.md`](implementation-phase-2-customer-slice.md) | Rencana implementasi | Merencanakan vertical slice Fase 2 (Customer, assignment, pipeline, aktivitas, follow-up, mobile). |
| [`ringkasan-untuk-supervisor.md`](ringkasan-untuk-supervisor.md) | Panduan | Menjelaskan produk dalam bahasa operasional yang mudah dipahami Supervisor. |
| [`adr/ADR-001-laravel-inertia-monolith.md`](adr/ADR-001-laravel-inertia-monolith.md) | ADR | Menetapkan satu aplikasi Laravel–Inertia dibandingkan SPA/API terpisah. |
| [`adr/ADR-002-postgresql.md`](adr/ADR-002-postgresql.md) | ADR | Menetapkan PostgreSQL sebagai database utama. |
| [`adr/ADR-003-responsive-web-platform.md`](adr/ADR-003-responsive-web-platform.md) | ADR | Menetapkan responsive web app tanpa native app, PWA, atau offline sync pada MVP. |

## Urutan pemeliharaan

1. Kebutuhan produk diubah di PRD.
2. Keputusan teknis mahal dibalik dicatat sebagai ADR baru.
3. Istilah baru ditambahkan ke knowledge tanpa menyalin requirement.
4. Memory diperbarui hanya untuk keadaan, bukti, dan handoff.
5. Manifest ini diperbarui setiap kali file agent ditambah atau dihapus.
