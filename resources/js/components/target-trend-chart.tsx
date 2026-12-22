import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { ExportMenu } from '@/components/chart-export-menu';
import { Button } from '@/components/ui/button';
import { chartMaximum } from '@/lib/dashboard-charts';
import { formatMonthRange } from '@/lib/month-range';
import {
    rangeAverage,
    smoothSegments,
    svgPng,
    targetTrendCsv,
    targetTrendFilename,
    trendNote,
    trendPercent,
} from '@/lib/target-trend';
import type { TrendCell, TrendSeries } from '@/lib/target-trend';

const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
const shortMonth = (month: string) =>
    new Intl.DateTimeFormat('id-ID', {
        month: 'short',
        year: '2-digit',
        timeZone: 'Asia/Jakarta',
    }).format(new Date(`${month}-01T00:00:00+07:00`));

const left = 10;
const top = 30;
const plot = 190;
const axis = top + plot;
const H = axis + 84;
const muted = 'var(--muted-foreground)';
// Shared by the curves and the legend, so they cannot drift apart.
const realizedLine = { stroke: 'var(--primary)', strokeWidth: 2.5 };
const lines = {
    realized: realizedLine,
    running: { ...realizedLine, opacity: 0.35 },
    target: {
        stroke: 'var(--foreground)',
        strokeWidth: 2,
        strokeDasharray: '7 5',
    },
    benchmark: {
        stroke: 'var(--chart-3)',
        strokeWidth: 2,
        strokeDasharray: '2 4',
    },
};
const halo = {
    stroke: 'var(--card)',
    strokeWidth: 4,
    paintOrder: 'stroke',
} as const;

/** Monthly DO against target for one row of the history table. */
export function TargetTrendChart({
    series,
    from,
    to,
    onReset,
}: {
    series: TrendSeries;
    from: string;
    to: string;
    onReset?: () => void;
}) {
    const svg = useRef<SVGSVGElement>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const legendList = useRef<HTMLUListElement>(null);
    const { months, cells, currentMonth } = series;
    const hasBenchmark = months.some((m) => cells[m].benchmark_units !== null);
    const [benchmarkOpen, setBenchmarkOpen] = useState(false);
    const showBenchmark = hasBenchmark && benchmarkOpen;
    const average = rangeAverage(series);
    // Long ranges scroll sideways, so every month keeps its labels.
    const W = Math.max(720, (months.length + 1) * 64);
    const slot = (W - left * 2) / (months.length + 1);
    const x = (index: number) => left + slot * index + slot / 2;
    const maximum = chartMaximum(
        months.flatMap((m) => [
            cells[m].realization_units,
            cells[m].target_units,
            showBenchmark ? cells[m].benchmark_units : null,
        ]),
    );
    const y = (value: number) => axis - (value / maximum) * plot;
    // No point for a month that has not started, nor where nothing was owed and nothing was sold.
    const realized = (cell: TrendCell, month: string) =>
        month > currentMonth ||
        (!cell.expected &&
            cell.target_units === null &&
            !cell.realization_units)
            ? null
            : cell.realization_units;
    /** Curve pieces between neighbouring months that both have a value; `to` is the month a piece ends in. */
    const pieces = (
        value: (cell: TrendCell, month: string) => number | null,
    ) => {
        const runs: [number, number][][] = [[]];
        months.forEach((m, i) => {
            const units = value(cells[m], m);
            if (units === null) runs.push([]);
            else runs[runs.length - 1].push([i, units]);
        });
        return runs.flatMap((run) => {
            const points = run.map(([i, units]): [number, number] => [
                x(i),
                y(units),
            ]);
            return smoothSegments(points).map((d, i) => ({
                to: run[i + 1][0],
                start: i === 0,
                d,
                from: points[i],
            }));
        });
    };
    const path = (value: (cell: TrendCell) => number | null) =>
        pieces(value)
            .map(({ start, from: [px, py], d }) =>
                start ? `M${px},${py}${d}` : d,
            )
            .join('');
    const unitsLabel = (
        index: number,
        units: number,
        target: number | null,
    ) => {
        const below = target !== null && units < target && y(units) + 24 < axis;
        return (
            <text
                x={x(index)}
                y={y(units) + (below ? 21 : -11)}
                textAnchor="middle"
                style={{
                    ...halo,
                    fill: 'var(--foreground)',
                    fontSize: 15,
                    fontWeight: 600,
                }}
            >
                {number.format(units)}
            </text>
        );
    };
    const percentBox = (
        index: number,
        label: string,
        percent: number | null,
        background: string,
        color: string,
        note: string | null,
    ) => (
        <>
            <text
                x={x(index)}
                y={axis + 20}
                textAnchor="middle"
                style={{ fill: muted, fontSize: 12 }}
            >
                {label}
            </text>
            <rect
                x={left + slot * index}
                y={axis + 30}
                width={slot}
                height={30}
                style={{ fill: background, stroke: 'var(--border)' }}
            />
            <text
                x={x(index)}
                y={axis + 50}
                textAnchor="middle"
                style={{ fill: color, fontSize: 13, fontWeight: 600 }}
            >
                {percent === null ? '–' : trendPercent(percent)}
            </text>
            {note && (
                <text
                    x={x(index)}
                    y={axis + 76}
                    textAnchor="middle"
                    style={{ fill: muted, fontSize: 11 }}
                >
                    {note}
                </text>
            )}
        </>
    );
    const targetDot = (index: number, units: number) => (
        <circle
            cx={x(index)}
            cy={y(units)}
            r={3.5}
            style={{
                fill: 'var(--card)',
                stroke: 'var(--foreground)',
                strokeWidth: 1.5,
            }}
        />
    );
    const realizedDot = (index: number, units: number, open = false) => (
        <circle
            cx={x(index)}
            cy={y(units)}
            r={4.5}
            style={{
                fill: open ? 'var(--card)' : 'var(--primary)',
                stroke: open ? 'var(--primary)' : 'var(--card)',
                strokeWidth: 2,
            }}
        />
    );
    const legend = [
        { label: 'Realisasi DO', ...lines.realized },
        { label: 'Target', ...lines.target },
        ...(showBenchmark ? [{ label: 'Benchmark', ...lines.benchmark }] : []),
        ...(months.includes(currentMonth)
            ? [{ label: 'Bulan berjalan', ...lines.running }]
            : []),
    ];
    const title = `Tren target ${series.name}`;
    return (
        <section
            aria-labelledby="target-trend-title"
            className="min-w-0 rounded-xl border bg-card p-5 sm:p-6"
        >
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <h2
                        ref={heading}
                        id="target-trend-title"
                        tabIndex={-1}
                        className="font-semibold focus-visible:outline-2 focus-visible:outline-ring"
                    >
                        {series.name}
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Realisasi DO terhadap target
                    </p>
                </div>
                <div className="flex items-center gap-1">
                    {onReset && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                                onReset();
                                // This button goes away, so keyboard focus moves to the title.
                                heading.current?.focus();
                            }}
                        >
                            Kembali ke dealer
                            <X aria-hidden="true" />
                        </Button>
                    )}
                    <ExportMenu
                        title={title}
                        make={async (format) => ({
                            filename: targetTrendFilename(
                                series.name,
                                from,
                                to,
                                format,
                            ),
                            blob:
                                format === 'png'
                                    ? await svgPng(
                                          svg.current!,
                                          series.name,
                                          `Realisasi DO terhadap target · ${formatMonthRange(from, to)}`,
                                          legendList.current!,
                                      )
                                    : new Blob([targetTrendCsv(series)], {
                                          type: 'text/csv;charset=utf-8',
                                      }),
                        })}
                    />
                </div>
            </div>
            {/* The chart scrolls instead of shrinking its labels out of reach, opened at the newest month. */}
            <div
                key={`${from}-${to}`}
                ref={(node) => {
                    if (node) node.scrollLeft = node.scrollWidth;
                }}
                role="region"
                aria-label="Grafik tren target"
                tabIndex={0}
                className="mt-4 overflow-x-auto focus-visible:outline-2 focus-visible:outline-ring"
            >
                <svg
                    ref={svg}
                    viewBox={`0 0 ${W} ${H}`}
                    className="w-full"
                    style={{ minWidth: `${W / 16}rem` }}
                    role="img"
                    aria-label={`${title}. Angka lengkap ada di tabel di bawah.`}
                >
                    <line
                        x1={left}
                        x2={W - left}
                        y1={axis}
                        y2={axis}
                        style={{ stroke: 'var(--border)' }}
                    />
                    {showBenchmark && (
                        <path
                            data-benchmark
                            d={path((cell) => cell.benchmark_units)}
                            style={{
                                fill: 'none',
                                ...lines.benchmark,
                            }}
                        />
                    )}
                    <path
                        d={path((cell) => cell.target_units)}
                        style={{
                            fill: 'none',
                            ...lines.target,
                        }}
                    />
                    {pieces(realized).map(({ to: end, from: [px, py], d }) => (
                        <path
                            key={end}
                            d={`M${px},${py}${d}`}
                            style={{
                                fill: 'none',
                                ...(months[end] === currentMonth
                                    ? lines.running
                                    : lines.realized),
                            }}
                        />
                    ))}
                    {months.map((month, i) => {
                        const cell = cells[month];
                        const running = month === currentMonth;
                        const future = month > currentMonth;
                        const note = trendNote(cell, running);
                        const percent = future
                            ? null
                            : cell.achievement_percent;
                        const units = realized(cell, month);
                        const low =
                            !running && percent !== null && percent < 100;
                        return (
                            <g key={month} data-month={month}>
                                <title>
                                    {`${shortMonth(month)}: ${future ? 'belum berjalan' : `${number.format(cell.realization_units)} DO`}`}
                                    {cell.target_units !== null &&
                                        ` ${future ? '·' : 'dari'} target ${number.format(cell.target_units)}`}
                                    {percent !== null &&
                                        ` (${trendPercent(percent)})`}
                                    {showBenchmark &&
                                        cell.benchmark_units !== null &&
                                        ` · benchmark ${number.format(cell.benchmark_units)}`}
                                    {note && ` · ${note}`}
                                </title>
                                {/* A lone benchmark month has no line to show it. */}
                                {showBenchmark &&
                                    cell.benchmark_units !== null && (
                                        <circle
                                            cx={x(i)}
                                            cy={y(cell.benchmark_units)}
                                            r={2.5}
                                            style={{ fill: 'var(--chart-3)' }}
                                        />
                                    )}
                                {cell.target_units !== null && (
                                    <g data-target>
                                        {targetDot(i, cell.target_units)}
                                    </g>
                                )}
                                {units !== null &&
                                    realizedDot(i, units, running)}
                                {units !== null &&
                                    unitsLabel(i, units, cell.target_units)}
                                {percentBox(
                                    i,
                                    shortMonth(month),
                                    percent,
                                    low
                                        ? 'color-mix(in oklab, var(--destructive) 10%, var(--card))'
                                        : 'var(--card)',
                                    low
                                        ? 'var(--destructive)'
                                        : running || percent === null
                                          ? muted
                                          : 'var(--foreground)',
                                    running ? 'berjalan' : null,
                                )}
                            </g>
                        );
                    })}
                    <g data-average>
                        <title>
                            {average
                                ? `Rata-rata bulan selesai: ${number.format(average.realization)} DO dari target ${number.format(average.target)} (${trendPercent(average.percent)})`
                                : 'Belum ada bulan selesai dengan target'}
                        </title>
                        {average && targetDot(months.length, average.target)}
                        {average &&
                            realizedDot(months.length, average.realization)}
                        {average &&
                            unitsLabel(
                                months.length,
                                average.realization,
                                average.target,
                            )}
                        {percentBox(
                            months.length,
                            'Rata-rata',
                            average?.percent ?? null,
                            'var(--muted)',
                            average ? 'var(--foreground)' : muted,
                            average && `${average.months} bulan`,
                        )}
                    </g>
                </svg>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <ul
                    ref={legendList}
                    className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
                >
                    {legend.map(({ label, ...line }) => (
                        <li key={label} className="flex items-center gap-1.5">
                            <svg
                                aria-hidden="true"
                                viewBox="0 0 24 4"
                                className="h-1 w-6"
                            >
                                <line x2="24" y1="2" y2="2" style={line} />
                            </svg>
                            {label}
                        </li>
                    ))}
                </ul>
                {hasBenchmark && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setBenchmarkOpen(!benchmarkOpen)}
                    >
                        {benchmarkOpen
                            ? 'Sembunyikan benchmark'
                            : 'Tampilkan benchmark'}
                    </Button>
                )}
            </div>
        </section>
    );
}
