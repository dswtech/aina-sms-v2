import type { SalesPointRow } from '@/components/sales-point-band';

export type SalesPointSortKey =
    | 'name'
    | 'category'
    | 'points'
    | 'percent'
    | 'band';
export type SalesPointSort = { key: SalesPointSortKey; dir: 'asc' | 'desc' };

const rank: Record<string, number> = {
    trainee: 0,
    silver: 1,
    gold: 2,
    platinum: 3,
    below: 0,
    '100': 1,
    '110': 2,
    '120': 3,
};

const value = (row: SalesPointRow, key: SalesPointSortKey) =>
    key === 'category' || key === 'band'
        ? (rank[row[key] ?? ''] ?? null)
        : row[key];

// Name starts A–Z; numbers start highest first.
export const nextSalesPointSort = (
    current: SalesPointSort | null,
    key: SalesPointSortKey,
): SalesPointSort =>
    current?.key === key
        ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: key === 'name' ? 'asc' : 'desc' };

// Stable sort keeps the server order as tie-break; empty values always last.
export function sortSalesPointRows<T extends SalesPointRow>(
    rows: T[],
    sort: SalesPointSort | null,
): T[] {
    if (sort === null) return rows;
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
        const x = value(a, sort.key);
        const y = value(b, sort.key);
        if (x === y) return 0;
        if (x === null) return 1;
        if (y === null) return -1;
        return (
            (typeof x === 'string'
                ? x.localeCompare(y as string, 'id')
                : x - (y as number)) * dir
        );
    });
}
