// Run against the isolated Laravel fixture.
// eslint-disable-next-line no-unused-vars -- playwright-cli invokes this function.
async function auditLog(page) {
    page.setDefaultTimeout(15000);
    const origin = new URL(page.url()).origin;
    if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))
        throw new Error('Expected the isolated G11 server');
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const assert = (value, text) => {
        if (!value) throw new Error(text);
    };
    const login = async (username) => {
        await page.context().clearCookies();
        await page.goto(`${origin}/login`);
        await page.getByLabel('Username').fill(username);
        await page.locator('input[name="password"]').fill('password');
        await page.locator('[data-test="login-button"]').click();
        await page.waitForURL('**/dashboard');
    };
    const overflow = () =>
        page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
    const row = () => page.getByRole('button', { name: /Poin Sales 20 → 22/ });

    await page.setViewportSize({ width: 1440, height: 900 });
    await login('g11.admin');
    await page.getByRole('link', { name: 'Log Audit', exact: true }).click();
    await page.waitForURL('**/audit-log');
    await page.getByRole('heading', { name: 'Log Audit', exact: true }).waitFor();
    await page.getByLabel('Cari', { exact: true }).fill('hiace');
    await page.getByRole('button', { name: 'Terapkan', exact: true }).click();
    await page.waitForURL(/q=hiace/);

    // The keyboard alone opens a row.
    await row().focus();
    await page.keyboard.press('Enter');
    assert((await row().getAttribute('aria-expanded')) === 'true', 'Enter opens the row');
    await page.getByRole('cell', { name: '20', exact: true }).waitFor();
    await page.getByRole('cell', { name: '22', exact: true }).waitFor();
    await page.getByText('1 DO Hiace terkunci di poin selain 22').waitFor();
    for (const colorScheme of ['dark', 'light']) {
        await page.emulateMedia({ colorScheme });
        assert((await overflow()) <= 0, `1440px ${colorScheme} scrolls sideways`);
    }

    await page.getByRole('link', { name: 'Buka transaksi G11 Audit Buyer' }).click();
    await page.getByText('Hanya transaksi G11 Audit Buyer · Hiace.').waitFor();
    await page.goBack();
    await page.waitForURL(/audit-log\?.*q=hiace/);
    await row().waitFor();
    assert((await page.getByLabel('Cari', { exact: true }).inputValue()) === 'hiace', 'Back keeps the filter');

    // A page past the end is an empty state with a way out.
    await page.goto(`${origin}/audit-log?page=99`);
    await page.getByText('Tidak ada perubahan yang cocok dengan filter.').waitFor();
    await page.getByRole('button', { name: 'Reset filter', exact: true }).click();
    // Other scripts share the database, so the newest page may hold none of this script's rows.
    await page.locator('main [data-slot="collapsible-trigger"] time').first().waitFor();

    for (const width of [390, 320]) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(`${origin}/audit-log?q=hiace`);
        await row().waitFor();
        assert(!(await page.getByLabel('Cari', { exact: true }).isVisible()), 'The filter starts folded on mobile');
        assert((await row().boundingBox()).height >= 44, 'The row is at least 44px high');
        await row().click();
        await page.getByText('1 DO Hiace terkunci di poin selain 22').waitFor();
        assert((await overflow()) <= 0, `${width}px scrolls sideways`);
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await login('g11.sales');
    assert((await page.getByRole('link', { name: 'Log Audit' }).count()) === 0, 'Sales sees the menu');
    const response = await page.goto(`${origin}/audit-log`);
    assert(response.status() === 403, 'Sales can open the page');
    assert(errors.length === 0, errors.join('\n'));

    return { ok: true };
}
