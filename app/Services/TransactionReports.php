<?php

namespace App\Services;

use App\Enums\Occupation;
use App\Enums\PipelineStage;
use App\Models\DealTransaction;
use App\Models\StageHistory;
use App\Models\User;
use App\Support\ReportingPeriod;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/** Server-side aggregates for the financing and Mapping Area reports; no customer data leaves here. */
final class TransactionReports
{
    /**
     * Prospect: first entry into Prospect inside the range, deal counted once, current financing.
     * DO: valid (non-reversed) DO events inside the range, financing frozen in the DO snapshot.
     *
     * @return array<string, mixed>
     */
    public function financing(User $actor, string $from, string $to, string $mode): array
    {
        [$start, $end] = $this->window($from, $to);
        $leasings = DB::table('leasing_companies')->where('dealer_id', $actor->dealer_id)->get()->keyBy('id');

        if ($mode === 'do') {
            $rows = $this->realizedDo($actor, $start, $end)->get(['financing_snapshot'])->map(function (StageHistory $h): array {
                $snapshot = $h->financing_snapshot ?? [];

                return [$snapshot['type'] ?? null, $snapshot['leasing_id'] ?? null, $snapshot['leasing_name'] ?? null,
                    (bool) ($snapshot['is_monitored'] ?? false), isset($snapshot['leasing_id'])];
            });
        } else {
            $firstProspect = DB::table('stage_histories')->selectRaw('deal_transaction_id, min(created_at) as first_at')
                ->where('to_stage', PipelineStage::Prospect->value)->groupBy('deal_transaction_id');
            $rows = DealTransaction::query()->visibleInReportsTo($actor)
                ->joinSub($firstProspect, 'fp', 'fp.deal_transaction_id', '=', 'deal_transactions.id')
                ->where('fp.first_at', '>=', $start)->where('fp.first_at', '<', $end)
                ->get(['financing_type', 'leasing_id', 'financing_other_name'])
                ->map(function (DealTransaction $d) use ($leasings): array {
                    $master = $d->leasing_id !== null ? $leasings->get($d->leasing_id) : null;

                    return [$d->financing_type, $d->leasing_id, $master->name ?? $d->financing_other_name,
                        (bool) ($master->is_monitored ?? false), $d->leasing_id !== null];
                });
            // Monitored active leasing always gets a bar so zero is visible.
        }

        $groups = [];
        if ($mode === 'prospect') {
            foreach ($leasings->where('is_active', true)->where('is_monitored', true) as $l) {
                $groups[(string) $l->id] = ['id' => (string) $l->id, 'name' => $l->name, 'count' => 0];
            }
        }
        $cash = $credit = $unknown = 0;
        foreach ($rows as [$type, $leasingId, $name, $monitored, $hasMaster]) {
            if ($type === 'cash') {
                $cash++;

                continue;
            }
            if ($type !== 'credit') {
                $unknown++;

                continue;
            }
            $credit++;
            $id = ($leasingId === null && ($name === null || $name === '')) ? 'unselected'
                : ($hasMaster && $monitored ? (string) $leasingId : 'other');
            $label = ['unselected' => 'Leasing belum dipilih', 'other' => 'Kredit Lain'][$id] ?? ($name ?? 'Leasing');
            $groups[$id] ??= ['id' => $id, 'name' => $label, 'count' => 0];
            $groups[$id]['count']++;
        }
        foreach (['other' => 'Kredit Lain', 'unselected' => 'Leasing belum dipilih'] as $id => $label) {
            $groups[$id] ??= ['id' => $id, 'name' => $label, 'count' => 0];
        }
        $trailing = fn (string $id): int => ['other' => 1, 'unselected' => 2][$id] ?? 0;
        uasort($groups, fn (array $a, array $b): int => [$trailing($a['id']), -$a['count'], mb_strtolower($a['name'])]
            <=> [$trailing($b['id']), -$b['count'], mb_strtolower($b['name'])]);

        return ['from' => $from, 'to' => $to, 'mode' => $mode, 'total' => $rows->count(), 'cash' => $cash, 'credit' => $credit,
            'unknown' => $unknown, 'leasing' => array_values($groups)];
    }

    /**
     * Groups come from the DO snapshot (FOA first, then PMA, then outside). The zero rows listed
     * for FOA districts and PMA regions follow the dealer's current settings. The monthly trend
     * reaches back to at least six months; every other figure stays inside the selected range.
     *
     * @return array<string, mixed>
     */
    public function mappingArea(User $actor, string $from, string $to): array
    {
        [$start, $end] = $this->window($from, $to);
        $foaCodes = DB::table('dealer_foa_districts')->where('dealer_id', $actor->dealer_id)->pluck('district_code')->all();
        $pmaCodes = DB::table('dealer_pma_regions')->where('dealer_id', $actor->dealer_id)->pluck('region_code')->all();
        $regionNames = DB::table('area_regions')->pluck('name', 'code');
        $months = [];
        $trendFrom = min($from, CarbonImmutable::createFromFormat('!Y-m', $to)->subMonths(5)->format('Y-m'));
        [$trendStart] = $this->window($trendFrom, $to);
        for ($month = CarbonImmutable::createFromFormat('!Y-m', $trendFrom); $month->format('Y-m') <= $to; $month = $month->addMonth()) {
            $months[$month->format('Y-m')] = ['month' => $month->format('Y-m'), 'total' => 0, 'foa' => 0, 'pma' => 0];
        }
        $districts = [];
        foreach (DB::table('area_districts')->whereIn('code', $foaCodes)->get() as $d) {
            $districts[$d->code] = ['id' => $d->code, 'name' => $d->name, 'regionName' => $regionNames[$d->region_code] ?? '', 'count' => 0];
        }
        $regions = [];
        foreach ($pmaCodes as $code) {
            $regions[$code] = ['id' => $code, 'name' => $regionNames[$code] ?? $code, 'isPma' => true, 'count' => 0, 'foa' => 0];
        }
        $foa = $pmaOutsideFoa = $outsidePma = $unverified = 0;
        foreach ($this->realizedDo($actor, $trendStart, $end)->get(['area_snapshot', 'created_at']) as $history) {
            $area = $history->area_snapshot;
            $inRange = $history->created_at >= $start;
            if ($area === null) {
                $unverified += (int) $inRange; // legacy DO without snapshot: surfaced, never guessed into an area

                continue;
            }
            $isFoa = (bool) ($area['is_foa'] ?? false);
            $isPma = (bool) ($area['is_pma'] ?? false);
            $month = &$months[$history->created_at->setTimezone('Asia/Jakarta')->format('Y-m')];
            $month['total']++;
            $month['foa'] += (int) $isFoa;
            $month['pma'] += (int) ($isFoa || $isPma);
            unset($month);
            if (! $inRange) {
                continue;
            }
            $isFoa ? $foa++ : ($isPma ? $pmaOutsideFoa++ : $outsidePma++);

            $district = $isFoa ? (string) $area['district_code'] : 'other';
            $districts[$district] ??= $isFoa
                ? ['id' => $district, 'name' => (string) $area['district_name'], 'regionName' => (string) $area['region_name'], 'count' => 0]
                : ['id' => 'other', 'name' => 'Kecamatan lain', 'regionName' => '', 'count' => 0];
            $districts[$district]['count']++;

            $region = (string) $area['region_code'];
            $regions[$region] ??= $region === 'other'
                ? ['id' => 'other', 'name' => 'Kota Lain', 'isPma' => false, 'count' => 0, 'foa' => 0]
                : ['id' => $region, 'name' => (string) ($area['region_name'] ?? $regionNames[$region] ?? $region), 'isPma' => false, 'count' => 0, 'foa' => 0];
            $regions[$region]['count']++;
            $regions[$region]['foa'] += (int) $isFoa;
        }
        $districts['other'] ??= ['id' => 'other', 'name' => 'Kecamatan lain', 'regionName' => '', 'count' => 0];
        $byCount = fn (array $a, array $b): int => [-$a['count'], mb_strtolower($a['name'])] <=> [-$b['count'], mb_strtolower($b['name'])];
        uasort($districts, fn (array $a, array $b): int => [$a['id'] === 'other'] <=> [$b['id'] === 'other'] ?: $byCount($a, $b));
        uasort($regions, fn (array $a, array $b): int => [$a['id'] === 'other', ! $a['isPma']] <=> [$b['id'] === 'other', ! $b['isPma']] ?: $byCount($a, $b));

        return ['from' => $from, 'to' => $to, 'total' => $foa + $pmaOutsideFoa + $outsidePma, 'foa' => $foa,
            'pmaOutsideFoa' => $pmaOutsideFoa, 'outsidePma' => $outsidePma, 'unverified' => $unverified,
            'districts' => array_values($districts), 'regions' => array_values($regions), 'months' => array_values($months)];
    }

    /**
     * One row per valid DO. Payment comes from the DO snapshot; the other attributes have no
     * snapshot and are read as they are now. A DO without a value is left out of that list only.
     *
     * @return array<string, mixed>
     */
    public function buyerProfile(User $actor, string $from, string $to, ?string $model): array
    {
        [$start, $end] = $this->window($from, $to);
        $all = $this->realizedDo($actor, $start, $end)->with('dealTransaction.customer')->get();
        $rows = $model === null ? $all : $all->filter(fn (StageHistory $h): bool => $h->dealTransaction->vehicle_model === $model);
        $tally = function (array $labels, Closure $id) use ($rows): array {
            $counts = $rows->countBy($id);

            return array_map(fn (string $key, string $label): array => ['id' => $key, 'label' => $label, 'count' => $counts->get($key, 0)],
                array_map(strval(...), array_keys($labels)), array_values($labels));
        };

        return [
            'from' => $from, 'to' => $to, 'model' => $model, 'total' => $rows->count(),
            'models' => $all->toBase()->map(fn (StageHistory $h): string => $h->dealTransaction->vehicle_model)
                ->when($model !== null, fn ($names) => $names->push($model))->unique()->sort()->values()->all(),
            'age' => $tally(['lt20' => '<20', '20-24' => '20–24', '25-29' => '25–29', '30-34' => '30–34', '35-39' => '35–39',
                '40-44' => '40–44', '45-49' => '45–49', '50-55' => '50–55', 'gt55' => '>55'],
                fn (StageHistory $h): string => $this->ageBracket($h)),
            'occupation' => $tally(array_combine(array_column(Occupation::cases(), 'value'), array_map(fn (Occupation $o): string => $o->label(), Occupation::cases())),
                fn (StageHistory $h): string => $h->dealTransaction->customer->occupation ?? 'unknown'),
            'gender' => $tally(['L' => 'Laki-laki', 'P' => 'Perempuan'],
                fn (StageHistory $h): string => $h->dealTransaction->customer->gender ?? 'unknown'),
            'payment' => $tally(['cash' => 'Cash', 'credit' => 'Kredit'],
                fn (StageHistory $h): string => $h->financing_snapshot['type'] ?? 'unknown'),
            'ownership' => $tally(['first_buyer' => 'First Buyer', 'additional' => 'Additional', 'trade_in' => 'Trade In'],
                fn (StageHistory $h): string => $h->dealTransaction->vehicle_ownership->value ?? 'unknown'),
        ];
    }

    /** Full years on the Jakarta calendar day of the DO; a birth date after that day is a typo. */
    private function ageBracket(StageHistory $history): string
    {
        $born = $history->dealTransaction->customer?->birth_date?->toDateString();
        $done = $history->created_at->setTimezone('Asia/Jakarta')->toDateString();
        if ($born === null || $born > $done) {
            return 'unknown';
        }
        $age = (int) CarbonImmutable::parse($born)->diffInYears(CarbonImmutable::parse($done));

        return match (true) {
            $age < 20 => 'lt20',
            $age > 55 => 'gt55',
            $age >= 50 => '50-55',
            default => ($low = intdiv($age, 5) * 5).'-'.($low + 4),
        };
    }

    /** @return Builder<StageHistory> */
    private function realizedDo(User $actor, mixed $start, mixed $end)
    {
        return StageHistory::query()->realizedDo()
            ->whereHas('dealTransaction', fn ($q) => $q->visibleInReportsTo($actor))
            ->where('created_at', '>=', $start)->where('created_at', '<', $end);
    }

    /** @return array{0: mixed, 1: mixed} */
    private function window(string $from, string $to): array
    {
        return [(new ReportingPeriod($from))->start, (new ReportingPeriod($to))->end];
    }
}
