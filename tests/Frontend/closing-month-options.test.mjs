import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closingMonthOptions } from '../../resources/js/lib/transaction-labels.ts';

test('closingMonthOptions returns 3 past months, current month, and 6 future months in Asia/Jakarta', () => {
    const dec = new Date('2026-12-08T06:00:00Z'); // 13:00 WIB
    assert.deepEqual(closingMonthOptions('', dec), [
        '2026-09',
        '2026-10',
        '2026-11',
        '2026-12',
        '2027-01',
        '2027-02',
        '2027-03',
        '2027-04',
        '2027-05',
        '2027-06',
    ]);
});

test('closingMonthOptions can look further ahead', () => {
    const months = closingMonthOptions('', new Date('2026-12-28T05:00:00Z'), 12);
    assert.equal(months.length, 16);
    assert.equal(months.at(-1), '2027-12');
});

test('closingMonthOptions crosses year boundary cleanly and respects Jakarta midnight', () => {
    // 2026-01-31 18:00 UTC is already 2026-02-01 01:00 WIB
    const febJakarta = new Date('2026-01-31T18:00:00Z');
    assert.deepEqual(closingMonthOptions(undefined, febJakarta), [
        '2025-11',
        '2025-12',
        '2026-01',
        '2026-02',
        '2026-03',
        '2026-04',
        '2026-05',
        '2026-06',
        '2026-07',
        '2026-08',
    ]);
});

test('closingMonthOptions ignores missing, deduplicates in-range, and appends out-of-range sorted', () => {
    const dec = new Date('2026-12-08T06:00:00Z');
    assert.equal(closingMonthOptions('missing', dec).includes('missing'), false);
    assert.equal(closingMonthOptions('2026-10', dec).length, 10);
    const withOld = closingMonthOptions('2026-01', dec);
    assert.equal(withOld[0], '2026-01');
    assert.equal(withOld.length, 11);
});
