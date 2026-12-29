<?php

use App\Enums\PipelineStage;
use App\Models\Customer;
use App\Models\Dealer;
use App\Models\DealTransaction;
use App\Models\FollowUp;
use App\Models\StageHistory;
use App\Models\Team;
use App\Models\TeamMembership;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Validation\ValidationException;

uses(RefreshDatabase::class);

it('requires a fresh checklist and audits DO cancellation', function () {
    $dealer = Dealer::factory()->create();
    $sales = User::factory()->sales()->create(['dealer_id' => $dealer->id]);
    $admin = User::factory()->admin()->create(['dealer_id' => $dealer->id]);
    $customer = Customer::factory()->create(['dealer_id' => $dealer->id]);
    $deal = DealTransaction::create([
        'region_code' => '32.17', 'district_code' => '32.17.08',
        'dealer_id' => $dealer->id, 'sales_id' => $sales->id,
        'customer_id' => $customer->id, 'vehicle_model' => 'DO test', 'vehicle_color' => 'Hitam', 'vehicle_ownership' => 'first_buyer', 'financing_type' => 'cash',
        'current_stage' => PipelineStage::Spk,
    ]);
    $stage = route('transactions.stage', $deal);
    $checklist = ['po_confirmed' => true, 'dp_confirmed' => true, 'unit_confirmed' => true];
    for ($mask = 0; $mask < 7; $mask++) {
        $submitted = [];
        foreach (array_keys($checklist) as $index => $key) {
            $submitted[$key] = (bool) ($mask & (1 << $index));
        }
        $this->actingAs($sales)->patchJson($stage, ['to_stage' => 'do', 'stage_event_id' => 0, ...$submitted])->assertUnprocessable();
    }
    expect($deal->fresh()->current_stage)->toBe(PipelineStage::Spk)
        ->and($deal->stageHistories()->count())->toBe(0);
    $this->patchJson($stage, ['to_stage' => 'delivery'])->assertUnprocessable()->assertJsonValidationErrors('to_stage');
    $this->patch($stage, ['to_stage' => 'do', 'stage_event_id' => 0, ...$checklist])->assertRedirect()->assertSessionHasNoErrors();
    $original = $deal->stageHistories()->sole();
    expect($original->only(array_keys($checklist)))->toBe($checklist)
        ->and($original->actor_id)->toBe($sales->id);

    $cancel = route('transactions.cancel-do', $deal);
    $this->postJson($cancel, ['reason' => 'Salah catat'])->assertForbidden();
    $this->actingAs($admin)->postJson($cancel, ['reason' => '  '])->assertUnprocessable();
    $this->post($cancel, ['reason' => 'Salah catat', 'do_event_id' => $original->id])->assertRedirect()->assertSessionHasNoErrors();
    $this->postJson($cancel, ['reason' => 'Ulang'])->assertForbidden();
    $correction = $deal->stageHistories()->whereNotNull('reverses_stage_history_id')->sole();
    expect($correction->reverses_stage_history_id)->toBe($original->id)
        ->and($correction->notes)->toBe('Salah catat')
        ->and($correction->actor_id)->toBe($admin->id)
        ->and($deal->fresh()->current_stage)->toBe(PipelineStage::Spk);

    $this->actingAs($sales)->patchJson($stage, ['to_stage' => 'do', 'stage_event_id' => $correction->id])->assertUnprocessable();
    $this->patchJson($stage, ['to_stage' => 'do', 'stage_event_id' => 0, ...$checklist])
        ->assertUnprocessable()->assertJsonValidationErrors('stage_event_id');
    $this->patch($stage, ['to_stage' => 'do', 'stage_event_id' => $correction->id, ...$checklist])->assertRedirect()->assertSessionHasNoErrors();
    $this->patchJson($stage, ['to_stage' => 'do', 'stage_event_id' => $correction->id, ...$checklist])->assertForbidden();
    $this->actingAs($admin)->postJson($cancel, ['reason' => 'Permintaan lama', 'do_event_id' => $original->id])
        ->assertUnprocessable()->assertJsonValidationErrors('do_event_id');
    // DO is the final stage now: no further move, and the retired Delivery value is rejected.
    $this->actingAs($sales)->patchJson($stage, ['to_stage' => 'lost', 'lost_reason' => 'other'])->assertForbidden();
    $this->patchJson($stage, ['to_stage' => 'delivery'])->assertUnprocessable()->assertJsonValidationErrors('to_stage');
    expect($deal->fresh()->current_stage)->toBe(PipelineStage::Do)
        ->and($deal->stageHistories()->count())->toBe(3)
        ->and($deal->fresh()->current_stage->isClosed())->toBeTrue();
});

it('limits DO to authorized Sales and Supervisors', function () {
    $dealer = Dealer::factory()->create();
    $team = Team::factory()->create(['dealer_id' => $dealer->id]);
    $sales = User::factory()->sales()->create(['dealer_id' => $dealer->id]);
    $supervisor = User::factory()->supervisor()->create(['dealer_id' => $dealer->id]);
    foreach ([$sales, $supervisor] as $user) {
        TeamMembership::factory()->create(['team_id' => $team->id, 'user_id' => $user->id, 'role' => $user->role, 'ended_at' => null]);
    }
    $deal = DealTransaction::create([
        'region_code' => '32.17', 'district_code' => '32.17.08',
        'dealer_id' => $dealer->id, 'team_id' => $team->id, 'sales_id' => $sales->id,
        'customer_id' => Customer::factory()->create(['dealer_id' => $dealer->id])->id,
        'vehicle_model' => 'DO scope test', 'vehicle_color' => 'Hitam', 'financing_type' => 'cash',
    ]);
    $path = route('transactions.stage', $deal);
    $payload = ['to_stage' => 'do', 'stage_event_id' => 0, 'vehicle_ownership' => 'first_buyer', 'po_confirmed' => true, 'dp_confirmed' => true, 'unit_confirmed' => true];
    $this->actingAs($supervisor)->patchJson($path, $payload)->assertUnprocessable();
    $deal->update(['current_stage' => PipelineStage::Spk]);
    $otherSupervisor = User::factory()->supervisor()->create(['dealer_id' => $dealer->id]);
    $admin = User::factory()->admin()->create(['dealer_id' => $dealer->id]);
    $foreignAdmin = User::factory()->admin()->create();
    foreach ([$otherSupervisor, $admin, User::factory()->sales()->create()] as $unauthorized) {
        $this->actingAs($unauthorized)->patchJson($path, $payload)->assertForbidden();
    }
    $this->actingAs($supervisor)->patch($path, $payload)->assertRedirect()->assertSessionHasNoErrors();
    $this->actingAs($foreignAdmin)->postJson(route('transactions.cancel-do', $deal), ['reason' => 'Asing'])->assertForbidden();
    expect($deal->fresh()->current_stage)->toBe(PipelineStage::Do);
});

it('requires vehicle_model, vehicle_color, financing_type, and credit leasing/insurance before DO', function () {
    $dealer = Dealer::factory()->create();
    $sales = User::factory()->sales()->create(['dealer_id' => $dealer->id]);
    $deal = DealTransaction::create([
        'region_code' => '32.17', 'district_code' => '32.17.08',
        'dealer_id' => $dealer->id, 'sales_id' => $sales->id,
        'customer_id' => Customer::factory()->create(['dealer_id' => $dealer->id])->id,
        'vehicle_model' => 'DO validation test', 'vehicle_ownership' => 'first_buyer',
        'current_stage' => PipelineStage::Spk,
    ]);
    $checklist = ['po_confirmed' => true, 'dp_confirmed' => true, 'unit_confirmed' => true];

    $deal->update(['vehicle_color' => null]);
    expect(fn () => $deal->fresh()->transitionTo(PipelineStage::Do, $sales, null, $checklist))
        ->toThrow(InvalidArgumentException::class, 'Warna kendaraan wajib diisi untuk tahap DO.');

    $deal->update(['vehicle_color' => 'Hitam', 'financing_type' => null]);
    expect(fn () => $deal->fresh()->transitionTo(PipelineStage::Do, $sales, null, $checklist))
        ->toThrow(InvalidArgumentException::class, 'Pembiayaan wajib ditentukan sebelum tahap DO.');

    $deal->update(['financing_type' => 'credit', 'leasing_id' => null, 'financing_other_name' => null, 'insurance_type' => null]);
    expect(fn () => $deal->fresh()->transitionTo(PipelineStage::Do, $sales, null, $checklist))
        ->toThrow(InvalidArgumentException::class, 'Leasing wajib dipilih untuk pembiayaan kredit sebelum tahap DO.');

    $deal->update(['financing_other_name' => 'Leasing Lain', 'insurance_type' => null]);
    expect(fn () => $deal->fresh()->transitionTo(PipelineStage::Do, $sales, null, $checklist))
        ->toThrow(InvalidArgumentException::class, 'Asuransi wajib dipilih untuk pembiayaan kredit sebelum tahap DO.');

    $deal->update(['insurance_type' => 'all_risk']);
    $history = $deal->fresh()->transitionTo(PipelineStage::Do, $sales, null, $checklist);
    expect($history->to_stage)->toBe(PipelineStage::Do);
});

/** @return array{deal: DealTransaction, sales: User, admin: User} */
function spkDealForDo(): array
{
    $dealer = Dealer::factory()->create();
    $sales = User::factory()->sales()->create(['dealer_id' => $dealer->id]);
    $admin = User::factory()->admin()->create(['dealer_id' => $dealer->id]);
    $deal = DealTransaction::create([
        'region_code' => '32.17', 'district_code' => '32.17.08',
        'dealer_id' => $dealer->id, 'sales_id' => $sales->id,
        'customer_id' => Customer::factory()->create(['dealer_id' => $dealer->id])->id,
        'vehicle_model' => 'DO month test', 'vehicle_color' => 'Hitam', 'vehicle_ownership' => 'first_buyer', 'financing_type' => 'cash',
        'current_stage' => PipelineStage::Spk,
    ]);

    return ['deal' => $deal, 'sales' => $sales, 'admin' => $admin];
}

function recordDo(DealTransaction $deal, User $actor): StageHistory
{
    return $deal->fresh()->transitionTo(PipelineStage::Do, $actor, null, ['po_confirmed' => true, 'dp_confirmed' => true, 'unit_confirmed' => true]);
}

function followUpFor(DealTransaction $deal, User $sales, string $status): FollowUp
{
    return FollowUp::create([
        'customer_id' => $deal->customer_id, 'deal_transaction_id' => $deal->id,
        'assigned_to_id' => $sales->id, 'created_by_id' => $sales->id,
        'scheduled_at' => now()->addDays(3), 'plan_notes' => 'Telepon', 'status' => $status,
    ]);
}

it('cancels pending follow-ups when a deal reaches DO', function () {
    ['deal' => $deal, 'sales' => $sales] = spkDealForDo();
    $pending = followUpFor($deal, $sales, 'pending');
    $completed = followUpFor($deal, $sales, 'completed');

    recordDo($deal, $sales);

    expect($pending->fresh()->status)->toBe('cancelled')
        ->and($pending->fresh()->cancel_reason)->toBe('Transaksi DO')
        ->and($completed->fresh()->status)->toBe('completed');
});

it('lets Admin cancel a DO through the fifth of the next Jakarta month', function () {
    ['deal' => $deal, 'sales' => $sales, 'admin' => $admin] = spkDealForDo();
    $this->travelTo(CarbonImmutable::parse('2026-10-31 23:59', 'Asia/Jakarta'));
    $event = recordDo($deal, $sales);
    $this->travelTo(CarbonImmutable::parse('2026-11-05 23:59', 'Asia/Jakarta'));
    expect($admin->can('cancelDo', $deal->fresh()))->toBeTrue();

    $this->travelTo(CarbonImmutable::parse('2026-11-06 00:00', 'Asia/Jakarta'));
    expect($admin->can('cancelDo', $deal->fresh()))->toBeFalse();
    $this->actingAs($admin)->postJson(route('transactions.cancel-do', $deal), ['reason' => 'Terlambat', 'do_event_id' => $event->id])->assertForbidden();
});

it('allows cancelling a DO recorded earlier in the same Jakarta month', function () {
    ['deal' => $deal, 'sales' => $sales, 'admin' => $admin] = spkDealForDo();
    $this->travelTo(CarbonImmutable::parse('2026-11-01 00:00', 'Asia/Jakarta'));
    recordDo($deal, $sales);

    $this->travelTo(CarbonImmutable::parse('2026-11-30 23:59', 'Asia/Jakarta'));
    expect($admin->can('cancelDo', $deal->fresh()))->toBeTrue();
});

it('uses the active DO event after a cancel and re-record', function () {
    ['deal' => $deal, 'sales' => $sales, 'admin' => $admin] = spkDealForDo();
    $this->travelTo(CarbonImmutable::parse('2026-10-20 10:00', 'Asia/Jakarta'));
    $first = recordDo($deal, $sales);
    $this->travelTo(CarbonImmutable::parse('2026-10-21 10:00', 'Asia/Jakarta'));
    $this->actingAs($admin)->post(route('transactions.cancel-do', $deal), ['reason' => 'Salah catat', 'do_event_id' => $first->id])->assertSessionHasNoErrors();
    $this->travelTo(CarbonImmutable::parse('2026-11-02 10:00', 'Asia/Jakarta'));
    recordDo($deal, $sales);

    $this->travelTo(CarbonImmutable::parse('2026-11-15 10:00', 'Asia/Jakarta'));
    expect($admin->can('cancelDo', $deal->fresh()))->toBeTrue();
});

it('requires birth date, gender, and occupation before DO and saves them with it', function () {
    $dealer = Dealer::factory()->create();
    $sales = User::factory()->sales()->create(['dealer_id' => $dealer->id]);
    $customer = Customer::factory()->create(['dealer_id' => $dealer->id, 'birth_date' => null, 'gender' => null, 'occupation' => null]);
    $deal = DealTransaction::create(['region_code' => '32.17', 'district_code' => '32.17.08', 'dealer_id' => $dealer->id,
        'sales_id' => $sales->id, 'customer_id' => $customer->id, 'vehicle_model' => 'DO profile test', 'vehicle_color' => 'Hitam',
        'vehicle_ownership' => 'first_buyer', 'financing_type' => 'cash', 'current_stage' => PipelineStage::Spk]);
    $send = fn (array $profile) => $this->actingAs($sales)->patchJson(route('transactions.stage', $deal), ['to_stage' => 'do',
        'stage_event_id' => 0, 'po_confirmed' => true, 'dp_confirmed' => true, 'unit_confirmed' => true, 'customer' => $profile]);

    $send([])->assertUnprocessable()->assertJsonValidationErrors(['customer.gender' => 'Gender wajib diisi.',
        'customer.birth_date' => 'Tanggal lahir wajib diisi untuk tahap DO.', 'customer.occupation' => 'Pekerjaan wajib diisi untuk tahap DO.']);
    // A rejected DO keeps nothing of what came with it.
    $send(['gender' => 'P', 'occupation' => 'teacher'])->assertJsonValidationErrors('customer.birth_date')
        ->assertJsonMissingValidationErrors(['customer.gender', 'customer.occupation']);
    expect($customer->fresh()->gender)->toBeNull()->and($deal->fresh()->current_stage)->toBe(PipelineStage::Spk);

    $send(['gender' => 'P', 'occupation' => 'teacher', 'birth_date' => '1990-05-17'])->assertRedirect();
    expect($deal->fresh()->current_stage)->toBe(PipelineStage::Do)
        ->and($customer->fresh()->birth_date->toDateString())->toBe('1990-05-17')
        ->and($customer->fresh()->occupation)->toBe('teacher');
});

it('rejects DO while the stored birth date makes the buyer younger than 17', function () {
    ['deal' => $deal, 'sales' => $sales] = spkDealForDo();
    // Stored before the rule, or through the CSV import.
    $deal->customer->forceFill(['birth_date' => now()->subDay()])->save();

    expect(fn () => recordDo($deal, $sales))->toThrow(ValidationException::class, 'Umur pembeli minimal 17 tahun. Periksa tanggal lahir.');
    expect($deal->fresh()->current_stage)->toBe(PipelineStage::Spk);
});
