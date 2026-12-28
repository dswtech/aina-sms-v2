import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conversionRows, lineStyle, mergeLineOrder, percentOf } from '../../resources/js/lib/stage-conversion.ts';

const stages = ['lead', 'prospect', 'hot_prospect', 'spk', 'do'];
const counts = (...n) => Object.fromEntries(stages.map((s, i) => [s, n[i]]));
const row = (id, name, ...n) => ({ id, name, counts: counts(...n), open: 0 });
const report = (rows, totals) => ({ stages, rows, totals: counts(...totals) });

test('percentages keep an empty base apart from zero', () => {
    assert.equal(percentOf(12, 40), 30);
    assert.equal(percentOf(0, 5), 0);
    assert.equal(percentOf(0, 0), null);
});

test('steps use the previous stage and rows sort by lead to DO', () => {
    const rows = conversionRows(report(
        [row(1, 'Zed', 0, 0, 0, 0, 0), row(2, 'Budi', 10, 5, 4, 2, 1), row(3, 'Andi', 40, 32, 20, 14, 12)],
        [50, 37, 24, 16, 13],
    ));
    assert.deepEqual(rows.map((r) => r.name), ['Andi', 'Budi', 'Zed']);
    assert.deepEqual(rows[0].steps.map((s) => s.percent), [80, 62.5, 70, 12 * 100 / 14]);
    assert.equal(rows[0].overall, 30);
    assert.equal(rows[2].overall, null);
    assert.deepEqual(rows[2].steps.map((s) => s.percent), [null, null, null, null]);
});

test('only the largest gap of at least 10 points on at least 5 deals is marked', () => {
    const weak = (own, totals) => conversionRows(report([row(1, 'A', ...own)], totals))[0].weakStage;
    assert.equal(weak([10, 7, 3, 3, 3], [100, 80, 64, 50, 40]), 'hot_prospect');
    assert.equal(weak([10, 7, 7, 7, 7], [100, 80, 64, 50, 40]), 'prospect'); // tepat 10 poin
    assert.equal(weak([100, 71, 71, 71, 71], [1000, 800, 640, 500, 400]), null); // 9 poin
    assert.equal(weak([4, 0, 0, 0, 0], [100, 80, 64, 50, 40]), null);
});

test('few leads are flagged, no leads are not', () => {
    const few = (n) => conversionRows(report([row(1, 'A', n, 0, 0, 0, 0)], [n, 0, 0, 0, 0]))[0].fewLeads;
    assert.deepEqual([0, 1, 4, 5].map(few), [false, true, true, false]);
});

test('line styles stay with their Sales and repeat colours with another pattern', () => {
    assert.deepEqual(mergeLineOrder([7, 9], [3, 9]), [7, 9, 3]);
    assert.equal(lineStyle(8).color, lineStyle(0).color);
    assert.equal(new Set(Array.from({ length: 24 }, (_, i) => JSON.stringify(lineStyle(i)))).size, 24);
});
