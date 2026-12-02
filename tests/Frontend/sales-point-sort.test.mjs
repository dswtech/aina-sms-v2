import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    nextSalesPointSort,
    sortSalesPointRows,
} from '../../resources/js/lib/sales-point-sort.ts';

const rows = [
    {
        user_id: 1,
        name: 'Budi',
        category: 'gold',
        points: 40,
        percent: 90,
        band: 'below',
    },
    {
        user_id: 2,
        name: 'Andi',
        category: null,
        points: 120,
        percent: null,
        band: null,
    },
    {
        user_id: 3,
        name: 'Citra',
        category: 'trainee',
        points: 80,
        percent: 125,
        band: '120',
    },
];
const ids = (sort) => sortSalesPointRows(rows, sort).map((row) => row.user_id);

test('sales point rows sort per column with empty values last', () => {
    assert.deepEqual(ids(null), [1, 2, 3]);
    assert.deepEqual(ids({ key: 'name', dir: 'asc' }), [2, 1, 3]);
    assert.deepEqual(ids({ key: 'points', dir: 'desc' }), [2, 3, 1]);
    assert.deepEqual(ids({ key: 'category', dir: 'asc' }), [3, 1, 2]);
    assert.deepEqual(ids({ key: 'category', dir: 'desc' }), [1, 3, 2]);
    assert.deepEqual(ids({ key: 'percent', dir: 'asc' }), [1, 3, 2]);
    assert.deepEqual(ids({ key: 'band', dir: 'desc' }), [3, 1, 2]);
});

test('first click sorts names A–Z and numbers highest first, next click flips', () => {
    assert.deepEqual(nextSalesPointSort(null, 'name'), {
        key: 'name',
        dir: 'asc',
    });
    assert.deepEqual(nextSalesPointSort(null, 'points'), {
        key: 'points',
        dir: 'desc',
    });
    assert.deepEqual(
        nextSalesPointSort({ key: 'points', dir: 'desc' }, 'points'),
        { key: 'points', dir: 'asc' },
    );
});
