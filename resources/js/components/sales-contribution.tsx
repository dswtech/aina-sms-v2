import { reportingPanel } from '@/components/reporting-tabs';
import { amount } from '@/components/team-performance';
import { chartMaximum, chartWidth } from '@/lib/dashboard-charts';
import { contribution, contributionSummary } from '@/lib/sales-contribution';
import type {
    ContributionReport,
    ContributionTeam,
} from '@/lib/sales-contribution';

const percent = (share: number | null) =>
    share === null ? '–' : `${Math.round(share)}%`;
const columns =
    'lg:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_9rem_5rem_6rem] lg:items-center lg:gap-x-4';

/** Tab panel: how much of each team's DO rests on each Sales, against their share of the target. */
export function SalesContribution({ report }: { report: ContributionReport }) {
    // One scale for every team, so bars compare across cards.
    const maximum = chartMaximum(
        report.teams.flatMap((team) =>
            contribution(team).rows.flatMap((row) => [
                row.doShare,
                row.targetShare,
            ]),
        ),
    );
    return (
        <div
            {...reportingPanel('contribution')}
            className="mx-auto grid w-full max-w-screen-2xl min-w-0 flex-1 content-start gap-6 px-5 pt-6 pb-28 sm:px-8 md:pb-12 lg:px-10"
        >
            <p className="max-w-3xl text-sm leading-6 text-muted-foreground">
                Porsi DO menunjukkan ketergantungan tim. Bandingkan dengan porsi
                target untuk menilai kontribusi secara adil. Melewati garis
                berarti di atas porsinya dalam tim, belum tentu mencapai target.
            </p>
            {report.teams.length === 0 && (
                <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
                    Belum ada tim yang dapat ditampilkan.
                </p>
            )}
            {report.teams.map((team) => (
                <TeamCard key={team.id} team={team} maximum={maximum} />
            ))}
        </div>
    );
}

function TeamCard({
    team,
    maximum,
}: {
    team: ContributionTeam;
    maximum: number;
}) {
    const { rows, total, missing } = contribution(team);
    const summary = contributionSummary(team);
    const titleId = `contribution-${team.id}`;
    return (
        <section
            aria-labelledby={titleId}
            className="min-w-0 overflow-hidden rounded-xl border bg-card"
        >
            <header className="grid gap-2 border-b p-5">
                <h2
                    id={titleId}
                    className="text-base font-semibold break-words"
                >
                    {team.name}
                    {!team.is_active && (
                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                            (Tim nonaktif)
                        </span>
                    )}
                </h2>
                {total === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        Belum ada DO bulan ini
                    </p>
                ) : (
                    summary && <p className="text-sm leading-6">{summary}</p>
                )}
                {missing > 0 && (
                    <p className="text-xs leading-5 text-muted-foreground">
                        Porsi target belum lengkap: {missing} Sales belum punya
                        target.
                    </p>
                )}
                <div
                    aria-hidden="true"
                    className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground"
                >
                    <span className="inline-flex items-center gap-2">
                        <span className="h-2 w-4 rounded-sm bg-primary" />
                        Porsi DO
                    </span>
                    <span className="inline-flex items-center gap-2">
                        <span className="h-3 w-0.5 bg-foreground" />
                        Porsi target
                    </span>
                </div>
            </header>
            {rows.length === 0 ? (
                <p className="p-5 text-sm text-muted-foreground">
                    Belum ada Sales di tim ini.
                </p>
            ) : (
                <>
                    <div
                        aria-hidden="true"
                        className={`hidden px-5 pt-4 text-right text-xs text-muted-foreground lg:grid ${columns}`}
                    >
                        <span className="col-start-3">DO / target</span>
                        <span>Porsi DO</span>
                        <span>Porsi target</span>
                    </div>
                    <ol className="divide-y">
                        {rows.map((row) => (
                            <li
                                key={row.id}
                                className={`grid gap-3 px-5 py-4 text-sm ${columns}`}
                            >
                                <h3 className="font-medium break-words">
                                    {row.name}
                                </h3>
                                <div
                                    aria-hidden="true"
                                    className="relative h-2.5 rounded-sm bg-muted"
                                >
                                    <span
                                        className="block h-full rounded-sm bg-primary"
                                        style={{
                                            width: `${chartWidth(row.doShare, maximum)}%`,
                                        }}
                                    />
                                    {row.targetShare !== null && (
                                        <span
                                            className="absolute -top-1 h-4.5 w-0.5 -translate-x-1/2 bg-foreground"
                                            style={{
                                                left: `${chartWidth(row.targetShare, maximum)}%`,
                                            }}
                                        />
                                    )}
                                </div>
                                <dl className="grid grid-cols-3 gap-3 tabular-nums lg:contents lg:text-right">
                                    {[
                                        [
                                            'DO / target',
                                            `${row.units} / ${amount(row.target, row.expected ? 'Belum ada target' : 'Tidak ada target')}`,
                                        ],
                                        ['Porsi DO', percent(row.doShare)],
                                        [
                                            'Porsi target',
                                            percent(row.targetShare),
                                        ],
                                    ].map(([label, value]) => (
                                        <div key={label} className="min-w-0">
                                            <dt className="text-xs text-muted-foreground lg:sr-only">
                                                {label}
                                            </dt>
                                            <dd className="font-medium break-words">
                                                {value}
                                            </dd>
                                        </div>
                                    ))}
                                </dl>
                            </li>
                        ))}
                    </ol>
                </>
            )}
        </section>
    );
}
