import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupByDay } from '../../resources/js/lib/audit-log.ts';

test('groups entries by Jakarta day and keeps their order', () => {
    const entry = (key, at) => ({ key, at });
    const entries = [
        entry('c', '2027-01-01T17:00:01+00:00'),
        entry('b', '2027-01-01T17:00:00+00:00'),
        entry('a', '2027-01-01T16:59:59+00:00'),
    ];

    assert.deepEqual(groupByDay(entries), [
        { day: '2027-01-02', entries: [entries[0], entries[1]] },
        { day: '2027-01-01', entries: [entries[2]] },
    ]);
    assert.deepEqual(groupByDay([]), []);
});
