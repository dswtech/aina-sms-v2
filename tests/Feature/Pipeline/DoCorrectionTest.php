<?php

use App\Enums\PipelineStage;
use App\Models\AuditLog;
use App\Models\Customer;
use App\Models\Dealer;
use App\Models\DealTransaction;
use App\Models\Team;
use App\Models\TeamMembership;
use App\Models\User;
use App\Services\DoCorrection;
use App\Services\TransactionMasters;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-10 10:00', 'Asia/Jakarta'));
    $this->dealer = Dealer::factory()->create();
    TransactionMasters::initializeVehicles($this->dealer->id);
    $this->admin = User::factory()->admin()->create(['dealer_id' => $this->dealer->id]);
    $this->sales = User::factory()->sales()->create(['dealer_id' => $this->dealer->id]);
    $this->acc = DB::table('leasing_companies')->where('dealer_id', $this->dealer->id)->where('code', 'acc')->value('id');
});

function correctableDo(array $attrs = []): DealTransaction
{
    $t = test();
    $customer = Customer::factory()->create(['dealer_id' => $t->dealer->id]);
    $customer->assignTo($t->sales);
    $deal = DealTransaction::create(['dealer_id' => $t->dealer->id, 'customer_id' => $customer->id, 'sales_id' => $t->sales->id,
        'vehicle_model' => 'Agya', 'vehicle_color' => 'Hitam', 'vehicle_ownership' => 'first_buyer', 'financing_type' => 'cash',
        'region_code' => '32.73', 'district_code' => '32.73.05', 'current_stage' => PipelineStage::Spk, ...$attrs]);
    $deal->transitionTo(PipelineStage::Do, $t->sales, null, ['po_confirmed' => true, 'dp_confirmed' => true, 'unit_confirmed' => true]);

    return $deal;
}

function correctDo(DealTransaction $deal, array $data, ?User $actor = null): TestResponse
{
    return test()->actingAs($actor ?? test()->admin)->patchJson(route('transactions.correct-do', $deal),
        ['do_event_id' => $deal->currentDoEvent()->id, 'do_version' => DoCorrection::version($deal->fresh()), 'reason' => 'Salah input', ...$data]);
}

function accCredit(array $attrs = []): array
{
    return ['financing_type' => 'credit', 'leasing_id' => test()->acc, 'tenor_months' => 36, 'insurance_type' => 'all_risk', ...$attrs];
}

/** The three frozen parts of the DO row. */
function doSnapshots(DealTransaction $deal): array
{
    return $deal->currentDoEvent()->only(['sales_points', 'area_snapshot', 'financing_snapshot']);
}

it('moves the points with the vehicle and leaves the DO itself alone', function () {
    $deal = correctableDo();
    $before = $deal->fresh();
    $event = $deal->currentDoEvent();
    $this->travel(1)->days();

    correctDo($deal, ['vehicle_model' => 'Fortuner'])->assertRedirect();

    $kept = ['current_stage', 'progress_at', 'last_activity_at', 'coaching_closed_at', 'sales_id', 'team_id'];
    expect($event->sales_points)->toBe(10)
        ->and($deal->fresh()->vehicle_model)->toBe('Fortuner')
        ->and($event->fresh()->sales_points)->toBe(25)
        ->and($event->fresh()->created_at->equalTo($event->created_at))->toBeTrue()
        ->and($event->fresh()->area_snapshot)->toBe($event->area_snapshot)
        ->and($event->fresh()->financing_snapshot)->toBe($event->financing_snapshot)
        ->and($deal->fresh()->only($kept))->toEqual($before->only($kept))
        ->and($deal->stageHistories()->count())->toBe(1);
});

it('keeps untouched snapshots even when the masters changed', function () {
    app(TransactionMasters::class)->setFoa($this->admin, ['32.73.05']);
    $deal = correctableDo();
    $before = doSnapshots($deal);
    DB::table('vehicle_models')->where('name', 'Agya')->update(['sales_points' => 99]);
    app(TransactionMasters::class)->setFoa($this->admin, []);

    correctDo($deal, ['vehicle_color' => 'Putih'])->assertRedirect();

    expect($deal->fresh()->vehicle_color)->toBe('Putih')
        ->and($before['area_snapshot']['is_foa'])->toBeTrue()
        ->and(doSnapshots($deal))->toBe($before);
});

it('refreshes only the area snapshot', function () {
    $deal = correctableDo();
    $before = doSnapshots($deal);

    correctDo($deal, ['area' => ['region_code' => '32.73', 'district_code' => '32.73.03']])->assertRedirect();

    $after = doSnapshots($deal);
    expect($deal->fresh()->district_code)->toBe('32.73.03')
        ->and($after['area_snapshot']['district_code'])->toBe('32.73.03')
        ->and($after['sales_points'])->toBe($before['sales_points'])
        ->and($after['financing_snapshot'])->toBe($before['financing_snapshot']);
});

it('refreshes the financing snapshot when the type or leasing changes', function () {
    $deal = correctableDo();

    correctDo($deal, ['financing' => ['type' => 'credit', 'leasing_id' => (string) $this->acc, 'other_name' => null, 'tenor_months' => 36, 'insurance_type' => 'all_risk']])->assertRedirect();

    expect(doSnapshots($deal)['financing_snapshot'])->toMatchArray(['type' => 'credit', 'leasing_id' => $this->acc, 'leasing_name' => 'ACC']);
    $report = $this->get('/analytics/financing?from=2026-12&to=2026-12&mode=do')->assertOk()->viewData('page')['props']['report'];
    expect([$report['total'], $report['credit'], $report['cash']])->toBe([1, 1, 0]);
});

it('leaves the financing snapshot when only tenor or insurance changes', function () {
    $deal = correctableDo(accCredit());
    $before = doSnapshots($deal);
    app(TransactionMasters::class)->updateLeasing($this->admin, $this->acc, ['is_monitored' => false, 'is_active' => false]);

    correctDo($deal, ['financing' => ['type' => 'credit', 'leasing_id' => $this->acc, 'tenor_months' => 48, 'insurance_type' => 'all_risk']])->assertRedirect();

    expect($deal->fresh()->tenor_months)->toBe(48)
        ->and($before['financing_snapshot']['is_monitored'])->toBeTrue()
        ->and(doSnapshots($deal))->toBe($before);
});

it('does not let old inactive or missing values block another correction', function () {
    $deal = correctableDo(accCredit(['tenor_months' => null]));
    DB::table('vehicle_models')->where('name', 'Agya')->update(['is_active' => false]);
    app(TransactionMasters::class)->updateLeasing($this->admin, $this->acc, ['is_active' => false]);

    correctDo($deal, ['vehicle_model' => 'Agya', 'vehicle_color' => 'Putih', 'vehicle_ownership' => 'first_buyer',
        'area' => ['region_code' => '32.73', 'district_code' => '32.73.05', 'other_city' => null],
        'financing' => ['type' => 'credit', 'leasing_id' => (string) $this->acc, 'other_name' => null, 'tenor_months' => null, 'insurance_type' => 'all_risk'],
    ])->assertRedirect();

    expect($deal->fresh()->vehicle_color)->toBe('Putih')->and($deal->fresh()->tenor_months)->toBeNull();
});

it('rejects invalid corrections and saves nothing', function (array $data, string $error) {
    $deal = correctableDo();
    $before = $deal->fresh()->getAttributes();

    correctDo($deal, $data)->assertUnprocessable()->assertJsonValidationErrors($error);

    expect($deal->fresh()->getAttributes())->toBe($before)
        ->and(AuditLog::where('action', 'transaction.do_corrected')->count())->toBe(0);
})->with([
    'no reason' => [['reason' => '  ', 'vehicle_color' => 'Putih'], 'reason'],
    'nothing changed' => [['vehicle_color' => ' Hitam '], 'changes'],
    'blank vehicle' => [['vehicle_model' => ''], 'vehicle_model'],
    'unknown vehicle' => [['vehicle_model' => 'Bukan Master'], 'vehicle_model'],
    'blank color' => [['vehicle_color' => ' '], 'vehicle_color'],
    'blank ownership' => [['vehicle_ownership' => null], 'vehicle_ownership'],
    'blank area' => [['area' => null], 'area.region_code'],
    'blank financing' => [['financing' => null], 'financing.type'],
    'credit without leasing' => [['financing' => ['type' => 'credit', 'tenor_months' => 36, 'insurance_type' => 'tlo']], 'financing.leasing_id'],
    'credit without tenor' => [['financing' => ['type' => 'credit', 'leasing_id' => 'other', 'other_name' => 'Zeta', 'insurance_type' => 'tlo']], 'financing.tenor_months'],
    'valid and invalid together' => [['vehicle_color' => 'Putih', 'vehicle_model' => 'Bukan Master'], 'vehicle_model'],
    'stale DO' => [['do_event_id' => 999999, 'vehicle_color' => 'Putih'], 'do_event_id'],
]);

it('allows this and the previous Jakarta month only', function (string $doAt, string $now, bool $allowed) {
    $this->travelTo(CarbonImmutable::parse($doAt, 'Asia/Jakarta'));
    $deal = correctableDo();
    $this->travelTo(CarbonImmutable::parse($now, 'Asia/Jakarta'));

    expect($this->admin->can('correctDo', $deal->fresh()))->toBe($allowed);
    $response = correctDo($deal, ['vehicle_color' => 'Putih']);
    $allowed ? $response->assertRedirect() : $response->assertForbidden();
})->with([
    'day 31 reaches the short month' => ['2026-11-01 00:00', '2026-12-31 23:59', true],
    'two months back' => ['2026-11-30 23:59', '2027-01-01 00:00', false],
    'across the year' => ['2026-12-01 00:00', '2027-01-31 23:59', true],
]);

it('is for the dealer Admin and the Supervisor of the Sales', function () {
    $member = function (User $user, Team $team): User {
        TeamMembership::factory()->create(['team_id' => $team->id, 'user_id' => $user->id, 'role' => $user->role]);

        return $user;
    };
    $team = Team::factory()->create(['dealer_id' => $this->dealer->id]);
    $otherTeam = Team::factory()->create(['dealer_id' => $this->dealer->id]);
    $member($this->sales, $team);
    $supervisor = $member(User::factory()->supervisor()->create(['dealer_id' => $this->dealer->id]), $team);
    $deal = correctableDo(['team_id' => $team->id]);
    $others = [$this->sales,
        $member(User::factory()->supervisor()->create(['dealer_id' => $this->dealer->id]), $otherTeam),
        User::factory()->branchManager()->create(['dealer_id' => $this->dealer->id]),
        User::factory()->admin()->create(['dealer_id' => Dealer::factory()->create()->id])];

    foreach ($others as $actor) {
        correctDo($deal, ['vehicle_color' => 'Putih'], $actor)->assertForbidden();
    }
    expect($deal->fresh()->vehicle_color)->toBe('Hitam');

    $this->actingAs($supervisor)->getJson(route('transactions.show', $deal))->assertOk()
        ->assertJsonPath('can_correct_do', true)->assertJsonPath('can_cancel_do', false)
        ->assertJsonPath('do_event_id', $deal->currentDoEvent()->id);
    $this->actingAs($supervisor)->post(route('transactions.cancel-do', $deal), [
        'reason' => 'Salah input', 'do_event_id' => $deal->currentDoEvent()->id,
    ])->assertForbidden();
    correctDo($deal, ['vehicle_color' => 'Putih'], $supervisor)->assertRedirect();
    expect($deal->fresh()->vehicle_color)->toBe('Putih')
        ->and(AuditLog::where('action', 'transaction.do_corrected')->sole()->actor_id)->toBe($supervisor->id);

    TeamMembership::where('user_id', $this->sales->id)->update(['ended_at' => now()]);
    correctDo($deal, ['vehicle_color' => 'Merah'], $supervisor)->assertForbidden();
});

it('offers the correction with its event id after cancelling is no longer possible', function () {
    $this->travelTo(CarbonImmutable::parse('2026-11-20 10:00', 'Asia/Jakarta'));
    $deal = correctableDo();
    $this->travelTo(CarbonImmutable::parse('2026-12-10 10:00', 'Asia/Jakarta'));

    $this->actingAs($this->admin)->getJson(route('transactions.show', $deal))->assertOk()
        ->assertJsonPath('can_cancel_do', false)->assertJsonPath('can_correct_do', true)
        ->assertJsonPath('do_event_id', $deal->currentDoEvent()->id)
        ->assertJsonPath('do_version', DoCorrection::version($deal->fresh()));
    $this->actingAs($this->sales)->getJson(route('transactions.show', $deal))->assertOk()
        ->assertJsonPath('can_correct_do', false)->assertJsonPath('do_event_id', null);
});

it('audits who, why, and what changed', function () {
    $deal = correctableDo();

    correctDo($deal, ['vehicle_model' => 'Fortuner', 'vehicle_color' => 'Putih', 'vehicle_ownership' => 'trade_in',
        'area' => ['region_code' => 'other', 'other_city' => 'Jakarta'],
        'financing' => ['type' => 'credit', 'leasing_id' => $this->acc, 'tenor_months' => 36, 'insurance_type' => 'all_risk']])->assertRedirect();

    $audit = AuditLog::where('action', 'transaction.do_corrected')->sole();
    expect($audit->actor_id)->toBe($this->admin->id)
        ->and($audit->subject_public_id)->toBe($deal->customer->public_id)
        ->and($audit->metadata['before'])->toMatchArray(['vehicle_model' => 'Agya', 'sales_points' => 10])
        ->and($audit->metadata['after'])->toMatchArray(['vehicle_model' => 'Fortuner', 'sales_points' => 25])
        ->and($audit->metadata['context'])->toMatchArray(['transaction_public_id' => $deal->public_id, 'reason' => 'Salah input'])
        ->and($audit->metadata['context']['changes'])->toBe([
            'Kendaraan: Agya → Fortuner',
            'Warna: Hitam → Putih',
            'Ownership: First Buyer → Trade In',
            'Area: Andir, Kota Bandung → Kota Lain (Jakarta)',
            'Pembiayaan: Cash → Kredit · ACC · 36 bulan · All Risk',
        ]);
});

it('rejects a form opened before another correction instead of undoing it', function () {
    $deal = correctableDo();
    $loaded = $this->actingAs($this->admin)->getJson(route('transactions.show', $deal))->json('do_version');
    correctDo($deal, ['vehicle_model' => 'Fortuner', 'do_version' => $loaded])->assertRedirect();

    correctDo($deal, ['vehicle_model' => 'Agya', 'vehicle_color' => 'Putih', 'do_version' => $loaded])
        ->assertUnprocessable()->assertJsonValidationErrors(['do_version' => 'Data DO berubah']);

    expect($deal->fresh()->only(['vehicle_model', 'vehicle_color']))->toBe(['vehicle_model' => 'Fortuner', 'vehicle_color' => 'Hitam'])
        ->and($deal->currentDoEvent()->sales_points)->toBe(25);
});

it('records a move from a free-text leasing to the master leasing of the same name', function () {
    $deal = correctableDo(accCredit(['leasing_id' => null, 'financing_other_name' => 'ACC']));

    correctDo($deal, ['financing' => ['type' => 'credit', 'leasing_id' => $this->acc, 'tenor_months' => 36, 'insurance_type' => 'all_risk']])->assertRedirect();

    expect(AuditLog::where('action', 'transaction.do_corrected')->sole()->metadata['context']['changes'])
        ->toBe(['Pembiayaan: Kredit · Kredit Lain (ACC) · 36 bulan · All Risk → Kredit · ACC · 36 bulan · All Risk']);
});

it('shows the correction in the stage history and the full timeline', function () {
    $deal = correctableDo();
    correctDo($deal, ['vehicle_model' => 'Fortuner'])->assertRedirect();
    DB::table('vehicle_models')->where('name', 'Fortuner')->update(['name' => 'Nama Baru']);

    $stages = $this->actingAs($this->sales)->getJson(route('transactions.show', $deal))->assertOk()->json('stages.data');
    $correction = collect($stages)->firstWhere('kind', 'correction');
    expect($correction)->toMatchArray(['label' => 'Koreksi DO', 'actor_name' => $this->admin->name,
        'body' => "Salah input\nKendaraan: Agya → Fortuner"])
        ->and($correction)->not->toHaveKeys(['before', 'after', 'metadata']);

    $all = $this->getJson(route('transactions.feed', ['transaction' => $deal, 'kind' => 'all']))->assertOk()->json('data');
    expect(collect($all)->where('kind', 'correction'))->toHaveCount(1);
});

it('keeps corrections of another deal of the same customer out', function () {
    $corrected = correctableDo();
    $other = correctableDo();
    $other->update(['customer_id' => $corrected->customer_id]);
    $this->travel(1)->minutes();
    correctDo($corrected, ['vehicle_color' => 'Putih'])->assertRedirect();

    $kinds = fn (DealTransaction $deal) => collect($this->getJson(route('transactions.show', $deal))->assertOk()->json('stages.data'))->pluck('kind')->all();
    expect($kinds($corrected))->toBe(['correction', 'stage'])->and($kinds($other))->toBe(['stage']);
});
