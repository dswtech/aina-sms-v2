// Run: playwright-cli run-code --filename tests/Browser/sales-point-settings.js
// Real UI over the isolated Laravel fixture (g11.* users, password "password"). The one save is rejected by the server.
// eslint-disable-next-line no-unused-vars -- playwright-cli invokes this function.
async function salesPointSettings(page) {
    page.setDefaultTimeout(15000);
    const origin = new URL(page.url()).origin;
    const errors = [];
    const message = 'Kategori pertama paling awal mulai November 2026.';
    page.on('pageerror', (error) => errors.push(error.message));
    const assert = (value, text) => {
        if (!value) throw new Error(text);
    };
    await page.context().clearCookies();
    await page.goto(`${origin}/login`, { waitUntil: 'load' });
    await page.getByLabel('Username').fill('g11.admin');
    await page.locator('input[name="password"]').fill('password');
    await page.locator('[data-test="login-button"]').click();
    await page.waitForURL('**/dashboard');

    await page.goto(`${origin}/dealer-settings/sales-points`);
    // The isolated fixture has no ended evaluation period: the merged list shows its empty state.
    await page.getByText('Kategori Sales', { exact: true }).waitFor();
    await page.getByText('Belum ada rekomendasi.').waitFor();
    // Rows are compact; Ubah opens the form in place.
    await page.getByRole('button', { name: 'Ubah kategori G11 Synthetic Sales' }).click();
    // A first category before November 2026 is refused; the message must land under that Sales only.
    await page.getByLabel('Mulai bulan G11 Synthetic Sales').fill('2020-01');
    await page.getByRole('button', { name: 'Simpan kategori G11 Synthetic Sales' }).click();
    await page.getByText(message).first().waitFor();
    assert((await page.getByText(message).count()) === 1, 'the error shows once, not under every form');
    const row = page.getByRole('listitem').filter({ has: page.getByLabel('Mulai bulan G11 Synthetic Sales') });
    assert((await row.getByText(message).count()) === 1, 'the error shows under the Sales that was saved');
    // Real time has no ended period, so a recommendation is injected into the real page's props; every non-GET is blocked.
    const url = `${origin}/dealer-settings/sales-points`;
    const bootstrap = /(<script\b[^>]*data-page[^>]*>)([\s\S]*?)(<\/script>)/;
    const html = await (await page.request.get(url)).text();
    const initial = JSON.parse(html.match(bootstrap)[2]);
    const target = initial.props.sales.find((sales) => sales.name === 'G11 Synthetic Sales');
    const months = ['2026-06', '2026-07', '2026-08'].map((month) => ({ month, units: 2, points: 70 }));
    initial.props.recommendations = [
        {
            user_id: target.id,
            name: target.name,
            category: 'silver',
            latest_action: { action: 'promote', to: 'gold', reason: '210 poin dalam 3 bulan', period_end: '2026-08' },
            period: { months },
        },
    ];
    // A Sales whose category was changed this month: the row marks it.
    const previous = `${Number(initial.props.currentMonth.slice(0, 4)) - 1}-01`;
    initial.props.sales.push({
        id: 999999,
        name: 'G11 Changed Sales',
        is_active: true,
        current: 'gold',
        history: [
            { id: 999998, category: 'gold', effective_month: initial.props.currentMonth, deletable: false },
            { id: 999997, category: 'silver', effective_month: previous, deletable: false },
        ],
    });
    let writes = 0;
    await page.route('**/*', async (route) => {
        const request = route.request();
        if (request.method() !== 'GET') {
            writes++;
            return route.abort();
        }
        if (request.isNavigationRequest() && new URL(request.url()).pathname === '/dealer-settings/sales-points') {
            const json = JSON.stringify(initial).replaceAll('<', '\\u003c');
            return route.fulfill({ contentType: 'text/html', body: html.replace(bootstrap, (_, a, _b, c) => a + json + c) });
        }
        return route.fallback();
    });
    await page.goto(url);
    // The recommendation sits on the Sales row itself, its form already filled with the proposed category and this month.
    const tetapkan = page.getByRole('button', { name: `Tetapkan Gold untuk ${target.name}` });
    await tetapkan.waitFor();
    assert((await page.locator(`#cat-${target.id}`).inputValue()) === 'gold', 'the form is prefilled with the proposal');
    assert((await page.getByLabel(`Mulai bulan ${target.name}`).inputValue()) === initial.props.currentMonth, 'the form starts this month');
    const changed = page.getByRole('listitem').filter({ hasText: 'G11 Changed Sales' });
    assert((await changed.getByText('Baru diubah').count()) === 1, 'a change made this month is marked');
    assert((await changed.getByText('dari Silver').count()) === 1, 'the mark names the previous category');
    assert((await page.getByRole('listitem').filter({ hasText: target.name }).getByText('Baru diubah').count()) === 0, 'an unchanged Sales is not marked');
    assert((await page.getByText('Perlu keputusan (1)').count()) === 1, 'the Sales is grouped under Perlu keputusan');
    assert((await page.getByRole('button', { name: `Ubah kategori ${target.name}` }).count()) === 0, 'the Sales is not listed twice');
    // Setujui semua asks first; dismissing it writes nothing.
    await page.evaluate(() => {
        window.confirm = (text) => {
            window.__asked = text;
            return false;
        };
    });
    await page.getByRole('button', { name: 'Setujui semua (1)' }).click();
    assert((await page.evaluate(() => window.__asked ?? '')).startsWith('Tetapkan 1 rekomendasi'), 'Setujui semua asks first');
    assert(writes === 0, 'nothing is saved without confirmation');
    assert(errors.length === 0, `page errors: ${errors.join('; ')}`);
    return 'sales-point-settings: ok';
}
