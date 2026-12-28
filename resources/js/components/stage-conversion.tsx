import { ChevronRight } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { stageLabel } from '@/components/team-performance';
import {
    MIN_DEALS,
    conversionRows,
    conversionSteps,
    lineStyle,
    percentOf,
} from '@/lib/stage-conversion';
import type {
    ConversionReport,
    ConversionRow,
    ConversionStep,
} from '@/lib/stage-conversion';
import { cn } from '@/lib/utils';

const W = 720;
const left = 44;
const right = 20;
const top = 28;
const plot = 240;
const axis = top + plot;
const H = axis + 32;
const averageLine = {
    stroke: 'var(--foreground)',
    strokeWidth: 2,
    strokeDasharray: '7 5',
};
const y = (percent: number) => axis - (percent / 100) * plot;
const percentText = (percent: number | null) =>
    percent === null ? '–' : `${Math.round(percent)}%`;

function LineSample({ style }: { style: React.CSSProperties }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 24 4" className="h-1 w-6 shrink-0">
            <line x2="24" y1="2" y2="2" style={style} />
        </svg>
    );
}

/** Conversion of every Sales, from the leads created in the period. */
export function StageConversion({
    report,
    order,
    hidden,
    onHiddenChange: setHidden,
}: {
    report: ConversionReport;
    /** Sales ids by line style; the page keeps this and `hidden` across tab switches. */
    order: number[];
    hidden: number[];
    onHiddenChange: (hidden: number[]) => void;
}) {
    const { stages, totals } = report;
    const lead = stages[0];
    const rows = conversionRows(report);
    const charted = rows.filter((row) => row.counts[lead] > 0);
    const [active, setActive] = useState<number | null>(null);
    const guide = useRef<HTMLDetailsElement>(null);

    const visible = charted.filter((row) => !hidden.includes(row.id));
    const highlighted = visible.find((row) => row.id === active);
    const stroke = (id: number) => {
        const { color, dash } = lineStyle(order.indexOf(id));
        return { stroke: color, strokeWidth: 2, strokeDasharray: dash };
    };
    const x = (index: number) =>
        left + (index * (W - left - right)) / (stages.length - 1);
    const points = (counts: Record<string, number>) =>
        stages.map((stage, index) => ({
            stage,
            count: counts[stage],
            percent: percentOf(counts[stage], counts[lead]) ?? 0,
            x: x(index),
        }));
    const path = (counts: Record<string, number>) =>
        `M${points(counts)
            .map((point) => `${point.x},${y(point.percent)}`)
            .join('L')}`;
    const pointTitle = (
        name: string,
        point: ReturnType<typeof points>[number],
        leads: number,
    ) =>
        `${name} · ${stageLabel(point.stage)}: ${percentText(point.percent)} (${point.count} dari ${leads} lead)`;

    return (
        <>
            <section
                aria-labelledby="stage-conversion-chart-title"
                className="min-w-0 rounded-xl border bg-card p-5"
            >
                <h2
                    id="stage-conversion-chart-title"
                    className="text-base font-semibold"
                >
                    Konversi per tahap
                </h2>
                <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
                    Dihitung dari lead yang dibuat pada periode ini, jadi
                    angkanya bisa berbeda dari tab Capaian. Lead yang masih
                    berjalan masih bisa menjadi DO.
                </p>
                <button
                    type="button"
                    className="inline-flex min-h-11 items-center text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => {
                        if (!guide.current) return;
                        guide.current.open = true;
                        guide.current.querySelector('summary')?.focus();
                    }}
                >
                    Cara membaca halaman ini
                </button>
                {charted.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">
                        Belum ada lead pada periode ini.
                    </p>
                ) : (
                    <>
                        <div className="mt-2 flex flex-wrap gap-1">
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="min-h-11"
                                onClick={() => setHidden([])}
                            >
                                Tampilkan semua
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="min-h-11"
                                onClick={() => setHidden(order)}
                            >
                                Sembunyikan semua
                            </Button>
                        </div>
                        <div
                            role="group"
                            aria-label="Tampilkan garis Sales"
                            className="mt-2 flex max-h-60 flex-wrap gap-2 overflow-y-auto p-1 md:max-h-none"
                        >
                            {[...charted]
                                .sort((a, b) =>
                                    a.name.localeCompare(b.name, 'id'),
                                )
                                .map((row) => {
                                    const shown = !hidden.includes(row.id);
                                    return (
                                        <button
                                            key={row.id}
                                            type="button"
                                            aria-pressed={shown}
                                            title={row.name}
                                            onClick={() =>
                                                setHidden(
                                                    shown
                                                        ? [...hidden, row.id]
                                                        : hidden.filter(
                                                              (id) =>
                                                                  id !== row.id,
                                                          ),
                                                )
                                            }
                                            onPointerEnter={() =>
                                                setActive(row.id)
                                            }
                                            onPointerLeave={() =>
                                                setActive(null)
                                            }
                                            onFocus={(event) => {
                                                // A tap also focuses; only keyboard focus may dim the other lines.
                                                if (
                                                    event.currentTarget.matches(
                                                        ':focus-visible',
                                                    )
                                                )
                                                    setActive(row.id);
                                            }}
                                            onBlur={() => setActive(null)}
                                            className={cn(
                                                'inline-flex min-h-11 max-w-56 items-center gap-2 rounded-md border px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                                shown
                                                    ? 'bg-card'
                                                    : 'border-dashed text-muted-foreground line-through',
                                            )}
                                        >
                                            <LineSample
                                                style={{
                                                    ...stroke(row.id),
                                                    opacity: shown ? 1 : 0.3,
                                                }}
                                            />
                                            <span className="truncate">
                                                {row.name}
                                            </span>
                                            {row.fewLeads && (
                                                <span className="shrink-0 text-xs text-muted-foreground">
                                                    Data sedikit
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                        </div>
                        <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                            <LineSample style={averageLine} />
                            Rata-rata semua Sales
                        </p>
                        {/* The chart scrolls instead of shrinking its labels out of reach. */}
                        <div
                            role="region"
                            aria-label="Grafik konversi per tahap"
                            tabIndex={0}
                            className="mt-2 overflow-x-auto focus-visible:outline-2 focus-visible:outline-ring"
                        >
                            <svg
                                viewBox={`0 0 ${W} ${H}`}
                                className="mx-auto w-full max-w-5xl min-w-[36rem] text-xs"
                                role="img"
                                aria-label="Persentase lead setiap Sales yang sampai ke tiap tahap. Angka lengkap ada di tabel di bawah."
                            >
                                {[0, 25, 50, 75, 100].map((percent) => (
                                    <g key={percent}>
                                        <line
                                            x1={left}
                                            x2={W - right}
                                            y1={y(percent)}
                                            y2={y(percent)}
                                            style={{ stroke: 'var(--border)' }}
                                        />
                                        <text
                                            x={left - 8}
                                            y={y(percent) + 4}
                                            textAnchor="end"
                                            className="fill-muted-foreground tabular-nums"
                                        >
                                            {percent}%
                                        </text>
                                    </g>
                                ))}
                                {stages.map((stage, index) => (
                                    <text
                                        key={stage}
                                        x={x(index)}
                                        y={H - 10}
                                        textAnchor={
                                            index === stages.length - 1
                                                ? 'end'
                                                : 'middle'
                                        }
                                        className="fill-muted-foreground"
                                    >
                                        {stageLabel(stage)}
                                    </text>
                                ))}
                                {visible.map((row) => {
                                    const line = stroke(row.id);
                                    const on = highlighted?.id === row.id;
                                    return (
                                        <g
                                            key={row.id}
                                            onPointerEnter={() =>
                                                setActive(row.id)
                                            }
                                            onPointerLeave={() =>
                                                setActive(null)
                                            }
                                            style={{
                                                opacity:
                                                    highlighted && !on
                                                        ? 0.2
                                                        : 1,
                                            }}
                                        >
                                            <title>{row.name}</title>
                                            {/* Wider than the line, so it is easy to point at. */}
                                            <path
                                                d={path(row.counts)}
                                                style={{
                                                    fill: 'none',
                                                    stroke: 'transparent',
                                                    strokeWidth: 12,
                                                }}
                                            />
                                            <path
                                                data-sales-line={row.id}
                                                d={path(row.counts)}
                                                style={{
                                                    fill: 'none',
                                                    ...line,
                                                    strokeWidth: on ? 3.5 : 2,
                                                }}
                                            />
                                            {points(row.counts).map((point) => (
                                                <g key={point.stage}>
                                                    <title>
                                                        {pointTitle(
                                                            row.name,
                                                            point,
                                                            row.counts[lead],
                                                        )}
                                                    </title>
                                                    <circle
                                                        cx={point.x}
                                                        cy={y(point.percent)}
                                                        r={10}
                                                        style={{
                                                            fill: 'transparent',
                                                        }}
                                                    />
                                                    <circle
                                                        cx={point.x}
                                                        cy={y(point.percent)}
                                                        r={4.5}
                                                        style={{
                                                            fill: line.stroke,
                                                            stroke: 'var(--card)',
                                                            strokeWidth: 2,
                                                        }}
                                                    />
                                                </g>
                                            ))}
                                        </g>
                                    );
                                })}
                                <g>
                                    <title>
                                        {`Rata-rata semua Sales · DO: ${percentText(percentOf(totals[stages.at(-1)!], totals[lead]))} (${totals[stages.at(-1)!]} dari ${totals[lead]} lead)`}
                                    </title>
                                    <path
                                        data-average-line
                                        d={path(totals)}
                                        style={{ fill: 'none', ...averageLine }}
                                    />
                                </g>
                                {highlighted && (
                                    <text
                                        x={W - right}
                                        y={y(highlighted.overall ?? 0) - 12}
                                        textAnchor="end"
                                        className="pointer-events-none fill-foreground text-sm font-semibold"
                                        style={{
                                            stroke: 'var(--card)',
                                            strokeWidth: 4,
                                            paintOrder: 'stroke',
                                        }}
                                    >
                                        {highlighted.name}{' '}
                                        {percentText(highlighted.overall)}
                                    </text>
                                )}
                            </svg>
                        </div>
                    </>
                )}
            </section>
            <ConversionTable report={report} rows={rows} />
            <details
                ref={guide}
                className="group/notes rounded-xl border bg-card px-5 py-2 text-sm leading-6 text-muted-foreground"
            >
                <summary className="inline-flex min-h-11 cursor-pointer items-center gap-2 font-medium text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                    <ChevronRight
                        aria-hidden="true"
                        className="size-4 shrink-0 transition-transform group-open/notes:rotate-90 motion-reduce:transition-none"
                    />
                    Cara membaca halaman ini
                </summary>
                <div className="grid max-w-3xl gap-3 pb-3 pl-6 [&_strong]:text-foreground">
                    <p>
                        <strong>Mulai dari diagram.</strong> Setiap garis adalah
                        satu Sales. Semua mulai dari 100% lead, lalu turun
                        sesuai jumlah yang sampai ke tahap berikutnya. Garis
                        yang lebih tinggi di DO berarti lebih banyak lead
                        menjadi penjualan.
                    </p>
                    <p>
                        <strong>Cari turunan yang paling curam.</strong> Di
                        situlah calon pembeli paling banyak berhenti. Bandingkan
                        dengan garis putus-putus, yaitu rata-rata semua Sales
                        yang dapat Anda lihat.
                    </p>
                    <p>
                        <strong>Pilih nama yang ingin dibandingkan.</strong>{' '}
                        Klik nama untuk menampilkan atau menyembunyikan
                        garisnya. Rata-rata dan tabel tidak berubah.
                    </p>
                    <p>
                        <strong>Pastikan lewat tabel.</strong> Kolom →Prospect
                        sampai →DO dihitung dari tahap sebelumnya. Contoh: 20
                        Hot Prospect dan 14 di antaranya SPK, maka →SPK 70%.
                        Kolom Lead→DO dihitung dari seluruh lead: 12 DO dari 40
                        lead sama dengan 30%.
                    </p>
                    <p>
                        <strong>Lihat jumlahnya sebelum menilai.</strong> "Data
                        sedikit" berarti lead kurang dari {MIN_DEALS}, jadi satu
                        transaksi saja dapat mengubah persentasenya jauh. "Masih
                        berjalan" adalah lead yang belum DO atau Lost dan masih
                        bisa menaikkan konversi.
                    </p>
                    <p>
                        <strong>
                            Gunakan tanda "Di bawah rata-rata" sebagai bahan
                            coaching.
                        </strong>{' '}
                        Tanda ini menunjukkan tahap yang paling tertinggal dari
                        rata-rata, bukan penyebabnya. Buka transaksinya dan
                        bicarakan dengan Sales.
                    </p>
                    <p>
                        <strong>Mengapa berbeda dari tab Capaian?</strong>{' '}
                        Capaian menghitung tahap yang terjadi pada periode ini.
                        Konversi mengikuti lead yang dibuat pada periode ini,
                        termasuk bila DO-nya terjadi sesudahnya.
                    </p>
                </div>
            </details>
        </>
    );
}

type TableRow = Pick<
    ConversionRow,
    'name' | 'counts' | 'open' | 'overall' | 'weakStage' | 'fewLeads'
> & { id: number | 'average'; steps: ConversionStep[] };

function ConversionTable({
    report: { stages, totals, rows: source },
    rows,
}: {
    report: ConversionReport;
    rows: ConversionRow[];
}) {
    const lead = stages[0];
    const last = stages.at(-1)!;
    const all: TableRow[] = [
        ...rows,
        {
            id: 'average',
            name: 'Rata-rata (semua Sales)',
            counts: totals,
            open: source.reduce((sum, row) => sum + row.open, 0),
            steps: conversionSteps(stages, totals),
            overall: percentOf(totals[last], totals[lead]),
            weakStage: null,
            fewLeads: false,
        },
    ];
    const step = (
        row: TableRow,
        { stage, percent, count, base }: ConversionStep,
    ) => (
        <>
            {percentText(percent)}
            {percent !== null && (
                <span className="block text-xs font-normal whitespace-nowrap text-muted-foreground">
                    {count} dari {base}
                </span>
            )}
            {row.weakStage === stage && (
                <span className="block text-xs font-medium text-destructive">
                    Di bawah rata-rata
                </span>
            )}
        </>
    );
    const overall = (row: TableRow) =>
        row.overall === null
            ? '–'
            : `${percentText(row.overall)} (${row.counts[last]} dari ${row.counts[lead]})`;
    const few = (row: TableRow) =>
        row.fewLeads && (
            <span className="block text-xs font-normal text-muted-foreground">
                Data sedikit
            </span>
        );
    return (
        <section
            aria-labelledby="stage-conversion-table-title"
            className="min-w-0 overflow-hidden rounded-xl border bg-card"
        >
            <div className="border-b p-5">
                <h2
                    id="stage-conversion-table-title"
                    className="text-base font-semibold"
                >
                    Rincian konversi
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                    Kolom bertanda panah dihitung dari tahap sebelumnya.
                </p>
            </div>
            {rows.length === 0 ? (
                <p className="px-5 py-6 text-center text-sm text-muted-foreground">
                    Belum ada Sales.
                </p>
            ) : (
                <>
                    <ul className="text-sm md:hidden">
                        {all.map((row) => (
                            <li
                                key={row.id}
                                className={cn(
                                    'striped-row px-5 py-4',
                                    row.id === 'average' &&
                                        'border-t font-semibold',
                                )}
                            >
                                <h3 className="font-medium">
                                    {row.name}
                                    {few(row)}
                                </h3>
                                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 [&_dt]:text-xs [&_dt]:font-normal [&_dt]:text-muted-foreground">
                                    <div>
                                        <dt>Lead</dt>
                                        <dd className="tabular-nums">
                                            {row.counts[lead]}
                                        </dd>
                                    </div>
                                    {row.steps.map((item) => (
                                        <div key={item.stage}>
                                            <dt>→{stageLabel(item.stage)}</dt>
                                            <dd className="tabular-nums">
                                                {step(row, item)}
                                            </dd>
                                        </div>
                                    ))}
                                    <div>
                                        <dt>Lead→DO</dt>
                                        <dd className="tabular-nums">
                                            {overall(row)}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt>Masih berjalan</dt>
                                        <dd className="tabular-nums">
                                            {row.open}
                                        </dd>
                                    </div>
                                </dl>
                            </li>
                        ))}
                    </ul>
                    <div className="hidden overflow-x-auto md:block">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b text-left text-xs text-muted-foreground">
                                    <th
                                        scope="col"
                                        className="px-5 py-3 font-medium"
                                    >
                                        Sales
                                    </th>
                                    {[
                                        'Lead',
                                        ...stages
                                            .slice(1)
                                            .map(
                                                (stage) =>
                                                    `→${stageLabel(stage)}`,
                                            ),
                                        'Lead→DO',
                                        'Masih berjalan',
                                    ].map((label) => (
                                        <th
                                            key={label}
                                            scope="col"
                                            className="px-3 py-3 text-right font-medium whitespace-nowrap"
                                        >
                                            {label}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {all.map((row) => (
                                    <tr
                                        key={row.id}
                                        className={cn(
                                            row.id === 'average' &&
                                                'font-semibold',
                                        )}
                                    >
                                        <th
                                            scope="row"
                                            className="px-5 py-3 text-left font-medium"
                                        >
                                            {row.name}
                                            {few(row)}
                                        </th>
                                        <td className="px-3 py-3 text-right tabular-nums">
                                            {row.counts[lead]}
                                        </td>
                                        {row.steps.map((item) => (
                                            <td
                                                key={item.stage}
                                                className="px-3 py-3 text-right tabular-nums"
                                            >
                                                {step(row, item)}
                                            </td>
                                        ))}
                                        <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">
                                            {overall(row)}
                                        </td>
                                        <td className="px-3 py-3 text-right tabular-nums">
                                            {row.open}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
        </section>
    );
}
