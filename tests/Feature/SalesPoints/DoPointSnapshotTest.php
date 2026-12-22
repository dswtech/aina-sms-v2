<?php

use App\Enums\PipelineStage;
use App\Models\Customer;
use App\Models\Dealer;
use App\Models\DealTransaction;
use App\Models\User;
use App\Services\TransactionMasters;
use Illuminate\Support\Facades\DB;

function doRowFor(string $model): array
{
    $dealer = Dealer::factory()->create();
    TransactionMasters::initializeVehicles($dealer->id);
    $sales = User::factory()->sales()->create(['dealer_id' => $dealer->id]);
    $customer = Customer::factory()->create(['dealer_id' => $dealer->id]);
    $customer->assignTo($sales);
    $deal = DealTransaction::create(['dealer_id' => $dealer->id, 'customer_id' => $customer->id, 'sales_id' => $sales->id,
        'vehicle_model' => $model, 'vehicle_color' => 'Hitam', 'financing_type' => 'cash', 'current_stage' => PipelineStage::Spk]);
    $history = $deal->transitionTo(PipelineStage::Do, $sales, null, ['po_confirmed' => true, 'dp_confirmed' => true,
        'unit_confirmed' => true, 'vehicle_ownership' => 'first_buyer']);

    return [$dealer, $history];
}

it('stores the model points on the DO history row', function () {
    [, $history] = doRowFor('Avanza');

    expect(DB::table('stage_histories')->where('id', $history->id)->value('sales_points'))->toBe(15);
});

it('keeps the stored points after the vehicle master changes', function () {
    [$dealer, $history] = doRowFor('Avanza');
    DB::table('vehicle_models')->where('dealer_id', $dealer->id)->where('name', 'Avanza')->update(['sales_points' => 40]);

    expect(DB::table('stage_histories')->where('id', $history->id)->value('sales_points'))->toBe(15);
});

it('stores zero for a model missing from the master', function () {
    [, $history] = doRowFor('Kijang Lama');

    expect(DB::table('stage_histories')->where('id', $history->id)->value('sales_points'))->toBe(0);
});
