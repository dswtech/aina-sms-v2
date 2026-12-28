<?php

namespace App\Services;

use App\Enums\PipelineStage;
use App\Enums\UserRole;
use App\Models\DealTransaction;
use App\Models\Team;
use App\Models\TeamMembership;
use App\Models\User;
use App\Support\ReportingPeriod;
use Illuminate\Database\Eloquent\Builder;

class StageAchievements
{
    private const STAGES = [PipelineStage::Lead, PipelineStage::Prospect, PipelineStage::HotProspect, PipelineStage::Spk, PipelineStage::Do];

    /** @return array{stages: list<string>, rows: list<array{id: int, name: string, counts: array<string, int>}>, totals: array<string, int>} */
    public function bySales(User $actor, ReportingPeriod $window): array
    {
        $keys = array_map(fn (PipelineStage $stage): string => $stage->value, self::STAGES);
        $empty = array_fill_keys($keys, 0);
        $counts = [];
        foreach (self::STAGES as $stage) {
            DealTransaction::query()->visibleInReportsTo($actor)->reachedStage($stage, $window->start, $window->end)
                ->selectRaw('sales_id, count(*) as total')->groupBy('sales_id')->pluck('total', 'sales_id')
                ->each(function (int $total, int $salesId) use (&$counts, $empty, $stage): void {
                    $counts[$salesId] ??= $empty;
                    $counts[$salesId][$stage->value] = $total;
                });
        }
        $rows = array_map(fn (array $sales): array => [...$sales, 'counts' => $counts[$sales['id']] ?? $empty], $this->salesList($actor, array_keys($counts)));

        return ['stages' => $keys, 'rows' => $rows, 'totals' => $this->totals($rows, $empty)];
    }

    /**
     * Leads created in the period, each counted up to the furthest stage it ever reached, so the counts are cumulative.
     * Reached follows the acquisition mode in AnalyticsController; `open` is neither DO nor Lost today.
     *
     * @return array{stages: list<string>, rows: list<array{id: int, name: string, counts: array<string, int>, open: int}>, totals: array<string, int>}
     */
    public function conversionBySales(User $actor, ReportingPeriod $window): array
    {
        $keys = array_map(fn (PipelineStage $stage): string => $stage->value, self::STAGES);
        $empty = array_fill_keys($keys, 0);
        $query = DealTransaction::query()->visibleInReportsTo($actor)->select(['id', 'sales_id', 'current_stage'])
            ->where('created_at', '>=', $window->start)->where('created_at', '<', $window->end);
        foreach (array_slice(self::STAGES, 1) as $stage) {
            $query->withExists(['stageHistories as reached_'.$stage->value => function (Builder $history) use ($stage): void {
                $history->whereNull('reverses_stage_history_id');
                $stage === PipelineStage::Do ? $history->scopes(['realizedDo']) : $history->where('to_stage', $stage);
            }]);
        }
        $counts = $open = [];
        foreach ($query->get() as $deal) {
            // A DO without a valid DO row is no conversion, but the deal did pass SPK.
            $furthest = $deal->current_stage === PipelineStage::Do ? PipelineStage::Spk->openRank() : ($deal->current_stage->openRank() ?? 0);
            foreach ($keys as $rank => $key) {
                if ($deal->getAttribute('reached_'.$key)) {
                    $furthest = max($furthest, $rank);
                }
            }
            $counts[$deal->sales_id] ??= $empty;
            foreach (array_slice($keys, 0, $furthest + 1) as $key) {
                $counts[$deal->sales_id][$key]++;
            }
            $open[$deal->sales_id] = ($open[$deal->sales_id] ?? 0) + (int) ! $deal->current_stage->isClosed();
        }
        $rows = array_map(fn (array $sales): array => [...$sales, 'counts' => $counts[$sales['id']] ?? $empty, 'open' => $open[$sales['id']] ?? 0],
            $this->salesList($actor, array_keys($counts)));

        return ['stages' => $keys, 'rows' => $rows, 'totals' => $this->totals($rows, $empty)];
    }

    /**
     * Active Sales in scope plus everyone who has counts, by name.
     *
     * @param  list<int>  $withCounts
     * @return list<array{id: int, name: string}>
     */
    private function salesList(User $actor, array $withCounts): array
    {
        // Same Sales scope as TeamPerformance::build.
        $users = User::query()->where('dealer_id', $actor->dealer_id)->where('role', UserRole::Sales)->where('is_active', true);
        if ($actor->role === UserRole::Supervisor) {
            $users->whereIn('id', TeamMembership::query()->whereIn('team_id', Team::query()->visibleTo($actor)->select('id'))
                ->whereNull('ended_at')->where('role', UserRole::Sales)->select('user_id'));
        }

        return array_values(User::query()->whereIn('id', $withCounts)->orWhereIn('id', $users->select('id'))->orderBy('name')->get(['id', 'name'])
            ->map(fn (User $user): array => ['id' => $user->id, 'name' => $user->name])->all());
    }

    /**
     * @param  list<array{id: int, name: string, counts: array<string, int>, open?: int}>  $rows
     * @param  array<string, int>  $totals
     * @return array<string, int>
     */
    private function totals(array $rows, array $totals): array
    {
        foreach ($rows as $row) {
            foreach ($row['counts'] as $key => $count) {
                $totals[$key] += $count;
            }
        }

        return $totals;
    }
}
