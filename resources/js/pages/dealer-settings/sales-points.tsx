import { Link, router, usePage } from '@inertiajs/react';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import {
    categoryName,
    outcomeText,
    SalesCategoryBadge,
    type SalesCategoryKey,
    type SalesEvaluation,
} from '@/components/sales-category-badge';
import { DealerSettingsPage } from '@/components/dealer-settings-page';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';

const CATEGORIES = ['trainee', 'silver', 'gold', 'platinum'] as const;
type Category = (typeof CATEGORIES)[number];
const label = (c: string) => c.charAt(0).toUpperCase() + c.slice(1);
const FIELDS = [
    ['monthly_target', 'Target bulanan'],
    ['evaluation_months', 'Masa evaluasi (bulan)'],
    ['promote_minimum', 'Naik bila ≥'],
    ['stay_minimum', 'Tetap bila ≥'],
    ['extended_minimum', 'Setelah perpanjangan, turun bila <'],
] as const;
const number = new Intl.NumberFormat('id-ID');
const monthLabel = (m: string) =>
    new Date(`${m}-01T00:00:00Z`).toLocaleDateString('id-ID', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
    });

// With an errorBag, Inertia nests that form's errors under props.errors[bag].
function useBagErrors(bag: string): Record<string, string> {
    const errors = usePage().props.errors as unknown as Record<
        string,
        Record<string, string> | undefined
    >;
    return errors?.[bag] ?? {};
}

type Rule = {
    monthly_target: number;
    evaluation_months: number;
    promote_minimum: number | null;
    stay_minimum: number | null;
    extended_minimum: number;
};
type RuleSet = {
    effective_month: string;
    categories: Record<Category, Rule>;
    fleet_points: number;
    fleet_min_units: number;
};
type Sales = {
    id: number;
    name: string;
    is_active: boolean;
    current: Category | null;
    history: {
        id: number;
        category: Category;
        effective_month: string;
        deletable: boolean;
    }[];
};

type Recommendation = {
    user_id: number;
    name: string;
    category: SalesCategoryKey;
    latest_action: NonNullable<SalesEvaluation['latest_action']>;
    period: SalesEvaluation['period'];
};
const shortMonth = (m: string) =>
    new Date(`${m}-01T00:00:00Z`).toLocaleDateString('id-ID', {
        month: 'short',
        timeZone: 'UTC',
    });

function RulesCard({
    rules,
    currentMonth,
    history,
}: {
    rules: RuleSet | null;
    currentMonth: string;
    history: RuleSet[];
}) {
    const errors = useBagErrors('rules');
    const [month, setMonth] = useState(currentMonth);
    const [cats, setCats] = useState<Record<string, Record<string, string>>>(
        () =>
            Object.fromEntries(
                CATEGORIES.map((c) => [
                    c,
                    Object.fromEntries(
                        FIELDS.map(([f]) => [
                            f,
                            String(rules?.categories[c][f] ?? ''),
                        ]),
                    ),
                ]),
            ),
    );
    const [fleetPoints, setFleetPoints] = useState(
        String(rules?.fleet_points ?? 15),
    );
    const [fleetUnits, setFleetUnits] = useState(
        String(rules?.fleet_min_units ?? 3),
    );
    const [saving, setSaving] = useState(false);
    // Rules change rarely: show the active set as one line, open the form on demand.
    const [open, setOpen] = useState(rules === null);

    function submit(event: React.FormEvent) {
        event.preventDefault();
        router.post(
            '/dealer-settings/sales-point-rules',
            {
                effective_month: month,
                categories: Object.fromEntries(
                    CATEGORIES.map((c) => [
                        c,
                        Object.fromEntries(
                            FIELDS.map(([f]) => [
                                f,
                                cats[c][f] === '' ? null : cats[c][f],
                            ]),
                        ),
                    ]),
                ),
                fleet_points: fleetPoints,
                fleet_min_units: fleetUnits,
            },
            {
                preserveScroll: true,
                errorBag: 'rules',
                onStart: () => setSaving(true),
                onFinish: () => setSaving(false),
            },
        );
    }

    return (
        <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                    <CardTitle>Aturan kategori</CardTitle>
                    <p className="text-sm text-muted-foreground">
                        {rules === null
                            ? 'Belum ada aturan.'
                            : `Berlaku sejak ${monthLabel(rules.effective_month)} · Target/bln ${CATEGORIES.map(
                                  (c) =>
                                      `${label(c)} ${number.format(rules.categories[c].monthly_target)}`,
                              ).join(
                                  ', ',
                              )} · Fleet ${number.format(rules.fleet_points)} poin, min ${number.format(rules.fleet_min_units)} unit`}
                    </p>
                </div>
                <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    aria-expanded={open}
                    onClick={() => setOpen(!open)}
                >
                    {open ? 'Tutup' : 'Ubah aturan'}
                </Button>
            </CardHeader>
            <CardContent className="space-y-4" hidden={!open}>
                <form className="space-y-4" onSubmit={submit}>
                    <div className="space-y-3">
                        {CATEGORIES.map((c) => (
                            <fieldset
                                key={c}
                                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
                            >
                                <legend className="mb-2 text-sm font-medium">
                                    {label(c)}
                                </legend>
                                {FIELDS.map(([f, text]) => (
                                    <div key={f} className="space-y-1">
                                        <Label
                                            htmlFor={`rule-${c}-${f}`}
                                        >{`${text} ${label(c)}`}</Label>
                                        <Input
                                            id={`rule-${c}-${f}`}
                                            type="number"
                                            min={
                                                f === 'evaluation_months'
                                                    ? 1
                                                    : 0
                                            }
                                            inputMode="numeric"
                                            className="min-h-11"
                                            value={cats[c][f]}
                                            onChange={(e) =>
                                                setCats({
                                                    ...cats,
                                                    [c]: {
                                                        ...cats[c],
                                                        [f]: e.target.value,
                                                    },
                                                })
                                            }
                                        />
                                        <InputError
                                            message={
                                                errors?.[`categories.${c}.${f}`]
                                            }
                                        />
                                    </div>
                                ))}
                            </fieldset>
                        ))}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1">
                            <Label htmlFor="rule-fleet-points">
                                Poin Fleet
                            </Label>
                            <Input
                                id="rule-fleet-points"
                                type="number"
                                min={0}
                                inputMode="numeric"
                                className="min-h-11"
                                value={fleetPoints}
                                onChange={(e) => setFleetPoints(e.target.value)}
                            />
                            <InputError message={errors?.fleet_points} />
                        </div>
                        <div className="space-y-1">
                            <Label htmlFor="rule-fleet-units">
                                Minimum unit Fleet
                            </Label>
                            <Input
                                id="rule-fleet-units"
                                type="number"
                                min={2}
                                inputMode="numeric"
                                className="min-h-11"
                                value={fleetUnits}
                                onChange={(e) => setFleetUnits(e.target.value)}
                            />
                            <InputError message={errors?.fleet_min_units} />
                        </div>
                        <div className="space-y-1">
                            <Label htmlFor="rule-month">
                                Berlaku mulai bulan
                            </Label>
                            <Input
                                id="rule-month"
                                type="month"
                                min={currentMonth}
                                value={month}
                                className="min-h-11"
                                onChange={(e) => setMonth(e.target.value)}
                            />
                            <InputError message={errors?.effective_month} />
                        </div>
                    </div>
                    <div className="flex justify-end">
                        <Button
                            type="submit"
                            className="min-h-11"
                            disabled={saving || month === ''}
                        >
                            {saving ? 'Menyimpan…' : 'Simpan aturan'}
                        </Button>
                    </div>
                </form>
                <div>
                    <h3 className="mb-2 text-sm font-medium">Riwayat aturan</h3>
                    <ul className="space-y-1 text-sm text-muted-foreground">
                        {history.map((r) => (
                            <li key={r.effective_month}>
                                {monthLabel(r.effective_month)}: Fleet{' '}
                                {number.format(r.fleet_points)} poin, min{' '}
                                {number.format(r.fleet_min_units)} unit;{' '}
                                {CATEGORIES.map(
                                    (c) =>
                                        `${label(c)} ${number.format(r.categories[c].monthly_target)}/bln`,
                                ).join(', ')}
                            </li>
                        ))}
                    </ul>
                </div>
            </CardContent>
        </Card>
    );
}

function SalesRow({
    sales,
    currentMonth,
    recommendation,
}: {
    sales: Sales;
    currentMonth: string;
    recommendation?: Recommendation;
}) {
    const errors = useBagErrors(`sales-${sales.id}`);
    const action = recommendation?.latest_action;
    const proposed = action?.action !== 'out' ? action?.to : null;
    const [open, setOpen] = useState(Boolean(proposed));
    const [showHistory, setShowHistory] = useState(false);
    const [category, setCategory] = useState<string>(
        proposed ?? sales.current ?? 'trainee',
    );
    const [month, setMonth] = useState(currentMonth);
    const [saving, setSaving] = useState(false);
    const next = sales.history.find((h) => h.effective_month > currentMonth);
    // history is newest first: a row starting this month with an older one behind it is a change made this month.
    const now = sales.history.findIndex(
        (h) => h.effective_month <= currentMonth,
    );
    const changedFrom =
        sales.history[now]?.effective_month === currentMonth
            ? sales.history[now + 1]
            : undefined;

    function submit(event: React.FormEvent) {
        event.preventDefault();
        router.post(
            '/dealer-settings/sales-categories',
            { user_id: sales.id, category, effective_month: month },
            {
                preserveScroll: true,
                errorBag: `sales-${sales.id}`,
                onStart: () => setSaving(true),
                onFinish: () => setSaving(false),
                onSuccess: () => setOpen(false),
            },
        );
    }

    function remove(h: Sales['history'][number]) {
        const what = `${label(h.category)} mulai ${monthLabel(h.effective_month)}`;
        if (!window.confirm(`Hapus kategori ${what} untuk ${sales.name}?`))
            return;
        router.delete(`/dealer-settings/sales-categories/${h.id}`, {
            preserveScroll: true,
            errorBag: `sales-${sales.id}`,
        });
    }

    return (
        <li className="space-y-3 py-3">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                        <span className="font-semibold">{sales.name}</span>
                        {!sales.is_active && (
                            <span className="text-xs text-muted-foreground">
                                (nonaktif)
                            </span>
                        )}
                        {sales.current ? (
                            <SalesCategoryBadge
                                category={sales.current}
                                label={label(sales.current)}
                            />
                        ) : (
                            <span className="text-sm text-muted-foreground">
                                Belum ada kategori
                            </span>
                        )}
                        {action && (
                            <span className="inline-flex items-center gap-1.5 font-medium">
                                <ArrowRight
                                    aria-hidden="true"
                                    className="size-4 text-muted-foreground"
                                />
                                {outcomeText(action)}
                            </span>
                        )}
                    </div>
                    {changedFrom && !action && (
                        <p className="text-sm text-muted-foreground">
                            <span className="font-medium text-foreground">
                                Baru diubah
                            </span>{' '}
                            dari {label(changedFrom.category)}, mulai{' '}
                            {monthLabel(currentMonth)}
                        </p>
                    )}
                    {next && !action && (
                        <p className="text-sm text-muted-foreground">
                            Berikutnya {label(next.category)} mulai{' '}
                            {monthLabel(next.effective_month)}
                        </p>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    {sales.history.length > 0 && (
                        <Button
                            type="button"
                            variant="ghost"
                            className="min-h-11"
                            aria-expanded={showHistory}
                            aria-label={`Riwayat kategori ${sales.name}`}
                            onClick={() => setShowHistory(!showHistory)}
                        >
                            Riwayat
                        </Button>
                    )}
                    {action?.action === 'out' ? (
                        <Button asChild variant="outline" className="min-h-11">
                            <Link
                                href={`/users?q=${encodeURIComponent(sales.name)}`}
                            >
                                Buka akun
                            </Link>
                        </Button>
                    ) : (
                        !proposed && (
                            <Button
                                type="button"
                                variant="outline"
                                className="min-h-11"
                                aria-expanded={open}
                                aria-label={`Ubah kategori ${sales.name}`}
                                onClick={() => setOpen(!open)}
                            >
                                {open ? 'Tutup' : 'Ubah'}
                            </Button>
                        )
                    )}
                </div>
            </div>
            {recommendation && action && (
                <div className="space-y-1 text-sm">
                    <p>{action.reason}</p>
                    <p className="text-muted-foreground tabular-nums">
                        Poin per bulan:{' '}
                        {recommendation.period.months
                            .map(
                                (m) =>
                                    `${shortMonth(m.month)} ${number.format(m.points)}`,
                            )
                            .join(' · ')}
                    </p>
                    {action.action === 'out' && (
                        <p className="text-muted-foreground">
                            Nonaktifkan akunnya di halaman Pengguna bila sudah
                            keluar.
                        </p>
                    )}
                </div>
            )}
            {open && (
                <form
                    className="flex flex-wrap items-end gap-3"
                    onSubmit={submit}
                >
                    <div className="min-w-36 space-y-1">
                        <Label htmlFor={`cat-${sales.id}`}>Kategori</Label>
                        <NativeSelect
                            id={`cat-${sales.id}`}
                            aria-label={`Kategori ${sales.name}`}
                            value={category}
                            onChange={(e) => setCategory(e.target.value)}
                        >
                            {CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                    {label(c)}
                                </option>
                            ))}
                        </NativeSelect>
                        <InputError message={errors?.category} />
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor={`cat-month-${sales.id}`}>
                            Mulai bulan
                        </Label>
                        <Input
                            id={`cat-month-${sales.id}`}
                            aria-label={`Mulai bulan ${sales.name}`}
                            type="month"
                            className="min-h-11"
                            value={month}
                            onChange={(e) => setMonth(e.target.value)}
                        />
                        <InputError message={errors?.effective_month} />
                    </div>
                    <Button
                        type="submit"
                        className="min-h-11"
                        aria-label={
                            proposed
                                ? `Tetapkan ${categoryName(category)} untuk ${sales.name}`
                                : `Simpan kategori ${sales.name}`
                        }
                        disabled={saving || month === ''}
                    >
                        {saving
                            ? 'Menyimpan…'
                            : proposed
                              ? 'Tetapkan'
                              : 'Simpan'}
                    </Button>
                </form>
            )}
            {!open && (
                <InputError
                    message={errors?.effective_month ?? errors?.category}
                />
            )}
            {showHistory && (
                <ul className="space-y-1 text-sm">
                    {sales.history.map((h) => (
                        <li
                            key={h.id}
                            className="flex items-center justify-between gap-2"
                        >
                            <span>
                                {label(h.category)} mulai{' '}
                                {monthLabel(h.effective_month)}
                            </span>
                            {h.deletable && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="min-h-11"
                                    aria-label={`Hapus kategori ${label(h.category)} ${sales.name} mulai ${monthLabel(h.effective_month)}`}
                                    onClick={() => remove(h)}
                                >
                                    Hapus
                                </Button>
                            )}
                        </li>
                    ))}
                </ul>
            )}
            <InputError message={errors?.user_id} />
        </li>
    );
}

function Group({
    title,
    action,
    children,
}: {
    title: string;
    action?: React.ReactNode;
    children: React.ReactNode;
}) {
    return (
        <section className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-2">
                <h3 className="text-sm font-semibold">{title}</h3>
                {action}
            </div>
            <ul className="divide-y">{children}</ul>
        </section>
    );
}

export default function SalesPointsSettings({
    rules,
    ruleHistory,
    sales,
    recommendations,
    currentMonth,
}: {
    recommendations: Recommendation[];
    rules: RuleSet | null;
    ruleHistory: RuleSet[];
    sales: Sales[];
    currentMonth: string;
}) {
    const [query, setQuery] = useState('');
    const [approving, setApproving] = useState(false);
    const byUser = new Map(recommendations.map((r) => [r.user_id, r]));
    const shown = sales.filter((s) =>
        s.name.toLowerCase().includes(query.trim().toLowerCase()),
    );
    const decide = shown.filter(
        (s) =>
            byUser.get(s.id) &&
            byUser.get(s.id)!.latest_action.action !== 'out',
    );
    const followUp = shown.filter(
        (s) => byUser.get(s.id)?.latest_action.action === 'out',
    );
    const rest = shown.filter((s) => !byUser.has(s.id));
    const approvable = recommendations.filter(
        (r) => r.latest_action.action !== 'out' && r.latest_action.to,
    ).length;

    function approveAll() {
        if (
            !window.confirm(
                `Tetapkan ${approvable} rekomendasi mulai ${monthLabel(currentMonth)}?`,
            )
        )
            return;
        router.post(
            '/dealer-settings/sales-categories/approve-all',
            {},
            {
                preserveScroll: true,
                onStart: () => setApproving(true),
                onFinish: () => setApproving(false),
            },
        );
    }

    const row = (s: Sales) => (
        <SalesRow
            key={s.id}
            sales={s}
            currentMonth={currentMonth}
            recommendation={byUser.get(s.id)}
        />
    );

    return (
        <DealerSettingsPage
            title="Kategori & Poin Sales"
            description="Tinjau rekomendasi dari evaluasi poin, lalu tetapkan kategori tiap Sales."
        >
            <RulesCard
                rules={rules}
                currentMonth={currentMonth}
                history={ruleHistory}
            />
            <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                    <CardTitle>Kategori Sales</CardTitle>
                    <div className="w-full sm:w-64">
                        <Label htmlFor="sales-search" className="sr-only">
                            Cari Sales
                        </Label>
                        <Input
                            id="sales-search"
                            type="search"
                            placeholder="Cari nama Sales"
                            className="min-h-11"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                        />
                    </div>
                </CardHeader>
                <CardContent className="space-y-6">
                    {recommendations.length === 0 && (
                        <p className="text-sm text-muted-foreground">
                            Belum ada rekomendasi.
                        </p>
                    )}
                    {decide.length > 0 && (
                        <Group
                            title={`Perlu keputusan (${decide.length})`}
                            action={
                                approvable > 0 && (
                                    <Button
                                        type="button"
                                        className="min-h-11"
                                        disabled={approving}
                                        onClick={approveAll}
                                    >
                                        {approving
                                            ? 'Menyimpan…'
                                            : `Setujui semua (${approvable})`}
                                    </Button>
                                )
                            }
                        >
                            {decide.map(row)}
                        </Group>
                    )}
                    {followUp.length > 0 && (
                        <Group
                            title={`Perlu tindak lanjut (${followUp.length})`}
                        >
                            {followUp.map(row)}
                        </Group>
                    )}
                    {sales.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            Belum ada Sales.
                        </p>
                    ) : shown.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            Tidak ada Sales bernama “{query}”.
                        </p>
                    ) : (
                        rest.length > 0 && (
                            <Group
                                title={
                                    byUser.size > 0
                                        ? `Sales lainnya (${rest.length})`
                                        : `Semua Sales (${rest.length})`
                                }
                            >
                                {rest.map(row)}
                            </Group>
                        )
                    )}
                </CardContent>
            </Card>
        </DealerSettingsPage>
    );
}
