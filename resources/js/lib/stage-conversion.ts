export type ConversionReport = {
    stages: string[];
    rows: {
        id: number;
        name: string;
        counts: Record<string, number>;
        open: number;
    }[];
    totals: Record<string, number>;
};

export type ConversionStep = {
    stage: string;
    count: number;
    base: number;
    percent: number | null;
};

export type ConversionRow = ConversionReport['rows'][number] & {
    /** Each stage after Lead, measured from the stage before it. */
    steps: ConversionStep[];
    /** Last stage measured from the first: Lead to DO. */
    overall: number | null;
    weakStage: string | null;
    fewLeads: boolean;
};

/** Below this many deals one deal moves the percentage too far to judge. */
export const MIN_DEALS = 5;
const WEAK_GAP = 10;

export const percentOf = (count: number, base: number): number | null =>
    base > 0 ? (count * 100) / base : null;

export const conversionSteps = (
    stages: string[],
    counts: Record<string, number>,
): ConversionStep[] =>
    stages.slice(1).map((stage, index) => {
        const base = counts[stages[index]];
        return {
            stage,
            count: counts[stage],
            base,
            percent: percentOf(counts[stage], base),
        };
    });

export function conversionRows({
    stages,
    rows,
    totals,
}: ConversionReport): ConversionRow[] {
    const average = conversionSteps(stages, totals);
    return rows
        .map((row) => {
            const leads = row.counts[stages[0]];
            const steps = conversionSteps(stages, row.counts);
            let weakStage: string | null = null;
            let widest = 0;
            steps.forEach((step, index) => {
                const gap = (average[index].percent ?? 0) - (step.percent ?? 0);
                if (
                    step.base >= MIN_DEALS &&
                    gap >= WEAK_GAP &&
                    gap > widest
                ) {
                    widest = gap;
                    weakStage = step.stage;
                }
            });
            return {
                ...row,
                steps,
                overall: percentOf(row.counts[stages.at(-1)!], leads),
                weakStage,
                fewLeads: leads > 0 && leads < MIN_DEALS,
            };
        })
        .sort(
            (a, b) =>
                (b.overall ?? -1) - (a.overall ?? -1) ||
                a.name.localeCompare(b.name, 'id'),
        );
}

/** Known Sales keep their position, so a new period never recolours their lines. */
export const mergeLineOrder = (order: number[], ids: number[]): number[] => [
    ...order,
    ...ids.filter((id) => !order.includes(id)),
];

const COLORS = 8;
const dashes = [undefined, '2 4', '10 3 2 3'];

// shortcut: 24 distinct lines, the 25th repeats the first; add a pattern when a team grows past that.
export const lineStyle = (
    index: number,
): { color: string; dash: string | undefined } => ({
    color: `var(--sales-line-${(index % COLORS) + 1})`,
    dash: dashes[Math.floor(index / COLORS) % dashes.length],
});
