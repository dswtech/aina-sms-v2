import { formatShare } from '@/lib/area-map';

export function BarRow({
    label,
    parts,
    maximum,
    total,
    compact = false,
    stacked = false,
}: {
    label: string;
    parts: { count: number; color: string }[];
    maximum: number;
    total: number;
    /** Short labels: gives the bar more room on phones. */
    compact?: boolean;
    /** Narrow cards: the bar sits on its own line under the label. */
    stacked?: boolean;
}) {
    const count = parts.reduce((sum, part) => sum + part.count, 0);
    return (
        <span
            className={`grid min-h-7 items-center gap-x-3 text-sm ${stacked ? 'grid-cols-[minmax(0,1fr)_2rem_3.25rem] gap-y-1' : compact ? 'grid-cols-[4.5rem_minmax(0,1fr)_2rem_3.25rem] sm:grid-cols-[minmax(0,8rem)_minmax(0,1fr)_2rem_3.25rem]' : 'grid-cols-[minmax(0,8rem)_minmax(0,1fr)_2rem_3.25rem]'}`}
        >
            <span>{label}</span>
            <span
                aria-hidden="true"
                className={`flex gap-0.5 ${stacked ? 'order-last col-span-full h-2' : 'h-3.5'}`}
            >
                {parts
                    .filter((part) => part.count > 0)
                    .map((part) => (
                        <span
                            key={part.color}
                            className="last:rounded-r"
                            style={{
                                width: `${(part.count / Math.max(1, maximum)) * 100}%`,
                                background: part.color,
                            }}
                        />
                    ))}
            </span>
            <span className="text-right font-medium tabular-nums">{count}</span>
            <span className="text-right text-muted-foreground tabular-nums">
                {formatShare(count, total)}
            </span>
        </span>
    );
}
