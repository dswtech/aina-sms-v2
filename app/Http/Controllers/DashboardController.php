<?php

namespace App\Http\Controllers;

use App\Enums\UserRole;
use App\Models\User;
use App\Services\SalesPoints;
use App\Services\StageAchievements;
use App\Services\TargetHistory;
use App\Services\TeamPerformance;
use App\Support\ReportingPeriod;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function index(Request $request, TeamPerformance $performance, StageAchievements $achievements, SalesPoints $points): Response
    {
        $props = $this->props($request, $performance);
        $actor = $request->user();
        $month = substr($props['dashboard']['period'], 0, 7);
        $window = new ReportingPeriod($month);
        $props['dashboard']['stageAchievement'] = $actor->role === UserRole::Supervisor ? $achievements->bySales($actor, $window) : null;
        // A Sales actor always gets exactly their own row.
        $props['dashboard']['salesPoints'] = $actor->role === UserRole::Sales ? $points->month($actor, $month)['rows'][0] : null;

        return Inertia::render('dashboard', $props);
    }

    public function targets(Request $request, TeamPerformance $performance, TargetHistory $history): Response
    {
        return $this->renderTabs($request, $performance, $history, 'targets/index');
    }

    public function targetPlans(Request $request, TeamPerformance $performance): Response
    {
        return $this->render($request, $performance, 'targets/plans');
    }

    public function teams(Request $request, TeamPerformance $performance, TargetHistory $history): Response
    {
        return $this->renderTabs($request, $performance, $history, 'team-performance/index');
    }

    /** Only the open tab is computed. */
    private function renderTabs(Request $request, TeamPerformance $performance, TargetHistory $history, string $component): Response
    {
        $view = $request->validate(['view' => ['nullable', Rule::in(['performance', 'contribution'])]])['view'] ?? null;
        if ($view !== 'contribution') {
            return $this->render($request, $performance, $component);
        }

        return Inertia::render($component, ['contribution' => $history->contribution($request->user(), $this->month($request))]);
    }

    private function render(Request $request, TeamPerformance $performance, string $component): Response
    {
        return Inertia::render($component, $this->props($request, $performance));
    }

    /** @return array<string, mixed> */
    private function props(Request $request, TeamPerformance $performance): array
    {
        /** @var User $actor */
        $actor = $request->user();

        return $performance->build($actor, $this->month($request));
    }

    private function month(Request $request): string
    {
        return $request->validate(['period' => ['sometimes', 'required', 'date_format:Y-m']])['period'] ?? now('Asia/Jakarta')->format('Y-m');
    }
}
