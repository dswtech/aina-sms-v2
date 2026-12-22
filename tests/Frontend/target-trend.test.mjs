import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    rangeAverage,
    smoothSegments,
    targetTrendCsv,
    targetTrendFilename,
    trendPercent,
} from '../../resources/js/lib/target-trend.ts';

const cell = (overrides) => ({
    expected: true,
    target_units: 10,
    benchmark_units: null,
    realization_units: 8,
    achievement_percent: 80,
    benchmark_achievement_percent: null,
    ...overrides,
});

test('trend csv marks the running month, unfilled targets and months with no target owed', () => {
    const csv = targetTrendCsv({
        name: '=Tim Alpha',
        months: ['2026-09', '2026-10', '2026-11', '2026-12'],
        currentMonth: '2026-12',
        cells: {
            '2026-09': cell({ expected: false, target_units: null, achievement_percent: null, realization_units: 2 }),
            '2026-10': cell({ target_units: null, achievement_percent: null }),
            '2026-11': cell({ benchmark_units: 12.5, benchmark_achievement_percent: 64 }),
            '2026-12': cell({ realization_units: 3, achievement_percent: 30 }),
        },
    });
    const lines = csv.replace(/^﻿/, '').trim().split('\r\n');
    assert.equal(
        lines[0],
        '"nama";"bulan";"realisasi_do";"target";"pencapaian_persen";"benchmark";"pencapaian_benchmark_persen";"keterangan"',
    );
    assert.equal(lines[1], `"'=Tim Alpha";"2026-09";"2";"";"";"";"";"tidak ada target"`);
    assert.equal(lines[2], `"'=Tim Alpha";"2026-10";"8";"";"";"";"";"belum diisi"`);
    assert.equal(lines[3], `"'=Tim Alpha";"2026-11";"8";"10";"80";"12,5";"64";""`);
    assert.equal(lines[4], `"'=Tim Alpha";"2026-12";"3";"10";"30";"";"";"berjalan"`);
});

test('trend filename names the row and the range', () => {
    assert.equal(
        targetTrendFilename('Tim Alpha / Bravo', '2026-06', '2026-11', 'png'),
        'riwayat-target-tim-alpha-bravo-2026-06_2026-11.png',
    );
});

test('percent rounds down, so 100% always means the target was reached', () => {
    assert.equal(trendPercent((55 / 55.02) * 100), '99,9%');
    assert.equal(trendPercent(100), '100%');
    // 0.29 * 100 is 28.999999999999996 in floating point.
    assert.equal(trendPercent(0.29 * 100), '29%');
    assert.equal(trendPercent(98.25), '98,2%');
});

const trend = (pairs, currentMonth) => {
    const months = pairs.map((_, i) => `2026-${String(i + 1).padStart(2, '0')}`);
    return {
        name: 'Tim',
        months,
        currentMonth,
        cells: Object.fromEntries(
            pairs.map(([realization_units, target_units], i) => [
                months[i],
                cell({ realization_units, target_units }),
            ]),
        ),
    };
};

test('range average divides totals over finished months only', () => {
    const average = rangeAverage(
        trend(
            [[56, 57], [55, 53], [45, 50], [62, 59], [59, 54], [55, 53], [57, 57], [63, 58], [5, 60]],
            '2026-09',
        ),
    );
    assert.equal(average.months, 8);
    assert.equal(average.realization, 56.5);
    assert.equal(average.target, 55.125);
    assert.equal(Math.round(average.percent), 102);
});

test('range average skips months without a target and is null when none is left', () => {
    assert.deepEqual(rangeAverage(trend([[9, null], [4, 0], [5, 10], [1, 10]], '2026-04')), {
        months: 1,
        realization: 5,
        target: 10,
        percent: 50,
    });
    assert.equal(rangeAverage(trend([[9, null], [1, 10]], '2026-02')), null);
});

test('smooth segments start flat at peaks and never leave the range of their two points', () => {
    const points = [[0, 50], [10, 50], [20, 10], [30, 90], [40, 80], [50, 0]];
    const segments = smoothSegments(points);
    assert.equal(segments.length, points.length - 1);
    segments.forEach((segment, i) => {
        const [, y1, , y2, x, y] = segment.slice(1).split(/[ ,]/).map(Number);
        assert.deepEqual([x, y], points[i + 1]);
        const [low, high] = [points[i][1], y].sort((a, b) => a - b);
        for (const control of [y1, y2])
            assert.ok(control >= low && control <= high, `segment ${i} overshoots`);
    });
    assert.deepEqual(smoothSegments([[0, 1]]), []);
});
