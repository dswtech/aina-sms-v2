<?php

use App\Enums\PipelineStage;
use App\Models\AuditLog;
use App\Models\Customer;
use App\Models\Dealer;
use App\Models\DealTransaction;
use App\Models\User;
use App\Services\TransactionMasters;
use Carbon\CarbonImmutable;
use Illuminate\Testing\TestResponse;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-01-02 10:00', 'Asia/Jakarta'));
    $this->dealer = Dealer::factory()->create();
    TransactionMasters::initializeVehicles($this->dealer->id);
    $this->sales = User::factory()->sales()->create(['dealer_id' => $this->dealer->id]);
    $this->customer = Customer::factory()->create(['dealer_id' => $this->dealer->id, 'gender' => 'L', 'address' => 'Jalan Lama',
        'occupation' => 'employee', 'region_code' => '32.73', 'district_code' => '32.73.05', 'other_city' => null]);
    $this->customer->assignTo($this->sales);
    $this->deal = DealTransaction::create(['dealer_id' => $this->dealer->id, 'customer_id' => $this->customer->id, 'sales_id' => $this->sales->id,
        'vehicle_model' => 'Avanza', 'region_code' => '32.73', 'district_code' => '32.73.05', 'current_stage' => PipelineStage::HotProspect]);
});

function toSpk(array $data = []): TestResponse
{
    return test()->actingAs(test()->sales)->patchJson(route('transactions.stage', test()->deal),
        ['to_stage' => 'spk', 'booking_fee_confirmed' => true, ...$data]);
}

function stageFieldAudits()
{
    return AuditLog::where('action', 'transaction.stage_fields_changed');
}

it('records old and new values that change with the stage', function () {
    toSpk(['vehicle_model' => 'Veloz', 'customer' => ['address' => 'Jalan Baru']])->assertRedirect();

    $log = stageFieldAudits()->sole();
    expect($log->metadata['before'])->toBe(['customer.address' => 'Jalan Lama', 'vehicle_model' => 'Avanza'])
        ->and($log->metadata['after'])->toBe(['customer.address' => 'Jalan Baru', 'vehicle_model' => 'Veloz'])
        ->and($log->metadata['context'])->toBe([
            'transaction_public_id' => $this->deal->public_id,
            'stage_history_id' => $this->deal->stageHistories()->reorder()->latest('id')->value('id'),
        ])
        ->and($log->subject_public_id)->toBe($this->customer->public_id)
        ->and($log->actor_id)->toBe($this->sales->id);
});

it('keeps customer and transaction area apart', function () {
    $empty = ['region_code' => null, 'district_code' => null];
    $this->customer->update($empty);
    $this->deal->update($empty);

    toSpk(['customer' => ['area' => ['region_code' => '32.73', 'district_code' => '32.73.03']]])->assertRedirect();

    expect(stageFieldAudits()->sole()->metadata['after'])->toMatchArray([
        'customer.region_code' => '32.73', 'customer.district_code' => '32.73.03', 'region_code' => '32.73', 'district_code' => '32.73.03',
    ]);
});

it('records nothing extra when only the stage changes', function () {
    toSpk()->assertRedirect();

    expect($this->deal->fresh()->current_stage)->toBe(PipelineStage::Spk)->and(stageFieldAudits()->count())->toBe(0);
});

it('leaves no audit when the stage change is rejected', function () {
    toSpk(['booking_fee_confirmed' => null, 'customer' => ['address' => 'Jalan Baru']])->assertUnprocessable();

    expect(stageFieldAudits()->count())->toBe(0)->and($this->customer->fresh()->address)->toBe('Jalan Lama');
});

it('skips the audit when a transaction is saved unchanged', function () {
    $this->deal->update(['expected_closing_month' => '2027-02-01']);
    $audits = fn (): int => AuditLog::where('action', 'transaction.metadata_updated')->count();
    $this->actingAs($this->sales);

    $this->travel(5)->minutes();
    $this->patchJson(route('transactions.update', $this->deal), ['vehicle_model' => 'Avanza'])->assertRedirect();
    $this->patchJson(route('transactions.closing-month', $this->deal), ['expected_closing_month' => '2027-02'])->assertRedirect();
    expect($audits())->toBe(0);

    $this->patchJson(route('transactions.update', $this->deal), ['vehicle_model' => 'Veloz'])->assertRedirect();
    expect($audits())->toBe(1);
    $this->patchJson(route('transactions.closing-month', $this->deal), ['expected_closing_month' => '2027-03'])->assertRedirect();
    expect($audits())->toBe(2);
});
