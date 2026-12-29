// Run against the isolated Laravel fixture. Pages and roles are real; the report's teams are replaced with a fixed example.
// eslint-disable-next-line no-unused-vars -- playwright-cli invokes this function.
async function salesContribution(page) {
    const origin = new URL(page.url()).origin;
    if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))
        throw new Error('Expected the isolated G11 server');
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const assert = (value, message) => {
        if (!value) throw new Error(message);
    };
    const login = async (username) => {
        await page.context().clearCookies();
        await page.goto(`${origin}/login`);
        await page.getByLabel('Username').fill(username);
        await page.locator('input[name="password"]').fill('password');
        await page.locator('[data-test="login-button"]').click();
        await page.waitForURL('**/dashboard');
    };
    const performance = page.getByRole('tab', { name: 'Target & Kinerja' });
    const contribution = page.getByRole('tab', { name: 'Kontribusi Sales' });
    const month = page.getByLabel('Periode laporan');
    const selected = async (tab, message) => {
        await tab.and(page.locator('[aria-selected="true"]')).waitFor();
        assert(await tab.evaluate((node) => node === document.activeElement), message);
    };

    // Real data. Earlier scripts share this database and may have saved a target or changed the DO count.
    await page.setViewportSize({ width: 1440, height: 900 });
    await login('g11.spv');
    assert((await page.getByRole('tab', { name: 'Kontribusi Sales' }).count()) === 0, 'Beranda should have no tabs');
    await page.goto(`${origin}/targets`);
    await page.getByRole('region', { name: 'Asal forecast' }).waitFor();
    await contribution.click();
    const real = page.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 3, name: 'G11 Synthetic Sales' }) });
    await real.waitFor();
    const figures = await real.locator('dd').allTextContents();
    assert(/^\d+ \/ (Belum ada target|[\d.,]+)$/.test(figures[0]), `Unexpected real figures: ${figures}`);

    const sales = (rows) =>
        rows.map(([name, units, target, expected = true], id) => ({ id: id + 1, name, units, target, expected }));
    const teams = [
        {
            id: 'a', name: 'Tim A', is_active: true,
            sales: sales([['Andi', 6, 6], ['Budi', 5, 3], ['Citra', 3, 3], ['Dewi', 2, 2], ['Eko', 2, 2], ['Fajar', 0, 2], ['Gita', 0, 2], ['Hadi', 0, 2]]),
        },
        {
            id: 'b', name: 'Tim B', is_active: true,
            sales: sales([['Raden Muhammad Kurniawan Adiwijaya Kusumanegara', 4, 4.5], ['Lama', 1, null, false], ['Baru', 0, null]]),
        },
        { id: 'c', name: 'Tim C', is_active: false, sales: sales([['Joko', 0, 3], ['Kiki', 0, 1]]) },
    ];
    await page.route(
        (url) => url.searchParams.get('view') === 'contribution',
        async (route) => {
            const response = await route.fetch();
            const json = await response.json();
            json.props.contribution.teams = teams;
            await route.fulfill({ response, json });
        },
    );

    // Keyboard: focus follows the tab and the month is kept both ways.
    await page.goto(`${origin}/targets?period=2026-10`);
    await performance.focus();
    await page.keyboard.press('ArrowRight');
    await selected(contribution, 'Focus should stay on the opened tab');
    await page.getByText('Andi dan Budi menyumbang 11 dari 18 DO (61%). Porsi target mereka 41%.').waitFor();
    assert((await month.inputValue()) === '2026-10', 'Month should survive the tab switch');
    await month.fill('2026-11');
    await page.getByRole('button', { name: 'Tampilkan', exact: true }).click();
    await page.waitForURL((url) => url.searchParams.get('period') === '2026-11');
    await contribution.and(page.locator('[aria-selected="true"]')).waitFor();
    assert(new URL(page.url()).searchParams.get('view') === 'contribution', 'Tab should survive the month change');

    const cardA = page.getByRole('region', { name: 'Tim A' });
    const names = await cardA.getByRole('heading', { level: 3 }).allTextContents();
    assert(names.join() === 'Andi,Budi,Citra,Dewi,Eko,Fajar,Gita,Hadi', `Unexpected order: ${names}`);
    const cells = async (card, name) =>
        (await card.getByRole('listitem').filter({ hasText: name }).locator('dd').allTextContents()).join(' | ');
    assert((await cells(cardA, 'Budi')) === '5 / 3 | 28% | 14%', 'Budi has wrong figures');
    const cardB = page.getByRole('region', { name: 'Tim B' });
    assert((await cells(cardB, 'Raden')) === '4 / 4,5 | 80% | –', 'An incomplete team should hide target shares');
    assert((await cells(cardB, 'Lama')) === '1 / Tidak ada target | 20% | –', 'A former member owes no target');
    await cardB.getByText('Porsi target belum lengkap: 1 Sales belum punya target.').waitFor();
    const cardC = page.getByRole('region', { name: 'Tim C' });
    await cardC.getByText('Belum ada DO bulan ini').waitFor();
    assert((await cells(cardC, 'Joko')) === '0 / 3 | – | 75%', 'A team without DO keeps its target shares');

    for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme });
        for (const width of [390, 1024, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
            assert(!overflow, `Contribution tab scrolls sideways at ${width}px`);
        }
    }

    await contribution.focus();
    await page.keyboard.press('Home');
    await selected(performance, 'Focus should return to the first tab');
    await page.getByRole('heading', { name: 'Target dan kinerja tim' }).waitFor();
    assert((await month.inputValue()) === '2026-11', 'Month should survive the way back');

    // Branch Manager: same tab on Kinerja Tim.
    await login('g11.bm');
    await page.goto(`${origin}/team-performance`);
    await page.getByRole('heading', { level: 1, name: 'Kinerja Tim' }).waitFor();
    assert((await page.getByRole('heading', { level: 1 }).count()) === 1, 'Kinerja Tim should have one title');
    await contribution.click();
    await page.getByRole('region', { name: 'Tim A' }).waitFor();
    await performance.click();
    await page.getByText('Target cabang').first().waitFor();

    assert(errors.length === 0, errors.join('\n'));
    return { realData: true, keyboard: true, month: true, cards: true, branchManager: true };
}
