import { Head } from '@inertiajs/react';
import { ReportingTabs } from '@/components/reporting-tabs';
import { SalesContribution } from '@/components/sales-contribution';
import type { ReportingProps } from '@/components/team-performance';
import type { ContributionReport } from '@/lib/sales-contribution';
import Dashboard from '@/pages/dashboard';

export default function TeamPerformance(
    props: ReportingProps | { contribution: ContributionReport },
) {
    const open = 'contribution' in props;
    return (
        <>
            <Head title="Kinerja Tim" />
            <ReportingTabs
                title="Kinerja Tim"
                period={
                    open ? props.contribution.period : props.dashboard.period
                }
                view={open ? 'contribution' : 'performance'}
            />
            {open ? (
                <SalesContribution report={props.contribution} />
            ) : (
                <Dashboard {...props} title="Kinerja Tim" tabbed />
            )}
        </>
    );
}
TeamPerformance.layout = {
    breadcrumbs: [{ title: 'Kinerja Tim', href: '/team-performance' }],
};
