<?php

use App\Enums\PipelineStage;
use App\Models\Customer;
use App\Models\Dealer;
use App\Models\DealTransaction;
use App\Models\SalesCategoryAssignment;
use App\Models\StageHistory;
use App\Models\Team;
use App\Models\TeamMembership;
use App\Models\User;
use App\Services\SalesPointRules;
use App\Services\SalesPoints;
use App\Services\TargetHistory;
use App\Services\TransactionMasters;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

beforeEach(fn () => $this->travelTo(CarbonImmutable::parse('2026-12-10 09:00:00', 'Asia/Jakarta')));

function pointsDealer(): array
{
    $dealer = Dealer::factory()->create();
    SalesPointRules::initialize($dealer->id, '2026-11');

    return [
        'dealer' => $dealer,
        'admin' => User::factory()->admin()->create(['dealer_id' => $dealer->id]),
        'manager' => User::factory()->branchManager()->create(['dealer_id' => $dealer->id]),
        'supervisor' => User::factory()->supervisor()->create(['dealer_id' => $dealer->id]),
        'customer' => Customer::factory()->create(['dealer_id' => $dealer->id]),
    ];
}

function pointsTeam(array $f, string $name, ?User $supervisor = null): Team
{
    $team = Team::factory()->create(['dealer_id' => $f['dealer']->id, 'name' => $name, 'created_at' => '2026-01-01 00:00:00']);
    if ($supervisor !== null) {
        pointsMember($team, $supervisor);
    }

    return $team;
}

function pointsMember(Team $team, User $user, ?string $endedAt = null): void
{
    TeamMembership::create(['team_id' => $team->id, 'user_id' => $user->id, 'role' => $user->role, 'started_at' => '2026-01-01 00:00:00', 'ended_at' => $endedAt]);
}

function pointsSales(array $f, string $name, ?Team $team = null): User
{
    $sales = User::factory()->sales()->create(['dealer_id' => $f['dealer']->id, 'name' => $name]);
    if ($team !== null) {
        pointsMember($team, $sales);
    }

    return $sales;
}

function pointsCategory(User $sales, string $category, string $month): void
{
    SalesCategoryAssignment::create(['dealer_id' => $sales->dealer_id, 'user_id' => $sales->id, 'category' => $category, 'effective_month' => $month.'-01']);
}

function pointsDo(array $f, ?Team $team, User $sales, string $utc, string $model = 'Avanza', int $points = 15, ?Customer $customer = null): DealTransaction
{
    $deal = DealTransaction::create(['dealer_id' => $f['dealer']->id, 'team_id' => $team?->id, 'customer_id' => ($customer ?? $f['customer'])->id,
        'sales_id' => $sales->id, 'vehicle_model' => $model, 'current_stage' => PipelineStage::Do]);
    pointsDoEvent($deal, $utc, $points);

    return $deal;
}

function pointsDoEvent(DealTransaction $deal, string $utc, int $points = 15): StageHistory
{
    return $deal->stageHistories()->create(['from_stage' => 'spk', 'to_stage' => 'do', 'actor_id' => $deal->sales_id, 'created_at' => $utc,
        'po_confirmed' => true, 'dp_confirmed' => true, 'unit_confirmed' => true, 'sales_points' => $points]);
}

function pointsMonth(User $actor, string $month): array
{
    return app(SalesPoints::class)->month($actor, $month);
}

function pointsRow(User $actor, string $month, User $sales): ?array
{
    return collect(pointsMonth($actor, $month)['rows'])->firstWhere('user_id', $sales->id);
}

it('grades a sales against the category in force that month', function () {
    $f = pointsDealer();
    $sales = pointsSales($f, 'Ani', pointsTeam($f, 'Tim A'));
    pointsCategory($sales, 'silver', '2026-11');
    pointsCategory($sales, 'gold', '2026-12');
    pointsDo($f, null, $sales, '2026-11-03 03:00:00');
    pointsDo($f, null, $sales, '2026-11-04 03:00:00');

    expect(pointsRow($f['manager'], '2026-11', $sales))->toMatchArray([
        'category' => 'silver', 'category_label' => 'Silver', 'units' => 2, 'points' => 30, 'target' => 30, 'percent' => 100.0, 'band' => '100',
    ])->and(pointsRow($f['manager'], '2026-12', $sales))->toMatchArray([
        'category' => 'gold', 'units' => 0, 'points' => 0, 'target' => 45, 'percent' => 0.0, 'band' => 'below', 'deals' => [],
    ]);
});

it('uses the rule set in force that month', function () {
    $f = pointsDealer();
    $sales = pointsSales($f, 'Ani');
    pointsCategory($sales, 'silver', '2026-11');
    $categories = SalesPointRules::DEFAULT_CATEGORIES;
    $categories['silver']['monthly_target'] = 35;
    DB::table('sales_point_rule_sets')->updateOrInsert(['dealer_id' => $f['dealer']->id, 'effective_month' => '2026-12-01'],
        ['categories' => json_encode($categories), 'fleet_points' => 15, 'fleet_min_units' => 3]);

    expect(pointsRow($f['manager'], '2026-11', $sales)['target'])->toBe(30)
        ->and(pointsRow($f['manager'], '2026-12', $sales)['target'])->toBe(35);
});

it('shows no target for a sales without a category', function () {
    $f = pointsDealer();
    $sales = pointsSales($f, 'Ani');
    pointsDo($f, null, $sales, '2026-12-03 03:00:00');

    expect(pointsRow($f['manager'], '2026-12', $sales))->toMatchArray([
        'category' => null, 'category_label' => null, 'points' => 15, 'target' => null, 'percent' => null, 'band' => null,
    ]);
});

it('applies fleet points across teams', function () {
    $f = pointsDealer();
    $a = pointsTeam($f, 'Tim A', $f['supervisor']);
    $b = pointsTeam($f, 'Tim B');
    $ani = pointsSales($f, 'Ani', $a);
    $budi = pointsSales($f, 'Budi', $b);
    $x = Customer::factory()->create(['dealer_id' => $f['dealer']->id]);
    pointsDo($f, $a, $ani, '2026-12-02 03:00:00', 'Fortuner', 25, $x);
    pointsDo($f, $a, $ani, '2026-12-03 03:00:00', 'Fortuner', 25, $x);

    $row = pointsRow($f['supervisor'], '2026-12', $ani);
    expect($row['points'])->toBe(50)
        ->and(collect($row['deals'])->pluck('points')->all())->toBe([25, 25])
        ->and(collect($row['deals'])->pluck('fleet')->all())->toBe([false, false]);

    pointsDo($f, $b, $budi, '2026-12-04 03:00:00', 'Fortuner', 25, $x);

    $row = pointsRow($f['supervisor'], '2026-12', $ani);
    expect($row['points'])->toBe(30)
        ->and($row['deals'][0])->toMatchArray(['vehicle_model' => 'Fortuner', 'done_on' => '2026-12-02', 'points' => 15, 'fleet' => true])
        ->and(collect($row['deals'])->pluck('points')->all())->toBe([15, 15])
        ->and(collect($row['deals'])->pluck('fleet')->all())->toBe([true, true])
        ->and(pointsRow($f['supervisor'], '2026-12', $budi))->toBeNull();
});

it('reads the vehicle master for a DO saved without points', function () {
    $f = pointsDealer();
    TransactionMasters::initializeVehicles($f['dealer']->id);
    $sales = pointsSales($f, 'Ani');
    // A DO written by pre-release code between migrate and deploy carries no snapshot.
    pointsDo($f, null, $sales, '2026-12-03 03:00:00', 'Fortuner')->stageHistories()->update(['sales_points' => null]);

    expect(pointsRow($f['manager'], '2026-12', $sales)['points'])->toBe(25);
});

it('counts a re-done deal once per month', function () {
    $f = pointsDealer();
    $sales = pointsSales($f, 'Ani');
    $deal = pointsDo($f, null, $sales, '2026-12-02 03:00:00');
    $deal->stageHistories()->create(['from_stage' => 'do', 'to_stage' => 'spk', 'actor_id' => $deal->sales_id, 'created_at' => '2026-12-03 03:00:00',
        'reverses_stage_history_id' => $deal->stageHistories()->value('id')]);
    pointsDoEvent($deal, '2026-12-04 03:00:00');

    expect(pointsRow($f['manager'], '2026-12', $sales))->toMatchArray(['units' => 1, 'points' => 15]);
});

it('puts a DO at 30 November 17:30 UTC in December', function () {
    $f = pointsDealer();
    $sales = pointsSales($f, 'Ani');
    pointsDo($f, null, $sales, '2026-11-30 17:30:00');

    expect(pointsRow($f['manager'], '2026-11', $sales))->toBeNull()
        ->and(pointsRow($f['manager'], '2026-12', $sales))->toMatchArray(['units' => 1])
        ->and(pointsRow($f['manager'], '2026-12', $sales)['deals'][0]['done_on'])->toBe('2026-12-01');
});

it('matches target history units', function () {
    $f = pointsDealer();
    $a = pointsTeam($f, 'Tim A', $f['supervisor']);
    $b = pointsTeam($f, 'Tim B', $f['supervisor']);
    $c = pointsTeam($f, 'Tim C');
    $ani = pointsSales($f, 'Ani', $a);
    $budi = pointsSales($f, 'Budi', $b);
    $citra = pointsSales($f, 'Citra', $c);
    pointsDo($f, $a, $ani, '2026-11-02 03:00:00');
    pointsDo($f, $b, $ani, '2026-11-03 03:00:00');
    pointsDo($f, $b, $budi, '2026-11-04 03:00:00');
    pointsDo($f, $c, $citra, '2026-11-05 03:00:00');
    pointsDo($f, null, $budi, '2026-11-06 03:00:00');
    $redo = pointsDo($f, $a, $budi, '2026-11-07 03:00:00');
    pointsDoEvent($redo, '2026-11-08 03:00:00');

    $history = app(TargetHistory::class)->build($f['supervisor'], '2026-11', '2026-11');
    $expected = collect($history['teams'])->flatMap(fn (array $team): array => $team['sales'])
        ->groupBy('id')->map(fn ($rows): int => $rows->sum(fn (array $r): int => $r['cells']['2026-11']['realization_units']));
    $actual = collect(pointsMonth($f['supervisor'], '2026-11')['rows'])->pluck('units', 'user_id');

    expect($actual->sortKeys()->all())->toBe($expected->filter()->sortKeys()->all())
        ->and($actual->all())->toBe([$ani->id => 2, $budi->id => 2]);
});

it('limits rows by role', function () {
    $f = pointsDealer();
    $a = pointsTeam($f, 'Tim A', $f['supervisor']);
    $b = pointsTeam($f, 'Tim B');
    $ani = pointsSales($f, 'Ani', $a);
    $budi = pointsSales($f, 'Budi', $b);
    $eko = pointsSales($f, 'Eko', $a);
    $keluar = pointsSales($f, 'Keluar');
    $keluar->update(['is_active' => false]);
    pointsCategory($ani, 'silver', '2026-11');
    pointsCategory($budi, 'silver', '2026-11');
    pointsDo($f, $b, $keluar, '2026-12-02 03:00:00');

    $names = fn (User $actor): array => collect(pointsMonth($actor, '2026-12')['rows'])->pluck('name')->all();

    expect($names($ani))->toBe(['Ani'])
        ->and($names($eko))->toBe(['Eko'])
        ->and($names($f['supervisor']))->toBe(['Ani'])
        ->and($names($f['manager']))->toBe(['Ani', 'Budi', 'Keluar'])
        ->and($names($f['admin']))->toBe(['Ani', 'Budi', 'Keluar'])
        ->and(pointsRow($f['manager'], '2026-12', $keluar)['is_active'])->toBeFalse();
});

it('lists an inactive Sales only in months where they have a DO', function () {
    $f = pointsDealer();
    $b = pointsTeam($f, 'Tim B');
    $keluar = pointsSales($f, 'Keluar', $b);
    $keluar->update(['is_active' => false]);
    pointsCategory($keluar, 'silver', '2026-11');
    pointsDo($f, $b, $keluar, '2026-12-02 03:00:00');

    $names = fn (string $month): array => collect(pointsMonth($f['manager'], $month)['rows'])->pluck('name')->all();

    expect($names('2026-12'))->toBe(['Keluar'])->and($names('2027-01'))->toBe([]);
});

it('marks months before the career start', function () {
    $f = pointsDealer();
    $f['dealer']->forceFill(['sales_points_career_starts_on' => '2026-12-01'])->save();

    expect(pointsMonth($f['manager'], '2026-11'))->toMatchArray(['month' => '2026-11', 'careerStartsOn' => '2026-12-01', 'countsForCareer' => false])
        ->and(pointsMonth($f['manager'], '2026-12')['countsForCareer'])->toBeTrue();

    $f['dealer']->forceFill(['sales_points_career_starts_on' => null])->save();
    expect(pointsMonth($f['manager'], '2026-11'))->toMatchArray(['careerStartsOn' => null, 'countsForCareer' => true]);
});

it('bands a percent', function (?float $percent, ?string $band) {
    expect(SalesPoints::band($percent))->toBe($band);
})->with([[99.9, 'below'], [100.0, '100'], [119.9, '110'], [150.0, '120'], [null, null]]);

it('totals monthly points dealer-wide', function () {
    $f = pointsDealer();
    $a = pointsTeam($f, 'Tim A');
    $b = pointsTeam($f, 'Tim B');
    $ani = pointsSales($f, 'Ani', $a);
    $budi = pointsSales($f, 'Budi', $b);
    $x = Customer::factory()->create(['dealer_id' => $f['dealer']->id]);
    foreach (['02', '03', '04'] as $day) {
        pointsDo($f, $a, $ani, "2026-12-$day 03:00:00", 'Fortuner', 25, $x);
    }
    pointsDo($f, $b, $budi, '2026-12-05 03:00:00');
    pointsDo($f, $b, $budi, '2027-01-05 03:00:00', 'Avanza', 20);
    pointsDo($f, $a, $ani, '2027-01-06 03:00:00', 'Avanza', 20);

    $monthly = app(SalesPoints::class)->dealerMonthly($f['dealer']->id, '2026-12', '2027-01');

    expect($monthly[$ani->id]['2026-12']['units'])->toBe(3)
        ->and($monthly[$ani->id]['2026-12']['points'])->toBe(45)
        ->and($monthly[$ani->id])->toHaveKey('2027-01');
    foreach ([$ani, $budi] as $sales) {
        foreach (['2026-12', '2027-01'] as $m) {
            $row = pointsRow($f['admin'], $m, $sales);
            expect($monthly[$sales->id][$m])->toBe(['units' => $row['units'], 'points' => $row['points']]);
        }
    }
});

it('ignores the viewer team scope', function () {
    $f = pointsDealer();
    $old = pointsTeam($f, 'Tim Lama');
    $new = pointsTeam($f, 'Tim Baru');
    $ani = pointsSales($f, 'Ani', $old);
    pointsDo($f, $old, $ani, '2026-12-03 03:00:00');
    TeamMembership::query()->where('user_id', $ani->id)->update(['ended_at' => '2026-12-05 00:00:00']);
    pointsMember($new, $ani);

    expect(app(SalesPoints::class)->dealerMonthly($f['dealer']->id, '2026-12', '2026-12'))
        ->toBe([$ani->id => ['2026-12' => ['units' => 1, 'points' => 15]]]);
});
