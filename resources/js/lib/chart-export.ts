import type { FinancingMode, summarizeFinancing } from './financing-preview';

const percentageFormatter = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 1,
    useGrouping: false,
});

export type ChartExportKind =
    | 'financing'
    | 'leasing'
    | 'area-share'
    | 'area-trend'
    | 'area-foa-districts'
    | 'area-pma-regions'
    | 'analytics-share'
    | 'analytics-stage'
    | 'analytics-conversion'
    | 'buyer-age'
    | 'buyer-occupation'
    | 'buyer-gender'
    | 'buyer-payment'
    | 'buyer-ownership';
type ChartMode = FinancingMode | 'acquisition' | 'achievement';
export type ChartExportMeta = {
    from: string;
    to: string;
    periodLabel: string;
    mode: ChartMode;
    synthetic: boolean;
};
export type ChartExportData = ChartExportMeta & {
    kind: ChartExportKind;
    title: string;
    total: number;
    /** Buyer charts only: how the PNG is drawn. Bars when absent. */
    shape?: 'bar' | 'donut';
    /** Printed under the PNG when the figures should not be taken at face value. */
    warning?: string;
    rows: {
        id: string;
        label: string;
        count: number;
        percentage: number;
        /** Percentage base for this row when it differs from `total` (monthly shares). */
        base?: number;
        muted?: boolean;
    }[];
};

export type AreaReportData = {
    from: string;
    to: string;
    total: number;
    foa: number;
    pmaOutsideFoa: number;
    outsidePma: number;
    unverified: number;
    districts: {
        id: string;
        name: string;
        regionName: string;
        count: number;
    }[];
    regions: {
        id: string;
        name: string;
        isPma: boolean;
        count: number;
        /** DO of this region that came from an FOA district. */
        foa: number;
    }[];
    /** At least six months ending at `to`; may start before `from`. */
    months: { month: string; total: number; foa: number; pma: number }[];
};

const share = (count: number, base: number) =>
    Number(percentageFormatter.format(base ? (count / base) * 100 : 0));

type ChartRowInput = Omit<ChartExportData['rows'][number], 'percentage'>;

/** Each row's percentage is taken from its own `base` when it has one, else from `total`. */
function makeChart(
    meta: ChartExportMeta,
    total: number,
    kind: ChartExportKind,
    title: string,
    rows: ChartRowInput[],
): ChartExportData {
    return {
        ...meta,
        kind,
        title,
        total,
        rows: rows.map((row) => ({
            ...row,
            percentage: share(row.count, row.base ?? total),
        })),
    };
}

export function makeChartExport(
    kind: 'financing' | 'leasing',
    meta: ChartExportMeta,
    summary: ReturnType<typeof summarizeFinancing>,
): ChartExportData {
    const total = kind === 'financing' ? summary.total : summary.credit;
    const rows =
        kind === 'financing'
            ? [
                  { id: 'cash', label: 'Cash', count: summary.cash },
                  { id: 'credit', label: 'Kredit', count: summary.credit },
                  {
                      id: 'unknown',
                      label: 'Belum ditentukan',
                      count: summary.unknown,
                  },
              ]
            : summary.leasing.map((row) => ({
                  id: row.id,
                  label: row.name,
                  count: row.count,
              }));
    return {
        ...meta,
        kind,
        title: kind === 'financing' ? 'Cara pembiayaan' : 'Leasing tujuan',
        total,
        rows: rows.map((row) => ({
            ...row,
            percentage: Number(
                percentageFormatter.format(
                    total ? (row.count / total) * 100 : 0,
                ),
            ),
        })),
    };
}

export function chartModeLabel(mode: ChartMode): string {
    return {
        prospect: 'Prospek',
        do: 'Realisasi DO',
        acquisition: 'Akuisisi',
        achievement: 'Pencapaian',
    }[mode];
}

type AnalyticsChartRow = {
    key: string;
    label: string;
    total: number;
    spk: number;
    do: number;
    furthest: { lead: number; spk: number; do: number } | null;
};

/** Analisis charts: stage rows are flattened per row and stage, as the area trend is per month. */
export function makeAnalyticsChartExports(
    meta: ChartExportMeta,
    subject: 'sumber' | 'model',
    stageTitle: string,
    rows: AnalyticsChartRow[],
): Record<'share' | 'stage' | 'conversion', ChartExportData> {
    const total = rows.reduce((sum, row) => sum + row.total, 0);
    const chart = (
        kind: ChartExportKind,
        title: string,
        rows: ChartRowInput[],
    ) => makeChart(meta, total, kind, title, rows);
    const stages: [string, string, (row: AnalyticsChartRow) => number][] =
        meta.mode === 'acquisition'
            ? [
                  ['do', 'DO', (row) => row.furthest?.do ?? 0],
                  ['spk', 'SPK (belum DO)', (row) => row.furthest?.spk ?? 0],
                  ['lead', 'Belum SPK', (row) => row.furthest?.lead ?? 0],
              ]
            : [
                  ['spk', 'SPK', (row) => row.spk],
                  ['do', 'DO', (row) => row.do],
              ];
    return {
        share: chart(
            'analytics-share',
            `Porsi ${subject}`,
            // Position, not name, picks the slice colour so neighbouring slices never share one.
            rows.map((row, index) => ({
                id: String(index),
                label: row.label,
                count: row.total,
            })),
        ),
        stage: chart(
            'analytics-stage',
            stageTitle,
            rows.flatMap((row) =>
                stages.map(([id, label, value]) => ({
                    id,
                    label: `${row.label} · ${label}`,
                    count: value(row),
                    base: row.total,
                })),
            ),
        ),
        conversion: chart(
            'analytics-conversion',
            `Conversion per ${subject} (DO ÷ lead)`,
            rows.map((row) => ({
                id: row.key,
                label: row.label,
                count: row.do,
                base: row.total,
            })),
        ),
    };
}

export function makeAreaChartExports(
    meta: ChartExportMeta,
    report: AreaReportData,
): Record<'share' | 'trend' | 'foaDistricts' | 'pmaRegions', ChartExportData> {
    const chart = (
        kind: ChartExportKind,
        title: string,
        rows: ChartRowInput[],
    ) => makeChart({ ...meta, mode: 'do' }, report.total, kind, title, rows);
    const monthly = (key: 'foa' | 'pma', label: string) =>
        report.months.map((m) => ({
            id: key === 'foa' ? 'foa' : 'pmaOutsideFoa',
            label: `${label} ${m.month}`,
            count: m[key],
            base: m.total,
        }));
    return {
        share: chart('area-share', 'Porsi DO di PMA', [
            { id: 'foa', label: 'FOA', count: report.foa },
            {
                id: 'pmaOutsideFoa',
                label: 'PMA di luar FOA',
                count: report.pmaOutsideFoa,
            },
            { id: 'outside', label: 'Luar PMA', count: report.outsidePma },
            {
                id: 'pma',
                label: 'Dalam PMA (FOA + PMA di luar FOA)',
                count: report.foa + report.pmaOutsideFoa,
            },
        ]),
        // The trend covers its own months, which may start before the selected range.
        trend: {
            ...chart('area-trend', 'Tren porsi FOA dan PMA', [
                ...monthly('foa', 'FOA'),
                ...monthly('pma', 'PMA'),
            ]),
            from: report.months[0].month,
            to: report.to,
            total: report.months.reduce((sum, m) => sum + m.total, 0),
        },
        foaDistricts: chart(
            'area-foa-districts',
            'DO per kecamatan FOA',
            report.districts.map((d) => ({
                id: d.id,
                label: d.name,
                count: d.count,
                muted: d.id === 'other' || undefined,
            })),
        ),
        pmaRegions: chart(
            'area-pma-regions',
            'DO per kab/kota',
            report.regions.map((r) => ({
                id: r.id,
                // The group is spelled out so the CSV keeps what the grey bar shows on screen.
                label: r.isPma ? r.name : `${r.name} (luar PMA)`,
                count: r.count,
                muted: !r.isPma || undefined,
            })),
        ),
    };
}

type BuyerRow = { id: string; label: string; count: number };
export type BuyerProfileData = {
    from: string;
    to: string;
    model: string | null;
    models: string[];
    total: number;
    age: BuyerRow[];
    occupation: BuyerRow[];
    gender: BuyerRow[];
    payment: BuyerRow[];
    ownership: BuyerRow[];
};

const count = new Intl.NumberFormat('id-ID');

export function makeBuyerChartExports(
    meta: ChartExportMeta,
    report: BuyerProfileData,
    shape: 'bar' | 'donut',
): Record<
    'age' | 'occupation' | 'gender' | 'payment' | 'ownership',
    ChartExportData
> {
    const chart = (
        kind: ChartExportKind,
        title: string,
        rows: ChartRowInput[],
    ) => {
        // Rows cover only the DO that have this value, and so do the percentages.
        const filled = rows.reduce((sum, row) => sum + row.count, 0);

        return {
            ...makeChart(
                meta,
                filled,
                kind,
                report.model ? `${title} · ${report.model}` : title,
                rows,
            ),
            shape,
            warning:
                filled < report.total
                    ? `Berdasarkan ${count.format(filled)} dari ${count.format(report.total)} DO.`
                    : undefined,
        };
    };
    return {
        age: chart('buyer-age', 'Umur pembeli', report.age),
        occupation: chart(
            'buyer-occupation',
            'Pekerjaan pembeli',
            report.occupation,
        ),
        gender: chart('buyer-gender', 'Gender pembeli', report.gender),
        payment: chart('buyer-payment', 'Cara bayar pembeli', report.payment),
        ownership: chart(
            'buyer-ownership',
            'Kepemilikan pembeli',
            report.ownership,
        ),
    };
}

/** Youngest to oldest, light to dark; the canvas cannot read theme tokens. */
const ageShades: Record<string, string> = {
    lt20: '#bfdbfe',
    '20-24': '#93c5fd',
    '25-29': '#60a5fa',
    '30-34': '#3b82f6',
    '35-39': '#2563eb',
    '40-44': '#1d4ed8',
    '45-49': '#1e40af',
    '50-55': '#1e3a8a',
    gt55: '#0b2f6b',
};
const buyerIdColor: Record<string, number> = {
    L: 0,
    P: 4,
    cash: 0,
    credit: 1,
    first_buyer: 0,
    additional: 1,
    trade_in: 3,
    farmer: 0,
    employee: 1,
    'civil-servant': 2,
    teacher: 3,
    entrepreneur: 4,
};

const palette = [
    '#1769e0',
    '#0f766e',
    '#7c3aed',
    '#b45309',
    '#be185d',
    '#0369a1',
    '#4338ca',
    '#047857',
    '#a21caf',
    '#9a3412',
];

export function chartRowColor(
    kind: ChartExportKind,
    id: string,
    shape?: ChartExportData['shape'],
): string {
    if (kind.startsWith('buyer')) {
        if (id === 'others') return '#94a3b8';
        // The pale young shades vanish on the bar track, so only donuts use them.
        if (kind === 'buyer-age')
            return shape === 'donut' ? ageShades[id] : palette[0];
        return palette[buyerIdColor[id] ?? 0];
    }
    if (kind === 'financing')
        return (
            (
                {
                    cash: '#1769e0',
                    credit: '#0f172a',
                    unknown: '#526175',
                } as Record<string, string>
            )[id] ?? '#1769e0'
        );
    if (kind === 'leasing') return id === 'unselected' ? '#526175' : '#1769e0';
    if (kind === 'analytics-stage')
        return id === 'do' ? '#1769e0' : id === 'spk' ? '#5793e8' : '#828fa1';
    if (kind === 'analytics-conversion') return '#1769e0';
    if (kind === 'analytics-share') return palette[Number(id) % palette.length];
    if (id === 'other' || id === 'outside') return '#828fa1';
    if (id === 'pmaOutsideFoa' || kind === 'area-pma-regions') return '#5793e8';
    if (kind.startsWith('area')) return '#1769e0';
    if (id === 'unknown') return '#94a3b8';
    const hash = Array.from(id).reduce(
        (value, char) => (value * 31 + char.charCodeAt(0)) >>> 0,
        0,
    );
    return palette[hash % palette.length];
}

/** Bar length from 0 to 1. Shares use their own percentage; the non-FOA total is text only. */
export function chartBarFraction(
    chart: ChartExportData,
    row: ChartExportData['rows'][number],
): number {
    if (
        chart.kind === 'area-share' ||
        chart.kind === 'area-trend' ||
        chart.kind.startsWith('buyer') ||
        chart.kind.startsWith('analytics')
    )
        return row.percentage / 100;
    const scaled = chart.rows.filter(
        (r) => chart.kind !== 'area-foa-districts' || r.id !== 'other',
    );
    return scaled.includes(row)
        ? row.count / Math.max(1, ...scaled.map((r) => r.count))
        : 0;
}

export function layoutDonutLegend(
    rows: { label: string }[],
    measure: (value: string) => number,
) {
    let y = 330;
    return rows.map((row) => {
        const lines = wrapChartLabel(row.label, measure, 300);
        const height = Math.max(78, lines.length * 30 + 24);
        const entry = { lines, y, height };
        y += height;
        return entry;
    });
}

export function chartFilename(
    chart: ChartExportData,
    format: 'png' | 'csv',
): string {
    const slugify = (text: string) =>
        text
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '');
    const slug =
        (
            {
                financing: 'cara-pembiayaan',
                leasing: 'leasing-tujuan',
                'area-share': 'porsi-pma',
                'area-trend': 'tren-porsi',
                'area-foa-districts': 'do-kecamatan-foa',
                'area-pma-regions': 'do-kab-kota',
            } as Partial<Record<ChartExportKind, string>>
        )[chart.kind] ?? slugify(chart.title);
    return `${slug}-${slugify(chartModeLabel(chart.mode))}-${chart.from}_${chart.to}.${format}`;
}

export function chartCsv(chart: ChartExportData): string {
    const field = (value: string | number) => {
        const text = String(value);
        const safe = /^\s*[=+@-]/.test(text) ? `'${text}` : text;
        return `"${safe.replaceAll('"', '""')}"`;
    };
    const rows: (string | number)[][] = [
        [
            'periode_awal',
            'periode_akhir',
            'dasar_laporan',
            'kategori',
            'jumlah',
            'total_acuan',
            'persentase',
            'status_data',
        ],
    ];
    for (const row of chart.rows)
        rows.push([
            chart.from,
            chart.to,
            chartModeLabel(chart.mode),
            row.label,
            row.count,
            row.base ?? chart.total,
            new Intl.NumberFormat('id-ID', {
                maximumFractionDigits: 1,
                useGrouping: false,
            }).format(row.percentage),
            chart.synthetic ? 'Data contoh' : 'Data laporan',
        ]);
    return `\uFEFF${rows.map((row) => row.map(field).join(';')).join('\r\n')}\r\n`;
}

export function wrapChartLabel(
    text: string,
    measure: (value: string) => number,
    width: number,
): string[] {
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(/\s+/).filter(Boolean)) {
        const candidate = line ? `${line} ${word}` : word;
        if (measure(candidate) <= width) {
            line = candidate;
            continue;
        }
        if (line) {
            lines.push(line);
            line = '';
        }
        for (const character of word) {
            if (line && measure(line + character) > width) {
                lines.push(line);
                line = '';
            }
            line += character;
        }
    }
    if (line) lines.push(line);
    return lines.length ? lines : [''];
}
