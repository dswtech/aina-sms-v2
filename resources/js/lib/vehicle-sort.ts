type Sortable = {
    price_min: number | null;
    price_max: number | null;
    sales_points: number;
};

export const vehicleSorts = {
    name: 'Nama (A–Z)',
    price_min_asc: 'Harga dari: termurah',
    price_min_desc: 'Harga dari: termahal',
    price_max_asc: 'Harga sampai: termurah',
    price_max_desc: 'Harga sampai: termahal',
    points_desc: 'Poin: terbanyak',
    points_asc: 'Poin: tersedikit',
} as const;

export type VehicleSort = keyof typeof vehicleSorts;

// Input already arrives ordered by name; a stable sort keeps that as the tie-break.
export function sortVehicleModels<T extends Sortable>(
    models: T[],
    sort: VehicleSort,
): T[] {
    if (sort === 'name') return models;
    const key =
        sort === 'points_desc' || sort === 'points_asc'
            ? 'sales_points'
            : sort.startsWith('price_min')
              ? 'price_min'
              : 'price_max';
    const dir = sort.endsWith('desc') ? -1 : 1;
    return [...models].sort((a, b) => {
        const x = a[key];
        const y = b[key];
        if (x === y) return 0;
        if (x === null) return 1; // empty prices always last
        if (y === null) return -1;
        return (x - y) * dir;
    });
}
