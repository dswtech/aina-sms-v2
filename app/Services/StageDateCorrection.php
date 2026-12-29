<?php

namespace App\Services;

use App\Enums\PipelineStage;
use App\Models\DealTransaction;
use App\Models\StageHistory;
use App\Support\ReportingPeriod;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

/** Moves the stored SPK and DO dates within the Jakarta months that are still open; locked months keep their figures. */
final class StageDateCorrection
{
    /**
     * What the form offers; a null field cannot be corrected.
     *
     * @return array{spk: ?string, do: ?string, min: string, max: string, earlier: list<array{label: string, date: string}>}
     */
    public function form(DealTransaction $deal): array
    {
        $spk = $deal->currentSpkEvent();
        $do = $this->doEvent($deal);

        return [
            'spk' => $spk && $this->isOpen($spk) ? $this->day($spk->created_at) : null,
            'do' => $do && $this->isOpen($do) ? $this->day($do->created_at) : null,
            'min' => $this->earliest($deal, $do && $spk && ! $this->isOpen($spk) ? $spk : null),
            'max' => $this->day(now()),
            // Stages a new SPK date may pull along, oldest first.
            'earlier' => $spk ? array_values($this->earlier($deal, $spk)->map(fn (StageHistory $row): array => [
                'label' => $row->to_stage->label(), 'date' => $this->day($row->created_at),
            ])->all()) : [],
        ];
    }

    /**
     * Call inside a transaction that holds the deal row lock.
     *
     * @param  array<string, mixed>  $input  spk_date and do_date (Y-m-d); a date equal to the stored one is ignored
     * @return array{before: array<string, mixed>, after: array<string, mixed>, changes: list<string>}
     */
    public function apply(DealTransaction $deal, array $input): array
    {
        $data = Validator::make($input, [
            'spk_date' => ['nullable', 'date_format:Y-m-d'],
            'do_date' => ['nullable', 'date_format:Y-m-d'],
        ])->validate();
        $spk = $deal->currentSpkEvent();
        $do = $this->doEvent($deal);
        $spkDate = $this->changedDate($deal, $spk, 'spk_date', $data);
        $doDate = $this->changedDate($deal, $do, 'do_date', $data);
        $result = ['before' => [], 'after' => [], 'changes' => []];
        if ($spkDate === null && $doDate === null) {
            return $result;
        }

        $spkDay = $spkDate ?? ($spk ? $this->day($spk->created_at) : null);
        $doDay = $doDate ?? ($do ? $this->day($do->created_at) : null);
        if ($spkDay !== null && $doDay !== null && $spkDay > $doDay) {
            throw ValidationException::withMessages([$doDate !== null ? 'do_date' : 'spk_date' => 'Tanggal SPK tidak boleh setelah tanggal DO.']);
        }

        $moves = [];
        if ($spk && $spkDate !== null) {
            $earlier = $this->earlier($deal, $spk);
            // Room for one second per earlier stage, so none of them ties with or passes the SPK.
            $at = $this->instant($spkDate)->max($deal->created_at->toImmutable()->addSeconds($earlier->count()));
            $moves[] = [$spk, $at];
            foreach ($earlier->reverse() as $row) {
                $at = $at->subSecond();
                if ($row->created_at->lessThanOrEqualTo($at)) {
                    break;
                }
                $moves[] = [$row, $at];
            }
        }
        if ($do) {
            $spkAt = $moves[0][1] ?? $spk?->created_at;
            $doAt = $doDate !== null ? $this->instant($doDate) : $do->created_at->toImmutable();
            $doAt = $spkAt ? $doAt->max($spkAt) : $doAt;
            if (! $doAt->equalTo($do->created_at)) {
                $moves[] = [$do, $doAt];
            }
        }

        // Oldest first, as the history reads.
        usort($moves, fn (array $a, array $b): int => $a[1] <=> $b[1]);
        foreach ($moves as [$row, $at]) {
            $old = $row->created_at->toImmutable();
            $result['before']["stage_history_{$row->id}"] = $old->toIso8601String();
            $result['after']["stage_history_{$row->id}"] = $at->toIso8601String();
            if ($this->day($old) !== $this->day($at)) {
                $result['changes'][] = "Tanggal {$row->to_stage->label()}: {$this->label($old)} → {$this->label($at)}";
            }
            foreach (['progress_at', 'booking_fee_confirmed_at'] as $field) {
                $own = $field === 'progress_at' || $row->to_stage === PipelineStage::Spk;
                if ($own && $deal->getOriginal($field)?->equalTo($old)) {
                    $deal->setAttribute($field, $at);
                }
            }
            // The input time stays what it was; cancelling the DO matches coaching against it.
            $row->update(['created_at' => $at, 'recorded_at' => $row->recorded_at ?? $old]);
        }
        $deal->save();

        return $result;
    }

    private function doEvent(DealTransaction $deal): ?StageHistory
    {
        return $deal->current_stage === PipelineStage::Do ? $deal->currentDoEvent() : null;
    }

    /** @param  array<string, mixed>  $data */
    private function changedDate(DealTransaction $deal, ?StageHistory $event, string $field, array $data): ?string
    {
        $date = $data[$field] ?? null;
        if ($date === null || ($event && $date === $this->day($event->created_at))) {
            return null;
        }
        $stage = $field === 'do_date' ? 'DO' : 'SPK';
        if ($event === null) {
            throw ValidationException::withMessages([$field => "Transaksi ini tidak punya tanggal {$stage}."]);
        }
        if (! $this->isOpen($event)) {
            throw ValidationException::withMessages([$field => "Tanggal {$stage} di bulan yang sudah terkunci tidak dapat diubah."]);
        }
        if ($date > $this->day(now())) {
            throw ValidationException::withMessages([$field => "Tanggal {$stage} tidak boleh setelah hari ini."]);
        }
        $min = $this->earliest($deal);
        if ($date < $min) {
            throw ValidationException::withMessages([$field => "Tanggal {$stage} paling awal ".$this->label(CarbonImmutable::parse($min, 'Asia/Jakarta')).'.']);
        }

        return $date;
    }

    /** The start of the oldest open month, or the day the lead (or a locked SPK) was made when that is later. */
    private function earliest(DealTransaction $deal, ?StageHistory $locked = null): string
    {
        return max(ReportingPeriod::earliestOpen()->toDateString(), $this->day($locked->created_at ?? $deal->created_at));
    }

    /**
     * Open stages entered before the SPK, oldest first. A cancelled DO and its cancellation keep their dates.
     *
     * @return Collection<int, StageHistory>
     */
    private function earlier(DealTransaction $deal, StageHistory $spk): Collection
    {
        return $deal->stageHistories()->whereNull('reverses_stage_history_id')->where('to_stage', '!=', PipelineStage::Do)
            ->whereKeyNot($spk->id)->where('created_at', '<=', $spk->created_at)
            ->reorder()->orderBy('created_at')->orderBy('id')->get();
    }

    private function isOpen(StageHistory $event): bool
    {
        return $event->created_at->greaterThanOrEqualTo(ReportingPeriod::earliestOpen());
    }

    /** Noon keeps the Jakarta day in UTC; today is stored as it is entered. */
    private function instant(string $date): CarbonImmutable
    {
        return $date === $this->day(now()) ? CarbonImmutable::now()->startOfSecond() : CarbonImmutable::parse($date.' 12:00', 'Asia/Jakarta')->utc();
    }

    private function day(CarbonInterface $at): string
    {
        return $at->toImmutable()->setTimezone('Asia/Jakarta')->toDateString();
    }

    private function label(CarbonInterface $at): string
    {
        return $at->toImmutable()->setTimezone('Asia/Jakarta')->settings(['locale' => 'id'])->translatedFormat('j M Y');
    }
}
