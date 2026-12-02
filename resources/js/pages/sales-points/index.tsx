import { Head, Link, router, usePage } from '@inertiajs/react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight } from 'lucide-react';
import { Fragment, useState } from 'react';
import InputError from '@/components/input-error';
import {
    SalesPointBandBadge,
    type SalesPointRow,
} from '@/components/sales-point-band';
import {
    outcomeText,
    SalesCategoryBadge,
    type SalesCategoryKey,
    type SalesEvaluation,
} from '@/components/sales-category-badge';
import { EvaluationProgress } from '@/components/sales-evaluation-progress';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatMonth } from '@/lib/calendar';
import {
    nextSalesPointSort,
    sortSalesPointRows,
    type SalesPointSort,
    type SalesPointSortKey,
} from '@/lib/sales-point-sort';

type Report = {
    month: string;
    careerStartsOn: string | null;
    countsForCareer: boolean;
    rows: SalesPointRow[];
};

const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
const day = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
});
function EvaluationCell({
    evaluation,
}: {
    evaluation: SalesEvaluation | null;
}) {
    if (evaluation === null)
        return <span className="text-muted-foreground">–</span>;
    const { period, outcome, zero_sales: zero } = evaluation;
    const thresholds =
        period.status === 'extension'
            ? [
                  `${evaluation.category === 'trainee' ? 'naik' : 'tetap'} ≥ ${number.format(period.extended_minimum)}`,
              ]
            : [
                  period.stay_minimum !== null &&
                      `tetap ≥ ${number.format(period.stay_minimum)}`,
                  period.promote_minimum !== null &&
                      `naik ≥ ${number.format(period.promote_minimum)}`,
              ].filter(Boolean);
    return (
        <div className="grid gap-1">
            <span className="tabular-nums">
                Bulan {period.month_index}/{period.length} ·{' '}
                {number.format(period.points)} poin
                {thresholds.map((t) => ` · ${t}`).join('')}
            </span>
            {outcome && (
                <Badge variant="secondary" className="w-fit">
                    {outcomeText(outcome)}
                </Badge>
            )}
            {zero.warning && (
                <span className="text-xs text-muted-foreground">
                    {zero.months} bulan tanpa penjualan
                </span>
            )}
        </div>
    );
}

const BANDS = [1, 1.1, 1.2];

function MyPoints({ row }: { row: SalesPointRow }) {
    const { target, points } = row;
    const max = target === null ? 1 : Math.max(target * 1.2, points, 1);
    const at = (value: number) => `${Math.min(100, (value / max) * 100)}%`;
    const next =
        target === null
            ? undefined
            : BANDS.find((k) => (row.percent ?? 0) < k * 100);
    return (
        <div className="grid gap-4">
            <section
                aria-label="Poin bulan ini"
                className="grid gap-3 rounded-xl border bg-card p-5 sm:p-6"
            >
                <div className="flex flex-wrap items-center justify-between gap-2">
                    {row.category_label ? (
                        <SalesCategoryBadge
                            category={row.category as SalesCategoryKey}
                            label={row.category_label}
                        />
                    ) : (
                        <span className="text-sm text-muted-foreground">
                            Belum ada kategori
                        </span>
                    )}
                    <SalesPointBandBadge band={row.band} />
                </div>
                <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="text-4xl font-semibold tabular-nums">
                        {number.format(points)}
                    </span>
                    <span className="text-muted-foreground">
                        {target === null
                            ? 'poin'
                            : `/ target ${number.format(target)} poin`}
                    </span>
                    <span className="ml-auto text-sm text-muted-foreground tabular-nums">
                        {row.percent !== null &&
                            `${number.format(row.percent)}% · `}
                        {number.format(row.units)} unit
                    </span>
                </p>
                {target !== null && (
                    <>
                        <div
                            role="meter"
                            aria-label="Capaian target poin"
                            aria-valuemin={0}
                            aria-valuemax={max}
                            aria-valuenow={points}
                            aria-valuetext={`${number.format(points)} dari ${number.format(target)} poin`}
                            className="relative mt-2 h-3 rounded-full bg-muted"
                        >
                            <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: at(points) }}
                            />
                            {BANDS.map((k) => (
                                <span
                                    key={k}
                                    aria-hidden="true"
                                    className="absolute -top-1 -bottom-1 w-0.5 bg-foreground"
                                    style={{ left: at(target * k) }}
                                />
                            ))}
                        </div>
                        <div
                            aria-hidden="true"
                            className="relative h-4 text-xs text-muted-foreground"
                        >
                            {BANDS.map((k) => (
                                <span
                                    key={k}
                                    className="absolute -translate-x-1/2 last:translate-x-[-100%] max-sm:nth-2:hidden"
                                    style={{ left: at(target * k) }}
                                >
                                    {Math.round(k * 100)}%
                                </span>
                            ))}
                        </div>
                        <p className="font-medium tabular-nums">
                            {next === undefined
                                ? 'Pita tertinggi tercapai.'
                                : `Kurang ${number.format(Math.max(0, target * next - points))} poin untuk ≥ ${Math.round(next * 100)}%`}
                        </p>
                    </>
                )}
            </section>
            <div className="grid gap-4 lg:grid-cols-2">
                {row.evaluation && (
                    <section
                        aria-labelledby="my-evaluation"
                        className="grid content-start gap-3 rounded-xl border bg-card p-5 sm:p-6"
                    >
                        <h2 id="my-evaluation" className="font-semibold">
                            Masa evaluasi
                        </h2>
                        <EvaluationProgress evaluation={row.evaluation} />
                        <div className="border-t pt-3 text-sm">
                            <p className="text-muted-foreground">
                                Poin per bulan
                            </p>
                            <ul
                                aria-label="Poin per bulan"
                                className="mt-1 flex flex-wrap gap-x-4 gap-y-1 tabular-nums"
                            >
                                {row.evaluation.period.months.map((m) => (
                                    <li key={m.month}>
                                        {formatMonth(`${m.month}-01`)}:{' '}
                                        {number.format(m.points)} poin
                                    </li>
                                ))}
                            </ul>
                            <p className="mt-2 text-xs text-muted-foreground">
                                {row.evaluation.outcome?.reason} Evaluasi
                                menghitung semua DO kamu, termasuk dari tim
                                lain, sehingga bisa berbeda dari poin bulan ini.
                            </p>
                        </div>
                    </section>
                )}
                <section
                    aria-labelledby="my-deals"
                    className="grid content-start gap-2 rounded-xl border bg-card p-5 sm:p-6"
                >
                    <h2 id="my-deals" className="font-semibold">
                        DO bulan ini ({row.deals.length})
                    </h2>
                    {row.deals.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            Belum ada DO bulan ini.
                        </p>
                    ) : (
                        <ul
                            aria-label="DO bulan ini"
                            className="divide-y text-sm"
                        >
                            {row.deals.map((deal) => (
                                <li
                                    key={deal.id}
                                    className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5"
                                >
                                    <span className="font-medium">
                                        {deal.vehicle_model}
                                    </span>
                                    <span className="text-muted-foreground">
                                        {day.format(
                                            new Date(
                                                `${deal.done_on}T00:00:00+07:00`,
                                            ),
                                        )}
                                    </span>
                                    {deal.fleet && (
                                        <Badge variant="secondary">Fleet</Badge>
                                    )}
                                    <span className="ml-auto tabular-nums">
                                        {number.format(deal.points)} poin
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
        </div>
    );
}

const cell = 'px-3 py-3 text-right align-top whitespace-nowrap tabular-nums';

function SortHeader({
    label,
    sortKey,
    sort,
    onSort,
    className,
    right = false,
}: {
    label: string;
    sortKey: SalesPointSortKey;
    sort: SalesPointSort | null;
    onSort: (key: SalesPointSortKey) => void;
    className: string;
    right?: boolean;
}) {
    const dir = sort?.key === sortKey ? sort.dir : null;
    const Icon =
        dir === 'asc' ? ArrowUp : dir === 'desc' ? ArrowDown : ArrowUpDown;
    return (
        <th
            scope="col"
            aria-sort={
                dir === 'asc'
                    ? 'ascending'
                    : dir === 'desc'
                      ? 'descending'
                      : undefined
            }
            className={`${className} py-1 font-medium`}
        >
            <button
                type="button"
                onClick={() => onSort(sortKey)}
                className={`inline-flex min-h-11 items-center gap-1 rounded-md hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring ${right ? 'flex-row-reverse' : ''}`}
            >
                {label}
                <Icon aria-hidden="true" className="size-3.5 shrink-0" />
            </button>
        </th>
    );
}

export default function SalesPointsPage({
    report,
    currentMonth,
}: {
    report: Report;
    currentMonth: string;
}) {
    const { auth, errors } = usePage().props;
    const [month, setMonth] = useState(report.month);
    const [open, setOpen] = useState<Record<number, boolean>>({});
    const [sort, setSort] = useState<SalesPointSort | null>(null);
    const onSort = (key: SalesPointSortKey) =>
        setSort(nextSalesPointSort(sort, key));
    const isSales = auth.user.role === 'sales';
    const title = isSales ? 'Poin Saya' : 'Poin Sales';
    return (
        <>
            <Head title={title} />
            <div className="mx-auto w-full max-w-screen-2xl min-w-0 flex-1 px-5 pt-8 pb-28 sm:px-8 sm:pt-10 md:pb-12 lg:px-10">
                <header className="mb-6">
                    <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                        {title}
                    </h1>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                        Poin dari DO terealisasi bulan{' '}
                        {formatMonth(`${report.month}-01`)}, setelah aturan
                        Fleet, dibandingkan target poin kategori yang berlaku
                        bulan itu.
                    </p>
                    <Link
                        href={`/sales-points/rules?month=${report.month}`}
                        className="mt-3 inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4 hover:text-primary"
                    >
                        Lihat target poin dan aturan karier
                    </Link>
                </header>
                <div className="space-y-6">
                    <div className="grid w-fit gap-2">
                        <Label htmlFor="sales-points-month">Bulan</Label>
                        <Input
                            id="sales-points-month"
                            type="month"
                            required
                            max={currentMonth}
                            value={month}
                            aria-invalid={!!errors.month}
                            aria-describedby={
                                errors.month
                                    ? 'sales-points-month-error'
                                    : undefined
                            }
                            className="min-h-11"
                            onChange={(event) => {
                                setMonth(event.target.value);
                                if (event.target.value)
                                    router.get(
                                        '/sales-points',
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
                            id="sales-points-month-error"
                            message={errors.month}
                        />
                    </div>
                    {!report.countsForCareer && (
                        <p
                            role="note"
                            className="rounded-xl border bg-muted/50 p-4 text-sm"
                        >
                            Belum dihitung untuk karier. Poin karier dihitung
                            mulai {formatMonth(report.careerStartsOn!)}.
                        </p>
                    )}
                    {report.rows.length === 0 ? (
                        <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
                            Belum ada Sales untuk ditampilkan.
                        </p>
                    ) : isSales ? (
                        <MyPoints row={report.rows[0]} />
                    ) : (
                        <div
                            role="region"
                            aria-label="Tabel poin Sales"
                            tabIndex={0}
                            className="min-w-0 overflow-x-auto rounded-xl border bg-card"
                        >
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b text-xs text-muted-foreground">
                                        <SortHeader
                                            label="Sales"
                                            sortKey="name"
                                            sort={sort}
                                            onSort={onSort}
                                            className="px-5 text-left"
                                        />
                                        <SortHeader
                                            label="Kategori"
                                            sortKey="category"
                                            sort={sort}
                                            onSort={onSort}
                                            className="px-3 text-left"
                                        />
                                        <th
                                            scope="col"
                                            className="px-3 py-3 text-left font-medium"
                                        >
                                            Evaluasi
                                        </th>
                                        <th
                                            scope="col"
                                            className="px-3 py-3 text-right font-medium"
                                        >
                                            Unit
                                        </th>
                                        <SortHeader
                                            label="Poin"
                                            sortKey="points"
                                            sort={sort}
                                            onSort={onSort}
                                            className="px-3 text-right"
                                            right
                                        />
                                        <th
                                            scope="col"
                                            className="px-3 py-3 text-right font-medium"
                                        >
                                            Target
                                        </th>
                                        <SortHeader
                                            label="Capaian"
                                            sortKey="percent"
                                            sort={sort}
                                            onSort={onSort}
                                            className="px-3 text-right"
                                            right
                                        />
                                        <SortHeader
                                            label="Pita"
                                            sortKey="band"
                                            sort={sort}
                                            onSort={onSort}
                                            className="px-5 text-left"
                                        />
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {sortSalesPointRows(report.rows, sort).map(
                                        (row) => (
                                            <Fragment key={row.user_id}>
                                                <tr>
                                                    <th
                                                        scope="row"
                                                        className="px-5 py-1 text-left align-top font-medium"
                                                    >
                                                        {row.deals.length > 0 ||
                                                        row.evaluation ? (
                                                            <button
                                                                type="button"
                                                                className="-ml-2 flex min-h-11 items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                                                                aria-expanded={
                                                                    !!open[
                                                                        row
                                                                            .user_id
                                                                    ]
                                                                }
                                                                aria-label={`Rincian ${row.name}`}
                                                                onClick={() =>
                                                                    setOpen({
                                                                        ...open,
                                                                        [row.user_id]:
                                                                            !open[
                                                                                row
                                                                                    .user_id
                                                                            ],
                                                                    })
                                                                }
                                                            >
                                                                <ChevronRight
                                                                    aria-hidden="true"
                                                                    className={`size-4 shrink-0 transition-transform motion-reduce:transition-none ${open[row.user_id] ? 'rotate-90' : ''}`}
                                                                />
                                                                {row.name}
                                                            </button>
                                                        ) : (
                                                            <span className="block py-2">
                                                                {row.name}
                                                            </span>
                                                        )}
                                                        {!row.is_active && (
                                                            <span className="block text-xs font-normal text-muted-foreground">
                                                                Nonaktif
                                                            </span>
                                                        )}
                                                    </th>
                                                    <td className="px-3 py-3 align-top">
                                                        {row.category_label ? (
                                                            <SalesCategoryBadge
                                                                category={
                                                                    row.category as SalesCategoryKey
                                                                }
                                                                label={
                                                                    row.category_label
                                                                }
                                                            />
                                                        ) : (
                                                            <span className="text-muted-foreground">
                                                                Belum ada
                                                                kategori
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-3 align-top">
                                                        <EvaluationCell
                                                            evaluation={
                                                                row.evaluation
                                                            }
                                                        />
                                                    </td>
                                                    <td className={cell}>
                                                        {number.format(
                                                            row.units,
                                                        )}
                                                    </td>
                                                    <td
                                                        className={`${cell} font-medium`}
                                                    >
                                                        {number.format(
                                                            row.points,
                                                        )}
                                                    </td>
                                                    <td className={cell}>
                                                        {row.target === null
                                                            ? '–'
                                                            : number.format(
                                                                  row.target,
                                                              )}
                                                    </td>
                                                    <td className={cell}>
                                                        {row.percent === null
                                                            ? '–'
                                                            : `${number.format(row.percent)}%`}
                                                    </td>
                                                    <td className="px-5 py-3 align-top">
                                                        <SalesPointBandBadge
                                                            band={row.band}
                                                        />
                                                    </td>
                                                </tr>
                                                {open[row.user_id] && (
                                                    <tr className="bg-muted/30">
                                                        <td
                                                            colSpan={8}
                                                            className="px-5 py-3 pl-11"
                                                        >
                                                            {row.evaluation && (
                                                                <div className="mb-3 text-sm">
                                                                    <p className="font-medium">
                                                                        Poin per
                                                                        bulan
                                                                        masa
                                                                        evaluasi
                                                                    </p>
                                                                    <ul
                                                                        aria-label={`Poin per bulan ${row.name}`}
                                                                        className="mt-1 flex flex-wrap gap-x-4 gap-y-1 tabular-nums"
                                                                    >
                                                                        {row.evaluation.period.months.map(
                                                                            (
                                                                                m,
                                                                            ) => (
                                                                                <li
                                                                                    key={
                                                                                        m.month
                                                                                    }
                                                                                >
                                                                                    {formatMonth(
                                                                                        `${m.month}-01`,
                                                                                    )}
                                                                                    :{' '}
                                                                                    {number.format(
                                                                                        m.points,
                                                                                    )}{' '}
                                                                                    poin
                                                                                </li>
                                                                            ),
                                                                        )}
                                                                    </ul>
                                                                    <p className="mt-1 text-xs text-muted-foreground">
                                                                        {
                                                                            row
                                                                                .evaluation
                                                                                .outcome
                                                                                ?.reason
                                                                        }{' '}
                                                                        Evaluasi
                                                                        menghitung
                                                                        semua DO
                                                                        Sales
                                                                        ini,
                                                                        termasuk
                                                                        dari tim
                                                                        lain,
                                                                        sehingga
                                                                        bisa
                                                                        berbeda
                                                                        dari
                                                                        kolom
                                                                        Poin.
                                                                    </p>
                                                                </div>
                                                            )}
                                                            {row.deals
                                                                .length ===
                                                                0 && (
                                                                <p className="text-sm text-muted-foreground">
                                                                    Belum ada DO
                                                                    bulan ini.
                                                                </p>
                                                            )}
                                                            {row.deals.length >
                                                                0 && (
                                                                <ul
                                                                    aria-label={`DO ${row.name}`}
                                                                    className="grid gap-2"
                                                                >
                                                                    {row.deals.map(
                                                                        (
                                                                            deal,
                                                                        ) => (
                                                                            <li
                                                                                key={
                                                                                    deal.id
                                                                                }
                                                                                className="flex flex-wrap items-center gap-x-3 gap-y-1"
                                                                            >
                                                                                <span className="font-medium">
                                                                                    {
                                                                                        deal.vehicle_model
                                                                                    }
                                                                                </span>
                                                                                <span className="text-muted-foreground">
                                                                                    DO{' '}
                                                                                    {day.format(
                                                                                        new Date(
                                                                                            `${deal.done_on}T00:00:00+07:00`,
                                                                                        ),
                                                                                    )}
                                                                                </span>
                                                                                <span className="tabular-nums">
                                                                                    {number.format(
                                                                                        deal.points,
                                                                                    )}{' '}
                                                                                    poin
                                                                                </span>
                                                                                {deal.fleet && (
                                                                                    <Badge variant="secondary">
                                                                                        Fleet
                                                                                    </Badge>
                                                                                )}
                                                                            </li>
                                                                        ),
                                                                    )}
                                                                </ul>
                                                            )}
                                                        </td>
                                                    </tr>
                                                )}
                                            </Fragment>
                                        ),
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}

SalesPointsPage.layout = {
    breadcrumbs: [{ title: 'Poin Sales', href: '/sales-points' }],
};
