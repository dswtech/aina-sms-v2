<?php

use App\Enums\PipelineStage;
use App\Models\Customer;
use App\Models\Dealer;
use App\Models\DealTransaction;
use App\Models\User;
use App\Services\SalesPoints;
use Carbon\CarbonImmutable;
use Illuminate\Testing\TestResponse;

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

/** Realized units of the Sales per month, December 2026 and January 2027. */
function unitsByMonth(): array
{
    $months = app(SalesPoints::class)->dealerMonthly(test()->dealer->id, '2026-12', '2027-01')[test()->sales->id] ?? [];

    return [$months['2026-12']['units'] ?? 0, $months['2027-01']['units'] ?? 0];
}

it('reaches the previous month through the fifth', function (string $now) {
    $this->travelTo(CarbonImmutable::parse($now, 'Asia/Jakarta'));

    moveStage('spk', '2026-12-31')->assertRedirect()->assertSessionHasNoErrors();
    moveStage('do', '2026-12-31')->assertRedirect()->assertSessionHasNoErrors();

    expect(unitsByMonth())->toBe([1, 0]);
})->with(['2027-01-01 00:05', '2027-01-05 23:59']);

it('locks the previous month from the sixth', function () {
    $this->travelTo(CarbonImmutable::parse('2027-01-06 00:00', 'Asia/Jakarta'));

    moveStage('spk', '2026-12-31')->assertUnprocessable()
        ->assertJsonValidationErrors(['stage_date' => 'Tanggal SPK di luar batas. Paling awal 1 Jan 2027.']);
    expect($this->deal->fresh()->current_stage)->toBe(PipelineStage::HotProspect);
    moveStage('spk', '2027-01-01')->assertRedirect();
    expect(lastEventAt())->toBe('2027-01-01 12:00');
});

it('never reaches two months back', function () {
    $this->deal->stageHistories()->update(['created_at' => '2026-11-20 03:00:00']);
    $this->travelTo(CarbonImmutable::parse('2027-01-03 10:00', 'Asia/Jakarta'));

    expect($this->deal->fresh()->stageDateLimits())->toBe(['min' => '2026-12-01', 'max' => '2027-01-03', 'note' => 'Paling awal 1 Des 2026.']);
    moveStage('spk', '2026-11-30')->assertUnprocessable()->assertJsonValidationErrors('stage_date');
});

it('keeps one unit in the previous month when its DO is cancelled and recorded again', function () {
    moveStage('spk', '2026-12-28')->assertRedirect();
    $this->travelTo(CarbonImmutable::parse('2026-12-30 10:00', 'Asia/Jakarta'));
    moveStage('do', null)->assertRedirect();
    $this->travelTo(CarbonImmutable::parse('2027-01-04 10:00', 'Asia/Jakarta'));

    $this->actingAs($this->admin)->post(route('transactions.cancel-do', $this->deal), [
        'reason' => 'Salah tanggal', 'do_event_id' => $this->deal->fresh()->currentDoEvent()->id])->assertRedirect()->assertSessionHasNoErrors();
    expect(unitsByMonth())->toBe([0, 0]);
    moveStage('do', '2026-12-31')->assertRedirect()->assertSessionHasNoErrors();

    expect(unitsByMonth())->toBe([1, 0]);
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
