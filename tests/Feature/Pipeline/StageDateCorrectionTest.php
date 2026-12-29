<?php

use App\Enums\PipelineStage;
use App\Models\AuditLog;
use App\Models\Customer;
use App\Models\Dealer;
use App\Models\DealTransaction;
use App\Models\Team;
use App\Models\TeamMembership;
use App\Models\User;
use App\Services\DoCorrection;
use App\Services\SalesPoints;
use Carbon\CarbonImmutable;
use Illuminate\Testing\TestResponse;

beforeEach(function () {
    $this->travelTo(jkt('2026-12-07 17:31'));
    $this->dealer = Dealer::factory()->create();
    $this->admin = User::factory()->admin()->create(['dealer_id' => $this->dealer->id]);
    $this->sales = User::factory()->sales()->create(['dealer_id' => $this->dealer->id]);
    $this->supervisor = User::factory()->supervisor()->create(['dealer_id' => $this->dealer->id]);
    $this->team = Team::factory()->create(['dealer_id' => $this->dealer->id]);
    foreach ([$this->sales, $this->supervisor] as $user) {
        TeamMembership::factory()->create(['team_id' => $this->team->id, 'user_id' => $user->id, 'role' => $user->role]);
    }
    $customer = Customer::factory()->create(['dealer_id' => $this->dealer->id]);
    $customer->assignTo($this->sales);
    $this->deal = DealTransaction::create(['dealer_id' => $this->dealer->id, 'customer_id' => $customer->id, 'sales_id' => $this->sales->id,
        'team_id' => $this->team->id, 'vehicle_model' => 'Agya', 'vehicle_color' => 'Hitam', 'vehicle_ownership' => 'first_buyer', 'financing_type' => 'cash',
        'region_code' => '32.73', 'district_code' => '32.73.05']);
    $this->deal->stageHistories()->create(['to_stage' => PipelineStage::Lead, 'actor_id' => $this->sales->id, 'created_at' => now()]);
});

function jkt(string $at): CarbonImmutable
{
    return CarbonImmutable::parse($at, 'Asia/Jakarta');
}

/** Enters every stage up to $last at the current time, as a late Sales does. */
function enterUpTo(PipelineStage $last): void
{
    foreach ([PipelineStage::Prospect, PipelineStage::HotProspect, PipelineStage::Spk, PipelineStage::Do] as $stage) {
        advance($stage);
        if ($stage === $last) {
            return;
        }
    }
}

function advance(PipelineStage $stage, ?string $notes = null): void
{
    test()->deal->transitionTo($stage, test()->sales, $notes, match ($stage) {
        PipelineStage::Spk => ['booking_fee_confirmed' => true],
        PipelineStage::Do => ['po_confirmed' => true, 'dp_confirmed' => true, 'unit_confirmed' => true],
        default => [],
    });
}

function correctDates(array $data, ?User $actor = null): TestResponse
{
    $deal = test()->deal->fresh();
    $isDo = $deal->current_stage === PipelineStage::Do;

    return test()->actingAs($actor ?? test()->supervisor)->patchJson(route($isDo ? 'transactions.correct-do' : 'transactions.correct-spk-date', $deal), [
        ...($isDo ? ['do_event_id' => $deal->currentDoEvent()->id] : []),
        'do_version' => DoCorrection::version($deal), 'reason' => 'Sales telat input', ...$data]);
}

/** Jakarta days of the stages that count, by stage. */
function countedDays(): array
{
    $days = [];
    foreach ([PipelineStage::Prospect, PipelineStage::HotProspect, PipelineStage::Spk, PipelineStage::Do] as $stage) {
        for ($day = jkt('2026-12-01'); $day->month === 12; $day = $day->addDay()) {
            if (DealTransaction::query()->reachedStage($stage, $day, $day->addDay())->exists()) {
                $days[$stage->value][] = $day->day;
            }
        }
    }

    return $days;
}

it('moves SPK and DO back and pulls the stages entered late along', function () {
    $this->travelTo(jkt('2026-12-28 09:56'));
    enterUpTo(PipelineStage::Do);
    $before = $this->deal->fresh();
    $points = $this->deal->currentDoEvent()->sales_points;
    $this->travelTo(jkt('2026-12-29 10:00'));

    correctDates(['spk_date' => '2026-12-21', 'do_date' => '2026-12-24'])->assertRedirect()->assertSessionHasNoErrors();

    $deal = $this->deal->fresh();
    $do = $deal->currentDoEvent();
    expect(countedDays())->toBe(['prospect' => [21], 'hot_prospect' => [21], 'spk' => [21], 'do' => [24]])
        ->and($do->created_at->equalTo(jkt('2026-12-24 12:00')))->toBeTrue()
        ->and($do->recorded_at->equalTo(jkt('2026-12-28 09:56')))->toBeTrue()
        ->and($do->sales_points)->toBe($points)
        ->and($deal->progress_at->equalTo($do->created_at))->toBeTrue()
        ->and($deal->booking_fee_confirmed_at->equalTo(jkt('2026-12-21 12:00')))->toBeTrue()
        ->and($deal->last_activity_at->equalTo($before->last_activity_at))->toBeTrue()
        ->and($deal->stageHistories()->count())->toBe(5);
    $month = app(SalesPoints::class)->dealerMonthly($this->dealer->id, '2026-12', '2026-12')[$this->sales->id]['2026-12'];
    expect($month['units'])->toBe(1);

    $audit = AuditLog::where('action', 'transaction.do_corrected')->sole();
    expect($audit->actor_id)->toBe($this->supervisor->id)
        ->and($audit->metadata['context']['changes'])->toBe([
            'Tanggal Prospect: 28 Des 2026 → 21 Des 2026',
            'Tanggal Hot Prospect: 28 Des 2026 → 21 Des 2026',
            'Tanggal SPK: 28 Des 2026 → 21 Des 2026',
            'Tanggal DO: 28 Des 2026 → 24 Des 2026',
        ]);
    $stages = collect($this->getJson(route('transactions.show', $deal))->json('stages.data'));
    expect($stages->pluck('label')->all())->toBe(['Koreksi DO', 'SPK → DO', 'Hot Prospect → SPK', 'Prospect → Hot Prospect', 'Lead → Prospect', 'Lead'])
        ->and($stages[1]['recorded_at'])->toBe(jkt('2026-12-28 09:56')->utc()->toIso8601String());
});

it('fixes a deal that was moved back after its DO was cancelled', function () {
    $this->travelTo(jkt('2026-12-21 08:15'));
    enterUpTo(PipelineStage::Spk);
    $this->travelTo(jkt('2026-12-28 09:56'));
    advance(PipelineStage::Do);
    $this->travelTo(jkt('2026-12-29 08:24'));
    $this->actingAs($this->admin)->post(route('transactions.cancel-do', $this->deal), [
        'reason' => 'ganti tgl DO', 'do_event_id' => $this->deal->currentDoEvent()->id])->assertSessionHasNoErrors();
    $this->deal->refresh();
    $this->travelTo(jkt('2026-12-29 08:25'));
    advance(PipelineStage::HotProspect, 'pindah tgl DO');
    advance(PipelineStage::Spk);
    advance(PipelineStage::Do);

    correctDates(['spk_date' => '2026-12-24', 'do_date' => '2026-12-24'])->assertRedirect()->assertSessionHasNoErrors();

    expect(countedDays()['spk'])->toBe([24])->and(countedDays()['do'])->toBe([24])
        // The cancelled DO and its cancellation keep their dates.
        ->and($this->deal->stageHistories()->whereNotNull('reverses_stage_history_id')->sole()->created_at->equalTo(jkt('2026-12-29 08:24')))->toBeTrue();
});

it('corrects an SPK without DO and shows it in the history', function () {
    $this->travelTo(jkt('2026-12-28 10:00'));
    enterUpTo(PipelineStage::Spk);
    $this->travel(1)->minutes();

    $this->actingAs($this->supervisor)->getJson(route('transactions.show', $this->deal))->assertOk()
        ->assertJsonPath('can_correct_spk_date', true)->assertJsonPath('can_correct_do', false)
        ->assertJsonPath('date_correction.spk', '2026-12-28')->assertJsonPath('date_correction.do', null)
        ->assertJsonPath('date_correction.min', '2026-12-07')->assertJsonPath('date_correction.max', '2026-12-28')
        ->assertJsonPath('date_correction.earlier.2', ['label' => 'Hot Prospect', 'date' => '2026-12-28']);
    correctDates(['spk_date' => '2026-12-28'])->assertUnprocessable()->assertJsonValidationErrors(['spk_date' => 'belum diubah']);
    correctDates(['spk_date' => '2026-12-22'], $this->admin)->assertRedirect()->assertSessionHasNoErrors();

    $deal = $this->deal->fresh();
    expect(countedDays())->toBe(['prospect' => [22], 'hot_prospect' => [22], 'spk' => [22]])
        ->and($deal->progress_at->equalTo(jkt('2026-12-22 12:00')))->toBeTrue()
        ->and($deal->stageDateLimits()['min'])->toBe('2026-12-22');
    expect($this->getJson(route('transactions.show', $deal))->json('stages.data.0'))
        ->toMatchArray(['label' => 'Koreksi tanggal SPK', 'actor_name' => $this->admin->name]);
});

it('keeps the SPK counted when an earlier stage has a higher id or the lead is from the same day', function () {
    $this->travelTo(jkt('2026-12-28 10:00'));
    enterUpTo(PipelineStage::Spk);
    // Hot Prospect rows added afterwards by hand share the SPK instant minus a second, with a higher id.
    $this->deal->stageHistories()->create(['from_stage' => PipelineStage::Prospect, 'to_stage' => PipelineStage::HotProspect,
        'actor_id' => $this->admin->id, 'created_at' => now()->subSecond(), 'recorded_at' => now()]);

    correctDates(['spk_date' => '2026-12-07'])->assertRedirect()->assertSessionHasNoErrors();

    expect(countedDays())->toBe(['prospect' => [7], 'hot_prospect' => [7], 'spk' => [7]])
        ->and($this->deal->stageHistories()->reorder()->oldest('created_at')->oldest('id')->first()->to_stage)->toBe(PipelineStage::Lead);
});

it('keeps SPK before DO on the same day and reopens coaching on a later cancel', function () {
    $this->travelTo(jkt('2026-12-20 08:00'));
    enterUpTo(PipelineStage::Spk);
    $this->deal->comments()->create(['user_id' => $this->sales->id, 'body' => 'Siap DO']);
    $this->travelTo(jkt('2026-12-22 09:00'));
    advance(PipelineStage::Do);
    $this->travelTo(jkt('2026-12-23 09:00'));

    correctDates(['spk_date' => '2026-12-22'])->assertRedirect()->assertSessionHasNoErrors();

    $deal = $this->deal->fresh();
    expect($deal->currentDoEvent()->created_at->greaterThanOrEqualTo($deal->currentSpkEvent()->created_at))->toBeTrue()
        ->and(countedDays())->toMatchArray(['spk' => [22], 'do' => [22], 'hot_prospect' => [20]]);

    $this->actingAs($this->admin)->post(route('transactions.cancel-do', $deal), [
        'reason' => 'Batal', 'do_event_id' => $deal->currentDoEvent()->id])->assertSessionHasNoErrors();
    expect($deal->fresh()->coaching_closed_at)->toBeNull();
});

it('rejects dates outside the limits and changes nothing', function (array $data, string $field, string $message) {
    $this->travelTo(jkt('2026-12-20 10:00'));
    enterUpTo(PipelineStage::Do);
    $this->travelTo(jkt('2026-12-28 10:00'));
    $rows = $this->deal->stageHistories()->get()->toArray();

    correctDates($data)->assertUnprocessable()->assertJsonValidationErrors([$field => $message]);

    expect($this->deal->stageHistories()->get()->toArray())->toBe($rows)
        ->and(AuditLog::where('action', 'transaction.do_corrected')->exists())->toBeFalse();
})->with([
    'tomorrow' => [['do_date' => '2026-12-29'], 'do_date', 'tidak boleh setelah hari ini'],
    'before the lead' => [['spk_date' => '2026-12-06'], 'spk_date', 'paling awal 7 Des 2026'],
    'last month' => [['spk_date' => '2026-11-30'], 'spk_date', 'paling awal'],
    'SPK after DO' => [['spk_date' => '2026-12-21'], 'spk_date', 'tidak boleh setelah tanggal DO'],
    'DO before SPK' => [['do_date' => '2026-12-19'], 'do_date', 'tidak boleh setelah tanggal DO'],
    'wrong format' => [['do_date' => '24/12/2026'], 'do_date', 'format'],
    'no reason' => [['do_date' => '2026-12-21', 'reason' => ' '], 'reason', 'reason'],
    'valid date with an invalid field' => [['do_date' => '2026-12-21', 'vehicle_color' => ''], 'vehicle_color', 'tidak boleh dikosongkan'],
    'form opened before another correction' => [['do_date' => '2026-12-21', 'do_version' => 'lama'], 'do_version', 'berubah'],
]);

it('locks the dates of the previous month from the sixth but not its other DO data', function () {
    $this->travelTo(jkt('2026-12-31 23:50'));
    enterUpTo(PipelineStage::Do);
    $this->travelTo(jkt('2027-01-06 00:00'));

    correctDates(['do_date' => '2027-01-01'])->assertUnprocessable()->assertJsonValidationErrors(['do_date' => 'bulan yang sudah terkunci']);
    correctDates(['do_date' => '2026-12-30'], $this->admin)->assertUnprocessable()->assertJsonValidationErrors('do_date');
    correctDates(['do_date' => '2026-12-31', 'vehicle_color' => 'Putih'])->assertRedirect()->assertSessionHasNoErrors();
    expect($this->deal->fresh()->vehicle_color)->toBe('Putih');
    $this->getJson(route('transactions.show', $this->deal))->assertJsonPath('date_correction.spk', null)->assertJsonPath('date_correction.do', null);
});

it('leaves an SPK of a locked month alone while its DO can move', function () {
    $this->travelTo(jkt('2026-12-30 10:00'));
    enterUpTo(PipelineStage::Spk);
    $this->travelTo(jkt('2027-01-06 10:00'));
    expect($this->supervisor->can('correctSpkDate', $this->deal->fresh()))->toBeFalse();
    advance(PipelineStage::Do);

    correctDates(['spk_date' => '2027-01-02'])->assertUnprocessable()->assertJsonValidationErrors('spk_date');
    correctDates(['do_date' => '2027-01-02'])->assertRedirect()->assertSessionHasNoErrors();
    expect($this->deal->currentDoEvent()->created_at->equalTo(jkt('2027-01-02 12:00')))->toBeTrue();
});

it('moves a DO dated on the first back into the previous month', function () {
    $this->travelTo(jkt('2026-12-30 10:00'));
    enterUpTo(PipelineStage::Spk);
    $this->travelTo(jkt('2027-01-01 09:00'));
    advance(PipelineStage::Do);
    $this->travelTo(jkt('2027-01-05 23:59'));
    $this->actingAs($this->supervisor)->getJson(route('transactions.show', $this->deal))
        ->assertJsonPath('date_correction.spk', '2026-12-30')->assertJsonPath('date_correction.do', '2027-01-01')
        ->assertJsonPath('date_correction.min', '2026-12-07');

    correctDates(['do_date' => '2026-12-31'])->assertRedirect()->assertSessionHasNoErrors();

    $months = app(SalesPoints::class)->dealerMonthly($this->dealer->id, '2026-12', '2027-01')[$this->sales->id];
    expect($months['2026-12']['units'])->toBe(1)->and($months['2027-01']['units'] ?? 0)->toBe(0);
});

it('corrects an SPK of the previous month through the fifth', function () {
    $this->travelTo(jkt('2026-12-30 10:00'));
    enterUpTo(PipelineStage::Spk);
    $this->travelTo(jkt('2027-01-05 23:59'));

    correctDates(['spk_date' => '2026-12-28'])->assertRedirect()->assertSessionHasNoErrors();
    expect(countedDays()['spk'])->toBe([28]);
    $this->travelTo(jkt('2027-01-06 00:00'));
    correctDates(['spk_date' => '2026-12-27'])->assertForbidden();
});

it('keeps an SPK two months back locked while its DO of the previous month can move', function () {
    $this->deal->forceFill(['created_at' => jkt('2026-11-10 10:00')->utc()])->save();
    $this->deal->stageHistories()->update(['created_at' => jkt('2026-11-10 10:00')->utc()]);
    $this->travelTo(jkt('2026-11-20 10:00'));
    enterUpTo(PipelineStage::Spk);
    $this->travelTo(jkt('2026-12-20 10:00'));
    advance(PipelineStage::Do);
    $this->travelTo(jkt('2027-01-03 10:00'));

    correctDates(['spk_date' => '2026-12-02'])->assertUnprocessable()->assertJsonValidationErrors(['spk_date' => 'bulan yang sudah terkunci']);
    correctDates(['do_date' => '2026-12-21'])->assertRedirect()->assertSessionHasNoErrors();
    expect(countedDays()['do'])->toBe([21]);
});

it('is for the dealer Admin and the Supervisor of the Sales', function () {
    $this->travelTo(jkt('2026-12-28 10:00'));
    enterUpTo(PipelineStage::Spk);
    $others = [$this->sales, User::factory()->supervisor()->create(['dealer_id' => $this->dealer->id]),
        User::factory()->branchManager()->create(['dealer_id' => $this->dealer->id]),
        User::factory()->admin()->create(['dealer_id' => Dealer::factory()->create()->id])];

    foreach ($others as $actor) {
        correctDates(['spk_date' => '2026-12-22'], $actor)->assertForbidden();
    }
    $this->actingAs($this->sales)->getJson(route('transactions.show', $this->deal))
        ->assertJsonPath('can_correct_spk_date', false)->assertJsonPath('date_correction', null)->assertJsonPath('do_version', null);
    expect(countedDays()['spk'])->toBe([28]);
});
