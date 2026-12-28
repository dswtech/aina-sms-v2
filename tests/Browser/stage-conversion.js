// Run: playwright-cli run-code --filename tests/Browser/stage-conversion.js
// Uses synthetic Inertia documents and real assets. Every mutation is blocked.
// eslint-disable-next-line no-unused-vars -- playwright-cli invokes this function.
async function stageConversion(page) {
    page.setDefaultTimeout(5000);
    const origin = new URL(page.url()).origin;
    const template = await (await page.request.get(`${origin}/login`)).text();
    const bootstrap = /(<script\b[^>]*data-page[^>]*>)([\s\S]*?)(<\/script>)/;
    const initial = JSON.parse(template.match(bootstrap)[2]);
    const path = '/analytics/stage-achievement';
    const errors = [];
    const requests = [];
    let writes = 0;
    page.on('pageerror', (error) => errors.push(error.message));
    const assert = (value, message) => {
        if (!value) throw new Error(message);
    };
    const stages = ['lead', 'prospect', 'hot_prospect', 'spk', 'do'];
    const row = (id, name, counts, open = 0) => ({
        id,
        name,
        counts: Object.fromEntries(stages.map((s, i) => [s, counts[i]])),
        open,
    });
    const team = [
        row(10, 'Andi', [40, 32, 20, 14, 12], 9),
        row(11, 'Budi', [35, 27, 6, 5, 5], 11),
        row(12, 'Citra', [2, 2, 1, 1, 1]),
        row(13, 'Dewi', [0, 0, 0, 0, 0]),
        row(14, 'Raden Muhammad Kurniawan Adiwijaya Kusumanegara', [20, 15, 10, 8, 6]),
        ...Array.from({ length: 20 }, (_, i) =>
            row(20 + i, `Sales ${String(i + 1).padStart(2, '0')}`, [20 + i, 15, 10, 8, 2 + (i % 7)], 3),
        ),
    ];
    const fixture = (url) => {
        const conversion = url.searchParams.get('view') === 'conversion';
        const to = url.searchParams.get('to') ?? '2026-12';
        const from = url.searchParams.get('from') ?? (conversion ? '2026-10' : '2026-12');
        const rows =
            from === '2026-01'
                ? team.map((r) => row(r.id, r.name, [0, 0, 0, 0, 0]))
                : from === '2026-09'
                  ? [row(1, 'Aan Lama', [10, 8, 6, 4, 3]), ...team]
                  : team;
        const totals = Object.fromEntries(
            stages.map((s) => [s, rows.reduce((sum, r) => sum + r.counts[s], 0)]),
        );
        return {
            ...initial,
            component: 'analytics/stage-achievement',
            url: url.pathname + url.search,
            props: {
                ...initial.props,
                auth: { user: { id: 1, name: 'Supervisor QA', username: 'spv-qa', role: 'supervisor' } },
                errors: {},
                sidebarOpen: true,
                notifications: [],
                notificationsUnreadCount: 0,
                view: conversion ? 'conversion' : 'achievement',
                report: { stages, rows, totals, from, to },
            },
        };
    };
    await page.route('**/*', async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (request.method() !== 'GET') {
            writes++;
            return route.abort();
        }
        if (url.origin !== origin || url.pathname !== path) return route.continue();
        requests.push(url.search);
        const data = fixture(url);
        if (request.headers()['x-inertia'])
            return route.fulfill({
                contentType: 'application/json',
                headers: { 'X-Inertia': 'true' },
                body: JSON.stringify(data),
            });
        return route.fulfill({
            contentType: 'text/html',
            body: template.replace(
                bootstrap,
                (_, a, _b, c) => a + JSON.stringify(data).replaceAll('<', '\\u003c') + c,
            ),
        });
    });
    const lines = page.locator('[data-sales-line]');
    const average = page.locator('[data-average-line]');
    const name = (text) =>
        page
            .getByRole('group', { name: 'Tampilkan garis Sales' })
            .getByRole('button', { name: text, exact: true });
    const tab = (text) => page.getByRole('tab', { name: text });
    const strokes = () =>
        lines.evaluateAll((nodes) =>
            Object.fromEntries(
                nodes.map((n) => [n.dataset.salesLine, `${n.style.stroke}/${n.style.strokeDasharray}`]),
            ),
        );
    const eventually = async (check, message) => {
        for (let i = 0; i < 40; i++) {
            if (await check()) return;
            await page.waitForTimeout(50);
        }
        throw new Error(message);
    };
    const lineCount = (count) =>
        eventually(async () => (await lines.count()) === count, `expected ${count} lines`);
    try {
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.goto(`${origin}${path}`);
        await tab('Konversi').click();
        await lineCount(24);
        assert(requests.at(-1) === '?view=conversion', `tab asks its own default period: ${requests.at(-1)}`);
        assert((await page.getByLabel('Dari bulan').inputValue()) === '2026-10', 'month fields follow the tab');
        assert(await tab('Konversi').evaluate((n) => n === document.activeElement), 'focus stays on the tab');
        await page.keyboard.press('ArrowLeft');
        await page.getByRole('heading', { name: 'Capaian per tahap' }).waitFor();
        assert((await page.getByLabel('Dari bulan').inputValue()) === '2026-12', 'month fields go back');
        await page.keyboard.press('ArrowRight');
        await lineCount(24);
        assert(await tab('Konversi').evaluate((n) => n === document.activeElement), 'arrow keys move focus');
        assert((await average.count()) === 1, 'one average line');
        assert((await page.getByText('Lead dibuat: Oktober 2026 – Desember 2026').count()) === 1, 'summary names the cohort');

        const titles = await page.locator('svg title').allTextContents();
        assert(titles.includes('Andi · DO: 30% (12 dari 40 lead)'), 'points explain themselves');
        const table = page.getByRole('table');
        assert((await table.locator('tbody tr').count()) === 26, 'table lists every Sales and the average');
        const budi = await table.getByRole('row').filter({ hasText: 'Budi' }).innerText();
        assert(budi.includes('Di bawah rata-rata') && budi.includes('14% (5 dari 35)'), `weak stage is named: ${budi}`);
        assert((await table.getByRole('row').filter({ hasText: 'Citra' }).innerText()).includes('Data sedikit'), 'few leads are named');
        assert(!(await table.getByRole('row').filter({ hasText: 'Dewi' }).innerText()).includes('Data sedikit'), 'no leads is not few leads');

        const andi = await table.getByRole('row').filter({ hasText: 'Andi' }).innerText();
        assert(andi.includes('20 dari 32'), `every step shows its counts: ${andi}`);
        assert((await page.getByRole('button', { name: 'Citra Data sedikit' }).count()) === 1, 'the chart names few leads too');

        await name('Budi').click();
        await lineCount(23);
        assert((await name('Budi').getAttribute('aria-pressed')) === 'false', 'toggle reports its state');
        assert((await table.locator('tbody tr').count()) === 26, 'hiding keeps the table');
        await page.mouse.move(0, 0);
        const before = await strokes();
        await page.getByLabel('Dari bulan').fill('2026-09');
        await name('Aan Lama').waitFor();
        await lineCount(24);
        assert(requests.at(-1) === '?view=conversion&from=2026-09&to=2026-12', `period keeps the tab: ${requests.at(-1)}`);
        assert((await name('Budi').getAttribute('aria-pressed')) === 'false', 'hidden Sales stay hidden');
        const after = await strokes();
        for (const id of Object.keys(before)) assert(before[id] === after[id], `line ${id} changed colour`);
        await tab('Capaian').click();
        await page.getByRole('heading', { name: 'Capaian per tahap' }).waitFor();
        assert(requests.at(-1) === '?from=2026-09&to=2026-12', `a picked period travels: ${requests.at(-1)}`);

        await tab('Konversi').click();
        await lineCount(24);
        assert((await name('Budi').getAttribute('aria-pressed')) === 'false', 'hidden Sales survive a tab switch');
        const back = await strokes();
        for (const id of Object.keys(before)) assert(before[id] === back[id], `line ${id} changed colour after a tab switch`);

        await page.goto(`${origin}${path}?view=conversion`);
        await page.getByRole('button', { name: 'Sembunyikan semua' }).click();
        await lineCount(0);
        assert((await average.count()) === 1, 'the average stays');
        assert((await table.locator('tbody tr').count()) === 26, 'the table stays');
        await page.getByRole('button', { name: 'Tampilkan semua' }).click();
        await lineCount(24);

        const guide = page.locator('details').filter({ hasText: 'Cara membaca halaman ini' });
        assert(!(await guide.evaluate((n) => n.open)), 'guide starts closed');
        await page.getByRole('button', { name: 'Cara membaca halaman ini' }).click();
        assert(await guide.evaluate((n) => n.open && n.querySelector('summary') === document.activeElement), 'link opens the guide');
        await page.getByText('Mengapa berbeda dari tab Capaian?').waitFor();

        await page.goto(`${origin}${path}?view=conversion&from=2026-01&to=2026-02`);
        await page.getByText('Belum ada lead pada periode ini.').waitFor();
        assert((await average.count()) === 0, 'no chart without leads');

        for (const width of [375, 1280])
            for (const theme of ['light', 'dark']) {
                await page.setViewportSize({ width, height: 900 });
                await page.evaluate((value) => localStorage.setItem('appearance', value), theme);
                await page.goto(`${origin}${path}?view=conversion`);
                await lineCount(24);
                assert(
                    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
                    `${width}/${theme}: page scrolls sideways`,
                );
                if (width === 1280) assert(await table.evaluate((n) => n.parentElement.scrollWidth <= n.parentElement.clientWidth), 'every column fits at 1280px');
                if (width === 375) assert((await name('Andi').boundingBox()).height >= 44, 'name buttons are 44px tall');
            }
        assert(writes === 0, 'no writes');
        assert(errors.length === 0, `page errors: ${errors.join('; ')}`);
        return 'stage-conversion: ok';
    } finally {
        await page.unrouteAll({ behavior: 'ignoreErrors' });
    }
}
