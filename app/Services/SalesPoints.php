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

        // Dealer-wide on purpose: Fleet counts every DO of the customer, whoever sold it. First realized DO row per deal, grouped in PHP.
        $done = StageHistory::query()->realizedDo()->where('created_at', '>=', $window->start)->where('created_at', '<', $window->end)
            ->whereHas('dealTransaction', fn ($q) => $q->where('dealer_id', $actor->dealer_id))
            ->orderBy('created_at')->orderBy('id')->toBase() // The dashboard calls this; history rows stay unhydrated.
            ->get(['id', 'deal_transaction_id', 'created_at', 'sales_points'])->unique('deal_transaction_id');
        $dealRows = DealTransaction::query()->whereKey($done->pluck('deal_transaction_id')->all())->toBase()
            ->get(['id', 'sales_id', 'customer_id', 'vehicle_model'])->keyBy('id');
        $customerUnits = $done->countBy(fn (object $row): int => $dealRows[$row->deal_transaction_id]->customer_id);
        $visible = DealTransaction::query()->visibleInReportsTo($actor)->whereIn('id', $done->pluck('deal_transaction_id'))->pluck('id')->flip();
        $deals = $done->filter(fn (object $row): bool => $visible->has($row->deal_transaction_id))->map(function (object $row) use ($rules, $customerUnits, $dealRows, $actor): array {
            $deal = $dealRows[$row->deal_transaction_id];
            $fleet = $rules !== null && $customerUnits[$deal->customer_id] >= $rules->fleet_min_units;
            // A DO written by pre-release code (between migrate and deploy) has no snapshot; read the master instead.
            $points = $row->sales_points ?? SalesPointRules::modelPoints((int) $actor->dealer_id, $deal->vehicle_model);

            return ['sales' => $deal->sales_id, 'id' => $row->deal_transaction_id, 'vehicle_model' => $deal->vehicle_model,
                'done_on' => CarbonImmutable::parse($row->created_at, 'UTC')->setTimezone('Asia/Jakarta')->format('Y-m-d'), 'points' => $fleet ? (int) $rules->fleet_points : (int) $points, 'fleet' => $fleet];
        })->groupBy('sales');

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

        return [
            'month' => $month, 'careerStartsOn' => $careerStartsOn,
            'countsForCareer' => $careerStartsOn === null || $month >= substr($careerStartsOn, 0, 7),
            'rows' => $users->map(function (User $user) use ($deals, $categories, $rules): array {
                $userDeals = $deals->get($user->id, collect());
                $category = $categories->get($user->id)?->category;
                $target = $category === null ? null : ($rules?->categories[$category->value]['monthly_target'] ?? null);
                $points = $userDeals->sum('points');
                $percent = $target > 0 ? round($points / $target * 100, 1) : null;

                return ['user_id' => $user->id, 'name' => $user->name, 'is_active' => (bool) $user->is_active,
                    'category' => $category?->value, 'category_label' => $category?->label(),
                    'units' => $userDeals->count(), 'points' => $points, 'target' => $target === null ? null : (int) $target,
                    'percent' => $percent, 'band' => self::band($percent),
                    'deals' => $userDeals->map(fn (array $deal): array => collect($deal)->except('sales')->all())->values()->all()];
            })->values()->all(),
        ];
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
