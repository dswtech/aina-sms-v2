<?php

namespace Database\Seeders;

use App\Enums\PipelineStage;
use App\Enums\UserRole;
use App\Models\Customer;
use App\Models\CustomerActivity;
use App\Models\Dealer;
use App\Models\DealTransaction;
use App\Models\SalesCategoryAssignment;
use App\Models\StageHistory;
use App\Models\Team;
use App\Models\TeamTarget;
use App\Models\User;
use App\Services\SalesPointRules;
use App\Services\TransactionMasters;
use App\Services\TransactionSnapshots;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Data demo poin dan karir Sales untuk pengembangan lokal: 9 bulan ke belakang + bulan berjalan.
 *
 *     php artisan db:seed --class=DevelopmentPointsSeeder
 */
class DevelopmentPointsSeeder extends Seeder
{
    public const MONTHS_BACK = 9;

    public const CUSTOMER_NOTE = '[demo-poin] Pelanggan contoh poin Sales.';

    /**
     * Career paths, months relative to M0 (MONTHS_BACK months ago). Every DO uses a 15-point model, so points = units × 15.
     *
     * @var list<array{history: array<int, string>, units: list<int>}>
     */
    public const PROFILES = [
        ['history' => [0 => 'trainee', 3 => 'silver', 9 => 'gold'], 'units' => [2, 2, 1, 3, 3, 3, 3, 3, 3, 2]], // full path, Admin acted
        ['history' => [0 => 'trainee'], 'units' => [1, 0, 1, 1, 1, 1, 0, 1, 1, 0]],                             // extend → out
        ['history' => [6 => 'trainee'], 'units' => [0, 0, 0, 0, 0, 0, 1, 1, 1, 1]],                             // new hire, extension running
        ['history' => [0 => 'silver'], 'units' => [2, 2, 2, 2, 2, 2, 2, 2, 0, 1]],                              // stay, one-month warning
        ['history' => [0 => 'silver', 7 => 'trainee'], 'units' => [2, 2, 1, 2, 2, 1, 0, 1, 1, 2]],              // extend → demote, Admin acted
        ['history' => [0 => 'silver'], 'units' => [2, 2, 2, 2, 2, 2, 2, 0, 0, 0]],                              // stay → two months without DO → out
        ['history' => [0 => 'gold'], 'units' => [3, 3, 4, 3, 3, 4, 3, 4, 3, 2]],                                // promote to platinum
        ['history' => [0 => 'gold'], 'units' => [2, 3, 2, 2, 3, 2, 0, 2, 2, 1]],                                // extend → demote to silver
        ['history' => [0 => 'platinum'], 'units' => [5, 6, 4, 5, 6, 5, 12, 15, 18, 8]],                         // stay, high volume, Fleet in M8
        ['history' => [0 => 'platinum'], 'units' => [4, 4, 3, 4, 4, 3, 1, 4, 4, 2]],                            // extend → demote to gold
    ];

    /** Monthly unit targets the Supervisor allocates per category; never above 20. */
    private const TARGET_UNITS = ['trainee' => 3, 'silver' => 4, 'gold' => 5, 'platinum' => 8];

    private const FLEET_PROFILE = 8;

    private const FLEET_MONTH = 8;

    private const MODELS = ['Avanza', 'Rush', 'Raize', 'Innova Zenix'];

    private int $sequence = 0;

    public function run(): void
    {
        if (! app()->environment('local')) {
            $this->command?->warn('DevelopmentPointsSeeder dilewati: hanya untuk environment local.');

            return;
        }
        $dealer = Dealer::query()->where('name', 'AINA Development Dealer')->first();
        $admin = $dealer === null ? null : User::query()->where('dealer_id', $dealer->id)->where('role', UserRole::Admin)->orderBy('id')->first();
        if ($dealer === null || $admin === null) {
            $this->command?->warn('Jalankan DevelopmentUserSeeder terlebih dahulu.');

            return;
        }
        $start = CarbonImmutable::now('Asia/Jakarta')->startOfMonth()->subMonthsNoOverflow(self::MONTHS_BACK);
        mt_srand(20261201);

        DB::transaction(function () use ($dealer, $admin, $start): void {
            TransactionMasters::initializeVehicles($dealer->id);
            SalesPointRules::initialize($dealer->id, $start->format('Y-m'));
            // Rule set bawaan dari migrasi (Nov) menutupi rule set demo; buang selama belum disunting admin.
            DB::table('sales_point_rule_sets')->where('dealer_id', $dealer->id)
                ->where('effective_month', '>', $start->toDateString())->whereNull('created_by_id')
                ->whereColumn('updated_at', 'created_at')->delete(); // an Admin edit of an existing row keeps created_by_id null but moves updated_at
            $career = DB::table('dealers')->where('id', $dealer->id)->value('sales_points_career_starts_on');
            if ($career === null || substr((string) $career, 0, 10) > $start->toDateString()) {
                DB::table('dealers')->where('id', $dealer->id)->update(['sales_points_career_starts_on' => $start->toDateString()]);
            }
            $this->moveBaseDemoDos($dealer);

            $teams = Team::query()->where('dealer_id', $dealer->id)->active()
                ->whereIn('name', array_map(fn (string $name): string => 'Tim '.$name, DevelopmentUserSeeder::SUPERVISOR_NAMES))->orderBy('id')->get();
            $profileOf = [];
            foreach ($teams as $team) {
                foreach ($this->salesOf($team) as $id) {
                    $profileOf[$id] = count($profileOf) % count(self::PROFILES);
                }
            }
            $fresh = ! Customer::query()->where('dealer_id', $dealer->id)->where('notes', self::CUSTOMER_NOTE)->exists();
            $assigned = SalesCategoryAssignment::query()->whereIn('user_id', array_keys($profileOf))->pluck('user_id')->flip();

            foreach ($teams as $team) {
                foreach ($this->salesOf($team) as $id) {
                    if ($assigned->has($id)) {
                        continue; // keep manual categories and their history consistent
                    }
                    $profile = self::PROFILES[$profileOf[$id]];
                    foreach ($profile['history'] as $month => $category) {
                        SalesCategoryAssignment::create(['dealer_id' => $dealer->id, 'user_id' => $id, 'category' => $category,
                            'effective_month' => $start->addMonthsNoOverflow($month)->toDateString(), 'created_by_id' => $admin->id]);
                    }
                    if ($fresh) {
                        $this->seedDos($dealer, $team, User::findOrFail($id), $profileOf[$id], $start);
                    }
                }
                $this->seedTargets($team, $profileOf, $start);
            }
        });
        $this->command?->info('Data demo poin dibuat: kategori karir, DO '.(self::MONTHS_BACK + 1).' bulan, dan target alokasi Supervisor.');
    }

    /**
     * Patch: the base demo puts its DOs in "this month" of the day it ran. Seeded in an earlier month they would land inside
     * the career profiles' evaluation windows, so shift each such deal's whole timeline into the current month. No-op on a fresh install.
     */
    private function moveBaseDemoDos(Dealer $dealer): void
    {
        $monthStart = CarbonImmutable::now('Asia/Jakarta')->startOfMonth()->utc();
        $now = CarbonImmutable::now();
        $stale = StageHistory::query()->where('to_stage', PipelineStage::Do)->where('created_at', '<', $monthStart)
            ->whereHas('dealTransaction', fn ($deal) => $deal->where('dealer_id', $dealer->id)
                ->whereHas('customer', fn ($customer) => $customer->where('notes', '[demo] Pelanggan contoh untuk pengembangan lokal.')))
            ->with('dealTransaction')->orderBy('id')->get();
        foreach ($stale as $do) {
            $deal = $do->dealTransaction;
            $seconds = (int) CarbonImmutable::parse($do->created_at)->diffInSeconds($monthStart->addSeconds(mt_rand(0, max(0, (int) $monthStart->diffInSeconds($now) - 1))));
            $shift = fn ($at) => $at === null ? null : CarbonImmutable::parse($at)->addSeconds($seconds);
            foreach ($deal->stageHistories()->get() as $history) {
                $history->timestamps = false;
                $history->forceFill(['created_at' => $shift($history->created_at), 'recorded_at' => $shift($history->recorded_at)])->saveQuietly();
            }
            foreach (CustomerActivity::query()->where('deal_transaction_id', $deal->id)->get() as $activity) {
                $activity->timestamps = false;
                $activity->forceFill(['occurred_at' => CarbonImmutable::parse($activity->occurred_at)->addSeconds($seconds)])->saveQuietly();
            }
            $deal->timestamps = false;
            $deal->forceFill(['created_at' => $shift($deal->created_at), 'updated_at' => $shift($deal->updated_at), 'progress_at' => $shift($deal->progress_at),
                'last_activity_at' => $shift($deal->last_activity_at), 'booking_fee_confirmed_at' => $shift($deal->booking_fee_confirmed_at)])->saveQuietly();
        }
        if ($stale->isNotEmpty()) {
            $this->command?->info("{$stale->count()} DO demo dasar dari bulan sebelumnya dipindah ke bulan berjalan.");
        }
    }

    /** @return array<int, int> active Sales of the team, by id */
    private function salesOf(Team $team): array
    {
        return $team->activeMemberships()->where('role', UserRole::Sales)
            ->whereHas('user', fn ($q) => $q->where('is_active', true)->where('role', UserRole::Sales))
            ->orderBy('user_id')->pluck('user_id')->unique()->map(fn ($id): int => (int) $id)->values()->all();
    }

    private function seedDos(Dealer $dealer, Team $team, User $sales, int $profile, CarbonImmutable $start): void
    {
        $supervisor = $this->supervisorOf($team) ?? $sales;
        $districts = DB::table('area_districts')->where('region_code', '32.17')->orderBy('code')->pluck('code')->map(fn ($code): string => (string) $code)->values()->all();
        $now = CarbonImmutable::now();
        foreach (self::PROFILES[$profile]['units'] as $month => $units) {
            $from = $start->addMonthsNoOverflow($month)->utc();
            $to = $start->addMonthsNoOverflow($month + 1)->utc()->min($now);
            $fleetCustomer = null;
            for ($unit = 0; $unit < $units; $unit++) {
                $fleet = $profile === self::FLEET_PROFILE && $month === self::FLEET_MONTH && $unit < 3;
                $customer = $fleet && $fleetCustomer !== null ? $fleetCustomer : $this->customer($dealer, $sales, $districts);
                $fleetCustomer = $fleet ? $customer : $fleetCustomer;
                $doAt = $from->addSeconds(mt_rand(0, max(0, (int) $from->diffInSeconds($to) - 1)));
                $createdAt = $doAt->subDays(mt_rand(10, 30));
                $deal = DealTransaction::create([
                    'public_id' => (string) Str::uuid(), 'dealer_id' => $dealer->id, 'customer_id' => $customer->id,
                    'sales_id' => $sales->id, 'team_id' => $team->id,
                    // Fortuner (25) shows the Fleet override (15) in the DO list.
                    'vehicle_model' => $fleet ? 'Fortuner' : self::MODELS[$this->sequence % count(self::MODELS)],
                    'vehicle_color' => ['Putih', 'Hitam', 'Silver', 'Merah'][$this->sequence % 4], 'vehicle_ownership' => 'first_buyer',
                    'estimated_value' => mt_rand(250, 600) * 1_000_000, 'source' => 'walk_in', 'notes' => '[demo-poin] Transaksi contoh poin Sales.',
                    'region_code' => $customer->region_code, 'district_code' => $customer->district_code, 'other_city' => $customer->other_city,
                    'financing_type' => 'cash', 'current_stage' => PipelineStage::Do,
                    'booking_fee_confirmed_at' => $createdAt->addDays(5), 'last_activity_at' => $doAt,
                ]);
                $deal->forceFill(['created_at' => $createdAt, 'updated_at' => $doAt, 'progress_at' => $doAt])->saveQuietly();
                $path = [PipelineStage::Lead, PipelineStage::Prospect, PipelineStage::HotProspect, PipelineStage::Spk, PipelineStage::Do];
                $step = intdiv((int) $createdAt->diffInSeconds($doAt), count($path) - 1);
                foreach ($path as $i => $stage) {
                    $do = $stage === PipelineStage::Do;
                    StageHistory::create([
                        'deal_transaction_id' => $deal->id, 'from_stage' => $path[$i - 1] ?? null, 'to_stage' => $stage,
                        'actor_id' => $stage === PipelineStage::Spk ? $supervisor->id : $sales->id,
                        'notes' => $i === 0 ? DevelopmentDemoSeeder::INITIAL_STAGE_NOTE : ($do ? 'PO, DP, dan Unit dikonfirmasi.' : 'Progres transaksi contoh poin.'),
                        'created_at' => $do ? $doAt : $createdAt->addSeconds($step * $i),
                        'po_confirmed' => $do ?: null, 'dp_confirmed' => $do ?: null, 'unit_confirmed' => $do ?: null,
                        ...($do ? TransactionSnapshots::capture($deal) : []),
                    ]);
                }
                $this->sequence++;
            }
        }
    }

    /** @param  array<int, string>  $districts */
    private function customer(Dealer $dealer, User $sales, array $districts): Customer
    {
        $n = $this->sequence;

        return Customer::create([
            'public_id' => (string) Str::uuid(), 'dealer_id' => $dealer->id, 'created_by_id' => $sales->id,
            'name' => ['Agus', 'Bayu', 'Cahya', 'Dian', 'Elsa', 'Ferry', 'Gilang', 'Hesti'][$n % 8].' Poin '.($n + 1),
            'phone' => sprintf('0813%08d', 20000000 + $n), 'email' => sprintf('demo.poin.%04d@example.test', $n),
            'contact_channel_preference' => 'whatsapp', 'notes' => self::CUSTOMER_NOTE,
            ...($districts === [] ? ['region_code' => 'other', 'district_code' => null, 'other_city' => 'Jakarta']
                : ['region_code' => '32.17', 'district_code' => $districts[$n % count($districts)], 'other_city' => null]),
        ]);
    }

    /** @param array<int, int> $profileOf */
    private function seedTargets(Team $team, array $profileOf, CarbonImmutable $start): void
    {
        $supervisor = $this->supervisorOf($team);
        $members = $this->salesOf($team);
        if ($supervisor === null || $members === []) {
            return;
        }
        for ($month = 0; $month <= self::MONTHS_BACK; $month++) {
            $period = $start->addMonthsNoOverflow($month)->toDateString();
            $target = TeamTarget::query()->where('team_id', $team->id)->whereDate('period', $period)->first();
            if ($target !== null && ($target->version > 0 || $target->allocations()->exists())) {
                continue; // a plan the Supervisor already saved stays
            }
            $allocations = array_map(fn (int $id): array => ['user_id' => $id, 'target_units' => self::targetUnits($profileOf[$id] ?? 0, $month)], $members);
            $units = array_sum(array_column($allocations, 'target_units'));
            $old = $target === null ? null : ['target_units' => $target->target_units, 'target_value' => $target->target_value];
            $plan = ['target_units' => $units, 'markup_percent' => 0, 'benchmark_units' => $units, 'version' => 1, 'allocations' => $allocations];
            $values = ['target_units' => $units, 'target_value' => $units * 250_000_000, 'markup_percent' => 0, 'benchmark_units' => $units, 'version' => 1];
            if ($target === null) {
                $target = TeamTarget::create(['team_id' => $team->id, 'period' => $period, 'created_by_id' => $supervisor->id, ...$values]);
            } else {
                $target->update($values);
            }
            $target->allocations()->createMany($allocations);
            $target->revisions()->create(['changed_by_id' => $supervisor->id,
                'old_target_units' => $old['target_units'] ?? null, 'old_target_value' => $old['target_value'] ?? null,
                'new_target_units' => $units, 'new_target_value' => $units * 250_000_000, 'new_plan' => $plan]);
        }
    }

    /** Unit target of a profile in month M{n}: by the category in force, 20 for the high-volume months. */
    public static function targetUnits(int $profile, int $month): int
    {
        if ($profile === self::FLEET_PROFILE && $month >= 6) {
            return 20;
        }
        $category = 'trainee';
        foreach (self::PROFILES[$profile]['history'] as $from => $value) {
            $category = $from <= $month ? $value : $category;
        }

        return min(20, self::TARGET_UNITS[$category]);
    }

    private function supervisorOf(Team $team): ?User
    {
        return $team->activeMemberships()->where('role', UserRole::Supervisor)
            ->whereHas('user', fn ($q) => $q->where('is_active', true)->where('role', UserRole::Supervisor))->first()?->user;
    }
}
