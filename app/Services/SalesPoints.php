<?php

namespace App\Services;

use App\Enums\UserRole;
use App\Models\DealTransaction;
use App\Models\SalesCategoryAssignment;
use App\Models\StageHistory;
use App\Models\Team;
use App\Models\TeamMembership;
use App\Models\User;
use App\Support\ReportingPeriod;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Monthly sales point grading. Units follow TargetHistory's attribution: one realized DO per deal per Jakarta month, credited to the deal's Sales.
 */
class SalesPoints
{
    /** @return array<string, mixed> */
    public function month(User $actor, string $month): array
    {
        $window = new ReportingPeriod($month);
        $rules = SalesPointRules::for((int) $actor->dealer_id, $month);
        $careerStartsOn = DB::table('dealers')->where('id', $actor->dealer_id)->value('sales_points_career_starts_on');
        $careerStartsOn = $careerStartsOn === null ? null : substr((string) $careerStartsOn, 0, 10);

        $all = $this->realizedDeals((int) $actor->dealer_id, $month, $month);
        $visible = DealTransaction::query()->visibleInReportsTo($actor)->whereIn('id', $all->pluck('id'))->pluck('id')->flip();
        $deals = $all->filter(fn (array $deal): bool => $visible->has($deal['id']))->groupBy('sales');

        $categories = SalesCategoryAssignment::query()->where('dealer_id', $actor->dealer_id)->whereDate('effective_month', '<=', $month.'-01')
            ->orderBy('effective_month')->get(['user_id', 'category'])->keyBy('user_id');
        $inScope = match ($actor->role) {
            UserRole::Sales => collect([$actor->id]),
            UserRole::Supervisor => TeamMembership::query()->whereIn('team_id', Team::query()->visibleTo($actor)->select('id'))
                ->whereNull('ended_at')->where('role', UserRole::Sales)->pluck('user_id'),
            default => $categories->keys(),
        };
        $ids = $deals->keys()->merge($actor->role === UserRole::Sales ? $inScope : $categories->keys()->intersect($inScope))->unique();
        // An inactive Sales is listed only in months where they have a visible DO.
        $users = User::query()->where('dealer_id', $actor->dealer_id)->whereKey($ids->all())->orderBy('name')->get(['id', 'name', 'is_active'])
            ->filter(fn (User $u): bool => $u->is_active || $deals->has($u->id));

        $evaluations = SalesEvaluation::forUsers((int) $actor->dealer_id, $users->modelKeys(), $month);

        return [
            'month' => $month, 'careerStartsOn' => $careerStartsOn,
            'countsForCareer' => $careerStartsOn === null || $month >= substr($careerStartsOn, 0, 7),
            'rows' => $users->map(function (User $user) use ($deals, $categories, $rules, $evaluations): array {
                $userDeals = $deals->get($user->id, collect());
                $category = $categories->get($user->id)?->category;
                $target = $category === null ? null : ($rules?->categories[$category->value]['monthly_target'] ?? null);
                $points = $userDeals->sum('points');
                $percent = $target > 0 ? round($points / $target * 100, 1) : null;

                return ['user_id' => $user->id, 'name' => $user->name, 'is_active' => (bool) $user->is_active,
                    'category' => $category?->value, 'category_label' => $category?->label(),
                    'units' => $userDeals->count(), 'points' => $points, 'target' => $target === null ? null : (int) $target,
                    'percent' => $percent, 'band' => self::band($percent),
                    'evaluation' => $evaluations[$user->id] ?? null,
                    'deals' => $userDeals->map(fn (array $deal): array => collect($deal)->except(['sales', 'month'])->all())->values()->all()];
            })->values()->all(),
        ];
    }

    /**
     * Units and points per Sales per month across a range, dealer-wide (no viewer scope).
     *
     * @return array<int, array<string, array{units:int, points:int}>>
     */
    public function dealerMonthly(int $dealerId, string $fromMonth, string $toMonth): array
    {
        return $this->realizedDeals($dealerId, $fromMonth, $toMonth)->groupBy('sales')->map(
            fn ($deals) => $deals->groupBy('month')->map(fn ($m) => ['units' => $m->count(), 'points' => (int) $m->sum('points')])->all()
        )->all();
    }

    /**
     * Every realized DO of the dealer in the range, one per deal per Jakarta month, with Fleet applied per month.
     * Dealer-wide on purpose: Fleet counts every DO of the customer, whoever sold it.
     *
     * @return Collection<int, array{sales: mixed, id: mixed, vehicle_model: mixed, month: mixed, done_on: string, points: int, fleet: bool}>
     */
    private function realizedDeals(int $dealerId, string $fromMonth, string $toMonth)
    {
        $window = new ReportingPeriod($fromMonth, $toMonth);
        $done = StageHistory::query()->realizedDo()->where('created_at', '>=', $window->start)->where('created_at', '<', $window->end)
            ->whereHas('dealTransaction', fn ($q) => $q->where('dealer_id', $dealerId))
            ->orderBy('created_at')->orderBy('id')->toBase() // The dashboard calls this; history rows stay unhydrated.
            ->get(['id', 'deal_transaction_id', 'created_at', 'sales_points'])
            ->each(fn (object $row) => $row->month = CarbonImmutable::parse($row->created_at, 'UTC')->setTimezone('Asia/Jakarta')->format('Y-m'))
            ->unique(fn (object $row): string => $row->deal_transaction_id.'|'.$row->month);
        $dealRows = DealTransaction::query()->whereKey($done->pluck('deal_transaction_id')->unique()->all())->toBase()
            ->get(['id', 'sales_id', 'customer_id', 'vehicle_model'])->keyBy('id');
        $customerUnits = $done->countBy(fn (object $row): string => $row->month.'|'.$dealRows[$row->deal_transaction_id]->customer_id);
        $rules = [];

        return $done->map(function (object $row) use ($dealerId, $dealRows, $customerUnits, &$rules): array {
            $deal = $dealRows[$row->deal_transaction_id];
            if (! array_key_exists($row->month, $rules)) {
                $rules[$row->month] = SalesPointRules::for($dealerId, $row->month);
            }
            $rule = $rules[$row->month];
            $fleet = $rule !== null && $customerUnits[$row->month.'|'.$deal->customer_id] >= $rule->fleet_min_units;
            // A DO written by pre-release code (between migrate and deploy) has no snapshot; read the master instead.
            $points = $row->sales_points ?? SalesPointRules::modelPoints($dealerId, $deal->vehicle_model);

            return ['sales' => $deal->sales_id, 'id' => $row->deal_transaction_id, 'vehicle_model' => $deal->vehicle_model, 'month' => $row->month,
                'done_on' => CarbonImmutable::parse($row->created_at, 'UTC')->setTimezone('Asia/Jakarta')->format('Y-m-d'),
                'points' => $fleet ? (int) $rule->fleet_points : (int) $points, 'fleet' => $fleet];
        })->values();
    }

    /** Matches the SK progressive factor steps: below 100%, ≥100%, ≥110%, ≥120%. */
    public static function band(?float $percent): ?string
    {
        return match (true) {
            $percent === null => null,
            $percent >= 120 => '120',
            $percent >= 110 => '110',
            $percent >= 100 => '100',
            default => 'below',
        };
    }
}
