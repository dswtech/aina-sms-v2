<?php

namespace App\Http\Controllers;

use App\Enums\SalesCategory;
use App\Models\User;
use App\Services\SalesPointRules;
use App\Services\SalesPoints;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

/** Monthly sales points. Every role reaches it; SalesPoints scopes the rows to the actor. */
class SalesPointsController extends Controller
{
    /** Rule fields shown on the rules page; a field missing from an older rule set shows as null. */
    private const THRESHOLDS = ['monthly_target' => null, 'evaluation_months' => null, 'promote_minimum' => null, 'stay_minimum' => null, 'extended_minimum' => null];

    public function index(Request $request, SalesPoints $points): Response
    {
        /** @var User $actor */
        $actor = $request->user();
        [$month, $current] = $this->month($request);

        return Inertia::render('sales-points/index', ['report' => $points->month($actor, $month), 'currentMonth' => $current]);
    }

    /** The dealer's point rule set in force for the month, read-only for every role. */
    public function rules(Request $request): Response
    {
        /** @var User $actor */
        $actor = $request->user();
        [$month, $current] = $this->month($request);
        $set = SalesPointRules::for((int) $actor->dealer_id, $month);
        $careerStartsOn = DB::table('dealers')->where('id', $actor->dealer_id)->value('sales_points_career_starts_on');

        return Inertia::render('sales-points/rules', [
            'month' => $month, 'currentMonth' => $current,
            'careerStartsOn' => $careerStartsOn === null ? null : substr((string) $careerStartsOn, 0, 10),
            'rules' => $set === null ? null : [
                'effectiveMonth' => substr((string) $set->effective_month, 0, 7),
                'fleetPoints' => (int) $set->fleet_points, 'fleetMinUnits' => (int) $set->fleet_min_units,
                'categories' => array_map(fn (SalesCategory $c): array => ['category' => $c->value, 'label' => $c->label()]
                    + array_map(fn ($v): ?int => $v === null ? null : (int) $v, array_intersect_key($set->categories[$c->value] + self::THRESHOLDS, self::THRESHOLDS)), SalesCategory::cases()),
            ],
        ]);
    }

    /** @return array{string, string} the requested Y-m (default current) and the current Jakarta month */
    private function month(Request $request): array
    {
        $current = now('Asia/Jakarta')->format('Y-m');

        return [$request->validate(['month' => ['sometimes', 'required', 'date_format:Y-m', 'before_or_equal:'.$current]])['month'] ?? $current, $current];
    }
}
