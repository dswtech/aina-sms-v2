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
            apply_month: '2026-09',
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
    const writes = [];
    await page.route('**/*', async (route) => {
        const request = route.request();
        if (request.method() !== 'GET') {
            writes.push({ path: new URL(request.url()).pathname, body: request.postData() ?? '' });
            return route.abort();
        }
        if (request.isNavigationRequest() && new URL(request.url()).pathname === '/dealer-settings/sales-points') {
            const json = JSON.stringify(initial).replaceAll('<', '\\u003c');
            return route.fulfill({ contentType: 'text/html', body: html.replace(bootstrap, (_, a, _b, c) => a + json + c) });
        }
        return route.fallback();
    });
    await page.goto(url);
    // The recommendation is one line on the Sales row: one button applies it, Ubah opens the full form.
    const tetapkan = page.getByRole('button', { name: `Tetapkan Gold untuk ${target.name}` });
    await tetapkan.waitFor();
    assert((await page.locator(`#cat-${target.id}`).count()) === 0, 'the form stays closed until Ubah');
    assert((await page.getByText('Perlu keputusan (1)').count()) === 1, 'the Sales is grouped under Perlu keputusan');
    assert((await page.getByRole('button', { name: `Ubah kategori ${target.name}` }).count()) === 1, 'the Sales is listed once');
    // While a queue waits, Tidak perlu tindakan is folded.
    const changed = page.getByRole('listitem').filter({ hasText: 'G11 Changed Sales' });
    assert((await changed.count()) === 0, 'Tidak perlu tindakan starts folded');
    assert((await page.getByText(`Tidak perlu tindakan (${initial.props.sales.length - 1})`).count()) === 1, 'the group is titled Tidak perlu tindakan');
    await page.getByRole('button', { name: 'Tampilkan' }).click();
    assert((await changed.getByText('Baru diubah').count()) === 1, 'a change made this month is marked');
    assert((await changed.getByText('dari Silver').count()) === 1, 'the mark names the previous category');
    assert((await page.getByRole('listitem').filter({ hasText: target.name }).getByText('Baru diubah').count()) === 0, 'an unchanged Sales is not marked');
    // The bulk action previews every change and cancelling writes nothing.
    await page.getByRole('button', { name: 'Tetapkan 1 rekomendasi' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    assert((await dialog.getByText(target.name).count()) === 1, 'the preview lists the Sales');
    assert((await dialog.getByText('Gold', { exact: true }).count()) === 1, 'the preview names the new category');
    assert((await dialog.getByText('mulai September 2026').count()) === 1, 'the preview names the month the category starts');
    await dialog.getByRole('button', { name: 'Batal' }).click();
    await dialog.waitFor({ state: 'hidden' });
    assert(writes.length === 0, 'cancelling the preview saves nothing');
    // One click applies the proposal from the month after its period, even when the Admin acts later.
    await tetapkan.click();
    for (let i = 0; i < 50 && writes.length === 0; i++) await page.waitForTimeout(100);
    assert(writes.length === 1 && writes[0].path === '/dealer-settings/sales-categories', 'Tetapkan saves once');
    const body = JSON.parse(writes[0].body);
    assert(body.category === 'gold' && body.effective_month === '2026-09' && body.user_id === target.id, 'Tetapkan sends the proposal from the month after its period');
    assert(errors.length === 0, `page errors: ${errors.join('; ')}`);
    return 'sales-point-settings: ok';
}
