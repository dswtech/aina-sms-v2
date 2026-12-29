import { Head, Link, router, usePage } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import InputError from '@/components/input-error';
import {
    SalesCategoryBadge,
    type SalesCategoryKey,
} from '@/components/sales-category-badge';
import { SALES_POINT_BAND_LABELS } from '@/components/sales-point-band';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatMonth } from '@/lib/calendar';

type Rules = {
    effectiveMonth: string;
    fleetPoints: number;
    fleetMinUnits: number;
    categories: {
        category: SalesCategoryKey;
        label: string;
        monthly_target: number | null;
        evaluation_months: number | null;
        promote_minimum: number | null;
        stay_minimum: number | null;
        extended_minimum: number | null;
    }[];
};

const number = new Intl.NumberFormat('id-ID');
const amount = (value: number | null, unit: string) =>
    value === null ? '–' : `${number.format(value)} ${unit}`;
const head = 'px-3 py-3 text-right font-medium';
const cell = 'px-3 py-3 text-right whitespace-nowrap tabular-nums';
const box = 'min-w-0 overflow-x-auto rounded-xl border bg-card';

const UP: Partial<Record<SalesCategoryKey, string>> = {
    trainee: 'Silver',
    silver: 'Gold',
    gold: 'Platinum',
};
const DOWN: Partial<Record<SalesCategoryKey, string>> = {
    silver: 'Trainee',
    gold: 'Silver',
    platinum: 'Gold',
};
const poin = (value: number) => `${number.format(value)} poin`;

// Mirrors SalesEvaluation::decide and decideExtension on the server.
function periodEnd(c: Rules['categories'][number]) {
    const below = c.stay_minimum ?? c.promote_minimum;
    return [
        c.promote_minimum !== null &&
            UP[c.category] !== undefined &&
            `≥ ${poin(c.promote_minimum)}: naik ke ${UP[c.category]}.`,
        c.stay_minimum !== null &&
            `≥ ${poin(c.stay_minimum)}: tetap ${c.label}.`,
        below !== null && `< ${poin(below)}: diperpanjang 1 bulan.`,
    ].filter((line): line is string => typeof line === 'string');
}

function extensionEnd(c: Rules['categories'][number]) {
    if (c.extended_minimum === null) return ['–'];
    const min = poin(c.extended_minimum);
    if (c.category === 'trainee')
        return [`≥ ${min}: naik ke Silver.`, `< ${min}: keluar (Freelance).`];
    const down =
        c.category === 'silver'
            ? 'turun ke Trainee, atau keluar (Freelance) bila pernah turun dari Silver ke Trainee'
            : `turun ke ${DOWN[c.category]}`;
    return [`≥ ${min}: tetap ${c.label}.`, `< ${min}: ${down}.`];
}

function Lines({ lines }: { lines: string[] }) {
    return lines.map((line) => (
        <span key={line} className="block">
            {line}
        </span>
    ));
}

const GENERAL = [
    [
        'Masa evaluasi',
        'Dimulai pada bulan mulai kategori, paling awal bulan mulai karier, dan memakai aturan bulan pertama masa itu. Masa berikutnya langsung menyusul selama kategori tidak berubah.',
    ],
    [
        'Tanpa penjualan',
        'Silver, Gold, dan Platinum mendapat peringatan setelah 1 bulan tanpa DO dan rekomendasi keluar (Freelance) setelah 2 bulan berturut-turut, tanpa menunggu akhir masa. Satu bulan baru dihitung selesai mulai tanggal 6 bulan berikutnya.',
    ],
    [
        'Keputusan',
        'Hasil evaluasi hanya rekomendasi untuk Admin. Sistem tidak mengubah kategori Sales sendiri.',
    ],
] as const;

export default function SalesPointRulesPage({
    month: initialMonth,
    currentMonth,
    careerStartsOn,
    rules,
}: {
    month: string;
    currentMonth: string;
    careerStartsOn: string | null;
    rules: Rules | null;
}) {
    const { errors } = usePage().props;
    const [month, setMonth] = useState(initialMonth);
    return (
        <>
            <Head title="Aturan Poin Sales" />
            <div className="mx-auto w-full max-w-screen-2xl min-w-0 flex-1 px-5 pt-8 pb-28 sm:px-8 sm:pt-10 md:pb-12 lg:px-10">
                <Link
                    href={`/sales-points?month=${initialMonth}`}
                    className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                    <ArrowLeft aria-hidden="true" className="size-4" />
                    Kembali ke Poin Sales
                </Link>
                <header className="mt-2 mb-6">
                    <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                        Aturan Poin Sales
                    </h1>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                        Aturan kategori yang berlaku bulan{' '}
                        {formatMonth(`${initialMonth}-01`)}
                        {rules &&
                            `, dari rule set mulai ${formatMonth(`${rules.effectiveMonth}-01`)}`}
                        .
                    </p>
                </header>
                <div className="space-y-8">
                    <div className="grid w-fit gap-2">
                        <Label htmlFor="sales-point-rules-month">Bulan</Label>
                        <Input
                            id="sales-point-rules-month"
                            type="month"
                            required
                            max={currentMonth}
                            value={month}
                            aria-invalid={!!errors.month}
                            aria-describedby={
                                errors.month
                                    ? 'sales-point-rules-month-error'
                                    : undefined
                            }
                            className="min-h-11"
                            onChange={(event) => {
                                setMonth(event.target.value);
                                if (event.target.value)
                                    router.get(
                                        '/sales-points/rules',
                                        { month: event.target.value },
                                        {
                                            preserveState: true,
                                            preserveScroll: true,
                                            replace: true,
                                        },
                                    );
                            }}
                        />
                        <InputError
                            id="sales-point-rules-month-error"
                            message={errors.month}
                        />
                    </div>
                    {rules === null ? (
                        <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
                            Belum ada aturan poin yang berlaku bulan ini.
                        </p>
                    ) : (
                        <>
                            <section className="space-y-3">
                                <h2
                                    id="sales-point-targets"
                                    className="text-lg font-semibold"
                                >
                                    Target poin per masa evaluasi
                                </h2>
                                <div
                                    role="region"
                                    aria-labelledby="sales-point-targets"
                                    tabIndex={0}
                                    className={box}
                                >
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="border-b text-xs text-muted-foreground">
                                                <th
                                                    scope="col"
                                                    className="px-5 py-3 text-left font-medium"
                                                >
                                                    Kategori
                                                </th>
                                                <th
                                                    scope="col"
                                                    className={head}
                                                >
                                                    Target per bulan
                                                </th>
                                                <th
                                                    scope="col"
                                                    className={head}
                                                >
                                                    Masa evaluasi
                                                </th>
                                                <th
                                                    scope="col"
                                                    className={head}
                                                >
                                                    Naik bila ≥
                                                </th>
                                                <th
                                                    scope="col"
                                                    className={head}
                                                >
                                                    Tetap bila ≥
                                                </th>
                                                <th
                                                    scope="col"
                                                    className={`${head} pr-5`}
                                                >
                                                    Setelah perpanjangan ≥
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y">
                                            {rules.categories.map((c) => (
                                                <tr key={c.category}>
                                                    <th
                                                        scope="row"
                                                        className="px-5 py-3 text-left"
                                                    >
                                                        <SalesCategoryBadge
                                                            category={
                                                                c.category
                                                            }
                                                            label={c.label}
                                                        />
                                                    </th>
                                                    <td className={cell}>
                                                        {amount(
                                                            c.monthly_target,
                                                            'poin',
                                                        )}
                                                    </td>
                                                    <td className={cell}>
                                                        {amount(
                                                            c.evaluation_months,
                                                            'bulan',
                                                        )}
                                                    </td>
                                                    <td className={cell}>
                                                        {amount(
                                                            c.promote_minimum,
                                                            'poin',
                                                        )}
                                                    </td>
                                                    <td className={cell}>
                                                        {amount(
                                                            c.stay_minimum,
                                                            'poin',
                                                        )}
                                                    </td>
                                                    <td
                                                        className={`${cell} pr-5`}
                                                    >
                                                        {amount(
                                                            c.extended_minimum,
                                                            'poin',
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <p className="text-sm text-muted-foreground">
                                    Batas dihitung dari total poin selama masa
                                    evaluasi. “–” berarti tidak berlaku untuk
                                    kategori itu.
                                </p>
                            </section>
                            <section className="space-y-3">
                                <h2
                                    id="sales-point-career"
                                    className="text-lg font-semibold"
                                >
                                    Aturan karier
                                </h2>
                                <div
                                    role="region"
                                    aria-labelledby="sales-point-career"
                                    tabIndex={0}
                                    className={box}
                                >
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="border-b text-xs text-muted-foreground">
                                                <th
                                                    scope="col"
                                                    className="px-5 py-3 text-left font-medium"
                                                >
                                                    Kategori
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="w-[45%] px-5 py-3 text-left font-medium"
                                                >
                                                    Akhir masa evaluasi
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="w-[45%] px-5 py-3 text-left font-medium"
                                                >
                                                    Akhir perpanjangan
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y [&_td]:px-5 [&_td]:py-3 [&_td]:align-top [&_th]:px-5 [&_th]:py-3 [&_th]:text-left [&_th]:align-top [&_th]:font-medium">
                                            {rules.categories.map((c) => (
                                                <tr key={c.category}>
                                                    <th scope="row">
                                                        <SalesCategoryBadge
                                                            category={
                                                                c.category
                                                            }
                                                            label={c.label}
                                                        />
                                                    </th>
                                                    <td>
                                                        <Lines
                                                            lines={[
                                                                ...(c.evaluation_months ===
                                                                null
                                                                    ? []
                                                                    : [
                                                                          `Setelah ${c.evaluation_months} bulan:`,
                                                                      ]),
                                                                ...periodEnd(c),
                                                            ]}
                                                        />
                                                    </td>
                                                    <td>
                                                        <Lines
                                                            lines={extensionEnd(
                                                                c,
                                                            )}
                                                        />
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <p className="text-sm text-muted-foreground">
                                    Poin dihitung dari total masa evaluasi;
                                    perpanjangan menambah 1 bulan ke masa itu.
                                </p>
                            </section>
                            <section className="space-y-3">
                                <h2
                                    id="sales-point-general"
                                    className="text-lg font-semibold"
                                >
                                    Ketentuan umum
                                </h2>
                                <div
                                    role="region"
                                    aria-labelledby="sales-point-general"
                                    tabIndex={0}
                                    className={box}
                                >
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="border-b text-xs text-muted-foreground">
                                                <th
                                                    scope="col"
                                                    className="px-5 py-3 text-left font-medium"
                                                >
                                                    Aturan
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="px-5 py-3 text-left font-medium"
                                                >
                                                    Ketentuan
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y [&_td]:px-5 [&_td]:py-3 [&_th]:px-5 [&_th]:py-3 [&_th]:text-left [&_th]:align-top [&_th]:font-medium">
                                            <tr>
                                                <th scope="row">
                                                    Poin dihitung untuk karier
                                                </th>
                                                <td>
                                                    {careerStartsOn
                                                        ? `Mulai ${formatMonth(careerStartsOn)}`
                                                        : 'Semua bulan'}
                                                </td>
                                            </tr>
                                            {GENERAL.map(([rule, text]) => (
                                                <tr key={rule}>
                                                    <th scope="row">{rule}</th>
                                                    <td>{text}</td>
                                                </tr>
                                            ))}
                                            <tr>
                                                <th scope="row">
                                                    Capaian bulanan
                                                </th>
                                                <td>
                                                    Poin bulan itu dibagi target
                                                    per bulan. Pita:{' '}
                                                    {Object.values(
                                                        SALES_POINT_BAND_LABELS,
                                                    ).join(' · ')}
                                                    .
                                                </td>
                                            </tr>
                                            <tr>
                                                <th scope="row">Fleet</th>
                                                <td>
                                                    {number.format(
                                                        rules.fleetMinUnits,
                                                    )}{' '}
                                                    DO atau lebih untuk
                                                    pelanggan yang sama dalam
                                                    satu bulan bernilai{' '}
                                                    {number.format(
                                                        rules.fleetPoints,
                                                    )}{' '}
                                                    poin per DO, menggantikan
                                                    poin model.
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            </section>
                        </>
                    )}
                </div>
            </div>
        </>
    );
}

SalesPointRulesPage.layout = {
    breadcrumbs: [
        { title: 'Poin Sales', href: '/sales-points' },
        { title: 'Aturan', href: '/sales-points/rules' },
    ],
};
