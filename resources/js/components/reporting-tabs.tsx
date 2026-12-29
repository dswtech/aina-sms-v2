import { router, usePage } from '@inertiajs/react';
import { useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { ReportingHeader } from '@/components/team-performance';
import { cn } from '@/lib/utils';

type View = 'performance' | 'contribution';

const tabs: { view: View; label: string }[] = [
    { view: 'performance', label: 'Target & Kinerja' },
    { view: 'contribution', label: 'Kontribusi Sales' },
];

/** Spread on the element below <ReportingTabs> that holds the open tab. */
export const reportingPanel = (view: View) => ({
    id: 'reporting-panel',
    role: 'tabpanel',
    'aria-labelledby': `tab-${view}`,
});

/** Page header with the tabs shared by Target and Kinerja Tim. */
export function ReportingTabs({
    title,
    period,
    view,
}: {
    title: string;
    period: string;
    view: View;
}) {
    const path = usePage().url.split('?')[0];
    const refs = useRef<Partial<Record<View, HTMLButtonElement>>>({});

    function select(next: View) {
        refs.current[next]?.focus();
        if (next === view) return;
        router.get(
            path,
            {
                ...(next === 'contribution' && { view: next }),
                period: period.slice(0, 7),
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    }

    function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
            return;
        event.preventDefault();
        if (event.key === 'Home') select('performance');
        else if (event.key === 'End') select('contribution');
        else select(view === 'performance' ? 'contribution' : 'performance');
    }

    return (
        <div className="mx-auto grid w-full max-w-screen-2xl min-w-0 gap-6 px-5 pt-8 sm:px-8 lg:px-10">
            <ReportingHeader title={title} period={period} />
            <div
                role="tablist"
                aria-label={`Bagian ${title}`}
                className="flex gap-1 border-b"
            >
                {tabs.map((tab) => (
                    <button
                        key={tab.view}
                        ref={(node) => {
                            if (node) refs.current[tab.view] = node;
                        }}
                        type="button"
                        role="tab"
                        id={`tab-${tab.view}`}
                        aria-selected={view === tab.view}
                        aria-controls="reporting-panel"
                        tabIndex={view === tab.view ? 0 : -1}
                        onClick={() => select(tab.view)}
                        onKeyDown={onKeyDown}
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
        </div>
    );
}
