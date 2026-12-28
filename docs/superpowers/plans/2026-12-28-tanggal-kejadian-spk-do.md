# Tanggal Kejadian SPK/DO dan Koreksi DO Supervisor: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** SPK dan DO tercatat pada tanggal kejadiannya, dan Supervisor dapat mengoreksi DO Sales di timnya.

**Architecture:** `stage_histories.created_at` menjadi tanggal kejadian, sehingga semua laporan ikut benar tanpa diubah. Kolom nullable `recorded_at` menyimpan waktu input. Batas tanggal dihitung di `DealTransaction` dan dikirim ke form lewat detail transaksi.

**Tech Stack:** Laravel, Pest, Inertia React, TypeScript, playwright-cli.

**Spec:** [2026-12-28-tanggal-kejadian-spk-do-design.md](../specs/2026-12-28-tanggal-kejadian-spk-do-design.md)

## Global Constraints

- Kerjakan di branch `feat/stage-event-date` dari `origin/main` terbaru, di worktree. Bawa dokumen desain, rencana ini, dan baris manifestnya; ketiganya belum di-commit di checkout utama.
- Isian tanggal hanya untuk SPK dan DO. Kalender Asia/Jakarta; timestamp disimpan UTC.
- Paling awal: yang lebih akhir antara tanggal 1 bulan berjalan dan tanggal masuk tahap saat ini. Paling akhir: hari ini.
- Tanpa package baru. Jangan jalankan migration atau seeder pada database non-test.
- Teks UI berbahasa Indonesia. Conventional Commits, tanpa trailer `Co-Authored-By: Claude`. Stage file dengan path persis.

## Review Focus

- Form dibuka 31 Desember, disimpan 1 Januari: tanggal 31 ditolak dengan pesan batas, tahap tidak berubah (Task 1).
- SPK dan DO dimundurkan ke hari yang sama: urutan tetap benar dan keduanya terhitung (Task 1).
- SPK mundur ke Hot Prospect lalu naik lagi: batasnya tanggal kemunduran itu, bukan Hot Prospect yang pertama (Task 1).
- Tanggal dikirim untuk tahap selain SPK/DO, atau berformat salah: ditolak (Task 1).
- Riwayat tidak menampilkan jam 12.00 buatan untuk kejadian yang dimundurkan (Task 3).

---

### Task 1: Tanggal kejadian di server

**Files:**
- Create: `database/migrations/2026_12_28_100000_add_recorded_at_to_stage_histories_table.php`
- Create: `tests/Feature/Pipeline/StageEventDateTest.php`
- Modify: `app/Models/StageHistory.php`, `app/Models/DealTransaction.php` (`transitionTo`), `app/Http/Requests/Customer/UpdateDealStageRequest.php`, `app/Http/Controllers/Customer/CustomerController.php` (`cancelDo`), `app/Http/Controllers/TransactionController.php` (`show`), `app/Services/TransactionTimeline.php`, `database/seeders/DevelopmentDemoSeeder.php` (`seedStageHistories`)

**Interfaces:**
- Produces: `DealTransaction::stageDateLimits(): array{min: string, max: string, note: string}`, tanggal `Y-m-d`.
- Produces: JSON detail `stage_date: {min, max, note} | null`; terisi hanya bila tahap saat ini Hot Prospect atau SPK dan pengguna boleh `update`.
- Produces: request `stage_date` (`Y-m-d`, opsional) pada `PATCH transactions/{id}/stage`.
- Produces: event timeline tahap `recorded_at: string | null` (ISO); terisi hanya bila hari input berbeda dari hari kejadian (Jakarta).

- [ ] **Step 1: Tulis test yang gagal**

```php
beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-20 15:00', 'Asia/Jakarta'));
    $this->dealer = Dealer::factory()->create();
    $this->admin = User::factory()->admin()->create(['dealer_id' => $this->dealer->id]);
    $this->sales = User::factory()->sales()->create(['dealer_id' => $this->dealer->id]);
    $customer = Customer::factory()->create(['dealer_id' => $this->dealer->id]);
    $customer->assignTo($this->sales);
    $this->deal = DealTransaction::create(['dealer_id' => $this->dealer->id, 'customer_id' => $customer->id, 'sales_id' => $this->sales->id,
        'vehicle_model' => 'Agya', 'vehicle_color' => 'Hitam', 'vehicle_ownership' => 'first_buyer', 'financing_type' => 'cash',
        'region_code' => '32.73', 'district_code' => '32.73.05', 'current_stage' => PipelineStage::Prospect]);
    $this->deal->transitionTo(PipelineStage::HotProspect, $this->sales);
    $this->travelTo(CarbonImmutable::parse('2026-12-28 10:00', 'Asia/Jakarta'));
});

function moveStage(string $to, ?string $date, array $extra = []): TestResponse
{
    $deal = test()->deal->fresh();

    return test()->actingAs(test()->sales)->patchJson(route('transactions.stage', $deal), [
        'to_stage' => $to, 'stage_event_id' => $deal->stageEventId(), 'stage_date' => $date,
        ...($to === 'spk' ? ['booking_fee_confirmed' => true] : []),
        ...($to === 'do' ? ['po_confirmed' => true, 'dp_confirmed' => true, 'unit_confirmed' => true] : []), ...$extra]);
}

/** Jakarta time of the newest stage row. */
function lastEventAt(): string
{
    return test()->deal->stageHistories()->reorder()->latest('id')->first()->created_at->setTimezone('Asia/Jakarta')->format('Y-m-d H:i');
}

it('stores the event date and keeps the input time apart', function (?string $date, string $stored) {
    moveStage('spk', $date)->assertRedirect();

    $deal = $this->deal->fresh();
    $row = $deal->stageHistories()->reorder()->latest('id')->first();
    expect(lastEventAt())->toBe($stored)
        ->and($deal->progress_at->equalTo($row->created_at))->toBeTrue()
        ->and($row->recorded_at->equalTo(now()))->toBeTrue()
        ->and($deal->last_activity_at->equalTo(now()))->toBeTrue()
        ->and($deal->is_stagnant)->toBeFalse();
})->with([
    'no date' => [null, '2026-12-28 10:00'],
    'today' => ['2026-12-28', '2026-12-28 10:00'],
    'a past day' => ['2026-12-22', '2026-12-22 12:00'],
    'the day of Hot Prospect' => ['2026-12-20', '2026-12-20 15:00'],
]);

it('rejects a date outside the limits and changes nothing', function (string $date, string $message) {
    moveStage('spk', $date)->assertUnprocessable()->assertJsonValidationErrors(['stage_date' => $message]);

    expect($this->deal->fresh()->current_stage)->toBe(PipelineStage::HotProspect)
        ->and($this->deal->stageHistories()->count())->toBe(1);
})->with([
    'before Hot Prospect' => ['2026-12-19', 'Tanggal SPK di luar batas. Paling awal 20 Des 2026, tanggal Hot Prospect.'],
    'tomorrow' => ['2026-12-29', 'Tanggal SPK tidak boleh setelah hari ini.'],
]);

it('never reaches the previous month', function () {
    $this->travelTo(CarbonImmutable::parse('2027-01-01 00:05', 'Asia/Jakarta'));

    moveStage('spk', '2026-12-31')->assertUnprocessable()
        ->assertJsonValidationErrors(['stage_date' => 'Tanggal SPK di luar batas. Paling awal 1 Jan 2027.']);
    expect($this->deal->fresh()->current_stage)->toBe(PipelineStage::HotProspect);
    moveStage('spk', '2027-01-01')->assertRedirect();
    expect(lastEventAt())->toBe('2027-01-01 00:05');
});

it('accepts the date only for SPK and DO, in one format', function () {
    moveStage('lead', '2026-12-28', ['notes' => 'Mundur'])->assertUnprocessable()->assertJsonValidationErrors('stage_date');
    moveStage('spk', '22/12/2026')->assertUnprocessable()->assertJsonValidationErrors('stage_date');
});

it('counts SPK and DO of the same past day on that day', function () {
    moveStage('spk', '2026-12-22')->assertRedirect();
    moveStage('do', '2026-12-21')->assertUnprocessable()->assertJsonValidationErrors('stage_date');
    moveStage('do', '2026-12-22')->assertRedirect();

    $day = CarbonImmutable::parse('2026-12-22', 'Asia/Jakarta');
    foreach ([PipelineStage::Spk, PipelineStage::Do] as $stage) {
        expect(DealTransaction::query()->reachedStage($stage, $day, $day->addDay())->count())->toBe(1);
    }
    $sales = collect(app(SalesPoints::class)->dealerMonthly($this->dealer->id, '2026-12', '2026-12'));
    expect($sales[$this->sales->id]['2026-12']['units'])->toBe(1);
});

it('starts the limit at the latest entry into the current stage', function () {
    moveStage('spk', '2026-12-22')->assertRedirect();
    moveStage('hot_prospect', null, ['notes' => 'Batal pesan'])->assertRedirect();

    moveStage('spk', '2026-12-27')->assertUnprocessable()->assertJsonValidationErrors('stage_date');
});

it('reopens coaching on cancel and lets the new DO go back to the SPK date', function () {
    moveStage('spk', '2026-12-22')->assertRedirect();
    $this->deal->comments()->create(['user_id' => $this->sales->id, 'body' => 'Siap DO']);
    moveStage('do', '2026-12-23')->assertRedirect();
    expect($this->deal->fresh()->coaching_closed_at)->not->toBeNull();

    $this->travel(1)->hours();
    $this->actingAs($this->admin)->post(route('transactions.cancel-do', $this->deal), [
        'reason' => 'Salah tanggal', 'do_event_id' => $this->deal->fresh()->currentDoEvent()->id])->assertRedirect()->assertSessionHasNoErrors();
    expect($this->deal->fresh()->coaching_closed_at)->toBeNull();

    moveStage('do', '2026-12-22')->assertRedirect();
    expect(lastEventAt())->toBe('2026-12-22 12:00');
});

it('sends the limits and the input time to the detail', function () {
    $show = fn () => $this->actingAs($this->sales)->getJson(route('transactions.show', $this->deal))->assertOk();
    $show()->assertJsonPath('stage_date', ['min' => '2026-12-20', 'max' => '2026-12-28', 'note' => 'Paling awal 20 Des 2026, tanggal Hot Prospect.'])
        ->assertJsonPath('stages.data.0.recorded_at', null);

    moveStage('spk', '2026-12-22')->assertRedirect();
    expect($show()->json('stages.data.0.recorded_at'))->toBe(now()->toIso8601String());

    moveStage('do', null)->assertRedirect();
    $show()->assertJsonPath('stage_date', null)->assertJsonPath('stages.data.0.recorded_at', null);
});

it('uses the creation date when the deal has no stage history', function () {
    $this->deal->stageHistories()->delete();

    expect($this->deal->fresh()->stageDateLimits()['min'])->toBe('2026-12-20');
});
```

Bila kolom wajib `deal_comments` berbeda dari yang ditulis, ikuti helper `coachingSays` di `CoachingInboxTest.php`.

- [ ] **Step 2: Pastikan gagal**

Run: `php artisan test tests/Feature/Pipeline/StageEventDateTest.php`
Expected: FAIL (`recorded_at` dan `stageDateLimits` belum ada).

- [ ] **Step 3: Migration dan model**

`recorded_at`: `timestampTz`, nullable, tanpa backfill; `down` menghapusnya. Tambahkan ke `Fillable`, `casts` (`datetime`), dan docblock `StageHistory`, dengan komentar satu baris: null berarti sama dengan `created_at`.

- [ ] **Step 4: Batas dan penyimpanan di `DealTransaction`**

- `private function currentStageSince(): CarbonImmutable`: `created_at` dari baris riwayat ber-`id` terbesar dengan `to_stage` = tahap saat ini dan `reverses_stage_history_id` null; bila tidak ada, `created_at` transaksi. Zona Asia/Jakarta.
- `public function stageDateLimits(): array`: `min` = max(hari `currentStageSince()`, tanggal 1 bulan berjalan). `note` = `Paling awal 20 Des 2026, tanggal Hot Prospect.`, atau `Paling awal 1 Jan 2027.` bila tanggal 1 yang berlaku. Format tanggal: `->locale('id')->translatedFormat('j M Y')`.
- `private function stageEventAt(PipelineStage $toStage, ?string $date): CarbonInterface`: null atau hari ini → `now()`; lainnya → max(pukul 12.00 Jakarta tanggal itu, `currentStageSince()`). Di luar batas → `ValidationException` pada `stage_date` dengan pesan di test. Ini bukan `InvalidArgumentException`, karena itu dipetakan ke `to_stage` dan memuat ulang form.
- Di `transitionTo`, panggil setelah pemeriksaan loncatan dan sebelum `current_stage` diubah. Yang memakai waktu kejadian: `progress_at`, `booking_fee_confirmed_at`, dan `created_at` riwayat. Yang tetap `now()`: `last_activity_at`, `coaching_closed_at`, `updated_at` follow-up, dan `recorded_at`. Sesuaikan komentar "One instant".

- [ ] **Step 5: Request, pembatalan, detail, dan timeline**

- Rule: `'stage_date' => ['nullable', 'date_format:Y-m-d', 'prohibited_unless:to_stage,spk,do']`.
- `cancelDo` membandingkan `coaching_closed_at` dengan `$original->recorded_at ?? $original->created_at`.
- Tambahkan `stage_date` di `show` dan `recorded_at` di cabang `stage` pada `TransactionTimeline`, sesuai Interfaces.

- [ ] **Step 6: Seeder**

Di `seedStageHistories`, baris SPK dan DO dari deal ber-`id` kelipatan 3 mendapat `recorded_at` = `created_at` + 2 hari bila hasilnya tidak melewati `now()`; baris lain null.

- [ ] **Step 7: Jalankan test**

Run: `php artisan test`
Expected: PASS semua. Lalu `vendor/bin/pint --test` dan `composer types:check` bersih.

- [ ] **Step 8: Commit**

`feat(pipeline): record SPK and DO on the day they happened`, termasuk dokumen desain, rencana, dan manifest.

---

### Task 2: Koreksi DO oleh Supervisor

**Files:**
- Modify: `app/Policies/DealTransactionPolicy.php` (`correctDo`)
- Test: `tests/Feature/Pipeline/DoCorrectionTest.php:177`

**Interfaces:**
- Consumes: tidak ada dari Task 1.
- Produces: `can_correct_do`, `do_event_id`, dan `do_version` terisi untuk Supervisor; tombol dan form yang ada langsung mengikutinya.

- [ ] **Step 1: Ganti test "is only for an active Admin of the dealer"**

```php
it('is for the dealer Admin and the Supervisor of the Sales', function () {
    $member = function (User $user, Team $team): User {
        TeamMembership::factory()->create(['team_id' => $team->id, 'user_id' => $user->id, 'role' => $user->role]);

        return $user;
    };
    $team = Team::factory()->create(['dealer_id' => $this->dealer->id]);
    $otherTeam = Team::factory()->create(['dealer_id' => $this->dealer->id]);
    $member($this->sales, $team);
    $supervisor = $member(User::factory()->supervisor()->create(['dealer_id' => $this->dealer->id]), $team);
    $deal = correctableDo(['team_id' => $team->id]);
    $others = [$this->sales,
        $member(User::factory()->supervisor()->create(['dealer_id' => $this->dealer->id]), $otherTeam),
        User::factory()->branchManager()->create(['dealer_id' => $this->dealer->id]),
        User::factory()->admin()->create(['dealer_id' => Dealer::factory()->create()->id])];

    foreach ($others as $actor) {
        correctDo($deal, ['vehicle_color' => 'Putih'], $actor)->assertForbidden();
    }
    expect($deal->fresh()->vehicle_color)->toBe('Hitam');

    $this->actingAs($supervisor)->getJson(route('transactions.show', $deal))->assertOk()
        ->assertJsonPath('can_correct_do', true)->assertJsonPath('can_cancel_do', false)
        ->assertJsonPath('do_event_id', $deal->currentDoEvent()->id);
    correctDo($deal, ['vehicle_color' => 'Putih'], $supervisor)->assertRedirect();
    expect($deal->fresh()->vehicle_color)->toBe('Putih')
        ->and(AuditLog::where('action', 'transaction.do_corrected')->sole()->actor_id)->toBe($supervisor->id);

    TeamMembership::where('user_id', $this->sales->id)->update(['ended_at' => now()]);
    correctDo($deal, ['vehicle_color' => 'Merah'], $supervisor)->assertForbidden();
});
```

- [ ] **Step 2: Pastikan gagal**

Run: `php artisan test tests/Feature/Pipeline/DoCorrectionTest.php`
Expected: FAIL pada `can_correct_do` Supervisor.

- [ ] **Step 3: Ubah policy**

`correctDo` menerima `UserRole::Admin` dan `UserRole::Supervisor`; `view` yang sudah ada membatasi cakupannya. Perbaiki komentar "Whoever may cancel a DO may also correct it" di `TransactionController::show` hanya bila tidak lagi benar.

- [ ] **Step 4: Jalankan test**

Run: `php artisan test tests/Feature/Pipeline`
Expected: PASS.

- [ ] **Step 5: Commit**

`feat(pipeline): let Supervisors correct a DO of their own Sales`

---

### Task 3: Isian tanggal dan riwayat di tampilan

**Files:**
- Modify: `resources/js/types/history.ts`, `resources/js/lib/transaction-detail.ts`, `resources/js/components/transaction-detail/stage-form.tsx`, `resources/js/components/transaction-detail/stage-timeline.tsx`, `resources/js/components/transaction-timeline.tsx`, `resources/js/components/coaching/chat-entry.tsx`
- Test: `tests/Frontend/transaction-detail.test.mjs`, `tests/Browser/do-workflow.js`

**Interfaces:**
- Consumes: `stage_date` dan `recorded_at` dari Task 1.
- Produces: `eventDate(value: string): string` di `transaction-detail.ts`, tanggal Jakarta tanpa jam.

- [ ] **Step 1: Test helper yang gagal**

```js
test('eventDate reads the Jakarta day without a time', () => {
    assert.equal(eventDate('2026-12-22T05:00:00+00:00'), '22 Des 2026');
    assert.equal(eventDate('2026-12-31T17:00:00+00:00'), '1 Jan 2027');
});
```

Run: `pnpm run test:frontend`. Expected: FAIL, `eventDate` belum diekspor.

- [ ] **Step 2: Implementasi helper dan tipe**

`eventDate` memakai `Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'Asia/Jakarta' })`. Tipe: `TransactionDetailData.stage_date: { min: string; max: string; note: string } | null` dan `TimelineEvent.recorded_at?: string | null`.

- [ ] **Step 3: Isian di `stage-form.tsx`**

- Tampil bila `!action`, `toStage` adalah `spk` atau `do`, dan `detail.stage_date` ada. Letaknya tepat di bawah Tahap baru.
- `DatePicker` yang sudah dipakai `customer-profile-fields.tsx`, `id="stage-date"`, label `Tanggal SPK` atau `Tanggal DO`, awalnya `detail.stage_date.max`. Hari di luar `min` dan `max` dinonaktifkan; ubah string ke `Date` dengan `toDate` dari `date-picker.tsx`. Tombol hapus pada `DatePicker` mengembalikan tanggal ke hari ini, bukan mengosongkannya.
- Di bawahnya teks `note`. Error `stage_date` memakai daftar pesan form yang ada.
- Kirim `stage_date` hanya untuk SPK dan DO; selain itu `undefined`.
- Bila tanggal bukan hari ini, konfirmasi menjadi `Ubah tahap dari SPK ke DO dengan tanggal 22 Des 2026? Setelah DO, transaksi terkunci.` Untuk hari ini teksnya tidak berubah.

- [ ] **Step 4: Riwayat**

Bila `recorded_at` terisi, ketiga tampilan memakai `eventDate(occurred_at)` tanpa jam dan menambah `Diinput ${eventDate(recorded_at)}`. Di `chat-entry.tsx` label itu menggantikan jam. Tanpa `recorded_at`, tampilan tidak berubah.

- [ ] **Step 5: Skrip browser**

Di `recordDo` pada `do-workflow.js`, setelah memilih DO: tunggu `#stage-date` dan teks `/^Paling awal /`; keduanya wajib ada. Konfirmasi yang diharapkan tetap teks hari ini. Setelah DO `Ship` tercatat sebagai `g11.spv`, pastikan tombol `Koreksi DO` ada di detailnya dan `Batalkan DO` tidak ada.

- [ ] **Step 6: Verifikasi**

Run: `pnpm run test:frontend`, `pnpm run check`, `pnpm run types:check`, `pnpm run build`, lalu `pwsh tests/Browser/run-isolated.ps1` dengan `public/hot` dijeda.
Expected: semua lulus. Periksa form di lebar 390px dan 1440px: pilih tanggal mundur, simpan, dan pastikan riwayat menampilkan `Diinput`.

- [ ] **Step 7: Commit**

`feat(transactions): pick the SPK and DO date in the stage form`

---

### Task 4: Dokumen

**Files:**
- Create: `docs/agents/adr/ADR-014-stage-event-date.md`
- Modify: `docs/agents/PRD.md` (PIP-01, PIP-07, dan kontrak snapshot DO di bagian 8 yang menyebut "Koreksi DO oleh Admin"), `docs/agents/README.md`, `docs/agents/knowledge.md` (Koreksi DO dan tanggal kejadian), `docs/agents/memory.md`, `public/manual/index.html`, `public/manual/sales.html`, `public/manual/supervisor.html`

- [ ] **Step 1: PRD dan ADR**

PIP-01 memuat batas tanggal; PIP-07 memuat Supervisor untuk Sales di timnya. ADR 014 mencatat arti baru `created_at`, `recorded_at`, dua alternatif yang ditolak, dan bahwa ia mengubah ADR 013 soal hak akses. ADR 013 tidak ditulis ulang.

- [ ] **Step 2: Manual 1.10.0**

Naikkan nomor versi di ketiga halaman dan tambah baris Riwayat versi untuk aplikasi v1.24.0 (samakan bila nomor rilisnya lain). Sales bagian 8: cara mengisi tanggal dan batasnya. Supervisor bagian 9: hal yang sama, ditambah Koreksi DO untuk bulan berjalan dan satu bulan sebelumnya.

- [ ] **Step 3: Memory**

Catat bukti verifikasi dan bahwa rilis ini membawa migration, yang harus dijalankan sebelum kode baru aktif karena `transitionTo` menulis `recorded_at`.

- [ ] **Step 4: Verifikasi dan commit**

Run: `php artisan test` dan `git diff --check`. Expected: lulus dan bersih.
Commit: `docs: describe the stage event date and Supervisor DO correction`
