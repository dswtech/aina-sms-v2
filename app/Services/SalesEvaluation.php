<?php

namespace App\Services;

use App\Enums\UserRole;
use App\Models\SalesCategoryAssignment;
use App\Models\User;
use App\Support\ReportingPeriod;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Category evaluation periods and recommendations, computed on read from DO points and the category history. Never changes a category.
 */
final class SalesEvaluation
{
    private const UP = ['trainee' => 'silver', 'silver' => 'gold', 'gold' => 'platinum'];

    private const DOWN = ['silver' => 'trainee', 'gold' => 'silver', 'platinum' => 'gold'];

    /**
     * @param  array<int, array{category:string, effective_month:string}>  $assignments  ascending
     * @param  array<string, array{units:int, points:int}>  $monthly
     * @param  callable(string): ?array<string, array<string, int|null>>  $rulesFor  categories of the rule set in force that month
     * @return array<string, mixed>|null
     */
    public static function evaluate(array $assignments, array $monthly, callable $rulesFor, string $careerStartMonth, string $asOfMonth, string $currentMonth): ?array
    {
        $history = array_values(array_filter($assignments, fn (array $a): bool => $a['effective_month'] <= $asOfMonth));
        if ($asOfMonth < $careerStartMonth || $history === []) {
            return null;
        }
        $category = end($history)['category'];
        $start = max(end($history)['effective_month'], $careerStartMonth);
        $wasDemotedFromSilver = false;
        for ($i = 1; $i < count($history); $i++) {
            $wasDemotedFromSilver = $wasDemotedFromSilver || ($history[$i - 1]['category'] === 'silver' && $history[$i]['category'] === 'trainee');
        }
        $complete = fn (string $month): bool => $month < $currentMonth;
        $sum = fn (string $from, string $to): int => array_sum(array_map(fn (string $m): int => $monthly[$m]['points'] ?? 0, self::range($from, $to)));
        $actions = [];

        for ($periodStart = $start; ; $periodStart = self::shift($periodEnd, 1)) {
            $rule = $rulesFor($periodStart)[$category] ?? null;
            // a rule set saved before the evaluation thresholds existed cannot be evaluated
            if ($rule === null || ! array_key_exists('extended_minimum', $rule)) {
                return null;
            }
            $rule += ['promote_minimum' => null, 'stay_minimum' => null];
            $length = (int) $rule['evaluation_months'];
            $periodEnd = self::shift($periodStart, $length - 1);
            $outcome = null;
            $extended = false;
            if ($complete($periodEnd) && $periodEnd <= $asOfMonth) {
                $outcome = self::decide($category, $rule, $sum($periodStart, $periodEnd), $length);
                if ($outcome['action'] === 'extend') {
                    $extended = true;
                    $periodEnd = self::shift($periodEnd, 1);
                    $outcome = $asOfMonth === self::shift($periodEnd, -1) ? $outcome : null;
                    if ($complete($periodEnd) && $periodEnd <= $asOfMonth) {
                        $outcome = self::decideExtension($category, $rule, $sum($periodStart, $periodEnd), $length + 1, $wasDemotedFromSilver);
                    }
                }
                if ($outcome !== null && $outcome['action'] !== 'extend' && $outcome['action'] !== 'stay') {
                    $actions[] = $outcome + ['period_end' => $periodEnd];
                }
            }
            if ($asOfMonth <= $periodEnd) {
                break;
            }
        }

        $shown = self::range($periodStart, $asOfMonth);
        $status = match (true) {
            $asOfMonth === $periodEnd && $complete($periodEnd) && $outcome !== null && $outcome['action'] !== 'extend' => 'ended',
            $extended && $asOfMonth === $periodEnd => 'extension',
            default => 'running',
        };

        $zeroSales = ['months' => 0, 'warning' => false];
        if ($category !== 'trainee') {
            $zeroMonths = 0;
            $events = [];
            foreach (self::range($start, min($asOfMonth, self::shift($currentMonth, -1))) as $month) {
                $zeroMonths = ($monthly[$month]['units'] ?? 0) === 0 ? $zeroMonths + 1 : 0;
                if ($zeroMonths >= 2) {
                    $events[] = ['action' => 'out', 'to' => null, 'reason' => $zeroMonths.' bulan berturut-turut tanpa penjualan', 'period_end' => $month];
                }
            }
            // A DO in the unfinished month already ends the warning. Seen from the running month, a still open month without one is a last call.
            $open = $asOfMonth > $currentMonth;
            if (($open || ($asOfMonth === $currentMonth && $zeroMonths === 1)) && ($monthly[$currentMonth]['units'] ?? 0) > 0) {
                $zeroMonths = 0;
            }
            $zeroSales = ['months' => $zeroMonths, 'warning' => $zeroMonths === 1] + ($open && $zeroMonths === 1 ? ['open_month' => $currentMonth] : []);
            $actions = array_merge($actions, $events);
            if ($zeroMonths >= 2 && $events !== []) {
                $outcome = array_diff_key($events[array_key_last($events)], ['period_end' => true]);
            }
        }
        // stable sort keeps a no-sales "out" after a period outcome of the same month, so it wins
        usort($actions, fn (array $a, array $b): int => $a['period_end'] <=> $b['period_end']);

        return [
            'category' => $category,
            'period' => [
                'start' => $periodStart, 'end' => $periodEnd, 'month_index' => count($shown), 'length' => count(self::range($periodStart, $periodEnd)),
                'extended' => $extended, 'status' => $status, 'points' => $sum($periodStart, $asOfMonth),
                'promote_minimum' => $rule['promote_minimum'], 'stay_minimum' => $rule['stay_minimum'], 'extended_minimum' => $rule['extended_minimum'],
                'months' => array_map(fn (string $m): array => ['month' => $m, 'units' => $monthly[$m]['units'] ?? 0, 'points' => $monthly[$m]['points'] ?? 0], $shown),
            ],
            'outcome' => $outcome,
            'zero_sales' => $zeroSales,
            'latest_action' => $actions === [] ? null : end($actions),
        ];
    }

    /**
     * @param  array<int, int|string>  $userIds
     * @return array<int|string, array<string, mixed>|null> keyed by user id
     */
    public static function forUsers(int $dealerId, array $userIds, string $asOfMonth): array
    {
        $career = DB::table('dealers')->where('id', $dealerId)->value('sales_points_career_starts_on');
        $career = $career === null ? '' : substr((string) $career, 0, 7);
        $assignments = SalesCategoryAssignment::query()->where('dealer_id', $dealerId)->whereIn('user_id', $userIds)
            ->orderBy('effective_month')->get(['user_id', 'category', 'effective_month'])
            ->groupBy('user_id')->map(fn ($rows) => $rows->map(fn (SalesCategoryAssignment $a): array => [
                'category' => $a->category->value, 'effective_month' => $a->effective_month->format('Y-m'),
            ])->values()->all());
        $starts = $assignments->map(fn (array $rows) => collect($rows)->where('effective_month', '<=', $asOfMonth)->last()['effective_month'] ?? null)
            ->filter()->map(fn (string $month): string => max($month, $career));
        // shortcut: range is unbounded (earliest category start → asOf), cap it or roll it up if Sales keep one category for years
        $monthly = $starts->isEmpty() ? [] : app(SalesPoints::class)->dealerMonthly($dealerId, $starts->min(), $asOfMonth);
        $rules = [];
        $rulesFor = function (string $month) use ($dealerId, &$rules): ?array {
            if (! array_key_exists($month, $rules)) {
                $rules[$month] = SalesPointRules::for($dealerId, $month)?->categories;
            }

            return $rules[$month];
        };
        // Last month can still gain a late DO while it is open, so it is not complete yet.
        $current = ReportingPeriod::earliestOpen()->format('Y-m');

        return collect($userIds)->mapWithKeys(fn (int|string $id): array => [$id => $starts->has($id)
            ? self::evaluate($assignments->get($id, []), $monthly[$id] ?? [], $rulesFor, $career, $asOfMonth, $current) : null])->all();
    }

    /**
     * Active Sales whose latest promote/demote/out recommendation still waits for the Admin, as of the last complete month.
     * apply_month is the month right after the period ended, so a late Admin does not leave a gap in the new category.
     *
     * @param  array<int, int>|null  $userIds  null = every Sales of the dealer
     * @return array<int, array<string, mixed>>
     */
    public static function pending(int $dealerId, ?array $userIds = null): array
    {
        $users = User::query()->where('dealer_id', $dealerId)->where('is_active', true)->where('role', UserRole::Sales)
            ->when($userIds !== null, fn ($q) => $q->whereIn('id', $userIds))->orderBy('name')->get(['id', 'name']);
        $results = self::forUsers($dealerId, $users->modelKeys(), now('Asia/Jakarta')->subMonthNoOverflow()->format('Y-m'));

        // an assignment after the period ended means the Admin already acted, even when it starts this month (beyond asOf)
        $latest = SalesCategoryAssignment::query()->where('dealer_id', $dealerId)->whereIn('user_id', $users->modelKeys())->groupBy('user_id')
            ->selectRaw('user_id, max(effective_month) as latest')->pluck('latest', 'user_id');

        return $users->filter(fn (User $u): bool => isset($results[$u->id]['latest_action'])
            && substr((string) $latest[$u->id], 0, 7) <= $results[$u->id]['latest_action']['period_end'])
            ->map(fn (User $u): array => ['user_id' => $u->id, 'name' => $u->name, 'apply_month' => self::shift($results[$u->id]['latest_action']['period_end'], 1)]
                + $results[$u->id])->values()->all();
    }

    /**
     * @param  array<string, int|null>  $rule
     * @return array{action: string, to: string|null, reason: string}
     */
    private static function decide(string $category, array $rule, int $points, int $months): array
    {
        $up = self::UP[$category] ?? null;
        $label = fn (?string $c): string => ucfirst((string) $c);

        return match (true) {
            $up !== null && $rule['promote_minimum'] !== null && $points >= $rule['promote_minimum'] => ['action' => 'promote', 'to' => $up,
                'reason' => "{$points} poin dalam {$months} bulan ≥ {$rule['promote_minimum']}: naik ke {$label($up)}"],
            $rule['stay_minimum'] !== null && $points >= $rule['stay_minimum'] => ['action' => 'stay', 'to' => null,
                'reason' => "{$points} poin dalam {$months} bulan ≥ {$rule['stay_minimum']}: tetap {$label($category)}"],
            default => ['action' => 'extend', 'to' => null,
                'reason' => "{$points} poin dalam {$months} bulan < ".($rule['stay_minimum'] ?? $rule['promote_minimum']).': perpanjang 1 bulan'],
        };
    }

    /**
     * @param  array<string, int|null>  $rule
     * @return array{action: string, to: string|null, reason: string}
     */
    private static function decideExtension(string $category, array $rule, int $points, int $months, bool $wasDemotedFromSilver): array
    {
        $min = $rule['extended_minimum'];
        $prefix = "{$points} poin dalam {$months} bulan";
        if ($points >= $min) {
            return $category === 'trainee'
                ? ['action' => 'promote', 'to' => 'silver', 'reason' => "{$prefix} ≥ {$min}: naik ke Silver"]
                : ['action' => 'stay', 'to' => null, 'reason' => "{$prefix} ≥ {$min}: tetap ".ucfirst($category)];
        }
        if ($category === 'trainee' || ($category === 'silver' && $wasDemotedFromSilver)) {
            return ['action' => 'out', 'to' => null, 'reason' => "{$prefix} < {$min}".($category === 'silver' ? ' dan pernah turun dari Silver ke Trainee' : '').': keluar (Freelance)'];
        }

        return ['action' => 'demote', 'to' => self::DOWN[$category], 'reason' => "{$prefix} < {$min}: turun ke ".ucfirst(self::DOWN[$category])];
    }

    private static function shift(string $month, int $months): string
    {
        return CarbonImmutable::createFromFormat('!Y-m', $month)->addMonthsNoOverflow($months)->format('Y-m');
    }

    /** @return list<string> months from..to inclusive, empty when to < from */
    private static function range(string $from, string $to): array
    {
        $months = [];
        for ($m = $from; $m <= $to; $m = self::shift($m, 1)) {
            $months[] = $m;
        }

        return $months;
    }
}
