# Poin Sales Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Setiap DO terealisasi menghasilkan poin sesuai model mobilnya, setiap Sales punya kategori dengan riwayat, dan ada halaman grading bulanan (poin vs target kategori, capaian, pita).

**Architecture:** Poin model difoto ke baris DO di `stage_histories` lewat `TransactionSnapshots::capture`, sama seperti `area_snapshot`. Aturan kategori dan Fleet disimpan sebagai *rule set* per dealer dengan bulan mulai berlaku. Kategori Sales disimpan sebagai riwayat dengan bulan mulai berlaku. Service `SalesPoints::month()` merekap satu bulan memakai atribusi `TargetHistory` (satu deal per bulan Jakarta, `sales_id`/`team_id` pada deal, `visibleInReportsTo`), lalu menerapkan Fleet saat rekap.

**Tech Stack:** Laravel, Inertia, React, TypeScript, Pest, Playwright (`tests/Browser`), `vp check`.

**Spec:** [2026-11-30-poin-sales-design.md](../specs/2026-11-30-poin-sales-design.md)

## Global Constraints

- Branch `feat/sales-points` dari `origin/main` terbaru, dalam worktree. Stage file dengan path persis: `.claude/`, `docs/promo/`, `scripts/`, `skills-lock.json` bukan bagian pekerjaan ini.
- Conventional Commits, **tanpa** trailer `Co-Authored-By`. Test relevan lulus sebelum setiap commit.
- Bulan memakai Asia/Jakarta, format `'Y-m'`; batas bulan memakai `ReportingPeriod`.
- Nilai awal SK: target bulanan Trainee 20, Silver 30, Gold 45, Platinum 65; masa evaluasi 3/6/6/6 bulan; minimum evaluasi 60/150/225/360; Fleet 15 poin per unit untuk ≥3 DO satu `customer_id` dalam satu bulan. Mulai karier 2026-12-01.
- Rule set dan kategori awal berlaku mulai `2026-11`.
- Hanya role Sales yang dinilai. Kategori: `trainee`, `silver`, `gold`, `platinum`.
- Sales tanpa kategori di suatu bulan: target, persen, dan pita `null`, tampil "Belum ada kategori". Tidak pernah 0%.
- Pita: `null` (tanpa target), `'below'` (<100%), `'100'`, `'110'`, `'120'`. Target 0 → persen `null`.
- UI: teks bahasa Indonesia, angka `id-ID`, target sentuh ≥44px, kontrol punya nama aksesibel (UIX-05).
- Halaman Poin tidak memuat telepon, alamat, atau isi coaching (ANL-07).
- Migration di production dijalankan sebelum rilis, setelah `backup.sh`.

## Review Focus

1. DO dibatalkan lalu DO lagi di bulan yang sama dihitung sekali, dengan poin dari baris DO yang masih sah (Task 3).
2. DO pada 30 November 17.30 UTC masuk Desember Jakarta, termasuk untuk hitungan Fleet (Task 3).
3. Fleet melintasi tim: 2 DO customer X di tim A dan 1 DO di tim B. Supervisor tim A tetap melihat 15 poin per unit, walaupun DO tim B tidak terlihat olehnya (Task 3).
4. Deal yang `vehicle_model`-nya tidak ada di master (nama lama atau free text) tidak membuat DO gagal dan bernilai 0 (Task 2).
5. Admin mengubah rule set atau kategori dengan bulan mulai yang sudah lewat ditolak dengan pesan validasi, bukan error 500 (Task 4).

---

### Task 1: Skema, nilai awal SK, dan backfill

**Files:**
- Create: `database/migrations/2026_11_30_100000_create_sales_points.php`
- Create: `app/Enums/SalesCategory.php`
- Create: `app/Services/SalesPointRules.php`
- Create: `app/Models/SalesCategoryAssignment.php`
- Modify: `app/Services/TransactionMasters.php` (`initializeVehicles` mengisi `sales_points`)
- Modify: `app/Models/Dealer.php` (`booted` memanggil `SalesPointRules::initialize`)
- Test: `tests/Feature/SalesPoints/SalesPointSetupTest.php`

**Interfaces:**
- Produces:
  - Kolom `vehicle_models.sales_points` (unsigned small int, default 0).
  - Kolom `stage_histories.sales_points` (unsigned small int, nullable; hanya terisi di baris DO).
  - Kolom `dealers.sales_points_career_starts_on` (date, nullable).
  - Tabel `sales_point_rule_sets`: `id, dealer_id, effective_month (date, tgl 1), categories (json), fleet_points (int), fleet_min_units (int), created_by_id (nullable), timestamps`, unique `(dealer_id, effective_month)`.
  - Tabel `sales_category_assignments`: `id, dealer_id, user_id, category (string), effective_month (date, tgl 1), created_by_id (nullable), timestamps`, unique `(user_id, effective_month)`.
  - `enum SalesCategory: string { Trainee='trainee'; Silver='silver'; Gold='gold'; Platinum='platinum'; label(): string }`.
  - `SalesPointRules::SK_VEHICLE_POINTS: array<string,int>` (nama katalog → poin, sesuai tabel spec bagian 1).
  - `SalesPointRules::DEFAULT_CATEGORIES: array<string, array{monthly_target:int, evaluation_months:int, evaluation_minimum:int}>`.
  - `SalesPointRules::initialize(int $dealerId, string $effectiveMonth): void`, idempoten (tidak menimpa rule set yang sudah ada).
  - `SalesPointRules::for(int $dealerId, string $month): ?object`, rule set terakhir dengan `effective_month <= $month`. `categories` sudah di-decode menjadi array.
  - `SalesPointRules::backfillDoPoints(): void`, mengisi baris DO yang `sales_points`-nya `null` (dipanggil migration).
  - Model `SalesCategoryAssignment` (cast `category` → `SalesCategory`, `effective_month` → date), relasi `user()`.

- [ ] **Step 1: Tulis test gagal.**
  - `it('seeds SK rules and vehicle points for existing dealers')`: jalankan `SalesPointRules::initialize($dealer->id, '2026-11')` dan `TransactionMasters::initializeVehicles($dealer->id)`. Assert:
    - `for($dealer->id, '2026-11')->categories['silver']['monthly_target'] === 30`, `['platinum']['evaluation_minimum'] === 360`, `fleet_points === 15`, `fleet_min_units === 3`.
    - `for($dealer->id, '2026-10') === null`.
    - Poin model: Avanza 15, Fortuner 25, Hilux Rangga 15, Hilux Double Cab 20, Innova Zenix 15, Corolla Cross 15, Calya 10, Alphard 25, Veloz 0, Hiace 0.
  - `it('keeps admin-edited vehicle points when catalog initialization reruns')`: set Avanza 99, panggil `initializeVehicles` lagi, tetap 99.
  - `it('seeds rules for a newly created dealer')`: `Dealer::factory()->create()` → `for($id, now Jakarta 'Y-m')` tidak null.
  - `it('backfills realized DO points from the vehicle master')`: buat DO (pola `historyDo` di `tests/Feature/Reports/TargetHistoryTest.php`) dengan `vehicle_model` `'Fortuner'` dan satu dengan `'Model uji'`. Set `sales_points` baris DO-nya ke `null`, panggil `SalesPointRules::backfillDoPoints()`, lalu assert baris DO `sales_points` 25 dan 0. Baris non-DO tetap `null`. Panggil sekali lagi: nilainya tidak berubah.
- [ ] **Step 2:** `php artisan test tests/Feature/SalesPoints/SalesPointSetupTest.php` → FAIL.
- [ ] **Step 3: Implementasi.**
  - Migration `up`: tambah kolom dan tabel.
  - Untuk setiap dealer: `SalesPointRules::initialize($id, '2026-11')`, set `sales_points_career_starts_on = '2026-12-01'`, dan update `vehicle_models.sales_points` per nama `SK_VEHICLE_POINTS` (cocok `lower(name)`).
  - Backfill lewat `backfillDoPoints()`: `stage_histories.sales_points` untuk baris `to_stage = 'do'` dari `vehicle_models` dealer yang sama dengan `lower(name) = lower(deal.vehicle_model)`, default 0. Pakai `chunkById` seperti `2026_11_20_120000_create_dealer_pma_regions.php`.
  - `down` menghapus semuanya.
  - `initializeVehicles` mengisi `sales_points` dari `SK_VEHICLE_POINTS` hanya saat insert baris baru.
  - `Dealer::booted` memanggil `initialize($id, now('Asia/Jakarta')->format('Y-m'))`.
- [ ] **Step 4:** `php artisan test tests/Feature/SalesPoints tests/Feature/Admin/VehicleMasterTest.php tests/Feature/DevelopmentDemoSeederTest.php` → PASS.
- [ ] **Step 5: Commit** `feat(points): add sales point schema with SK defaults`

### Task 2: Foto poin saat DO dan poin di Master Kendaraan

**Files:**
- Modify: `app/Services/TransactionSnapshots.php` (`capture` menambah `'sales_points'`)
- Modify: `app/Services/TransactionMasters.php` (`validateVehicleModel`, `createVehicleModel`)
- Modify: `app/Http/Controllers/DealerSettingsController.php` (`vehicles`, `storeVehicleModel`, `updateVehicleModel` meneruskan `sales_points`)
- Modify: `resources/js/pages/dealer-settings/vehicles.tsx` (kolom dan input "Poin")
- Test: `tests/Feature/SalesPoints/DoPointSnapshotTest.php`, `tests/Feature/Admin/VehicleMasterTest.php`, selector di `tests/Browser/*` yang menyentuh halaman kendaraan bila ada

**Interfaces:**
- Consumes: kolom dari Task 1.
- Produces: `SalesPointRules::modelPoints(int $dealerId, ?string $vehicleModel): int`. Mencocokkan `lower(name)` di `vehicle_models` dealer itu, termasuk model nonaktif. Tidak ketemu → 0. Baris DO baru selalu punya `sales_points` non-null.

- [ ] **Step 1: Tulis test gagal.**
  - `it('stores the model points on the DO history row')`: deal Avanza dibawa ke DO lewat `DealTransaction::transitionTo(PipelineStage::Do, $actor, options: [...])` seperti test pipeline → baris DO `sales_points` 15.
  - `it('keeps the stored points after the vehicle master changes')`: lanjutan test di atas, ubah Avanza ke 40 → baris DO tetap 15.
  - `it('stores zero for a model missing from the master')`: `vehicle_model` `'Kijang Lama'` → DO berhasil, poin 0.
  - Di `VehicleMasterTest`: Admin PATCH `sales_points` 12 → tersimpan dan diaudit. Nilai `-1` dan `'abc'` → error validasi `sales_points`.
- [ ] **Step 2:** `php artisan test tests/Feature/SalesPoints/DoPointSnapshotTest.php tests/Feature/Admin/VehicleMasterTest.php` → FAIL.
- [ ] **Step 3: Implementasi.**
  - `capture` menambah `'sales_points' => SalesPointRules::modelPoints($deal->dealer_id, $deal->vehicle_model)`.
  - Validasi `'sales_points' => ['sometimes', 'integer', 'min:0', 'max:999']`.
  - Halaman: kolom "Poin" di tabel model dan input angka di form tambah/edit, dengan label "Poin penjualan".
- [ ] **Step 4:** `php artisan test tests/Feature/SalesPoints tests/Feature/Admin tests/Feature/Pipeline`, `pnpm run check`, dan browser test yang menyentuh Master Kendaraan → PASS.
- [ ] **Step 5: Commit** `feat(points): snapshot model points at DO and edit them in the vehicle master`

### Task 3: Rekap bulanan `SalesPoints::month`

**Files:**
- Create: `app/Services/SalesPoints.php`
- Test: `tests/Feature/SalesPoints/SalesPointsMonthTest.php`

**Interfaces:**
- Consumes: `StageHistory::realizedDo()`, `DealTransaction::visibleInReportsTo($actor)`, `Team::visibleTo($actor)`, `ReportingPeriod`, `SalesPointRules::for`, `SalesCategoryAssignment`.
- Produces: `SalesPoints::month(User $actor, string $month): array` dengan bentuk:

```
month: 'Y-m'; careerStartsOn: 'Y-m-d'|null; countsForCareer: bool   // month >= careerStartsOn
rows: list<Row>                       // urut nama
Row  = { user_id: int, name: string, is_active: bool,
         category: 'trainee'|'silver'|'gold'|'platinum'|null, category_label: string|null,
         units: int, points: int, target: int|null, percent: float|null,   // 1 desimal
         band: 'below'|'100'|'110'|'120'|null,
         deals: list<{ id: int, vehicle_model: string|null, done_on: 'Y-m-d', points: int, fleet: bool }> }
```

- Produces: `SalesPoints::band(?float $percent): ?string`.

Aturan:
- DO bulan itu: satu entri per deal (`unique` deal seperti `TargetHistory`), memakai baris DO terealisasi pertama di bulan itu. `points` = `sales_points ?? 0`.
- Fleet: hitung jumlah deal unik per `customer_id` di **seluruh dealer** dalam bulan itu, tanpa filter `visibleInReportsTo`. Kalau jumlahnya ≥ `fleet_min_units`, poin deal = `fleet_points`.
- Baris yang tampil:
  - Sales yang punya DO terlihat, ditambah Sales yang punya kategori berlaku bulan itu.
  - Supervisor: hanya Sales yang anggota aktif tim yang terlihat olehnya.
  - Branch Manager dan Admin: semua Sales dealer.
  - Sales: dirinya sendiri.
- Kategori = assignment terakhir dengan `effective_month <= month`. Target = `rules.categories[category].monthly_target`.

- [ ] **Step 1: Tulis test gagal** (`travelTo` 2026-12-10 Jakarta; helper seperti `TargetHistoryTest`).
  - `it('grades a sales against the category in force that month')`: Silver mulai 2026-11, Gold mulai 2026-12. Dua DO Avanza (15) di November → `points` 30, `target` 30, `percent` 100.0, `band` '100'. Desember tanpa DO → `points` 0, `target` 45, `band` 'below'.
  - `it('uses the rule set in force that month')`: rule set baru mulai 2026-12 dengan target Silver 35 → November tetap 30, Desember 35.
  - `it('shows no target for a sales without a category')`: DO tanpa kategori → `points` 15, `target`/`percent`/`band` null.
  - `it('applies fleet points across teams')`: customer X punya 2 DO tim A dan 1 DO tim B di Desember (Fortuner 25) → Supervisor tim A melihat 2 deal masing-masing 15 dengan `fleet` true, total 30. Dengan hanya 2 DO total → 25 per deal, `fleet` false.
  - `it('counts a re-done deal once per month')`: DO → dibatalkan → DO lagi di Desember → `units` 1.
  - `it('puts a DO at 30 November 17:30 UTC in December')`.
  - `it('matches target history units')`: untuk fixture yang sama, `units` per Sales sama dengan `realization_units` dari `TargetHistory::build` untuk Supervisor.
  - `it('limits rows by role')`: Sales hanya dirinya; Supervisor hanya timnya; Branch Manager semua, termasuk Sales nonaktif yang punya DO bulan itu.
  - `it('marks months before the career start')`: November → `countsForCareer` false; Desember → true.
  - `band`: 99.9 → 'below', 100 → '100', 119.9 → '110', 150 → '120', null → null.
- [ ] **Step 2:** `php artisan test tests/Feature/SalesPoints/SalesPointsMonthTest.php` → FAIL.
- [ ] **Step 3: Implementasi** `SalesPoints` dengan jumlah query tetap (DO bulan, DO dealer untuk Fleet, assignment, rule set, users). Pengelompokan di PHP seperti `TargetHistory`.
- [ ] **Step 4:** `php artisan test tests/Feature/SalesPoints tests/Feature/Reports/TargetHistoryTest.php` → PASS.
- [ ] **Step 5: Commit** `feat(points): monthly sales point recap with fleet rule`

### Task 4: Pengaturan Admin, kategori Sales, dan aturan

**Files:**
- Create: `app/Services/SalesPointSettings.php`
- Create: `app/Http/Controllers/SalesPointSettingsController.php`
- Create: `resources/js/pages/dealer-settings/sales-points.tsx`
- Modify: `routes/web.php` (grup `role:admin`)
- Modify: `resources/js/lib/navigation.ts` (anak `dealerSettings`: `{ title: 'Kategori & Poin Sales', href: '/dealer-settings/sales-points' }`)
- Test: `tests/Feature/SalesPoints/SalesPointSettingsTest.php`

**Interfaces:**
- Consumes: Task 1, `AuditRecorder::record`.
- Produces:
  - Route `GET dealer-settings/sales-points` (`dealer-settings.sales-points`). Props:
    - `rules`: rule set yang berlaku bulan berjalan.
    - `ruleHistory`: semua rule set, terbaru dulu.
    - `sales`: list `{ id, name, is_active, current: category|null, history: list<{ id, category, effective_month: 'Y-m', deletable: bool }> }`.
    - `currentMonth`.
  - `POST dealer-settings/sales-point-rules` → `SalesPointSettings::saveRules(User $actor, array $data): void`.
    - Data: `effective_month` 'Y-m', `categories.{trainee|silver|gold|platinum}.{monthly_target|evaluation_months|evaluation_minimum}` (integer, min 1 untuk masa evaluasi, min 0 lainnya), `fleet_points` (int ≥0), `fleet_min_units` (int ≥2).
    - Bulan mulai < bulan berjalan → error `effective_month`. Bulan yang sudah punya rule set → ditimpa (upsert). Diaudit `sales_points.rules_saved`.
  - `POST dealer-settings/sales-categories` → `assignCategory(User $actor, array $data): void`.
    - Data: `user_id` (Sales di dealer aktor), `category`, `effective_month`.
    - Assignment pertama Sales: bulan ≥ `2026-11`. Assignment berikutnya: bulan ≥ bulan berjalan. Bulan yang sama → ditimpa.
    - Diaudit `sales_points.category_assigned`.
  - `DELETE dealer-settings/sales-categories/{assignment}` → `deleteCategory(User $actor, int $id): void`.
    - Hanya bila `effective_month` > bulan berjalan, atau assignment itu satu-satunya milik Sales dan bulannya ≥ 2026-11. Selain itu error validasi.
    - Diaudit `sales_points.category_deleted`.
  - Semua write memakai `DB::transaction` dan kunci dealer seperti `TransactionMasters::lockDealer`.

- [ ] **Step 1: Tulis test gagal** (`travelTo` 2026-12-10).
  - Admin menetapkan Silver mulai 2026-11 untuk Sales baru → tersimpan.
  - Admin mengganti kategori yang sama mulai 2026-11 → error `effective_month`. Mulai 2026-12 → tersimpan.
  - Hapus assignment mulai 2027-01 → terhapus. Hapus assignment 2026-12 yang bukan satu-satunya → error.
  - Rule set mulai 2026-11 → error. Mulai 2026-12 dengan Silver 35 → `SalesPointRules::for(..., '2026-12')` memberi 35.
  - `user_id` milik Supervisor atau dealer lain → error validasi `user_id`.
  - Supervisor, Branch Manager, dan Sales GET/POST → 403.
  - Setiap write membuat satu baris `audit_logs` dengan aksi di atas.
- [ ] **Step 2:** `php artisan test tests/Feature/SalesPoints/SalesPointSettingsTest.php` → FAIL.
- [ ] **Step 3: Implementasi** service, controller, route, dan halaman.
  - Halaman memakai `DealerSettingsPage`.
  - Kartu "Aturan kategori" berisi tabel 4 kategori × 3 angka, Fleet, dan input bulan mulai (`MonthRangeFields`/input `month` yang sudah ada). Di bawahnya riwayat rule set.
  - Kartu "Kategori Sales" berisi tabel Sales dengan kategori saat ini, form ganti (kategori + bulan mulai), dan riwayat. Tombol hapus hanya ada untuk baris `deletable`.
- [ ] **Step 4:** `php artisan test tests/Feature/SalesPoints tests/Feature/Access` dan `pnpm run check` → PASS.
- [ ] **Step 5: Commit** `feat(points): admin settings for sales categories and point rules`

### Task 5: Halaman Poin Sales dan kartu Beranda

**Files:**
- Create: `app/Http/Controllers/SalesPointsController.php`
- Create: `resources/js/pages/sales-points/index.tsx`
- Modify: `routes/web.php` (`GET sales-points` → `sales-points.index`, semua role terautentikasi)
- Modify: `resources/js/lib/navigation.ts`:
  - NavKey `'sales-points'`.
  - Sales: item `{ title: 'Poin Saya', href: '/sales-points', icon: Medal }` setelah Transaksi.
  - Supervisor, Branch Manager, Admin: anak Analisis `{ title: 'Poin Sales', href: '/sales-points' }`. Tambahkan ke `shared.analytics.children`, sehingga `analyticsWithTargets` ikut mendapatkannya.
- Modify: `app/Http/Controllers/DashboardController.php` (`index`: prop `dashboard.salesPoints` untuk role Sales = baris dirinya dari `SalesPoints::month` bulan dashboard, selain itu `null`)
- Modify: `resources/js/pages/dashboard.tsx` (kartu kecil "Poin bulan ini")
- Test: `tests/Feature/SalesPoints/SalesPointsPageTest.php`, `tests/Browser/sales-points.js`

**Interfaces:**
- Consumes: `SalesPoints::month` (Task 3).
- Produces: Inertia `sales-points/index` dengan prop `report` (bentuk Task 3). Query `?month=Y-m`, default bulan berjalan Jakarta. Bulan > bulan berjalan → error validasi.

- [ ] **Step 1: Tulis test gagal.**
  - GET `/sales-points?month=2026-11` sebagai Supervisor → komponen `sales-points/index`, `report.rows` hanya Sales timnya.
  - Sebagai Sales → satu baris miliknya.
  - `?month=2027-01` → error validasi `month`.
  - Dashboard Sales memuat `dashboard.salesPoints.points`. Dashboard Supervisor memuat `dashboard.salesPoints` null.
- [ ] **Step 2:** `php artisan test tests/Feature/SalesPoints/SalesPointsPageTest.php` → FAIL.
- [ ] **Step 3: Implementasi.**
  - Halaman berisi pemilih bulan dan tabel kolom Sales, Kategori, Unit, Poin, Target, Capaian, Pita.
  - Pita tampil sebagai badge: "< 100%", "≥ 100%", "≥ 110%", "≥ 120%". Tanpa kategori tampil "Belum ada kategori".
  - Baris bisa dibuka (tombol dengan `aria-expanded`) untuk melihat rincian deal: model, tanggal DO, poin, dan label "Fleet".
  - Bulan sebelum `careerStartsOn` diberi catatan "Belum dihitung untuk karier".
  - Kartu Beranda: "Poin bulan ini X / target Y" dengan pita. Tanpa kategori: "X poin · Belum ada kategori".
- [ ] **Step 4:**
  - `php artisan test`, `pnpm run check`, `pnpm run build` → PASS.
  - `tests/Browser/sales-points.js`: buka sebagai Supervisor, buka satu baris, lihat label Fleet. Jalankan lewat `tests/Browser/run-isolated.ps1` (pause `public/hot`) → PASS.
  - Perbarui selector browser test navigasi lain yang terdampak item menu baru.
- [ ] **Step 5: Commit** `feat(points): sales points page and dashboard card`

### Task 6: Dokumen agent

**Files:**
- Modify:
  - `docs/agents/PRD.md`: bagian baru `7.11 Poin Sales (PNT)` dengan PNT-01 poin model difoto saat DO, PNT-02 Fleet, PNT-03 kategori dan riwayat, PNT-04 grading bulanan dan akses per role, PNT-05 tanggal mulai karier. Fase berikut (karier otomatis, rupiah insentif) masuk "Keputusan Terbuka".
  - `docs/agents/knowledge.md`: istilah poin, kategori, rule set, Fleet, pita.
  - `docs/agents/memory.md`
  - `docs/agents/README.md`: daftarkan spec dan plan ini.

- [ ] **Step 1:** Tulis perubahan dokumen. Satu requirement ID hanya hidup di PRD.
- [ ] **Step 2:** `php artisan test` → PASS (tidak ada kode berubah; memastikan branch hijau).
- [ ] **Step 3: Commit** `docs(points): record sales point requirements and terms`
