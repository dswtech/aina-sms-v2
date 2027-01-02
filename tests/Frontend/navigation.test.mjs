import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    getNavigation,
    getMobileNavigation,
    isNavigationItemActive,
} from '../../resources/js/lib/navigation.ts';

test('analytics contains source/model and financing children for authorized roles only', () => {
    for (const role of ['admin', 'supervisor', 'branch_manager']) {
        const group = getNavigation(role).find(
            (item) => item.key === 'analytics',
        );
        assert.deepEqual(
            group.children.map((item) => item.title),
            [
                'Sumber & Model',
                'Pembiayaan',
                'Mapping Area',
                'Profil Pembeli',
                'Capaian Sales',
                'Poin Sales',
                ...(role === 'admin' ? [] : ['Riwayat Target']),
            ],
        );
    }
    assert.equal(
        getNavigation('sales').some((item) => item.key === 'analytics'),
        false,
    );
});

test('exactly one analytics child is active despite report filters', () => {
    const group = getNavigation('admin').find(
        (item) => item.key === 'analytics',
    );
    for (const url of [
        '/analytics',
        '/analytics?period=2026-10&mode=achievement',
        '/analytics/financing',
        '/analytics/financing?from=2026-10&to=2026-11&mode=do',
        '/analytics/mapping-area',
        '/analytics/mapping-area?from=2026-10&to=2026-11',
        '/analytics/stage-achievement?from=2026-10&to=2026-11',
        '/analytics/buyer-profile?from=2026-10&to=2026-11&model=Rush',
    ]) {
        assert.equal(isNavigationItemActive(group, url), true);
        const active = [
            '/analytics/financing',
            '/analytics/mapping-area',
            '/analytics/buyer-profile',
            '/analytics/stage-achievement',
        ].findIndex((path) => url.startsWith(path));
        assert.deepEqual(
            group.children.map((item) => isNavigationItemActive(item, url)),
            group.children.map((_, index) => index === active + 1),
        );
    }
    assert.equal(isNavigationItemActive(group, '/customers'), false);
    // Poin Sales lives outside /analytics; the group must stay open on it.
    for (const url of ['/sales-points?month=2026-10', '/sales-points/rules'])
        assert.equal(isNavigationItemActive(group, url), true);
    assert.equal(
        isNavigationItemActive(
            getNavigation('admin')[0],
            '/dashboard?period=2026-10',
        ),
        true,
    );
});

test('target history is a child of analytics for supervisors and branch managers', () => {
    for (const role of ['supervisor', 'branch_manager']) {
        const group = getNavigation(role).find(
            (item) => item.key === 'analytics',
        );
        const url = '/analytics/target-history?from=2026-06&to=2026-11';
        assert.deepEqual(
            group.children
                .filter((item) => isNavigationItemActive(item, url))
                .map((item) => item.href),
            ['/analytics/target-history'],
        );
    }
});

test('mobile more menu keeps nested analytics reachable even with a primary analytics shortcut', () => {
    for (const role of ['admin', 'supervisor', 'branch_manager']) {
        assert.equal(
            getMobileNavigation(role).more.find(
                (item) => item.key === 'analytics',
            ).children.length,
            role === 'admin' ? 6 : 7,
        );
    }
});

test('sales see their own points right after transactions', () => {
    const items = getNavigation('sales');
    const index = items.findIndex((item) => item.key === 'sales-points');
    assert.equal(items[index - 1].key, 'transactions');
    assert.equal(items[index].title, 'Poin Saya');
    assert.equal(items[index].href, '/sales-points');
    assert.equal(
        isNavigationItemActive(items[index], '/sales-points?month=2026-10'),
        true,
    );
});

test('calendar is offered to sales and supervisors only', () => {
    for (const [role, expected] of [
        ['sales', true],
        ['supervisor', true],
        ['branch_manager', false],
        ['admin', false],
    ]) {
        const item = getNavigation(role).find((nav) => nav.key === 'calendar');
        assert.equal(!!item, expected);
        if (expected) {
            assert.equal(item.href, '/kalender');
            assert.equal(
                getMobileNavigation(role).more.some(
                    (nav) => nav.key === 'calendar',
                ),
                true,
            );
        }
    }
});

test('coaching is offered to the roles that may read it and stays active on an open conversation', () => {
    for (const [role, expected] of [
        ['sales', true],
        ['supervisor', true],
        ['branch_manager', false],
        ['admin', true],
    ]) {
        const item = getNavigation(role).find((nav) => nav.key === 'coaching');
        assert.equal(!!item, expected);
        if (expected) {
            for (const [url, active] of [
                ['/coaching?tab=done', true],
                ['/transactions/abc/coaching', true],
                ['/transactions', false],
            ])
                assert.equal(isNavigationItemActive(item, url), active);
        }
    }
});

test('the audit log is offered to admins only, right before notifications', () => {
    for (const role of ['sales', 'supervisor', 'branch_manager'])
        assert.equal(
            getNavigation(role).some((item) => item.key === 'audit-log'),
            false,
        );
    const items = getNavigation('admin');
    const index = items.findIndex((item) => item.key === 'audit-log');
    assert.equal(items[index].title, 'Log Audit');
    assert.equal(items[index].href, '/audit-log');
    assert.equal(items[index + 1].key, 'notifications');
    assert.equal(
        getMobileNavigation('admin').more.some(
            (item) => item.key === 'audit-log',
        ),
        true,
    );
    assert.equal(
        isNavigationItemActive(items[index], '/audit-log?q=hiace&page=2'),
        true,
    );
});
