import { Head, router, usePage } from '@inertiajs/react';
import { useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { FilterPanel } from '@/components/filter-panel';
import { MonthRangeFields } from '@/components/month-range-fields';
import {
    StageAchievementTable,
    type StageAchievementData,
} from '@/components/stage-achievement-table';
import { StageConversion } from '@/components/stage-conversion';
import { formatMonthRange, monthRangeError } from '@/lib/month-range';
import { mergeLineOrder } from '@/lib/stage-conversion';
import type { ConversionReport } from '@/lib/stage-conversion';
import { cn } from '@/lib/utils';

type Period = { from: string; to: string };
type Props =
    | { view: 'achievement'; report: StageAchievementData & Period }
    | { view: 'conversion'; report: ConversionReport & Period };

const tabs = [
    { view: 'achievement', label: 'Capaian' },
    { view: 'conversion', label: 'Konversi' },
] as const;

export default function StageAchievementPage(props: Props) {
    const { view, report } = props;
    const { url } = usePage();
    const [from, setFrom] = useState(report.from);
    const [to, setTo] = useState(report.to);
    const tabRefs = useRef<Partial<Record<Props['view'], HTMLButtonElement>>>(
        {},
    );
    // Kept here, not in the chart, so visiting Capaian does not reset the lines.
    const [hiddenSales, setHiddenSales] = useState<number[]>([]);
    const [knownSales, setKnownSales] = useState<number[]>([]);
    const lineOrder =
        view === 'conversion'
            ? mergeLineOrder(
                  knownSales,
                  report.rows.map((row) => row.id).sort((a, b) => a - b),
              )
            : knownSales;
    if (lineOrder.length !== knownSales.length) setKnownSales(lineOrder);
    const periodLabel = formatMonthRange(report.from, report.to);

    function visit(
        next: Props['view'],
        period: Partial<Period>,
        syncFields = false,
    ) {
        router.get(
            '/analytics/stage-achievement',
            {
                ...(next === 'conversion' && { view: next }),
                ...period,
            },
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                onSuccess: (page) => {
                    if (!syncFields) return;
                    const loaded = page.props.report as Period;
                    setFrom(loaded.from);
                    setTo(loaded.to);
                },
            },
        );
    }

    function selectTab(next: Props['view']) {
        if (next === view) return;
        // Only a period the user picked is in the URL; without one each tab opens on its own default.
        const query = new URLSearchParams(url.split('?')[1]);
        const picked = Object.fromEntries(
            ['from', 'to'].flatMap((key) =>
                query.has(key) ? [[key, query.get(key)!]] : [],
            ),
        );
        visit(next, picked, true);
    }

    function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
            return;
        event.preventDefault();
        const next =
            event.key === 'Home'
                ? 'achievement'
                : event.key === 'End'
                  ? 'conversion'
                  : view === 'achievement'
                    ? 'conversion'
                    : 'achievement';
        selectTab(next);
        tabRefs.current[next]?.focus();
    }

    return (
        <>
            <Head title="Capaian Sales" />
            <div className="mx-auto w-full max-w-screen-2xl flex-1 px-5 pt-8 pb-28 sm:px-8 sm:pt-10 md:pb-12 lg:px-10">
                <header className="mb-6">
                    <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                        Capaian Sales
                    </h1>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                        {view === 'conversion'
                            ? 'Persentase lead setiap Sales yang sampai ke tiap tahap.'
                            : 'Jumlah transaksi per tahap yang dicapai setiap Sales, berdasarkan tanggal tahap sah.'}
                    </p>
                </header>
                <div
                    role="tablist"
                    aria-label="Bagian Capaian Sales"
                    className="mb-6 flex gap-1 border-b"
                >
                    {tabs.map((tab) => (
                        <button
                            key={tab.view}
                            ref={(node) => {
                                if (node) tabRefs.current[tab.view] = node;
                            }}
                            type="button"
                            role="tab"
                            id={`tab-${tab.view}`}
                            aria-selected={view === tab.view}
                            aria-controls="stage-achievement-panel"
                            tabIndex={view === tab.view ? 0 : -1}
                            onClick={() => selectTab(tab.view)}
                            onKeyDown={onTabKeyDown}
                            className={cn(
                                '-mb-px flex min-h-11 items-center border-b-2 px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                view === tab.view
                                    ? 'border-primary text-primary'
                                    : 'border-transparent text-muted-foreground hover:text-foreground',
                            )}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
                <div
                    id="stage-achievement-panel"
                    role="tabpanel"
                    aria-labelledby={`tab-${view}`}
                    className="space-y-6"
                >
                    <FilterPanel
                        iconOnly
                        title="Filter Capaian Sales"
                        summary={
                            view === 'conversion'
                                ? `Lead dibuat: ${periodLabel}`
                                : periodLabel
                        }
                    >
                        <MonthRangeFields
                            id="stage-achievement-period"
                            from={from}
                            to={to}
                            onChange={(start, end) => {
                                setFrom(start);
                                setTo(end);
                                if (!monthRangeError(start, end))
                                    visit(view, { from: start, to: end });
                            }}
                        />
                    </FilterPanel>
                    {props.view === 'conversion' ? (
                        <StageConversion
                            report={props.report}
                            order={lineOrder}
                            hidden={hiddenSales}
                            onHiddenChange={setHiddenSales}
                        />
                    ) : (
                        <StageAchievementTable data={props.report} />
                    )}
                </div>
            </div>
        </>
    );
}
