<?php

use App\Enums\PipelineStage;
use App\Models\AuditLog;
use App\Models\Customer;
use App\Models\Dealer;
use App\Models\DealTransaction;
use App\Models\SalesTarget;
use App\Models\Team;
use App\Models\TeamMembership;
use App\Models\User;
use App\Services\TransactionMasters;
use App\Support\AuditRecorder;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

beforeEach(function () {
    $this->withoutVite();
    $this->travelTo(CarbonImmutable::parse('2027-01-02 10:00', 'Asia/Jakarta'));
    $this->dealer = Dealer::factory()->create();
    TransactionMasters::initializeVehicles($this->dealer->id);
    $this->team = Team::factory()->create(['dealer_id' => $this->dealer->id, 'name' => 'Tim Merah']);
    $this->admin = User::factory()->admin()->create(['dealer_id' => $this->dealer->id, 'name' => 'Admin Rina']);
    $this->supervisor = User::factory()->supervisor()->create(['dealer_id' => $this->dealer->id, 'name' => 'Bayu']);
    $this->sales = User::factory()->sales()->create(['dealer_id' => $this->dealer->id, 'name' => 'Dimas']);
    foreach ([$this->supervisor, $this->sales] as $user) {
        TeamMembership::create(['team_id' => $this->team->id, 'user_id' => $user->id, 'role' => $user->role, 'started_at' => now()->subYear()]);
    }
    $this->customer = Customer::factory()->create(['dealer_id' => $this->dealer->id, 'name' => 'Siti Aminah', 'gender' => 'P', 'address' => 'Jalan Lama',
        'occupation' => 'employee', 'region_code' => '32.73', 'district_code' => '32.73.05']);
    $this->customer->assignTo($this->sales);
    $this->deal = auditDeal($this->customer, 'Avanza');
});

function auditDeal(Customer $customer, string $model): DealTransaction
{
    return DealTransaction::create(['dealer_id' => $customer->dealer_id, 'team_id' => test()->team->id, 'customer_id' => $customer->id,
        'sales_id' => test()->sales->id, 'vehicle_model' => $model, 'region_code' => '32.73', 'district_code' => '32.73.05',
        'financing_type' => 'cash', 'current_stage' => PipelineStage::HotProspect]);
}

/** @return list<array<string, mixed>> */
function auditEntries(array $query = []): array
{
    return test()->actingAs(test()->admin)->get(route('audit-log.index', $query))->assertOk()
        ->viewData('page')['props']['entries']['data'];
}

/** A row as older code or a direct database fix may have left it. */
function rawAudit(array $values = []): AuditLog
{
    $at = $values['created_at'] ?? now();
    unset($values['created_at']);
    $log = AuditLog::create(['dealer_id' => test()->dealer->id, 'actor_id' => test()->admin->id, 'action' => 'customer.profile_updated',
        'subject_type' => 'customer', 'subject_public_id' => test()->customer->public_id, 'metadata' => null, ...$values]);
    $log->forceFill(['created_at' => $at])->saveQuietly();

    return $log;
}

function setPoints(string $model, int $points): void
{
    $id = DB::table('vehicle_models')->where('dealer_id', test()->dealer->id)->where('name', $model)->value('id');
    test()->actingAs(test()->admin)->patch(route('dealer-settings.vehicle-models.update', $id), ['sales_points' => $points])->assertSessionHasNoErrors();
}

it('is for Admin only and shows one dealer', function () {
    $other = Dealer::factory()->create();
    $stranger = Customer::factory()->create(['dealer_id' => $other->id]);
    $seller = User::factory()->sales()->create(['dealer_id' => $other->id]);
    AuditRecorder::record($seller, 'customer.profile_updated', $stranger, ['address' => 'A'], ['address' => 'B']);
    DealTransaction::create(['dealer_id' => $other->id, 'customer_id' => $stranger->id, 'sales_id' => $seller->id, 'vehicle_model' => 'Avanza', 'current_stage' => 'lead'])
        ->transitionTo(PipelineStage::Lost, $seller, null, ['lost_reason' => 'other']);
    SalesTarget::create(['user_id' => $seller->id, 'period' => '2027-01-01', 'target_units' => 5])
        ->revisions()->create(['changed_by_id' => $seller->id, 'new_target_units' => 5, 'new_target_value' => 0]);

    expect(auditEntries())->toBe([]);

    foreach (['sales', 'supervisor'] as $role) {
        $this->actingAs($this->$role)->get(route('audit-log.index'))->assertForbidden();
    }
    $this->actingAs(User::factory()->branchManager()->create(['dealer_id' => $this->dealer->id]))->get(route('audit-log.index'))->assertForbidden();

    $this->actingAs($this->admin)->post(route('users.impersonate', $this->supervisor));
    $this->get(route('audit-log.index'))->assertForbidden();
});

it('names the vehicle and shows only the changed value', function () {
    setPoints('Hiace', 20);
    setPoints('Hiace', 22);

    [$entry, $first] = auditEntries();
    expect($entry)->toMatchArray(['object' => 'Hiace', 'type' => 'vehicle', 'type_label' => 'Kendaraan', 'summary' => 'Poin Sales 20 → 22',
        'actor' => 'Admin Rina', 'transaction' => null])
        ->and($entry['changes'])->toBe([['label' => 'Poin Sales', 'before' => '20', 'after' => '22']])
        ->and($first['summary'])->toBe('Poin Sales 0 → 20');
});

it('describes an edited transaction with names instead of codes', function () {
    $leasing = DB::table('leasing_companies')->where('dealer_id', $this->dealer->id)->where('name', 'ACC')->value('id');
    $this->travel(1)->minutes();
    $this->actingAs($this->sales)->patchJson(route('transactions.update', $this->deal), [
        'area' => ['region_code' => '32.73', 'district_code' => '32.73.03'],
        'financing' => ['type' => 'credit', 'leasing_id' => $leasing, 'tenor_months' => 36, 'insurance_type' => 'all_risk'],
    ])->assertRedirect();

    $entry = auditEntries()[0];
    $district = fn (string $code): string => DB::table('area_districts')->where('code', $code)->value('name');
    expect($entry)->toMatchArray(['object' => 'Siti Aminah · Avanza', 'type' => 'transaction', 'summary' => 'Data transaksi diubah, 5 data berubah',
        'transaction' => ['public_id' => $this->deal->public_id, 'deleted' => false]])
        ->and($entry['changes'])->toEqualCanonicalizing([
            ['label' => 'Kecamatan', 'before' => $district('32.73.05'), 'after' => $district('32.73.03')],
            ['label' => 'Pembiayaan', 'before' => 'Cash', 'after' => 'Kredit'],
            ['label' => 'Leasing', 'before' => '-', 'after' => 'ACC'],
            ['label' => 'Tenor', 'before' => '-', 'after' => '36 bulan'],
            ['label' => 'Asuransi', 'before' => '-', 'after' => 'All Risk'],
        ]);
});

it('shows a stage change once with the values that changed along', function () {
    $this->deal->transitionTo(PipelineStage::Prospect, $this->sales, 'Salah pilih');
    $this->travel(1)->minutes();
    $this->deal->transitionTo(PipelineStage::HotProspect, $this->sales);
    $this->travel(1)->minutes();
    $this->actingAs($this->sales)->patchJson(route('transactions.stage', $this->deal), ['to_stage' => 'spk', 'booking_fee_confirmed' => true,
        'vehicle_model' => 'Veloz', 'customer' => ['address' => 'Jalan Baru']])->assertRedirect();

    $entries = auditEntries();
    expect(array_column($entries, 'summary'))->toBe(['Hot Prospect → SPK', 'Prospect → Hot Prospect', 'Hot Prospect → Prospect'])
        ->and($entries[0])->toMatchArray(['object' => 'Siti Aminah · Veloz', 'type' => 'transaction', 'actor' => 'Dimas', 'event_date' => null])
        ->and($entries[0]['changes'])->toBe([
            ['label' => 'Tahap', 'before' => 'Hot Prospect', 'after' => 'SPK'],
            ['label' => 'Alamat', 'before' => 'Jalan Lama', 'after' => 'Jalan Baru'],
            ['label' => 'Kendaraan', 'before' => 'Avanza', 'after' => 'Veloz'],
        ])
        ->and($entries[2]['reason'])->toBe('Salah pilih');
});

it('dates a stage change by its input and keeps the event date', function () {
    $this->deal->transitionTo(PipelineStage::Spk, $this->sales, null, ['booking_fee_confirmed' => true]);
    $this->deal->stageHistories()->update(['created_at' => CarbonImmutable::parse('2026-12-31 12:00', 'Asia/Jakarta')->utc()]);

    $entry = auditEntries()[0];
    expect(CarbonImmutable::parse($entry['at'])->equalTo(now()))->toBeTrue()->and($entry['event_date'])->toBe('2026-12-31');
});

it('omits the initial Lead row and names a cancelled DO', function () {
    $lead = $this->deal->stageHistories()->create(['from_stage' => null, 'to_stage' => 'lead', 'actor_id' => $this->sales->id, 'created_at' => now()]);
    $do = $this->deal->stageHistories()->create(['from_stage' => 'spk', 'to_stage' => 'do', 'actor_id' => $this->sales->id, 'created_at' => now()]);
    $this->deal->stageHistories()->create(['from_stage' => 'do', 'to_stage' => 'spk', 'actor_id' => $this->admin->id, 'created_at' => now()->addMinute(),
        'reverses_stage_history_id' => $do->id, 'notes' => 'Salah unit']);

    $entries = auditEntries(['date_from' => '', 'date_to' => '']);
    expect($entries)->toHaveCount(2)
        ->and($entries[0])->toMatchArray(['summary' => 'Pembatalan DO: DO → SPK', 'reason' => 'Salah unit'])
        ->and(array_column($entries, 'key'))->not->toContain('stage-'.$lead->id);
});

it('labels corrected dates by stage', function () {
    $do = $this->deal->stageHistories()->create(['from_stage' => 'spk', 'to_stage' => 'do', 'actor_id' => $this->sales->id, 'created_at' => now()->subYear()]);
    AuditRecorder::record($this->supervisor, 'transaction.do_corrected', $this->customer,
        ["stage_history_{$do->id}" => '2026-12-28T05:00:00+00:00', 'vehicle_color' => 'Putih', 'financing_snapshot' => ['type' => 'cash']],
        ["stage_history_{$do->id}" => '2026-12-24T05:00:00+00:00', 'vehicle_color' => 'Hitam', 'financing_snapshot' => ['type' => 'credit']],
        ['transaction_public_id' => $this->deal->public_id, 'reason' => 'Telat input', 'changes' => []]);

    $entry = auditEntries()[0];
    expect($entry)->toMatchArray(['summary' => 'Koreksi DO, 2 data berubah', 'reason' => 'Telat input'])
        ->and($entry['changes'])->toBe([
            ['label' => 'Tanggal DO', 'before' => '28 Des 2026', 'after' => '24 Des 2026'],
            ['label' => 'Warna', 'before' => 'Putih', 'after' => 'Hitam'],
        ]);
});

it('never sends management, markup, or benchmark of a team target', function () {
    $plan = fn (int $version, int $management, int $markup, int $units): array => ['team_id' => $this->team->public_id, 'period' => '2027-01', 'version' => $version,
        'target_units' => $management, 'markup_percent' => $markup, 'allocations' => [['user_id' => $this->sales->id, 'target_units' => $units]]];
    $this->actingAs($this->supervisor)->post(route('target-plans.store'), $plan(0, 777, 0, 888))->assertSessionHasNoErrors();
    $this->travel(1)->minutes();
    $this->post(route('target-plans.store'), $plan(1, 666, 33, 999))->assertSessionHasNoErrors();

    $entry = auditEntries()[0];
    expect($entry)->toMatchArray(['type' => 'target', 'object' => 'Tim Merah · Januari 2027', 'actor' => 'Bayu', 'summary' => 'Target Dimas 888 unit → 999 unit',
        'note' => 'Angka target management, markup, dan benchmark tidak ditampilkan untuk Admin.'])
        ->and($entry['changes'])->toBe([['label' => 'Target Dimas', 'before' => '888 unit', 'after' => '999 unit']]);

    $page = json_encode(auditEntries());
    // Benchmark: 666 with 33 percent markup.
    foreach (['777', '666', '886', '885.78', 'benchmark_units', 'markup_percent'] as $secret) {
        expect($page)->not->toContain($secret);
    }

    $this->actingAs($this->supervisor)->post(route('team-targets.store'), ['team_id' => $this->team->public_id, 'period' => '2027-02', 'target_units' => 555, 'target_value' => 444])->assertSessionHasNoErrors();
    $legacy = collect(auditEntries())->firstWhere('object', 'Tim Merah · Februari 2027');
    expect($legacy)->toMatchArray(['summary' => 'Target tim diubah', 'changes' => []])
        ->and(json_encode($legacy))->not->toContain('555')->not->toContain('444');
});

it('shows a personal target of the old form', function () {
    SalesTarget::create(['user_id' => $this->sales->id, 'period' => '2027-01-01', 'target_units' => 6])->revisions()->create([
        'changed_by_id' => $this->supervisor->id, 'old_target_units' => 5, 'old_target_value' => 1000000, 'new_target_units' => 6, 'new_target_value' => 2500000]);

    expect(auditEntries()[0])->toMatchArray(['object' => 'Dimas · Januari 2027', 'summary' => 'Target Sales diubah, 2 data berubah', 'changes' => [
        ['label' => 'Target unit', 'before' => '5 unit', 'after' => '6 unit'],
        ['label' => 'Target nilai', 'before' => 'Rp 1.000.000', 'after' => 'Rp 2.500.000'],
    ]]);
});

it('describes point rules, categories, areas, and accounts', function () {
    $record = fn (...$args) => tap(AuditRecorder::record($this->admin, ...$args), fn () => $this->travel(1)->minutes());
    $rules = fn (int $target): array => ['categories' => json_encode(['silver' => ['monthly_target' => $target, 'evaluation_months' => 6]]), 'fleet_points' => 15];
    $record('sales_points.rules_saved', $this->admin, ['id' => 1, ...$rules(30)], $rules(35), ['effective_month' => '2027-01']);
    $record('sales_points.category_assigned', $this->admin, ['category' => 'silver'], ['category' => 'gold'], ['user_id' => $this->sales->id, 'effective_month' => '2027-01']);
    $record('dealer.pma_updated', $this->admin, ['regions' => ['32.73', '32.04']], ['regions' => ['32.73', '32.17']]);
    $record('user.deactivated', $this->sales, ['is_active' => true], ['is_active' => false]);
    $record('membership.ended', $this->sales, ['team_public_id' => $this->team->public_id], ['team_public_id' => null]);
    $record('customer.reassigned', $this->customer, ['sales_id' => $this->sales->id], ['sales_id' => $this->supervisor->id]);
    $record('customer.contact_preferences_updated', $this->customer, ['opt_out' => false], ['opt_out' => true]);

    $region = fn (string $code): string => DB::table('area_regions')->where('code', $code)->value('name');
    expect(array_map(fn (array $e): array => [$e['type'], $e['object'], $e['summary']], auditEntries()))->toBe([
        ['customer', 'Siti Aminah', 'Menolak dihubungi Tidak → Ya'],
        ['customer', 'Siti Aminah', 'Sales Dimas → Bayu'],
        ['team', 'Dimas', 'Tim Tim Merah → -'],
        ['account', 'Dimas', 'Status Aktif → Nonaktif'],
        ['dealer', 'Area PMA', "Wilayah {$region('32.04')} → {$region('32.17')}"],
        ['sales_points', 'Dimas', 'Kategori Silver → Gold'],
        ['sales_points', 'Aturan poin mulai Januari 2027', 'Silver · Target poin bulanan 30 → 35'],
    ]);
});

it('keeps unknown, partial, and orphaned rows readable', function () {
    rawAudit();
    rawAudit(['action' => 'customer.created', 'metadata' => ['customer_name' => 'X', 'source' => 'seeder']]);
    rawAudit(['action' => 'sesuatu.baru', 'subject_type' => 'unknown', 'subject_public_id' => (string) Str::uuid(), 'actor_id' => null,
        'metadata' => ['before' => ['kolom_aneh' => ['a' => 1]], 'after' => ['kolom_aneh' => ['a' => 2]], 'context' => ['reason' => 'Perbaikan data']]]);
    rawAudit(['subject_public_id' => (string) Str::uuid(), 'metadata' => ['before' => ['sales_id' => 999998], 'after' => ['sales_id' => 999999]]]);

    [$orphan, $unknown, $partial, $empty] = auditEntries();
    expect($orphan)->toMatchArray(['object' => 'Data tidak ditemukan', 'summary' => 'Sales Tidak ditemukan → Tidak ditemukan'])
        ->and($unknown)->toMatchArray(['type' => null, 'type_label' => 'Lainnya', 'actor' => null, 'object' => 'Data tidak ditemukan', 'reason' => 'Perbaikan data'])
        ->and($unknown['changes'][0]['label'])->toBe('Data lain')
        ->and($partial)->toMatchArray(['object' => 'Siti Aminah', 'summary' => 'Perubahan lain', 'changes' => []])
        ->and($empty)->toMatchArray(['object' => 'Siti Aminah', 'summary' => 'Profil pelanggan diubah', 'changes' => []]);
});

it('marks a deleted transaction', function () {
    $this->actingAs($this->admin)->delete(route('transactions.destroy', $this->deal), ['reason' => 'Double input'])->assertSessionHasNoErrors();

    expect(auditEntries()[0])->toMatchArray(['object' => 'Siti Aminah · Avanza', 'reason' => 'Double input', 'transaction' => ['public_id' => null, 'deleted' => true]]);
});

it('filters by type, actor, and Jakarta days', function () {
    setPoints('Hiace', 20);
    AuditRecorder::record($this->supervisor, 'customer.profile_updated', $this->customer, ['address' => 'A'], ['address' => 'B']);
    rawAudit(['actor_id' => null, 'action' => 'transaction.metadata_updated']);
    rawAudit(['created_at' => CarbonImmutable::parse('2026-12-03 23:59:59', 'Asia/Jakarta')->utc(), 'action' => 'team.updated']);
    rawAudit(['created_at' => CarbonImmutable::parse('2026-12-04 00:00:00', 'Asia/Jakarta')->utc(), 'action' => 'user.deactivated']);
    $this->deal->transitionTo(PipelineStage::Prospect, $this->sales, 'Mundur');
    $types = fn (array $query): array => array_column(auditEntries($query), 'type');

    expect(auditEntries())->toHaveCount(5)
        ->and($types(['type' => 'vehicle']))->toBe(['vehicle'])
        ->and($types(['type' => 'customer']))->toBe(['customer'])
        ->and($types(['type' => 'transaction']))->toBe(['transaction', 'transaction'])
        ->and($types(['type' => 'dealer']))->toBe([])
        ->and($types(['actor' => 'none']))->toBe(['transaction'])
        ->and($types(['actor' => $this->supervisor->id]))->toBe(['customer'])
        ->and($types(['date_from' => '2026-12-03', 'date_to' => '2026-12-03']))->toBe(['team'])
        ->and($types(['date_from' => '2026-12-04', 'date_to' => '2026-12-04']))->toBe(['account'])
        ->and(auditEntries(['date_from' => '', 'date_to' => '']))->toHaveCount(6);

    $foreign = User::factory()->create(['dealer_id' => Dealer::factory()->create()->id]);
    $this->get(route('audit-log.index', ['actor' => $foreign->id]))->assertSessionHasErrors('actor');
    $this->get(route('audit-log.index', ['date_from' => '2027-01-02', 'date_to' => '2027-01-01']))->assertSessionHasErrors('date_to');
    $this->get(route('audit-log.index', ['type' => 'nope']))->assertSessionHasErrors('type');
});

it('finds changes by vehicle, customer, user, team, and reason', function () {
    setPoints('Hiace', 20);
    setPoints('Agya', 11);
    $other = Customer::factory()->create(['dealer_id' => $this->dealer->id, 'name' => "Rudi O'Neil"]);
    $hiace = auditDeal($other, 'Hiace');
    $hiace->transitionTo(PipelineStage::Prospect, $this->sales, 'Diskon 100% batal');
    $this->deal->transitionTo(PipelineStage::Prospect, $this->sales, 'Diskon 1000 batal');
    AuditRecorder::record($this->sales, 'transaction.created', $other, [], ['transaction_public_id' => $hiace->public_id]);
    AuditRecorder::record($this->supervisor, 'coaching.closed', $other, context: ['transaction_public_id' => $hiace->public_id]);
    AuditRecorder::record($this->admin, 'sales_points.category_assigned', $this->admin, [], ['category' => 'gold'], ['user_id' => $this->sales->id]);
    $this->actingAs($this->supervisor)->post(route('target-plans.store'), ['team_id' => $this->team->public_id, 'period' => '2027-01', 'version' => 0,
        'target_units' => 5, 'markup_percent' => 0, 'allocations' => [['user_id' => $this->sales->id, 'target_units' => 5]]])->assertSessionHasNoErrors();
    $found = fn (string $q): array => collect(auditEntries(['q' => $q]))->map(fn (array $e): string => $e['object'].'|'.$e['summary'])->sort()->values()->all();

    expect($found('hiace'))->toBe(['Hiace|Poin Sales 0 → 20', "Rudi O'Neil · Hiace|Coaching ditandai selesai", "Rudi O'Neil · Hiace|Hot Prospect → Prospect", "Rudi O'Neil · Hiace|Transaksi dibuat"])
        ->and($found("o'neil"))->toHaveCount(3)
        ->and($found('100%'))->toBe(["Rudi O'Neil · Hiace|Hot Prospect → Prospect"])
        ->and($found('a_y'))->toBe([])
        ->and($found('DIMAS'))->toBe(['Dimas|Kategori - → Gold', 'Tim Merah · Januari 2027|Target Dimas - → 5 unit'])
        ->and($found('tim merah'))->toHaveCount(1);
});

it('pages rows of the same second without repeating or losing one', function () {
    foreach (range(1, 15) as $i) {
        rawAudit();
        $this->deal->stageHistories()->create(['from_stage' => 'lead', 'to_stage' => 'prospect', 'actor_id' => $this->sales->id, 'created_at' => now()]);
    }

    $first = array_column(auditEntries(), 'key');
    expect($first)->toHaveCount(25)
        ->and(array_unique([...$first, ...array_column(auditEntries(['page' => 2]), 'key')]))->toHaveCount(30)
        ->and(auditEntries(['page' => 99]))->toBe([]);
});

it('runs the same number of queries for any number of rows', function () {
    $make = function (int $count): void {
        foreach (range(1, $count) as $i) {
            $customer = Customer::factory()->create(['dealer_id' => $this->dealer->id]);
            auditDeal($customer, 'Avanza')->transitionTo(PipelineStage::Spk, $this->sales, null, ['booking_fee_confirmed' => true, 'vehicle_model' => 'Veloz',
                'customer' => ['gender' => 'L', 'address' => "Jalan $i", 'occupation' => 'employee', 'area' => ['region_code' => '32.73', 'district_code' => '32.73.05']]]);
            AuditRecorder::record($this->admin, 'customer.reassigned', $customer, ['sales_id' => $this->supervisor->id], ['sales_id' => $this->sales->id]);
        }
    };
    $queries = function (): int {
        DB::flushQueryLog();
        DB::enableQueryLog();
        auditEntries();

        return tap(count(DB::getQueryLog()), fn () => DB::disableQueryLog());
    };
    $make(2);
    $few = $queries();
    $make(10);

    expect($queries())->toBe($few);
});

it('finds a stage change by the values that changed along', function () {
    $this->actingAs($this->sales)->patchJson(route('transactions.stage', $this->deal), ['to_stage' => 'spk', 'booking_fee_confirmed' => true, 'vehicle_model' => 'Veloz'])->assertRedirect();
    $this->travel(1)->minutes();
    $this->patchJson(route('transactions.stage', $this->deal), ['to_stage' => 'lost', 'lost_reason' => 'other', 'lost_notes' => 'Pindah kota'])->assertRedirect();
    $summaries = fn (string $q): array => array_column(auditEntries(['q' => $q]), 'summary');

    expect($summaries('avanza'))->toBe(['Hot Prospect → SPK'])
        ->and($summaries('pindah kota'))->toBe(['SPK → Lost']);

    // Rows from before the stage values were recorded.
    AuditLog::where('action', 'transaction.stage_fields_changed')->delete();
    expect($summaries('pindah kota'))->toBe(['SPK → Lost']);
});

it('finds a reassignment and a placement by the former and the new name', function () {
    $zaki = User::factory()->sales()->create(['dealer_id' => $this->dealer->id, 'name' => 'Zaki']);
    $blue = Team::factory()->create(['dealer_id' => $this->dealer->id, 'name' => 'Tim Biru']);
    AuditRecorder::record($this->admin, 'customer.reassigned', $this->customer, ['sales_id' => $this->sales->id], ['sales_id' => $zaki->id]);
    AuditRecorder::record($this->admin, 'membership.reassigned', $this->supervisor, ['team_public_id' => $this->team->public_id], ['team_public_id' => $blue->public_id]);
    // A transaction edit stores the whole row, Sales included, but did not change the Sales.
    AuditRecorder::record($this->admin, 'transaction.metadata_updated', $this->customer, ['sales_id' => $zaki->id, 'vehicle_color' => 'Putih'], ['sales_id' => $zaki->id, 'vehicle_color' => 'Hitam']);
    $summaries = fn (string $q): array => array_column(auditEntries(['q' => $q]), 'summary');

    foreach (['dimas', 'zaki'] as $name) {
        expect($summaries($name))->toBe(['Sales Dimas → Zaki']);
    }
    foreach (['tim merah', 'tim biru'] as $name) {
        expect($summaries($name))->toBe(['Tim Tim Merah → Tim Biru']);
    }
});

it('explains why impersonation stopped in words', function (string $code, string $text) {
    AuditRecorder::record($this->admin, 'impersonation.stopped', $this->sales, context: ['reason' => $code]);

    expect(auditEntries()[0]['reason'])->toBe($text);
})->with([['logout', 'Keluar dari aplikasi'], ['admin_access_lost', 'Akses Admin sudah tidak berlaku']]);
