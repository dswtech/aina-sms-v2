<?php

use App\Models\Dealer;
use App\Models\SalesCategoryAssignment;
use App\Models\User;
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
