// Run: playwright-cli run-code --filename tests/Browser/target-reminder.js
// Uses synthetic Inertia documents and real assets. Every mutation is blocked.
// eslint-disable-next-line no-unused-vars -- playwright-cli invokes this function.
async function targetReminder(page) {
    page.setDefaultTimeout(5000);
    const origin = new URL(page.url()).origin;
    const template = await (await page.request.get(`${origin}/login`)).text();
    const bootstrap = /(<script\b[^>]*data-page[^>]*>)([\s\S]*?)(<\/script>)/;
    const initial = JSON.parse(template.match(bootstrap)[2]);
    const errors = [];
    let writes = 0;
    let role = 'supervisor';
    let userId = 'qa-spv-1';
    let rangeError = null;
    let currentMonth = '2026-11';
    page.on('pageerror', (error) => errors.push(error.message));
    const assert = (value, message) => {
        if (!value) throw new Error(message);
    };
    const months = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
    const row = (id, name, target, benchmark = null) => ({
        id,
        name,
        cells: Object.fromEntries(
            months.map((month, index) => [
                month,
                {
                    expected: index !== 0,
                    target_units: index < 2 ? null : target,
                    benchmark_units: index < 2 ? null : benchmark,
                    realization_units: index,
                    achievement_percent: index < 2 ? null : 50,
                    benchmark_achievement_percent:
                        benchmark === null || index < 2 ? null : 40,
                },
            ]),
        ),
        average: { achievement_percent: 46.67, benchmark_achievement_percent: null },
    });
    const teams = Array.from({ length: 12 }, (_, index) => ({
        ...row(`team-${index}`, `Tim Panjang Sekali QA ${index}`, 10, 12),
        is_active: true,
        sales: [row(index * 2 + 1, 'Sales Alpha QA', 5.5)],
    }));
    const fixture = (pathname) => ({
        ...initial,
        component: 'analytics/target-history',
        url: pathname,
        props: {
            ...initial.props,
            auth: {
                user: {
                    public_id: userId,
                    name: 'QA',
                    username: 'qa',
                    email: 'qa@example.test',
                    email_verified_at: null,
                    role,
                    is_active: true,
                },
                impersonator: null,
            },
            errors: rangeError ? { to: rangeError } : {},
            notifications: [],
            notificationsUnreadCount: 0,
            sidebarOpen: true,
            targetReminder:
                role === 'supervisor'
                    ? {
                          today: '2026-11-24',
                          period: '2026-11',
                          teams: [
                              {
                                  id: 'team-0',
                                  name: 'Tim QA',
                                  reason: 'missing_target',
                                  unallocated_count: 0,
                              },
                          ],
                      }
                    : null,
            report: {
                from: '2026-06',
                to: '2026-11',
                currentMonth,
                months,
                averageMonths: ['2026-08', '2026-09', '2026-10'],
                dealer:
                    role === 'branch_manager' ? row('dealer', 'Total dealer', 120) : null,
                unassigned: null,
                teams,
            },
        },
    });
    await page.route('**/*', async (route) => {
        const request = route.request();
        if (request.method() !== 'GET') {
            writes++;
            return route.abort();
        }
        if (request.isNavigationRequest()) {
            const { pathname } = new URL(request.url());
            const json = JSON.stringify(fixture(pathname)).replaceAll('<', '\\u003c');
            return route.fulfill({
                contentType: 'text/html',
                body: template.replace(bootstrap, (_, a, _b, c) => a + json + c),
            });
        }
        return route.fulfill({ response: await route.fetch() });
    });
    const reminder = page.locator('[data-target-reminder]');
    const open = async (path = '/analytics/target-history') => {
        await page.goto(`${origin}${path}`);
        await page.getByRole('heading', { level: 1 }).waitFor();
    };
    const noOverflow = async (label) =>
        assert(
            await page.evaluate(
                () =>
                    document.documentElement.scrollWidth <=
                    document.documentElement.clientWidth,
            ),
            `${label}: page scrolls sideways`,
        );
    try {
        // Desktop: the card stays in the corner and the page keeps working.
        await page.setViewportSize({ width: 1280, height: 800 });
        await open();
        await reminder.waitFor();
        assert(
            (await reminder.innerText()).includes(
                'Target Tim QA bulan ini belum diisi.',
            ),
            'reminder names the team',
        );
        assert(
            !(await reminder.evaluate((node) =>
                node.contains(document.activeElement),
            )),
            'reminder takes no focus',
        );
        const toggle = page.getByRole('button', {
            name: 'Tim Panjang Sekali QA 0',
            exact: true,
        });
        assert(
            (await toggle.getAttribute('aria-expanded')) === 'true',
            'supervisor starts expanded',
        );
        assert(
            await toggle.evaluate(
                (node) => node.scrollHeight <= node.clientHeight + 1,
            ),
            'a long team name fits its toggle',
        );
        await toggle.click();
        assert(
            (await toggle.getAttribute('aria-expanded')) === 'false',
            'page controls work under the reminder',
        );
        const firstRow = page.locator('tbody tr').first().locator('td');
        assert(
            (await firstRow.nth(0).innerText()).trim() === '–',
            'a month that owes no target is not called unfilled',
        );
        assert(
            (await firstRow.nth(1).innerText()).includes('Belum diisi'),
            'a month that owes a target is called unfilled',
        );
        assert(
            (await firstRow.last().innerText()).includes('46,67%'),
            'percentages keep the dashboard precision',
        );
        // Everything can scroll clear of the fixed card.
        await page.evaluate(() =>
            window.scrollTo(0, document.documentElement.scrollHeight),
        );
        const lastRow = await page.locator('tbody tr').last().boundingBox();
        const card = await reminder.boundingBox();
        assert(
            lastRow.y + lastRow.height <= card.y,
            'last row scrolls clear of the reminder',
        );
        await noOverflow('desktop');

        // Trend chart: supervisors have no dealer row, so it opens on the first team.
        const chartTitle = page.locator('#target-trend-title');
        assert(
            (await chartTitle.innerText()) === 'Tim Panjang Sekali QA 0',
            'supervisor chart starts on the first team',
        );
        const chart = page.getByRole('img', { name: /^Tren target/ });
        assert((await chart.locator('[data-month]').count()) === 6, 'one point per month');
        assert(
            (await chart.locator('[data-target]').count()) === 4,
            'months without a target draw no target point',
        );
        assert(
            /Rata-rata\s*30%\s*3 bulan/.test(await chart.locator('[data-average]').textContent()),
            'the average column says how many finished months it covers',
        );
        // Benchmark is off until asked for, and can be hidden again.
        const benchmarkLine = chart.locator('[data-benchmark]');
        assert((await benchmarkLine.count()) === 0, 'benchmark starts hidden');
        await page.getByRole('button', { name: 'Tampilkan benchmark' }).click();
        // Attached, not visible: a flat line has no height.
        await benchmarkLine.waitFor({ state: 'attached' });
        await page.getByRole('button', { name: 'Sembunyikan benchmark' }).click();
        await benchmarkLine.waitFor({ state: 'detached' });
        const focus = page.getByRole('button', {
            name: 'Tampilkan tren Tim Panjang Sekali QA 1 di grafik',
        });
        await focus.click();
        assert(
            (await chartTitle.innerText()) === 'Tim Panjang Sekali QA 1' &&
                (await focus.getAttribute('aria-pressed')) === 'true',
            'a team button moves the chart to that team',
        );
        const focusBox = await focus.boundingBox();
        assert(focusBox.width >= 44 && focusBox.height >= 44, 'chart button is 44px');
        await page.getByRole('button', { name: 'Tampilkan benchmark' }).click();
        await page.evaluate(() => {
            window.pngTexts = [];
            const draw = CanvasRenderingContext2D.prototype.fillText;
            CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
                window.pngTexts.push(text);
                return draw.call(this, text, ...rest);
            };
        });
        for (const format of ['CSV', 'PNG']) {
            await page
                .getByRole('button', { name: 'Unduh Tren target Tim Panjang Sekali QA 1' })
                .click();
            const [download] = await Promise.all([
                page.waitForEvent('download'),
                page.getByRole('menuitem', { name: `Unduh ${format}` }).click(),
            ]);
            assert(
                download.suggestedFilename() ===
                    `riwayat-target-tim-panjang-sekali-qa-1-2026-06_2026-11.${format.toLowerCase()}`,
                `${format} download is named after the row`,
            );
        }

        const pngTexts = await page.evaluate(() => window.pngTexts);
        for (const label of ['Realisasi DO', 'Target', 'Benchmark', 'Bulan berjalan'])
            assert(pngTexts.includes(label), `PNG legend names ${label}`);

        // Dashboard: in the flow even on desktop, so it covers no numbers.
        await open('/dashboard');
        assert(
            (await reminder.evaluate(
                (node) => getComputedStyle(node).position,
            )) === 'static',
            'dashboard reminder is in the flow',
        );
        await noOverflow('dashboard desktop');

        // The page where targets are filled in never shows it.
        await open('/targets/plans');
        assert((await reminder.count()) === 0, 'hidden on the plan page');

        // Phone: in the flow, so nothing is covered.
        await page.setViewportSize({ width: 390, height: 844 });
        await open();
        await reminder.waitFor();
        const phoneChart = page.getByRole('img', { name: /^Tren target/ });
        const chartWidth = async () => (await phoneChart.boundingBox()).width;
        assert((await chartWidth()) >= 720, 'phone chart scrolls at full label size');
        await page.evaluate(() => (document.documentElement.style.fontSize = '19px'));
        assert((await chartWidth()) >= 850, 'chart labels follow the font size setting');
        await page.evaluate(() => (document.documentElement.style.fontSize = ''));
        const phoneCard = await reminder.boundingBox();
        const heading = await page
            .getByRole('heading', { level: 1 })
            .boundingBox();
        assert(
            phoneCard.y + phoneCard.height <= heading.y,
            'phone reminder sits above the content',
        );
        assert(
            (await reminder.evaluate(
                (node) => getComputedStyle(node).position,
            )) === 'static',
            'phone reminder is in the flow',
        );
        await noOverflow('phone');
        for (const control of [
            page.getByRole('button', { name: 'Tutup pengingat target' }),
            page.getByRole('link', { name: 'Isi target' }),
            page.getByRole('button', { name: 'Tampilkan benchmark' }),
        ]) {
            const box = await control.boundingBox();
            assert(box.width >= 44 && box.height >= 44, 'touch target is 44px');
        }

        // Dismissed for the rest of the day, for this user only.
        await page
            .getByRole('button', { name: 'Tutup pengingat target' })
            .click();
        await reminder.waitFor({ state: 'detached' });
        await page.reload();
        await page.getByRole('heading', { level: 1 }).waitFor();
        assert((await reminder.count()) === 0, 'stays dismissed after reload');
        userId = 'qa-spv-2';
        await open();
        await reminder.waitFor();

        // Blocked storage must not break the page.
        await page.addInitScript(() => {
            const get = Storage.prototype.getItem;
            Storage.prototype.getItem = function (key) {
                if (key.startsWith('target-reminder')) throw new Error('blocked');
                return get.call(this, key);
            };
            const set = Storage.prototype.setItem;
            Storage.prototype.setItem = function (key, value) {
                if (key.startsWith('target-reminder')) throw new Error('blocked');
                return set.call(this, key, value);
            };
        });
        await open();
        await page
            .getByRole('button', { name: 'Tutup pengingat target' })
            .click();
        await reminder.waitFor({ state: 'detached' });

        // Branch Manager: report only, teams collapsed.
        role = 'branch_manager';
        userId = 'qa-bm';
        await open();
        assert((await reminder.count()) === 0, 'branch manager gets no reminder');
        assert(
            (await toggle.getAttribute('aria-expanded')) === 'false',
            'branch manager starts collapsed',
        );
        assert(
            (await page.locator('#target-trend-title').innerText()) === 'Total dealer',
            'branch manager chart starts on the dealer',
        );
        assert(
            (await page.getByRole('button', { name: 'Tampilkan benchmark' }).count()) === 0,
            'a row without a benchmark gets no benchmark button',
        );
        await focus.click();
        await page.getByRole('button', { name: 'Kembali ke dealer' }).press('Enter');
        assert(
            await page
                .locator('#target-trend-title')
                .evaluate((node) => node === document.activeElement),
            'focus lands on the chart title when the reset button goes away',
        );
        // A range may run past the current month: those months have a target but no sales yet.
        currentMonth = '2026-09';
        await open();
        const future = page.locator('[data-month="2026-10"]');
        assert(
            /^Okt 26: belum berjalan · target 120Okt 26–$/.test(await future.textContent()) &&
                (await future.locator('[data-target]').count()) === 1,
            'a future month shows its target, not zero sales',
        );
        currentMonth = '2026-11';
        rangeError = 'Rentang maksimal 24 bulan.';
        await open();
        await page
            .getByRole('alert')
            .filter({ hasText: rangeError })
            .waitFor();
        await noOverflow('branch manager phone');

        assert(writes === 0, 'no writes');
        assert(errors.length === 0, `page errors: ${errors.join('; ')}`);
        return 'target-reminder: ok';
    } finally {
        await page.unrouteAll({ behavior: 'ignoreErrors' });
    }
}
