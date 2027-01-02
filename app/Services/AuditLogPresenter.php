<?php

namespace App\Services;

use App\Enums\InsuranceType;
use App\Enums\LostReason;
use App\Enums\Occupation;
use App\Enums\PipelineStage;
use App\Enums\SalesCategory;
use App\Enums\UserRole;
use App\Enums\VehicleOwnership;
use App\Models\AuditLog;
use App\Models\Customer;
use App\Models\DealTransaction;
use App\Models\Invitation;
use App\Models\StageHistory;
use App\Models\TeamTargetRevision;
use App\Models\User;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use stdClass;

/**
 * Turns feed rows into labelled Indonesian text. The browser gets only what is built here,
 * so no column name, raw ID, or team target figure (ORG-06) can reach the Admin.
 */
final class AuditLogPresenter
{
    private const MISSING = 'Tidak ditemukan';

    private const TARGET_NOTE = 'Angka target management, markup, dan benchmark tidak ditampilkan untuk Admin.';

    private const ACTIONS = [
        'transaction.created' => 'Transaksi dibuat',
        'transaction.metadata_updated' => 'Data transaksi diubah',
        'transaction.deleted' => 'Transaksi dihapus',
        'transaction.do_corrected' => 'Koreksi DO',
        'transaction.spk_date_corrected' => 'Koreksi tanggal SPK',
        'coaching.closed' => 'Coaching ditandai selesai',
        'coaching.reopened' => 'Coaching dibuka lagi',
        'customer.reassigned' => 'Pelanggan dipindahkan',
        'customer.profile_updated' => 'Profil pelanggan diubah',
        'customer.contact_preferences_updated' => 'Preferensi kontak diubah',
        'dealer.vehicle_type_created' => 'Jenis kendaraan dibuat',
        'dealer.vehicle_type_updated' => 'Jenis kendaraan diubah',
        'dealer.vehicle_model_created' => 'Model kendaraan dibuat',
        'dealer.vehicle_model_updated' => 'Model kendaraan diubah',
        'dealer.leasing_created' => 'Leasing dibuat',
        'dealer.leasing_updated' => 'Leasing diubah',
        'dealer.foa_updated' => 'Area FOA diubah',
        'dealer.pma_updated' => 'Area PMA diubah',
        'sales_points.rules_saved' => 'Aturan poin disimpan',
        'sales_points.category_assigned' => 'Kategori Sales ditetapkan',
        'sales_points.category_deleted' => 'Kategori Sales dihapus',
        'user.username_changed' => 'Username diganti',
        'user.deactivated' => 'Akun dinonaktifkan',
        'user.reactivated' => 'Akun diaktifkan',
        'invitation.created' => 'Undangan dibuat',
        'invitation.resent' => 'Undangan dikirim ulang',
        'invitation.revoked' => 'Undangan dicabut',
        'invitation.accepted' => 'Undangan diterima',
        'impersonation.started' => 'Login sebagai dimulai',
        'impersonation.stopped' => 'Login sebagai selesai',
        'team.created' => 'Tim dibuat',
        'team.updated' => 'Tim diubah',
        'team.deactivated' => 'Tim dinonaktifkan',
        'team.reactivated' => 'Tim diaktifkan',
        'membership.assigned' => 'Penempatan dibuat',
        'membership.reassigned' => 'Penempatan dipindah',
        'membership.ended' => 'Penempatan ditutup',
    ];

    /** Codes the application itself stores as a reason. */
    private const REASONS = ['logout' => 'Keluar dari aplikasi', 'admin_access_lost' => 'Akses Admin sudah tidak berlaku'];

    private const LABELS = [
        'sales_points' => 'Poin Sales', 'vehicle_model' => 'Kendaraan', 'vehicle_color' => 'Warna', 'vehicle_ownership' => 'Ownership',
        'current_stage' => 'Tahap', 'lost_reason' => 'Alasan lost', 'lost_notes' => 'Catatan lost', 'source' => 'Sumber', 'source_channel' => 'Kanal',
        'region_code' => 'Kab/Kota', 'district_code' => 'Kecamatan', 'other_city' => 'Kota lain',
        'customer.region_code' => 'Kab/Kota pelanggan', 'customer.district_code' => 'Kecamatan pelanggan', 'customer.other_city' => 'Kota lain pelanggan',
        'financing_type' => 'Pembiayaan', 'leasing_id' => 'Leasing', 'financing_other_name' => 'Leasing lain', 'tenor_months' => 'Tenor', 'insurance_type' => 'Asuransi',
        'estimated_value' => 'Estimasi nilai', 'price_min' => 'Harga minimum', 'price_max' => 'Harga maksimum', 'expected_closing_month' => 'Estimasi closing',
        'birth_date' => 'Tanggal lahir', 'phone' => 'Telepon', 'social_media_account' => 'Media sosial', 'gender' => 'Gender', 'address' => 'Alamat',
        'occupation' => 'Pekerjaan', 'notes' => 'Catatan', 'contact_channel_preference' => 'Kanal kontak', 'opt_out' => 'Menolak dihubungi',
        'sales_id' => 'Sales', 'team_id' => 'Tim', 'team_public_id' => 'Tim', 'vehicle_type_id' => 'Jenis kendaraan', 'name' => 'Nama', 'username' => 'Username',
        'role' => 'Role', 'is_active' => 'Status', 'is_monitored' => 'Dipantau', 'state' => 'Status undangan', 'expires_at' => 'Berlaku sampai',
        'regions' => 'Wilayah', 'districts' => 'Kecamatan', 'category' => 'Kategori', 'fleet_points' => 'Poin Fleet', 'fleet_min_units' => 'Minimal unit Fleet',
        'target_units' => 'Target unit', 'target_value' => 'Target nilai',
    ];

    private const RULE_LABELS = ['monthly_target' => 'Target poin bulanan', 'evaluation_months' => 'Masa evaluasi', 'promote_minimum' => 'Batas naik',
        'stay_minimum' => 'Batas tetap', 'extended_minimum' => 'Batas perpanjangan'];

    private const TECHNICAL = ['id', 'public_id', 'dealer_id', 'customer_id', 'created_by_id', 'effective_month', 'area_snapshot', 'financing_snapshot', 'transaction_public_id'];

    /** @var array<string, array<array-key, string>> names by table and key, for the page being presented */
    private array $names = [];

    /** @var array<int, string> stage label per stage_histories row */
    private array $stageLabels = [];

    /**
     * @param  Collection<int, stdClass>  $rows  from AuditLogFeed
     * @return list<array<string, mixed>>
     */
    public function present(Collection $rows, User $admin): array
    {
        $dealerId = (int) $admin->dealer_id;
        $ids = fn (string $source): array => $rows->where('source', $source)->pluck('id')->all();
        $audits = AuditLog::query()->whereKey($ids('audit'))->get()->keyBy('id');
        $stages = StageHistory::query()->whereKey($ids('stage'))->get()->keyBy('id');
        $salesTargets = DB::table('sales_target_revisions as r')->join('sales_targets as t', 't.id', '=', 'r.sales_target_id')
            ->whereIn('r.id', $ids('sales_target'))->get(['r.*', 't.user_id', 't.period'])->keyBy('id');
        $teamTargets = TeamTargetRevision::query()->join('team_targets as t', 't.id', '=', 'team_target_revisions.team_target_id')
            ->whereIn('team_target_revisions.id', $ids('team_target'))->get(['team_target_revisions.*', 't.team_id', 't.period'])->keyBy('id');
        $this->loadNames($dealerId);

        $details = $audits->map(fn (AuditLog $log): array => self::metadata($log));
        $dealIds = $audits->map(fn (AuditLog $log): ?string => self::dealId($log, $details[$log->id]))->filter();
        $deals = DealTransaction::withTrashed()->where('dealer_id', $dealerId)
            ->where(fn ($q) => $q->whereIn('public_id', $dealIds->unique()->values())->orWhereIn('id', $stages->pluck('deal_transaction_id')->unique()->values()))
            ->get(['id', 'public_id', 'customer_id', 'vehicle_model', 'deleted_at']);
        $customers = Customer::query()->where('dealer_id', $dealerId)
            ->where(fn ($q) => $q->whereIn('id', $deals->pluck('customer_id')->unique()->values())->orWhereIn('public_id', $audits->where('subject_type', 'customer')->pluck('subject_public_id')->unique()->values()))
            ->get(['id', 'public_id', 'name']);
        $customerNames = $customers->pluck('name', 'public_id');
        $invitations = Invitation::query()->where('dealer_id', $dealerId)
            ->whereIn('public_id', $audits->where('subject_type', 'invitation')->pluck('subject_public_id')->unique()->values())->pluck('name', 'public_id');
        $this->stageLabels = StageHistory::query()->whereKey($details->flatMap(fn (array $m): array => array_keys($m['before'] + $m['after']))
            ->map(fn (int|string $key): ?int => self::stageRow((string) $key))->filter()->unique()->values()->all())
            ->get(['id', 'to_stage'])->mapWithKeys(fn (StageHistory $row): array => [$row->id => $row->to_stage->label()])->all();
        $withStage = AuditLog::query()->where('dealer_id', $dealerId)->where('subject_type', 'customer')->where('action', AuditLogFeed::STAGE_FIELDS)
            ->whereIn('subject_public_id', $customers->pluck('public_id'))->whereIn('metadata->context->stage_history_id', $stages->modelKeys())
            ->get()->keyBy(fn (AuditLog $log): int => (int) self::metadata($log)['context']['stage_history_id']);
        $related = $this->relatedDos($dealerId, $details->only($audits->where('action', 'dealer.vehicle_model_updated')->modelKeys()));
        $customerById = $customers->pluck('name', 'id');
        $describe = fn (DealTransaction $deal): string => ($customerById[$deal->customer_id] ?? self::MISSING).' · '.$deal->vehicle_model;

        return array_values($rows->map(function (stdClass $row) use ($audits, $details, $stages, $salesTargets, $teamTargets, $dealIds, $deals, $customerNames, $invitations, $withStage, $related, $describe): array {
            $entry = [
                'key' => $row->source.'-'.$row->id,
                'at' => CarbonImmutable::parse($row->occurred_at, 'UTC')->toIso8601String(),
                'actor' => $row->actor_id === null ? null : $this->name('users', $row->actor_id),
                'type' => 'target', 'type_label' => AuditLogFeed::TYPES['target'][0],
                'object' => 'Data tidak ditemukan', 'summary' => 'Perubahan lain',
                'reason' => null, 'event_date' => null, 'note' => null, 'changes' => [], 'transaction' => null, 'related_dos' => null,
            ];

            if ($row->source === 'stage') {
                $stage = $stages[$row->id];
                $deal = $deals->firstWhere('id', $stage->deal_transaction_id);
                $extra = isset($withStage[$stage->id]) ? self::metadata($withStage[$stage->id]) : ['before' => [], 'after' => []];
                $move = $stage->from_stage?->label().' → '.$stage->to_stage->label();
                $eventDay = $stage->created_at->toImmutable()->setTimezone('Asia/Jakarta')->toDateString();

                return [...$entry, 'type' => 'transaction', 'type_label' => AuditLogFeed::TYPES['transaction'][0],
                    'object' => $deal === null ? $entry['object'] : $describe($deal),
                    'summary' => $stage->reverses_stage_history_id !== null ? 'Pembatalan DO: '.$move : $move,
                    'reason' => $stage->notes,
                    'event_date' => $stage->recorded_at !== null && $stage->recorded_at->toImmutable()->setTimezone('Asia/Jakarta')->toDateString() !== $eventDay ? $eventDay : null,
                    'changes' => [['label' => 'Tahap', 'before' => (string) $stage->from_stage?->label(), 'after' => $stage->to_stage->label()], ...$this->changes($extra['before'], $extra['after'])],
                    'transaction' => self::link($deal)];
            }

            if ($row->source === 'sales_target') {
                $target = $salesTargets[$row->id];
                $changes = $this->changes(['target_units' => $target->old_target_units, 'target_value' => $target->old_target_value],
                    ['target_units' => $target->new_target_units, 'target_value' => $target->new_target_value]);

                return [...$entry, 'object' => $this->name('users', $target->user_id).' · '.self::month($target->period),
                    'summary' => self::summary('Target Sales diubah', $changes), 'changes' => $changes, 'note' => self::TARGET_NOTE];
            }

            if ($row->source === 'team_target') {
                $target = $teamTargets[$row->id];
                $changes = $this->allocationChanges($target);

                return [...$entry, 'object' => $this->name('teams', $target->getAttribute('team_id')).' · '.self::month($target->getAttribute('period')),
                    'summary' => self::summary('Target tim diubah', $changes), 'changes' => $changes, 'note' => self::TARGET_NOTE];
            }

            $log = $audits[$row->id];
            ['before' => $before, 'after' => $after, 'context' => $context] = $details[$log->id];
            $type = AuditLogFeed::typeOf($log->action);
            $deal = isset($dealIds[$log->id]) ? $deals->firstWhere('public_id', $dealIds[$log->id]) : null;
            $changes = $this->changes($before, $after);
            $label = self::ACTIONS[$log->action] ?? 'Perubahan lain';
            $moved = is_array($context['transaction_public_ids'] ?? null) ? count($context['transaction_public_ids']) : 0;

            return [...$entry, 'type' => $type, 'type_label' => $type === null ? 'Lainnya' : AuditLogFeed::TYPES[$type][0],
                'object' => match (true) {
                    $deal !== null => $describe($deal),
                    $log->action === 'dealer.foa_updated' => 'Area FOA',
                    $log->action === 'dealer.pma_updated' => 'Area PMA',
                    $log->action === 'sales_points.rules_saved' => 'Aturan poin mulai '.self::month($context['effective_month'] ?? null),
                    $type === 'sales_points' => $this->name('users', $context['user_id'] ?? null),
                    in_array($type, ['vehicle', 'dealer'], true) => self::text($after['name'] ?? $before['name'] ?? null) ?? $this->settingName($context) ?? $entry['object'],
                    $log->subject_type === 'customer' => $customerNames[$log->subject_public_id] ?? $entry['object'],
                    $log->subject_type === 'user' => $this->names['user_uuids'][$log->subject_public_id] ?? $entry['object'],
                    $log->subject_type === 'team' => $this->names['team_uuids'][$log->subject_public_id] ?? $entry['object'],
                    $log->subject_type === 'invitation' => $invitations[$log->subject_public_id] ?? $entry['object'],
                    default => $entry['object'],
                },
                // Everything of a new or deleted item "changes"; counting that says nothing.
                'summary' => Str::endsWith($log->action, ['created', 'deleted']) ? $label : self::summary($label, $changes),
                'reason' => self::REASONS[self::text($context['reason'] ?? null) ?? ''] ?? self::text($context['reason'] ?? null),
                'note' => $moved > 0 ? "$moved transaksi ikut pindah." : null,
                'changes' => $changes,
                'transaction' => self::link($deal),
                'related_dos' => $related[$log->id] ?? null];
        })->all());
    }

    /**
     * DOs still locked at other points than the model has now, under the last change of those points only.
     * A DO without its own points is left out: reports read it from the model.
     *
     * @param  Collection<int, array{before: array<string, mixed>, after: array<string, mixed>, context: array<string, mixed>}>  $updates  by audit ID
     * @return array<int, array{total: int, points: int, rows: list<array<string, mixed>>}> by audit ID
     */
    private function relatedDos(int $dealerId, Collection $updates): array
    {
        $changesPoints = fn (array $m): bool => isset($m['after']['sales_points']) && (int) $m['after']['sales_points'] !== (int) ($m['before']['sales_points'] ?? 0);
        $modelIds = $updates->filter($changesPoints)->map(fn (array $m): int => (int) ($m['context']['vehicle_model_id'] ?? 0))->unique()->values();
        if ($modelIds->isEmpty()) {
            return [];
        }

        $last = [];
        foreach (AuditLog::query()->where('dealer_id', $dealerId)->where('action', 'dealer.vehicle_model_updated')
            ->whereIn('metadata->context->vehicle_model_id', $modelIds)->orderBy('created_at')->orderBy('id')->get(['id', 'metadata']) as $log) {
            $metadata = self::metadata($log);
            if ($changesPoints($metadata)) {
                $last[(int) $metadata['context']['vehicle_model_id']] = $log->id;
            }
        }

        $related = [];
        // Two queries per model with changed points; a page holds at most 25.
        foreach (DB::table('vehicle_models')->where('dealer_id', $dealerId)->whereIn('id', $modelIds)->get(['id', 'name', 'sales_points']) as $model) {
            if (! isset($last[$model->id], $updates[$last[$model->id]])) {
                continue;
            }
            $query = StageHistory::query()->realizedDo()->where('sales_points', '!=', $model->sales_points)
                ->whereHas('dealTransaction', fn ($q) => $q->where('dealer_id', $dealerId)->whereRaw('lower(vehicle_model) = ?', [mb_strtolower($model->name)]));
            $total = $query->count();
            $related[$last[$model->id]] = ['total' => $total, 'points' => (int) $model->sales_points,
                'rows' => array_values($query->with('dealTransaction.customer:id,name')->latest('created_at')->latest('id')->limit(20)->get()
                    ->map(fn (StageHistory $row): array => [
                        'date' => $row->created_at->toImmutable()->setTimezone('Asia/Jakarta')->toDateString(),
                        'customer' => $row->dealTransaction->customer->name,
                        'sales' => $this->name('users', $row->dealTransaction->sales_id),
                        'points' => (int) $row->sales_points,
                        'public_id' => $row->dealTransaction->public_id,
                    ])->all())];
        }

        return $related;
    }

    private function loadNames(int $dealerId): void
    {
        $users = DB::table('users')->where('dealer_id', $dealerId)->get(['id', 'public_id', 'name']);
        $teams = DB::table('teams')->where('dealer_id', $dealerId)->get(['id', 'public_id', 'name']);
        $byId = fn (string $table): array => DB::table($table)->where('dealer_id', $dealerId)->pluck('name', 'id')->all();
        $this->names = [
            'users' => $users->pluck('name', 'id')->all(), 'user_uuids' => $users->pluck('name', 'public_id')->all(),
            'teams' => $teams->pluck('name', 'id')->all(), 'team_uuids' => $teams->pluck('name', 'public_id')->all(),
            'leasing_companies' => $byId('leasing_companies'), 'vehicle_types' => $byId('vehicle_types'), 'vehicle_models' => $byId('vehicle_models'),
            'regions' => ['other' => 'Kota Lain', ...DB::table('area_regions')->pluck('name', 'code')->all()],
            'districts' => DB::table('area_districts')->pluck('name', 'code')->all(),
        ];
    }

    private function name(string $table, mixed $key): string
    {
        return is_int($key) || is_string($key) ? ($this->names[$table][$key] ?? self::MISSING) : self::MISSING;
    }

    /** @param  array<string, mixed>  $context */
    private function settingName(array $context): ?string
    {
        foreach (['vehicle_model_id' => 'vehicle_models', 'vehicle_type_id' => 'vehicle_types', 'leasing_id' => 'leasing_companies'] as $key => $table) {
            if (isset($context[$key])) {
                return $this->name($table, $context[$key]);
            }
        }

        return null;
    }

    /** @return array{before: array<string, mixed>, after: array<string, mixed>, context: array<string, mixed>} older rows may miss any part */
    private static function metadata(AuditLog $log): array
    {
        $part = fn (string $key): array => is_array($log->metadata[$key] ?? null) ? $log->metadata[$key] : [];

        return ['before' => $part('before'), 'after' => $part('after'), 'context' => $part('context')];
    }

    /** @param  array{before: array<string, mixed>, after: array<string, mixed>, context: array<string, mixed>}  $metadata */
    private static function dealId(AuditLog $log, array $metadata): ?string
    {
        $id = $metadata['context']['transaction_public_id'] ?? $metadata['after']['transaction_public_id']
            ?? (str_starts_with($log->action, 'transaction.') ? $metadata['before']['public_id'] ?? null : null);

        // PostgreSQL rejects a malformed UUID instead of finding nothing.
        return is_string($id) && Str::isUuid($id) ? $id : null;
    }

    /** @return array{public_id: ?string, deleted: bool}|null */
    private static function link(?DealTransaction $deal): ?array
    {
        return $deal === null ? null : ['public_id' => $deal->trashed() ? null : $deal->public_id, 'deleted' => $deal->trashed()];
    }

    /** @param  list<array{label: string, before: string, after: string}>  $changes */
    private static function summary(string $action, array $changes): string
    {
        return match (count($changes)) {
            0 => $action,
            1 => "{$changes[0]['label']} {$changes[0]['before']} → {$changes[0]['after']}",
            default => $action.', '.count($changes).' data berubah',
        };
    }

    /**
     * @param  array<array-key, mixed>  $before
     * @param  array<array-key, mixed>  $after
     * @return list<array{label: string, before: string, after: string}>
     */
    private function changes(array $before, array $after): array
    {
        [$before, $after] = [self::expandRules($before), self::expandRules($after)];
        $changes = [];
        foreach (array_keys($after === [] ? $before : $after) as $key) {
            $key = (string) $key;
            if (in_array($key, self::TECHNICAL, true) || (str_ends_with($key, '_at') && $key !== 'expires_at')) {
                continue;
            }
            [$old, $new] = [$before[$key] ?? null, $after[$key] ?? null];
            if ($old === $new) {
                continue;
            }
            if (in_array($key, ['regions', 'districts'], true)) {
                // A full area list is long; what left and what joined is the change.
                [$old, $new] = [array_values(array_diff((array) $old, (array) $new)), array_values(array_diff((array) $new, (array) $old))];
            }
            $change = ['label' => $this->label($key), 'before' => $this->value($key, $old), 'after' => $this->value($key, $new)];
            if ($change['before'] !== $change['after'] || $change['before'] === self::MISSING) {
                $changes[] = $change;
            }
        }

        return $changes;
    }

    /**
     * @param  array<array-key, mixed>  $values
     * @return array<array-key, mixed>
     */
    private static function expandRules(array $values): array
    {
        if (! array_key_exists('categories', $values)) {
            return $values;
        }
        $categories = is_string($values['categories']) ? json_decode($values['categories'], true) : $values['categories'];
        unset($values['categories']);
        foreach (is_array($categories) ? $categories : [] as $category => $rules) {
            foreach (is_array($rules) ? $rules : [] as $rule => $value) {
                $values["rule.$category.$rule"] = $value;
            }
        }

        return $values;
    }

    /**
     * Reads only the personal allocations of a plan; every other figure is hidden from the Admin (ORG-06).
     *
     * @return list<array{label: string, before: string, after: string}>
     */
    private function allocationChanges(TeamTargetRevision $revision): array
    {
        $units = function (string $plan) use ($revision): array {
            /** @var array{allocations?: list<array{user_id: int, target_units: int|float|string}>}|null $values */
            $values = $revision->getAttribute($plan);

            return array_column($values['allocations'] ?? [], 'target_units', 'user_id');
        };
        [$old, $new] = [$units('old_plan'), $units('new_plan')];
        $changes = [];
        foreach (array_keys($new + $old) as $id) {
            if ((string) ($old[$id] ?? '') !== (string) ($new[$id] ?? '')) {
                $changes[] = ['label' => 'Target '.$this->name('users', $id), 'before' => $this->value('target_units', $old[$id] ?? null), 'after' => $this->value('target_units', $new[$id] ?? null)];
            }
        }

        return $changes;
    }

    private static function stageRow(string $key): ?int
    {
        return preg_match('/^stage_history_(\d+)$/', $key, $match) === 1 ? (int) $match[1] : null;
    }

    private function label(string $key): string
    {
        if (($row = self::stageRow($key)) !== null) {
            return 'Tanggal '.($this->stageLabels[$row] ?? 'tahap');
        }
        if (str_starts_with($key, 'rule.')) {
            [, $category, $rule] = explode('.', $key, 3);

            return (SalesCategory::tryFrom($category)?->label() ?? 'Kategori lain').' · '.(self::RULE_LABELS[$rule] ?? 'Data lain');
        }

        return self::LABELS[$key] ?? self::LABELS[Str::after($key, 'customer.')] ?? 'Data lain';
    }

    private function value(string $key, mixed $value): string
    {
        if ($value === null || $value === '' || $value === []) {
            return '-';
        }
        if ($value === '[REDACTED]') {
            return $value;
        }
        if (self::stageRow($key) !== null) {
            return self::date($value);
        }
        $key = Str::after($key, 'customer.');
        if (is_array($value)) {
            return collect($value)->flatten()->map(fn (mixed $item): string => in_array($key, ['regions', 'districts'], true) ? $this->name($key, $item) : (self::text($item) ?? '-'))->implode(', ');
        }

        $text = (string) self::text($value);

        return match ($key) {
            'sales_id' => $this->name('users', $value),
            'team_id' => $this->name('teams', $value),
            'team_public_id' => $this->name('team_uuids', $value),
            'vehicle_type_id' => $this->name('vehicle_types', $value),
            'leasing_id' => $this->name('leasing_companies', $value),
            'region_code' => $this->name('regions', $value),
            'district_code' => $this->name('districts', $value),
            'vehicle_ownership' => VehicleOwnership::tryFrom($text)?->label() ?? self::MISSING,
            'lost_reason' => LostReason::tryFrom($text)?->label() ?? self::MISSING,
            'insurance_type' => InsuranceType::tryFrom($text)?->label() ?? self::MISSING,
            'occupation' => Occupation::tryFrom($text)?->label() ?? $text,
            'category' => SalesCategory::tryFrom($text)?->label() ?? self::MISSING,
            'current_stage' => PipelineStage::labelOf($text),
            'source' => TransactionMasters::SOURCES[$text] ?? $text,
            'source_channel' => ['facebook' => 'Facebook', 'instagram' => 'Instagram', 'tiktok' => 'TikTok', 'website' => 'Website', 'other' => 'Lainnya'][$text] ?? $text,
            'financing_type' => ['cash' => 'Cash', 'credit' => 'Kredit'][$text] ?? $text,
            'gender' => ['L' => 'Laki-laki', 'P' => 'Perempuan'][$text] ?? $text,
            'contact_channel_preference' => ['whatsapp' => 'WhatsApp', 'phone' => 'Telepon', 'any' => 'WhatsApp dan telepon'][$text] ?? $text,
            'role' => match (UserRole::tryFrom($text)) {
                UserRole::Sales => 'Sales', UserRole::Supervisor => 'Supervisor', UserRole::BranchManager => 'Branch Manager', UserRole::Admin => 'Admin', null => self::MISSING,
            },
            'state' => ['valid' => 'Diundang', 'expired' => 'Kedaluwarsa', 'revoked' => 'Dicabut', 'used' => 'Sudah digunakan'][$text] ?? self::MISSING,
            'is_active' => filter_var($value, FILTER_VALIDATE_BOOLEAN) ? 'Aktif' : 'Nonaktif',
            'opt_out', 'is_monitored' => filter_var($value, FILTER_VALIDATE_BOOLEAN) ? 'Ya' : 'Tidak',
            'estimated_value', 'price_min', 'price_max', 'target_value' => is_numeric($value) ? 'Rp '.number_format((float) $value, 0, ',', '.') : $text,
            'target_units' => str_replace('.', ',', $text).' unit',
            'tenor_months' => $text.' bulan',
            'expected_closing_month' => self::month($value),
            'birth_date' => self::date($value, 'UTC'),
            'expires_at' => self::date($value),
            default => $text,
        };
    }

    private static function text(mixed $value): ?string
    {
        return match (true) {
            is_bool($value) => $value ? 'Ya' : 'Tidak',
            is_scalar($value) => (string) $value,
            default => null,
        };
    }

    private static function month(mixed $value): string
    {
        return is_string($value) && preg_match('/^\d{4}-\d{2}/', $value) === 1
            ? CarbonImmutable::parse(substr($value, 0, 7).'-01')->settings(['locale' => 'id'])->translatedFormat('F Y') : '-';
    }

    private static function date(mixed $value, string $zone = 'Asia/Jakarta'): string
    {
        $date = is_string($value) ? rescue(fn (): CarbonInterface => CarbonImmutable::parse($value, 'UTC'), null, false) : null;

        return $date?->setTimezone($zone)->settings(['locale' => 'id'])->translatedFormat('j M Y') ?? '-';
    }
}
