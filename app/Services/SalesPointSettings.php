<?php

namespace App\Services;

use App\Enums\SalesCategory;
use App\Enums\UserRole;
use App\Models\Dealer;
use App\Models\SalesCategoryAssignment;
use App\Models\User;
use App\Support\AuditRecorder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Admin writes for the Sales category and the dealer's point rule sets. */
final class SalesPointSettings
{
    /** First month a Sales' very first category may start (go-live of the point program). */
    public const FIRST_MONTH = '2026-11';

    public static function currentMonth(): string
    {
        return now('Asia/Jakarta')->format('Y-m');
    }

    /** @param array<string, mixed> $data */
    public function saveRules(User $actor, array $data): void
    {
        DB::transaction(function () use ($actor, $data): void {
            $this->lockDealer($actor);
            $category = ['required', 'array:monthly_target,evaluation_months,promote_minimum,stay_minimum,extended_minimum'];
            $rules = ['effective_month' => ['required', 'date_format:Y-m'], 'categories' => ['required', 'array:trainee,silver,gold,platinum'],
                'fleet_points' => ['required', 'integer', 'min:0', 'max:999'], 'fleet_min_units' => ['required', 'integer', 'min:2', 'max:999']];
            foreach (SalesCategory::cases() as $case) {
                $rules["categories.{$case->value}"] = $category;
                $rules["categories.{$case->value}.monthly_target"] = ['required', 'integer', 'min:0', 'max:999'];
                $rules["categories.{$case->value}.evaluation_months"] = ['required', 'integer', 'min:1', 'max:999'];
                foreach (['promote_minimum', 'stay_minimum'] as $field) {
                    $rules["categories.{$case->value}.{$field}"] = ['present', 'nullable', 'integer', 'min:0', 'max:999'];
                }
                $rules["categories.{$case->value}.extended_minimum"] = ['required', 'integer', 'min:0', 'max:999'];
            }
            $v = Validator::make($data, $rules)->validate();
            $this->assertNotPast($v['effective_month']);

            $categories = [];
            foreach (SalesCategory::cases() as $case) {
                $c = $v['categories'][$case->value];
                $categories[$case->value] = ['monthly_target' => (int) $c['monthly_target'], 'evaluation_months' => (int) $c['evaluation_months'], 'promote_minimum' => isset($c['promote_minimum']) ? (int) $c['promote_minimum'] : null,
                    'stay_minimum' => isset($c['stay_minimum']) ? (int) $c['stay_minimum'] : null, 'extended_minimum' => (int) $c['extended_minimum']];
            }
            $month = $v['effective_month'].'-01';
            $key = ['dealer_id' => $actor->dealer_id, 'effective_month' => $month];
            $before = DB::table('sales_point_rule_sets')->where($key)->first();
            $after = ['categories' => json_encode($categories), 'fleet_points' => (int) $v['fleet_points'], 'fleet_min_units' => (int) $v['fleet_min_units'], 'updated_at' => now()];
            if ($before === null) {
                DB::table('sales_point_rule_sets')->insert($key + $after + ['created_by_id' => $actor->id, 'created_at' => now()]);
            } else {
                DB::table('sales_point_rule_sets')->where($key)->update($after);
            }
            AuditRecorder::record($actor, 'sales_points.rules_saved', $actor, $before === null ? [] : (array) $before, $after, ['effective_month' => $v['effective_month']]);
        });
    }

    /** @param array<string, mixed> $data */
    public function assignCategory(User $actor, array $data): void
    {
        DB::transaction(function () use ($actor, $data): void {
            $this->lockDealer($actor);
            $v = Validator::make($data, [
                'user_id' => ['required', 'integer', Rule::exists('users', 'id')->where('dealer_id', $actor->dealer_id)->where('role', UserRole::Sales->value)],
                'category' => ['required', Rule::enum(SalesCategory::class)],
                'effective_month' => ['required', 'date_format:Y-m'],
            ])->validate();
            $first = ! SalesCategoryAssignment::where('user_id', $v['user_id'])->exists();
            $floor = $first ? self::FIRST_MONTH : self::currentMonth();
            if ($v['effective_month'] < $floor && ! self::appliesPending($actor, $v)) {
                throw ValidationException::withMessages(['effective_month' => $first
                    ? 'Kategori pertama paling awal mulai November 2026.' : 'Bulan mulai tidak boleh sebelum bulan berjalan.']);
            }
            $month = $v['effective_month'].'-01';
            $existing = SalesCategoryAssignment::where('user_id', $v['user_id'])->whereDate('effective_month', $month)->first();
            $before = null;
            if ($existing === null) {
                SalesCategoryAssignment::create(['dealer_id' => $actor->dealer_id, 'user_id' => $v['user_id'], 'effective_month' => $month, 'category' => $v['category'], 'created_by_id' => $actor->id]);
            } else {
                $before = $existing->category->value;
                $existing->update(['category' => $v['category'], 'created_by_id' => $actor->id]);
            }
            AuditRecorder::record($actor, 'sales_points.category_assigned', $actor, $before === null ? [] : ['category' => $before],
                ['category' => $v['category']], ['user_id' => (int) $v['user_id'], 'effective_month' => $v['effective_month']]);
        });
    }

    /** @param array<string, mixed> $v validated assignment */
    private static function appliesPending(User $actor, array $v): bool
    {
        $r = SalesEvaluation::pending($actor->dealer_id, [(int) $v['user_id']])[0] ?? null;

        return $r !== null && $r['latest_action']['to'] === $v['category'] && $r['apply_month'] === $v['effective_month'];
    }

    public function deleteCategory(User $actor, int $id): void
    {
        DB::transaction(function () use ($actor, $id): void {
            $this->lockDealer($actor);
            $row = SalesCategoryAssignment::where('dealer_id', $actor->dealer_id)->whereKey($id)->first();
            abort_if($row === null, 404);
            $month = $row->effective_month->format('Y-m');
            if (! self::deletable($row, SalesCategoryAssignment::where('user_id', $row->user_id)->count() === 1)) {
                throw ValidationException::withMessages(['effective_month' => 'Kategori yang sudah berlaku tidak dapat dihapus.']);
            }
            $row->delete();
            AuditRecorder::record($actor, 'sales_points.category_deleted', $actor, ['category' => $row->category->value], [], ['user_id' => $row->user_id, 'effective_month' => $month]);
        });
    }

    /** A future row, or a sole first row inside the month it was created (setup-typo window). */
    public static function deletable(SalesCategoryAssignment $row, bool $sole): bool
    {
        $month = $row->effective_month->format('Y-m');

        return $month > self::currentMonth()
            || ($sole && $month >= self::FIRST_MONTH && $row->created_at->setTimezone('Asia/Jakarta')->format('Y-m') === self::currentMonth());
    }

    private function assertNotPast(string $month): void
    {
        if ($month < self::currentMonth()) {
            throw ValidationException::withMessages(['effective_month' => 'Bulan mulai tidak boleh sebelum bulan berjalan.']);
        }
    }

    private function lockDealer(User $actor): void
    {
        $dealerId = $actor->dealer_id;
        Dealer::query()->whereKey($dealerId)->lockForUpdate()->firstOrFail();
        $actor->refresh();
        abort_unless($actor->is_active && $actor->role === UserRole::Admin && $actor->dealer_id === $dealerId, 403);
    }
}
