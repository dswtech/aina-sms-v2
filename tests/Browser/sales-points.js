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
    const fixture = (pathname) => ({
        ...initial,
        component: 'sales-points/index',
        url: pathname,
        props: {
            ...initial.props,
            auth: {
                user: {
                    public_id: 'qa-spv',
                    name: 'QA',
                    username: 'qa',
                    email: 'qa@example.test',
                    email_verified_at: null,
                    role: 'supervisor',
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
                                promote_minimum: null,
                                stay_minimum: 160,
                                extended_minimum: 80,
                                months: [
                                    { month: '2026-10', units: 1, points: 15 },
                                    { month: '2026-11', units: 3, points: 47 },
                                ],
                            },
                            outcome: { action: 'extend', to: null, reason: '62 poin dalam 6 bulan < 160: perpanjang 1 bulan' },
                            zero_sales: { months: 0, warning: false },
                            latest_action: null,
                        },
                        deals: [
                            { id: 11, vehicle_model: 'Avanza', done_on: '2026-11-03', points: 15, fleet: false },
                            { id: 12, vehicle_model: 'Hilux', done_on: '2026-11-05', points: 50, fleet: true },
                            { id: 13, vehicle_model: 'Hilux', done_on: '2026-11-05', points: 50, fleet: true },
                        ],
                    }),
                    row(2, 'Sales Beta QA', { category: null, category_label: null, target: null, percent: null, band: null }),
                    row(3, 'Sales Gamma QA', {
                        evaluation: {
                            category: 'gold',
                            period: { start: '2026-11', end: '2027-04', month_index: 1, length: 6, extended: false, status: 'running', points: 0, promote_minimum: null, stay_minimum: 160, extended_minimum: 80, months: [{ month: '2026-11', units: 0, points: 0 }] },
                            outcome: null,
                            zero_sales: { months: 1, warning: true },
                            latest_action: null,
                        },
                    }),
                ],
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
    const noOverflow = async (label) =>
        assert(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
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
            await page.getByRole('heading', { level: 1, name: 'Poin Sales' }).waitFor();
            await page.getByLabel('Bulan').waitFor();
            await page.getByText('Belum dihitung untuk karier').waitFor();
            const table = page.getByRole('region', { name: 'Tabel poin Sales' });
            assert((await table.innerText()).includes('≥ 110%'), 'band badge shows');
            assert(
                (await table.getByRole('row').filter({ hasText: 'Sales Beta QA' }).innerText()).includes(
                    'Belum ada kategori',
                ),
                'a sales without category says so',
            );
            const alpha = table.getByRole('row').filter({ hasText: 'Sales Alpha QA' });
            assert((await alpha.getByText('Gold', { exact: true }).count()) === 1, 'gold badge shows');
            const evaluation = await alpha.innerText();
            assert(evaluation.includes('Bulan 2/6 · 62 poin · tetap ≥ 160'), 'evaluation progress shows');
            assert(evaluation.includes('Perpanjang 1 bulan'), 'evaluation outcome shows');
            const beta = page.getByRole('button', { name: 'Rincian DO Sales Gamma QA' });
            await beta.click();
            await page.getByText('Belum ada DO bulan ini').waitFor();
            assert(
                (await page.getByRole('list', { name: 'Poin per bulan Sales Gamma QA' }).getByRole('listitem').count()) === 1,
                'a sales with evaluation but no DO still shows per-month points',
            );
            await beta.click();
            const toggle = page.getByRole('button', { name: 'Rincian DO Sales Alpha QA' });
            assert((await toggle.getAttribute('aria-expanded')) === 'false', 'rows start collapsed');
            const box = await toggle.boundingBox();
            assert(box.height >= 44, 'row toggle is 44px tall');
            assert(
                (await page.getByRole('button', { name: /Sales Beta QA/ }).count()) === 0,
                'a row without DO or evaluation has no toggle',
            );
            await toggle.click();
            assert((await toggle.getAttribute('aria-expanded')) === 'true', 'row opens');
            assert(
                (await page.getByRole('list', { name: 'Poin per bulan Sales Alpha QA' }).getByRole('listitem').count()) === 2,
                'detail lists points per evaluation month',
            );
            assert((await page.getByText('termasuk dari tim lain').count()) === 1, 'detail notes dealer-wide counting');
            const deals = page.getByRole('list', { name: 'DO Sales Alpha QA' });
            await deals.waitFor();
            assert((await deals.getByRole('listitem').count()) === 3, 'one line per DO');
            assert(
                (await deals.getByRole('listitem').filter({ hasText: 'Fleet' }).count()) === 2,
                'fleet DOs carry the Fleet label',
            );
            assert(
                (await deals.getByRole('listitem').first().innerText()).includes('15 poin'),
                'each DO shows its points',
            );
            await noOverflow(`${viewport.width}px`);
        }
        assert(writes === 0, 'no writes');
        assert(errors.length === 0, `page errors: ${errors.join('; ')}`);
        return 'sales-points: ok';
    } finally {
        await page.unrouteAll({ behavior: 'ignoreErrors' });
    }
}
