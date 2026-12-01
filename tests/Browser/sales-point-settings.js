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
    // The isolated fixture has no ended evaluation period: the recommendations section shows its empty state.
    await page.getByText('Rekomendasi', { exact: true }).waitFor();
    await page.getByText('Belum ada rekomendasi.').waitFor();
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
    const tetapkan = page.getByRole('button', { name: `Tetapkan Gold untuk ${target.name}` });
    await tetapkan.waitFor();
    const category = page.locator(`#cat-${target.id}`);
    const month = page.getByLabel(`Mulai bulan ${target.name}`);
    await category.selectOption('trainee');
    await month.fill('2020-01');
    await tetapkan.click();
    await page.waitForFunction((id) => document.getElementById(`cat-${id}`)?.value === 'gold', target.id);
    await page.waitForFunction((id) => document.activeElement?.id === `cat-${id}`, target.id);
    assert((await month.inputValue()) === initial.props.currentMonth, 'Tetapkan fills the current month');
    await category.selectOption('silver');
    await month.fill('2020-01');
    await tetapkan.click();
    await page.waitForFunction((id) => document.getElementById(`cat-${id}`)?.value === 'gold', target.id);
    assert((await month.inputValue()) === initial.props.currentMonth, 'a second Tetapkan fills the current month again');
    assert(writes === 0, 'Tetapkan alone must not save');
    assert(errors.length === 0, `page errors: ${errors.join('; ')}`);
    return 'sales-point-settings: ok';
}
