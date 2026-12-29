<?php

use App\Services\SalesEvaluation;
use App\Services\SalesPointRules;

/** Consecutive months from $from: points per month, units 1 each unless given. */
function evalMonthly(string $from, array $points, ?array $units = null): array
{
    $months = [];
    foreach ($points as $i => $p) {
        $month = date('Y-m', strtotime($from.'-01 +'.$i.' month'));
        $months[$month] = ['units' => $units[$i] ?? 1, 'points' => $p];
    }

    return $months;
}

function evalSk(): callable
{
    return fn (string $month): array => SalesPointRules::DEFAULT_CATEGORIES;
}

function evalRun(string $category, array $points, string $asOf, string $current, ?array $assignments = null, ?callable $rules = null, ?array $monthly = null): ?array
{
    return SalesEvaluation::evaluate($assignments ?? [['category' => $category, 'effective_month' => '2026-12']],
        $monthly ?? evalMonthly('2026-12', $points), $rules ?? evalSk(), '2026-12', $asOf, $current);
}

it('promotes a trainee at exactly 60', function () {
    $promote = evalRun('trainee', [20, 20, 20], '2027-02', '2027-03');
    $extend = evalRun('trainee', [20, 20, 19], '2027-02', '2027-03');

    expect($promote['outcome'])->toMatchArray(['action' => 'promote', 'to' => 'silver'])
        ->and($promote['period'])->toMatchArray(['start' => '2026-12', 'end' => '2027-02', 'status' => 'ended', 'points' => 60, 'length' => 3])
        ->and($promote['latest_action'])->toMatchArray(['action' => 'promote', 'to' => 'silver', 'period_end' => '2027-02'])
        ->and($extend['outcome'])->toMatchArray(['action' => 'extend', 'to' => null])
        ->and($extend['period'])->toMatchArray(['status' => 'running', 'extended' => true, 'length' => 4, 'end' => '2027-03', 'points' => 59])
        ->and($extend['latest_action'])->toBeNull();
});

it('treats the silver gap as extension', function () {
    expect(evalRun('silver', [25, 25, 25, 25, 25, 25], '2027-05', '2027-06')['outcome']['action'])->toBe('extend')
        ->and(evalRun('silver', [25, 25, 25, 25, 25, 34], '2027-05', '2027-06')['outcome']['action'])->toBe('extend');
});

it('keeps silver from 160 to 180 and promotes from 181', function () {
    expect(evalRun('silver', [30, 30, 25, 25, 25, 25], '2027-05', '2027-06')['outcome'])->toMatchArray(['action' => 'stay', 'to' => null])
        ->and(evalRun('silver', [30, 30, 30, 30, 30, 30], '2027-05', '2027-06')['outcome']['action'])->toBe('stay')
        ->and(evalRun('silver', [30, 30, 30, 30, 30, 31], '2027-05', '2027-06')['outcome'])->toMatchArray(['action' => 'promote', 'to' => 'gold']);
});

it('demotes silver after a failed extension', function () {
    $result = evalRun('silver', [25, 25, 25, 25, 25, 34, 0], '2027-06', '2027-07');

    expect($result['outcome'])->toMatchArray(['action' => 'demote', 'to' => 'trainee'])
        ->and($result['period'])->toMatchArray(['status' => 'ended', 'extended' => true, 'length' => 7, 'month_index' => 7, 'points' => 159])
        ->and($result['latest_action'])->toMatchArray(['action' => 'demote', 'to' => 'trainee', 'period_end' => '2027-06']);
});

it('sends silver out when it was demoted to trainee before', function () {
    $history = [['category' => 'silver', 'effective_month' => '2026-09'], ['category' => 'trainee', 'effective_month' => '2026-10'],
        ['category' => 'silver', 'effective_month' => '2026-12']];

    expect(evalRun('silver', [25, 25, 25, 25, 25, 34, 0], '2027-06', '2027-07', $history)['outcome'])->toMatchArray(['action' => 'out', 'to' => null]);
});

it('only keeps silver after an extension even above the promote line', function () {
    $result = evalRun('silver', [25, 25, 25, 25, 25, 34, 30], '2027-06', '2027-07');

    expect($result['outcome'])->toBe(['action' => 'stay', 'to' => null, 'reason' => '189 poin dalam 7 bulan ≥ 160: tetap Silver'])
        ->and($result['latest_action'])->toBeNull();
});

it('promotes a trainee who reaches 80 in the extension and sends out below', function () {
    $running = evalRun('trainee', [20, 20, 19, 21], '2027-03', '2027-03');

    expect(evalRun('trainee', [20, 20, 19, 21], '2027-03', '2027-04')['outcome'])->toMatchArray(['action' => 'promote', 'to' => 'silver'])
        ->and(evalRun('trainee', [20, 20, 19, 20], '2027-03', '2027-04')['outcome'])->toMatchArray(['action' => 'out', 'to' => null])
        ->and($running['period'])->toMatchArray(['status' => 'extension', 'month_index' => 4, 'length' => 4])
        ->and($running['outcome'])->toBeNull();
});

it('starts the first period at the career start', function () {
    $result = evalRun('trainee', [], '2026-12', '2027-01', [['category' => 'trainee', 'effective_month' => '2026-11']],
        monthly: ['2026-11' => ['units' => 5, 'points' => 100], '2026-12' => ['units' => 1, 'points' => 10]]);

    expect($result['period'])->toMatchArray(['start' => '2026-12', 'end' => '2027-02', 'points' => 10, 'month_index' => 1])
        ->and($result['period']['months'])->toBe([['month' => '2026-12', 'units' => 1, 'points' => 10]]);
});

it('keeps the rule set of the first period month', function () {
    $stricter = SalesPointRules::DEFAULT_CATEGORIES;
    $stricter['silver']['stay_minimum'] = 200;
    $rules = fn (string $month): array => $month >= '2027-02' ? $stricter : SalesPointRules::DEFAULT_CATEGORIES;
    $result = evalRun('silver', [30, 30, 25, 25, 30, 30], '2027-05', '2027-06', rules: $rules);

    expect($result['outcome']['action'])->toBe('stay')
        ->and($result['period'])->toMatchArray(['start' => '2026-12', 'end' => '2027-05', 'stay_minimum' => 160]);
});

it('flags two complete months without a DO', function () {
    $twoZero = evalRun('gold', [0, 0], '2027-01', '2027-02', monthly: evalMonthly('2026-12', [0, 0], [0, 0]));
    $oneZero = evalRun('gold', [0, 0], '2027-01', '2027-02', monthly: evalMonthly('2026-12', [15, 0], [1, 0]));
    $current = evalRun('gold', [0, 0, 0], '2027-02', '2027-02', monthly: evalMonthly('2026-12', [15, 0, 0], [1, 0, 0]));

    expect($twoZero['outcome'])->toBe(['action' => 'out', 'to' => null, 'reason' => '2 bulan berturut-turut tanpa penjualan'])
        ->and($twoZero['zero_sales'])->toBe(['months' => 2, 'warning' => false])
        ->and($twoZero['latest_action'])->toMatchArray(['action' => 'out', 'period_end' => '2027-01'])
        ->and($oneZero['outcome'])->toBeNull()
        ->and($oneZero['zero_sales'])->toBe(['months' => 1, 'warning' => true])
        ->and($current['zero_sales'])->toBe(['months' => 1, 'warning' => true])
        ->and($current['outcome'])->toBeNull()
        ->and(evalRun('trainee', [0, 0], '2027-01', '2027-02', monthly: [])['zero_sales'])->toBe(['months' => 0, 'warning' => false]);
});

it('shows the running period progress', function () {
    $result = evalRun('silver', [30, 20], '2027-01', '2027-02');

    expect($result['period'])->toMatchArray(['status' => 'running', 'month_index' => 2, 'length' => 6, 'extended' => false, 'points' => 50,
        'promote_minimum' => 181, 'stay_minimum' => 160, 'extended_minimum' => 160])
        ->and($result['category'])->toBe('silver')
        ->and($result['outcome'])->toBeNull()
        ->and($result['latest_action'])->toBeNull();
});

it('drops an old recommendation after a new assignment', function () {
    $history = [['category' => 'trainee', 'effective_month' => '2026-12'], ['category' => 'gold', 'effective_month' => '2027-03']];
    $result = evalRun('trainee', [20, 20, 20, 40], '2027-03', '2027-04', $history);

    expect($result['category'])->toBe('gold')
        ->and($result['period']['start'])->toBe('2027-03')
        ->and($result['latest_action'])->toBeNull();
});

it('returns null without a category or rule', function () {
    expect(evalRun('silver', [30], '2026-11', '2026-12', [['category' => 'silver', 'effective_month' => '2026-10']]))->toBeNull()
        ->and(evalRun('silver', [30], '2026-12', '2027-01', []))->toBeNull()
        ->and(evalRun('silver', [30], '2026-12', '2027-01', rules: fn () => null))->toBeNull()
        ->and(evalRun('silver', [30], '2026-12', '2027-01', rules: fn () => ['trainee' => SalesPointRules::DEFAULT_CATEGORIES['trainee']]))->toBeNull();
});

it('returns null for a rule set saved before the evaluation thresholds existed', function () {
    $old = array_map(fn (array $rule): array => ['evaluation_months' => $rule['evaluation_months'], 'evaluation_minimum' => 60],
        SalesPointRules::DEFAULT_CATEGORIES);

    expect(evalRun('trainee', [20, 20, 20], '2027-02', '2027-03', null, fn (string $month): array => $old))->toBeNull();
});

it('reads the open month from the running month: a DO clears the streak, none names the month', function () {
    // As of June while May is still open.
    $run = fn (array $units): ?array => evalRun('gold', [], '2027-06', '2027-05', monthly: evalMonthly('2026-12', array_map(fn (int $u): int => $u * 15, $units), $units));
    $sold = $run([1, 1, 1, 1, 0, 2]);
    $soldAfterTwo = $run([1, 1, 1, 0, 0, 2]);
    $empty = $run([1, 1, 1, 1, 0, 0]);

    expect($sold['zero_sales'])->toBe(['months' => 0, 'warning' => false])
        ->and($soldAfterTwo['outcome'])->toBeNull()
        ->and($soldAfterTwo['latest_action'])->toMatchArray(['action' => 'out', 'period_end' => '2027-04'])
        ->and($empty['zero_sales'])->toBe(['months' => 1, 'warning' => true, 'open_month' => '2027-05'])
        ->and($empty['outcome'])->toBeNull();
});

it('clears the no-sales warning as soon as the running month has a DO', function () {
    $run = fn (string $asOf): ?array => evalRun('gold', [], $asOf, '2027-05', monthly: evalMonthly('2026-12', [15, 15, 15, 15, 0, 30], [1, 1, 1, 1, 0, 2]));

    expect($run('2027-05')['zero_sales'])->toBe(['months' => 0, 'warning' => false])
        // The page of an earlier month keeps what was true then.
        ->and($run('2027-04')['zero_sales'])->toBe(['months' => 1, 'warning' => true]);
});

it('keeps the out recommendation after two empty months when the running month has a DO', function () {
    $result = evalRun('gold', [], '2027-05', '2027-05', monthly: evalMonthly('2026-12', [15, 15, 15, 0, 0, 30], [1, 1, 1, 0, 0, 2]));

    // The Admin still has this recommendation to act on, so the Sales page must show it too.
    expect($result['outcome'])->toMatchArray(['action' => 'out', 'to' => null])
        ->and($result['zero_sales'])->toBe(['months' => 2, 'warning' => false])
        ->and($result['latest_action']['action'])->toBe('out');
});
