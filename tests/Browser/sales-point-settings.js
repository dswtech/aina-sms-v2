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
    // Real time is Dec 2026, so no evaluation period has ended: the recommendations section shows its empty state.
    await page.getByText('Rekomendasi', { exact: true }).waitFor();
    await page.getByText('Belum ada rekomendasi.').waitFor();
    // A first category before November 2026 is refused; the message must land under that Sales only.
    await page.getByLabel('Mulai bulan G11 Synthetic Sales').fill('2020-01');
    await page.getByRole('button', { name: 'Simpan kategori G11 Synthetic Sales' }).click();
    await page.getByText(message).first().waitFor();
    assert((await page.getByText(message).count()) === 1, 'the error shows once, not under every form');
    const row = page.getByRole('listitem').filter({ has: page.getByLabel('Mulai bulan G11 Synthetic Sales') });
    assert((await row.getByText(message).count()) === 1, 'the error shows under the Sales that was saved');
    assert(errors.length === 0, `page errors: ${errors.join('; ')}`);
    return 'sales-point-settings: ok';
}
