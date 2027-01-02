<?php

use App\Enums\PipelineStage;
use App\Models\Customer;
use App\Models\Dealer;
use App\Models\DealTransaction;
use App\Models\User;
use App\Services\TransactionMasters;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    $this->withoutVite();
    $this->travelTo(CarbonImmutable::parse('2027-01-02 10:00', 'Asia/Jakarta'));
    $this->dealer = Dealer::factory()->create();
    TransactionMasters::initializeVehicles($this->dealer->id);
    $this->admin = User::factory()->admin()->create(['dealer_id' => $this->dealer->id]);
    $this->sales = User::factory()->sales()->create(['dealer_id' => $this->dealer->id, 'name' => 'Dimas']);
});

function lockedDo(?int $points, array $deal = [], string $date = '2026-12-21', ?User $sales = null): DealTransaction
{
    $sales ??= test()->sales;
    $customer = Customer::factory()->create(['dealer_id' => $sales->dealer_id, 'name' => 'Siti Aminah']);
    $row = DealTransaction::create(['dealer_id' => $sales->dealer_id, 'customer_id' => $customer->id, 'sales_id' => $sales->id,
        'vehicle_model' => 'Hiace', 'current_stage' => PipelineStage::Do, ...$deal]);
    $row->stageHistories()->create(['from_stage' => 'spk', 'to_stage' => 'do', 'actor_id' => $sales->id, 'sales_points' => $points,
        'po_confirmed' => true, 'dp_confirmed' => true, 'unit_confirmed' => true, 'created_at' => CarbonImmutable::parse("$date 12:00", 'Asia/Jakarta')->utc()]);

    return $row;
}

function changeHiace(array $values): void
{
    test()->travel(1)->minutes();
    $id = DB::table('vehicle_models')->where('dealer_id', test()->dealer->id)->whereIn('name', ['Hiace', 'Hiace Premio'])->value('id');
    test()->actingAs(test()->admin)->patch(route('dealer-settings.vehicle-models.update', $id), $values)->assertSessionHasNoErrors();
}

/** @return array<string, array<string, mixed>|null> related DOs by summary */
function relatedDos(): array
{
    return array_column(test()->actingAs(test()->admin)->get(route('audit-log.index', ['type' => 'vehicle']))->assertOk()
        ->viewData('page')['props']['entries']['data'], 'related_dos', 'summary');
}

it('lists the DOs locked at other points under the last point change', function () {
    $deal = lockedDo(0);
    changeHiace(['sales_points' => 20]);
    changeHiace(['sales_points' => 22]);
    $expected = ['total' => 1, 'points' => 22, 'rows' => [
        ['date' => '2026-12-21', 'customer' => 'Siti Aminah', 'sales' => 'Dimas', 'points' => 0, 'public_id' => $deal->public_id],
    ]];

    expect(relatedDos())->toBe(['Poin Sales 20 → 22' => $expected, 'Poin Sales 0 → 20' => null]);

    changeHiace(['price_min' => 500000000, 'price_max' => 600000000]);
    $related = relatedDos();
    expect($related)->toHaveCount(3)->and($related['Poin Sales 20 → 22'])->toBe($expected)
        ->and(array_filter($related))->toHaveCount(1);
});

it('leaves out DOs that are not affected', function () {
    lockedDo(22);
    lockedDo(null);
    lockedDo(0, ['vehicle_model' => 'Avanza']);
    lockedDo(0)->delete();
    $cancelled = lockedDo(0);
    $do = $cancelled->stageHistories()->reorder()->latest('id')->first();
    $cancelled->stageHistories()->create(['from_stage' => 'do', 'to_stage' => 'spk', 'actor_id' => $this->admin->id, 'created_at' => now(), 'reverses_stage_history_id' => $do->id]);
    lockedDo(0, sales: User::factory()->sales()->create(['dealer_id' => Dealer::factory()->create()->id]));
    changeHiace(['sales_points' => 22]);

    expect(relatedDos()['Poin Sales 0 → 22'])->toBe(['total' => 0, 'points' => 22, 'rows' => []]);
});

it('shows the 20 newest and counts them all', function () {
    foreach (range(1, 21) as $day) {
        lockedDo(0, ['vehicle_model' => 'hiace'], sprintf('2026-12-%02d', $day));
    }
    changeHiace(['sales_points' => 22]);

    $related = relatedDos()['Poin Sales 0 → 22'];
    expect($related['total'])->toBe(21)->and($related['rows'])->toHaveCount(20)
        ->and($related['rows'][0]['date'])->toBe('2026-12-21')->and($related['rows'][19]['date'])->toBe('2026-12-02');
});

it('does not claim DOs of the former model name', function () {
    lockedDo(0);
    changeHiace(['sales_points' => 22]);
    changeHiace(['name' => 'Hiace Premio']);

    expect(relatedDos()['Poin Sales 0 → 22']['total'])->toBe(0);
});
