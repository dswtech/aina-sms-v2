<?php

namespace App\Models;

use App\Enums\LostReason;
use App\Enums\PipelineStage;
use App\Enums\UserRole;
use App\Enums\VehicleOwnership;
use App\Notifications\DealStageChanged;
use App\Services\DealAudience;
use App\Services\TransactionSnapshots;
use App\Support\AuditRecorder;
use App\Support\ReportingPeriod;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;

/**
 * @property int $id
 * @property string $public_id
 * @property int $dealer_id
 * @property int $customer_id
 * @property int $sales_id
 * @property int|null $team_id
 * @property string $vehicle_model
 * @property string|null $vehicle_color
 * @property VehicleOwnership|null $vehicle_ownership
 * @property CarbonInterface|null $expected_closing_month
 * @property int|null $estimated_value
 * @property string $source
 * @property PipelineStage $current_stage
 * @property CarbonInterface|null $booking_fee_confirmed_at
 * @property LostReason|null $lost_reason
 * @property string|null $lost_notes
 * @property CarbonInterface|null $last_activity_at
 * @property CarbonInterface|null $progress_at
 * @property CarbonInterface|null $coaching_closed_at
 * @property-read DealComment|null $latestComment
 * @property-read bool $is_stagnant
 */
#[Fillable([
    'notes', 'source_channel', 'region_code', 'district_code', 'other_city',
    'financing_type', 'leasing_id', 'financing_other_name', 'tenor_months', 'insurance_type', 'progress_at',
    'public_id',
    'dealer_id',
    'customer_id',
    'sales_id',
    'team_id',
    'vehicle_model',
    'vehicle_color',
    'vehicle_ownership',
    'estimated_value',
    'expected_closing_month',
    'source',
    'current_stage',
    'booking_fee_confirmed_at',
    'lost_reason',
    'lost_notes',
    'last_activity_at',
    'coaching_closed_at',
])]
class DealTransaction extends Model
{
    use SoftDeletes;

    /** Values a stage change may alter; the stage itself lives in stage_histories. */
    private const AUDITED_WITH_STAGE = ['vehicle_model', 'vehicle_color', 'vehicle_ownership', 'region_code', 'district_code', 'other_city', 'lost_reason', 'lost_notes'];

    protected $attributes = [
        'current_stage' => 'lead',
        'source' => 'walk_in',
    ];

    protected static function booted(): void
    {
        static::creating(function (DealTransaction $deal): void {
            if (empty($deal->public_id)) {
                $deal->public_id = (string) Str::uuid();
            }
            $deal->progress_at ??= $deal->created_at ?? now();
            if ($deal->last_activity_at === null) {
                $deal->last_activity_at = now();
            }
        });
    }

    public function getRouteKeyName(): string
    {
        return 'public_id';
    }

    /**
     * @return BelongsTo<Dealer, $this>
     */
    public function dealer(): BelongsTo
    {
        return $this->belongsTo(Dealer::class);
    }

    /**
     * @return BelongsTo<Customer, $this>
     */
    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function sales(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sales_id');
    }

    /**
     * @return BelongsTo<Team, $this>
     */
    public function team(): BelongsTo
    {
        return $this->belongsTo(Team::class);
    }

    /**
     * @return HasMany<StageHistory, $this>
     */
    public function stageHistories(): HasMany
    {
        return $this->hasMany(StageHistory::class)->orderBy('created_at');
    }

    public function currentDoEvent(): ?StageHistory
    {
        return $this->stageHistories()->where('to_stage', PipelineStage::Do)
            ->notReversed()->reorder()->latest('created_at')->latest('id')->first();
    }

    /** The SPK that still counts for this deal; a later move back below SPK voids it. */
    public function currentSpkEvent(): ?StageHistory
    {
        return $this->stageHistories()->effectiveFor(PipelineStage::Spk)
            ->reorder()->latest('created_at')->latest('id')->first();
    }

    public function stageEventId(): int
    {
        return (int) $this->stageHistories()->reorder()->max('id');
    }

    /** @return array{min: string, max: string, note: string} event dates (Y-m-d, Asia/Jakarta) allowed for the next SPK or DO */
    public function stageDateLimits(): array
    {
        $since = $this->currentStageSince()->startOfDay();
        $today = CarbonImmutable::now('Asia/Jakarta');
        $min = $since->max(ReportingPeriod::earliestOpen());
        $label = $min->settings(['locale' => 'id'])->translatedFormat('j M Y');

        return [
            'min' => $min->toDateString(),
            'max' => $today->toDateString(),
            'note' => $min->equalTo($since)
                ? "Paling awal {$label}, tanggal {$this->current_stage->label()}."
                : "Paling awal {$label}.",
        ];
    }

    private function currentStageSince(): CarbonImmutable
    {
        $entered = $this->stageHistories()->where('to_stage', $this->current_stage)->whereNull('reverses_stage_history_id')
            ->reorder()->latest('id')->first();

        return ($entered->created_at ?? $this->created_at)->toImmutable()->setTimezone('Asia/Jakarta');
    }

    private function stageEventAt(PipelineStage $toStage, ?string $date): CarbonInterface
    {
        if ($date === null || $date === now('Asia/Jakarta')->toDateString()) {
            return now();
        }

        $limits = $this->stageDateLimits();
        if ($date > $limits['max']) {
            throw ValidationException::withMessages(['stage_date' => "Tanggal {$toStage->label()} tidak boleh setelah hari ini."]);
        }
        if ($date < $limits['min']) {
            throw ValidationException::withMessages(['stage_date' => "Tanggal {$toStage->label()} di luar batas. {$limits['note']}"]);
        }

        // Noon keeps the Jakarta day in UTC; never earlier than the stage it follows.
        return CarbonImmutable::parse($date.' 12:00', 'Asia/Jakarta')->max($this->currentStageSince())->utc();
    }

    /**
     * @return HasMany<CustomerActivity, $this>
     */
    public function activities(): HasMany
    {
        return $this->hasMany(CustomerActivity::class);
    }

    /**
     * @return HasMany<DealComment, $this>
     */
    public function comments(): HasMany
    {
        return $this->hasMany(DealComment::class, 'deal_transaction_id');
    }

    /**
     * @return HasOne<DealComment, $this>
     */
    public function latestComment(): HasOne
    {
        return $this->hasOne(DealComment::class, 'deal_transaction_id')->latestOfMany(['created_at', 'id']);
    }

    /**
     * @return HasMany<FollowUp, $this>
     */
    public function followUps(): HasMany
    {
        return $this->hasMany(FollowUp::class);
    }

    /**
     * Active deals become stagnant after more than three Jakarta calendar days without activity.
     */
    public function getIsStagnantAttribute(): bool
    {
        if ($this->current_stage->isClosed()) {
            return false;
        }

        $checkDate = $this->last_activity_at ?? $this->created_at;

        return $checkDate !== null && $checkDate->lessThan(self::stagnantCutoff());
    }

    public static function stagnantCutoff(): CarbonImmutable
    {
        return CarbonImmutable::now('Asia/Jakarta')->startOfDay()->subDays(3)->utc();
    }

    /**
     * Open SPK whose closing estimate is empty or already past: closest to DO, yet outside every forecast.
     *
     * @param  Builder<DealTransaction>  $query
     */
    public function scopeNeedsClosingEstimate(Builder $query): void
    {
        $query->where($query->qualifyColumn('current_stage'), PipelineStage::Spk)
            ->where(fn (Builder $q) => $q->whereNull($q->qualifyColumn('expected_closing_month'))
                ->orWhere($q->qualifyColumn('expected_closing_month'), '<', now('Asia/Jakarta')->format('Y-m-01')));
    }

    /**
     * Open deals expected to close in the month (Y-m); the current month adds SPK that still need an estimate.
     *
     * @param  Builder<DealTransaction>  $query
     */
    public function scopeClosingIn(Builder $query, string $period): void
    {
        $column = $query->qualifyColumn('expected_closing_month');
        $next = CarbonImmutable::createFromFormat('!Y-m', $period)->addMonth()->format('Y-m-d');
        $query->whereNotIn($query->qualifyColumn('current_stage'), PipelineStage::closedValues())
            ->where(fn (Builder $q) => $q
                ->where(fn (Builder $month) => $month->where($column, '>=', $period.'-01')->where($column, '<', $next))
                ->when($period === now('Asia/Jakarta')->format('Y-m'), fn (Builder $q) => $q->orWhere(fn (Builder $spk) => $spk->needsClosingEstimate())));
    }

    /** @param Builder<DealTransaction> $query */
    public function scopeStagnant(Builder $query): void
    {
        $activityColumn = $query->qualifyColumn('last_activity_at');
        $createdColumn = $query->qualifyColumn('created_at');
        $cutoff = self::stagnantCutoff();

        $query->whereNotIn($query->qualifyColumn('current_stage'), PipelineStage::closedValues())
            ->where(function (Builder $query) use ($activityColumn, $createdColumn, $cutoff): void {
                $query->where($activityColumn, '<', $cutoff)
                    ->orWhere(function (Builder $query) use ($activityColumn, $createdColumn, $cutoff): void {
                        $query->whereNull($activityColumn)->where($createdColumn, '<', $cutoff);
                    });
            });
    }

    /**
     * Deals with a valid date for the stage (any stage when null) in [start, end); null bounds are open.
     * A deal with no stage history counts as reaching its current stage at created_at.
     *
     * @param  Builder<DealTransaction>  $query
     */
    public function scopeReachedStage(Builder $query, ?PipelineStage $stage, ?CarbonInterface $start, ?CarbonInterface $end): void
    {
        $start = $start?->toImmutable()->utc();
        $end = $end?->toImmutable()->utc();
        $inRange = fn (Builder $q, string $column) => $q
            ->when($start, fn (Builder $q) => $q->where($column, '>=', $start))
            ->when($end, fn (Builder $q) => $q->where($column, '<', $end));

        $query->where(function (Builder $query) use ($stage, $inRange): void {
            foreach ($stage ? [$stage] : PipelineStage::cases() as $each) {
                $query->orWhereHas('stageHistories', fn (Builder $history) => $inRange(
                    $history->effectiveFor($each), $history->qualifyColumn('created_at'),
                ));
            }
            $query->orWhere(fn (Builder $fallback) => $inRange(
                $fallback->doesntHave('stageHistories')
                    ->when($stage, fn (Builder $q) => $q->where($q->qualifyColumn('current_stage'), $stage)),
                $fallback->qualifyColumn('created_at'),
            ));
        });
    }

    /**
     * @param  array<string, mixed>  $options
     */
    public function transitionTo(PipelineStage $toStage, User $actor, ?string $notes = null, array $options = []): StageHistory
    {
        if ($toStage === PipelineStage::Spk && empty($options['booking_fee_confirmed'])) {
            throw new InvalidArgumentException('Konfirmasi booking fee diperlukan untuk tahap SPK.');
        }

        if ($toStage === PipelineStage::Spk && blank($options['vehicle_model'] ?? $this->vehicle_model)) {
            throw new InvalidArgumentException('Kendaraan wajib diisi untuk tahap SPK.');
        }

        if ($toStage === PipelineStage::Do && blank($options['vehicle_model'] ?? $this->vehicle_model)) {
            throw new InvalidArgumentException('Unit type wajib diisi untuk tahap DO.');
        }

        if ($toStage === PipelineStage::Do && blank($options['vehicle_color'] ?? $this->vehicle_color)) {
            throw new InvalidArgumentException('Warna kendaraan wajib diisi untuk tahap DO.');
        }

        if ($toStage === PipelineStage::Do && blank($this->financing_type)) {
            throw new InvalidArgumentException('Pembiayaan wajib ditentukan sebelum tahap DO.');
        }

        if ($toStage === PipelineStage::Do && $this->financing_type === 'credit') {
            if (blank($this->leasing_id) && blank($this->financing_other_name)) {
                throw new InvalidArgumentException('Leasing wajib dipilih untuk pembiayaan kredit sebelum tahap DO.');
            }
            if (blank($this->insurance_type)) {
                throw new InvalidArgumentException('Asuransi wajib dipilih untuk pembiayaan kredit sebelum tahap DO.');
            }
        }

        if ($toStage === PipelineStage::Do && blank($options['vehicle_ownership'] ?? $this->vehicle_ownership)) {
            throw new InvalidArgumentException('Ownership wajib diisi untuk tahap DO.');
        }

        if ($toStage === PipelineStage::Lost && empty($options['lost_reason'])) {
            throw new InvalidArgumentException('Alasan lost wajib diisi.');
        }

        if ($toStage === PipelineStage::Do && (empty($options['po_confirmed']) || empty($options['dp_confirmed']) || empty($options['unit_confirmed']))) {
            throw new InvalidArgumentException('Konfirmasi PO, DP, dan Unit diperlukan untuk tahap DO.');
        }

        return DB::transaction(function () use ($toStage, $actor, $notes, $options): StageHistory {
            $this->refreshLockedStage();
            $fromStage = $this->current_stage;
            if ($toStage === PipelineStage::Do && $fromStage !== PipelineStage::Spk) {
                throw new InvalidArgumentException('DO hanya dapat dicatat dari tahap SPK.');
            }
            if ($fromStage->isClosed()) {
                throw new InvalidArgumentException('Tahap transaksi yang selesai terkunci.');
            }
            if ($fromStage === $toStage) {
                throw new InvalidArgumentException('Tahap tujuan harus berbeda dari tahap saat ini.');
            }
            if ($fromStage->isBackwardTo($toStage) && blank($notes)) {
                throw new InvalidArgumentException('Catatan alasan wajib diisi saat mundur tahap.');
            }
            // A skipped stage has no history row, so the per-stage achievement would miss it.
            if ($toStage->openRank() > $fromStage->openRank() + 1) {
                $next = PipelineStage::cases()[$fromStage->openRank() + 1];
                throw new InvalidArgumentException('Tahap harus berurutan. Tahap berikutnya: '.$next->label().'.');
            }
            $eventAt = $this->stageEventAt($toStage, $options['stage_date'] ?? null);
            // Profile data arrives with the stage change and is saved with it, or the change is rejected.
            $customer = Customer::query()->whereKey($this->customer_id)->lockForUpdate()->firstOrFail();
            if (! empty($options['customer'])) {
                $customer->applyProfile($options['customer']);
            }
            $customer->assertProfileFor($toStage);
            // Prefixed, because the customer and the transaction both have an area.
            $after = collect($customer->getDirty())->mapWithKeys(fn (mixed $value, string $key): array => ["customer.$key" => $value])->all();
            $before = collect($after)->map(fn (mixed $value, string $key): mixed => $customer->getRawOriginal(substr($key, 9)))->all();
            $customer->save();
            // Empty transaction area defaults to the customer's kecamatan; an area already set is never overwritten.
            if ($this->region_code === null && $this->other_city === null && $customer->hasArea()) {
                $this->fill($customer->only(['region_code', 'district_code', 'other_city']));
            }
            if ($toStage === PipelineStage::Do && filled($options['vehicle_ownership'] ?? null)) {
                $this->vehicle_ownership = $options['vehicle_ownership'];
            }
            $snapshots = $toStage === PipelineStage::Do ? TransactionSnapshots::capture($this) : [];
            // $at is the input time; progress_at and the history row share the event time.
            $at = now();
            $this->progress_at = $eventAt;
            $this->current_stage = $toStage;
            $this->last_activity_at = $at;

            if ($toStage === PipelineStage::Spk && ! empty($options['booking_fee_confirmed'])) {
                $this->booking_fee_confirmed_at = $eventAt;
            }

            if ($toStage === PipelineStage::Spk && filled($options['vehicle_model'] ?? null)) {
                $this->vehicle_model = $options['vehicle_model'];
                $this->vehicle_color = $options['vehicle_color'] ?? $this->vehicle_color;
            }

            if ($toStage === PipelineStage::Lost && ! empty($options['lost_reason'])) {
                $this->lost_reason = $options['lost_reason'] instanceof LostReason
                    ? $options['lost_reason']
                    : LostReason::from($options['lost_reason']);
                $this->lost_notes = $options['lost_notes'] ?? null;
            }

            // A closed deal settles its coaching. The shared instant lets a cancelled DO reopen it.
            if ($toStage->isClosed() && $this->coaching_closed_at === null && $this->comments()->exists()) {
                $this->coaching_closed_at = $at;
            }

            $changed = array_intersect_key($this->getDirty(), array_flip(self::AUDITED_WITH_STAGE));
            $after += $changed;
            $before += array_map($this->getRawOriginal(...), array_combine(array_keys($changed), array_keys($changed)));
            $this->save();

            // A closed deal needs no more contact plans; completed ones stay as history.
            if (in_array($toStage, [PipelineStage::Lost, PipelineStage::Do], true)) {
                $this->followUps()->where('status', 'pending')->update([
                    'status' => 'cancelled',
                    'cancel_reason' => 'Transaksi '.$toStage->label(),
                    'updated_at' => $at,
                ]);
            }

            $checklist = $toStage === PipelineStage::Do
                ? ['po_confirmed' => true, 'dp_confirmed' => true, 'unit_confirmed' => true] : [];

            $history = $this->stageHistories()->create([
                'from_stage' => $fromStage,
                'to_stage' => $toStage,
                'actor_id' => $actor->id,
                'notes' => $notes,
                'created_at' => $eventAt,
                'recorded_at' => $at,
                ...$checklist,
                ...$snapshots,
            ]);
            if ($after !== []) {
                AuditRecorder::record($actor, 'transaction.stage_fields_changed', $customer, $before, $after, [
                    'transaction_public_id' => $this->public_id, 'stage_history_id' => $history->id,
                ]);
            }
            $this->notifyStageChanged($fromStage, $toStage, $actor);

            return $history;
        });
    }

    /** Tells the sales team's supervisors, except the actor, that the stage changed. Call inside the stage-change transaction. */
    public function notifyStageChanged(PipelineStage $from, PipelineStage $to, User $actor): void
    {
        $recipients = app(DealAudience::class)->supervisorsOf($this)->where('id', '!=', $actor->id);

        Notification::sendNow($recipients, new DealStageChanged($this->id, $this->public_id, $from->value, $to->value), ['database']);
    }

    private function refreshLockedStage(): void
    {
        $locked = self::query()->whereKey($this->getKey())->lockForUpdate()->firstOrFail();
        $this->setRawAttributes($locked->getAttributes(), true);
    }

    /**
     * @param  Builder<DealTransaction>  $query
     */
    public function scopeVisibleTo(Builder $query, User $actor): void
    {
        if (! $actor->is_active || $actor->dealer_id === null) {
            $query->whereRaw('1 = 0');

            return;
        }

        $query->where('dealer_id', $actor->dealer_id);

        if (in_array($actor->role, [UserRole::Admin, UserRole::BranchManager], true)) {
            return;
        }

        if ($actor->role === UserRole::Supervisor) {
            $teamIds = Team::query()->visibleTo($actor)->select('id');
            $salesUserIds = TeamMembership::query()
                ->whereIn('team_id', $teamIds)
                ->whereNull('ended_at')
                ->select('user_id');

            $query->where(function (Builder $q) use ($salesUserIds, $actor): void {
                $q->whereIn('sales_id', $salesUserIds)
                    ->orWhere('sales_id', $actor->id);
            });

            return;
        }

        $query->where('sales_id', $actor->id);
    }

    /** @param Builder<DealTransaction> $query */
    public function scopeVisibleInReportsTo(Builder $query, User $actor): void
    {
        if (! $actor->is_active || $actor->dealer_id === null) {
            $query->whereRaw('1 = 0');

            return;
        }
        $query->where('dealer_id', $actor->dealer_id);
        if ($actor->role === UserRole::Supervisor) {
            // Reporting attribution follows the transaction, not a Sales transfer.
            $query->whereIn('team_id', Team::query()->visibleTo($actor)->select('id'));
        } elseif ($actor->role === UserRole::Sales) {
            $query->where('sales_id', $actor->id);
        }
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'expected_closing_month' => 'date',
            'current_stage' => PipelineStage::class,
            'lost_reason' => LostReason::class,
            'vehicle_ownership' => VehicleOwnership::class,
            'booking_fee_confirmed_at' => 'datetime',
            'last_activity_at' => 'datetime',
            'progress_at' => 'datetime',
            'coaching_closed_at' => 'datetime',
        ];
    }
}
