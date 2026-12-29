<?php

use App\Models\Customer;
use App\Models\Team;
use App\Models\User;
use App\Services\SalesEvaluation;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

beforeEach(fn () => $this->travelTo(CarbonImmutable::parse('2027-07-10 09:00:00', 'Asia/Jakarta')));

/** One DO per month from Dec 2026 with the given points (null skips a month), each to its own customer so Fleet never applies. */
function evalDos(array $f, ?Team $team, User $sales, array $points): void
{
    foreach ($points as $i => $p) {
        if ($p !== null) {
            pointsDo($f, $team, $sales, CarbonImmutable::parse('2026-12-15 03:00:00')->addMonths($i)->format('Y-m-d H:i:s'), points: $p,
                customer: Customer::factory()->create(['dealer_id' => $f['dealer']->id]));
        }
    }
}

function evalDealer(): array
{
    $f = pointsDealer();
    DB::table('dealers')->where('id', $f['dealer']->id)->update(['sales_points_career_starts_on' => '2026-12-01']);

    return $f;
}

it('counts DOs made in the old team after the sales moves', function () {
    $f = evalDealer();
    $old = pointsTeam($f, 'Tim Lama');
    $new = pointsTeam($f, 'Tim Baru', $f['supervisor']);
    $sales = pointsSales($f, 'Ani');
    pointsMember($old, $sales, '2027-03-01 00:00:00');
    pointsMember($new, $sales);
    pointsCategory($sales, 'silver', '2026-11');
    pointsDo($f, $old, $sales, '2026-11-15 03:00:00', points: 100); // before the career start
    evalDos($f, $old, $sales, [30, 30, 30]);
    evalDos($f, $new, $sales, [null, null, null, 30, 30, 31]);

    $result = SalesEvaluation::forUsers($f['dealer']->id, [$sales->id], '2027-05');

    expect($result[$sales->id]['period'])->toMatchArray(['start' => '2026-12', 'end' => '2027-05', 'points' => 181, 'status' => 'ended'])
        ->and($result[$sales->id]['outcome'])->toMatchArray(['action' => 'promote', 'to' => 'gold']);
});

it('returns null for a user without a category', function () {
    $f = evalDealer();
    $sales = pointsSales($f, 'Ani');

    expect(SalesEvaluation::forUsers($f['dealer']->id, [$sales->id], '2027-05'))->toBe([$sales->id => null]);
});

it('lists pending recommendations of active sales only', function () {
    $f = evalDealer();
    $promoted = pointsSales($f, 'Ani');
    $inactive = pointsSales($f, 'Budi');
    $inactive->update(['is_active' => false]);
    $stays = pointsSales($f, 'Citra');
    foreach ([$promoted, $inactive, $stays] as $sales) {
        pointsCategory($sales, 'silver', '2026-12');
    }
    evalDos($f, null, $promoted, [30, 30, 30, 30, 30, 31]);
    evalDos($f, null, $inactive, [30, 30, 30, 30, 30, 31]);
    evalDos($f, null, $stays, [30, 30, 25, 25, 25, 25]);

    $pending = SalesEvaluation::pending($f['dealer']->id);

    expect($pending)->toHaveCount(1)
        ->and($pending[0])->toMatchArray(['user_id' => $promoted->id, 'name' => 'Ani', 'category' => 'silver'])
        ->and($pending[0]['latest_action'])->toMatchArray(['action' => 'promote', 'to' => 'gold', 'period_end' => '2027-05']);
});

it('waits for the sixth and includes a DO entered late for the previous month', function () {
    $f = evalDealer();
    $sales = pointsSales($f, 'Ani');
    pointsCategory($sales, 'silver', '2026-12');
    evalDos($f, null, $sales, [30, 30, 30, 30, 30]);
    $this->travelTo(CarbonImmutable::parse('2027-06-05 23:59', 'Asia/Jakarta'));

    expect(SalesEvaluation::pending($f['dealer']->id))->toBe([]);
    $may = SalesEvaluation::forUsers($f['dealer']->id, [$sales->id], '2027-05')[$sales->id];
    expect($may['outcome'])->toBeNull()->and($may['period']['status'])->toBe('running');
    pointsDo($f, null, $sales, '2027-05-31 05:00:00', points: 31, customer: Customer::factory()->create(['dealer_id' => $f['dealer']->id]));
    $this->travelTo(CarbonImmutable::parse('2027-06-06 00:00', 'Asia/Jakarta'));

    $pending = SalesEvaluation::pending($f['dealer']->id);
    expect($pending)->toHaveCount(1)->and($pending[0]['apply_month'])->toBe('2027-06')
        ->and($pending[0]['latest_action'])->toMatchArray(['action' => 'promote', 'to' => 'gold', 'period_end' => '2027-05']);
});

it('does not count an open month as a month without sales', function () {
    $f = evalDealer();
    $sales = pointsSales($f, 'Ani');
    pointsCategory($sales, 'silver', '2026-12');
    evalDos($f, null, $sales, [30, 30, 30, 30]); // April and May are empty
    $this->travelTo(CarbonImmutable::parse('2027-06-03 09:00', 'Asia/Jakarta'));
    expect(SalesEvaluation::pending($f['dealer']->id))->toBe([]);

    $this->travelTo(CarbonImmutable::parse('2027-06-06 09:00', 'Asia/Jakarta'));
    expect(SalesEvaluation::pending($f['dealer']->id)[0]['latest_action'])->toMatchArray(['action' => 'out', 'period_end' => '2027-05']);
});

it('keeps an older recommendation while the previous month is open', function () {
    $f = evalDealer();
    $sales = pointsSales($f, 'Ani');
    pointsCategory($sales, 'silver', '2026-12');
    evalDos($f, null, $sales, [30, 30, 30, 30, 30, 31, 30]);
    $this->travelTo(CarbonImmutable::parse('2027-07-03 09:00', 'Asia/Jakarta'));

    expect(SalesEvaluation::pending($f['dealer']->id)[0]['latest_action'])->toMatchArray(['action' => 'promote', 'period_end' => '2027-05']);
});
