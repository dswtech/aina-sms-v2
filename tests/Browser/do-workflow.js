// Run against the isolated Laravel fixture.
// eslint-disable-next-line no-unused-vars -- playwright-cli invokes this function.
async function doWorkflow(page) {
    // Saving a stage asks for confirmation; this script always agrees.
    await page.context().addInitScript(() => {
        window.confirm = (message) => {
            window.stageConfirmed = message;
            return true;
        };
    });
    const origin = new URL(page.url()).origin;
    if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))
        throw new Error('Expected the isolated G11 server');

    const login = async (username) => {
        await page.context().clearCookies();
        await page.goto(`${origin}/login`);
        await page.getByLabel('Username').fill(username);
        await page.locator('input[name="password"]').fill('password');
        await page.locator('[data-test="login-button"]').click();
        await page.waitForURL('**/dashboard');
    };
    const visit = (scenario) =>
        page.goto(`${origin}/transactions?search=G11%20DO%20${scenario}`);
    const expectStage = (stage) =>
        page
            .getByText(stage, { exact: true })
            .filter({ visible: true })
            .waitFor();
    // Old limits on the first load stand in for a form left open past midnight.
    const staleDates = () =>
        page.route(
            (url) => /^\/transactions\/[^/]+$/.test(url.pathname),
            async (route) => {
                const response = await route.fetch();
                const json = await response.json();
                json.stage_date = { ...json.stage_date, min: '2001-03-01', max: '2001-03-20' };
                await route.fulfill({ response, json });
            },
            { times: 1 },
        );
    const checkDates = async (save) => {
        const field = page.locator('#stage-date');
        const shows = async (text, when) => {
            const shown = (await field.innerText()).trim();
            if (shown !== text) throw new Error(`Date ${when}: ${shown}, expected ${text}`);
        };
        const pick = async () => {
            await field.click();
            await page.locator('[data-slot="popover-content"] button[data-day="2001-03-10"]').click();
        };
        // A date that is no longer today is named, even when the user never picked it.
        await page.evaluate(() => {
            window.agree = window.confirm;
            window.confirm = (message) => ((window.stageConfirmed = message), false);
        });
        await save.click();
        const stale = await page.evaluate(() => window.stageConfirmed);
        if (!stale.includes('dengan tanggal 20 Mar 2001'))
            throw new Error('A past date is saved without being named: ' + stale);
        await page.evaluate(() => (window.confirm = window.agree));
        await pick();
        await pick();
        await shows('10 Mar 2001', 'after picking the same day twice');
        await page.locator('#stage-date ~ [data-slot="date-clear"]').click();
        await shows('20 Mar 2001', 'after clearing');
        await pick();
        // The server refuses it: the limits reload and the reason stays on screen.
        await save.click();
        await page.getByRole('alert').filter({ hasText: 'di luar batas' }).waitFor();
        await page.waitForFunction(
            () => !document.querySelector('#stage-date').textContent.includes('2001'),
            null,
            { timeout: 5000 },
        );
        await page.getByRole('alert').filter({ hasText: 'di luar batas' }).waitFor();
    };
    const recordDo = async (scenario, datesToo = false) => {
        if (datesToo) await staleDates();
        await visit(scenario);
        await expectStage('SPK');
        await page
            .getByRole('button', { name: 'Ubah tahap', exact: true })
            .click();
        const stage = page.getByLabel('Tahap baru');
        await stage.selectOption('do');
        await page.locator('#stage-date').waitFor();
        await page.getByText(/^Paling awal /).waitFor();
        if (await stage.locator('option[value="delivery"]').count())
            throw new Error('Delivery is exposed as an ordinary stage change');
        const save = page.getByRole('button', { name: 'Simpan tahap', exact: true });
        // Ownership is asked only while the transaction has none (a redo after cancel keeps it).
        const ownership = page.locator('#stage-ownership');
        if (await ownership.count()) await ownership.selectOption('first_buyer');
        // The birth date is asked only while the customer has none.
        const birthDate = page.locator('#stage-birth-date');
        if (await birthDate.count()) {
            await birthDate.click();
            const picker = page.locator('[data-slot="popover-content"]');
            await picker.locator('select.rdp-years_dropdown').selectOption('1990');
            await picker.locator('select.rdp-months_dropdown').selectOption('4');
            await picker.locator('button[data-day="1990-05-01"]').click();
        }
        await page.getByRole('checkbox', { name: 'PO', exact: true }).check();
        await page.getByRole('checkbox', { name: 'DP', exact: true }).check();
        if (await save.isEnabled())
            throw new Error('DO can be saved without confirming Unit');
        await page.getByRole('checkbox', { name: 'Unit', exact: true }).check();
        if (datesToo) await checkDates(save);
        await save.click();
        const asked = await page.evaluate(() => window.stageConfirmed);
        if (asked !== 'Ubah tahap dari SPK ke DO? Setelah DO, transaksi terkunci.')
            throw new Error('Unexpected DO confirmation: ' + asked);
        await page
            .getByRole('dialog')
            .getByRole('heading', { name: 'Ubah tahap', exact: true })
            .waitFor({ state: 'hidden' });
        await page.keyboard.press('Escape');
        await page.getByRole('dialog').waitFor({ state: 'hidden' });
        await expectStage('DO');
    };

    await page.setViewportSize({ width: 390, height: 844 });
    await login('g11.spv');
    await recordDo('Ship', true);
    // DO is the final stage: nothing after it, Delivery included.
    if (await page.getByRole('button', { name: /Delivery/ }).count())
        throw new Error('Delivery is still offered after DO');
    await recordDo('Cancel');

    await login('g11.admin');
    await visit('Cancel');
    await page
        .getByRole('button', { name: 'Batalkan DO', exact: true })
        .click();
    const correction = page
        .getByRole('dialog')
        .getByRole('form', { name: 'Batalkan DO' });
    await correction
        .getByRole('textbox', { name: 'Alasan pembatalan' })
        .fill('Koreksi data sintetis.');
    await correction
        .getByRole('button', { name: 'Batalkan DO', exact: true })
        .click();
    await correction.waitFor({ state: 'hidden' });
    await page.reload();
    await expectStage('SPK');
    await visit('Ship');
    await expectStage('DO');
    // A DO recorded this Jakarta month stays reversible for Admin.
    if (
        !(await page
            .getByRole('button', { name: 'Batalkan DO', exact: true })
            .count())
    )
        throw new Error('Same-month DO cannot be cancelled');

    // Admin corrects the recorded DO in place: no change of stage, one reason for the whole form.
    const openDetail = async () => {
        await visit('Ship');
        await page
            .getByRole('button', { name: 'Detail', exact: true })
            .filter({ visible: true })
            .click();
        const dialog = page.getByRole('dialog');
        // The title shows before the detail arrives; its buttons, and a safe change of login, need the loaded detail.
        await dialog.getByRole('region', { name: 'Pergerakan tahap' }).waitFor();
        return dialog;
    };
    const detail = await openDetail();
    await detail.getByRole('button', { name: 'Koreksi DO', exact: true }).click();
    const correct = detail.getByRole('form', { name: 'Koreksi DO' });
    const color = correct.getByLabel('Warna', { exact: true });
    if (!(await color.inputValue()))
        throw new Error('The correction form does not start from the saved data');
    const saveCorrection = correct.getByRole('button', { name: 'Simpan koreksi', exact: true });
    if (await saveCorrection.isEnabled())
        throw new Error('A DO can be corrected without a reason');
    const reason = correct.getByLabel('Alasan *');
    await reason.fill('Koreksi warna sintetis.');
    await saveCorrection.click();
    await correct.getByText('Belum ada data yang diubah.').waitFor();
    if ((await reason.inputValue()) !== 'Koreksi warna sintetis.')
        throw new Error('A rejected correction lost its reason');
    const correctionOverflow = await detail.evaluate(
        (element) => element.scrollWidth - element.clientWidth,
    );
    if (correctionOverflow > 1)
        throw new Error(`Correction form overflows by ${correctionOverflow}px`);
    await color.fill('Putih QA');
    await saveCorrection.click();
    await correct.waitFor({ state: 'hidden' });
    await detail.getByRole('button', { name: 'Detail', exact: true }).click();
    await detail.getByText('· Putih QA').first().waitFor();
    const moves = detail.getByRole('region', { name: 'Pergerakan tahap' });
    await moves.getByText('Koreksi DO', { exact: true }).waitFor();
    await moves.getByText('→ Putih QA').waitFor();
    await detail.getByText('DO', { exact: true }).first().waitFor();

    await login('g11.spv');
    const supervisorView = await openDetail();
    await supervisorView
        .getByRole('button', { name: 'Koreksi DO', exact: true })
        .waitFor();
    if (await supervisorView.getByRole('button', { name: 'Batalkan DO' }).count())
        throw new Error('A Supervisor is offered the DO cancellation');
    await login('g11.admin');

    // Deleting a duplicate, whatever its stage: SPK by Admin on a phone, DO by the Supervisor on desktop.
    const remove = async (scenario) => {
        await visit(scenario);
        await page
            .getByRole('button', { name: 'Detail', exact: true })
            .filter({ visible: true })
            .click();
        const dialog = page.getByRole('dialog');
        await dialog.getByRole('button', { name: 'Hapus', exact: true }).click();
        const form = dialog.getByRole('form', { name: 'Hapus transaksi' });
        const confirm = form.getByRole('button', {
            name: 'Hapus transaksi',
            exact: true,
        });
        if (await confirm.isEnabled())
            throw new Error('A transaction can be deleted without a reason');
        await form
            .getByRole('textbox', { name: 'Alasan penghapusan' })
            .fill('Double input sintetis.');
        const overflow = await dialog.evaluate(
            (element) => element.scrollWidth - element.clientWidth,
        );
        if (overflow > 1)
            throw new Error(`Delete form overflows by ${overflow}px`);
        await confirm.click();
        await dialog.waitFor({ state: 'hidden' });
        await page
            .getByRole('button', { name: 'Detail', exact: true })
            .filter({ visible: true })
            .waitFor({ state: 'hidden' });
        // The row and its button are gone, so focus must land on the page heading.
        await page.waitForFunction(
            () =>
                document.activeElement?.tagName === 'H1' &&
                document.activeElement.textContent === 'Transaksi',
        );
        await page.reload();
        if (await page.getByText(`G11 DO ${scenario}`).count())
            throw new Error('A deleted transaction is still listed');
    };
    await remove('Cancel');
    await page.setViewportSize({ width: 1440, height: 900 });
    await login('g11.spv');
    await remove('Ship');

    return {
        doChecklist: true,
        noDelivery: true,
        cancellation: true,
        correction: true,
        deletion: true,
    };
}
