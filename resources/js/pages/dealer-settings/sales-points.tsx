import { router, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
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
type Prefill = { userId: number; category: string; nonce: number };

function RecommendationsCard({
    recommendations,
    sales,
    onAssign,
}: {
    recommendations: Recommendation[];
    sales: Sales[];
    onAssign: (userId: number, category: string) => void;
}) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>Rekomendasi</CardTitle>
            </CardHeader>
            <CardContent>
                {recommendations.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        Belum ada rekomendasi.
                    </p>
                ) : (
                    <ul className="space-y-3">
                        {recommendations.map((r) => {
                            const a = r.latest_action;
                            const history =
                                sales.find((s) => s.id === r.user_id)
                                    ?.history ?? [];
                            return (
                                <li
                                    key={r.user_id}
                                    className="space-y-2 rounded-md border p-3"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="flex flex-wrap items-center gap-2 font-medium">
                                            {r.name}
                                            <SalesCategoryBadge
                                                category={r.category}
                                                label={categoryName(r.category)}
                                            />
                                        </span>
                                        <span className="text-sm font-medium">
                                            {outcomeText(a)}
                                        </span>
                                    </div>
                                    <p className="text-sm">{a.reason}</p>
                                    <p className="text-sm text-muted-foreground">
                                        Poin per bulan:{' '}
                                        {r.period.months
                                            .map(
                                                (m) =>
                                                    `${monthLabel(m.month)} ${number.format(m.points)}`,
                                            )
                                            .join(', ')}
                                    </p>
                                    {history.length > 0 && (
                                        <p className="text-sm text-muted-foreground">
                                            Riwayat:{' '}
                                            {[...history]
                                                .reverse()
                                                .map(
                                                    (h) =>
                                                        `${label(h.category)} mulai ${monthLabel(h.effective_month)}`,
                                                )
                                                .join(', ')}
                                        </p>
                                    )}
                                    {a.action !== 'out' && a.to && (
                                        <Button
                                            type="button"
                                            className="min-h-11"
                                            aria-label={`Tetapkan ${categoryName(a.to)} untuk ${r.name}`}
                                            onClick={() =>
                                                onAssign(r.user_id, a.to!)
                                            }
                                        >
                                            Tetapkan
                                        </Button>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </CardContent>
        </Card>
    );
}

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
            <CardHeader>
                <CardTitle>Aturan kategori</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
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
    prefill,
}: {
    sales: Sales;
    currentMonth: string;
    prefill: Prefill | null;
}) {
    const errors = useBagErrors(`sales-${sales.id}`);
    const [category, setCategory] = useState<string>(
        sales.current ?? 'trainee',
    );
    const [month, setMonth] = useState(currentMonth);
    const [saving, setSaving] = useState(false);
    const select = useRef<HTMLSelectElement>(null);

    // "Tetapkan" on a recommendation fills this form; Admin still presses Simpan.
    useEffect(() => {
        if (prefill?.userId !== sales.id) return;
        setCategory(prefill.category);
        setMonth(currentMonth);
        select.current?.scrollIntoView({ block: 'center' });
        select.current?.focus();
    }, [prefill, sales.id, currentMonth]);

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
            },
        );
    }

    return (
        <li className="space-y-3 rounded-md border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">
                    {sales.name}
                    {!sales.is_active && (
                        <span className="ml-2 text-xs text-muted-foreground">
                            (nonaktif)
                        </span>
                    )}
                </span>
                <span className="text-sm">
                    Saat ini:{' '}
                    {sales.current ? label(sales.current) : 'Belum ada'}
                </span>
            </div>
            <form className="flex flex-wrap items-end gap-3" onSubmit={submit}>
                <div className="min-w-36 space-y-1">
                    <Label
                        htmlFor={`cat-${sales.id}`}
                    >{`Kategori ${sales.name}`}</Label>
                    <NativeSelect
                        id={`cat-${sales.id}`}
                        ref={select}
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
                    <Label
                        htmlFor={`cat-month-${sales.id}`}
                    >{`Mulai bulan ${sales.name}`}</Label>
                    <Input
                        id={`cat-month-${sales.id}`}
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
                    aria-label={`Simpan kategori ${sales.name}`}
                    disabled={saving || month === ''}
                >
                    Simpan
                </Button>
            </form>
            {sales.history.length > 0 && (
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
                                    onClick={() =>
                                        router.delete(
                                            `/dealer-settings/sales-categories/${h.id}`,
                                            {
                                                preserveScroll: true,
                                                errorBag: `sales-${sales.id}`,
                                            },
                                        )
                                    }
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
    const [prefill, setPrefill] = useState<Prefill | null>(null);

    return (
        <DealerSettingsPage title="Kategori & Poin Sales">
            <RecommendationsCard
                recommendations={recommendations}
                sales={sales}
                onAssign={(userId, category) =>
                    setPrefill({ userId, category, nonce: Date.now() })
                }
            />
            <RulesCard
                rules={rules}
                currentMonth={currentMonth}
                history={ruleHistory}
            />
            <Card>
                <CardHeader>
                    <CardTitle>Kategori Sales</CardTitle>
                </CardHeader>
                <CardContent>
                    {sales.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            Belum ada Sales.
                        </p>
                    ) : (
                        <ul className="space-y-3">
                            {sales.map((s) => (
                                <SalesRow
                                    key={s.id}
                                    sales={s}
                                    currentMonth={currentMonth}
                                    prefill={prefill}
                                />
                            ))}
                        </ul>
                    )}
                </CardContent>
            </Card>
        </DealerSettingsPage>
    );
}
