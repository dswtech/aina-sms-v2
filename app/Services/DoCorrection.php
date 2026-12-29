<?php

namespace App\Services;

use App\Enums\InsuranceType;
use App\Enums\VehicleOwnership;
use App\Models\Dealer;
use App\Models\DealTransaction;
use App\Models\StageHistory;
use App\Models\User;
use App\Support\AuditRecorder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Corrects wrongly entered data on a recorded DO; the DO event keeps its stage and actor. */
final class DoCorrection
{
    public const FIELDS = ['vehicle_model', 'vehicle_color', 'vehicle_ownership', 'area', 'financing', 'spk_date', 'do_date'];

    private const AREA = ['region_code', 'district_code', 'other_city'];

    private const FINANCING = ['financing_type', 'leasing_id', 'financing_other_name', 'tenor_months', 'insurance_type'];

    public function __construct(private readonly StageDateCorrection $dates) {}

    /** Changes with any correctable value: a form opened before another correction must not undo it. */
    public static function version(DealTransaction $deal): string
    {
        $values = [];
        foreach (['vehicle_model', 'vehicle_color', 'vehicle_ownership', ...self::AREA, ...self::FINANCING] as $field) {
            $values[] = $deal->getRawOriginal($field);
        }

        foreach ([$deal->currentSpkEvent(), $deal->currentDoEvent()] as $event) {
            $values[] = $event?->only(['id', 'created_at']);
        }

        return md5((string) json_encode($values));
    }

    /**
     * Call inside a transaction that holds the deal row lock.
     *
     * @param  array<string, mixed>  $input  any of FIELDS; a value equal to the stored one is ignored, even if it is no longer valid
     */
    public function apply(DealTransaction $deal, StageHistory $event, User $actor, array $input, string $reason): void
    {
        // Master mutations take this same lock, so the refreshed snapshots see one configuration.
        Dealer::query()->whereKey($deal->dealer_id)->lockForUpdate()->firstOrFail();
        $data = Validator::make($input, [
            ...TransactionMetadata::rules(),
            'vehicle_model' => ['nullable', 'string', 'max:255'],
            'vehicle_color' => ['nullable', 'string', 'max:50'],
            'vehicle_ownership' => ['nullable', Rule::enum(VehicleOwnership::class)],
        ])->validate();

        $dates = $this->dates->apply($deal, $input);
        $before = $deal->only(['vehicle_model', 'vehicle_color', 'vehicle_ownership', ...self::AREA, ...self::FINANCING]);
        $labels = $this->labels($deal);
        $deal->fill([
            ...$this->vehicle($deal, $data),
            ...(array_key_exists('area', $data) ? $this->area($deal, $data['area'] ?? []) : []),
            ...(array_key_exists('financing', $data) ? $this->financing($deal, $data['financing'] ?? []) : []),
        ]);
        $changed = array_keys($deal->getDirty());
        if ($changed === [] && $dates['changes'] === []) {
            throw ValidationException::withMessages(['changes' => 'Belum ada data yang diubah.']);
        }

        $snapshots = [
            ...($deal->isDirty('vehicle_model') ? ['sales_points' => TransactionSnapshots::salesPoints($deal)] : []),
            ...($deal->isDirty(self::AREA) ? ['area_snapshot' => TransactionSnapshots::area($deal)] : []),
            // Tenor and insurance are not in the snapshot; refreshing it for them would only pick up master changes.
            ...($deal->isDirty(['financing_type', 'leasing_id', 'financing_other_name']) ? ['financing_snapshot' => TransactionSnapshots::financing($deal)] : []),
        ];
        $before = [...$dates['before'], ...array_intersect_key($before, array_flip($changed)), ...$event->only(array_keys($snapshots))];
        $deal->save();
        $event->update($snapshots);

        $changes = $dates['changes'];
        foreach ($this->labels($deal) as $label => $value) {
            if ($value !== $labels[$label]) {
                $changes[] = "$label: {$labels[$label]} → $value";
            }
        }
        AuditRecorder::record($actor, 'transaction.do_corrected', $deal->customer, $before, [...$dates['after'], ...$deal->only($changed), ...$snapshots], [
            'transaction_public_id' => $deal->public_id,
            'do_event_id' => $event->id,
            'reason' => $reason,
            'changes' => $changes,
        ]);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function vehicle(DealTransaction $deal, array $data): array
    {
        $changed = [];
        foreach (['vehicle_model' => 'Kendaraan', 'vehicle_color' => 'Warna', 'vehicle_ownership' => 'Ownership'] as $field => $label) {
            $stored = $field === 'vehicle_ownership' ? $deal->vehicle_ownership?->value : $deal->getAttribute($field);
            if (! array_key_exists($field, $data) || $data[$field] === $stored) {
                continue;
            }
            if (blank($data[$field])) {
                throw ValidationException::withMessages([$field => "$label tidak boleh dikosongkan."]);
            }
            $changed[$field] = $data[$field];
        }
        if (isset($changed['vehicle_model'])) {
            Validator::make($changed, ['vehicle_model' => TransactionMasters::vehicleRule($deal->dealer_id)])->validate();
        }

        return $changed;
    }

    /**
     * @param  array<string, mixed>  $area
     * @return array<string, mixed>
     */
    private function area(DealTransaction $deal, array $area): array
    {
        $region = $area['region_code'] ?? null;
        $new = ['region_code' => $region,
            'district_code' => $region === 'other' ? null : $area['district_code'] ?? null,
            'other_city' => $region === 'other' ? $area['other_city'] ?? null : null];
        if ($new === $deal->only(self::AREA) || ($region === null && $deal->region_code === null)) {
            return [];
        }
        if ($region === null) {
            throw ValidationException::withMessages(['area.region_code' => 'Area tidak boleh dikosongkan.']);
        }

        return TransactionMetadata::normalizeArea($new, require: true);
    }

    /**
     * @param  array<string, mixed>  $financing
     * @return array<string, mixed>
     */
    private function financing(DealTransaction $deal, array $financing): array
    {
        $type = $financing['type'] ?? null;
        $leasing = $financing['leasing_id'] ?? null;
        $storedLeasing = $deal->financing_other_name !== null ? 'other' : $deal->leasing_id;
        $sameLeasing = $leasing == $storedLeasing;
        $same = $type === $deal->financing_type && ($type !== 'credit' || ($sameLeasing
            && ($leasing !== 'other' || ($financing['other_name'] ?? null) === $deal->financing_other_name)
            && ($financing['tenor_months'] ?? null) == $deal->tenor_months
            && ($financing['insurance_type'] ?? null) === $deal->insurance_type));
        if ($same) {
            return [];
        }
        if ($type === null) {
            throw ValidationException::withMessages(['financing.type' => 'Pembiayaan tidak boleh dikosongkan.']);
        }
        if ($type === 'credit' && $leasing === null) {
            throw ValidationException::withMessages(['financing.leasing_id' => 'Leasing wajib dipilih untuk pembiayaan kredit.']);
        }

        return array_intersect_key(
            TransactionMetadata::normalize(['source' => '', 'financing' => $financing], $deal->dealer_id, requireActiveLeasing: ! $sameLeasing),
            array_flip(self::FINANCING),
        );
    }

    /**
     * Names as they read now; stored with the correction so later master renames do not rewrite it.
     *
     * @return array<string, string>
     */
    private function labels(DealTransaction $deal): array
    {
        $region = DB::table('area_regions')->where('code', $deal->region_code)->value('name');
        $district = DB::table('area_districts')->where('code', $deal->district_code)->value('name');
        $area = $deal->region_code === 'other' || $deal->other_city !== null
            ? 'Kota Lain'.($deal->other_city !== null ? " ({$deal->other_city})" : '')
            : implode(', ', array_filter([$district, $region]));
        $financing = match ($deal->financing_type) {
            'cash' => 'Cash',
            'credit' => implode(' · ', array_filter([
                'Kredit',
                $deal->financing_other_name !== null ? "Kredit Lain ({$deal->financing_other_name})" : DB::table('leasing_companies')->where('dealer_id', $deal->dealer_id)->where('id', $deal->leasing_id)->value('name'),
                $deal->tenor_months !== null ? "{$deal->tenor_months} bulan" : null,
                InsuranceType::tryFrom((string) $deal->insurance_type)?->label(),
            ])),
            default => '',
        };

        return array_map(fn (?string $value): string => filled($value) ? $value : '-', [
            'Kendaraan' => $deal->vehicle_model,
            'Warna' => $deal->vehicle_color,
            'Ownership' => $deal->vehicle_ownership?->label(),
            'Area' => $area,
            'Pembiayaan' => $financing,
        ]);
    }
}
