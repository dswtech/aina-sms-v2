import { useRef } from 'react';
import { X } from 'lucide-react';
import { ExportMenu } from '@/components/chart-export-menu';
import { Button } from '@/components/ui/button';
import { chartMaximum } from '@/lib/dashboard-charts';
import { formatMonthRange } from '@/lib/month-range';
import {
    svgPng,
    targetTrendCsv,
    targetTrendFilename,
    trendNote,
} from '@/lib/target-trend';
import type { TrendSeries } from '@/lib/target-trend';

const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
const shortMonth = (month: string) =>
    new Intl.DateTimeFormat('id-ID', {
        month: 'short',
        year: '2-digit',
        timeZone: 'Asia/Jakarta',
    }).format(new Date(`${month}-01T00:00:00+07:00`));

const W = 720;
const H = 240;
const left = 40;
const right = 8;
const top = 24;
const bottom = 30;
const plot = H - top - bottom;

function niceTop(maximum: number) {
    const raw = maximum / 3;
    const power = 10 ** Math.floor(Math.log10(raw));
    const step =
        [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw;
    return { step, top: Math.ceil(maximum / step) * step };
}

/** Monthly DO against target for one row of the history table. */
export function TargetTrendChart({
    series,
    from,
    to,
    average,
    onReset,
}: {
    series: TrendSeries;
    from: string;
    to: string;
    average: string;
    onReset?: () => void;
}) {
    const svg = useRef<SVGSVGElement>(null);
    const { months, cells, currentMonth } = series;
    const hasBenchmark = months.some((m) => cells[m].benchmark_units !== null);
    const scale = niceTop(
        chartMaximum(
            months.flatMap((m) => [
                cells[m].realization_units,
                cells[m].target_units,
                cells[m].benchmark_units,
            ]),
        ),
    );
    const y = (value: number) => top + plot - (value / scale.top) * plot;
    const slot = (W - left - right) / months.length;
    const bar = Math.min(48, slot * 0.6);
    const x = (index: number) => left + slot * index + slot / 2;
    // Long ranges keep every bar but thin out the month and percent labels.
    const every = Math.ceil(months.length / 12);
    const ticks = Array.from(
        { length: Math.round(scale.top / scale.step) + 1 },
        (_, i) => i * scale.step,
    );
    const benchmark = months
        .map((m, i) =>
            cells[m].benchmark_units === null
                ? null
                : `${x(i)},${y(cells[m].benchmark_units!)}`,
        )
        .filter(Boolean)
        .join(' ');
    const title = `Tren target ${series.name}`;
    return (
        <section
            aria-labelledby="target-trend-title"
            className="min-w-0 rounded-xl border bg-card p-5 sm:p-6"
        >
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <h2 id="target-trend-title" className="font-semibold">
                        {series.name}
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Realisasi DO terhadap target · rata-rata {average}
                    </p>
                </div>
                <div className="flex items-center gap-1">
                    {onReset && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={onReset}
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
                                      )
                                    : new Blob([targetTrendCsv(series)], {
                                          type: 'text/csv;charset=utf-8',
                                      }),
                        })}
                    />
                </div>
            </div>
            {/* Below 36rem the chart scrolls instead of shrinking its labels out of reach. */}
            <div
                role="region"
                aria-label="Grafik tren target"
                tabIndex={0}
                className="mt-4 overflow-x-auto focus-visible:outline-2 focus-visible:outline-ring"
            >
                <svg
                    ref={svg}
                    viewBox={`0 0 ${W} ${H}`}
                    className="w-full min-w-[36rem]"
                    role="img"
                    aria-label={`${title}. Angka lengkap ada di tabel di bawah.`}
                >
                    {ticks.map((tick) => (
                        <g key={tick}>
                            <line
                                x1={left}
                                x2={W - right}
                                y1={y(tick)}
                                y2={y(tick)}
                                style={{ stroke: 'var(--border)' }}
                            />
                            <text
                                x={left - 6}
                                y={y(tick) + 4}
                                textAnchor="end"
                                style={{
                                    fill: 'var(--muted-foreground)',
                                    fontSize: 11,
                                }}
                            >
                                {number.format(tick)}
                            </text>
                        </g>
                    ))}
                    {months.map((month, i) => {
                        const cell = cells[month];
                        const running = month === currentMonth;
                        const note = trendNote(cell, running);
                        const percent = cell.achievement_percent;
                        const height =
                            (cell.realization_units / scale.top) * plot;
                        const labelled = i % every === 0 || running;
                        return (
                            <g key={month} data-month={month}>
                                <title>
                                    {`${shortMonth(month)}: ${number.format(cell.realization_units)} DO`}
                                    {cell.target_units !== null &&
                                        ` dari target ${number.format(cell.target_units)}`}
                                    {percent !== null &&
                                        ` (${number.format(percent)}%)`}
                                    {note && ` · ${note}`}
                                </title>
                                <rect
                                    x={x(i) - bar / 2}
                                    y={top + plot - height}
                                    width={bar}
                                    height={height}
                                    rx={3}
                                    style={{
                                        fill: running
                                            ? 'color-mix(in oklab, var(--primary) 35%, var(--card))'
                                            : 'var(--primary)',
                                    }}
                                />
                                {cell.target_units !== null && (
                                    <line
                                        data-target
                                        x1={x(i) - bar / 2 - 6}
                                        x2={x(i) + bar / 2 + 6}
                                        y1={y(cell.target_units)}
                                        y2={y(cell.target_units)}
                                        style={{
                                            stroke: 'var(--foreground)',
                                            strokeWidth: 3,
                                        }}
                                    />
                                )}
                                {labelled && (
                                    <text
                                        x={x(i)}
                                        y={
                                            Math.min(
                                                top + plot - height,
                                                cell.target_units === null
                                                    ? H
                                                    : y(cell.target_units),
                                            ) - 6
                                        }
                                        textAnchor="middle"
                                        style={{
                                            fontSize: 11,
                                            fontWeight: 500,
                                            fill:
                                                percent === null || running
                                                    ? 'var(--muted-foreground)'
                                                    : percent >= 100
                                                      ? 'var(--foreground)'
                                                      : 'var(--destructive)',
                                        }}
                                    >
                                        {percent === null
                                            ? '–'
                                            : `${number.format(percent)}%`}
                                    </text>
                                )}
                                {labelled && (
                                    <text
                                        x={x(i)}
                                        y={H - 10}
                                        textAnchor="middle"
                                        style={{
                                            fill: 'var(--muted-foreground)',
                                            fontSize: 11,
                                        }}
                                    >
                                        {shortMonth(month)}
                                    </text>
                                )}
                            </g>
                        );
                    })}
                    {benchmark && (
                        <polyline
                            points={benchmark}
                            style={{
                                fill: 'none',
                                stroke: 'var(--chart-3)',
                                strokeWidth: 1.5,
                                strokeDasharray: '5 4',
                            }}
                        />
                    )}
                </svg>
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <li className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-sm bg-primary" />
                    Realisasi DO
                </li>
                <li className="flex items-center gap-1.5">
                    <span className="h-0.5 w-3.5 bg-foreground" />
                    Target
                </li>
                {hasBenchmark && (
                    <li className="flex items-center gap-1.5">
                        <span className="w-3.5 border-t-2 border-dashed border-chart-3" />
                        Benchmark
                    </li>
                )}
                {months.includes(currentMonth) && (
                    <li className="flex items-center gap-1.5">
                        <span className="size-2.5 rounded-sm bg-primary/35" />
                        Bulan berjalan
                    </li>
                )}
            </ul>
        </section>
    );
}
