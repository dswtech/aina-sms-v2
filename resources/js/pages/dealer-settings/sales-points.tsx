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
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';

const CATEGORIES = ['trainee', 'silver', 'gold', 'platinum'] as const;
type Category = (typeof CATEGORIES)[number];
const label = (c: string) => c.charAt(0).toUpperCase() + c.slice(1);
const FIELDS = [
    ['monthly_target', 'Target bulanan', 'poin per bulan'],
    ['evaluation_months', 'Masa evaluasi', 'bulan'],
    ['promote_minimum', 'Naik bila ≥', 'total poin'],
    ['stay_minimum', 'Tetap bila ≥', 'total poin; di bawahnya diperpanjang'],
    ['extended_minimum', 'Turun bila <', 'total poin setelah perpanjangan'],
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
    apply_month: string;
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
                    {rules !== null && (
                        <p className="text-sm text-muted-foreground">
                            Naik bila total poin ≥{' '}
                            {CATEGORIES.filter(
                                (c) =>
                                    rules.categories[c].promote_minimum !==
                                    null,
                            )
                                .map(
                                    (c) =>
                                        `${label(c)} ${number.format(rules.categories[c].promote_minimum!)}`,
                                )
                                .join(', ')}
                        </p>
                    )}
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
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[40rem] text-sm">
                            <caption className="sr-only">
                                Aturan per kategori
                            </caption>
                            <thead>
                                <tr className="border-b text-left align-bottom">
                                    <th
                                        scope="col"
                                        className="py-2 pr-3 font-medium"
                                    >
                                        Kategori
                                    </th>
                                    {FIELDS.map(([f, text, hint]) => (
                                        <th
                                            key={f}
                                            scope="col"
                                            className="px-2 py-2 font-medium"
                                        >
                                            {text}
                                            <span className="block text-xs font-normal text-muted-foreground">
                                                {hint}
                                            </span>
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {CATEGORIES.map((c) => (
                                    <tr key={c} className="border-b align-top">
                                        <th
                                            scope="row"
                                            className="py-2 pr-3 text-left font-medium"
                                        >
                                            {label(c)}
                                        </th>
                                        {FIELDS.map(([f, text]) => (
                                            <td key={f} className="px-2 py-2">
                                                <Input
                                                    id={`rule-${c}-${f}`}
                                                    aria-label={`${text} ${label(c)}`}
                                                    type="number"
                                                    min={
                                                        f ===
                                                        'evaluation_months'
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
                                                                [f]: e.target
                                                                    .value,
                                                            },
                                                        })
                                                    }
                                                />
                                                <InputError
                                                    message={
                                                        errors?.[
                                                            `categories.${c}.${f}`
                                                        ]
                                                    }
                                                />
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <p className="text-sm text-muted-foreground">
                        Ambang dihitung dari total poin selama masa evaluasi.
                        Biarkan kosong bila tidak berlaku, misalnya Platinum
                        tidak bisa naik.
                    </p>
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

// The reason ends with the outcome ("…: naik ke Platinum"), which the row already shows.
const reasonOnly = (reason: string) => reason.replace(/:\s[^:]*$/, '');

function SalesRow({
    sales,
    currentMonth,
    recommendation,
    onSaved,
}: {
    sales: Sales;
    currentMonth: string;
    recommendation?: Recommendation;
    onSaved: (text: string) => void;
}) {
    const errors = useBagErrors(`sales-${sales.id}`);
    const action = recommendation?.latest_action;
    const proposed = action?.action !== 'out' ? action?.to : null;
    const [open, setOpen] = useState(false);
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

    function save(to: string, from: string) {
        router.post(
            '/dealer-settings/sales-categories',
            { user_id: sales.id, category: to, effective_month: from },
            {
                preserveScroll: true,
                errorBag: `sales-${sales.id}`,
                onStart: () => setSaving(true),
                onFinish: () => setSaving(false),
                onSuccess: () => {
                    setOpen(false);
                    onSaved(
                        `${sales.name}: ${label(to)} mulai ${monthLabel(from)}.`,
                    );
                },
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
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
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
                            <span className="text-muted-foreground">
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
                    {recommendation && action && (
                        <p className="text-sm text-muted-foreground tabular-nums">
                            {reasonOnly(action.reason)} · Poin per bulan:{' '}
                            {recommendation.period.months
                                .map(
                                    (m) =>
                                        `${shortMonth(m.month)} ${number.format(m.points)}`,
                                )
                                .join(' · ')}
                        </p>
                    )}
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
                <div className="flex flex-wrap items-center gap-1 sm:shrink-0 sm:justify-end">
                    {proposed && !open && (
                        <Button
                            type="button"
                            variant="secondary"
                            className="min-h-11 px-3"
                            disabled={saving}
                            aria-label={`Tetapkan ${categoryName(proposed)} untuk ${sales.name}`}
                            onClick={() =>
                                save(proposed, recommendation!.apply_month)
                            }
                        >
                            {saving
                                ? 'Menyimpan…'
                                : `Tetapkan ${categoryName(proposed)}`}
                        </Button>
                    )}
                    {action?.action === 'out' ? (
                        <Button
                            asChild
                            variant="outline"
                            className="min-h-11 px-3"
                        >
                            <Link
                                href={`/users?q=${encodeURIComponent(sales.name)}`}
                            >
                                Buka akun
                            </Link>
                        </Button>
                    ) : (
                        <Button
                            type="button"
                            variant="outline"
                            className="min-h-11 px-3"
                            aria-expanded={open}
                            aria-label={`Ubah kategori ${sales.name}`}
                            onClick={() => setOpen(!open)}
                        >
                            {open ? 'Tutup' : 'Ubah'}
                        </Button>
                    )}
                    {sales.history.length > 0 && (
                        <Button
                            type="button"
                            variant="ghost"
                            className="min-h-11 px-3"
                            aria-expanded={showHistory}
                            aria-label={`Riwayat kategori ${sales.name}`}
                            onClick={() => setShowHistory(!showHistory)}
                        >
                            Riwayat
                        </Button>
                    )}
                </div>
            </div>
            {open && (
                <form
                    className="flex flex-wrap items-end gap-3"
                    onSubmit={(event) => {
                        event.preventDefault();
                        save(category, month);
                    }}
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
                            // the first category may start before this month; later changes may not
                            min={
                                sales.history.length > 0
                                    ? currentMonth
                                    : undefined
                            }
                            className="min-h-11"
                            value={month}
                            onChange={(e) => setMonth(e.target.value)}
                        />
                        <InputError message={errors?.effective_month} />
                    </div>
                    <Button
                        type="submit"
                        className="min-h-11"
                        aria-label={`Simpan kategori ${sales.name}`}
                        disabled={saving || month === ''}
                    >
                        {saving ? 'Menyimpan…' : 'Simpan'}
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
    note,
    action,
    collapsed,
    onToggle,
    children,
}: {
    title: string;
    note?: string;
    action?: React.ReactNode;
    collapsed?: boolean;
    onToggle?: () => void;
    children: React.ReactNode;
}) {
    return (
        <section className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-2">
                <div className="space-y-0.5">
                    <h3 className="text-sm font-semibold">{title}</h3>
                    {note && (
                        <p className="text-sm text-muted-foreground">{note}</p>
                    )}
                </div>
                {action}
                {onToggle && (
                    <Button
                        type="button"
                        variant="ghost"
                        className="min-h-11"
                        aria-expanded={!collapsed}
                        onClick={onToggle}
                    >
                        {collapsed ? 'Tampilkan' : 'Sembunyikan'}
                    </Button>
                )}
            </div>
            {!collapsed && <ul className="divide-y">{children}</ul>}
        </section>
    );
}

function ApproveAllDialog({
    items,
    sales,
    currentMonth,
}: {
    items: Recommendation[];
    sales: Sales[];
    currentMonth: string;
}) {
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const current = (id: number) => sales.find((s) => s.id === id)?.current;

    function approve() {
        router.post(
            '/dealer-settings/sales-categories/approve-all',
            {},
            {
                preserveScroll: true,
                onStart: () => setSaving(true),
                onFinish: () => setSaving(false),
                onSuccess: () => setOpen(false),
            },
        );
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button type="button" className="min-h-11">
                    Tetapkan {items.length} rekomendasi
                </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>
                        Tetapkan {items.length} rekomendasi mulai{' '}
                        {monthLabel(currentMonth)}?
                    </DialogTitle>
                    <DialogDescription>
                        Kategori yang sudah berlaku bulan ini tidak dapat
                        dihapus. Rekomendasi Freelance/keluar tidak ikut
                        ditetapkan.
                    </DialogDescription>
                </DialogHeader>
                <ul className="divide-y text-sm">
                    {items.map((r) => {
                        const from = current(r.user_id);
                        return (
                            <li
                                key={r.user_id}
                                className="flex flex-wrap items-center justify-between gap-2 py-2"
                            >
                                <span className="font-medium">{r.name}</span>
                                <span className="inline-flex items-center gap-1.5">
                                    {from ? label(from) : 'Belum ada'}
                                    <ArrowRight
                                        aria-label="menjadi"
                                        className="size-4 text-muted-foreground"
                                    />
                                    <span className="font-medium">
                                        {categoryName(r.latest_action.to)}
                                    </span>
                                </span>
                            </li>
                        );
                    })}
                </ul>
                <DialogFooter>
                    <DialogClose asChild>
                        <Button
                            type="button"
                            variant="outline"
                            className="min-h-11"
                        >
                            Batal
                        </Button>
                    </DialogClose>
                    <Button
                        type="button"
                        className="min-h-11"
                        disabled={saving}
                        onClick={approve}
                    >
                        {saving ? 'Menyimpan…' : 'Tetapkan semua'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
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
    const [status, setStatus] = useState('');
    const [showRest, setShowRest] = useState(false);
    const byUser = new Map(recommendations.map((r) => [r.user_id, r]));
    const search = query.trim().toLowerCase();
    const shown = sales.filter((s) => s.name.toLowerCase().includes(search));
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
    );
    const queued = decide.length + followUp.length > 0;
    // While a queue waits, the rest stays folded unless the Admin opens it or searches.
    const restCollapsed = queued && !showRest && search === '';

    const row = (s: Sales) => (
        <SalesRow
            key={s.id}
            sales={s}
            currentMonth={currentMonth}
            recommendation={byUser.get(s.id)}
            onSaved={setStatus}
        />
    );

    return (
        <DealerSettingsPage
            title="Kategori & Poin Sales"
            description={
                recommendations.length > 0
                    ? 'Tinjau rekomendasi dari evaluasi poin, lalu tetapkan kategori tiap Sales.'
                    : 'Atur kategori tiap Sales. Rekomendasi muncul mulai tanggal 6 setelah masa evaluasi berakhir.'
            }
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
                    <p
                        role="status"
                        className="text-sm font-medium empty:hidden"
                    >
                        {status && `Tersimpan. ${status}`}
                    </p>
                    {recommendations.length === 0 && (
                        <p className="text-sm text-muted-foreground">
                            Belum ada rekomendasi.
                        </p>
                    )}
                    {decide.length > 0 && (
                        <Group
                            title={`Perlu keputusan (${decide.length})`}
                            action={
                                approvable.length > 0 && (
                                    <ApproveAllDialog
                                        items={approvable}
                                        sales={sales}
                                        currentMonth={currentMonth}
                                    />
                                )
                            }
                        >
                            {decide.map(row)}
                        </Group>
                    )}
                    {followUp.length > 0 && (
                        <Group
                            title={`Perlu tindak lanjut (${followUp.length})`}
                            note="Nonaktifkan akunnya di halaman Pengguna bila Sales sudah keluar."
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
                                        ? `Tidak perlu tindakan (${rest.length})`
                                        : `Semua Sales (${rest.length})`
                                }
                                collapsed={restCollapsed}
                                onToggle={
                                    queued && search === ''
                                        ? () => setShowRest(!showRest)
                                        : undefined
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
