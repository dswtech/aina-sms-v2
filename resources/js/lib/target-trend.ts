export type TrendCell = {
    expected: boolean;
    target_units: number | null;
    benchmark_units: number | null;
    realization_units: number;
    achievement_percent: number | null;
    benchmark_achievement_percent: number | null;
};
export type TrendSeries = {
    name: string;
    months: string[];
    currentMonth: string;
    cells: Record<string, TrendCell>;
};

// Same precision as the table, written the Indonesian way like the other CSV exports.
const decimal = new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 4,
    useGrouping: false,
});

export function trendNote(cell: TrendCell, running: boolean): string {
    if (running) return 'berjalan';
    if (cell.target_units !== null) return '';
    return cell.expected ? 'belum diisi' : 'tidak ada target';
}

export function targetTrendCsv(series: TrendSeries): string {
    const field = (value: string | number | null) => {
        const text = value === null ? '' : String(value);
        const safe = /^\s*[=+@-]/.test(text) ? `'${text}` : text;
        return `"${safe.replaceAll('"', '""')}"`;
    };
    const amount = (value: number | null) =>
        value === null ? null : decimal.format(value);
    const rows: (string | number | null)[][] = [
        [
            'nama',
            'bulan',
            'realisasi_do',
            'target',
            'pencapaian_persen',
            'benchmark',
            'pencapaian_benchmark_persen',
            'keterangan',
        ],
        ...series.months.map((month) => {
            const cell = series.cells[month];
            return [
                series.name,
                month,
                amount(cell.realization_units),
                amount(cell.target_units),
                amount(cell.achievement_percent),
                amount(cell.benchmark_units),
                amount(cell.benchmark_achievement_percent),
                trendNote(cell, month === series.currentMonth),
            ];
        }),
    ];
    return `﻿${rows.map((row) => row.map(field).join(';')).join('\r\n')}\r\n`;
}

export function targetTrendFilename(
    name: string,
    from: string,
    to: string,
    format: 'png' | 'csv',
): string {
    const slug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    return `riwayat-target-${slug}-${from}_${to}.${format}`;
}

/** Rasterizes an on-screen chart SVG; theme colors are copied in because CSS variables do not survive serialization. */
export async function svgPng(
    svg: SVGSVGElement,
    title: string,
    subtitle: string,
): Promise<Blob> {
    const clone = svg.cloneNode(true) as SVGSVGElement;
    const source = [svg, ...svg.querySelectorAll('*')];
    const copy = [clone, ...clone.querySelectorAll('*')];
    source.forEach((element, index) => {
        const style = getComputedStyle(element);
        const target = copy[index] as SVGElement;
        for (const property of [
            'fill',
            'stroke',
            'stroke-width',
            'stroke-dasharray',
            'opacity',
            'font-size',
            'font-weight',
            'font-family',
        ])
            target.style.setProperty(
                property,
                style.getPropertyValue(property),
            );
    });
    const { width, height } = svg.getBoundingClientRect();
    clone.setAttribute('width', String(width));
    clone.setAttribute('height', String(height));
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
    await image.decode();

    const scale = 2;
    const header = 56;
    const pad = 24;
    const canvas = document.createElement('canvas');
    canvas.width = (width + pad * 2) * scale;
    canvas.height = (height + header + pad) * scale;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas tidak tersedia.');
    context.scale(scale, scale);
    // The copied colors follow the current theme, so the backdrop and header do too.
    const card = getComputedStyle(svg.closest('section') ?? svg);
    context.fillStyle = card.backgroundColor;
    context.fillRect(0, 0, width + pad * 2, height + header + pad);
    context.fillStyle = card.color;
    context.font = '600 16px system-ui, sans-serif';
    context.fillText(title, pad, pad + 8);
    context.globalAlpha = 0.7;
    context.font = '12px system-ui, sans-serif';
    context.fillText(subtitle, pad, pad + 28);
    context.globalAlpha = 1;
    context.drawImage(image, pad, header, width, height);
    return new Promise((resolve, reject) =>
        canvas.toBlob(
            (blob) =>
                blob ? resolve(blob) : reject(new Error('PNG gagal dibuat.')),
            'image/png',
        ),
    );
}
