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

/* Sales point fixtures shared by the tests in tests/Feature/SalesPoints. */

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
