<?php

use App\Enums\PipelineStage;
use App\Models\Customer;
use App\Models\Dealer;
use App\Models\DealTransaction;
use App\Models\Team;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

beforeEach(function () {
    // Cancel DO is only allowed in the month of the DO.
    $this->travelTo(now('Asia/Jakarta')->setDate(2026, 11, 20));
    $this->dealer = Dealer::factory()->create();
    $this->admin = User::factory()->admin()->create(['dealer_id' => $this->dealer->id]);
    $this->sales = User::factory()->sales()->create(['dealer_id' => $this->dealer->id]);
});

function buyerDo($t, ?string $born = null, array $attrs = [], string $when = '2026-11-10 03:00:00', ?string $gender = 'L', array $options = [], ?string $occupation = 'employee'): DealTransaction
{
    $customer = Customer::factory()->create(['dealer_id' => $t->dealer->id, 'name' => 'Pembeli Rahasia']);
    $customer->assignTo($t->sales);
    $deal = DealTransaction::create(['dealer_id' => $t->dealer->id, 'customer_id' => $customer->id, 'sales_id' => $t->sales->id,
        'vehicle_model' => 'Avanza', 'vehicle_color' => 'Hitam', 'current_stage' => PipelineStage::Spk, 'financing_type' => 'cash',
        'region_code' => '32.73', 'district_code' => '32.73.05', ...$attrs]);
    $deal->transitionTo(PipelineStage::Do, $t->admin, 'Uji', ['vehicle_ownership' => 'first_buyer', 'po_confirmed' => true,
        'dp_confirmed' => true, 'unit_confirmed' => true, ...$options])->forceFill(['created_at' => $when])->save();
    // Written after the DO: older DO may lack what a new one requires.
    $customer->forceFill(['birth_date' => $born, 'gender' => $gender, 'occupation' => $occupation])->save();

    return $deal;
}

function buyerReport($t, string $query = 'from=2026-11&to=2026-11', ?User $as = null): array
{
    return $t->actingAs($as ?? $t->admin)->get("/analytics/buyer-profile?$query")->assertOk()->viewData('page')['props']['report'];
}

/** @return array<string, int> */
function buyerCounts(array $report, string $list): array
{
    return array_column($report[$list], 'count', 'id');
}

it('buckets age at the DO date', function () {
    foreach (['2001-11-10', '2001-11-11', '1971-11-10', '1970-11-10', '2007-01-01', null, '2027-01-01'] as $born) {
        buyerDo($this, $born);
    }

    $report = buyerReport($this);
    expect(buyerCounts($report, 'age'))->toBe(['lt20' => 1, '20-24' => 1, '25-29' => 1, '30-34' => 0, '35-39' => 0,
        '40-44' => 0, '45-49' => 0, '50-55' => 1, 'gt55' => 1])
        ->and($report['total'])->toBe(7);
});

it('splits gender payment and ownership and drops cancelled DO', function () {
    $first = buyerDo($this);
    $acc = DB::table('leasing_companies')->where('dealer_id', $this->dealer->id)->where('code', 'acc')->value('id');
    buyerDo($this, attrs: ['financing_type' => 'credit', 'leasing_id' => $acc, 'insurance_type' => 'all_risk'], gender: 'P', options: ['vehicle_ownership' => 'trade_in']);
    $cancelled = buyerDo($this, when: '2026-11-11 03:00:00');
    // Payment is read from the DO snapshot, not the live deal.
    $first->forceFill(['financing_type' => 'credit'])->save();
    $this->actingAs($this->admin)->post("/transactions/{$cancelled->public_id}/cancel-do", ['reason' => 'batal', 'do_event_id' => $cancelled->currentDoEvent()->id]);

    $report = buyerReport($this);
    expect($report['total'])->toBe(2)
        ->and(buyerCounts($report, 'gender'))->toBe(['L' => 1, 'P' => 1])
        ->and(buyerCounts($report, 'payment'))->toBe(['cash' => 1, 'credit' => 1])
        ->and(buyerCounts($report, 'ownership'))->toBe(['first_buyer' => 1, 'additional' => 0, 'trade_in' => 1]);
});

it('uses Jakarta months', function () {
    buyerDo($this, when: '2026-11-30 20:00:00');

    expect(buyerReport($this)['total'])->toBe(0)
        ->and(buyerReport($this, 'from=2026-12&to=2026-12')['total'])->toBe(1);
});

it('filters by model and keeps a chosen model that has no DO', function () {
    buyerDo($this);
    buyerDo($this, attrs: ['vehicle_model' => 'Rush']);

    $rush = buyerReport($this, 'from=2026-11&to=2026-11&model=Rush');
    expect($rush['total'])->toBe(1)->and($rush['model'])->toBe('Rush')->and($rush['models'])->toBe(['Avanza', 'Rush']);

    $none = buyerReport($this, 'from=2026-11&to=2026-11&model=Veloz');
    expect($none['total'])->toBe(0)->and($none['models'])->toBe(['Avanza', 'Rush', 'Veloz']);
});

it('scopes to the actor, denies sales, and sends no customer data', function () {
    $team = Team::factory()->create(['dealer_id' => $this->dealer->id]);
    $spv = User::factory()->supervisor()->create(['dealer_id' => $this->dealer->id]);
    $team->memberships()->create(['user_id' => $spv->id, 'role' => 'supervisor', 'started_at' => now()]);
    buyerDo($this, '1990-05-05', ['team_id' => $team->id]);
    buyerDo($this, '1990-05-05');

    expect(buyerReport($this, as: $spv)['total'])->toBe(1);
    $all = buyerReport($this);
    expect($all['total'])->toBe(2)
        ->and(json_encode($all))->not->toContain('Rahasia')->not->toContain('1990-05-05');
    $this->actingAs($this->sales)->get('/analytics/buyer-profile')->assertForbidden();
});

it('keeps a chosen model on a period without any DO', function () {
    $report = buyerReport($this, 'from=2026-01&to=2026-01&model=Agya');

    expect($report['total'])->toBe(0)->and($report['models'])->toBe(['Agya']);
});

it('counts occupations and leaves blanks out of that chart only', function () {
    buyerDo($this, '1990-05-05', occupation: 'teacher');
    buyerDo($this, '1990-05-05', occupation: null);
    buyerDo($this, '1990-05-05', gender: null);

    $report = buyerReport($this);
    expect($report['total'])->toBe(3)
        ->and(buyerCounts($report, 'occupation'))->toBe(['farmer' => 0, 'employee' => 1, 'civil-servant' => 0,
            'teacher' => 1, 'entrepreneur' => 0, 'others' => 0])
        ->and(array_column($report['occupation'], 'label'))->toBe(['Petani', 'Karyawan', 'PNS', 'Guru', 'Wiraswasta', 'Lainnya'])
        ->and(array_sum(buyerCounts($report, 'gender')))->toBe(2)
        ->and(array_sum(buyerCounts($report, 'age')))->toBe(3)
        ->and(json_encode($report))->not->toContain('unknown');
});
