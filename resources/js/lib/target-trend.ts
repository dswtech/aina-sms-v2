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

const oneDecimal = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });

/** Rounds down, so a month just short of its target never reads 100%. */
export function trendPercent(value: number): string {
    // toFixed drops floating point noise such as 28.999999999999996.
    return `${oneDecimal.format(Math.floor(Number((value * 10).toFixed(6))) / 10)}%`;
}

export function trendNote(cell: TrendCell, running: boolean): string {
    if (running) return 'berjalan';
    if (cell.target_units !== null) return '';
    return cell.expected ? 'belum diisi' : 'tidak ada target';
}

/** Monthly average over the finished months that have a target; the percent is total DO over total target. */
export function rangeAverage({ months, cells, currentMonth }: TrendSeries) {
    const filled = months.filter(
        (month) => month < currentMonth && (cells[month].target_units ?? 0) > 0,
    );
    if (filled.length === 0) return null;
    const total = (field: 'realization_units' | 'target_units') =>
        filled.reduce((sum, month) => sum + (cells[month][field] ?? 0), 0);
    const realization = total('realization_units');
    const target = total('target_units');
    return {
        months: filled.length,
        realization: realization / filled.length,
        target: target / filled.length,
        percent: (realization / target) * 100,
    };
}

/** One Bézier command per gap between evenly spaced points; monotone, so the curve never passes a value that was not reached. */
export function smoothSegments(points: [number, number][]): string[] {
    const rises = points.slice(1).map(([, y], i) => y - points[i][1]);
    const slope = (i: number) => {
        const before = rises[i - 1] ?? rises[i];
        const after = rises[i] ?? before;
        return before * after <= 0
            ? 0
            : (2 * before * after) / (before + after);
    };
    return rises.map((_, i) => {
        const [x0, y0] = points[i];
        const [x1, y1] = points[i + 1];
        const third = (x1 - x0) / 3;
        return `C${x0 + third},${y0 + slope(i) / 3} ${x1 - third},${y1 - slope(i + 1) / 3} ${x1},${y1}`;
    });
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
    legend: HTMLElement,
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
            'paint-order',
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
    const footer = 28;
    const canvas = document.createElement('canvas');
    canvas.width = (width + pad * 2) * scale;
    canvas.height = (height + header + footer + pad) * scale;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas tidak tersedia.');
    context.scale(scale, scale);
    // The copied colors follow the current theme, so the backdrop and header do too.
    const card = getComputedStyle(svg.closest('section') ?? svg);
    context.fillStyle = card.backgroundColor;
    context.fillRect(0, 0, width + pad * 2, height + header + footer + pad);
    context.fillStyle = card.color;
    context.font = '600 16px system-ui, sans-serif';
    context.fillText(title, pad, pad + 8);
    context.globalAlpha = 0.7;
    context.font = '12px system-ui, sans-serif';
    context.fillText(subtitle, pad, pad + 28);
    context.globalAlpha = 1;
    context.drawImage(image, pad, header, width, height);
    // Same entries as on screen, so the image names every line it shows.
    let x = pad;
    const y = header + height + footer / 2;
    for (const item of legend.querySelectorAll('li')) {
        const label = item.textContent;
        const line = getComputedStyle(item.querySelector('line')!);
        context.globalAlpha = Number(line.opacity);
        context.strokeStyle = line.stroke;
        context.lineWidth = parseFloat(line.strokeWidth);
        context.setLineDash(
            (line.strokeDasharray.match(/[\d.]+/g) ?? []).map(Number),
        );
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x + 24, y);
        context.stroke();
        context.globalAlpha = 1;
        context.fillText(label, x + 30, y + 4);
        x += 30 + context.measureText(label).width + 16;
    }
    return new Promise((resolve, reject) =>
        canvas.toBlob(
            (blob) =>
                blob ? resolve(blob) : reject(new Error('PNG gagal dibuat.')),
            'image/png',
        ),
    );
}
