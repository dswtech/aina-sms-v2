import type { SalesEvaluation } from '@/components/sales-category-badge';
import { Badge } from '@/components/ui/badge';

export type SalesPointBand = 'below' | '100' | '110' | '120';
export type SalesPointRow = {
    user_id: number;
    name: string;
    is_active: boolean;
    category: string | null;
    category_label: string | null;
    evaluation: SalesEvaluation | null;
    units: number;
    points: number;
    target: number | null;
    percent: number | null;
    band: SalesPointBand | null;
    deals: {
        id: number;
        vehicle_model: string;
        done_on: string;
        points: number;
        fleet: boolean;
    }[];
};

export const SALES_POINT_BAND_LABELS: Record<SalesPointBand, string> = {
    below: '< 100%',
    '100': '≥ 100%',
    '110': '≥ 110%',
    '120': '≥ 120%',
};

export function SalesPointBandBadge({ band }: { band: SalesPointBand | null }) {
    if (band === null) return <span>–</span>;
    return (
        <Badge variant={band === 'below' ? 'outline' : 'default'}>
            {SALES_POINT_BAND_LABELS[band]}
        </Badge>
    );
}
