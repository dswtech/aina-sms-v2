<?php

namespace App\Services;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Everything people changed in one dealer, newest first. Stage changes and targets live outside audit_logs. */
final class AuditLogFeed
{
    public const PER_PAGE = 25;

    /** Shown inside its stage change, not as a row of its own. */
    public const STAGE_FIELDS = 'transaction.stage_fields_changed';

    /** The first matching prefix wins. Targets come from the revision tables. */
    public const TYPES = [
        'transaction' => ['Transaksi', ['transaction.', 'coaching.']],
        'customer' => ['Pelanggan', ['customer.']],
        'vehicle' => ['Kendaraan', ['dealer.vehicle_']],
        'sales_points' => ['Poin Sales', ['sales_points.']],
        'target' => ['Target', []],
        'account' => ['Akun', ['user.', 'invitation.', 'impersonation.']],
        'team' => ['Tim', ['team.', 'membership.']],
        'dealer' => ['Pengaturan Dealer', ['dealer.']],
    ];

    public static function typeOf(string $action): ?string
    {
        foreach (self::TYPES as $type => [, $prefixes]) {
            if (Str::startsWith($action, $prefixes)) {
                return $type;
            }
        }

        return null;
    }

    /**
     * @param  array{q: string, date_from: ?string, date_to: ?string, actor: ?string, type: ?string}  $filters  validated; dates are Jakarta days
     * @return LengthAwarePaginator<int, \stdClass> rows of source, id, occurred_at, actor_id
     */
    public function paginate(User $admin, array $filters): LengthAwarePaginator
    {
        $dealerId = (int) $admin->dealer_id;
        $like = $filters['q'] === '' ? null : '%'.addcslashes(mb_strtolower($filters['q']), '%_\\').'%';
        $type = $filters['type'];

        $sources = [
            ...($type === 'target' ? [] : [$this->audits($dealerId, $type, $like)]),
            ...(in_array($type, [null, 'transaction'], true) ? [$this->stages($dealerId, $like)] : []),
            ...(in_array($type, [null, 'target'], true) ? [$this->salesTargets($dealerId, $like), $this->teamTargets($dealerId, $like)] : []),
        ];
        $events = array_shift($sources);
        foreach ($sources as $source) {
            $events->unionAll($source);
        }

        $day = fn (string $date): CarbonImmutable => CarbonImmutable::parse($date, 'Asia/Jakarta')->startOfDay();

        return DB::query()->fromSub($events, 'audit_events')
            ->when($filters['date_from'], fn (Builder $q, string $date) => $q->where('occurred_at', '>=', $day($date)->utc()))
            ->when($filters['date_to'], fn (Builder $q, string $date) => $q->where('occurred_at', '<', $day($date)->addDay()->utc()))
            ->when($filters['actor'], fn (Builder $q, string $actor) => $actor === 'none' ? $q->whereNull('actor_id') : $q->where('actor_id', (int) $actor))
            ->orderByDesc('occurred_at')->orderByDesc('source')->orderByDesc('id')
            ->paginate(self::PER_PAGE);
    }

    private function audits(int $dealerId, ?string $type, ?string $like): Builder
    {
        $query = DB::table('audit_logs')->where('dealer_id', $dealerId)->where('action', '!=', self::STAGE_FIELDS)
            ->selectRaw("'audit' as source, id, created_at as occurred_at, actor_id");
        if ($type !== null) {
            $query->where(function (Builder $q) use ($type): void {
                foreach (self::TYPES[$type][1] as $prefix) {
                    $q->orWhere('action', 'like', $prefix.'%');
                }
            })->when($type === 'dealer', fn (Builder $q) => $q->where('action', 'not like', 'dealer.vehicle_%'));
        }

        return $like === null ? $query : $query->where(function (Builder $q) use ($dealerId, $like): void {
            foreach (['customer' => 'customers', 'user' => 'users', 'team' => 'teams', 'invitation' => 'invitations'] as $subject => $table) {
                $q->orWhere(fn (Builder $s) => $s->where('subject_type', $subject)
                    ->whereIn('subject_public_id', $this->like(DB::table($table)->where('dealer_id', $dealerId), 'name', $like)->select('public_id'))
                    // Settings are recorded on the Admin who changed them, who is the actor and not what changed.
                    ->where('action', 'not like', 'dealer.%')->where('action', 'not like', 'sales_points.%'));
            }
            // This JSON syntax is the same in PostgreSQL and SQLite 3.38 or newer.
            foreach (["metadata->'before'->>'name'", "metadata->'after'->>'name'", "metadata->'before'->>'vehicle_model'", "metadata->'after'->>'vehicle_model'", "metadata->'context'->>'reason'"] as $value) {
                $this->like($q, $value, $like, 'or');
            }
            $userIds = $this->like(DB::table('users')->where('dealer_id', $dealerId), 'name', $like)->pluck('id');
            $teamIds = $this->like(DB::table('teams')->where('dealer_id', $dealerId), 'name', $like)->pluck('public_id');
            $q->orWhereIn('metadata->context->user_id', $userIds)
                // Transaction edits store the whole row, so their sales_id says nothing about a change.
                ->orWhere(fn (Builder $r) => $r->where('action', 'customer.reassigned')->where(fn (Builder $r) => $r
                    ->whereIn('metadata->before->sales_id', $userIds)->orWhereIn('metadata->after->sales_id', $userIds)))
                ->orWhereIn('metadata->before->team_public_id', $teamIds)->orWhereIn('metadata->after->team_public_id', $teamIds);
            // JSON holds the UUID as text.
            $deals = $this->like(DB::table('deal_transactions')->where('dealer_id', $dealerId), 'vehicle_model', $like)->selectRaw('cast(public_id as varchar(36))');
            $q->orWhereIn('metadata->context->transaction_public_id', $deals)->orWhereIn('metadata->after->transaction_public_id', clone $deals);
        });
    }

    /** The first Lead row is skipped: transaction.created already tells it. */
    private function stages(int $dealerId, ?string $like): Builder
    {
        return DB::table('stage_histories as s')->join('deal_transactions as d', 'd.id', '=', 's.deal_transaction_id')
            ->where('d.dealer_id', $dealerId)->whereNotNull('s.from_stage')
            ->when($like, fn (Builder $q) => $q->join('customers as c', 'c.id', '=', 'd.customer_id')->where(function (Builder $q) use ($dealerId, $like): void {
                foreach (['c.name', 'd.vehicle_model', 's.notes'] as $column) {
                    $this->like($q, $column, (string) $like, 'or');
                }
                // Lost rows from before the values below were recorded.
                $q->orWhere(fn (Builder $q) => $this->like($q->where('s.to_stage', 'lost'), 'd.lost_notes', (string) $like));
                $q->orWhereIn('s.id', DB::table('audit_logs')->where('dealer_id', $dealerId)->where('action', self::STAGE_FIELDS)
                    ->where(function (Builder $q) use ($like): void {
                        foreach (["metadata->'before'->>'vehicle_model'", "metadata->'after'->>'vehicle_model'", "metadata->'after'->>'lost_notes'"] as $value) {
                            $this->like($q, $value, (string) $like, 'or');
                        }
                    })->selectRaw("cast(metadata->'context'->>'stage_history_id' as bigint)"));
            }))
            ->selectRaw("'stage' as source, s.id, coalesce(s.recorded_at, s.created_at) as occurred_at, s.actor_id");
    }

    private function salesTargets(int $dealerId, ?string $like): Builder
    {
        return DB::table('sales_target_revisions as r')->join('sales_targets as t', 't.id', '=', 'r.sales_target_id')->join('users as u', 'u.id', '=', 't.user_id')
            ->where('u.dealer_id', $dealerId)->when($like, fn (Builder $q) => $this->like($q, 'u.name', (string) $like))
            ->selectRaw("'sales_target' as source, r.id, r.created_at as occurred_at, r.changed_by_id as actor_id");
    }

    private function teamTargets(int $dealerId, ?string $like): Builder
    {
        return DB::table('team_target_revisions as r')->join('team_targets as t', 't.id', '=', 'r.team_target_id')->join('teams as m', 'm.id', '=', 't.team_id')
            ->where('m.dealer_id', $dealerId)->when($like, fn (Builder $q) => $q->where(fn (Builder $q) => $this->like($q, 'm.name', (string) $like)
            ->orWhereIn('t.id', $this->like(DB::table('team_target_allocations as a')->join('users as u', 'u.id', '=', 'a.user_id'), 'u.name', (string) $like)->select('a.team_target_id'))))
            ->selectRaw("'team_target' as source, r.id, r.created_at as occurred_at, r.changed_by_id as actor_id");
    }

    /** @param  literal-string  $column */
    private function like(Builder $query, string $column, string $needle, string $boolean = 'and'): Builder
    {
        return $query->whereRaw("lower($column) like ? escape '\\'", [$needle], $boolean);
    }
}
