<?php

use App\Models\Customer;
use App\Models\User;
use App\Notifications\SalesRecommendationsSummary;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/** A Silver Sales whose Dec 2026 – May 2027 period ends with 181 points: a pending promote recommendation. */
function promotedSales(array $f, string $name, $team = null): User
{
    $sales = pointsSales($f, $name, $team);
    pointsCategory($sales, 'silver', '2026-12');
    foreach ([30, 30, 30, 30, 30, 31] as $i => $p) {
        pointsDo($f, null, $sales, CarbonImmutable::parse('2026-12-15 03:00:00')->addMonths($i)->format('Y-m-d H:i:s'), points: $p,
            customer: Customer::factory()->create(['dealer_id' => $f['dealer']->id]));
    }

    return $sales;
}

function recommendationNotices(User $user)
{
    return $user->notifications()->where('type', SalesRecommendationsSummary::class)->get();
}

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-07-10 09:00:00', 'Asia/Jakarta'));
    $this->f = pointsDealer();
    DB::table('dealers')->where('id', $this->f['dealer']->id)->update(['sales_points_career_starts_on' => '2026-12-01']);
    $this->team = pointsTeam($this->f, 'Tim A', $this->f['supervisor']);
});

it('notifies Admin, Branch Manager and the Sales team Supervisor once per new recommendation', function () {
    $sales = promotedSales($this->f, 'Ani', $this->team);
    $otherSupervisor = User::factory()->supervisor()->create(['dealer_id' => $this->f['dealer']->id]);
    pointsTeam($this->f, 'Tim B', $otherSupervisor);
    $inactiveAdmin = User::factory()->admin()->create(['dealer_id' => $this->f['dealer']->id, 'is_active' => false]);
    $otherAdmin = pointsDealer()['admin'];

    $this->artisan('notifications:sales-recommendations')->assertSuccessful();
    $this->artisan('notifications:sales-recommendations')->assertSuccessful();

    $admin = recommendationNotices($this->f['admin']);
    expect($admin)->toHaveCount(1)
        ->and($admin[0]->data)->toMatchArray(['kind' => 'sales_recommendation', 'count' => 1, 'keys' => [$sales->id.'|2027-05'], 'url' => '/dealer-settings/sales-points']);
    expect(recommendationNotices($this->f['manager']))->toHaveCount(1)
        ->and(recommendationNotices($this->f['manager'])[0]->data['url'])->toBe('/sales-points?month=2027-05')
        ->and(recommendationNotices($this->f['supervisor']))->toHaveCount(1);
    foreach ([$otherSupervisor, $inactiveAdmin, $otherAdmin, $sales] as $user) {
        expect(recommendationNotices($user))->toHaveCount(0);
    }
});

it('reports only recommendations that appeared since the last notice', function () {
    $ani = promotedSales($this->f, 'Ani', $this->team);
    $this->artisan('notifications:sales-recommendations')->assertSuccessful();

    $budi = promotedSales($this->f, 'Budi');
    $this->artisan('notifications:sales-recommendations')->assertSuccessful();

    expect(recommendationNotices($this->f['admin'])->pluck('data.keys')->all())
        ->toEqualCanonicalizing([[$ani->id.'|2027-05'], [$budi->id.'|2027-05']])
        // Budi is outside the Supervisor's team
        ->and(recommendationNotices($this->f['supervisor']))->toHaveCount(1);
});

it('sends nothing without a pending recommendation', function () {
    $sales = pointsSales($this->f, 'Citra', $this->team);
    pointsCategory($sales, 'silver', '2026-12');
    foreach ([30, 30, 25, 25, 25, 25, 25] as $i => $p) { // Silver stays: no recommendation
        pointsDo($this->f, null, $sales, CarbonImmutable::parse('2026-12-15 03:00:00')->addMonths($i)->format('Y-m-d H:i:s'), points: $p,
            customer: Customer::factory()->create(['dealer_id' => $this->f['dealer']->id]));
    }

    $this->artisan('notifications:sales-recommendations')->assertSuccessful();

    expect(DB::table('notifications')->count())->toBe(0);
});

it('waits for the sixth, when the previous month is locked', function () {
    promotedSales($this->f, 'Ani', $this->team);

    $this->travelTo(CarbonImmutable::parse('2027-06-05 00:10', 'Asia/Jakarta'));
    $this->artisan('notifications:sales-recommendations')->assertSuccessful();
    expect(DB::table('notifications')->count())->toBe(0);

    $this->travelTo(CarbonImmutable::parse('2027-06-06 00:10', 'Asia/Jakarta'));
    $this->artisan('notifications:sales-recommendations')->assertSuccessful();
    expect(recommendationNotices($this->f['admin']))->toHaveCount(1);
});
