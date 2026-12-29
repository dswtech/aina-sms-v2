import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contribution, contributionSummary } from '../../resources/js/lib/sales-contribution.ts';

const team = (...sales) => ({
    id: 'a',
    name: 'Tim A',
    is_active: true,
    sales: sales.map(([name, units, target, expected = true], id) => ({ id, name, units, target, expected })),
});
const rounded = (rows, key) => rows.map((row) => row[key] === null ? null : Math.round(row[key]));
const example = team(
    ['Hadi', 0, 2], ['Eko', 2, 2], ['Dewi', 2, 2], ['Budi', 5, 3],
    ['Andi', 6, 6], ['Citra', 3, 3], ['Fajar', 0, 2], ['Gita', 0, 2],
);

test('shares follow the approved example, most DO first', () => {
    const { rows, total, missing } = contribution(example);
    assert.deepEqual(rows.map((row) => row.name), ['Andi', 'Budi', 'Citra', 'Dewi', 'Eko', 'Fajar', 'Gita', 'Hadi']);
    assert.deepEqual(rounded(rows, 'doShare'), [33, 28, 17, 11, 11, 0, 0, 0]);
    assert.deepEqual(rounded(rows, 'targetShare'), [27, 14, 14, 9, 9, 9, 9, 9]);
    assert.equal(total, 18);
    assert.equal(missing, 0);
    assert.equal(contributionSummary(example), 'Andi dan Budi menyumbang 11 dari 18 DO (61%). Porsi target mereka 41%.');
});

test('one missing target hides every target share but not the DO share', () => {
    const data = team(['Andi', 5, 6], ['Budi', 3, null], ['Citra', 2, 2]);
    const { rows, missing } = contribution(data);
    assert.equal(missing, 1);
    assert.deepEqual(rounded(rows, 'targetShare'), [null, null, null]);
    assert.deepEqual(rounded(rows, 'doShare'), [50, 30, 20]);
    assert.equal(contributionSummary(data), 'Andi dan Budi menyumbang 8 dari 10 DO (80%).');
});

test('a former member who owes no target does not make the team incomplete', () => {
    const { rows, missing } = contribution(team(['Andi', 3, 4.5], ['Budi', 1, 1.5], ['Lama', 1, null, false]));
    assert.equal(missing, 0);
    assert.deepEqual(rounded(rows, 'targetShare'), [75, 25, null]);
});

test('zero targets and zero DO have no share', () => {
    const { rows, missing } = contribution(team(['Andi', 0, 0], ['Budi', 0, 0], ['Citra', 0, 0]));
    assert.equal(missing, 0);
    assert.deepEqual(rounded(rows, 'targetShare'), [null, null, null]);
    assert.deepEqual(rounded(rows, 'doShare'), [null, null, null]);
});

test('the summary names a sole contributor and drops the target share on a tie for second', () => {
    assert.equal(contributionSummary(team(['Budi', 0, 3], ['Andi', 5, 3], ['Citra', 0, 3])), 'Semua 5 DO berasal dari Andi.');
    assert.equal(
        contributionSummary(team(['Andi', 4, 2], ['Budi', 2, 2], ['Citra', 2, 6])),
        'Andi dan Budi menyumbang 6 dari 8 DO (75%).',
    );
    assert.equal(contributionSummary(team(['Andi', 4, 2], ['Budi', 2, 2])), null);
    assert.equal(contributionSummary(team(['Andi', 0, 2], ['Budi', 0, 2], ['Citra', 0, 2])), null);
});
