<?php

use App\Enums\PipelineStage;
use App\Models\Customer;
use App\Models\Dealer;
use App\Models\DealTransaction;
use App\Models\User;
use App\Services\SalesPointRules;
use App\Services\TransactionMasters;
use Illuminate\Support\Facades\DB;

function pointsOf(int $dealerId, string $model): int
{
    return (int) DB::table('vehicle_models')->where('dealer_id', $dealerId)->where('name', $model)->value('sales_points');
}

it('seeds SK rules and vehicle points for existing dealers', function () {
    $dealer = Dealer::factory()->create();
    SalesPointRules::initialize($dealer->id, '2026-11');
    TransactionMasters::initializeVehicles($dealer->id);

    $rules = SalesPointRules::for($dealer->id, '2026-11');
    expect($rules->categories['silver']['monthly_target'])->toBe(30)
        ->and($rules->categories['platinum']['stay_minimum'])->toBe(360)
        ->and($rules->categories['platinum']['promote_minimum'])->toBeNull()
        ->and($rules->categories['trainee']['extended_minimum'])->toBe(80)
        ->and($rules->categories['silver']['promote_minimum'])->toBe(181)
        ->and(array_key_exists('evaluation_minimum', $rules->categories['silver']))->toBeFalse()
        ->and($rules->fleet_points)->toBe(15)
        ->and($rules->fleet_min_units)->toBe(3)
        ->and(SalesPointRules::for($dealer->id, '2026-10'))->toBeNull();

    foreach (['Avanza' => 15, 'Fortuner' => 25, 'Hilux Rangga' => 15, 'Hilux Double Cab' => 20, 'Innova Zenix' => 15,
        'Corolla Cross' => 15, 'Calya' => 10, 'Alphard' => 25, 'Veloz' => 0, 'Hiace' => 0] as $model => $points) {
        expect(pointsOf($dealer->id, $model))->toBe($points, $model);
    }
});

it('keeps admin-edited vehicle points when catalog initialization reruns', function () {
    $dealer = Dealer::factory()->create();
    TransactionMasters::initializeVehicles($dealer->id);
    DB::table('vehicle_models')->where('dealer_id', $dealer->id)->where('name', 'Avanza')->update(['sales_points' => 99]);

    TransactionMasters::initializeVehicles($dealer->id);

    expect(pointsOf($dealer->id, 'Avanza'))->toBe(99);
});

it('seeds rules for a newly created dealer', function () {
    $dealer = Dealer::factory()->create();

    expect(SalesPointRules::for($dealer->id, now('Asia/Jakarta')->format('Y-m')))->not->toBeNull();
});

it('backfills realized DO points from the vehicle master', function () {
    $dealer = Dealer::factory()->create();
    TransactionMasters::initializeVehicles($dealer->id);
    $sales = User::factory()->sales()->create(['dealer_id' => $dealer->id]);
    $customer = Customer::factory()->create(['dealer_id' => $dealer->id]);
    $history = function (string $model, string $to) use ($dealer, $sales, $customer) {
        $deal = DealTransaction::create(['dealer_id' => $dealer->id, 'customer_id' => $customer->id, 'sales_id' => $sales->id,
            'vehicle_model' => $model, 'current_stage' => PipelineStage::Do]);

        return $deal->stageHistories()->create(['from_stage' => 'spk', 'to_stage' => $to, 'actor_id' => $sales->id,
            'created_at' => now(), 'po_confirmed' => true, 'dp_confirmed' => true, 'unit_confirmed' => true]);
    };
    $known = $history('Fortuner', 'do');
    $unknown = $history('Model uji', 'do');
    $other = $history('Fortuner', 'spk');
    DB::table('stage_histories')->update(['sales_points' => null]);

    SalesPointRules::backfillDoPoints();
    SalesPointRules::backfillDoPoints();

    expect(DB::table('stage_histories')->where('id', $known->id)->value('sales_points'))->toBe(25)
        ->and(DB::table('stage_histories')->where('id', $unknown->id)->value('sales_points'))->toBe(0)
        ->and(DB::table('stage_histories')->where('id', $other->id)->value('sales_points'))->toBeNull();
});

it('rewrites existing rule sets with SK thresholds', function () {
    $dealer = Dealer::factory()->create();
    $old = ['trainee' => ['monthly_target' => 20, 'evaluation_months' => 3, 'evaluation_minimum' => 60],
        'silver' => ['monthly_target' => 33, 'evaluation_months' => 6, 'evaluation_minimum' => 150],
        'gold' => ['monthly_target' => 45, 'evaluation_months' => 6, 'evaluation_minimum' => 225],
        'platinum' => ['monthly_target' => 65, 'evaluation_months' => 6, 'evaluation_minimum' => 360]];
    DB::table('sales_point_rule_sets')->insert(['dealer_id' => $dealer->id, 'effective_month' => '2026-11-01',
        'categories' => json_encode($old), 'fleet_points' => 15, 'fleet_min_units' => 3, 'created_at' => now(), 'updated_at' => now()]);

    (require database_path('migrations/2026_12_01_100000_add_evaluation_thresholds_to_sales_point_rules.php'))->up();

    expect(SalesPointRules::for($dealer->id, '2026-11')->categories['silver'])->toBe(
        ['monthly_target' => 33, 'evaluation_months' => 6, 'promote_minimum' => 181, 'stay_minimum' => 160, 'extended_minimum' => 160],
    );
});
