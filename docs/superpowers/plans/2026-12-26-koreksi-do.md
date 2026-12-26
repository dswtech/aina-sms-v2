# Koreksi DO Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admin mengoreksi kendaraan, warna, ownership, area, dan pembiayaan pada transaksi DO tanpa membatalkannya, dan poin serta laporan ikut benar.

**Architecture:** Endpoint baru di samping `cancelDo` mengunci transaksi, lalu `App\Services\DoCorrection` membandingkan isian dengan data tersimpan, memperbarui transaksi dan bagian salinan terkait pada baris DO di `stage_histories`, dan menulis audit `transaction.do_corrected`. `TransactionTimeline` membaca audit itu sebagai jenis kejadian `correction`. Form baru di panel kanan modal memakai komponen isian yang ada.

**Tech Stack:** Laravel 13, Pest, Inertia 3, React 19 + TypeScript, playwright-cli. Tanpa dependency atau migration baru.

**Spec:** `docs/superpowers/specs/2026-12-26-koreksi-do-design.md`

## Global Constraints

- Branch `feat/correct-do` dari `origin/main`; jangan commit ke `main`. Conventional Commits, tanpa `Co-Authored-By: Claude`. Stage per path (checkout dipakai bersama).
- Hanya Admin; DO bulan berjalan dan satu bulan sebelumnya, kalender Asia/Jakarta, dari tanggal kejadian DO aktif. Batas Batalkan DO tidak berubah.
- Hanya kolom yang berubah yang divalidasi dan disimpan; salinan hanya diperbarui untuk bagian yang dikoreksi, memakai master saat koreksi.
- Tidak berubah: tahap, tanggal DO, `progress_at`, `last_activity_at`, `coaching_closed_at`, Sales, tim, checklist, follow-up. Tidak ada notifikasi dan tidak ada baris `stage_histories` baru.
- UI bahasa Indonesia, tanpa warna, font, atau pustaka baru.
- Cek sebelum commit: tes terkait, `vendor/bin/pint --test`, `composer types:check`; untuk frontend `pnpm run check`, `pnpm run types:check`, `pnpm run test:frontend`.

## Review Focus

- Tanggal 31: pada 31 Desember, DO November harus masih bisa dikoreksi (`subMonth()` biasa melompat ke 1 Desember). (Task 1)
- Leasing atau model yang sedang dipakai sudah nonaktif: koreksi warna atau tenor tetap berhasil, dan form tetap menampilkan nilainya. (Task 1, Task 3)
- Hanya tenor atau asuransi yang dikoreksi: salinan pembiayaan, termasuk status pantauan, tidak ikut berubah. (Task 1)
- DO bulan lalu: Batalkan DO tidak tampil, tetapi form koreksi tetap menerima `do_event_id`. (Task 1)
- Nama leasing atau kecamatan di master berubah setelah koreksi: riwayat tetap menampilkan nama saat koreksi. (Task 2)

---

### Task 1: Endpoint koreksi dan salinan DO

**Files:**
- Create: `app/Services/DoCorrection.php`, `tests/Feature/Pipeline/DoCorrectionTest.php`, `docs/agents/adr/ADR-013-admin-do-correction.md`
- Modify: `app/Policies/DealTransactionPolicy.php`, `app/Services/TransactionSnapshots.php`, `app/Http/Controllers/Customer/CustomerController.php`, `app/Http/Controllers/TransactionController.php` (`show`), `routes/web.php`, `docs/agents/PRD.md` (PIP-07 dan kontrak snapshot DO bagian 8), `docs/agents/README.md`

**Interfaces:**
- Produces: `DealTransactionPolicy::correctDo(User $actor, DealTransaction $deal): bool`
- Produces: `DoCorrection::apply(DealTransaction $deal, StageHistory $event, User $actor, array $input, string $reason): void`, dipanggil di dalam transaksi DB dengan `$deal` terkunci.
- Produces: `TransactionSnapshots::salesPoints(DealTransaction $deal): int`, `::area(DealTransaction $deal): array`, `::financing(DealTransaction $deal): array`; `capture()` tetap dan memakai ketiganya.
- Produces: `PATCH /transactions/{transaction}/correct-do`, nama `transactions.correct-do`. Isi: `do_event_id`, `reason`, dan opsional `vehicle_model`, `vehicle_color`, `vehicle_ownership`, `area{region_code,district_code,other_city}`, `financing{type,leasing_id,other_name,tenor_months,insurance_type}`.
- Produces: JSON `transactions.show` mendapat `can_correct_do: bool`; `do_event_id` terisi bila koreksi atau pembatalan diizinkan.
- Produces: audit `transaction.do_corrected` pada pelanggan. `before`/`after` memuat kolom transaksi yang berubah dan salinan yang diperbarui; `context` = `transaction_public_id`, `do_event_id`, `reason`, `changes` (`list<string>`, format `Kendaraan: Agya → Fortuner`).

- [ ] **Step 1: Buat branch, commit spec dan plan**

```bash
git fetch origin && git switch -c feat/correct-do origin/main
git add docs/superpowers/specs/2026-12-26-koreksi-do-design.md docs/superpowers/plans/2026-12-26-koreksi-do.md
git commit -m "docs(pipeline): add DO correction design and plan"
```

- [ ] **Step 2: Tulis test yang gagal di `tests/Feature/Pipeline/DoCorrectionTest.php`**

`beforeEach`: bekukan waktu di `2026-12-10 10:00` Asia/Jakarta; buat dealer, `TransactionMasters::initializeVehicles`, admin, sales, dan `$this->acc` = id leasing `acc`. Helper `correctableDo(array $attrs = [])` membuat transaksi SPK (Agya, Hitam, `first_buyer`, cash, area `32.73`/`32.73.05`) lalu `transitionTo(Do)` oleh sales. Helper `correctDo($deal, array $data)` mengirim `patchJson` sebagai admin dengan `do_event_id` aktif dan `reason` "Salah input", ditimpa `$data`. Respons berhasil adalah redirect 302.

```php
it('moves the points with the vehicle and leaves the DO itself alone', function () {
    $deal = correctableDo();
    $before = $deal->fresh();
    $event = $deal->currentDoEvent();
    $this->travel(1)->days();

    correctDo($deal, ['vehicle_model' => 'Fortuner'])->assertRedirect();

    $kept = ['current_stage', 'progress_at', 'last_activity_at', 'coaching_closed_at', 'sales_id', 'team_id'];
    expect($deal->fresh()->vehicle_model)->toBe('Fortuner')
        ->and($event->fresh()->sales_points)->toBe(25)
        ->and($event->fresh()->created_at->equalTo($event->created_at))->toBeTrue()
        ->and($event->fresh()->area_snapshot)->toBe($event->area_snapshot)
        ->and($event->fresh()->financing_snapshot)->toBe($event->financing_snapshot)
        ->and($deal->fresh()->only($kept))->toEqual($before->only($kept))
        ->and($deal->stageHistories()->count())->toBe(1);
});

it('keeps untouched snapshots even when the masters changed', function () {
    // Setelah DO: poin Agya menjadi 99 dan FOA dikosongkan lewat TransactionMasters::setFoa.
    // correctDo(['vehicle_color' => 'Putih']) => warna Putih; sales_points tetap 10; ketiga salinan identik.
});

it('refreshes only the area snapshot', function () {
    // area => 32.73 / 32.73.03
    // area_snapshot.district_code '32.73.03'; sales_points dan financing_snapshot identik.
});

it('refreshes the financing snapshot when the type or leasing changes', function () {
    // financing => credit, leasing $this->acc, tenor 36, all_risk
    // financing_snapshot toMatchArray(['type' => 'credit', 'leasing_id' => $this->acc, 'leasing_name' => 'ACC'])
    // GET /analytics/financing?from=2026-12&to=2026-12&mode=do: report.total 1, report.credit 1, report.cash 0
});

it('leaves the financing snapshot when only tenor or insurance changes', function () {
    // DO kredit ACC tenor 36; lalu updateLeasing(ACC, is_monitored false, is_active false)
    // correctDo tenor 48 dengan leasing yang sama => tenor_months 48; financing_snapshot identik.
});

it('does not let old inactive or missing values block another correction', function () {
    // DO kredit ACC dengan tenor_months null; model Agya dan ACC dinonaktifkan.
    // Kirim semua kolom dengan nilai tersimpan + vehicle_color 'Putih' => redirect, warna Putih, tenor tetap null.
});

it('rejects invalid corrections and saves nothing', function (array $data, string $error) {
    $deal = correctableDo();
    $before = $deal->fresh()->getAttributes();
    correctDo($deal, $data)->assertUnprocessable()->assertJsonValidationErrors($error);
    expect($deal->fresh()->getAttributes())->toBe($before)
        ->and(AuditLog::where('action', 'transaction.do_corrected')->count())->toBe(0);
})->with([
    'no reason' => [['reason' => '  ', 'vehicle_color' => 'Putih'], 'reason'],
    'nothing changed' => [['vehicle_color' => ' Hitam '], 'changes'],
    'blank vehicle' => [['vehicle_model' => ''], 'vehicle_model'],
    'unknown vehicle' => [['vehicle_model' => 'Bukan Master'], 'vehicle_model'],
    'blank color' => [['vehicle_color' => ' '], 'vehicle_color'],
    'blank ownership' => [['vehicle_ownership' => null], 'vehicle_ownership'],
    'blank area' => [['area' => null], 'area.region_code'],
    'blank financing' => [['financing' => null], 'financing.type'],
    'credit without leasing' => [['financing' => ['type' => 'credit', 'tenor_months' => 36, 'insurance_type' => 'tlo']], 'financing.leasing_id'],
    'credit without tenor' => [['financing' => ['type' => 'credit', 'leasing_id' => 'other', 'other_name' => 'Zeta', 'insurance_type' => 'tlo']], 'financing.tenor_months'],
    'valid and invalid together' => [['vehicle_color' => 'Putih', 'vehicle_model' => 'Bukan Master'], 'vehicle_model'],
    'stale DO' => [['do_event_id' => 999999, 'vehicle_color' => 'Putih'], 'do_event_id'],
]);

it('allows this and the previous Jakarta month only', function (string $doAt, string $now, bool $allowed) {
    $this->travelTo(CarbonImmutable::parse($doAt, 'Asia/Jakarta'));
    $deal = correctableDo();
    $this->travelTo(CarbonImmutable::parse($now, 'Asia/Jakarta'));
    expect($this->admin->can('correctDo', $deal->fresh()))->toBe($allowed);
    $response = correctDo($deal, ['vehicle_color' => 'Putih']);
    $allowed ? $response->assertRedirect() : $response->assertForbidden();
})->with([
    'day 31 reaches the short month' => ['2026-11-01 00:00', '2026-12-31 23:59', true],
    'two months back' => ['2026-11-30 23:59', '2027-01-01 00:00', false],
    'across the year' => ['2026-12-01 00:00', '2027-01-31 23:59', true],
]);

it('is only for an active Admin of the dealer', function () {
    // sales, supervisor tim itu, branch manager, dan admin dealer lain => patchJson assertForbidden
});

it('offers the correction with its event id after cancelling is no longer possible', function () {
    // DO 2026-11-20, sekarang 2026-12-10. Admin GET transactions.show:
    //   can_cancel_do false, can_correct_do true, do_event_id = id kejadian DO.
    // Sales GET: can_correct_do false, do_event_id null.
});

it('audits who, why, and what changed', function () {
    // Agya -> Fortuner dan Hitam -> Putih. AuditLog sole untuk 'transaction.do_corrected':
    //   actor_id admin; subject_public_id = public_id pelanggan
    //   metadata.before.vehicle_model 'Agya', after 'Fortuner'; before.sales_points 10, after 25
    //   metadata.context.reason 'Salah input'
    //   metadata.context.changes ['Kendaraan: Agya → Fortuner', 'Warna: Hitam → Putih']
});
```

Tulis assertion dalam komentar sebagai kode.

- [ ] **Step 3: Jalankan dan pastikan gagal**

Run: `php artisan test tests/Feature/Pipeline/DoCorrectionTest.php`
Expected: FAIL, `Route [transactions.correct-do] not defined`.

- [ ] **Step 4: Pecah `TransactionSnapshots::capture`**

Pindahkan isi tiap salinan ke `salesPoints`, `area`, dan `financing`. Kunci dealer dan `TransactionMetadata::normalize` tetap di `capture`; DO baru harus berperilaku sama persis.

- [ ] **Step 5: Tambah policy, route, controller, dan payload**

- `correctDo`: tahap DO, Admin, `view`, dan bulan Jakarta kejadian DO aktif termasuk `now('Asia/Jakarta')` atau `now('Asia/Jakarta')->subMonthNoOverflow()` (format `Y-m`). Tanpa kejadian DO hasilnya `false`.
- Route di sebelah `cancel-do`, middleware `role:admin`.
- `CustomerController::correctDo(Request $request, DealTransaction $transaction, DoCorrection $correction): RedirectResponse` mengikuti `cancelDo`: transaksi DB, kunci transaksi, authorize, validasi `reason` (`required|string|max:2000`) dan `do_event_id`, `assertCurrentDoEvent`, lalu `apply`. Toast: `Koreksi DO disimpan.`
- `can_correct_do` dan `do_event_id` diisi di `show()` saja, bukan di `row()`, supaya daftar tidak mendapat query per baris.

- [ ] **Step 6: Implementasikan `DoCorrection::apply`**

Urutan: kunci baris dealer; validasi bentuk (`TransactionMetadata::rules()`, warna maks. 50, `Rule::enum(VehicleOwnership::class)`); buang kolom yang sama dengan data tersimpan (teks di-trim, `leasing_id` dibandingkan sebagai angka, leasing bebas = `other` + nama); validasi sisanya; simpan transaksi; perbarui salinan; tulis audit.

- Kendaraan: `TransactionMasters::vehicleRule`. Area: `TransactionMetadata::normalizeArea($area, require: true)`.
- Pembiayaan: `TransactionMetadata::normalize(['source' => '', 'financing' => ...], $dealerId, requireActiveLeasing: <leasing_id berubah>)`, ambil hanya kolom pembiayaan. Kredit tanpa leasing dan tanpa nama lain ditolak di `financing.leasing_id`: `Leasing wajib dipilih untuk pembiayaan kredit.`
- Salinan pembiayaan diperbarui hanya bila jenis, `leasing_id`, atau nama leasing lain berubah.
- Pesan: kosong `<Label> tidak boleh dikosongkan.`; tanpa perubahan, kunci `changes`: `Belum ada data yang diubah.`
- Label `changes`, urutan tetap: Kendaraan, Warna, Ownership, Area, Pembiayaan. Satu baris per kelompok; nilai kosong ditulis `-`. Area = `Kecamatan, Kabupaten/Kota` atau `Kota Lain (nama)`. Pembiayaan = `Cash` atau `Kredit · ACC · 36 bulan · <label asuransi>`.

- [ ] **Step 7: Jalankan test**

Run: `php artisan test tests/Feature/Pipeline tests/Feature/SalesPoints tests/Feature/Reports tests/Feature/Admin/ImpersonationTest.php`
Expected: PASS semua.

- [ ] **Step 8: Perbarui dokumen keputusan**

- PIP-07: tambahkan hak koreksi, kolomnya, batas dua bulan, alasan wajib, dan bahwa unit serta tanggal DO tetap. Ganti "DO bulan lalu terkunci" menjadi "DO bulan lalu tidak dapat dibatalkan".
- Kontrak snapshot DO: koreksi Admin menjadi pengecualian kedua; hanya bagian yang dikoreksi ditulis ulang memakai master saat koreksi.
- ADR-013 mengikuti format ADR-012: konteks, keputusan, alternatif ditolak (edit langsung; batal lalu catat ulang otomatis), konsekuensi (angka bulan lalu baru final setelah bulan berjalan selesai). Daftarkan di `docs/agents/README.md`.

- [ ] **Step 9: Cek dan commit**

```bash
vendor/bin/pint --test && composer types:check
git add app/Services/DoCorrection.php app/Services/TransactionSnapshots.php app/Policies/DealTransactionPolicy.php app/Http/Controllers/Customer/CustomerController.php app/Http/Controllers/TransactionController.php routes/web.php tests/Feature/Pipeline/DoCorrectionTest.php docs/agents/PRD.md docs/agents/README.md docs/agents/adr/ADR-013-admin-do-correction.md
git commit -m "feat(pipeline): let admin correct a recorded DO"
```

---

### Task 2: Koreksi tampil di riwayat

**Files:**
- Modify: `app/Services/TransactionTimeline.php`, `app/Http/Controllers/TransactionController.php` (`detailFeeds`, `feed`), `resources/js/types/history.ts` (`TimelineEvent.kind`)
- Test: `tests/Feature/Pipeline/DoCorrectionTest.php`

**Interfaces:**
- Consumes: audit `transaction.do_corrected` dan `context` dari Task 1.
- Produces: kejadian `kind: 'correction'`, `label: 'Koreksi DO'`, `body` = alasan, lalu tiap `changes` di baris baru. Tanpa `before`/`after` di payload.

- [ ] **Step 1: Tulis test yang gagal**

```php
it('shows the correction in the stage history and the full timeline', function () {
    $deal = correctableDo();
    correctDo($deal, ['vehicle_model' => 'Fortuner'])->assertRedirect();
    DB::table('vehicle_models')->where('name', 'Fortuner')->update(['name' => 'Nama Baru']);

    $stages = $this->actingAs($this->sales)->getJson(route('transactions.show', $deal))->assertOk()->json('stages.data');
    $correction = collect($stages)->firstWhere('kind', 'correction');
    expect($correction)->toMatchArray(['label' => 'Koreksi DO', 'actor_name' => $this->admin->name,
        'body' => "Salah input\nKendaraan: Agya → Fortuner"])
        ->and($correction)->not->toHaveKeys(['before', 'after', 'metadata']);

    $all = $this->getJson(route('transactions.feed', ['transaction' => $deal, 'kind' => 'all']))->assertOk()->json('data');
    expect(collect($all)->where('kind', 'correction'))->toHaveCount(1);
});

it('keeps corrections of another deal of the same customer out', function () {
    // Dua DO untuk pelanggan yang sama; koreksi yang pertama.
    // stages.data transaksi kedua tidak memuat kind 'correction'.
});
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `php artisan test tests/Feature/Pipeline/DoCorrectionTest.php --filter=correction`
Expected: FAIL pada dua test baru.

- [ ] **Step 3: Tambahkan sumber `correction`**

Sumbernya `audit_logs`, disaring dengan `dealer_id`, `subject_type` `customer`, `subject_public_id` pelanggan transaksi (kolom berindeks), `action`, dan `metadata->context->transaction_public_id`. Masukkan ke nilai bawaan `$kinds`, `detailFeeds` (`['stage', 'correction']`), dan `feed` jenis `all`. Nama pelaku diambil dari `users` dalam satu query per halaman.

- [ ] **Step 4: Jalankan test**

Run: `php artisan test tests/Feature/Pipeline tests/Feature/Customer`
Expected: PASS.

- [ ] **Step 5: Cek dan commit**

```bash
vendor/bin/pint --test && composer types:check && pnpm run types:check
git add app/Services/TransactionTimeline.php app/Http/Controllers/TransactionController.php resources/js/types/history.ts tests/Feature/Pipeline/DoCorrectionTest.php
git commit -m "feat(pipeline): show DO corrections in the transaction history"
```

---

### Task 3: Form Koreksi DO

**Files:**
- Create: `resources/js/components/transaction-detail/correct-do-form.tsx`
- Modify: `resources/js/components/transaction-detail/stage-form.tsx` (tipe `StageAction`), `resources/js/components/transaction-detail/transaction-detail-modal.tsx`, `resources/js/types/history.ts`
- Test: `tests/Browser/do-workflow.js`

**Interfaces:**
- Consumes: endpoint, `can_correct_do`, dan `do_event_id` dari Task 1; kejadian "Koreksi DO" dari Task 2.
- Produces: `CorrectDoForm({ detail, vehicleOptions, regions, districts, leasings, onDone, onCancel })`; `StageAction` = `'cancel' | 'delete' | 'correct' | null`, dan prop `action` milik `StageForm` = `Exclude<StageAction, 'correct'>`.

- [ ] **Step 1: Perluas `tests/Browser/do-workflow.js`**

Setelah pemeriksaan "Same-month DO cannot be cancelled" (viewport 390px, Admin, transaksi `Ship`):

- Buka Detail, klik `Koreksi DO`; form bernama `Koreksi DO` tampil dan `Warna` berisi nilai tersimpan.
- `Simpan koreksi` nonaktif selama `Alasan` kosong.
- Isi Alasan "Koreksi warna sintetis." tanpa mengubah data, simpan: pesan `Belum ada data yang diubah.` tampil dan alasan tetap terisi.
- Ubah Warna ke `Putih QA`, simpan: form tertutup; judul memuat `Putih QA`; riwayat memuat `Koreksi DO` dan `→ Putih QA`; tahap tetap DO.
- `scrollWidth - clientWidth` dialog tidak lebih dari 1.
- Login `g11.spv`: tombol `Koreksi DO` tidak ada.

Tambahkan `correction: true` pada hasil script.

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `pnpm run build`, lalu dari proses `pwsh` baru jalankan `tests/Browser/run-isolated.ps1`. Jeda `public/hot` bila ada. Untuk putaran cepat, batasi daftar script ke `do-workflow.js` tanpa meng-commit pembatasan itu.
Expected: FAIL, tombol `Koreksi DO` tidak ditemukan.

- [ ] **Step 3: Buat `correct-do-form.tsx`**

- Pakai `VehicleSelect`, `AreaFields`, `FinancingFields`, `areaPayload`, `financingPayload`, `Field`, dan `OWNERSHIPS`. `idPrefix` `correct-`.
- State awal dari `detail`; leasing bebas = `other` + namanya.
- Bila model atau leasing tersimpan tidak ada di pilihan aktif, tambahkan ke daftar pilihan form ini agar nilainya tetap tampil.
- Kirim semua kolom dengan `router.patch('/transactions/{public_id}/correct-do')`, `errorBag: 'transactionCorrection'`, dan opsi yang sama dengan `StageForm`. Server yang menentukan kolom berubah.
- `Alasan *` wajib, maks. 2000. Keterangan: `Tanggal DO dan jumlah unit tidak berubah. Poin Sales dan laporan mengikuti data baru.`
- Tombol `Batal` dan `Simpan koreksi` (`Menyimpan…`). Error yang tidak punya kolom sendiri tampil di `role="alert"`; koneksi terputus mempertahankan isian.

- [ ] **Step 4: Sambungkan ke modal**

Tambahkan `can_correct_do: boolean` ke `TransactionDetailData`. Tombol outline `Koreksi DO` (ikon `Pencil`) tampil bila `can_correct_do`, sebelum Batalkan DO, dan memanggil `openStage('correct')`. Mode stage merender `CorrectDoForm` untuk `correct`, dengan judul panel `Koreksi DO`. `formAction` bawaan tetap; `onDone` = `afterStage`.

- [ ] **Step 5: Jalankan semua pemeriksaan**

Run: `pnpm run check`, `pnpm run types:check`, `pnpm run test:frontend`, `pnpm run build`, `php artisan test`, lalu runner browser terisolasi penuh.
Expected: semua PASS. Lihat juga form di 390px dan 1440px, terang dan gelap, dengan leasing nonaktif.

- [ ] **Step 6: Commit**

```bash
git add resources/js/components/transaction-detail/correct-do-form.tsx resources/js/components/transaction-detail/stage-form.tsx resources/js/components/transaction-detail/transaction-detail-modal.tsx resources/js/types/history.ts tests/Browser/do-workflow.js
git commit -m "feat(pipeline): add the DO correction form"
```
