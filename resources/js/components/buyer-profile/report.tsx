import { router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { ChartExportMenu } from '@/components/chart-export-menu';
import { FilterPanel } from '@/components/filter-panel';
import InputError from '@/components/input-error';
import { BarRow } from '@/components/mapping-area/bar-row';
import { MonthRangeFields } from '@/components/month-range-fields';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { formatShare } from '@/lib/area-map';
import { ageCoverageWarning, makeBuyerChartExports } from '@/lib/chart-export';
import type { BuyerProfileData, ChartExportData } from '@/lib/chart-export';
import { formatMonthRange, monthRangeError } from '@/lib/month-range';

type Shape = 'bar' | 'donut';
type Row = BuyerProfileData['age'][number];

const number = new Intl.NumberFormat('id-ID');

const tint = (strength: number) =>
    `color-mix(in oklab, var(--primary) ${strength}%, var(--card))`;

/** `ordered` rows (age) deepen with position; the others only need to be told apart. */
function rowColor(rows: Row[], index: number, ordered: boolean) {
    if (rows[index].id === 'unknown') return 'var(--muted-foreground)';
    if (ordered) return tint(28 + index * 9);
    return ['var(--primary)', 'var(--foreground)', tint(45)][index];
}

function Bars({
    rows,
    total,
    ordered,
}: {
    rows: Row[];
    total: number;
    ordered: boolean;
}) {
    // A large unknown group would flatten the ages, so it is left out of their scale.
    const scaled = ordered ? rows.filter((row) => row.id !== 'unknown') : rows;
    const maximum = Math.max(...scaled.map((row) => row.count));
    return (
        <ul className={`mt-5 ${ordered ? 'space-y-1.5' : 'space-y-3'}`}>
            {rows.map((row) => (
                <li
                    key={row.id}
                    className={
                        row.id === 'unknown'
                            ? 'border-t pt-3 text-muted-foreground'
                            : undefined
                    }
                >
                    <BarRow
                        label={row.label}
                        parts={[
                            {
                                count: row.count,
                                color:
                                    row.id === 'unknown'
                                        ? 'var(--muted-foreground)'
                                        : 'var(--primary)',
                            },
                        ]}
                        maximum={
                            ordered && row.id === 'unknown' ? Infinity : maximum
                        }
                        total={total}
                        // Its row has no bar, so the long label gets the room.
                        compact={ordered && row.id !== 'unknown'}
                        stacked={!ordered}
                    />
                </li>
            ))}
        </ul>
    );
}

function Donut({
    rows,
    total,
    ordered,
}: {
    rows: Row[];
    total: number;
    ordered: boolean;
}) {
    const circumference = 2 * Math.PI * 80;
    // Slices are separated only when there is more than one of them.
    const gap = rows.filter((row) => row.count > 0).length > 1 ? 2 : 0;
    return (
        <div
            className={
                ordered
                    ? 'xl:flex xl:items-center xl:justify-center xl:gap-12'
                    : ''
            }
        >
            <div className="flex justify-center py-5 xl:shrink-0">
                <svg
                    viewBox="0 0 200 200"
                    role="img"
                    aria-label={rows
                        .map(
                            (row) =>
                                `${row.label}: ${row.count} pembeli, ${formatShare(row.count, total)}`,
                        )
                        .join('. ')}
                    className="size-48"
                >
                    {rows.map((row, index) => {
                        const length = (row.count / total) * circumference;
                        const preceding =
                            (rows
                                .slice(0, index)
                                .reduce((sum, r) => sum + r.count, 0) /
                                total) *
                            circumference;
                        return (
                            row.count > 0 && (
                                <circle
                                    key={row.id}
                                    cx="100"
                                    cy="100"
                                    r="80"
                                    fill="none"
                                    stroke={rowColor(rows, index, ordered)}
                                    strokeWidth="30"
                                    strokeDasharray={`${Math.max(1, length - gap)} ${circumference}`}
                                    strokeDashoffset={-preceding}
                                    transform="rotate(-90 100 100)"
                                />
                            )
                        );
                    })}
                    <text
                        x="100"
                        y="96"
                        textAnchor="middle"
                        fill="currentColor"
                        className="text-3xl font-semibold"
                    >
                        {number.format(total)}
                    </text>
                    <text
                        x="100"
                        y="118"
                        textAnchor="middle"
                        fill="var(--muted-foreground)"
                        className="text-xs"
                    >
                        DO
                    </text>
                </svg>
            </div>
            <dl className={`flex-1 space-y-2 ${ordered ? 'xl:max-w-md' : ''}`}>
                {rows.map((row, index) => (
                    <div
                        key={row.id}
                        className="flex items-center gap-3 text-sm"
                    >
                        <span
                            className="size-2.5 shrink-0 rounded-sm"
                            style={{
                                background: rowColor(rows, index, ordered),
                            }}
                            aria-hidden="true"
                        />
                        <dt className="flex-1">{row.label}</dt>
                        <dd className="flex gap-3 tabular-nums">
                            <span className="font-medium">
                                {number.format(row.count)}
                            </span>
                            <span className="w-14 text-right text-muted-foreground">
                                {formatShare(row.count, total)}
                            </span>
                        </dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}

function ChartCard({
    title,
    rows,
    total,
    shape,
    chart,
    ordered = false,
    emptyNote,
    warning,
}: {
    title: string;
    rows: Row[];
    total: number;
    shape: Shape;
    chart: ChartExportData;
    ordered?: boolean;
    emptyNote?: string;
    warning?: string;
}) {
    return (
        <section
            aria-label={title}
            className="flex min-w-0 flex-col rounded-xl border bg-card p-5 sm:p-6"
        >
            <div className="flex items-center justify-between gap-3">
                <h2 className="font-semibold">{title}</h2>
                <ChartExportMenu chart={chart} />
            </div>
            {warning && !emptyNote && (
                <p className="mt-3 rounded-md border bg-muted px-3 py-2 text-sm leading-5">
                    {warning} Lengkapi di detail transaksi.
                </p>
            )}
            {emptyNote ? (
                <p className="py-12 text-center text-sm text-muted-foreground">
                    {emptyNote}
                </p>
            ) : shape === 'donut' ? (
                <Donut rows={rows} total={total} ordered={ordered} />
            ) : (
                <Bars rows={rows} total={total} ordered={ordered} />
            )}
        </section>
    );
}

export function BuyerProfileReport({
    report: data,
}: {
    report: BuyerProfileData;
}) {
    const [period, setPeriod] = useState(data.from);
    const [endPeriod, setEndPeriod] = useState(data.to);
    const [shape, setShape] = useState<Shape>('bar');
    const { errors } = usePage().props;
    const visit = (from: string, to: string, model: string) =>
        router.get(
            '/analytics/buyer-profile',
            { from, to, ...(model ? { model } : {}) },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    const periodLabel = formatMonthRange(data.from, data.to);
    const charts = makeBuyerChartExports(
        {
            from: data.from,
            to: data.to,
            periodLabel,
            mode: 'do',
            synthetic: false,
        },
        data,
        shape,
    );
    const known = data.age.filter((row) => row.id !== 'unknown');
    const knownTotal = known.reduce((sum, row) => sum + row.count, 0);
    // Ties keep the youngest group: rows arrive youngest first.
    const top = known.reduce((best, row) =>
        row.count > best.count ? row : best,
    );

    return (
        <div className="space-y-6">
            <FilterPanel
                iconOnly
                collapseOnMobile
                title="Filter profil pembeli"
                summary={`${periodLabel} · ${data.model ?? 'Semua model'}`}
            >
                <div className="grid items-end gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] xl:gap-6">
                    <MonthRangeFields
                        id="buyer-period"
                        from={period}
                        to={endPeriod}
                        onChange={(from, to) => {
                            setPeriod(from);
                            setEndPeriod(to);
                            if (!monthRangeError(from, to))
                                visit(from, to, data.model ?? '');
                        }}
                    />
                    <div className="min-w-0 space-y-2">
                        <Label htmlFor="buyer-model">Model</Label>
                        <NativeSelect
                            id="buyer-model"
                            value={data.model ?? ''}
                            onChange={(event) => {
                                // Follow the months on screen; an invalid range keeps the applied one.
                                const valid = !monthRangeError(
                                    period,
                                    endPeriod,
                                );
                                visit(
                                    valid ? period : data.from,
                                    valid ? endPeriod : data.to,
                                    event.target.value,
                                );
                            }}
                        >
                            <option value="">Semua model</option>
                            {data.models.map((model) => (
                                <option key={model} value={model}>
                                    {model}
                                </option>
                            ))}
                        </NativeSelect>
                    </div>
                </div>
                <InputError
                    className="mt-3"
                    message={errors.to ?? errors.from}
                />
            </FilterPanel>

            {data.total === 0 ? (
                <section className="rounded-xl border px-6 py-16 text-center">
                    <h2 className="text-lg font-semibold">
                        Belum ada DO pada periode ini
                    </h2>
                    <p className="mt-2 text-sm text-muted-foreground">
                        Pilih rentang bulan atau model lain.
                    </p>
                </section>
            ) : (
                <>
                    <div className="flex flex-col gap-5 border-y py-5 lg:flex-row lg:items-center">
                        <dl className="grid flex-1 gap-x-10 gap-y-5 sm:grid-cols-3">
                            {[
                                {
                                    label: 'Total DO',
                                    value: number.format(data.total),
                                    hint: periodLabel,
                                },
                                {
                                    label: 'Umur terbanyak',
                                    value: knownTotal ? top.label : '—',
                                    // A count, not a share: the chart's shares are of all DO.
                                    hint: knownTotal
                                        ? `${number.format(top.count)} dari ${number.format(knownTotal)} yang umurnya diketahui`
                                        : 'Belum ada tanggal lahir',
                                },
                                {
                                    label: 'Umur terisi',
                                    value: `${number.format(knownTotal)} dari ${number.format(data.total)}`,
                                    hint: 'Pembeli yang tanggal lahirnya tercatat',
                                },
                            ].map((metric) => (
                                <div key={metric.label} className="min-w-0">
                                    <dt className="text-sm text-muted-foreground">
                                        {metric.label}
                                    </dt>
                                    <dd>
                                        <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
                                            {metric.value}
                                        </p>
                                        <p className="mt-1 text-xs leading-5 text-muted-foreground">
                                            {metric.hint}
                                        </p>
                                    </dd>
                                </div>
                            ))}
                        </dl>
                        <div
                            role="group"
                            aria-label="Jenis grafik"
                            className="flex gap-1"
                        >
                            {(['bar', 'donut'] as const).map((value) => (
                                <Button
                                    key={value}
                                    type="button"
                                    variant={
                                        shape === value ? 'secondary' : 'ghost'
                                    }
                                    className={`min-h-11 min-w-20 border shadow-none ${shape === value ? 'border-input' : 'border-transparent'}`}
                                    aria-pressed={shape === value}
                                    onClick={() => setShape(value)}
                                >
                                    {value === 'bar' ? 'Batang' : 'Donat'}
                                </Button>
                            ))}
                        </div>
                    </div>

                    {/* Paired by how many categories each chart has. */}
                    <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                        <ChartCard
                            title="Umur pembeli"
                            rows={data.age}
                            total={data.total}
                            shape={shape}
                            chart={charts.age}
                            ordered
                            warning={ageCoverageWarning(data.age, data.total)}
                            emptyNote={
                                knownTotal
                                    ? undefined
                                    : 'Tanggal lahir belum diisi. Lengkapi di detail transaksi.'
                            }
                        />
                        <ChartCard
                            title="Kepemilikan"
                            rows={data.ownership}
                            total={data.total}
                            shape={shape}
                            chart={charts.ownership}
                        />
                    </div>
                    <div className="grid gap-6 lg:grid-cols-2">
                        <ChartCard
                            title="Gender"
                            rows={data.gender}
                            total={data.total}
                            shape={shape}
                            chart={charts.gender}
                        />
                        <ChartCard
                            title="Cara bayar"
                            rows={data.payment}
                            total={data.total}
                            shape={shape}
                            chart={charts.payment}
                        />
                    </div>
                </>
            )}
        </div>
    );
}
