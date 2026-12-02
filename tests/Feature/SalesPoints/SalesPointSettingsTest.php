<?php

use App\Models\Customer;
use App\Models\Dealer;
use App\Models\SalesCategoryAssignment;
use App\Models\User;
use App\Services\SalesEvaluation;
use App\Services\SalesPointRules;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-10 09:00:00', 'Asia/Jakarta'));
    $this->dealer = Dealer::factory()->create();
    SalesPointRules::initialize($this->dealer->id, '2026-11');
    $this->admin = User::factory()->admin()->create(['dealer_id' => $this->dealer->id]);
    $this->sales = User::factory()->sales()->create(['dealer_id' => $this->dealer->id]);
});

function assignBody(User $sales, string $category, string $month): array
{
    return ['user_id' => $sales->id, 'category' => $category, 'effective_month' => $month];
}

function ruleBody(string $month, int $silver = 30): array
{
    $categories = SalesPointRules::DEFAULT_CATEGORIES;
    $categories['silver']['monthly_target'] = $silver;

    return ['effective_month' => $month, 'categories' => $categories, 'fleet_points' => 15, 'fleet_min_units' => 3];
}

function auditCount(string $action): int
{
    return DB::table('audit_logs')->where('action', $action)->count();
}

it('assigns the first category from 2026-11 and audits it', function () {
    $this->actingAs($this->admin)->post('/dealer-settings/sales-categories', assignBody($this->sales, 'silver', '2026-11'))->assertSessionHasNoErrors();

    expect(SalesCategoryAssignment::where('user_id', $this->sales->id)->count())->toBe(1)
        ->and(auditCount('sales_points.category_assigned'))->toBe(1);
});

it('rejects a first assignment before 2026-11', function () {
    $this->actingAs($this->admin)->post('/dealer-settings/sales-categories', assignBody($this->sales, 'silver', '2026-10'))->assertSessionHasErrors('effective_month');
});

it('rejects a later change that starts before the current month but accepts the current month', function () {
    $this->actingAs($this->admin)->post('/dealer-settings/sales-categories', assignBody($this->sales, 'silver', '2026-11'));

    $this->actingAs($this->admin)->post('/dealer-settings/sales-categories', assignBody($this->sales, 'silver', '2026-11'))->assertSessionHasErrors('effective_month');
    $this->actingAs($this->admin)->post('/dealer-settings/sales-categories', assignBody($this->sales, 'gold', '2026-12'))->assertSessionHasNoErrors();
    $this->actingAs($this->admin)->post('/dealer-settings/sales-categories', assignBody($this->sales, 'platinum', '2026-12'))->assertSessionHasNoErrors();

    expect(SalesCategoryAssignment::where('user_id', $this->sales->id)->count())->toBe(2)
        ->and(SalesCategoryAssignment::whereDate('effective_month', '2026-12-01')->first()->category->value)->toBe('platinum');
});

it('only deletes future or sole assignments', function () {
    $this->actingAs($this->admin)->post('/dealer-settings/sales-categories', assignBody($this->sales, 'silver', '2026-11'));
    $this->actingAs($this->admin)->post('/dealer-settings/sales-categories', assignBody($this->sales, 'gold', '2026-12'));
    $this->actingAs($this->admin)->post('/dealer-settings/sales-categories', assignBody($this->sales, 'platinum', '2027-01'));
    $id = fn (string $m) => SalesCategoryAssignment::whereDate('effective_month', $m.'-01')->value('id');

    $this->actingAs($this->admin)->delete('/dealer-settings/sales-categories/'.$id('2027-01'))->assertSessionHasNoErrors();
    expect(SalesCategoryAssignment::whereDate('effective_month', '2027-01-01')->exists())->toBeFalse()
        ->and(auditCount('sales_points.category_deleted'))->toBe(1);

    $this->actingAs($this->admin)->delete('/dealer-settings/sales-categories/'.$id('2026-12'))->assertSessionHasErrors('effective_month');
    expect(SalesCategoryAssignment::whereDate('effective_month', '2026-12-01')->exists())->toBeTrue();
});

it('deletes a sole assignment from 2026-11', function () {
    $this->actingAs($this->admin)->post('/dealer-settings/sales-categories', assignBody($this->sales, 'silver', '2026-11'));
    $id = SalesCategoryAssignment::value('id');

    $this->actingAs($this->admin)->delete('/dealer-settings/sales-categories/'.$id)->assertSessionHasNoErrors();
    expect(SalesCategoryAssignment::count())->toBe(0);
});

it('rejects deleting a sole assignment created in an earlier month', function () {
    $this->actingAs($this->admin)->post('/dealer-settings/sales-categories', assignBody($this->sales, 'silver', '2026-11'));
    $id = SalesCategoryAssignment::value('id');
    $this->travelTo(CarbonImmutable::parse('2027-01-05 09:00:00', 'Asia/Jakarta'));

    $this->actingAs($this->admin)->delete('/dealer-settings/sales-categories/'.$id)->assertSessionHasErrors('effective_month');
    expect(SalesCategoryAssignment::count())->toBe(1);
    $this->actingAs($this->admin)->get('/dealer-settings/sales-points')->assertInertia(fn ($page) => $page->where('sales.0.history.0.deletable', false));
});

it('rejects Supervisor and other-dealer users', function () {
    $supervisor = User::factory()->supervisor()->create(['dealer_id' => $this->dealer->id]);
    $other = User::factory()->sales()->create(['dealer_id' => Dealer::factory()->create()->id]);

    $this->actingAs($this->admin)->post('/dealer-settings/sales-categories', assignBody($supervisor, 'silver', '2026-12'))->assertSessionHasErrors('user_id');
    $this->actingAs($this->admin)->post('/dealer-settings/sales-categories', assignBody($other, 'silver', '2026-12'))->assertSessionHasErrors('user_id');
    expect(SalesCategoryAssignment::count())->toBe(0);
});

it('saves a rule set from the current month and rejects a past month', function () {
    $this->actingAs($this->admin)->post('/dealer-settings/sales-point-rules', ruleBody('2026-11', 35))->assertSessionHasErrors('effective_month');

    $this->actingAs($this->admin)->post('/dealer-settings/sales-point-rules', ruleBody('2026-12', 35))->assertSessionHasNoErrors();
    $this->actingAs($this->admin)->post('/dealer-settings/sales-point-rules', ruleBody('2026-12', 36))->assertSessionHasNoErrors();

    expect(SalesPointRules::for($this->dealer->id, '2026-12')->categories['silver']['monthly_target'])->toBe(36)
        ->and(SalesPointRules::for($this->dealer->id, '2026-11')->categories['silver']['monthly_target'])->toBe(30)
        ->and(DB::table('sales_point_rule_sets')->where('dealer_id', $this->dealer->id)->count())->toBe(2)
        ->and(auditCount('sales_points.rules_saved'))->toBe(2);
});

it('validates rule numbers', function () {
    $body = ruleBody('2026-12');
    $body['categories']['gold']['evaluation_months'] = 0;
    $body['fleet_min_units'] = 1;

    $this->actingAs($this->admin)->post('/dealer-settings/sales-point-rules', $body)
        ->assertSessionHasErrors(['categories.gold.evaluation_months', 'fleet_min_units']);
});

it('rejects out-of-range and blank rule numbers', function () {
    $body = ruleBody('2026-12');
    $body['fleet_points'] = 40000;
    $this->actingAs($this->admin)->post('/dealer-settings/sales-point-rules', $body)->assertSessionHasErrors('fleet_points');

    $body = ruleBody('2026-12');
    $body['categories']['silver']['monthly_target'] = '';
    $this->actingAs($this->admin)->post('/dealer-settings/sales-point-rules', $body)->assertSessionHasErrors('categories.silver.monthly_target');
});

it('saves nullable evaluation thresholds', function () {
    $body = ruleBody('2026-12');
    $body['categories']['platinum']['promote_minimum'] = null;
    $body['categories']['trainee']['stay_minimum'] = null;
    $this->actingAs($this->admin)->post('/dealer-settings/sales-point-rules', $body)->assertSessionHasNoErrors();

    $saved = SalesPointRules::for($this->dealer->id, '2026-12')->categories;
    expect($saved['platinum']['promote_minimum'])->toBeNull()
        ->and($saved['trainee']['stay_minimum'])->toBeNull()
        ->and($saved['silver']['promote_minimum'])->toBe(181);

    $body['categories']['gold']['extended_minimum'] = '';
    $this->actingAs($this->admin)->post('/dealer-settings/sales-point-rules', $body)->assertSessionHasErrors('categories.gold.extended_minimum');

    $body = ruleBody('2026-12');
    $body['categories']['gold']['promote_minimum'] = 1000;
    $this->actingAs($this->admin)->post('/dealer-settings/sales-point-rules', $body)->assertSessionHasErrors('categories.gold.promote_minimum');
});

it('renders the settings page for Admin', function () {
    $this->actingAs($this->admin)->post('/dealer-settings/sales-categories', assignBody($this->sales, 'silver', '2026-11'));

    $this->actingAs($this->admin)->get('/dealer-settings/sales-points')->assertOk()->assertInertia(fn ($page) => $page
        ->component('dealer-settings/sales-points')->where('currentMonth', '2026-12')
        ->where('sales.0.current', 'silver')->where('sales.0.history.0.deletable', true)
        ->has('ruleHistory', 2)->where('rules.fleet_points', 15));
});

it('forbids non-Admin roles', function (string $factory) {
    $user = User::factory()->{$factory}()->create(['dealer_id' => $this->dealer->id]);

    $this->actingAs($user)->get('/dealer-settings/sales-points')->assertForbidden();
    $this->actingAs($user)->post('/dealer-settings/sales-categories', assignBody($this->sales, 'silver', '2026-12'))->assertForbidden();
    $this->actingAs($user)->post('/dealer-settings/sales-point-rules', ruleBody('2026-12'))->assertForbidden();
})->with(['supervisor', 'branchManager', 'sales']);

function recommendationFixture(): array
{
    test()->travelTo(CarbonImmutable::parse('2027-07-10 09:00:00', 'Asia/Jakarta'));
    $f = pointsDealer();
    DB::table('dealers')->where('id', $f['dealer']->id)->update(['sales_points_career_starts_on' => '2026-12-01']);
    $sales = pointsSales($f, 'Ani');
    pointsCategory($sales, 'silver', '2026-12');
    foreach ([30, 30, 30, 30, 30, 31] as $i => $p) {
        pointsDo($f, null, $sales, CarbonImmutable::parse('2026-12-15 03:00:00')->addMonths($i)->format('Y-m-d H:i:s'), points: $p,
            customer: Customer::factory()->create(['dealer_id' => $f['dealer']->id]));
    }

    return [$f, $sales];
}

it('lists pending recommendations for Admin', function () {
    [$f, $sales] = recommendationFixture();

    $this->actingAs($f['admin'])->get('/dealer-settings/sales-points')->assertInertia(fn ($page) => $page
        ->has('recommendations', 1)
        ->where('recommendations.0.user_id', $sales->id)
        ->where('recommendations.0.name', 'Ani')
        ->where('recommendations.0.category', 'silver')
        ->where('recommendations.0.latest_action.action', 'promote')
        ->where('recommendations.0.latest_action.to', 'gold')
        ->where('recommendations.0.period.points', 181));
});

it('drops the recommendation once Admin assigns a category this month', function () {
    [$f, $sales] = recommendationFixture();
    $this->actingAs($f['admin'])->post('/dealer-settings/sales-categories', assignBody($sales, 'gold', '2027-07'))->assertSessionHasNoErrors();

    $this->actingAs($f['admin'])->get('/dealer-settings/sales-points')->assertInertia(fn ($page) => $page->has('recommendations', 0));
});

it('hides recommendations of deactivated Sales', function () {
    [$f, $sales] = recommendationFixture();
    $sales->update(['is_active' => false]);

    $this->actingAs($f['admin'])->get('/dealer-settings/sales-points')->assertInertia(fn ($page) => $page->has('recommendations', 0));
});

it('does not list a stay recommendation', function () {
    test()->travelTo(CarbonImmutable::parse('2027-07-10 09:00:00', 'Asia/Jakarta'));
    $f = pointsDealer();
    DB::table('dealers')->where('id', $f['dealer']->id)->update(['sales_points_career_starts_on' => '2026-12-01']);
    $sales = pointsSales($f, 'Citra');
    pointsCategory($sales, 'silver', '2026-12');
    foreach ([30, 30, 25, 25, 25, 25] as $i => $p) {
        pointsDo($f, null, $sales, CarbonImmutable::parse('2026-12-15 03:00:00')->addMonths($i)->format('Y-m-d H:i:s'), points: $p,
            customer: Customer::factory()->create(['dealer_id' => $f['dealer']->id]));
    }

    $this->actingAs($f['admin'])->get('/dealer-settings/sales-points')->assertInertia(fn ($page) => $page->has('recommendations', 0));
});

it('approves every pending recommendation from the month after its period ended', function () {
    [$f, $sales] = recommendationFixture(); // period ended 2027-05, Admin acts in 2027-07

    $this->actingAs($f['admin'])->post('/dealer-settings/sales-categories/approve-all')->assertSessionHasNoErrors();

    expect(SalesCategoryAssignment::where('user_id', $sales->id)->whereDate('effective_month', '2027-06-01')->first()?->category->value)->toBe('gold')
        ->and(auditCount('sales_points.category_assigned'))->toBe(1);
    $this->actingAs($f['admin'])->get('/dealer-settings/sales-points')->assertInertia(fn ($page) => $page->has('recommendations', 0));
});

it('lets a late Admin apply a recommendation from the month after its period, and nothing else in the past', function () {
    [$f, $sales] = recommendationFixture();
    pointsDo($f, null, $sales, '2027-06-15 03:00:00', points: 30, customer: Customer::factory()->create(['dealer_id' => $f['dealer']->id]));
    $this->actingAs($f['admin'])->get('/dealer-settings/sales-points')->assertInertia(fn ($page) => $page->where('recommendations.0.apply_month', '2027-06'));

    $this->actingAs($f['admin'])->post('/dealer-settings/sales-categories', assignBody($sales, 'platinum', '2027-06'))->assertSessionHasErrors('effective_month');
    $this->actingAs($f['admin'])->post('/dealer-settings/sales-categories', assignBody($sales, 'gold', '2027-05'))->assertSessionHasErrors('effective_month');
    $this->actingAs($f['admin'])->post('/dealer-settings/sales-categories', assignBody($sales, 'gold', '2027-06'))->assertSessionHasNoErrors();

    $result = SalesEvaluation::forUsers($f['dealer']->id, [$sales->id], '2027-06')[$sales->id];
    expect($result['category'])->toBe('gold')
        ->and($result['period'])->toMatchArray(['start' => '2027-06', 'points' => 30]);
    // applied once: the past month is closed again
    $this->actingAs($f['admin'])->post('/dealer-settings/sales-categories', assignBody($sales, 'platinum', '2027-06'))->assertSessionHasErrors('effective_month');
});

it('lets only Admin approve all recommendations', function () {
    [$f] = recommendationFixture();
    $supervisor = User::factory()->supervisor()->create(['dealer_id' => $f['dealer']->id]);

    $this->actingAs($supervisor)->post('/dealer-settings/sales-categories/approve-all')->assertForbidden();
});

it('lists an inactive Sales only through the month of deactivation', function () {
    $this->actingAs($this->admin)->patch("/users/{$this->sales->public_id}/status", ['is_active' => false]);
    $listed = fn () => $this->actingAs($this->admin)->get('/dealer-settings/sales-points')->assertInertia(fn ($page) => $page->has('sales', 1));
    $listed();

    $this->travelTo(CarbonImmutable::parse('2027-01-05 09:00:00', 'Asia/Jakarta'));
    $this->actingAs($this->admin)->get('/dealer-settings/sales-points')->assertInertia(fn ($page) => $page->has('sales', 0));
});
