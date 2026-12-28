<?php

use App\Models\Customer;
use App\Models\Dealer;
use App\Models\DealTransaction;
use App\Models\StageHistory;
use App\Models\Team;
use App\Models\TeamMembership;
use App\Models\User;
use App\Services\StageAchievements;
use App\Support\ReportingPeriod;

function achievementFixture(): array
{
    $dealer = Dealer::factory()->create();
    $team = Team::factory()->create(['dealer_id' => $dealer->id]);
    $supervisor = User::factory()->supervisor()->create(['dealer_id' => $dealer->id]);
    $sales = User::factory()->sales()->create(['dealer_id' => $dealer->id]);
    foreach ([$supervisor, $sales] as $user) {
        TeamMembership::create(['team_id' => $team->id, 'user_id' => $user->id, 'role' => $user->role, 'started_at' => now()]);
    }
    $customer = Customer::factory()->create(['dealer_id' => $dealer->id]);
    $customer->assignTo($sales);

    return compact('dealer', 'team', 'supervisor', 'sales', 'customer');
}

/** @param list<array{0: string, 1: string, 2?: array<string, mixed>}> $history */
function achievementDeal(array $f, string $current, array $history): DealTransaction
{
    $deal = DealTransaction::create(['dealer_id' => $f['dealer']->id, 'team_id' => $f['team']->id, 'customer_id' => $f['customer']->id,
        'sales_id' => $f['sales']->id, 'vehicle_model' => 'Model '.$current, 'source' => 'walk_in', 'current_stage' => $current]);
    foreach ($history as $row) {
        StageHistory::create(['deal_transaction_id' => $deal->id, 'to_stage' => $row[0], 'actor_id' => $f['sales']->id,
            'created_at' => $row[1].' 03:00:00', ...($row[2] ?? [])]);
    }

    return $deal;
}

const ACHIEVEMENT_CHECKLIST = ['po_confirmed' => true, 'dp_confirmed' => true, 'unit_confirmed' => true];

it('counts each deal once per stage it effectively reached in the period', function () {
    $f = achievementFixture();
    achievementDeal($f, 'do', [['lead', '2026-11-02'], ['prospect', '2026-11-03'], ['hot_prospect', '2026-11-04'], ['spk', '2026-11-05'], ['do', '2026-11-06', ACHIEVEMENT_CHECKLIST]]);

    $result = app(StageAchievements::class)->bySales($f['supervisor'], new ReportingPeriod('2026-11'));
    $expected = ['lead' => 1, 'prospect' => 1, 'hot_prospect' => 1, 'spk' => 1, 'do' => 1];

    expect($result['stages'])->toBe(array_keys($expected))
        ->and($result['rows'])->toBe([['id' => $f['sales']->id, 'name' => $f['sales']->name, 'counts' => $expected]])
        ->and($result['totals'])->toBe($expected);
});

it('shows active team Sales with zero counts to their Supervisor', function () {
    $f = achievementFixture();
    $inactive = User::factory()->sales()->create(['dealer_id' => $f['dealer']->id, 'is_active' => false]);
    TeamMembership::create(['team_id' => $f['team']->id, 'user_id' => $inactive->id, 'role' => $inactive->role, 'started_at' => now()]);

    $result = app(StageAchievements::class)->bySales($f['supervisor'], new ReportingPeriod('2026-11'));

    expect(array_column($result['rows'], 'id'))->toBe([$f['sales']->id])
        ->and(array_sum($result['rows'][0]['counts']))->toBe(0);
});

it('scopes rows like the team report', function () {
    $f = achievementFixture();
    $other = achievementFixture();
    $manager = User::factory()->branchManager()->create(['dealer_id' => $f['dealer']->id]);
    $admin = User::factory()->admin()->create(['dealer_id' => $f['dealer']->id]);
    $window = new ReportingPeriod('2026-11');
    $ids = fn (User $actor): array => array_column(app(StageAchievements::class)->bySales($actor, $window)['rows'], 'id');

    expect($ids($other['supervisor']))->toBe([$other['sales']->id])
        ->and($ids($manager))->toBe([$f['sales']->id])
        ->and($ids($admin))->toBe([$f['sales']->id]);
});

it('matches the transaction list for the same filter', function () {
    $f = achievementFixture();
    achievementDeal($f, 'lead', [['lead', '2026-11-02']]);
    achievementDeal($f, 'spk', [['lead', '2026-10-30'], ['spk', '2026-11-05']]);
    achievementDeal($f, 'do', [['lead', '2026-11-02'], ['spk', '2026-11-03'], ['do', '2026-11-30', ACHIEVEMENT_CHECKLIST]]);
    achievementDeal($f, 'do', [['lead', '2026-11-02'], ['do', '2026-11-04', ACHIEVEMENT_CHECKLIST]]);

    $result = app(StageAchievements::class)->bySales($f['supervisor'], new ReportingPeriod('2026-11'));
    $this->actingAs($f['supervisor']);

    foreach ($result['stages'] as $stage) {
        $listed = count($this->get("/transactions?stage=$stage&sales_id={$f['sales']->id}&date_from=2026-11-01&date_to=2026-11-30")
            ->viewData('page')['props']['transactions']['data']);
        expect($result['rows'][0]['counts'][$stage])->toBe($listed, $stage);
    }
    expect(array_sum($result['totals']))->toBeGreaterThan(0);
});

function conversionDeal(array $f, string $createdAtUtc, string $current, array $history): DealTransaction
{
    $deal = achievementDeal($f, $current, $history);
    $deal->forceFill(['created_at' => $createdAtUtc])->save();

    return $deal;
}

it('counts each lead of the cohort up to the furthest stage it ever reached', function (string $current, array $history, array $counts, int $open) {
    $f = achievementFixture();
    conversionDeal($f, '2026-11-02 03:00:00', $current, $history);

    $result = app(StageAchievements::class)->conversionBySales($f['supervisor'], new ReportingPeriod('2026-11'));

    expect(array_values($result['rows'][0]['counts']))->toBe($counts)
        ->and($result['rows'][0]['open'])->toBe($open)
        ->and(array_values($result['totals']))->toBe($counts);
})->with([
    'still a lead' => ['lead', [['lead', '2026-11-02']], [1, 0, 0, 0, 0], 1],
    'DO after the period' => ['do', [['lead', '2026-11-02'], ['prospect', '2026-11-03'], ['hot_prospect', '2026-11-04'], ['spk', '2026-11-05'], ['do', '2026-12-06', ACHIEVEMENT_CHECKLIST]], [1, 1, 1, 1, 1], 0],
    'skipped stages' => ['do', [['lead', '2026-11-02'], ['do', '2026-11-04', ACHIEVEMENT_CHECKLIST]], [1, 1, 1, 1, 1], 0],
    'moved back' => ['prospect', [['lead', '2026-11-02'], ['spk', '2026-11-03'], ['prospect', '2026-11-04']], [1, 1, 1, 1, 0], 1],
    'lost after hot prospect' => ['lost', [['lead', '2026-11-02'], ['hot_prospect', '2026-11-03'], ['lost', '2026-11-04']], [1, 1, 1, 0, 0], 0],
    'no history' => ['hot_prospect', [], [1, 1, 1, 0, 0], 1],
    'DO without a valid DO row' => ['do', [], [1, 1, 1, 1, 0], 0],
]);

it('does not count a cancelled DO as a conversion', function () {
    $f = achievementFixture();
    $deal = conversionDeal($f, '2026-11-02 03:00:00', 'spk', [['lead', '2026-11-02'], ['spk', '2026-11-03'], ['do', '2026-11-04', ACHIEVEMENT_CHECKLIST]]);
    $done = StageHistory::query()->where('deal_transaction_id', $deal->id)->where('to_stage', 'do')->sole();
    StageHistory::create(['deal_transaction_id' => $deal->id, 'from_stage' => 'do', 'to_stage' => 'spk', 'actor_id' => $f['sales']->id,
        'reverses_stage_history_id' => $done->id, 'created_at' => '2026-11-05 03:00:00']);

    $row = app(StageAchievements::class)->conversionBySales($f['supervisor'], new ReportingPeriod('2026-11'))['rows'][0];

    expect($row['counts']['spk'])->toBe(1)->and($row['counts']['do'])->toBe(0)->and($row['open'])->toBe(1);
});

it('puts a lead in the Jakarta month it was created', function () {
    $f = achievementFixture();
    conversionDeal($f, '2026-10-31 17:30:00', 'lead', []); // 1 Nov 00:30 WIB
    conversionDeal($f, '2026-11-30 17:00:00', 'lead', []); // 1 Dec 00:00 WIB

    expect(app(StageAchievements::class)->conversionBySales($f['supervisor'], new ReportingPeriod('2026-11'))['totals']['lead'])->toBe(1);
});

it('scopes conversion rows like the achievement rows', function () {
    $f = achievementFixture();
    $other = achievementFixture();
    conversionDeal($other, '2026-11-02 03:00:00', 'lead', []);
    $service = app(StageAchievements::class);
    $window = new ReportingPeriod('2026-11');

    foreach ([$f['supervisor'], $other['supervisor'], User::factory()->branchManager()->create(['dealer_id' => $f['dealer']->id])] as $actor) {
        expect(array_column($service->conversionBySales($actor, $window)['rows'], 'id'))
            ->toBe(array_column($service->bySales($actor, $window)['rows'], 'id'));
    }
    expect($service->conversionBySales($f['supervisor'], $window)['totals']['lead'])->toBe(0);
});

it('reconciles lead and DO totals with the acquisition analysis', function () {
    $f = achievementFixture();
    conversionDeal($f, '2026-11-02 03:00:00', 'lead', []);
    conversionDeal($f, '2026-11-03 03:00:00', 'do', [['do', '2026-12-04', ACHIEVEMENT_CHECKLIST]]);
    conversionDeal($f, '2026-11-04 03:00:00', 'do', []);

    $totals = app(StageAchievements::class)->conversionBySales($f['supervisor'], new ReportingPeriod('2026-11'))['totals'];
    $sources = collect($this->actingAs($f['supervisor'])->get('/analytics?period=2026-11&mode=acquisition')->viewData('page')['props']['analytics']['sources']);

    expect($totals['lead'])->toBe(3)->toBe($sources->sum('total'))
        ->and($totals['do'])->toBe(1)->toBe($sources->sum('do'));
});
