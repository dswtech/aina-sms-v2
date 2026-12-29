// Run against the isolated Laravel fixture.
// eslint-disable-next-line no-unused-vars -- playwright-cli invokes this function.
async function correctStageDates(page) {
    await page.context().addInitScript(() => {
        window.confirm = () => true;
    });
    const origin = new URL(page.url()).origin;
    if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))
        throw new Error('Expected the isolated G11 server');

    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
    const first = `${today.slice(0, 8)}01`;
    const login = async (username) => {
        await page.context().clearCookies();
        await page.goto(`${origin}/login`);
        await page.getByLabel('Username').fill(username);
        await page.locator('input[name="password"]').fill('password');
        await page.locator('[data-test="login-button"]').click();
        await page.waitForURL('**/dashboard');
    };
    const open = async () => {
        await page.goto(`${origin}/transactions?search=G11%20Dates`);
        await page
            .getByRole('button', { name: 'Detail', exact: true })
            .filter({ visible: true })
            .click();
        // Not by role: an open date picker is a dialog too.
        const dialog = page.locator('[data-slot="dialog-content"]');
        await dialog.getByRole('region', { name: 'Pergerakan tahap' }).waitFor();
        return dialog;
    };
    const pick = async (id, day) => {
        await page.locator(id).click();
        await page
            .locator(`[data-slot="popover-content"] button[data-day="${day}"]`)
            .click();
        await page.locator('[data-slot="popover-content"]').waitFor({ state: 'hidden' });
    };
    const fits = async (dialog, what) => {
        const overflow = await dialog.evaluate(
            (element) => element.scrollWidth - element.clientWidth,
        );
        if (overflow > 1) throw new Error(`${what} overflows by ${overflow}px`);
    };

    // Admin cannot record DO: nothing is preselected and the form says what to do instead.
    await page.setViewportSize({ width: 390, height: 844 });
    await login('g11.admin');
    let dialog = await open();
    await dialog.getByRole('button', { name: 'Ubah tahap', exact: true }).first().click();
    await dialog.getByText('DO dicatat oleh Sales atau Supervisor.').waitFor();
    if ((await dialog.locator('#stage-to').inputValue()) !== '')
        throw new Error('A move back is preselected for Admin');
    if (await dialog.getByRole('button', { name: 'Simpan tahap' }).isEnabled())
        throw new Error('A stage change can be saved without a stage');
    await fits(dialog, 'Stage form');

    await login('g11.sales');
    dialog = await open();
    if (await dialog.getByRole('button', { name: /^Koreksi/ }).count())
        throw new Error('Sales is offered a correction');

    await login('g11.spv');
    dialog = await open();
    await dialog.getByRole('button', { name: 'Koreksi tanggal SPK', exact: true }).click();
    let form = dialog.getByRole('form', { name: 'Koreksi tanggal SPK' });
    let save = form.getByRole('button', { name: 'Simpan koreksi', exact: true });
    await form.getByLabel('Alasan *').fill('Telat input sintetis.');
    if (await save.isEnabled())
        throw new Error('An unchanged SPK date can be saved');
    // On the first of the month there is no earlier day to move to.
    if (today === first) return { hint: true, skipped: 'first of the month' };
    await pick('#correct-spk-date', first);
    const pulled = form.getByRole('status');
    await pulled.getByText(/^Prospect: /).waitFor();
    await pulled.getByText(/^Hot Prospect: /).waitFor();
    if (await pulled.getByText(/^Lead: /).count())
        throw new Error('A lead older than the SPK date is listed as moved');
    await fits(dialog, 'SPK date form');
    await save.click();
    await form.waitFor({ state: 'hidden' });

    await page.setViewportSize({ width: 1440, height: 900 });
    dialog = await open();
    const moves = dialog.getByRole('region', { name: 'Pergerakan tahap' });
    await moves.getByText('Koreksi tanggal SPK', { exact: true }).waitFor();
    await moves.getByText(/Tanggal SPK: .* → 1 /).waitFor();

    // DO recorded today, then both dates sit in Koreksi DO.
    await dialog.getByRole('button', { name: 'Ubah tahap', exact: true }).first().click();
    if ((await dialog.locator('#stage-to').inputValue()) !== 'do')
        throw new Error('DO is not the next stage for a Supervisor');
    for (const item of ['PO', 'DP', 'Unit'])
        await dialog.getByRole('checkbox', { name: item, exact: true }).check();
    await dialog.getByRole('button', { name: 'Simpan tahap', exact: true }).click();
    await moves.getByText('SPK → DO', { exact: true }).waitFor();
    await dialog.getByRole('button', { name: 'Koreksi DO', exact: true }).click();
    form = dialog.getByRole('form', { name: 'Koreksi DO' });
    save = form.getByRole('button', { name: 'Simpan koreksi', exact: true });
    await pick('#correct-do-date', first);
    // SPK cannot pass the DO date now chosen; through the 5th, days of last month may be open before it.
    await page.locator('#correct-spk-date').click();
    const enabled = await page
        .locator('[data-slot="popover-content"] button[data-day]:enabled')
        .evaluateAll((days) => days.map((day) => day.dataset.day));
    if (enabled.filter((day) => day >= first).join() !== first)
        throw new Error(`SPK may pass the DO date: ${enabled.join()}`);
    await page.keyboard.press('Escape');
    await form.getByLabel('Alasan *').fill('Telat input sintetis.');
    await save.click();
    await form.waitFor({ state: 'hidden' });
    await moves.getByText(/Tanggal DO: .* → 1 /).waitFor();
    await dialog.getByText('DO', { exact: true }).first().waitFor();

    return { hint: true, spkDate: true, doDate: true };
}
