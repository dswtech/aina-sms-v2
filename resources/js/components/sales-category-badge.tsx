import { Medal } from 'lucide-react';

export type SalesCategoryKey = 'trainee' | 'silver' | 'gold' | 'platinum';
export type SalesEvaluationAction =
    | 'promote'
    | 'stay'
    | 'extend'
    | 'demote'
    | 'out';
export type SalesEvaluation = {
    category: SalesCategoryKey;
    period: {
        start: string;
        end: string;
        month_index: number;
        length: number;
        extended: boolean;
        status: 'running' | 'extension' | 'ended';
        points: number;
        promote_minimum: number | null;
        stay_minimum: number | null;
        extended_minimum: number;
        months: { month: string; units: number; points: number }[];
    };
    outcome: {
        action: SalesEvaluationAction;
        to: string | null;
        reason: string;
    } | null;
    zero_sales: {
        months: number;
        warning: boolean;
        // last month, while a late DO can still be entered for it and it has none
        open_month?: string;
    };
    latest_action: {
        action: SalesEvaluationAction;
        to: string | null;
        reason: string;
        period_end: string;
    } | null;
};

const color: Record<SalesCategoryKey, string> = {
    // bronze, so the four medals read as bronze → silver → gold → platinum
    trainee: 'text-orange-800 dark:text-orange-500',
    silver: 'text-slate-500 dark:text-slate-300',
    gold: 'text-amber-600 dark:text-amber-400',
    platinum: 'text-sky-600 dark:text-sky-300',
};

export function SalesCategoryBadge({
    category,
    label,
    iconOnly = false,
}: {
    category: SalesCategoryKey;
    label: string;
    iconOnly?: boolean;
}) {
    return (
        <span
            className="inline-flex items-center gap-1.5 font-medium"
            title={iconOnly ? label : undefined}
        >
            <Medal
                aria-hidden="true"
                className={`size-4 shrink-0 ${color[category]}`}
            />
            <span className={iconOnly ? 'sr-only' : undefined}>{label}</span>
        </span>
    );
}

export const categoryName = (key: string | null) =>
    key ? key.charAt(0).toUpperCase() + key.slice(1) : '';

export function outcomeText(outcome: NonNullable<SalesEvaluation['outcome']>) {
    const to = categoryName(outcome.to);
    return {
        promote: `Naik ke ${to}`,
        stay: `Tetap ${to}`,
        extend: 'Perpanjang 1 bulan',
        demote: `Turun ke ${to}`,
        out: 'Freelance/keluar',
    }[outcome.action];
}
