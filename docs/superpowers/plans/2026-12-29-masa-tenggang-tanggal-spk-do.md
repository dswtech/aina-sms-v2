# Masa Tenggang Tanggal SPK dan DO: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tanggal SPK dan DO bulan sebelumnya dapat diisi, dikoreksi, dan dibatalkan sampai tanggal 5; rekomendasi kategori menunggu tanggal 6.

**Architecture:** Satu fungsi di `ReportingPeriod` menentukan awal bulan paling lama yang masih terbuka. Pencatatan, koreksi, izin, dan evaluasi kategori memakainya sebagai pengganti "bulan berjalan". Form sudah membaca batas dari server, jadi kode React tidak berubah.

**Tech Stack:** Laravel 13, Pest, Carbon.

**Spec:** [2026-12-29-masa-tenggang-tanggal-spk-do-design.md](../specs/2026-12-29-masa-tenggang-tanggal-spk-do-design.md)

## Global Constraints

- Tanggal 1–5 sampai 23.59 Asia/Jakarta batas awalnya tanggal 1 bulan sebelumnya; mulai tanggal 6 tanggal 1 bulan berjalan. Timestamp tetap UTC.
- Tanpa migration, package, atau pengaturan baru. UI berbahasa Indonesia.
- `DealTransactionPolicy::correctDo` dan `delete` tidak berubah. Hak akses tidak berubah.
- Satu branch `feat/previous-month-grace`, satu PR di akhir. Commit tanpa trailer Claude.

## Review Focus

- DO bertanggal 1 Januari karena isian bawaan tidak diganti: tanggal 3 dapat dikoreksi ke 31 Desember dan terhitung Desember (Task 1).
- Form dibuka tanggal 5 dan disimpan tanggal 6: ditolak, tidak ada yang berubah (Task 1).
- DO Desember dibatalkan 4 Januari lalu dicatat ulang 31 Desember: tetap satu unit Desember, nol Januari (Task 1).
- SPK November dengan DO Desember pada 3 Januari: SPK tetap terkunci, DO dapat digeser (Task 1).
- Rekomendasi lama yang belum ditindak tidak hilang selama tanggal 1–5 (Task 2).

---

### Task 1: Batas tanggal, koreksi, dan pembatalan

**Files:**
- Modify: `app/Support/ReportingPeriod.php`, `app/Models/DealTransaction.php` (`stageDateLimits`), `app/Services/StageDateCorrection.php` (`earliest`, `isOpen`, pesan di `changedDate`, docblock), `app/Policies/DealTransactionPolicy.php` (`cancelDo`, `correctSpkDate`)
- Test: `tests/Feature/Pipeline/StageEventDateTest.php`, `StageDateCorrectionTest.php`, `DoWorkflowTest.php`

**Interfaces:**
- Produces: `ReportingPeriod::earliestOpen(): CarbonImmutable`, pukul 00.00 Asia/Jakarta pada tanggal 1 bulan terbuka paling lama.

- [ ] **Step 1: Tulis test yang gagal**

`StageEventDateTest`: ganti "never reaches the previous month" dengan dua test.

```php
it('reaches the previous month through the fifth', function (string $now) {
    $this->travelTo(CarbonImmutable::parse($now, 'Asia/Jakarta'));
    moveStage('spk', '2026-12-31')->assertRedirect();
    moveStage('do', '2026-12-31')->assertRedirect();
    $months = app(SalesPoints::class)->dealerMonthly($this->dealer->id, '2026-12', '2027-01')[$this->sales->id];
    expect($months['2026-12']['units'])->toBe(1)->and($months['2027-01']['units'] ?? 0)->toBe(0);
})->with(['2027-01-01 00:05', '2027-01-05 23:59']);

it('locks the previous month from the sixth', function () {
    $this->travelTo(CarbonImmutable::parse('2027-01-06 00:00', 'Asia/Jakarta'));
    moveStage('spk', '2026-12-31')->assertUnprocessable()
        ->assertJsonValidationErrors(['stage_date' => 'Tanggal SPK di luar batas. Paling awal 1 Jan 2027.']);
    expect($this->deal->fresh()->current_stage)->toBe(PipelineStage::HotProspect);
});
```

Tambah juga: tahap Hot Prospect November, input 3 Januari, `stageDateLimits()['min']` = `2026-12-01`.

`StageDateCorrectionTest`:
- "locks the dates of the previous month…": pindah waktu ke `2027-01-06 00:00`; pesan yang diharapkan `bulan yang sudah terkunci`. `date_correction.spk` dan `.do` tetap `null`.
- "leaves an SPK of the previous month alone…": pindah waktu ke `2027-01-06 10:00`.
- Baru "moves a DO dated on the first back into the previous month": SPK `2026-12-30 10:00`, DO dicatat `2027-01-01 09:00`; pada `2027-01-03` `date_correction.min` = `2026-12-07`, `correctDates(['do_date' => '2026-12-31'])` berhasil, unit Desember 1 dan Januari 0.
- Baru "keeps an SPK two months back locked during the grace period": deal dan SPK dipindah ke November lewat `created_at`, DO `2026-12-20`; pada `2027-01-03` `spk_date` 2 Desember ditolak dengan `bulan yang sudah terkunci`, `do_date` 21 Desember berhasil.

`DoWorkflowTest`: test "lets Admin cancel a DO only in the Jakarta month it was recorded" menjadi "lets Admin cancel a DO through the fifth of the next month": DO `2026-10-31 23:59`; `cancelDo` true pada `2026-11-05 23:59`, false dan POST 403 pada `2026-11-06 00:00`. Tambah di `StageEventDateTest`: DO 30 Desember, dibatalkan Admin 4 Januari, dicatat ulang `2026-12-31`: Desember 1 unit, Januari 0.

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `php artisan test tests/Feature/Pipeline`
Expected: test baru gagal karena bulan sebelumnya masih ditolak.

- [ ] **Step 3: Implementasi**

`ReportingPeriod`:

```php
/** Start of the oldest Jakarta month whose SPK and DO dates may still change: last month stays open through the 5th. */
public static function earliestOpen(): CarbonImmutable
{
    return CarbonImmutable::now('Asia/Jakarta')->subDays(5)->startOfMonth();
}
```

- `stageDateLimits`: `$since->max(ReportingPeriod::earliestOpen())`.
- `StageDateCorrection::earliest`: ganti `now(...)->format('Y-m-01')` dengan `earliestOpen()->toDateString()`. `isOpen`: `created_at >= earliestOpen()`. Pesan terkunci: `Tanggal {$stage} di bulan yang sudah terkunci tidak dapat diubah.`
- `cancelDo` dan `correctSpkDate`: kejadian ada dan `created_at >= earliestOpen()`; tanpa kejadian tetap ditolak.

- [ ] **Step 4: Jalankan sampai lulus**

Run: `php artisan test tests/Feature/Pipeline`
Expected: semua lulus.

- [ ] **Step 5: Commit** `feat(pipeline): keep last month's SPK and DO dates open through the 5th`

### Task 2: Evaluasi kategori menunggu tanggal 6

**Files:**
- Modify: `app/Services/SalesEvaluation.php` (`forUsers`, `$current`)
- Test: `tests/Feature/SalesPoints/SalesEvaluationTest.php`, `tests/Feature/Notifications/NotifySalesRecommendationsTest.php`

**Interfaces:**
- Consumes: `ReportingPeriod::earliestOpen()`.
- `evaluate()` dan `pending()` tidak berubah; `pending()` dipakai notifikasi, halaman Admin, "Tetapkan", dan "Setujui semua", jadi semuanya ikut.

- [ ] **Step 1: Tulis test yang gagal**

`SalesEvaluationTest`:
- "waits for the sixth and includes a late DO": Silver sejak `2026-12`, `evalDos([30, 30, 30, 30, 30])`. Pada `2027-06-05 23:59` `pending` kosong dan `forUsers(..., '2027-05')` ber-`outcome` null serta status `running`. Tambah DO 31 poin bertanggal 31 Mei. Pada `2027-06-06 00:00` `pending[0]` berisi `apply_month` `2027-06` dan `latest_action` promote ke gold dengan `period_end` `2027-05`.
- "does not count an open month as a month without sales": `evalDos([30, 30, 30, 30])`, April dan Mei kosong. Pada 3 Juni `pending` kosong; pada 6 Juni action `out`.
- "keeps an older recommendation during the grace period": periode berakhir Mei, 181 poin, ditambah DO 30 poin bulan Juni; pada `2027-07-03` `pending[0].latest_action.period_end` = `2027-05`.

`NotifySalesRecommendationsTest`: `promotedSales`, command pada `2027-06-05 00:10` tidak mengirim apa pun; pada `2027-06-06 00:10` Admin menerima satu.

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `php artisan test tests/Feature/SalesPoints tests/Feature/Notifications/NotifySalesRecommendationsTest.php tests/Unit/SalesEvaluationTest.php`

- [ ] **Step 3: Implementasi**

Di `forUsers`: `$current = ReportingPeriod::earliestOpen()->format('Y-m');` dengan komentar bahwa bulan yang masih terbuka belum selesai.

- [ ] **Step 4: Jalankan perintah yang sama sampai lulus**

- [ ] **Step 5: Commit** `feat(points): hold category recommendations until last month is locked`

### Task 3: Dokumen, skrip browser, dan pemeriksaan penuh

**Files:**
- Create: `docs/agents/adr/ADR-016-previous-month-grace.md`
- Modify: `docs/agents/PRD.md` (PIP-01, PIP-07, PNT-08), `knowledge.md`, `memory.md`, `README.md` di `docs/agents`; `public/manual/{index,sales,supervisor}.html`; `tests/Browser/correct-stage-dates.js`

- [ ] **Step 1: Skrip browser.** `enabled` hanya membandingkan hari `>= first`, karena pada tanggal 2–5 hari bulan sebelumnya juga dapat dipilih.
- [ ] **Step 2: PRD dan ADR.** PIP-01 dan PIP-07 memuat batas tanggal 5; PNT-08 memuat "mulai tanggal 6". ADR 016 mencatat keputusan, alternatif tombol closing yang ditolak, dan akibat bahwa angka bulan lalu baru final tanggal 6. ADR lama tidak ditulis ulang.
- [ ] **Step 3: Manual 1.14.0 untuk aplikasi v1.28.0.** Ubah `sales.html` bagian Tanggal SPK dan DO, `supervisor.html` bagian Tahap dan DO serta Koreksi tanggal, semua nomor versi, dan Riwayat versi. Ingatkan Sales bahwa isian terisi hari ini sehingga tanggal 31 harus dipilih sendiri.
- [ ] **Step 4: Pemeriksaan penuh**

Run: `composer ci:check`, `composer lint:check`, dan skrip browser `correct-stage-dates` serta `do-workflow` lewat `tests/Browser/run-isolated.ps1`.
Expected: semua lulus.

- [ ] **Step 5: Lihat pemilih tanggal melintasi bulan.** Di server terisolasi, ubah `stage_date.min` pada respons detail ke bulan sebelumnya; tombol ke bulan sebelumnya harus tampil dan tanggalnya dapat dipilih pada lebar 390 px.
- [ ] **Step 6: Commit** `docs(pipeline): document the grace period`, lalu PR.
