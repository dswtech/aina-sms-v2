<?php

use App\Enums\PipelineStage;
use App\Models\Customer;
use App\Models\Dealer;
use App\Models\DealTransaction;
use App\Models\SalesCategoryAssignment;
use App\Models\Team;
use App\Models\TeamMembership;
use App\Models\User;
use App\Services\SalesPointRules;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-11-20 09:00:00', 'Asia/Jakarta'));
    $this->dealer = Dealer::factory()->create();
    SalesPointRules::initialize($this->dealer->id, '2026-11');
    $this->supervisor = User::factory()->supervisor()->create(['dealer_id' => $this->dealer->id]);
    $this->team = Team::factory()->create(['dealer_id' => $this->dealer->id, 'created_at' => '2026-01-01 00:00:00']);
    $this->other = Team::factory()->create(['dealer_id' => $this->dealer->id, 'created_at' => '2026-01-01 00:00:00']);
    $join = fn (Team $team, User $user) => TeamMembership::create(['team_id' => $team->id, 'user_id' => $user->id, 'role' => $user->role, 'started_at' => '2026-01-01 00:00:00']);
    $join($this->team, $this->supervisor);
    $this->mine = User::factory()->sales()->create(['dealer_id' => $this->dealer->id, 'name' => 'Andi']);
    $this->theirs = User::factory()->sales()->create(['dealer_id' => $this->dealer->id, 'name' => 'Budi']);
    $join($this->team, $this->mine);
    $join($this->other, $this->theirs);
    foreach ([$this->mine, $this->theirs] as $sales) {
        SalesCategoryAssignment::create(['dealer_id' => $this->dealer->id, 'user_id' => $sales->id, 'category' => 'gold', 'effective_month' => '2026-11-01']);
    }
    $deal = DealTransaction::create(['dealer_id' => $this->dealer->id, 'team_id' => $this->team->id, 'customer_id' => Customer::factory()->create(['dealer_id' => $this->dealer->id])->id,
        'sales_id' => $this->mine->id, 'vehicle_model' => 'Avanza', 'current_stage' => PipelineStage::Do]);
    $deal->stageHistories()->create(['from_stage' => 'spk', 'to_stage' => 'do', 'actor_id' => $this->mine->id, 'created_at' => '2026-11-05 03:00:00',
        'po_confirmed' => true, 'dp_confirmed' => true, 'unit_confirmed' => true, 'sales_points' => 15]);
});

it('shows a supervisor only the sales of their team', function () {
    $this->actingAs($this->supervisor)->get('/sales-points?month=2026-11')->assertOk()->assertInertia(fn (Assert $p) => $p
        ->component('sales-points/index')
        ->where('report.month', '2026-11')
        ->has('report.rows', 1)
        ->where('report.rows.0.user_id', $this->mine->id)
        ->where('report.rows.0.points', 15));
});

it('shows a sales only their own row and defaults to the current Jakarta month', function () {
    $this->actingAs($this->theirs)->get('/sales-points')->assertOk()->assertInertia(fn (Assert $p) => $p
        ->where('report.month', '2026-11')
        ->has('report.rows', 1)
        ->where('report.rows.0.user_id', $this->theirs->id)
        ->where('report.rows.0.points', 0));
});

it('rejects a month after the current one', function () {
    $this->actingAs($this->supervisor)->get('/sales-points?month=2027-01')->assertSessionHasErrors('month');
    $this->actingAs($this->supervisor)->get('/sales-points?month=nope')->assertSessionHasErrors('month');
});

it('puts the sales own points on their dashboard only', function () {
    $this->actingAs($this->mine)->get('/dashboard')->assertOk()->assertInertia(fn (Assert $p) => $p
        ->where('dashboard.salesPoints.points', 15)
        ->where('dashboard.salesPoints.user_id', $this->mine->id));
    $this->actingAs($this->supervisor)->get('/dashboard')->assertOk()->assertInertia(fn (Assert $p) => $p
        ->where('dashboard.salesPoints', null));
});

it('gives the Sales dashboard the evaluation thresholds of their category', function () {
    $silver = User::factory()->sales()->create(['dealer_id' => $this->dealer->id, 'name' => 'Dedi']);
    TeamMembership::create(['team_id' => $this->team->id, 'user_id' => $silver->id, 'role' => $silver->role, 'started_at' => '2026-01-01 00:00:00']);
    pointsCategory($silver, 'silver', '2026-11');
    $this->actingAs($silver)->get('/dashboard')->assertOk()->assertInertia(fn (Assert $p) => $p
        ->where('dashboard.salesPoints.evaluation.period.stay_minimum', 160));
});

it('gives each row its evaluation, and null without a category', function () {
    $none = User::factory()->sales()->create(['dealer_id' => $this->dealer->id, 'name' => 'Cici']);
    TeamMembership::create(['team_id' => $this->team->id, 'user_id' => $none->id, 'role' => $none->role, 'started_at' => '2026-01-01 00:00:00']);
    $deal = DealTransaction::create(['dealer_id' => $this->dealer->id, 'team_id' => $this->team->id, 'customer_id' => Customer::factory()->create(['dealer_id' => $this->dealer->id])->id,
        'sales_id' => $none->id, 'vehicle_model' => 'Avanza', 'current_stage' => PipelineStage::Do]);
    $deal->stageHistories()->create(['from_stage' => 'spk', 'to_stage' => 'do', 'actor_id' => $none->id, 'created_at' => '2026-11-06 03:00:00',
        'po_confirmed' => true, 'dp_confirmed' => true, 'unit_confirmed' => true, 'sales_points' => 15]);

    $this->actingAs($this->supervisor)->get('/sales-points?month=2026-11')->assertOk()->assertInertia(fn (Assert $p) => $p
        ->has('report.rows', 2)
        ->where('report.rows.0.name', 'Andi')
        ->where('report.rows.0.evaluation.period.month_index', 1)
        ->where('report.rows.0.evaluation.period.points', 15)
        ->where('report.rows.1.name', 'Cici')
        ->where('report.rows.1.evaluation', null));
});

it('shows every role the rule set in force for the month', function () {
    DB::table('dealers')->where('id', $this->dealer->id)->update(['sales_points_career_starts_on' => '2026-12-01']);
    foreach ([$this->mine, $this->supervisor] as $user) {
        $this->actingAs($user)->get('/sales-points/rules?month=2026-11')->assertOk()->assertInertia(fn (Assert $p) => $p
            ->component('sales-points/rules')
            ->where('month', '2026-11')
            ->where('careerStartsOn', '2026-12-01')
            ->where('rules.effectiveMonth', '2026-11')
            ->where('rules.fleetPoints', 15)
            ->where('rules.fleetMinUnits', 3)
            ->has('rules.categories', 4)
            ->where('rules.categories.0', ['category' => 'trainee', 'label' => 'Trainee', 'monthly_target' => 20, 'evaluation_months' => 3, 'promote_minimum' => 60, 'stay_minimum' => null, 'extended_minimum' => 80])
            ->where('rules.categories.3.promote_minimum', null)
            ->where('rules.categories.3.stay_minimum', 360));
    }
});

it('shows no rule set before the first one and rejects a future month', function () {
    $this->actingAs($this->mine)->get('/sales-points/rules?month=2026-10')->assertOk()->assertInertia(fn (Assert $p) => $p->where('rules', null));
    $this->actingAs($this->mine)->get('/sales-points/rules?month=2027-01')->assertSessionHasErrors('month');
});

it('keeps the no-sales warning right on the third of the month', function () {
    DB::table('dealers')->where('id', $this->dealer->id)->update(['sales_points_career_starts_on' => '2026-11-01']);
    // Andi: December empty, January sold. Budi: November sold, December and January empty.
    foreach ([[$this->mine, '2027-01-15 03:00:00'], [$this->theirs, '2026-11-15 03:00:00']] as [$sales, $doneAt]) {
        $deal = DealTransaction::create(['dealer_id' => $this->dealer->id, 'team_id' => $this->team->id, 'customer_id' => Customer::factory()->create(['dealer_id' => $this->dealer->id])->id,
            'sales_id' => $sales->id, 'vehicle_model' => 'Avanza', 'current_stage' => PipelineStage::Do]);
        $deal->stageHistories()->create(['from_stage' => 'spk', 'to_stage' => 'do', 'actor_id' => $sales->id, 'created_at' => $doneAt,
            'po_confirmed' => true, 'dp_confirmed' => true, 'unit_confirmed' => true, 'sales_points' => 15]);
    }
    $zero = function (User $sales, string $url): array {
        $row = $this->actingAs($sales)->get($url)->assertOk()->inertiaProps();

        return ($row['report']['rows'][0] ?? $row['dashboard']['salesPoints'])['evaluation']['zero_sales'];
    };
    $this->travelTo(CarbonImmutable::parse('2027-02-03 09:00:00', 'Asia/Jakarta'));

    foreach (['/sales-points?month=2027-01', '/sales-points', '/dashboard'] as $url) {
        expect($zero($this->mine, $url))->toBe(['months' => 0, 'warning' => false]);
    }
    expect($zero($this->theirs, '/sales-points?month=2027-01'))->toBe(['months' => 1, 'warning' => true])
        ->and($zero($this->theirs, '/dashboard'))->toBe(['months' => 1, 'warning' => true, 'open_month' => '2027-01']);
});
