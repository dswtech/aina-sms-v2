// Run against the isolated Laravel fixture.
// eslint-disable-next-line no-unused-vars -- playwright-cli invokes this function.
async function transactionStageSave(page) {
    // Records each confirmation and agrees unless the script says otherwise.
    await page.context().addInitScript(() => {
        window.stageConfirm = { agree: true, messages: [] };
        window.confirm = (message) => {
            window.stageConfirm.messages.push(message);
            return window.stageConfirm.agree;
        };
    });
    // Steps the month picker popover to the year holding month (yyyy-MM), then picks it.
    const pickMonth = async (page, trigger, month) => {
        await trigger.click();
        const popover = page.locator('[data-slot="popover-content"]');
        for (let step = 0; step < 50; step++) {
            const button = popover.locator(`button[data-month="${month}"]`);
            if (await button.count()) {
                await button.click();
                return;
            }
            const shown = await popover.locator('button[data-month]').first().getAttribute('data-month');
            await popover
                .getByRole('button', { name: month < shown ? 'Tahun sebelumnya' : 'Tahun berikutnya', exact: true })
                .click();
        }
        throw new Error(`Month picker never showed ${month}`);
    };
    const origin = new URL(page.url()).origin;
    if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))
        throw new Error('Expected the isolated G11 server');

    await page.context().clearCookies();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${origin}/login`);
    await page.getByLabel('Username').fill('g11.spv');
    await page.locator('input[name="password"]').fill('password');
    await page.locator('[data-test="login-button"]').click();
    await page.waitForURL('**/dashboard');
    await page.goto(
        `${origin}/transactions?search=G11%20Report%20Model&date_from=&date_to=`,
    );
    await page
        .getByText('Lead', { exact: true })
        .filter({ visible: true })
        .first()
        .waitFor();
    await page.getByRole('button', { name: 'Ubah tahap', exact: true }).click();

    const title = page
        .getByRole('dialog')
        .getByRole('heading', { name: 'Ubah tahap', exact: true });
    const stage = page.getByLabel('Tahap baru');
    const notes = page.getByLabel('Catatan', { exact: true });
    const save = page.getByRole('button', {
        name: 'Simpan tahap',
        exact: true,
    });
    const patchStage = () =>
        page.waitForResponse(
            (response) =>
                response.request().method() === 'PATCH' &&
                /^\/transactions\/[^/]+\/stage$/.test(
                    new URL(response.url()).pathname,
                ),
        );

    // The closing-month editor sits beside the stage form and saves on its own.
    const [closing] = await Promise.all([
        page.waitForResponse(
            (response) =>
                response.request().method() === 'PATCH' &&
                /^\/transactions\/[^/]+\/closing-month$/.test(
                    new URL(response.url()).pathname,
                ),
        ),
        (async () => {
            await pickMonth(
                page,
                page.getByLabel('Estimasi bulan closing', { exact: true }),
                '2027-01',
            );
            await page
                .getByRole('button', { name: 'Simpan estimasi closing' })
                .click();
        })(),
    ]);
    if (closing.status() >= 400)
        throw new Error('Closing month was not saved: ' + closing.status());

    // Stages advance one at a time, so SPK is offered only from Hot Prospect.
    if (await stage.locator('option[value="spk"]').count())
        throw new Error('SPK is offered from Lead');
    // Declining the confirmation sends nothing and keeps the draft.
    let sent = 0;
    const countStage = (request) => {
        if (request.method() === 'PATCH' && request.url().endsWith('/stage'))
            sent++;
    };
    page.on('request', countStage);
    await notes.fill('G11 batal konfirmasi');
    await page.evaluate(() => (window.stageConfirm.agree = false));
    await save.click();
    const asked = await page.evaluate(() => {
        window.stageConfirm.agree = true;
        return window.stageConfirm.messages;
    });
    if (asked.length !== 1 || asked[0] !== 'Ubah tahap dari Lead ke Prospect?')
        throw new Error('Unexpected stage confirmation: ' + asked);
    await page.waitForTimeout(500);
    if (sent || (await notes.inputValue()) !== 'G11 batal konfirmasi')
        throw new Error('Declining the confirmation saved or lost the draft');
    page.off('request', countStage);
    await notes.fill('');

    const advance = async (next) => {
        if ((await stage.inputValue()) !== next)
            throw new Error('The next stage is not preselected: ' + next);
        const [advanced] = await Promise.all([patchStage(), save.click()]);
        if (![302, 303].includes(advanced.status()))
            throw new Error('Advancing one stage was rejected: ' + next);
        await title.waitFor({ state: 'hidden' });
        await page.reload();
        await page
            .getByRole('button', { name: 'Ubah tahap', exact: true })
            .click();
        await title.waitFor();
    };
    await advance('prospect');
    await advance('hot_prospect');

    // Someone else moves the deal back while this form is open: the skip is
    // rejected, and the form then shows and sends the stage that is allowed.
    const other = await page.context().newPage();
    await other.goto(page.url());
    await other
        .getByRole('button', { name: 'Ubah tahap', exact: true })
        .click();
    await other.getByLabel('Tahap baru').selectOption('lead');
    await other
        .getByLabel('Catatan alasan mundur', { exact: true })
        .fill('G11 mundur dari tab lain');
    await other
        .getByRole('button', { name: 'Simpan tahap', exact: true })
        .click();
    await other
        .getByRole('dialog')
        .getByRole('heading', { name: 'Ubah tahap', exact: true })
        .waitFor({ state: 'hidden' });
    await other.close();
    await page.getByRole('checkbox', { name: 'Konfirmasi booking fee' }).check();
    await Promise.all([patchStage(), save.click()]);
    await page
        .getByText('Tahap harus berurutan. Tahap berikutnya: Prospect.')
        .waitFor();
    await stage
        .locator('option[value="spk"]')
        .waitFor({ state: 'detached', timeout: 10000 });
    if (await page.getByRole('checkbox', { name: 'Konfirmasi booking fee' }).count())
        throw new Error('The form still holds SPK after the stage changed');
    await advance('prospect');
    await advance('hot_prospect');

    await stage.selectOption('spk');
    await notes.fill('G11 stage validation draft');
    const [rejected] = await Promise.all([patchStage(), save.click()]);
    await page
        .getByText('Konfirmasi booking fee diperlukan untuk tahap SPK.')
        .waitFor();
    if (
        (await stage.inputValue()) !== 'spk' ||
        (await notes.inputValue()) !== 'G11 stage validation draft'
    ) {
        throw new Error('Stage validation discarded the draft');
    }
    await page
        .getByText('Hot Prospect', { exact: true })
        .filter({ visible: true })
        .first()
        .waitFor();

    const confirmation = page.getByRole('checkbox', {
        name: 'Konfirmasi booking fee',
    });
    await confirmation.check();
    await page.context().setOffline(true);
    try {
        await save.click();
        await page
            .getByRole('alert')
            .filter({ hasText: 'Koneksi terputus saat menyimpan tahap.' })
            .waitFor();
        if (
            (await stage.inputValue()) !== 'spk' ||
            (await notes.inputValue()) !== 'G11 stage validation draft' ||
            !(await confirmation.isChecked())
        ) {
            throw new Error('Offline save discarded the stage draft');
        }
        await page
            .getByText('Hot Prospect', { exact: true })
            .filter({ visible: true })
            .first()
            .waitFor();
    } finally {
        await page.context().setOffline(false);
    }
    const [saved] = await Promise.all([patchStage(), save.click()]);
    if (
        ![302, 303].includes(saved.status()) ||
        saved.url() !== rejected.url()
    ) {
        throw new Error('Stage retry did not reach the same transaction');
    }
    await title.waitFor({ state: 'hidden' });
    await page.reload();
    await page
        .getByText('SPK', { exact: true })
        .filter({ visible: true })
        .waitFor();

    // Moving back is marked in the list and needs a written reason.
    await page.getByRole('button', { name: 'Ubah tahap', exact: true }).click();
    await title.waitFor();
    const options = await stage
        .locator('option')
        .evaluateAll((items) => items.map((item) => item.textContent));
    if (!options.includes('▼ Lead'))
        throw new Error('Earlier stage is not marked as mundur: ' + options);
    await stage.selectOption('lead');
    await page
        .getByText('Mundur tahap: alasan wajib diisi pada catatan.')
        .waitFor();
    if (!(await save.isDisabled()))
        throw new Error('Moving back saved without a reason');
    await page
        .getByLabel('Catatan alasan mundur', { exact: true })
        .fill('G11 pelanggan menunda');
    const [back] = await Promise.all([patchStage(), save.click()]);
    if (![302, 303].includes(back.status()))
        throw new Error('Moving back with a reason was rejected');
    await title.waitFor({ state: 'hidden' });
    await page.reload();
    await page
        .getByText('Lead', { exact: true })
        .filter({ visible: true })
        .first()
        .waitFor();

    return {
        validated: true,
        offlineDraftPreserved: true,
        persistedAfterReload: true,
    };
}
