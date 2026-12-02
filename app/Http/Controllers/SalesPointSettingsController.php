<?php

namespace App\Http\Controllers;

use App\Enums\UserRole;
use App\Models\AuditLog;
use App\Models\SalesCategoryAssignment;
use App\Models\User;
use App\Services\SalesEvaluation;
use App\Services\SalesPointRules;
use App\Services\SalesPointSettings;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

/** Admin-only; the role gate lives on the route group. */
class SalesPointSettingsController extends Controller
{
    private function actor(Request $request): User
    {
        /** @var User $actor */
        $actor = $request->user();

        return $actor;
    }

    public function edit(Request $request): Response
    {
        $actor = $this->actor($request);
        $current = SalesPointSettings::currentMonth();
        $rows = fn ($r) => ['effective_month' => substr($r->effective_month, 0, 7), 'categories' => is_string($r->categories) ? json_decode($r->categories, true) : $r->categories, 'fleet_points' => $r->fleet_points, 'fleet_min_units' => $r->fleet_min_units];
        $assignments = SalesCategoryAssignment::where('dealer_id', $actor->dealer_id)->orderByDesc('effective_month')->get()->groupBy('user_id');
        $rules = SalesPointRules::for($actor->dealer_id, $current);

        return Inertia::render('dealer-settings/sales-points', [
            'currentMonth' => $current,
            'recommendations' => $this->recommendations($actor),
            'rules' => $rules === null ? null : $rows($rules),
            'ruleHistory' => DB::table('sales_point_rule_sets')->where('dealer_id', $actor->dealer_id)->orderByDesc('effective_month')->get()->map($rows)->values(),
            'sales' => $this->listedSales($actor, $current)->map(function (User $u) use ($assignments, $current): array {
                $list = $assignments->get($u->id, collect());
                $sole = $list->count() === 1;
                $currentRow = $list->first(fn ($a) => $a->effective_month->format('Y-m') <= $current);

                return ['id' => $u->id, 'name' => $u->name, 'is_active' => (bool) $u->is_active, 'current' => $currentRow?->category->value,
                    'history' => $list->map(fn ($a): array => ['id' => $a->id, 'category' => $a->category->value,
                        'effective_month' => $a->effective_month->format('Y-m'), 'deletable' => SalesPointSettings::deletable($a, $sole)])->values()];
            })->values(),
        ]);
    }

    /**
     * Pending recommendations with the months of the period the recommendation came from (pending() itself looks at the period after it).
     *
     * @return array<int, array<string, mixed>>
     */
    private function recommendations(User $actor): array
    {
        return array_map(function (array $r) use ($actor): array {
            $ended = SalesEvaluation::forUsers($actor->dealer_id, [$r['user_id']], $r['latest_action']['period_end'])[$r['user_id']];

            return ['user_id' => $r['user_id'], 'name' => $r['name'], 'category' => $r['category'], 'latest_action' => $r['latest_action'],
                'apply_month' => $r['apply_month'], 'period' => ($ended ?? $r)['period']];
        }, SalesEvaluation::pending($actor->dealer_id));
    }

    /**
     * Inactive Sales stay listed only through the month they were deactivated.
     *
     * @return Collection<int, User>
     */
    private function listedSales(User $actor, string $current): Collection
    {
        $sales = User::where('dealer_id', $actor->dealer_id)->where('role', UserRole::Sales)->orderBy('name')->get(['id', 'public_id', 'name', 'is_active']);
        $deactivated = AuditLog::where('dealer_id', $actor->dealer_id)->where('action', 'user.deactivated')
            ->whereIn('subject_public_id', $sales->where('is_active', false)->pluck('public_id'))
            ->get(['subject_public_id', 'created_at'])->groupBy('subject_public_id')
            ->map(fn ($logs) => $logs->max('created_at')->setTimezone('Asia/Jakarta')->format('Y-m'));

        return $sales->filter(fn (User $u): bool => $u->is_active || ($deactivated[$u->public_id] ?? '') >= $current)->values();
    }

    /** Applies every pending promote/demote recommendation from the month after its period; "out" needs a deactivation instead. */
    public function approveAll(Request $request, SalesPointSettings $settings): RedirectResponse
    {
        $actor = $this->actor($request);
        DB::transaction(function () use ($actor, $settings): void {
            foreach (SalesEvaluation::pending($actor->dealer_id) as $r) {
                if ($r['latest_action']['to'] !== null) {
                    $settings->assignCategory($actor, ['user_id' => $r['user_id'], 'category' => $r['latest_action']['to'],
                        'effective_month' => $r['apply_month']]);
                }
            }
        });

        return back();
    }

    public function saveRules(Request $request, SalesPointSettings $settings): RedirectResponse
    {
        $settings->saveRules($this->actor($request), $request->all());

        return back();
    }

    public function assign(Request $request, SalesPointSettings $settings): RedirectResponse
    {
        $settings->assignCategory($this->actor($request), $request->all());

        return back();
    }

    public function destroy(Request $request, SalesPointSettings $settings, int $assignment): RedirectResponse
    {
        $settings->deleteCategory($this->actor($request), $assignment);

        return back();
    }
}
