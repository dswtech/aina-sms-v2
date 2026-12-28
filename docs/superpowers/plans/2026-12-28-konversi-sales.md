# Konversi Sales Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tab Konversi di Capaian Sales menampilkan konversi semua Sales per tahap dalam satu diagram garis dan satu tabel, dengan panduan membacanya.

**Architecture:** `StageAchievements::conversionBySales` menghitung jumlah per tahap dari kohort lead; `ReportController::stageAchievement` memilih laporan menurut `view`. Persentase, urutan, penandaan, dan gaya garis dihitung oleh helper murni di frontend; satu komponen baru menggambar diagram, tabel, dan panduan.

**Tech Stack:** Laravel, Pest, React/Inertia, TypeScript, SVG, node test runner, Playwright CLI.

**Spec:** [2026-12-28-konversi-sales-design.md](../specs/2026-12-28-konversi-sales-design.md)

## Global Constraints

- Kerjakan di branch `feat/sales-conversion` dari `origin/main` terbaru (minimal `1332821`), di worktree sendiri. Bawa spec, rencana ini, dan baris manifestnya ke branch itu.
- Tanpa package, migration, atau route baru. Tidak menulis ke database selain database test.
- Kohort menurut `deal_transactions.created_at`, batas bulan Asia/Jakarta (`ReportingPeriod`), dikelompokkan menurut `sales_id`, cakupan `visibleInReportsTo`.
- Ambang: tanda "Di bawah rata-rata" selisih ≥ 10 poin dan penyebut ≥ 5; "Data sedikit" bila lead < 5. Sales tanpa lead tidak diberi keterangan itu.
- Periode awal: Capaian bulan berjalan; Konversi 3 bulan termasuk bulan berjalan. Maksimal 24 bulan.
- Teks keterangan, panduan, dan keadaan kosong disalin persis dari spec.
- Tab Capaian dan tabel di Beranda tidak berubah.
- Commit Conventional Commits tanpa trailer Claude; stage file dengan path persis.
- Entri `config/releases.php` dan nomor versi manual dikerjakan di PR rilis, seperti rilis sebelumnya.

## Review Focus

1. Transaksi berstatus DO tanpa riwayat DO yang sah: terhitung sampai SPK, bukan DO, dan bukan "masih berjalan" (Task 1).
2. Lead dibuat 1 November 00.30 WIB (31 Oktober UTC): masuk November (Task 1).
3. Periode diganti sehingga Sales lama muncul: warna Sales lain tidak berubah dan yang disembunyikan tetap tersembunyi (Task 2 dan 3).
4. Semua nama disembunyikan: rata-rata dan tabel tetap tampil tanpa error (Task 3).
5. 25 Sales dengan nama panjang di layar 375px: halaman tidak bergeser ke samping (Task 3).

---

### Task 1: Perhitungan konversi dan parameter `view`

**Files:**
- Modify: `app/Services/StageAchievements.php`
- Modify: `app/Http/Controllers/ReportController.php` (`stageAchievement`)
- Test: `tests/Feature/StageAchievementsTest.php`, `tests/Feature/Reports/StageAchievementPageTest.php`

**Interfaces:**
- Consumes: `ReportingPeriod`, `StageHistory::realizedDo()`, `PipelineStage::openRank()`, `PipelineStage::isClosed()`.
- Produces: `StageAchievements::conversionBySales(User $actor, ReportingPeriod $window): array` dengan bentuk
  `{stages: list<string>, rows: list<{id: int, name: string, counts: array<string,int>, open: int}>, totals: array<string,int>}`.
  `counts` kumulatif: transaksi yang mencapai DO menambah kelima tahap.
- Produces: prop Inertia `view: 'achievement' | 'conversion'` dan `report` (ditambah `from`, `to`).

- [ ] **Step 1: Tulis test service yang gagal di `StageAchievementsTest.php`**

```php
function conversionDeal(array $f, string $createdAtUtc, string $current, array $history): DealTransaction
{
    $deal = achievementDeal($f, $current, $history);
    $deal->forceFill(['created_at' => $createdAtUtc])->save();

    return $deal;
}

it('counts each lead of the cohort up to the furthest stage it ever reached', function (string $current, array $history, array $counts, int $open) {
    $f = achievementFixture();
    conversionDeal($f, '2026-11-02 03:00:00', $current, $history);

    $result = app(StageAchievements::class)->conversionBySales($f['supervisor'], new ReportingPeriod('2026-11'));

    expect(array_values($result['rows'][0]['counts']))->toBe($counts)
        ->and($result['rows'][0]['open'])->toBe($open)
        ->and(array_values($result['totals']))->toBe($counts);
})->with([
    'still a lead' => ['lead', [['lead', '2026-11-02']], [1, 0, 0, 0, 0], 1],
    'DO after the period' => ['do', [['lead', '2026-11-02'], ['prospect', '2026-11-03'], ['hot_prospect', '2026-11-04'], ['spk', '2026-11-05'], ['do', '2026-12-06', ACHIEVEMENT_CHECKLIST]], [1, 1, 1, 1, 1], 0],
    'skipped stages' => ['do', [['lead', '2026-11-02'], ['do', '2026-11-04', ACHIEVEMENT_CHECKLIST]], [1, 1, 1, 1, 1], 0],
    'moved back' => ['prospect', [['lead', '2026-11-02'], ['spk', '2026-11-03'], ['prospect', '2026-11-04']], [1, 1, 1, 1, 0], 1],
    'lost after hot prospect' => ['lost', [['lead', '2026-11-02'], ['hot_prospect', '2026-11-03'], ['lost', '2026-11-04']], [1, 1, 1, 0, 0], 0],
    'no history' => ['hot_prospect', [], [1, 1, 1, 0, 0], 1],
    'DO without a valid DO row' => ['do', [], [1, 1, 1, 1, 0], 0],
]);

it('does not count a cancelled DO as a conversion', function () {
    $f = achievementFixture();
    $deal = conversionDeal($f, '2026-11-02 03:00:00', 'spk', [['lead', '2026-11-02'], ['spk', '2026-11-03'], ['do', '2026-11-04', ACHIEVEMENT_CHECKLIST]]);
    $done = StageHistory::query()->where('deal_transaction_id', $deal->id)->where('to_stage', 'do')->sole();
    StageHistory::create(['deal_transaction_id' => $deal->id, 'from_stage' => 'do', 'to_stage' => 'spk', 'actor_id' => $f['sales']->id,
        'reverses_stage_history_id' => $done->id, 'created_at' => '2026-11-05 03:00:00']);

    $row = app(StageAchievements::class)->conversionBySales($f['supervisor'], new ReportingPeriod('2026-11'))['rows'][0];

    expect($row['counts']['spk'])->toBe(1)->and($row['counts']['do'])->toBe(0)->and($row['open'])->toBe(1);
});

it('puts a lead in the Jakarta month it was created', function () {
    $f = achievementFixture();
    conversionDeal($f, '2026-10-31 17:30:00', 'lead', []); // 1 Nov 00:30 WIB
    conversionDeal($f, '2026-11-30 17:00:00', 'lead', []); // 1 Dec 00:00 WIB

    expect(app(StageAchievements::class)->conversionBySales($f['supervisor'], new ReportingPeriod('2026-11'))['totals']['lead'])->toBe(1);
});

it('scopes conversion rows like the achievement rows', function () {
    $f = achievementFixture();
    $other = achievementFixture();
    conversionDeal($other, '2026-11-02 03:00:00', 'lead', []);
    $service = app(StageAchievements::class);
    $window = new ReportingPeriod('2026-11');

    foreach ([$f['supervisor'], $other['supervisor'], User::factory()->branchManager()->create(['dealer_id' => $f['dealer']->id])] as $actor) {
        expect(array_column($service->conversionBySales($actor, $window)['rows'], 'id'))
            ->toBe(array_column($service->bySales($actor, $window)['rows'], 'id'));
    }
    expect($service->conversionBySales($f['supervisor'], $window)['totals']['lead'])->toBe(0);
});

it('reconciles lead and DO totals with the acquisition analysis', function () {
    $f = achievementFixture();
    conversionDeal($f, '2026-11-02 03:00:00', 'lead', []);
    conversionDeal($f, '2026-11-03 03:00:00', 'do', [['do', '2026-12-04', ACHIEVEMENT_CHECKLIST]]);
    conversionDeal($f, '2026-11-04 03:00:00', 'do', []);

    $totals = app(StageAchievements::class)->conversionBySales($f['supervisor'], new ReportingPeriod('2026-11'))['totals'];
    $sources = collect($this->actingAs($f['supervisor'])->get('/analytics?period=2026-11&mode=acquisition')->viewData('page')['props']['analytics']['sources']);

    expect($totals['lead'])->toBe(3)->toBe($sources->sum('total'))
        ->and($totals['do'])->toBe(1)->toBe($sources->sum('do'));
});
```

- [ ] **Step 2: Tulis test halaman yang gagal di `StageAchievementPageTest.php`**

```php
it('opens each view on its own default period', function () {
    $this->travelTo('2026-12-28 05:00:00');
    $this->actingAs(User::factory()->supervisor()->create());

    $this->get('/analytics/stage-achievement')->assertInertia(fn (Assert $page) => $page
        ->where('view', 'achievement')->where('report.from', '2026-12')->where('report.to', '2026-12'));
    $this->get('/analytics/stage-achievement?view=conversion')->assertInertia(fn (Assert $page) => $page
        ->where('view', 'conversion')->where('report.from', '2026-10')->where('report.to', '2026-12')->where('report.totals.lead', 0));
    $this->get('/analytics/stage-achievement?view=conversion&from=2026-11&to=2026-11')->assertInertia(fn (Assert $page) => $page
        ->where('report.from', '2026-11')->where('report.to', '2026-11'));
});

it('guards the conversion view', function () {
    $this->actingAs(User::factory()->sales()->create())->get('/analytics/stage-achievement?view=conversion')->assertForbidden();
    $this->actingAs(User::factory()->admin()->create());
    $this->get('/analytics/stage-achievement?view=bogus')->assertSessionHasErrors('view');
    $this->get('/analytics/stage-achievement?view=conversion&from=2025-01&to=2027-01')->assertSessionHasErrors('to');
});
```

- [ ] **Step 3: Jalankan test, pastikan gagal**

Run: `php artisan test tests/Feature/StageAchievementsTest.php tests/Feature/Reports/StageAchievementPageTest.php`
Expected: FAIL, `conversionBySales` belum ada dan prop `view` tidak ditemukan. Test lama tetap lulus.

- [ ] **Step 4: Implementasikan `conversionBySales`**

Ambil transaksi kohort dengan kolom `sales_id`, `current_stage`, dan `withExists` per tahap Prospect sampai DO: `whereNull('reverses_stage_history_id')` dengan `to_stage`, dan `realizedDo` untuk DO, sama seperti cabang Akuisisi di `AnalyticsController::buildAnalytics`. Tahap tertinggi adalah yang terbesar antara riwayat dan tahap saat ini. Tahap saat ini `do` tanpa riwayat sah dihitung SPK; `lost` tidak menambah apa pun. Pindahkan query daftar Sales dari `bySales` ke satu method privat yang dipakai keduanya; hasil `bySales` tidak berubah.

- [ ] **Step 5: Ubah `stageAchievement`**

Validasi `view` dengan `['nullable', Rule::in(['achievement', 'conversion'])]`, bawaan `achievement`. Panggil `range($request, 2)` untuk konversi dan `range($request)` untuk capaian, lalu hitung hanya laporan yang dibuka.

- [ ] **Step 6: Jalankan test, pastikan lulus**

Run: `php artisan test tests/Feature/StageAchievementsTest.php tests/Feature/Reports/StageAchievementPageTest.php tests/Feature/AnalyticsTest.php`
Expected: PASS. Lalu `composer lint:check` dan `composer types:check` tanpa error.

- [ ] **Step 7: Commit**

```bash
git add app/Services/StageAchievements.php app/Http/Controllers/ReportController.php tests/Feature/StageAchievementsTest.php tests/Feature/Reports/StageAchievementPageTest.php
git commit -m "feat(analytics): calculate stage conversion per sales"
```

### Task 2: Helper persentase, tanda, dan gaya garis

**Files:**
- Create: `resources/js/lib/stage-conversion.ts`
- Test: `tests/Frontend/stage-conversion.test.mjs`

**Interfaces:**
- Consumes: bentuk `report` dari Task 1.
- Produces:

```ts
export type ConversionReport = {
    stages: string[];
    rows: { id: number; name: string; counts: Record<string, number>; open: number }[];
    totals: Record<string, number>;
};
export type ConversionRow = ConversionReport['rows'][number] & {
    steps: { stage: string; count: number; base: number; percent: number | null }[]; // Prospect sampai DO
    overall: number | null; // DO dari lead
    weakStage: string | null;
    fewLeads: boolean;
};
export function percentOf(count: number, base: number): number | null; // count * 100 / base, tanpa pembulatan
export function conversionRows(report: ConversionReport): ConversionRow[]; // overall tertinggi dulu, lalu nama; tanpa lead di akhir
export function mergeLineOrder(order: number[], ids: number[]): number[]; // id lama tetap di posisinya, id baru di belakang
export function lineStyle(index: number): { color: string; dash: string | undefined };
```

- [ ] **Step 1: Tulis test yang gagal**

```js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conversionRows, lineStyle, mergeLineOrder, percentOf } from '../../resources/js/lib/stage-conversion.ts';

const stages = ['lead', 'prospect', 'hot_prospect', 'spk', 'do'];
const counts = (...n) => Object.fromEntries(stages.map((s, i) => [s, n[i]]));
const row = (id, name, ...n) => ({ id, name, counts: counts(...n), open: 0 });
const report = (rows, totals) => ({ stages, rows, totals: counts(...totals) });

test('percentages keep an empty base apart from zero', () => {
    assert.equal(percentOf(12, 40), 30);
    assert.equal(percentOf(0, 5), 0);
    assert.equal(percentOf(0, 0), null);
});

test('steps use the previous stage and rows sort by lead to DO', () => {
    const rows = conversionRows(report(
        [row(1, 'Zed', 0, 0, 0, 0, 0), row(2, 'Budi', 10, 5, 4, 2, 1), row(3, 'Andi', 40, 32, 20, 14, 12)],
        [50, 37, 24, 16, 13],
    ));
    assert.deepEqual(rows.map((r) => r.name), ['Andi', 'Budi', 'Zed']);
    assert.deepEqual(rows[0].steps.map((s) => s.percent), [80, 62.5, 70, 12 * 100 / 14]);
    assert.equal(rows[0].overall, 30);
    assert.equal(rows[2].overall, null);
    assert.deepEqual(rows[2].steps.map((s) => s.percent), [null, null, null, null]);
});

test('only the largest gap of at least 10 points on at least 5 deals is marked', () => {
    const weak = (own, totals) => conversionRows(report([row(1, 'A', ...own)], totals))[0].weakStage;
    assert.equal(weak([10, 7, 3, 3, 3], [100, 80, 64, 50, 40]), 'hot_prospect');
    assert.equal(weak([10, 7, 7, 7, 7], [100, 80, 64, 50, 40]), 'prospect'); // tepat 10 poin
    assert.equal(weak([100, 71, 71, 71, 71], [1000, 800, 640, 500, 400]), null); // 9 poin
    assert.equal(weak([4, 0, 0, 0, 0], [100, 80, 64, 50, 40]), null);
});

test('few leads are flagged, no leads are not', () => {
    const few = (n) => conversionRows(report([row(1, 'A', n, 0, 0, 0, 0)], [n, 0, 0, 0, 0]))[0].fewLeads;
    assert.deepEqual([0, 1, 4, 5].map(few), [false, true, true, false]);
});

test('line styles stay with their Sales and repeat colours with another pattern', () => {
    assert.deepEqual(mergeLineOrder([7, 9], [3, 9]), [7, 9, 3]);
    assert.equal(lineStyle(8).color, lineStyle(0).color);
    assert.equal(new Set(Array.from({ length: 24 }, (_, i) => JSON.stringify(lineStyle(i)))).size, 24);
});
```

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `node --experimental-strip-types --test tests/Frontend/stage-conversion.test.mjs`
Expected: FAIL, modul belum ada.

- [ ] **Step 3: Implementasikan helper**

Warna `var(--sales-line-1)` sampai `var(--sales-line-8)`. Pola: 8 pertama tanpa putus, 8 berikutnya `2 4`, 8 berikutnya `10 3 2 3`, lalu berulang dari awal dengan komentar `shortcut:`. Pola `7 5` dipakai garis rata-rata.

- [ ] **Step 4: Jalankan, pastikan lulus**

Run: `pnpm run test:frontend`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add resources/js/lib/stage-conversion.ts tests/Frontend/stage-conversion.test.mjs
git commit -m "feat(analytics): add conversion percentages and line styles"
```

### Task 3: Tab, diagram, tabel, panduan, dan dokumen

**Files:**
- Create: `resources/js/components/stage-conversion.tsx`
- Modify: `resources/js/pages/analytics/stage-achievement.tsx`, `resources/css/app.css`
- Create: `tests/Browser/stage-conversion.js`; Modify: `tests/Browser/run-isolated.ps1` (tambahkan ke daftar skrip)
- Modify: `docs/agents/PRD.md` (DSH-02), `docs/agents/README.md`, `docs/agents/memory.md`, `DESIGN.md`, `public/manual/supervisor.html` (bagian Capaian Sales)

**Interfaces:**
- Consumes: semua export Task 2, prop `view` dan `report` dari Task 1, `stageLabel` dari `team-performance.tsx`.
- Produces: `StageConversion({ report }: { report: ConversionReport })`.

- [ ] **Step 1: Tulis `tests/Browser/stage-conversion.js` yang gagal**

Ikuti `sales-points.js`: dokumen Inertia sintetis, semua write diblokir, `pageerror` dikumpulkan. Fixture 25 Sales, salah satunya bernama "Raden Muhammad Kurniawan Adiwijaya Kusumanegara", satu tanpa lead, dan satu dengan 2 lead. Assertion:

1. Tab `Capaian` ke `Konversi`, dengan klik dan dengan ArrowRight, meminta `?view=conversion` tanpa `from`/`to` bila URL belum memuatnya; dengan `from`/`to` di URL, keduanya terbawa. Fokus tetap di tab aktif dan isian bulan mengikuti `report` baru.
2. Diagram memuat 24 elemen `[data-sales-line]` dan satu `[data-average-line]`.
3. Klik tombol nama mengubah `aria-pressed` menjadi `false` dan mengurangi garis menjadi 23; tabel tetap 25 baris Sales.
4. "Sembunyikan semua" menyisakan 0 garis Sales dan 1 garis rata-rata. "Tampilkan semua" mengembalikan 24.
5. Setelah satu nama disembunyikan, ganti periode dengan respons yang menambah satu Sales di urutan pertama: nama itu tetap tersembunyi dan `stroke` Sales lain tidak berubah.
6. `<title>` titik berbunyi `Andi · DO: 30% (12 dari 40 lead)`.
7. Tautan "Cara membaca halaman ini" membuka `<details>` panduan dan memfokuskan `summary`-nya.
8. "Data sedikit" dan "Di bawah rata-rata" tampil sebagai teks.
9. Laporan tanpa lead menampilkan "Belum ada lead pada periode ini." tanpa SVG diagram.
10. Pada 375px dan 1280px, mode terang dan gelap (`localStorage.appearance`): `document.documentElement.scrollWidth <= innerWidth`, dan tombol nama setinggi minimal 44px di 375px.

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `pnpm run build`, lalu `pwsh -NoProfile -File tests/Browser/run-isolated.ps1`
Expected: FAIL di `stage-conversion.js`, tab `Konversi` tidak ditemukan. Bila `public/hot` ada karena dev server berjalan, hentikan sementara sesuai kebiasaan suite ini.

- [ ] **Step 3: Tambahkan warna di `resources/css/app.css`**

Sudah lulus validator palet pada warna kartu terang dan gelap. Kontras empat warna terang di bawah 3:1, sehingga nama dan tabel wajib tetap ada.

| Token | Terang | Gelap |
|---|---|---|
| `--sales-line-1` | `#257de0` | `#338ced` |
| `--sales-line-2` | `#f47230` | `#e76624` |
| `--sales-line-3` | `#00b894` | `#00a888` |
| `--sales-line-4` | `#f2a600` | `#d28e05` |
| `--sales-line-5` | `#ee7fac` | `#e24d8b` |
| `--sales-line-6` | `#008a17` | `#0aac23` |
| `--sales-line-7` | `#6a4ce2` | `#9887ef` |
| `--sales-line-8` | `#ec4647` | `#eb6263` |

- [ ] **Step 4: Tambahkan tab di halaman**

Pola dan kelas tab sama dengan `analytics/index.tsx` (`role="tablist"`, panah, Home/End). Pindah tab memakai `router.get` dengan `preserveState: true`; `from`/`to` diambil dari query URL, bukan dari isian yang mungkin belum valid. Setelah berhasil, isian bulan disamakan dengan `report`. Ganti periode mempertahankan `view`. Ringkasan filter pada Konversi: `Lead dibuat: <rentang>`. Deskripsi halaman pada Konversi memakai keterangan dari spec.

- [ ] **Step 5: Buat `StageConversion`**

- Simpan id yang **disembunyikan**, bukan yang tampil, dan urutan garis lewat `mergeLineOrder` dari semua baris yang diurutkan menurut id.
- Diagram: sumbu 0–100% dengan garis bantu 25%, garis 2px, titik dengan area sentuh lebih besar, dan rata-rata `var(--foreground)` pola `7 5`. SVG `role="img"` dengan `aria-label` yang menunjuk tabel. Bila lebar kurang, diagram bergeser di dalam wadahnya sendiri, seperti `target-trend-chart.tsx`.
- Hover atau fokus pada nama maupun garis menebalkan garis itu menjadi 3.5px, memudarkan yang lain, dan menampilkan namanya di ujung garis.
- Tombol nama memuat contoh garis (warna dan pola) dan nama; nama panjang boleh terpotong dengan `title`.
- Tabel dan kartu ponsel mengikuti `StageAchievementTable`, dengan baris terakhir "Rata-rata". Persentase dibulatkan ke bilangan bulat saat tampil; kolom terakhir "Masih berjalan".
- Panduan memakai pola `<details>` dari `dashboard.tsx` di bawah tabel, tertutup saat awal, dengan tujuh paragraf persis dari spec.

- [ ] **Step 6: Jalankan pemeriksaan sampai lulus**

Run: `pnpm run check`, `pnpm run types:check`, `pnpm run test:frontend`, `pnpm run build`, `pwsh -NoProfile -File tests/Browser/run-isolated.ps1`
Expected: semua lulus. Buka juga halaman pada 375px dan 1280px, terang dan gelap, dan periksa label yang bertumpuk.

- [ ] **Step 7: Perbarui dokumen**

- PRD DSH-02: tambahkan "Tab Konversi di Capaian Sales membandingkan konversi per tahap setiap Sales dari kohort lead (ANL-05)."
- Manual Supervisor, bagian Capaian Sales: jelaskan kedua tab, show/hide, arti kedua tanda, dan mengapa angkanya berbeda.
- `DESIGN.md`: token `--sales-line-*`, tiga pola garis, dan garis rata-rata `7 5`.
- Manifest: daftarkan rencana ini. `memory.md`: branch, bukti test, dan sisa pekerjaan rilis.

- [ ] **Step 8: Jalankan suite penuh dan commit**

Run: `composer test`
Expected: PASS.

```bash
git add resources/js/components/stage-conversion.tsx resources/js/pages/analytics/stage-achievement.tsx resources/css/app.css tests/Browser/stage-conversion.js tests/Browser/run-isolated.ps1 docs/agents/PRD.md docs/agents/README.md docs/agents/memory.md DESIGN.md public/manual/supervisor.html docs/superpowers/specs/2026-12-28-konversi-sales-design.md docs/superpowers/plans/2026-12-28-konversi-sales.md
git commit -m "feat(analytics): compare sales conversion in one chart"
```
