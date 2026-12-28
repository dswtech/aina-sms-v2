<?php

use App\Enums\UserRole;
use App\Models\Customer;
use App\Models\Dealer;
use App\Models\SalesCategoryAssignment;
use App\Models\StageHistory;
use App\Models\Team;
use App\Models\TeamMembership;
use App\Models\TeamTarget;
use App\Models\TeamTargetRevision;
use App\Services\SalesEvaluation;
use App\Services\SalesPointRules;
use App\Services\SalesPoints;
use Database\Seeders\DevelopmentDemoSeeder;
use Database\Seeders\DevelopmentPointsSeeder;
use Illuminate\Support\Facades\DB;

it('seeds repeatable career paths, past DOs and Supervisor targets of at most 20 units', function () {
    $originalEnvironment = app()->environment();
    app()->detectEnvironment(fn (): string => 'local');
    // The base demo ran last month, so its "this month" DOs sit in November until the points seeder moves them.
    $this->travelTo(now('Asia/Jakarta')->setDate(2026, 11, 20)->setTime(10, 0));
    try {
        $this->seed(DevelopmentDemoSeeder::class);
        $baseDos = StageHistory::query()->where('to_stage', 'do')->count();
        $this->travelTo(now('Asia/Jakarta')->setDate(2026, 12, 15)->setTime(10, 0));
        // A migration default (never saved) hides the demo rules and goes; one the Admin re-saved stays.
        $dealerId = Dealer::query()->where('name', 'AINA Development Dealer')->value('id');
        $rule = fn (string $month, string $updatedAt): array => ['dealer_id' => $dealerId, 'effective_month' => $month, 'categories' => json_encode(SalesPointRules::DEFAULT_CATEGORIES),
            'fleet_points' => 15, 'fleet_min_units' => 3, 'created_by_id' => null, 'created_at' => '2026-11-01 00:00:00', 'updated_at' => $updatedAt];
        expect(DB::table('sales_point_rule_sets')->where('dealer_id', $dealerId)->whereDate('effective_month', '2026-11-01')->exists())->toBeTrue(); // from Dealer::created
        DB::table('sales_point_rule_sets')->insert($rule('2026-10-01', '2026-11-05 09:00:00'));
        $this->seed(DevelopmentPointsSeeder::class);
        expect(DB::table('sales_point_rule_sets')->where('dealer_id', $dealerId)->orderBy('effective_month')->pluck('effective_month')->map(fn ($m) => substr((string) $m, 0, 10))->all())
            ->toBe(['2026-03-01', '2026-10-01']);
        $counts = fn (): array => [SalesCategoryAssignment::query()->count(), Customer::query()->where('notes', DevelopmentPointsSeeder::CUSTOMER_NOTE)->count(),
            TeamTarget::query()->count(), TeamTargetRevision::query()->count(), DB::table('team_target_allocations')->count()];
        $first = $counts();
        $this->seed(DevelopmentPointsSeeder::class);
        expect($counts())->toBe($first)
            ->and(StageHistory::query()->where('to_stage', 'do')->whereHas('dealTransaction.customer', fn ($q) => $q->where('notes', '[demo] Pelanggan contoh untuk pengembangan lokal.'))
                ->where('created_at', '>=', now('Asia/Jakarta')->startOfMonth()->utc())->count())->toBe($baseDos)
            // The move keeps late-entry rows late: recorded_at travels with created_at.
            ->and(StageHistory::query()->where('to_stage', 'do')->whereNotNull('recorded_at')->exists())->toBeTrue()
            ->and(StageHistory::query()->whereColumn('recorded_at', '<', 'created_at')->exists())->toBeFalse();

        $dealer = Dealer::query()->where('name', 'AINA Development Dealer')->firstOrFail();
        $sales = Team::query()->where('dealer_id', $dealer->id)->orderBy('id')->get()
            ->flatMap(fn (Team $team) => TeamMembership::query()->where('team_id', $team->id)->whereNull('ended_at')
                ->where('role', UserRole::Sales)->orderBy('user_id')->pluck('user_id'))->values();
        expect(substr((string) DB::table('dealers')->where('id', $dealer->id)->value('sales_points_career_starts_on'), 0, 10))->toBe('2026-03-01')
            ->and(DB::table('team_target_allocations')->max('target_units'))->toBeLessThanOrEqual(20)
            ->and(TeamTarget::query()->whereDate('period', '>=', '2026-03-01')->whereDate('period', '<=', '2026-12-01')->count())->toBe(30);
        foreach (TeamTarget::query()->whereDate('period', '<=', '2026-12-01')->with('allocations')->get() as $target) {
            $supervisor = TeamMembership::query()->where('team_id', $target->team_id)->where('role', UserRole::Supervisor)->value('user_id');
            expect($target->created_by_id === $supervisor || $target->revisions()->where('changed_by_id', $supervisor)->exists())->toBeTrue()
                ->and($target->allocations)->not->toBeEmpty();
        }

        $pending = collect(SalesEvaluation::pending($dealer->id));
        expect($pending->pluck('latest_action.action')->unique()->sort()->values()->all())->toBe(['demote', 'out', 'promote'])
            ->and($pending->pluck('user_id'))->not->toContain($sales[0]); // profile 1: Admin already acted
        expect(SalesEvaluation::forUsers($dealer->id, [$sales[2]], '2026-12')[$sales[2]]['period']['status'])->toBe('extension');

        $monthly = app(SalesPoints::class)->dealerMonthly($dealer->id, '2026-03', '2026-12');
        expect(array_keys($monthly[$sales[8]]))->toHaveCount(10)
            ->and($monthly[$sales[8]]['2026-11'])->toBe(['units' => 18, 'points' => 270]); // Fortuner 25 → Fleet 15
    } finally {
        $this->travelBack();
        app()->detectEnvironment(fn (): string => $originalEnvironment);
    }
});
