import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    targetTrendCsv,
    targetTrendFilename,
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
