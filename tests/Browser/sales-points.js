// Run: playwright-cli run-code --filename tests/Browser/sales-points.js
// Uses synthetic Inertia documents and real assets. Every mutation is blocked.
// eslint-disable-next-line no-unused-vars -- playwright-cli invokes this function.
async function salesPoints(page) {
    page.setDefaultTimeout(5000);
    const origin = new URL(page.url()).origin;
    const template = await (await page.request.get(`${origin}/login`)).text();
    const bootstrap = /(<script\b[^>]*data-page[^>]*>)([\s\S]*?)(<\/script>)/;
    const initial = JSON.parse(template.match(bootstrap)[2]);
    const errors = [];
    let writes = 0;
    page.on('pageerror', (error) => errors.push(error.message));
    const assert = (value, message) => {
        if (!value) throw new Error(message);
    };
    const row = (id, name, extra) => ({
        user_id: id,
        name,
        is_active: true,
        category: 'gold',
        category_label: 'Gold',
        units: 0,
        points: 0,
        target: 100,
        percent: 0,
        band: 'below',
        evaluation: null,
        deals: [],
        ...extra,
    });
    const categories = [
        ['trainee', 20, 3, 60, null, 80],
        ['silver', 30, 6, 181, 160, 160],
        ['gold', 45, 6, 271, 225, 225],
        ['platinum', 65, 6, null, 360, 360],
    ].map(
        ([
            category,
            monthly_target,
            evaluation_months,
            promote_minimum,
            stay_minimum,
            extended_minimum,
        ]) => ({
            category,
            label: category[0].toUpperCase() + category.slice(1),
            monthly_target,
            evaluation_months,
            promote_minimum,
            stay_minimum,
            extended_minimum,
        }),
    );
    const rulesProps = {
        month: '2026-11',
        careerStartsOn: '2026-12-01',
        rules: {
            effectiveMonth: '2026-11',
            fleetPoints: 15,
            fleetMinUnits: 3,
            categories,
        },
    };
    let role = 'supervisor';
    const fixture = (pathname) => ({
        ...initial,
        component:
            pathname === '/sales-points/rules'
                ? 'sales-points/rules'
                : 'sales-points/index',
        url: pathname,
        props: {
            ...initial.props,
            ...(pathname === '/sales-points/rules' ? rulesProps : {}),
            auth: {
                user: {
                    public_id: 'qa-spv',
                    name: 'QA',
                    username: 'qa',
                    email: 'qa@example.test',
                    email_verified_at: null,
                    role,
                    is_active: true,
                },
                impersonator: null,
            },
            errors: {},
            notifications: [],
            notificationsUnreadCount: 0,
            sidebarOpen: true,
            targetReminder: null,
            currentMonth: '2026-11',
            report: {
                month: '2026-11',
                careerStartsOn: '2027-01-01',
                countsForCareer: false,
                rows: [
                    row(1, 'Sales Alpha QA', {
                        units: 3,
                        points: 115,
                        percent: 115,
                        band: '110',
                        evaluation: {
                            category: 'gold',
                            period: {
                                start: '2026-10',
                                end: '2027-03',
                                month_index: 2,
                                length: 6,
                                extended: false,
                                status: 'running',
                                points: 62,
                                promote_minimum: 271,
                                stay_minimum: 225,
                                extended_minimum: 225,
                                months: [
                                    { month: '2026-10', units: 1, points: 15 },
                                    { month: '2026-11', units: 3, points: 47 },
                                ],
                            },
                            outcome: null,
                            zero_sales:
                                role === 'sales'
                                    ? {
                                          months: 1,
                                          warning: true,
                                          open_month: '2026-10',
                                      }
                                    : { months: 0, warning: false },
                            latest_action: null,
                        },
                        deals: [
                            {
                                id: 11,
                                vehicle_model: 'Avanza',
                                done_on: '2026-11-03',
                                points: 15,
                                fleet: false,
                            },
                            {
                                id: 12,
                                vehicle_model: 'Hilux',
                                done_on: '2026-11-05',
                                points: 50,
                                fleet: true,
                            },
                            {
                                id: 13,
                                vehicle_model: 'Hilux',
                                done_on: '2026-11-05',
                                points: 50,
                                fleet: true,
                            },
                        ],
                    }),
                    row(2, 'Sales Beta QA', {
                        category: null,
                        category_label: null,
                        target: null,
                        percent: null,
                        band: null,
                    }),
                    row(3, 'Sales Gamma QA', {
                        evaluation: {
                            category: 'gold',
                            period: {
                                start: '2026-11',
                                end: '2027-04',
                                month_index: 1,
                                length: 6,
                                extended: false,
                                status: 'running',
                                points: 0,
                                promote_minimum: 271,
                                stay_minimum: 225,
                                extended_minimum: 225,
                                months: [
                                    { month: '2026-11', units: 0, points: 0 },
                                ],
                            },
                            outcome: null,
                            zero_sales: { months: 1, warning: true },
                            latest_action: null,
                        },
                    }),
                ].slice(0, role === 'sales' ? 1 : undefined),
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
            const json = JSON.stringify(fixture(pathname)).replaceAll(
                '<',
                '\\u003c',
            );
            return route.fulfill({
                contentType: 'text/html',
                body: template.replace(
                    bootstrap,
                    (_, a, _b, c) => a + json + c,
                ),
            });
        }
        return route.fulfill({ response: await route.fetch() });
    });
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
        for (const viewport of [
            { width: 1280, height: 800 },
            { width: 390, height: 844 },
        ]) {
            await page.setViewportSize(viewport);
            await page.goto(`${origin}/sales-points`);
            await page
                .getByRole('heading', { level: 1, name: 'Poin Sales' })
                .waitFor();
            await page.getByLabel('Bulan').waitFor();
            await page.getByText('Belum dihitung untuk karier').waitFor();
            const table = page.getByRole('region', {
                name: 'Tabel poin Sales',
            });
            assert(
                (await table.innerText()).includes('≥ 110%'),
                'band badge shows',
            );
            assert(
                (
                    await table
                        .getByRole('row')
                        .filter({ hasText: 'Sales Beta QA' })
                        .innerText()
                ).includes('Belum ada kategori'),
                'a sales without category says so',
            );
            const alpha = table
                .getByRole('row')
                .filter({ hasText: 'Sales Alpha QA' });
            assert(
                (await alpha.getByText('Gold', { exact: true }).count()) === 1,
                'gold badge shows',
            );
            const evaluation = await alpha.innerText();
            assert(
                evaluation.includes(
                    'Bulan 2/6 · 62 poin · tetap ≥ 225 · naik ≥ 271',
                ),
                'evaluation progress shows',
            );
            assert(
                !evaluation.includes('Perpanjang'),
                'a running period shows no outcome yet',
            );
            const beta = page.getByRole('button', {
                name: 'Rincian Sales Gamma QA',
            });
            await beta.click();
            await page.getByText('Belum ada DO bulan ini').waitFor();
            assert(
                (await page
                    .getByRole('list', {
                        name: 'Poin per bulan Sales Gamma QA',
                    })
                    .getByRole('listitem')
                    .count()) === 1,
                'a sales with evaluation but no DO still shows per-month points',
            );
            await beta.click();
            const toggle = page.getByRole('button', {
                name: 'Rincian Sales Alpha QA',
            });
            assert(
                (await toggle.getAttribute('aria-expanded')) === 'false',
                'rows start collapsed',
            );
            const box = await toggle.boundingBox();
            assert(box.height >= 44, 'row toggle is 44px tall');
            assert(
                (await page
                    .getByRole('button', { name: /Sales Beta QA/ })
                    .count()) === 0,
                'a row without DO or evaluation has no toggle',
            );
            await toggle.click();
            assert(
                (await toggle.getAttribute('aria-expanded')) === 'true',
                'row opens',
            );
            assert(
                (await page
                    .getByRole('list', {
                        name: 'Poin per bulan Sales Alpha QA',
                    })
                    .getByRole('listitem')
                    .count()) === 2,
                'detail lists points per evaluation month',
            );
            assert(
                (await page.getByText('termasuk dari tim lain').count()) === 1,
                'detail notes dealer-wide counting',
            );
            const deals = page.getByRole('list', { name: 'DO Sales Alpha QA' });
            await deals.waitFor();
            assert(
                (await deals.getByRole('listitem').count()) === 3,
                'one line per DO',
            );
            assert(
                (await deals
                    .getByRole('listitem')
                    .filter({ hasText: 'Fleet' })
                    .count()) === 2,
                'fleet DOs carry the Fleet label',
            );
            assert(
                (
                    await deals.getByRole('listitem').first().innerText()
                ).includes('15 poin'),
                'each DO shows its points',
            );
            await noOverflow(`${viewport.width}px`);
            const rulesLink = page.getByRole('link', {
                name: 'Lihat target poin dan aturan karier',
            });
            assert(
                (await rulesLink.getAttribute('href')) ===
                    '/sales-points/rules?month=2026-11',
                'analysis links to the rules of the month',
            );
            await page.goto(`${origin}/sales-points/rules`);
            await page
                .getByRole('heading', { level: 1, name: 'Aturan Poin Sales' })
                .waitFor();
            const targets = page.getByRole('region', {
                name: 'Target poin per masa evaluasi',
            });
            assert(
                (await targets.getByRole('row').count()) === 5,
                'one row per category',
            );
            assert(
                (
                    await targets
                        .getByRole('row')
                        .filter({ hasText: 'Platinum' })
                        .innerText()
                ).includes('360 poin'),
                'evaluation minimum shows',
            );
            const career = page.getByRole('region', { name: 'Aturan karier' });
            assert(
                (await career.getByRole('row').count()) === 5,
                'career rule per category',
            );
            const silver = await career.getByRole('row').nth(2).innerText(); // header, Trainee, Silver
            assert(
                silver.includes('naik ke Gold') &&
                    silver.includes('turun ke Trainee'),
                'silver path shows',
            );
            const general = page.getByRole('region', {
                name: 'Ketentuan umum',
            });
            assert(
                (await general.innerText()).includes('≥ 120%'),
                'bands show',
            );
            assert(
                (await general.innerText()).includes('15 poin per DO'),
                'fleet rule shows',
            );
            assert(
                (await general.innerText()).includes('2 bulan berturut-turut'),
                'no-sales rule shows',
            );
            await noOverflow(`rules ${viewport.width}px`);
        }
        role = 'sales';
        for (const viewport of [
            { width: 1280, height: 800 },
            { width: 390, height: 844 },
        ]) {
            await page.setViewportSize(viewport);
            await page.goto(`${origin}/sales-points`);
            await page
                .getByRole('heading', { level: 1, name: 'Poin Saya' })
                .waitFor();
            assert(
                (await page
                    .getByRole('region', { name: 'Tabel poin Sales' })
                    .count()) === 0,
                'sales sees no table',
            );
            await page
                .getByText(
                    '1 bulan tanpa penjualan, dan Okt 2026 juga belum ada DO. Bila tidak ada DO Okt 2026 yang diinput sampai tanggal 5 = keluar.',
                )
                .waitFor({ timeout: 5000 });
            const meter = page.getByRole('meter', {
                name: 'Capaian target poin',
            });
            assert(
                (await meter.getAttribute('aria-valuetext')) ===
                    '115 dari 100 poin',
                'points meter shows',
            );
            await page.getByText('Kurang 5 poin untuk ≥ 120%').waitFor();
            await page
                .getByRole('meter', { name: 'Progres masa evaluasi' })
                .waitFor();
            assert(
                (await page
                    .getByRole('list', { name: 'Poin per bulan' })
                    .getByRole('listitem')
                    .count()) === 2,
                'per-month points show without a click',
            );
            const deals = page.getByRole('list', { name: 'DO bulan ini' });
            assert(
                (await deals.getByRole('listitem').count()) === 3,
                'DOs show without a click',
            );
            assert(
                (await deals
                    .getByRole('listitem')
                    .filter({ hasText: 'Fleet' })
                    .count()) === 2,
                'fleet DOs carry the Fleet label',
            );
            await noOverflow(`sales ${viewport.width}px`);
        }
        assert(writes === 0, 'no writes');
        assert(errors.length === 0, `page errors: ${errors.join('; ')}`);
        return 'sales-points: ok';
    } finally {
        await page.unrouteAll({ behavior: 'ignoreErrors' });
    }
}
