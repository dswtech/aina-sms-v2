import assert from 'node:assert/strict';
import { test } from 'node:test';
import { areaLabel } from '../../resources/js/lib/transaction-labels.ts';
import {
    areaPatch,
    clampPanelWidth,
    canMoveTo,
    combinePages,
    composerKey,
    daysInStageLabel,
    eventDate,
    financingPatch,
    mergeEarlier,
    rupiahValue,
    sourcePatch,
    pulledStages,
    stageChoice,
    stageDirection,
    stageCutoffLabel,
} from '../../resources/js/lib/transaction-detail.ts';

test('panel width keeps 160px on the right and 300px on the left', () => {
    assert.equal(clampPanelWidth(50, 1000), 160);
    assert.equal(clampPanelWidth(400, 1000), 400);
    assert.equal(clampPanelWidth(900, 1000), 700);
});

test('days in stage reads as a sentence and hides for closed stages', () => {
    assert.equal(daysInStageLabel(12), '12 hari di tahap ini');
    assert.equal(daysInStageLabel(0), 'Baru pindah tahap hari ini');
    assert.equal(daysInStageLabel(null), null);
});

test('older pages merge oldest-to-newest without duplicate keys', () => {
    const events = Array.from({ length: 25 }, (_, i) => ({
        key: `k${25 - i}`,
    })); // newest first
    const page1 = events.slice(0, 20);
    const page2 = events.slice(20);
    const shown = mergeEarlier([], page1);
    assert.equal(shown[0].key, 'k6');
    assert.equal(shown.at(-1).key, 'k25');
    const all = mergeEarlier(shown, page2);
    assert.deepEqual(
        all.map((e) => e.key),
        Array.from({ length: 25 }, (_, i) => `k${i + 1}`),
    );
    assert.equal(mergeEarlier(all, page2).length, 25);
});

test('a digital source needs its channel; other sources clear it', () => {
    assert.equal(sourcePatch([]), null);
    assert.equal(sourcePatch(['digital_ad']), null);
    assert.deepEqual(sourcePatch(['digital_ad', 'tiktok']), {
        source: 'digital_ad',
        source_channel: 'tiktok',
    });
    assert.deepEqual(sourcePatch(['walk_in']), {
        source: 'walk_in',
        source_channel: null,
    });
});

test('rupiah accepts whole amounts and leaves anything ambiguous for the server to reject', () => {
    assert.equal(rupiahValue('682000000'), 682_000_000);
    assert.equal(rupiahValue(' Rp 682.000.000 '), 682_000_000);
    assert.equal(rupiahValue('0'), 0);
    for (const bad of ['682 jt', '1.5', '1,5', '-5', '682.00'])
        assert.equal(rupiahValue(bad), bad);
});

test('area is only complete once the district (or the free city) is chosen', () => {
    assert.deepEqual(areaPatch([]), { area: null });
    assert.deepEqual(areaPatch(['']), { area: null });
    assert.equal(areaPatch(['32.17']), null);
    assert.deepEqual(areaPatch(['32.17', '32.17.08']), {
        area: {
            region_code: '32.17',
            district_code: '32.17.08',
            other_city: null,
        },
    });
    assert.equal(areaPatch(['other']), null);
    // Kota Lain is complete without a city name; an empty name submits null.
    for (const blank of ['', '  '])
        assert.deepEqual(areaPatch(['other', blank]), {
            area: { region_code: 'other', district_code: null, other_city: null },
        });
    const kotaLain = { region_code: 'other', district_code: null, region_name: null, district_name: null, other_city: null };
    assert.equal(areaLabel({ area: kotaLain }), 'Kota Lain');
    assert.equal(areaLabel({ area: { ...kotaLain, other_city: 'Garut' } }), 'Garut');
    assert.deepEqual(areaPatch(['other', 'Bandung']), {
        area: {
            region_code: 'other',
            district_code: null,
            other_city: 'Bandung',
        },
    });
});

test('credit financing is only complete once leasing, tenor and insurance are chosen', () => {
    assert.deepEqual(financingPatch(['']), { financing: null });
    assert.deepEqual(financingPatch(['cash']), {
        financing: {
            type: 'cash',
            leasing_id: null,
            other_name: null,
            tenor_months: null,
            insurance_type: null,
        },
    });
    assert.equal(financingPatch(['credit']), null);
    assert.equal(financingPatch(['credit', '5']), null);
    assert.equal(financingPatch(['credit', '5', '36']), null);
    assert.deepEqual(financingPatch(['credit', '5', '36', 'all_risk']), {
        financing: {
            type: 'credit',
            leasing_id: '5',
            other_name: null,
            tenor_months: 36,
            insurance_type: 'all_risk',
        },
    });
    assert.equal(financingPatch(['credit', 'other']), null);
    assert.equal(financingPatch(['credit', 'other', 'Leasing X', '24']), null);
    assert.deepEqual(
        financingPatch(['credit', 'other', 'Leasing X', '24', 'tlo']),
        {
            financing: {
                type: 'credit',
                leasing_id: 'other',
                other_name: 'Leasing X',
                tenor_months: 24,
                insurance_type: 'tlo',
            },
        },
    );
});

test('the composer remounts when switching between edit, reply and new on the same comment', () => {
    assert.equal(composerKey(null, null), 'new');
    assert.equal(composerKey({ id: 5 }, null), 'edit-5');
    assert.equal(composerKey(null, { id: 5 }), 'reply-5');
    assert.notEqual(composerKey({ id: 5 }, null), composerKey(null, { id: 5 }));
});

test('reloading loaded pages rebuilds the list oldest to newest without duplicates', () => {
    const keys = (list) => list.map((e) => e.key);
    const page = (...k) => k.map((key) => ({ key }));
    assert.deepEqual(
        keys(combinePages([page('k25', 'k24', 'k23'), page('k22', 'k21')])),
        ['k21', 'k22', 'k23', 'k24', 'k25'],
    );
    // A comment posted between the two page requests shifts the second page by one.
    assert.deepEqual(
        keys(
            combinePages([
                page('k26', 'k25', 'k24'),
                page('k24', 'k23', 'k22'),
            ]),
        ),
        ['k22', 'k23', 'k24', 'k25', 'k26'],
    );
});

test('a stage list shorter than the transaction history says how much is hidden', () => {
    assert.equal(stageCutoffLabel(3, 3), null);
    assert.equal(stageCutoffLabel(100, 100), null);
    assert.equal(
        stageCutoffLabel(100, 130),
        'Menampilkan 100 perpindahan terbaru dari 130.',
    );
});

test('stage direction is known only between open stages', () => {
    assert.equal(stageDirection('prospect', 'hot_prospect'), 'forward');
    assert.equal(stageDirection('spk', 'lead'), 'backward');
    assert.equal(stageDirection('lead', 'lead'), null);
    assert.equal(stageDirection('prospect', 'lost'), null);
    assert.equal(stageDirection('prospect', 'do'), null);
});

test('a stage moves one step forward, any step back, or to Lost', () => {
    const all = ['lead', 'prospect', 'hot_prospect', 'spk', 'do', 'lost'];
    const from = (stage) => all.filter((to) => canMoveTo(stage, to));
    assert.deepEqual(from('lead'), ['prospect', 'lost']);
    assert.deepEqual(from('prospect'), ['lead', 'hot_prospect', 'lost']);
    assert.deepEqual(from('hot_prospect'), ['lead', 'prospect', 'spk', 'lost']);
    assert.deepEqual(from('spk'), [
        'lead',
        'prospect',
        'hot_prospect',
        'do',
        'lost',
    ]);
    assert.deepEqual(from('do'), []);
    assert.deepEqual(from('lost'), []);
});

test('the chosen stage falls back to the next one once it is no longer offered', () => {
    const offered = ['lead', 'prospect', 'spk', 'lost'];
    assert.equal(stageChoice('lost', 'hot_prospect', offered), 'lost');
    assert.equal(stageChoice('', 'hot_prospect', offered), 'spk');
    assert.equal(stageChoice('spk', 'lead', ['prospect', 'lost']), 'prospect');
    assert.equal(stageChoice('', 'spk', ['lead', 'lost']), '');
    assert.equal(stageChoice('spk', 'do', []), '');
});

test('pulledStages lists each stage once, only when it is after the new SPK date', () => {
    const earlier = [
        { label: 'Lead', date: '2026-12-07' },
        { label: 'Hot Prospect', date: '2026-12-21' },
        { label: 'Hot Prospect', date: '2026-12-29' },
    ];
    assert.deepEqual(pulledStages(earlier, '2026-12-24'), [
        { label: 'Hot Prospect', date: '2026-12-29' },
    ]);
    assert.deepEqual(pulledStages(earlier, '2026-12-29'), []);
});

test('eventDate reads the Jakarta day without a time', () => {
    assert.equal(eventDate('2026-12-22T05:00:00+00:00'), '22 Des 2026');
    assert.equal(eventDate('2026-12-31T17:00:00+00:00'), '1 Jan 2027');
});
