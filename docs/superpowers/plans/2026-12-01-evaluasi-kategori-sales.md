# Badge Kategori dan Evaluasi Kategori Sales Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Badge medali kategori untuk Sales dan atasan, progres masa evaluasi untuk Sales, dan rekomendasi naik/turun/keluar beserta rincian poin untuk Admin.

**Architecture:**
- Batas evaluasi SK disimpan di `sales_point_rule_sets.categories` yang sudah ada.
- Poin dan unit per Sales per bulan diambil dari satu rekap dealer-wide yang diekstrak dari `SalesPoints`.
- Service baru `SalesEvaluation` menyusun masa evaluasi dan rekomendasi saat request, lewat fungsi murni `evaluate()` yang diuji unit. Tidak ada tabel baru dan tidak ada job.
- Frontend memakai satu komponen `SalesCategoryBadge` di dashboard Sales, grafik kinerja, halaman Poin Sales, dan pengaturan Admin.

**Tech Stack:** Laravel, Inertia, React, TypeScript, Pest, Playwright (`tests/Browser`), `vp check`.

**Spec:** [2026-12-01-evaluasi-kategori-sales-design.md](../specs/2026-12-01-evaluasi-kategori-sales-design.md), lanjutan dari [2026-11-30-poin-sales-design.md](../specs/2026-11-30-poin-sales-design.md).

## Global Constraints

- **Branch dan commit**
  - Branch `feat/sales-category-evaluation` dari `origin/main` terbaru, dalam worktree. Worktree baru perlu `.env`, key, dan build (lihat memory).
  - Stage file dengan path persis: `.claude/`, `docs/promo/`, `scripts/`, `skills-lock.json` bukan bagian pekerjaan ini.
  - Spec dan plan ini ikut di-commit pada commit pertama.
  - Conventional Commits, **tanpa** trailer `Co-Authored-By`. Test relevan lulus sebelum setiap commit.
- **Bulan**
  - Asia/Jakarta, format `'Y-m'`.
  - Bulan mulai karier dari `dealers.sales_points_career_starts_on` (2026-12-01). Poin sebelum bulan itu tidak pernah masuk evaluasi.
  - "Bulan lengkap" = bulan < bulan Jakarta saat ini.
- **Nilai awal SK per kategori** (`trainee`/`silver`/`gold`/`platinum`):

  | Kunci | Trainee | Silver | Gold | Platinum |
  |---|---|---|---|---|
  | `monthly_target` | 20 | 30 | 45 | 65 |
  | `evaluation_months` | 3 | 6 | 6 | 6 |
  | `promote_minimum` | 60 | 181 | 271 | null |
  | `stay_minimum` | null | 160 | 225 | 360 |
  | `extended_minimum` | 80 | 160 | 225 | 360 |

  `evaluation_minimum` dihapus dari semua rule set.
- **Arah naik/turun:** Trainee → Silver → Gold → Platinum. Turun: Silver → Trainee, Gold → Silver, Platinum → Gold.
- **Masa evaluasi memakai rule set yang berlaku di bulan pertama masa itu.**
- **Sumber hitungan evaluasi**
  - Evaluasi memakai semua DO Sales di dealer, tanpa saringan visibilitas penonton.
  - Penjualan = unit DO, bukan poin.
- **Sistem tidak pernah mengubah kategori.** Hanya menampilkan rekomendasi.
- **UI**
  - Teks bahasa Indonesia, angka `id-ID`.
  - Target sentuh ≥ 44px. Badge selalu punya nama kategori, terlihat atau `sr-only`. Warna bukan satu-satunya pembeda.
  - Terbaca di tema terang dan gelap.
- **Migration di production** dijalankan sebelum rilis, setelah `backup.sh`.

## Review Focus

1. Kategori pertama mulai November 2026, tapi masa pertama harus mulai Desember 2026. Poin November tidak dihitung (Task 3).
2. Admin menetapkan kategori yang sama lagi dengan bulan mulai sesudah masa selesai. Masa baru mulai dari bulan itu, dan rekomendasi lama hilang dari daftar Admin (Task 3, Task 6).
3. Rule set yang tidak punya kategori tertentu atau tidak ada sama sekali (dealer lama tanpa rule set). Hasilnya evaluasi `null`, bukan error 500 (Task 3).
4. Sales yang pindah tim di tengah masa. Kolom Evaluasi untuk Supervisor baru sama dengan yang dilihat Admin (Task 4).
5. Bulan berjalan dengan 0 unit tidak memicu peringatan atau rekomendasi tanpa penjualan, karena bulannya belum lengkap (Task 3).

---

### Task 1: Batas evaluasi di aturan kategori

**Files:**
- Create: `database/migrations/2026_12_01_100000_add_evaluation_thresholds_to_sales_point_rules.php`
- Modify: `app/Services/SalesPointRules.php` (`DEFAULT_CATEGORIES`)
- Modify: `app/Services/SalesPointSettings.php` (`saveRules` validasi dan simpan)
- Modify: `resources/js/pages/dealer-settings/sales-points.tsx` (`FIELDS`, input kosong = null)
- Test: `tests/Feature/SalesPoints/SalesPointSetupTest.php`, `tests/Feature/SalesPoints/SalesPointSettingsTest.php`, `tests/Browser/sales-point-settings.js`

**Interfaces:**
- Produces: setiap entri `categories[<kategori>]` berbentuk `{monthly_target:int, evaluation_months:int, promote_minimum:?int, stay_minimum:?int, extended_minimum:int}`.

- [ ] **Step 1: Tulis test yang gagal**
  - `SalesPointSetupTest`: ubah assertion `evaluation_minimum` menjadi:
    - `platinum.stay_minimum === 360`
    - `platinum.promote_minimum === null`
    - `trainee.extended_minimum === 80`
    - `silver.promote_minimum === 181`
    - `array_key_exists('evaluation_minimum', ...)` false
  - Test migrasi `it('rewrites existing rule sets with SK thresholds')`:
    - Isi satu rule set lama berformat `evaluation_minimum` dengan `monthly_target` Silver 33.
    - Jalankan `up()` migrasi.
    - Silver harus `{monthly_target:33, evaluation_months:6, promote_minimum:181, stay_minimum:160, extended_minimum:160}`. `monthly_target` dan `evaluation_months` tidak tersentuh.
  - `SalesPointSettingsTest` `it('saves nullable evaluation thresholds')`:
    - POST `platinum.promote_minimum = null` dan `trainee.stay_minimum = null` tersimpan sebagai null.
    - `extended_minimum` kosong ditolak.
    - Nilai 1000 ditolak.
- [ ] **Step 2: Jalankan, pastikan gagal**
  - Run: `php artisan test tests/Feature/SalesPoints`
  - Expected: FAIL pada test baru.
- [ ] **Step 3: Implementasi**
  - Migrasi menulis ulang JSON setiap baris `sales_point_rule_sets`:
    - Buang `evaluation_minimum`.
    - Tambah tiga kunci baru dengan nilai SK.
    - Pertahankan kunci lain.
    - `down()` mengembalikan `evaluation_minimum` 60/150/225/360.
  - `saveRules`:
    - `promote_minimum` dan `stay_minimum` memakai `['present', 'nullable', 'integer', 'min:0', 'max:999']`.
    - `extended_minimum` memakai `required`, `integer`, `min:0`, `max:999`.
  - Label form:
    - `promote_minimum`: "Naik bila ≥"
    - `stay_minimum`: "Tetap bila ≥"
    - `extended_minimum`: "Setelah perpanjangan, turun bila <"
    - Input kosong dikirim sebagai `null`.
    - Grid menjadi 5 kolom di layar lebar, dan tetap reflow di layar sempit.
- [ ] **Step 4: Jalankan test PHP, `vp check`, lalu perbarui selector `tests/Browser/sales-point-settings.js` bila label berubah**
  - Expected: PASS.
- [ ] **Step 5: Commit** `feat(points): simpan batas evaluasi kategori SK` (sertakan spec dan plan ini).

---

### Task 2: Rekap poin bulanan dealer-wide

**Files:**
- Modify: `app/Services/SalesPoints.php`
- Test: `tests/Feature/SalesPoints/SalesPointsMonthTest.php`

**Interfaces:**
- Produces: `SalesPoints::dealerMonthly(int $dealerId, string $fromMonth, string $toMonth): array<int, array<string, array{units:int, points:int}>>`
  - Kunci luar: `sales_id`. Kunci dalam: bulan `'Y-m'`.
  - Hanya bulan yang punya DO yang muncul. Bulan yang tidak ada berarti 0 unit dan 0 poin.
  - Aturan Fleet per bulan dan atribusi persis sama dengan `month()`.
  - Paling banyak satu query DO dan satu query deal untuk seluruh rentang.

- [ ] **Step 1: Tulis test yang gagal**
  - `it('totals monthly points dealer-wide')`:
    - Dua Sales di tim berbeda, DO di Desember dan Januari, termasuk satu kasus Fleet (3 DO customer yang sama di bulan yang sama).
    - `dealerMonthly(dealer, '2026-12', '2027-01')` cocok dengan `units` dan `points` dari `month($admin, …)` per Sales per bulan.
  - `it('ignores the viewer team scope')`:
    - Sales pindah tim. Rekap tetap memuat DO dari tim lama.
- [ ] **Step 2: Jalankan** `php artisan test tests/Feature/SalesPoints/SalesPointsMonthTest.php`
  - Expected: FAIL, method belum ada.
- [ ] **Step 3: Implementasi**
  - Ekstrak query DO, deduplikasi per deal per bulan Jakarta, dan aturan Fleet dari `month()` ke helper privat yang dipakai keduanya.
  - `month()` tetap menerapkan `visibleInReportsTo` setelah helper.
  - Batas rentang memakai `ReportingPeriod`.
  - Fleet dihitung per bulan dengan rule set bulan itu.
- [ ] **Step 4: Jalankan seluruh `tests/Feature/SalesPoints`**
  - Expected: PASS. Test lama tidak berubah.
- [ ] **Step 5: Commit** `refactor(points): rekap poin bulanan dealer-wide`.

---

### Task 3: Service `SalesEvaluation`

**Files:**
- Create: `app/Services/SalesEvaluation.php`
- Test: `tests/Unit/SalesEvaluationTest.php` (fungsi murni), `tests/Feature/SalesPoints/SalesEvaluationTest.php` (pemuatan data)

**Interfaces:**
- Consumes: `SalesPoints::dealerMonthly`, `SalesPointRules::for`, model `SalesCategoryAssignment`.
- Produces:
  - `SalesEvaluation::evaluate(array $assignments, array $monthly, callable $rulesFor, string $careerStartMonth, string $asOfMonth, string $currentMonth): ?array`. Fungsi murni.
    - `$assignments`: `list<array{category:string, effective_month:'Y-m'}>`, urut naik.
    - `$monthly`: `array<'Y-m', array{units:int, points:int}>`.
    - `$rulesFor`: `fn(string $month): ?array`, berisi `categories` rule set yang berlaku.
  - `SalesEvaluation::forUsers(int $dealerId, array $userIds, string $asOfMonth): array<int, ?array>`.
  - `SalesEvaluation::pending(int $dealerId): list<array>`. Isinya Sales aktif ber-role Sales yang `latest_action` ≠ null, dengan `asOf` = bulan lengkap terakhir.
  - Bentuk hasil `evaluate` (null bila tidak ada kategori di `asOfMonth`, tidak ada rule set atau kategori di rule set, atau `asOfMonth` < bulan mulai karier):

    ```
    category, period: {start:'Y-m', end:'Y-m', month_index:int, length:int, extended:bool,
      status:'running'|'extension'|'ended', points:int,
      promote_minimum:?int, stay_minimum:?int, extended_minimum:int,
      months: list<{month:'Y-m', units:int, points:int}>},
    outcome: null|{action:'promote'|'stay'|'extend'|'demote'|'out', to:?string, reason:string},
    zero_sales: {months:int, warning:bool},
    latest_action: null|{action:'promote'|'demote'|'out', to:?string, reason:string, period_end:'Y-m'}
    ```

**Algoritma `evaluate`** (tidak bisa ditebak dari signature):
1. Kategori aktif = baris assignment terakhir dengan `effective_month` ≤ `asOf`. Mulai = max(`effective_month` baris itu, bulan mulai karier).
2. Susun masa dari Mulai. Untuk setiap masa:
   - Ambil rule `r` = `rulesFor(start)[kategori]`. Panjang = `r.evaluation_months`. Poin = jumlah `points` bulan-bulan masa itu.
   - Setelah bulan ke-panjang **lengkap**:
     - Poin ≥ `promote_minimum` (bila tidak null) → `promote` ke kategori berikutnya.
     - Selain itu, poin ≥ `stay_minimum` (bila tidak null) → `stay`.
     - Selain itu → `extend`, dan masa bertambah 1 bulan.
   - Setelah bulan perpanjangan lengkap:
     - Trainee: poin ≥ `extended_minimum` → `promote` Silver; di bawahnya → `out`.
     - Kategori lain: poin ≥ `extended_minimum` → `stay`; di bawahnya → `demote`.
     - Silver yang `demote`, padahal riwayat assignment punya pasangan berurutan silver → trainee, menjadi `out`.
   - Masa berikutnya mulai bulan sesudah akhir masa. Berhenti di masa yang memuat `asOf`.
3. `period.status`:
   - `ended` bila `asOf` adalah bulan terakhir masa dan sudah lengkap.
   - `extension` bila `asOf` adalah bulan perpanjangan.
   - Selain itu `running`.
   - `outcome` hanya terisi saat `ended`, atau saat `extend` diputuskan (bulan ke-panjang lengkap).
4. `zero_sales` hanya berlaku untuk Silver, Gold, dan Platinum.
   - Hitung bulan lengkap berturut-turut dengan `units = 0`, mundur dari `asOf` (atau bulan lengkap terakhir bila `asOf` belum lengkap), dibatasi oleh Mulai. Penghitungan melintasi batas masa.
   - `months ≥ 2` → `outcome = out` (reason "2 bulan berturut-turut tanpa penjualan"), menimpa outcome lain.
   - `warning = months === 1`.
5. `latest_action` = outcome `promote`, `demote`, atau `out` terakhir dari masa-masa yang sudah selesai sejak Mulai (termasuk aturan tanpa penjualan), dihitung sampai `asOf`. Assignment baru apa pun mengubah Mulai, jadi rekomendasi lama otomatis gugur.
6. `reason` berbahasa Indonesia, berisi angka dan batas. Contoh: "189 poin dalam 7 bulan ≥ 160: tetap Silver".

- [ ] **Step 1: Tulis test unit yang gagal.** Semua memakai rule SK, karier `2026-12`, `currentMonth` sesuai kasus:
  - `it('promotes a trainee at exactly 60')`: 3 bulan total 60 → `promote`, `to = silver`. Total 59 → `extend`.
  - `it('treats the silver gap as extension')`: 6 bulan total 150 → `extend`. 159 → `extend`.
  - `it('keeps silver from 160 to 180 and promotes from 181')`: 160 → `stay`. 180 → `stay`. 181 → `promote` gold.
  - `it('demotes silver after a failed extension')`: total 7 bulan 159 → `demote` trainee.
  - `it('sends silver out when it was demoted to trainee before')`: riwayat silver, trainee, silver; total 7 bulan 159 → `out`.
  - `it('only keeps silver after an extension even above the promote line')`: total 6 bulan 159, lalu bulan ke-7 +30 = 189 → `stay`.
  - `it('promotes a trainee who reaches 80 in the extension and sends out below')`: 80 → `promote` silver. 79 → `out`.
  - `it('starts the first period at the career start')`: assignment `2026-11`. Poin November 100 tidak dihitung. `period.start = '2026-12'`.
  - `it('keeps the rule set of the first period month')`: rule set baru di `2027-02` dengan `stay_minimum` Silver 200 tidak mengubah masa `2026-12..2027-05`.
  - `it('flags two complete months without a DO')`: Gold dengan Desember dan Januari 0 unit, as of Januari (lengkap) → `out`. Hanya Januari 0 → `warning true`. Bulan berjalan 0 unit tidak dihitung.
  - `it('shows the running period progress')`: as of bulan ke-2 → `status running`, `month_index 2`, `outcome null`.
  - `it('drops an old recommendation after a new assignment')`: masa berakhir `promote`, lalu assignment gold mulai bulan sesudahnya → `latest_action null`.
  - `it('returns null without a category or rule')`.
- [ ] **Step 2: Jalankan** `php artisan test tests/Unit/SalesEvaluationTest.php`
  - Expected: FAIL.
- [ ] **Step 3: Implementasikan `evaluate`** sesuai algoritma di atas.
- [ ] **Step 4: Tulis test feature untuk `forUsers` dan `pending`, lalu implementasikan**
  - `forUsers` memuat assignment semua user dalam satu query, `dealerMonthly` sekali dari Mulai terlama sampai `asOf`, dan rule set lewat `SalesPointRules::for` yang di-memo per bulan di dalam `forUsers` (array lokal).
  - `pending` hanya memuat Sales aktif. Sales nonaktif tidak muncul.
  - Test: hasil `forUsers` untuk Sales yang punya DO di tim lama sama untuk Admin dan untuk Supervisor tim baru.
- [ ] **Step 5: Jalankan** `php artisan test tests/Unit/SalesEvaluationTest.php tests/Feature/SalesPoints`
  - Expected: PASS.
- [ ] **Step 6: Commit** `feat(points): hitung masa evaluasi dan rekomendasi kategori`.

---

### Task 4: Badge medali dan kolom Evaluasi di halaman Poin Sales

**Files:**
- Create: `resources/js/components/sales-category-badge.tsx`
- Modify: `app/Services/SalesPoints.php` (`month()` menambah `evaluation` per baris)
- Modify: `resources/js/components/sales-point-band.tsx` (tipe `SalesPointRow.evaluation`)
- Modify: `resources/js/pages/sales-points/index.tsx`
- Test: `tests/Feature/SalesPoints/SalesPointsPageTest.php`, `tests/Browser/sales-points.js`

**Interfaces:**
- Consumes: `SalesEvaluation::forUsers`.
- Produces:
  - `SalesCategoryBadge({ category, label, iconOnly? }: { category: 'trainee'|'silver'|'gold'|'platinum'; label: string; iconOnly?: boolean })`.
    - Ikon `Medal` dari lucide dengan warna per kategori: abu-abu, perak, emas, biru muda keperakan. Warnanya terbaca di tema terang dan gelap.
    - `iconOnly` menampilkan label sebagai `sr-only` ditambah `title`.
  - Tipe TS `SalesEvaluation`, mencerminkan bentuk hasil Task 3, diekspor dari `sales-category-badge.tsx`.

- [ ] **Step 1: Tulis test yang gagal**
  - `SalesPointsPageTest`: baris Sales di props punya `evaluation.period.month_index` dan `evaluation.period.points` yang benar.
  - Sales tanpa kategori punya `evaluation === null`.
- [ ] **Step 2: Jalankan** `php artisan test tests/Feature/SalesPoints/SalesPointsPageTest.php`
  - Expected: FAIL.
- [ ] **Step 3: Implementasi**
  - `month()` memanggil `forUsers` sekali untuk semua baris, dengan `asOf = $month`.
  - Di tabel:
    - Teks kategori diganti badge.
    - Kolom baru **Evaluasi**, contoh "Bulan 2/6 · 62 poin · tetap ≥ 160". Saat `outcome` ada, tampilkan rekomendasi.
    - Rincian baris menampilkan poin per bulan masa itu, dengan catatan bahwa evaluasi menghitung semua DO Sales, termasuk dari tim lain.
- [ ] **Step 4: Validasi**
  - Jalankan test PHP dan `vp check`.
  - Perbarui `tests/Browser/sales-points.js`: payload `row()` mendapat `evaluation`, dan assertion menemukan badge lewat nama aksesibel "Gold".
  - Jalankan `pwsh tests/Browser/run-isolated.ps1` (jeda `public/hot` dulu).
  - Expected: PASS.
- [ ] **Step 5: Commit** `feat(points): badge medali dan kolom evaluasi di Poin Sales`.

---

### Task 5: Dashboard Sales dan grafik kinerja atasan

**Files:**
- Modify: `resources/js/pages/dashboard.tsx` (kartu "Poin bulan ini")
- Modify: `app/Services/TeamPerformance.php` (baris per Sales mendapat `category` dan `category_label`)
- Modify: `resources/js/components/team-performance.tsx` (`PerformanceRow.category?`, badge `iconOnly` di samping nama, di tampilan kartu dan tabel)
- Test: `tests/Feature/SalesPoints/SalesPointsPageTest.php` (dashboard), `tests/Feature/TeamPerformanceTest.php`, `tests/Browser/dashboard-layout.js` bila selector terdampak

**Interfaces:**
- Consumes: `SalesCategoryBadge`, `salesPoints.evaluation` (sudah ikut dari `month()` di Task 4).
- Produces: `PerformanceRow.category?: string | null`, `PerformanceRow.category_label?: string | null`. Hanya terisi di baris Sales, berupa kategori yang berlaku di bulan periode.

- [ ] **Step 1: Tulis test yang gagal**
  - `TeamPerformanceTest`: Supervisor melihat `category = 'gold'` di baris Sales yang punya kategori, dan `null` untuk yang tidak punya. Baris tim tidak punya kunci `category`.
  - Test dashboard: props `dashboard.salesPoints.evaluation.period.stay_minimum` sama dengan 160 untuk Sales Silver.
- [ ] **Step 2: Jalankan**
  - Expected: FAIL.
- [ ] **Step 3: Implementasi**
  - `TeamPerformance` mengambil kategori untuk semua `rowUsers` dalam satu query, dengan pola yang sama seperti di `SalesPoints::month`.
  - Kartu Sales di dashboard:
    - Badge.
    - Teks poin/target yang sudah ada.
    - Bilah progres masa evaluasi dengan penanda di `stay_minimum` dan `promote_minimum` (yang tidak null). Skala = max(`promote_minimum` ?? `stay_minimum` ?? `extended_minimum`, poin).
    - Teks sisa poin, contoh "Kurang 98 poin untuk tetap, 119 untuk naik ke Gold".
    - Peringatan "Bulan lalu tanpa penjualan. Satu bulan lagi tanpa penjualan = keluar." saat `zero_sales.warning`.
    - Bilah memakai `role="meter"` dengan `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, dan label.
- [ ] **Step 4: Validasi**
  - Jalankan test PHP, `vp check`, dan suite browser.
  - Expected: PASS.
- [ ] **Step 5: Commit** `feat(points): badge dan progres evaluasi di dashboard`.

---

### Task 6: Rekomendasi untuk Admin dan dokumen agent

**Files:**
- Modify: `app/Http/Controllers/SalesPointSettingsController.php` (`edit` menambah prop `recommendations`)
- Modify: `resources/js/pages/dealer-settings/sales-points.tsx` (bagian "Rekomendasi" di atas form penetapan kategori)
- Modify: `docs/agents/PRD.md`, `docs/agents/knowledge.md`, `docs/agents/memory.md`
- Test: `tests/Feature/SalesPoints/SalesPointSettingsTest.php`, `tests/Browser/sales-point-settings.js`

**Interfaces:**
- Consumes: `SalesEvaluation::pending`.
- Produces: prop `recommendations: list<{user_id, name, category, latest_action, period}>`.

- [ ] **Step 1: Tulis test yang gagal**
  - `it('lists pending recommendations for Admin')`: Silver dengan 6 bulan lengkap total 181 muncul dengan `promote` gold.
  - Setelah `assignCategory` gold mulai bulan berjalan, Sales itu tidak muncul lagi.
  - Sales nonaktif tidak muncul.
  - Rekomendasi `stay` tidak muncul.
- [ ] **Step 2: Jalankan**
  - Expected: FAIL.
- [ ] **Step 3: Implementasi**
  - Daftar menampilkan nama, badge, rekomendasi, `reason`, poin per bulan, dan riwayat kategori.
  - Tombol "Tetapkan" mengisi form penetapan kategori yang sudah ada: Sales, kategori tujuan (bila ada), dan bulan berjalan.
  - Rekomendasi `out` hanya teks, tanpa tombol.
  - Keadaan kosong: "Belum ada rekomendasi."
- [ ] **Step 4: Dokumen agent**
  - PRD: requirement ID baru untuk badge kategori, progres evaluasi, dan rekomendasi Admin.
  - `knowledge.md`: istilah "masa evaluasi", "perpanjangan", "rekomendasi kategori".
  - `memory.md`: keadaan terbaru, dengan tunjukan ke spec ini.
  - Pastikan manifest `docs/agents/README.md` tidak perlu entri baru.
- [ ] **Step 5: Validasi**
  - Jalankan seluruh `php artisan test`, `vp check`, `npm run test:frontend`, dan suite browser.
  - Expected: PASS.
- [ ] **Step 6: Commit** `feat(points): rekomendasi kategori untuk Admin`.
