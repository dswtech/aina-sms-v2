// Run against a built local app with playwright-cli run-code --filename.
// Documents and mutations are intercepted; only the real app assets are loaded.
// eslint-disable-next-line no-unused-vars -- playwright-cli invokes this function.
async function accessibility(page) {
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
            const shown = await popover
                .locator('button[data-month]')
                .first()
                .getAttribute('data-month');
            await popover
                .getByRole('button', {
                    name:
                        month < shown ? 'Tahun sebelumnya' : 'Tahun berikutnya',
                    exact: true,
                })
                .click();
        }
        throw new Error(`Month picker never showed ${month}`);
    };
    page.setDefaultTimeout(8000);
    const origin = new URL(page.url()).origin;
    const template = await (await page.request.get(`${origin}/login`)).text();
    const bootstrap = /(<script\b[^>]*data-page[^>]*>)([\s\S]*?)(<\/script>)/;
    const match = template.match(bootstrap);
    if (!match)
        throw new Error('Expected an Inertia document from the local app');
    const initial = JSON.parse(match[2]);
    const user = {
        public_id: 'qa-sales',
        name: 'QA Sales',
        username: 'qa-sales',
        email: 'qa@example.test',
        email_verified_at: '2026-11-01T00:00:00Z',
        role: 'sales',
        is_active: true,
    };
    const customer = {
        public_id: 'qa-customer',
        name: 'Pelanggan QA',
        phone: '+620000000000',
        email: null,
        address: null,
        contact_channel_preference: 'any',
        opt_out: false,
        last_contact_at: null,
        notes: null,
        assigned_sales: {
            public_id: user.public_id,
            name: user.name,
            username: user.username,
        },
        active_deal: {
            id: 1,
            public_id: 'qa-deal',
            vehicle_model: 'Model QA',
            current_stage: 'lead',
            stage_label: 'Lead',
            is_closed: false,
            is_stagnant: false,
            estimated_value: 100000000,
            can_comment: true,
            comments: [
                {
                    id: 1,
                    body: 'Komentar QA',
                    author_name: 'Supervisor QA',
                    created_at: '2026-11-01T00:00:00Z',
                    edited_at: null,
                    can_edit: false,
                    replies: [],
                },
            ],
        },
        next_follow_up: null,
        follow_up_history: [],
        stage_history: Array.from({ length: 15 }, () => ({
            from_stage: null,
            from_stage_label: null,
            to_stage: 'lead',
            to_stage_label: 'Lead',
            notes: 'Riwayat panjang untuk menguji fokus',
            actor_name: 'QA Sales',
            created_at: '2026-11-01T00:00:00Z',
        })),
        recent_activities: [],
    };
    const customerProps = {
        customers: {
            data: [customer],
            current_page: 1,
            last_page: 2,
            total: 2,
            from: 1,
            to: 1,
            links: [
                { url: '/customers?page=1', label: '1', active: true },
                { url: '/customers?page=2', label: '2', active: false },
            ],
        },
        filters: {
            search: '',
            tab: 'all',
            sort: 'updated_at',
            direction: 'desc',
        },
        counts: {
            all: 2,
            follow_up_today: 0,
            uncontacted: 1,
            active: 1,
            purchased: 0,
            inactive: 0,
            repeat_order: 0,
            referral: 0,
        },
        assignableSales: [
            { id: 1, public_id: 'qa-sales-1', name: 'Sales Alpha' },
            { id: 2, public_id: 'qa-sales-2', name: 'Sales Beta' },
        ],
    };
    let fixture;
    let mutationErrors = {};
    let mutations = 0;
    let lastMutation;
    const historyPage = (data) => ({
        data,
        current_page: 1,
        last_page: 1,
        total: data.length,
    });
    const timelineFor = (item) => {
        const events = (item.stage_history ?? []).map((entry, index) => ({
            key: `stage-${index}`,
            kind: 'stage',
            occurred_at: entry.created_at,
            actor_name: entry.actor_name,
            body: entry.notes,
            label: entry.from_stage_label
                ? `${entry.from_stage_label} → ${entry.to_stage_label}`
                : entry.to_stage_label,
        }));
        for (const root of item.active_deal?.comments ?? []) {
            for (const value of [root, ...(root.replies ?? [])]) {
                const comment = {
                    ...value,
                    parent_id: value.id === root.id ? null : root.id,
                    parent_body: value.id === root.id ? null : root.body,
                    parent_author_name:
                        value.id === root.id ? null : root.author_name,
                };
                events.push({
                    key: `comment-${comment.id}`,
                    kind: 'comment',
                    occurred_at: comment.created_at,
                    actor_name: comment.author_name,
                    body: comment.body,
                    label: comment.parent_id === null ? 'Komentar' : 'Balasan',
                    comment,
                });
            }
        }
        for (const [index, activity] of (
            item.recent_activities ?? []
        ).entries()) {
            events.push({
                key: `activity-${index}`,
                kind: 'activity',
                occurred_at: activity.occurred_at,
                actor_name: activity.user_name,
                body: activity.notes,
                label: activity.type_label,
            });
        }
        return historyPage(
            events.sort((a, b) => a.occurred_at.localeCompare(b.occurred_at)),
        );
    };
    // JSON of GET /transactions/{id}, the feed of the shared detail modal.
    const detailFor = (item) => ({
        public_id: item.active_deal.public_id,
        vehicle_model: item.active_deal.vehicle_model,
        source: 'walk_in',
        source_channel: null,
        notes: null,
        current_stage: item.active_deal.current_stage,
        stage_label: item.active_deal.stage_label,
        estimated_value: item.active_deal.estimated_value,
        expected_closing_month: null,
        customer: {
            public_id: item.public_id,
            name: item.name,
            phone: item.phone,
            email: null,
            social_media_account: null,
            address: null,
            gender: null,
            birth_date: null,
            occupation: null,
            contact_channel_preference: item.contact_channel_preference,
            opt_out: false,
            last_contact_at: null,
            assigned_sales: { id: 1, name: user.name },
            next_follow_up: null,
            follow_up_history: [],
            area: {
                region_code: null,
                region_name: null,
                district_code: null,
                district_name: null,
                other_city: null,
            },
        },
        sales: { name: user.name, username: user.username },
        supervisors: [],
        area: {
            region_code: null,
            region_name: null,
            district_code: null,
            district_name: null,
            other_city: null,
        },
        financing: { type: null, leasing_id: null, other_name: null },
        deal_id: item.active_deal.id,
        progress_at: null,
        customer_profile: null,
        can_edit_metadata: true,
        can_delete: false,
        can_edit_customer: true,
        can_assign_customer: false,
        can_update: true,
        can_record_do: false,
        can_cancel_do: false,
        do_event_id: null,
        stage_event_id: null,
        can_comment: true,
        days_in_stage: 1,
        stages: historyPage([]),
        comments: historyPage([]),
    });
    const tick = () =>
        page.evaluate(
            () =>
                new Promise((r) =>
                    requestAnimationFrame(() => requestAnimationFrame(r)),
                ),
        );
    const assert = (ok, message) => {
        if (!ok) throw new Error(message);
    };
    const focus = () =>
        page.evaluate(
            () =>
                document.activeElement.getAttribute('aria-label') ||
                document.activeElement.textContent?.trim(),
        );
    const settle = (locator) =>
        locator.evaluate(async (e) => {
            await Promise.all(e.getAnimations().map((a) => a.finished));
        });
    const contrast = (locator) =>
        locator.evaluate((e) => {
            const context = document.createElement('canvas').getContext('2d');
            const paint = (color) => {
                context.fillStyle = color;
                context.fillRect(0, 0, 1, 1);
            };
            const luminance = (rgb) => {
                const v = rgb
                    .slice(0, 3)
                    .map((c) => c / 255)
                    .map((c) =>
                        c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
                    );
                return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
            };
            paint('#ffffff');
            const ancestors = [];
            for (let n = e; n; n = n.parentElement) ancestors.unshift(n);
            for (const n of ancestors)
                paint(getComputedStyle(n).backgroundColor);
            const background = [...context.getImageData(0, 0, 1, 1).data];
            paint(getComputedStyle(e).color);
            const text = [...context.getImageData(0, 0, 1, 1).data];
            const v = [luminance(text), luminance(background)].sort(
                (a, b) => b - a,
            );
            return (v[0] + 0.05) / (v[1] + 0.05);
        });
    const results = [];
    const checkFilterDisclosure = async (title) => {
        const panel = page.getByRole('region', { name: title, exact: true });
        if (title === 'Filter pelanggan' && page.viewportSize().width < 768) {
            await panel
                .getByRole('button', { name: 'Tampilkan filter', exact: true })
                .click();
        }
        const hide = panel.getByRole('button', {
            name: 'Sembunyikan filter',
            exact: true,
        });
        await hide.waitFor();
        assert(
            (await hide.getAttribute('aria-expanded')) === 'true',
            'Filter should announce expanded state',
        );
        const field = panel.locator('input').first();
        const hasField = (await field.count()) > 0;
        const isMonth =
            hasField && (await field.getAttribute('type')) === 'month';
        const draft = isMonth ? await field.inputValue() : 'Draft filter QA';
        if (hasField && !isMonth) await field.fill(draft);
        const capture =
            title === 'Filter transaksi' &&
            [390, 1440].includes(page.viewportSize().width);
        const theme = await page
            .locator('html')
            .evaluate((element) =>
                element.classList.contains('dark') ? 'dark' : 'light',
            );
        if (capture)
            await page.screenshot({
                path: `.playwright-cli/compact-filter-${page.viewportSize().width}-${theme}-open.png`,
                fullPage: true,
            });
        const beforeUrl = page.url();
        await hide.click();
        const show = panel.getByRole('button', {
            name: 'Tampilkan filter',
            exact: true,
        });
        assert(
            (await show.getAttribute('aria-expanded')) === 'false',
            'Filter must announce collapsed state',
        );
        assert(
            (await panel
                .locator(
                    'input:visible, select:visible, [role="combobox"]:visible',
                )
                .count()) === 0,
            'Collapsed filter must hide its fields',
        );
        assert(
            page.url() === beforeUrl,
            'Collapsing filters must not navigate',
        );
        if (capture)
            await page.screenshot({
                path: `.playwright-cli/compact-filter-${page.viewportSize().width}-${theme}-closed.png`,
                fullPage: true,
            });
        await show.press('Enter');
        if (hasField)
            assert(
                (await field.inputValue()) === draft,
                'Closing filters must preserve unsaved values',
            );
    };
    const checkTableActions = async (expected) => {
        const controls = page
            .locator('td.table-actions button, td.table-actions a')
            .filter({ visible: true });
        assert(
            (await controls.count()) === expected,
            `Expected ${expected} compact table actions`,
        );
        assert(
            await controls.evaluateAll((elements) =>
                elements.every((element) => {
                    const target = element.getBoundingClientRect();
                    const face = getComputedStyle(element, '::before');
                    return (
                        target.width >= 44 &&
                        target.height >= 44 &&
                        Math.abs(parseFloat(face.height) - 32) <= 0.5 &&
                        parseFloat(getComputedStyle(element).fontSize) === 12
                    );
                }),
            ),
            'Table actions need a 32px visual surface and a 44px hit area',
        );
    };
    const test = async (name, run) => {
        try {
            await run();
            results.push({ name, passed: true });
        } catch (error) {
            results.push({
                name,
                passed: false,
                error: error.message,
            });
        }
    };
    const routeHandler = async (route) => {
        const request = route.request();
        if (!['GET', 'HEAD'].includes(request.method())) {
            mutations++;
            lastMutation = {
                url: request.url(),
                method: request.method(),
                data: request.postDataJSON(),
            };
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                headers: { 'X-Inertia': 'true' },
                body: JSON.stringify({
                    ...fixture,
                    props: { ...fixture.props, errors: mutationErrors },
                }),
            });
        } else if (new URL(request.url()).pathname.endsWith('/history')) {
            const customerId = new URL(request.url()).pathname.split('/')[2];
            const item = fixture.props.customers?.data.find(
                (entry) => entry.public_id === customerId,
            );
            if (!item)
                throw new Error(`Missing history fixture for ${customerId}`);
            await route.fulfill({
                contentType: 'application/json',
                body: JSON.stringify({
                    transactions: item.active_deal ? [item.active_deal] : [],
                    selected_transaction: item.active_deal,
                    activities: historyPage(item.recent_activities ?? []),
                    timeline: timelineFor(item),
                }),
            });
        } else if (
            /^\/transactions\/[^/]+$/.test(new URL(request.url()).pathname) &&
            (request.headers().accept ?? '').includes('application/json')
        ) {
            const dealId = new URL(request.url()).pathname.split('/')[2];
            const item =
                fixture.props.customers?.data.find(
                    (entry) => entry.active_deal?.public_id === dealId,
                ) ?? customer;
            await route.fulfill({
                contentType: 'application/json',
                body: JSON.stringify(detailFor(item)),
            });
        } else if (request.isNavigationRequest()) {
            const json = JSON.stringify(fixture).replaceAll('<', '\\u003c');
            await route.fulfill({
                status: 200,
                contentType: 'text/html',
                body: template.replace(
                    bootstrap,
                    (_, start, _old, end) => start + json + end,
                ),
            });
        } else {
            // Fulfilled documents have no network address space in Chromium.
            // Serve real assets through the same route to avoid loopback CORS failures.
            await route.fulfill({ response: await route.fetch() });
        }
    };
    await page.route(`${origin}/**`, async (route) => {
        try {
            await routeHandler(route);
        } catch (error) {
            // A request cancelled by navigation (the modal's feed fetch) is already handled.
            if (!/already handled|closed|disposed/i.test(error.message))
                throw error;
        }
    });
    const load = async (
        component = 'customers/index',
        props = customerProps,
        url = '/customers',
    ) => {
        fixture = {
            ...initial,
            component,
            url,
            props: {
                ...initial.props,
                auth: { user },
                errors: {},
                targetPlans: [],
                sidebarOpen: true,
                notifications: [
                    {
                        id: 'qa-notification',
                        data: {
                            title: 'Notifikasi QA',
                            message: 'Pesan QA',
                            url: '/customers',
                        },
                        created_at: '2026-11-01T00:00:00Z',
                    },
                ],
                notificationsUnreadCount: 1,
                ...props,
            },
        };
        if (component === 'transactions/coaching') {
            const summary = {
                public_id: props.transaction.public_id,
                customer_name: 'Pelanggan QA',
                vehicle_model: props.transaction.vehicle_model,
                sales_name: 'Sales QA',
                stage_label: props.transaction.stage_label,
                financing: { type: 'cash', leasing_id: null, other_name: null },
            };
            Object.assign(fixture.props, {
                timeline: timelineFor({ active_deal: props.transaction }),
                transaction: {
                    ...props.transaction,
                    ...summary,
                    closed: false,
                    last_comment_id: 1,
                    can_close: false,
                },
                conversations: {
                    data: [
                        {
                            ...summary,
                            status: 'sales',
                            author_name: 'Supervisor QA',
                            excerpt: 'Komentar QA',
                            commented_at: '2026-11-01T00:00:00Z',
                        },
                    ],
                    current_page: 1,
                    prev_page_url: null,
                    next_page_url: null,
                },
                counts: { supervisor: 0, sales: 1 },
                tab: 'sales',
                search: '',
            });
        }
        mutationErrors = {};
        await page.goto(origin + url);
        await page.locator('h1').first().waitFor();
        await tick();
        // Current reports keep numeric tables behind explicit disclosures.
        if (
            component === 'dashboard' ||
            component === 'team-performance/index'
        ) {
            for (const name of [
                'Lihat rincian angka tim',
                'Lihat rincian angka Sales',
            ]) {
                const disclosure = page.getByText(name, { exact: true });
                if (await disclosure.count()) await disclosure.click();
            }
        }
    };
    const openMenu = async () => {
        await page
            .getByRole('button', { name: 'Buka kontrol panel pengguna' })
            .press('Enter');
        await settle(page.getByRole('menu'));
    };
    const reach = async (name) => {
        for (let i = 0; i < 25; i++) {
            if ((await focus()) === name) return true;
            await page.keyboard.press('ArrowDown');
            await tick();
        }
        return false;
    };
    await page.setViewportSize({ width: 390, height: 844 });
    await test('keyboard can select theme, text size and accent in the user menu', async () => {
        await load();
        await openMenu();
        for (const name of ['Gelap', 'Besar', 'Pilih warna Hijau']) {
            assert(await reach(name), `Keyboard cannot reach ${name}`);
            await page.keyboard.press('Space');
            await tick();
            const expected =
                name === 'Gelap'
                    ? 'appearance'
                    : name === 'Besar'
                      ? 'font-size'
                      : 'color-theme';
            const value =
                name === 'Gelap'
                    ? 'dark'
                    : name === 'Besar'
                      ? 'large'
                      : 'green';
            assert(
                await page.evaluate(
                    ([k, v]) => localStorage.getItem(k) === v,
                    [expected, value],
                ),
                `${name} did not change preference`,
            );
        }
        await page.keyboard.press('Escape');
        await page.getByRole('menu').waitFor({ state: 'hidden' });
        assert(
            (await focus()) === 'Buka kontrol panel pengguna',
            'Menu did not return focus',
        );
    });
    // Each following document starts with the normal light/default preferences.
    await page.evaluate(() => {
        localStorage.clear();
        document.cookie = 'appearance=light;path=/';
    });
    await test('keyboard reaches notification items', async () => {
        await load();
        await page.getByRole('button', { name: /^Notifikasi/ }).press('Enter');
        await tick();
        assert(
            (await focus()).includes('Notifikasi QA'),
            'Notification was skipped by menu keyboard navigation',
        );
        await page.keyboard.press('Escape');
        await page.getByRole('menu').waitFor({ state: 'hidden' });
    });
    await test('mobile contact links have action names', async () => {
        await load();
        assert(
            await page
                .getByRole('link', {
                    name: 'Telepon Pelanggan QA',
                    exact: true,
                })
                .isVisible(),
            'Phone link has no accessible action name',
        );
        assert(
            await page
                .getByRole('link', {
                    name: 'WhatsApp Pelanggan QA',
                    exact: true,
                })
                .isVisible(),
            'WhatsApp link has no accessible action name',
        );
    });
    await test('long detail focuses visible content and returns to its opener', async () => {
        await load();
        const trigger = page
            .getByRole('button', { name: 'Detail', exact: true })
            .filter({ visible: true });
        await trigger.press('Enter');
        const dialog = page.getByRole('dialog');
        await settle(dialog);
        assert(
            await dialog.evaluate((d) => {
                const f = document.activeElement;
                const r = f.getBoundingClientRect();
                return d.contains(f) && r.top >= 0 && r.bottom <= innerHeight;
            }),
            'Initial dialog focus is outside the viewport',
        );
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        assert(
            await trigger.evaluate((e) => e === document.activeElement),
            'Detail did not return focus to its trigger',
        );
    });
    await test('row actions return focus to the original customer action', async () => {
        for (const action of ['Catat Aktivitas', 'Follow-Up', 'Ubah Tahap']) {
            await load();
            const trigger = page
                .getByRole('button', { name: action, exact: true })
                .filter({ visible: true });
            await trigger.press('Enter');
            await settle(page.getByRole('dialog'));
            await page.keyboard.press('Escape');
            await page.getByRole('dialog').waitFor({ state: 'hidden' });
            assert(
                await trigger.evaluate((e) => e === document.activeElement),
                `${action} did not restore its direct card trigger`,
            );
        }
    });
    await test('all primary theme pairs and hover states meet normal text contrast', async () => {
        await load();
        await openMenu();
        for (const mode of ['Terang', 'Gelap']) {
            await page
                .getByRole('menuitemradio', { name: mode, exact: true })
                .click();
            for (const color of [
                'Biru',
                'Hijau',
                'Ungu',
                'Merah',
                'Oranye',
                'Teal',
            ]) {
                await page
                    .getByLabel(`Pilih warna ${color}`, { exact: true })
                    .click();
                await page.keyboard.press('Escape');
                await page.getByRole('menu').waitFor({ state: 'hidden' });
                const target = page.getByRole('link', {
                    name: 'Tambah Lead Baru',
                    exact: true,
                });
                await settle(target);
                assert(
                    (await contrast(target)) >= 4.5,
                    `${mode}/${color} normal fails 4.5:1`,
                );
                await target.hover();
                await settle(target);
                assert(
                    (await contrast(target)) >= 4.5,
                    `${mode}/${color} hover fails 4.5:1`,
                );
                await page.mouse.move(0, 0);
                await openMenu();
            }
        }
        await page.keyboard.press('Escape');
    });
    await page.evaluate(() => {
        localStorage.clear();
        document.cookie = 'appearance=light;path=/';
    });
    await test('password visibility toggle follows the password in Tab order', async () => {
        await load(
            'auth/login',
            { auth: { user: null }, canResetPassword: true },
            '/login',
        );
        await page.getByLabel('Password', { exact: true }).focus();
        await page.keyboard.press('Tab');
        assert(
            /password/i.test(await focus()),
            'Tab skips the password visibility button',
        );
        await page.keyboard.press('Space');
        assert(
            (await page
                .getByLabel('Password', { exact: true })
                .getAttribute('type')) === 'text',
            'Keyboard cannot show password',
        );
    });
    await test('combobox exposes active option, empty results and isolated Escape', async () => {
        await load(
            'transactions/index',
            {
                auth: { user: { ...user, role: 'supervisor' } },
                transactions: { data: [], links: [] },
                filters: { search: '', stage: '', tab: 'all', sales_id: null },
                assignableSales: [
                    { id: 1, name: 'Sales Alpha', username: 'sales.alpha' },
                    { id: 2, name: 'Sales Beta', username: 'sales.beta' },
                ],
                sourceOptions: ['walk_in', 'referral'],
                stages: [],
                lostReasons: [],
            },
            '/transactions',
        );
        const combobox = page.getByRole('combobox', {
            name: 'Sales',
            exact: true,
        });
        await combobox.press('Enter');
        const search = page.getByPlaceholder('Cari sales...');
        await search.waitFor();
        await search.press('ArrowDown');
        await tick();
        const active = await search.getAttribute('aria-activedescendant');
        assert(
            active &&
                (await page.locator(`[id="${active}"]`).innerText()) ===
                    'Sales Alpha',
            'ArrowDown does not expose the active option',
        );
        await search.fill('no-results-qa');
        await tick();
        assert(
            !(await search.getAttribute('aria-activedescendant')),
            'Empty search refers to a nonexistent option',
        );
        await search.fill('Beta');
        await search.press('Enter');
        assert(
            (await combobox.innerText()) === 'Sales Beta',
            'Enter did not select filtered option',
        );
        await combobox.press('Enter');
        await page.getByPlaceholder('Cari sales...').press('Escape');
        await tick();
        assert(
            !(await page.getByRole('listbox').count()),
            'Escape did not close combobox',
        );
        await combobox.press('Enter');
        await page.getByPlaceholder('Cari sales...').press('Tab');
        await tick();
        assert(
            !(await page.getByRole('listbox').count()),
            'Tab did not leave the combobox',
        );
    });
    await test('mobile targets are at least 44 by 44 on pages, menus and dialogs', async () => {
        const check = async () => {
            const small = await page
                .locator(
                    'a[href],button,input:not([type=hidden]),select,[role=menuitem],[role=menuitemradio],[role=option]',
                )
                .evaluateAll((es) =>
                    es
                        .filter((e) => {
                            const r = e.getBoundingClientRect();
                            return (
                                r.width > 0 &&
                                r.height > 0 &&
                                !e.disabled &&
                                !e.closest('[aria-hidden=true]')
                            );
                        })
                        .filter((e) => {
                            const r = e.getBoundingClientRect();
                            return r.width < 43.9 || r.height < 43.9;
                        })
                        .map(
                            (e) =>
                                e.getAttribute('aria-label') ||
                                e.textContent ||
                                e.name,
                        ),
                );
            assert(
                !small.length,
                `Small targets: ${small.join(', ').slice(0, 200)}`,
            );
        };
        await load();
        await check();
        await openMenu();
        await check();
        await page.keyboard.press('Escape');
        await page.getByRole('menu').waitFor({ state: 'hidden' });
        await check();
        await load(
            'auth/login',
            { auth: { user: null }, canResetPassword: true },
            '/login',
        );
        await check();
    });
    await test('customer search retains a label after typing', async () => {
        await load();
        if (page.viewportSize().width < 768) {
            await page
                .getByRole('region', { name: 'Filter pelanggan' })
                .getByRole('button', { name: 'Tampilkan filter', exact: true })
                .click();
        }
        const search = page.getByRole('textbox', {
            name: 'Pencarian pelanggan',
            exact: true,
        });
        assert(
            (await search.count()) === 1,
            'Search relies on placeholder instead of a label',
        );
        await search.fill('QA');
        assert(await search.isVisible(), 'Search is not visible after input');
    });
    await test('login and profile validation messages describe invalid fields', async () => {
        for (const component of ['auth/login', 'settings/profile']) {
            const login = component === 'auth/login';
            await load(
                component,
                { canResetPassword: true, mustVerifyEmail: false },
                login ? '/login' : '/settings/profile',
            );
            mutationErrors = login
                ? { username: 'Kesalahan username QA' }
                : { email: 'Kesalahan email QA' };
            if (login) {
                await page
                    .getByLabel('Username', { exact: true })
                    .fill('qa-user');
                await page
                    .getByLabel('Password', { exact: true })
                    .fill('qa-dummy-not-a-credential');
            }
            await page
                .getByRole('button', {
                    name: login ? 'Masuk' : 'Save',
                    exact: true,
                })
                .click();
            await page
                .getByText(
                    login ? 'Kesalahan username QA' : 'Kesalahan email QA',
                    { exact: true },
                )
                .waitFor();
            const input = page.getByLabel(
                login ? 'Username' : 'Email address',
                { exact: true },
            );
            const state = await input.evaluate((e) => ({
                invalid: e.getAttribute('aria-invalid'),
                message: document.getElementById(
                    e.getAttribute('aria-describedby'),
                )?.textContent,
            }));
            assert(
                state.invalid === 'true' &&
                    state.message?.includes('Kesalahan'),
                `${component} error is not associated with its field`,
            );
            mutationErrors = {};
            await page
                .getByRole('button', {
                    name: login ? 'Masuk' : 'Save',
                    exact: true,
                })
                .click();
            await page
                .getByText(
                    login ? 'Kesalahan username QA' : 'Kesalahan email QA',
                    { exact: true },
                )
                .waitFor({ state: 'hidden' });
            assert(
                !(await input.getAttribute('aria-describedby')),
                'Cleared error still describes the field',
            );
        }
    });
    await test('profile username is editable once and then locked', async () => {
        for (const locked of [false, true]) {
            await load(
                'settings/profile',
                { mustVerifyEmail: false, usernameLocked: locked },
                '/settings/profile',
            );
            const expected = locked ? 0 : 1;
            assert(
                (await page.getByLabel('Username', { exact: true }).count()) ===
                    expected,
                `Username input count is wrong when locked=${locked}`,
            );
            assert(
                (await page
                    .getByRole('button', {
                        name: 'Simpan username',
                        exact: true,
                    })
                    .count()) === expected,
                `Username save button count is wrong when locked=${locked}`,
            );
            assert(
                (await page
                    .getByText(
                        'Username sudah pernah diganti dan tidak bisa diubah lagi.',
                    )
                    .count()) === (locked ? 1 : 0),
                `Locked notice is wrong when locked=${locked}`,
            );
        }
        await load(
            'settings/profile',
            { mustVerifyEmail: false, usernameLocked: false },
            '/settings/profile',
        );
        await page.getByLabel('Username', { exact: true }).fill(' NamaBaru1 ');
        await page
            .getByRole('button', { name: 'Simpan username', exact: true })
            .click();
        const dialog = page.getByRole('dialog');
        await dialog.getByText('Ganti username menjadi “namabaru1”?').waitFor();
        mutationErrors = { current_password: 'Password salah QA' };
        await dialog
            .getByLabel('Password', { exact: true })
            .fill('qa-dummy-not-a-credential');
        await dialog
            .getByRole('button', { name: 'Ganti username', exact: true })
            .click();
        await dialog.getByText('Password salah QA', { exact: true }).waitFor();
        const state = await dialog
            .getByLabel('Password', { exact: true })
            .evaluate((e) => ({
                invalid: e.getAttribute('aria-invalid'),
                message: document.getElementById(
                    e.getAttribute('aria-describedby'),
                )?.textContent,
            }));
        assert(
            state.invalid === 'true' && state.message?.includes('salah'),
            'Password error is not associated with its field',
        );
        mutationErrors = {};
        await dialog
            .getByRole('button', { name: 'Batal', exact: true })
            .click();
        await dialog.waitFor({ state: 'hidden' });
    });
    await test('one main landmark and no page overflow at three widths', async () => {
        for (const width of [390, 768, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            await load();
            assert(
                (await page.getByRole('main').count()) === 1,
                'Nested main landmarks',
            );
            assert(
                await page.evaluate(
                    () => document.documentElement.scrollWidth === innerWidth,
                ),
                `Page overflow at ${width}`,
            );
        }
    });
    await test('all six transaction stages have distinct readable badge colors', async () => {
        const stages = [
            ['lead', 'Lead'],
            ['prospect', 'Prospect'],
            ['hot_prospect', 'Hot Prospect'],
            ['spk', 'SPK'],
            ['do', 'DO'],
            ['lost', 'Lost'],
        ];
        await page.setViewportSize({ width: 390, height: 844 });
        const data = stages.map(([stage, label], index) => ({
            ...customer,
            public_id: `qa-${index}`,
            name: `Pelanggan QA ${index}`,
            active_deal: {
                ...customer.active_deal,
                current_stage: stage,
                stage_label: label,
                is_closed: ['do', 'lost'].includes(stage),
            },
        }));
        await load('customers/index', {
            ...customerProps,
            customers: {
                ...customerProps.customers,
                data,
                last_page: 1,
                total: 7,
                from: 1,
                to: 7,
                links: [],
            },
            counts: {
                ...customerProps.counts,
                all: 7,
                uncontacted: 7,
                active: 5,
                purchased: 1,
                inactive: 1,
            },
        });
        for (const width of [390, 1440]) {
            await page.setViewportSize({ width, height: 1100 });
            for (const mode of ['light', 'dark']) {
                await openMenu();
                await page
                    .getByRole('menuitemradio', {
                        name: mode === 'dark' ? 'Gelap' : 'Terang',
                        exact: true,
                    })
                    .click();
                await page.keyboard.press('Escape');
                await page.getByRole('menu').waitFor({ state: 'hidden' });
                const backgrounds = [];
                for (const [, label] of stages) {
                    const badge = page
                        .getByText(label, { exact: true })
                        .filter({ visible: true });
                    await settle(badge);
                    backgrounds.push(
                        await badge.evaluate(
                            (e) => getComputedStyle(e).backgroundColor,
                        ),
                    );
                    assert(
                        (await contrast(badge)) >= 4.5,
                        `${mode}/${label} badge fails 4.5:1`,
                    );
                    if (mode === 'dark' && label === 'Lost') {
                        assert(
                            await badge.evaluate((element) => {
                                const context = document
                                    .createElement('canvas')
                                    .getContext('2d');
                                const style = getComputedStyle(element);
                                return [
                                    style.backgroundColor,
                                    style.borderTopColor,
                                ].every((color) => {
                                    context.fillStyle = color;
                                    context.fillRect(0, 0, 1, 1);
                                    const rgb = [
                                        ...context.getImageData(0, 0, 1, 1)
                                            .data,
                                    ]
                                        .slice(0, 3)
                                        .map((channel) => channel / 255);
                                    const max = Math.max(...rgb);
                                    const min = Math.min(...rgb);
                                    const lightness = (max + min) / 2;
                                    const saturation =
                                        max === min
                                            ? 0
                                            : (max - min) /
                                              (1 - Math.abs(2 * lightness - 1));
                                    return saturation <= 0.3;
                                });
                            }),
                            'Dark Lost background and border should use a muted red',
                        );
                        assert(
                            (await contrast(badge)) <= 9,
                            'Dark Lost text should avoid excessive brightness',
                        );
                    }
                }
                assert(
                    new Set(backgrounds).size === 6,
                    'Stages do not have six distinct badge colors',
                );
                if (width === 1440)
                    await page.screenshot({
                        path: `.playwright-cli/stage-badges-${mode}.png`,
                        fullPage: true,
                    });
            }
        }
    });
    await test('data rows alternate in both themes and reset for filtered and paginated results', async () => {
        for (const width of [390, 768, 1440]) {
            await page.setViewportSize({ width, height: 1100 });
            for (const mode of ['light', 'dark']) {
                for (const [count, currentPage, search] of [
                    [3, 1, ''],
                    [3, 2, ''],
                    [1, 1, 'QA'],
                    [0, 1, 'Tidak ada'],
                ]) {
                    await load('customers/index', {
                        ...customerProps,
                        filters: { ...customerProps.filters, search },
                        customers: {
                            ...customerProps.customers,
                            current_page: currentPage,
                            data: Array.from({ length: count }, (_, index) => ({
                                ...customer,
                                public_id: `stripe-${currentPage}-${index}`,
                                name: `Pelanggan QA ${index}`,
                            })),
                        },
                    });
                    await page.evaluate((theme) => {
                        document.documentElement.classList.toggle(
                            'dark',
                            theme === 'dark',
                        );
                    }, mode);
                    const rows = page
                        .locator('.striped-row')
                        .filter({ visible: true });
                    await page.mouse.move(0, 0);
                    await tick();
                    for (const row of await rows.all()) await settle(row);
                    if (width === 1440) await checkTableActions(count * 4);
                    assert(
                        (await rows.count()) === count,
                        `${width}/${mode}: expected ${count} visible data rows`,
                    );
                    for (let index = 0; index < count; index++) {
                        const row = rows.nth(index);
                        assert(
                            await row.evaluate(
                                (element, odd) => {
                                    const probe =
                                        document.createElement('span');
                                    probe.style.backgroundColor = `var(--${odd ? 'muted' : 'card'})`;
                                    element.append(probe);
                                    const expected =
                                        getComputedStyle(probe).backgroundColor;
                                    probe.remove();
                                    return (
                                        getComputedStyle(element)
                                            .backgroundColor === expected
                                    );
                                },
                                index % 2 === 1,
                            ),
                            `${width}/${mode}: incorrect background on row ${index}`,
                        );
                        assert(
                            (await contrast(
                                row.locator('h3, .font-semibold').first(),
                            )) >= 4.5,
                            `${width}/${mode}: row text fails contrast`,
                        );
                    }
                    assert(
                        await page.evaluate(
                            () =>
                                document.documentElement.scrollWidth ===
                                innerWidth,
                        ),
                        `Striped rows overflow at ${width}`,
                    );
                    if (count === 3 && currentPage === 1)
                        await page.screenshot({
                            path: `.playwright-cli/striped-rows-${width}-${mode}.png`,
                            fullPage: true,
                        });
                    if (count > 1) {
                        const row = rows.nth(1);
                        await row.hover();
                        await settle(row);
                        assert(
                            await row.evaluate((element) => {
                                const probe = document.createElement('span');
                                probe.style.backgroundColor = 'var(--accent)';
                                element.append(probe);
                                const expected =
                                    getComputedStyle(probe).backgroundColor;
                                probe.remove();
                                return (
                                    getComputedStyle(element)
                                        .backgroundColor === expected
                                );
                            }),
                            `${width}/${mode}: hover must override the stripe`,
                        );
                    }
                }
            }
        }
    });
    await test('all data tables and their mobile lists share alternating surfaces', async () => {
        const three = (make) =>
            Array.from({ length: 3 }, (_, index) => make(index));
        const createdAt = '2026-11-01T00:00:00Z';
        /** @type {Array<[string, Record<string, unknown>, number]>} */
        const cases = [
            [
                'transactions/index',
                {
                    transactions: {
                        data: three((id) => ({
                            id,
                            public_id: `qa-${id}`,
                            customer: {
                                name: `QA ${id}`,
                                phone: '+620000000000',
                            },
                            sales: null,
                            vehicle_model: 'Model QA',
                            source: 'walk_in',
                            source_channel: null,
                            notes: null,
                            progress_at: null,
                            supervisors: [],
                            area: {
                                region_code: null,
                                district_code: null,
                                region_name: null,
                                district_name: null,
                                other_city: null,
                            },
                            financing: {
                                type: null,
                                leasing_id: null,
                                other_name: null,
                            },
                            current_stage: 'lead',
                            stage_label: 'Lead',
                            estimated_value: null,
                            is_stagnant: false,
                            last_activity_at: null,
                            created_at: createdAt,
                            can_update: true,
                        })),
                        links: [],
                    },
                    filters: {
                        search: '',
                        stage: '',
                        tab: 'all',
                        sales_id: null,
                    },
                    assignableSales: [],
                    stages: [],
                    lostReasons: [],
                },
                3,
            ],
            [
                'dashboard',
                {
                    dashboard: {
                        period: '2026-11',
                        targetUnits: 10,
                        realizationUnits: 2,
                        forecastUnits: 5,
                        forecastValue: 0,
                        forecastApproved: true,
                        gapUnits: 5,
                        stageCounts: { lead: 3 },
                        stagnantCount: 0,
                        contributors: three((id) => ({
                            public_id: `qa-${id}`,
                            vehicle_model: 'Model QA',
                            stage_label: 'Lead',
                            sales_name: 'Sales QA',
                            weighted_value: 0,
                        })),
                        performance: three((id) => ({
                            id,
                            name: `Sales QA ${id}`,
                            username: `qa-${id}`,
                            target_units: 3,
                            realization_units: 1,
                            gap_units: 2,
                        })),
                    },
                    targetableUsers: [],
                },
                3, // Numeric Sales rows; chart/contributor entries have their own layout.
            ],
            [
                'analytics/index',
                {
                    analytics: {
                        period: '2026-11',
                        mode: 'acquisition',
                        // No selection: a drilldown opens a modal sheet that would cover the page under test.
                        dimension: null,
                        value: null,
                        sources: three((id) => ({
                            source: `source_${id}`,
                            total: 3,
                            share: 33,
                            spk: 1,
                            do: 1,
                            conversion: 33,
                            furthest: { lead: 2, spk: 0, do: 1 },
                        })),
                        models: three((id) => ({
                            model: `Model ${id}`,
                            total: 3,
                            share: 33,
                            spk: 1,
                            do: 1,
                            furthest: { lead: 2, spk: 0, do: 1 },
                        })),
                        drilldown: three((id) => ({
                            public_id: `qa-${id}`,
                            vehicle_model: 'Model QA',
                            source: 'walk_in',
                            stage: 'lead',
                            stage_label: 'Lead',
                            sales_name: 'Sales QA',
                            created_at: createdAt,
                        })),
                    },
                },
                3, // Only the active Sumber tab is visible; Model sits in a hidden tab panel.
            ],
            [
                'admin/users/index',
                {
                    users: three((id) => ({
                        id: `qa-${id}`,
                        name: `QA ${id}`,
                        username: `qa-${id}`,
                        email: 'qa@example.test',
                        role: 'sales',
                        status: 'active',
                        is_self: false,
                        can_impersonate: false,
                    })).slice(0, 2),
                    invitations: [
                        {
                            id: 'qa-invite',
                            name: 'Undangan QA',
                            username: 'qa-invite',
                            email: 'invite@example.test',
                            role: 'sales',
                            status: 'valid',
                            expires_at: createdAt,
                        },
                    ],
                    teams: [],
                    filters: { q: '', status: 'all' },
                },
                3,
            ],
            [
                'imports/index',
                {
                    batches: three((id) => ({
                        id,
                        original_filename: `qa-${id}.csv`,
                        status: 'preview',
                        total_rows: 3,
                        accepted_count: 2,
                        rejected_count: 1,
                        created_at: createdAt,
                        actor_name: 'QA',
                    })),
                    preview: {
                        batch_id: 1,
                        filename: 'qa.csv',
                        accepted_count: 2,
                        rejected_count: 1,
                        rows: three((id) => ({
                            row_number: id + 1,
                            data: {
                                name: `QA ${id}`,
                                phone: '+620000000000',
                                vehicle_model: 'Model QA',
                                sales_username: 'qa-sales',
                            },
                            valid: id !== 1,
                            errors: id === 1 ? ['Nomor tidak valid'] : [],
                        })),
                    },
                },
                6,
            ],
        ];
        for (const [component, props, count] of cases) {
            await load(component, {
                ...props,
                auth: { user: { ...user, role: 'admin' } },
            });
            for (const width of [390, 768, 1440]) {
                await page.setViewportSize({ width, height: 1100 });
                const filterTitles = {
                    'transactions/index': 'Filter transaksi',
                    'analytics/index': 'Filter analisis',
                    'admin/users/index': 'Filter pengguna',
                };
                for (const mode of ['light', 'dark']) {
                    await page.evaluate(
                        (theme) =>
                            document.documentElement.classList.toggle(
                                'dark',
                                theme === 'dark',
                            ),
                        mode,
                    );
                    if (filterTitles[component])
                        await checkFilterDisclosure(filterTitles[component]);
                    const rows = page
                        .locator('.striped-row')
                        .filter({ visible: true });
                    if (width >= 768) {
                        const actionCounts = {
                            'transactions/index': 6,
                            'analytics/index': width >= 1024 ? 3 : 0,
                            'admin/users/index': 4,
                        };
                        await checkTableActions(actionCounts[component] ?? 0);
                        if (width === 1440 && actionCounts[component]) {
                            await page
                                .locator('table')
                                .filter({ visible: true })
                                .first()
                                .screenshot({
                                    path: `.playwright-cli/quiet-table-${component.replaceAll('/', '-')}-${mode}.png`,
                                });
                        }
                    }
                    assert(
                        (await rows.count()) === count,
                        `${component}/${width}: expected ${count} rows`,
                    );
                    assert(
                        await rows.evaluateAll((elements) =>
                            elements.every((element) => {
                                const siblings = Array.from(
                                    element.parentElement.children,
                                ).filter((sibling) =>
                                    sibling.classList.contains('striped-row'),
                                );
                                const probe = document.createElement('span');
                                probe.style.backgroundColor = `var(--${siblings.indexOf(element) % 2 ? 'muted' : 'card'})`;
                                element.append(probe);
                                const expected =
                                    getComputedStyle(probe).backgroundColor;
                                probe.remove();
                                return (
                                    getComputedStyle(element)
                                        .backgroundColor === expected
                                );
                            }),
                        ),
                        `${component}/${width}/${mode}: incorrect stripe surfaces`,
                    );
                    assert(
                        await page.evaluate(
                            () =>
                                document.documentElement.scrollWidth ===
                                innerWidth,
                        ),
                        `${component}/${width}: page overflow`,
                    );
                }
            }
        }
    });
    await test('G01 notification links open coaching with immutable stage labels and read-only admin controls', async () => {
        for (const width of [390, 1440]) {
            await page.setViewportSize({ width, height: 1100 });
            for (const role of ['admin', 'sales']) {
                const props = {
                    ...customerProps,
                    auth: { user: { ...user, role } },
                    customers: {
                        ...customerProps.customers,
                        data: [
                            {
                                ...customer,
                                active_deal: {
                                    ...customer.active_deal,
                                    current_stage: 'hot_prospect',
                                    stage_label: 'Hot Prospect',
                                    can_comment: role === 'sales',
                                    comments: [
                                        {
                                            ...customer.active_deal.comments[0],
                                            stage_at_creation: 'prospect',
                                            stage_at_creation_label: 'Prospect',
                                            replies: [
                                                {
                                                    id: 2,
                                                    body: 'Balasan QA',
                                                    author_name: 'QA Sales',
                                                    created_at:
                                                        '2026-11-01T00:01:00Z',
                                                    edited_at: null,
                                                    can_edit: false,
                                                    stage_at_creation: null,
                                                    stage_at_creation_label:
                                                        null,
                                                },
                                            ],
                                        },
                                    ],
                                },
                            },
                        ],
                    },
                };
                await load(
                    'transactions/coaching',
                    {
                        auth: props.auth,
                        transaction: props.customers.data[0].active_deal,
                    },
                    '/transactions/qa-deal/coaching',
                );
                assert(
                    (await page
                        .getByText('Saat dikirim: Prospect', { exact: true })
                        .count()) === 1,
                    'Coaching link must show original stage',
                );
                assert(
                    (await page
                        .getByText('Tahap saat kirim belum tercatat', {
                            exact: true,
                        })
                        .count()) === 1,
                    'Coaching link must preserve unknown legacy stage',
                );
                assert(
                    (await page
                        .getByRole('button', { name: 'Balas', exact: true })
                        .count()) === (role === 'sales' ? 1 : 0),
                    'Only root comments can have a reply control',
                );
                assert(
                    (await page
                        .getByRole('button', {
                            name: 'Kirim komentar',
                            exact: true,
                        })
                        .count()) === (role === 'sales' ? 1 : 0),
                    'Coaching page must honor write capabilities',
                );
                if (role === 'sales') {
                    await page
                        .getByRole('button', { name: 'Balas', exact: true })
                        .click();
                    const input = page.getByRole('textbox', {
                        name: /^Balas /,
                    });
                    assert(
                        await input.evaluate(
                            (element) => element === document.activeElement,
                        ),
                        'Reply must focus the composer',
                    );
                    await input.fill('Balasan sintetis');
                    mutationErrors = {
                        transactionComment: { body: 'Pesan uji tidak valid' },
                    };
                    await page
                        .getByRole('button', {
                            name: 'Kirim komentar',
                            exact: true,
                        })
                        .click();
                    await page
                        .getByRole('alert')
                        .filter({ hasText: 'Pesan uji tidak valid' })
                        .waitFor();
                    assert(
                        (await input.getAttribute('aria-invalid')) === 'true',
                        'Coaching validation must mark the input invalid',
                    );
                    mutationErrors = {};
                    await page
                        .getByRole('button', {
                            name: 'Kirim komentar',
                            exact: true,
                        })
                        .click();
                    await page
                        .getByRole('textbox', { name: 'Komentar baru' })
                        .waitFor();
                }
                assert(
                    await page.evaluate(
                        () =>
                            document.documentElement.scrollWidth === innerWidth,
                    ),
                    `Coaching page overflow at ${width}`,
                );
                await page.screenshot({
                    path: `.playwright-cli/g01-coaching-${role}-${width}.png`,
                    fullPage: true,
                });
            }
        }
    });
    const transactionsProps = {
        auth: { user: { ...user, role: 'supervisor' } },
        transactions: { data: [], links: [] },
        filters: {
            search: '',
            stage: '',
            tab: 'all',
            sales_id: null,
        },
        assignableSales: [
            { id: 1, name: 'Sales Alpha', username: 'sales.alpha' },
            { id: 2, name: 'Sales Beta', username: 'sales.beta' },
        ],
        sourceOptions: ['walk_in', 'referral'],
        stages: [],
        lostReasons: [],
    };
    await test('compact controls align on desktop and retain touch sizes with filter drafts intact', async () => {
        for (const width of [390, 768, 1440]) {
            await page.setViewportSize({ width, height: 1100 });
            await load();
            await checkFilterDisclosure('Filter pelanggan');
            await load(
                'transactions/index',
                transactionsProps,
                '/transactions',
            );
            const expected = width >= 1280 ? 36 : 44;
            for (const id of ['search', 'stage', 'transaction-source']) {
                const size = await page.locator(`#${id}`).boundingBox();
                assert(
                    Math.abs(size.height - expected) <= 0.5,
                    `${id} should align at ${expected}px, got ${size.height}`,
                );
            }
            const range = await page.locator('#transaction-date').boundingBox();
            assert(
                Math.abs(range.height - expected) <= 0.5,
                `date range should align at ${expected}px, got ${range.height}`,
            );
            const trigger = page.getByRole('combobox', {
                name: 'Sales',
                exact: true,
            });
            await trigger.click();
            const search = page.getByRole('combobox', {
                name: 'Cari sales...',
                exact: true,
            });
            await search.fill('Alpha');
            assert(
                await search.evaluate(
                    (element) => getComputedStyle(element).boxShadow === 'none',
                ),
                'Search focus belongs to its header, not a nested red rectangle',
            );
            assert(
                await search.evaluate((element) =>
                    element.parentElement.matches(':focus-within'),
                ),
                'Search header needs a visible focus state',
            );
            const option = page.getByRole('option', { name: /Sales Alpha/ });
            assert(
                (await contrast(option)) >= 4.5,
                'Combobox options must retain readable contrast',
            );
            await page.screenshot({
                path: `.playwright-cli/compact-combobox-${width}.png`,
                fullPage: true,
            });
            await search.press('Enter');
            assert(
                await trigger
                    .textContent()
                    .then((value) => value.includes('Sales Alpha')),
                'Keyboard selection must remain functional',
            );
            assert(
                await page.evaluate(
                    () => document.documentElement.scrollWidth === innerWidth,
                ),
                `Compact form overflow at ${width}`,
            );
            await load(
                'auth/login',
                { canResetPassword: true, status: null },
                '/login',
            );
            const passwordSize = await page
                .locator('input[type="password"]')
                .boundingBox();
            const toggleSize = await page
                .getByRole('button', {
                    name: 'Tampilkan password',
                    exact: true,
                })
                .boundingBox();
            assert(
                Math.abs(passwordSize.height - toggleSize.height) <= 0.5,
                'Password toggle must align with the resized input',
            );
        }
    });
    await test('data pages use the 1536px cap and 36px controls from 1280px', async () => {
        for (const width of [1024, 1280, 1920]) {
            await page.setViewportSize({ width, height: 1100 });
            await load(
                'transactions/index',
                transactionsProps,
                '/transactions',
            );
            const expected = width >= 1280 ? 36 : 44;
            const size = await page.locator('#search').boundingBox();
            assert(
                Math.abs(size.height - expected) <= 0.5,
                `#search should be ${expected}px at ${width}, got ${size.height}`,
            );
            assert(
                await page.evaluate(
                    () => document.documentElement.scrollWidth === innerWidth,
                ),
                `Data page overflow at ${width}`,
            );
            const wrapper = await page
                .locator('main .max-w-screen-2xl')
                .first()
                .boundingBox();
            assert(wrapper, `Content wrapper missing at ${width}`);
            assert(
                wrapper.width <= 1536.5,
                `Content wider than 1536px at ${width}: ${wrapper.width}`,
            );
            if (width === 1920)
                assert(
                    wrapper.width >= 1500,
                    `Content should use the wide cap at 1920, got ${wrapper.width}`,
                );
        }
    });

    const reporting = {
        period: '2026-11-01',
        targetUnits: 30,
        salesTargetUnits: 25,
        salesTargetsMissing: 0,
        teamTargetsMissing: 0,
        targetAllocationDifference: 5,
        realizationUnits: 1,
        forecastUnits: 1.25,
        forecastValue: 75000000,
        forecastApproved: false,
        gapUnits: 29,
        forecastGapUnits: 28.75,
        missingClosingMonthCount: 2,
        missingDoHistoryCount: 1,
        stageCounts: {
            lead: 0,
            prospect: 1,
            hot_prospect: 0,
            spk: 0,
            do: 1,
            lost: 0,
        },
        stagnantCount: 1,
        performance: [
            {
                id: 1,
                name: 'Sales QA',
                username: 'qa-sales',
                is_current_member: true,
                target_units: 25,
                realization_units: 1,
                forecast_units: 1.25,
                gap_units: 24,
                forecast_gap_units: 23.75,
            },
        ],
        teams: [
            {
                id: 'qa-team',
                name: 'Tim Supervisor QA',
                target_units: 30,
                sales_target_units: 25,
                target_allocation_difference: 5,
                sales_targets_missing: 0,
                realization_units: 1,
                forecast_units: 1.25,
                gap_units: 29,
                forecast_gap_units: 28.75,
            },
        ],
        unassignedTeam: null,
        priorities: {
            stagnant: [
                {
                    public_id: 'qa-deal',
                    vehicle_model: 'Model QA',
                    sales_name: 'Sales QA',
                    stage: 'prospect',
                    url: '/transactions/qa-deal/coaching',
                },
            ],
            closing: [
                {
                    public_id: 'qa-deal',
                    vehicle_model: 'Model QA',
                    sales_name: 'Sales QA',
                    stage: 'prospect',
                    url: '/transactions/qa-deal/coaching',
                },
            ],
            unread: [
                {
                    id: 'qa-unread',
                    customer_name: 'Pelanggan QA',
                    vehicle_model: 'Model QA',
                    author_name: 'Supervisor QA',
                    excerpt: 'Komentar QA',
                    url: '/transactions/qa-deal/coaching',
                },
            ],
        },
    };
    const reportProps = {
        auth: { user: { ...user, role: 'supervisor' } },
        dashboard: reporting,
        targetableUsers: [{ id: 1, name: 'Sales QA', username: 'qa-sales' }],
        targetableTeams: [{ id: 'qa-team', name: 'Tim Supervisor QA' }],
    };
    await test('G02 reports preserve independent targets, decimal forecasts and responsive layouts', async () => {
        for (const width of [390, 768, 1440]) {
            await page.setViewportSize({ width, height: 1000 });
            for (const theme of ['light', 'dark']) {
                for (const [component, url, role] of [
                    ['dashboard', '/dashboard', 'supervisor'],
                    ['targets/index', '/targets', 'supervisor'],
                    [
                        'team-performance/index',
                        '/team-performance',
                        'branch_manager',
                    ],
                ]) {
                    await load(
                        component,
                        { ...reportProps, auth: { user: { ...user, role } } },
                        url,
                    );
                    await openMenu();
                    await page
                        .getByRole('menuitemradio', {
                            name: theme === 'dark' ? 'Gelap' : 'Terang',
                            exact: true,
                        })
                        .press('Enter');
                    await page.keyboard.press('Escape');
                    await page.waitForTimeout(250);
                    assert(
                        await page.evaluate(
                            () =>
                                document.documentElement.scrollWidth ===
                                innerWidth,
                        ),
                        `${component}/${width}/${theme}: page overflow`,
                    );
                    // A one-team Supervisor dashboard folds the team panel into the KPI strip; Target keeps the team row.
                    if (component === 'dashboard') {
                        assert(
                            (await page
                                .getByRole('region', {
                                    name: 'Kinerja per tim',
                                    exact: true,
                                })
                                .count()) === 0,
                            'Single-team dashboard hides the team panel',
                        );
                    } else {
                        const row = page
                            .locator('.striped-row:visible')
                            .filter({ hasText: 'Tim Supervisor QA' })
                            .first();
                        assert(
                            (await row.innerText()).includes('30') &&
                                (await row.innerText()).includes('25'),
                            'Team and Sales targets must remain distinct',
                        );
                        assert(
                            (await row.innerText()).includes('1,25'),
                            'Quarter-weight forecast lost precision',
                        );
                    }
                    if (role === 'branch_manager')
                        assert(
                            (await page
                                .getByRole('button', { name: /Simpan target/ })
                                .count()) === 0,
                            'Manager must remain read-only',
                        );
                    await page.screenshot({
                        path: `.playwright-cli/g02-${component.replaceAll('/', '-')}-${width}-${theme}.png`,
                        animations: 'disabled',
                    });
                }
            }
        }
        await load(
            'dashboard',
            {
                ...reportProps,
                dashboard: {
                    ...reporting,
                    period: '2026-10-01',
                    targetUnits: null,
                    forecastUnits: null,
                    forecastGapUnits: null,
                    gapUnits: null,
                    teams: [],
                    performance: [],
                },
            },
            '/dashboard?period=2026-10',
        );
        assert(
            (await page
                .getByText('Belum ditetapkan', { exact: true })
                .count()) > 0,
            'Missing target must not print zero',
        );
        assert(
            (await page.getByText('Tidak tersedia', { exact: true }).count()) >
                0,
            'Historical forecast must be unavailable',
        );
    });
    await test('Admin forecast card hides the management target instead of calling it unset', async () => {
        await page.setViewportSize({ width: 1440, height: 1000 });
        const stages = [
            { stage: 'prospect', count: 1, weight: 0.25, units: 0.25 },
        ];
        for (const role of ['supervisor', 'admin']) {
            await load(
                'targets/index',
                {
                    ...reportProps,
                    auth: { user: { ...user, role } },
                    dashboard: {
                        ...reporting,
                        forecastStages: stages,
                        // The backend withholds the management target from Admin (ORG-06).
                        ...(role === 'admin'
                            ? { targetUnits: null, forecastGapUnits: null }
                            : {}),
                    },
                },
                '/targets',
            );
            const card = page.getByRole('region', { name: 'Asal forecast' });
            const terms = await card.locator('dt').allInnerTexts();
            const expected = role === 'admin' ? 3 : 5;
            assert(
                terms.length === expected,
                `${role}: forecast card should show ${expected} tiles, got ${terms.join(', ')}`,
            );
            assert(
                (await card.getByText('Belum ditetapkan').count()) === 0,
                `${role}: forecast card must not claim the target is unset`,
            );
        }
    });
    await test('monthly target plan sends one atomic write and exposes keyboard-accessible errors', async () => {
        await page.setViewportSize({ width: 390, height: 1000 });
        await load(
            'targets/plans',
            {
                ...reportProps,
                auth: { user: { ...user, role: 'supervisor' } },
                targetPlans: [
                    {
                        team_id: 'qa-team',
                        name: 'Tim Supervisor QA',
                        period: '2026-11',
                        version: 0,
                        legacy: false,
                        target_units: null,
                        markup_percent: 0,
                        benchmark_units: null,
                        members: [
                            {
                                user_id: 1,
                                name: 'Sales Alpha',
                                username: 'sales.alpha',
                                active: true,
                                target_units: null,
                                allocated: false,
                                remaining_workdays: 8,
                                period_workdays: 24,
                            },
                        ],
                    },
                ],
            },
            '/targets/plans',
        );
        await page
            .getByLabel('Target management (unit)', { exact: true })
            .fill('30');
        await page
            .getByRole('button', { name: 'Simpan rencana target', exact: true })
            .press('Enter');
        await page
            .getByRole('button', { name: 'Simpan rencana target', exact: true })
            .waitFor({ state: 'visible' });
        await tick();
        assert(
            lastMutation.url.endsWith('/target-plans') &&
                Number(lastMutation.data.target_units) === 30 &&
                lastMutation.data.allocations.length === 1 &&
                Number(lastMutation.data.allocations[0].target_units) === 30,
            'Team target and personal allocation must be sent atomically',
        );
        mutationErrors = {
            target_units: 'Target tidak valid untuk pemeriksaan QA.',
        };
        await page
            .getByLabel('Target management (unit)', { exact: true })
            .fill('30');
        await page
            .getByRole('button', { name: 'Simpan rencana target', exact: true })
            .press('Enter');
        await page
            .getByText('Target tidak valid untuk pemeriksaan QA.', {
                exact: true,
            })
            .waitFor();
        assert(
            (await page
                .getByLabel('Target management (unit)', { exact: true })
                .getAttribute('aria-invalid')) === 'true',
            'Target validation must identify the invalid input',
        );
    });
    await test('G02 closing-month editor updates and clears an estimate without changing stage', async () => {
        await page.setViewportSize({ width: 390, height: 1000 });
        await load();
        await page
            .getByRole('button', { name: 'Ubah Tahap', exact: true })
            .first()
            .click();
        const month = page.getByLabel('Estimasi bulan closing', {
            exact: true,
        });
        await pickMonth(page, month, '2026-12');
        await page
            .getByRole('button', { name: 'Simpan estimasi closing' })
            .press('Enter');
        await tick();
        assert(
            lastMutation.url.endsWith('/transactions/qa-deal/closing-month') &&
                lastMutation.method === 'PATCH' &&
                lastMutation.data.expected_closing_month === '2026-12',
            'Wrong closing-month update',
        );
        await page
            .getByRole('button', { name: 'Hapus bulan', exact: true })
            .click();
        await page
            .getByRole('button', { name: 'Simpan estimasi closing' })
            .press('Enter');
        await tick();
        assert(
            lastMutation.data.expected_closing_month === null &&
                !('to_stage' in lastMutation.data),
            'Clearing estimate must not change stage',
        );
        assert(
            await page.evaluate(
                () => document.documentElement.scrollWidth === innerWidth,
            ),
            'Closing editor overflows on mobile',
        );
    });

    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.goto(`${origin}/login`);
    const report = {
        passed: results.filter((r) => r.passed).length,
        failed: results.filter((r) => !r.passed).length,
        interceptedMutations: mutations,
        results,
    };
    if (report.failed)
        throw new Error(`Accessibility regressions: ${JSON.stringify(report)}`);
    return report;
}
