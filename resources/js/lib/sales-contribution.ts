export type ContributionSales = {
    id: number;
    name: string;
    units: number;
    target: number | null;
    /** False when no personal target was owed, e.g. a former member's late DO. */
    expected: boolean;
};
export type ContributionTeam = {
    id: string;
    name: string;
    is_active: boolean;
    sales: ContributionSales[];
};
export type ContributionReport = { period: string; teams: ContributionTeam[] };

/** Each Sales' share of the team's DO beside their share of its personal targets, in unrounded percent. */
export function contribution({ sales }: ContributionTeam) {
    const total = sales.reduce((sum, row) => sum + row.units, 0);
    const targets = sales.reduce((sum, row) => sum + (row.target ?? 0), 0);
    const missing = sales.filter(
        (row) => row.expected && row.target === null,
    ).length;
    const rows = sales
        .map((row) => ({
            ...row,
            doShare: total > 0 ? (row.units / total) * 100 : null,
            // A partly filled team would inflate the shares of those who do have a target.
            targetShare:
                missing === 0 && targets > 0 && row.target !== null
                    ? (row.target / targets) * 100
                    : null,
        }))
        .sort(
            (a, b) => b.units - a.units || a.name.localeCompare(b.name, 'id'),
        );
    return { rows, total, missing };
}

/** How much of the team's DO rests on its top two Sales. */
export function contributionSummary(team: ContributionTeam): string | null {
    const { rows, total } = contribution(team);
    if (rows.length < 3 || total === 0) return null;
    const [first, second, third] = rows;
    if (second.units === 0)
        return `Semua ${total} DO berasal dari ${first.name}.`;
    const units = first.units + second.units;
    const summary = `${first.name} dan ${second.name} menyumbang ${units} dari ${total} DO (${Math.round((units / total) * 100)}%).`;
    // On a tie the second name is only alphabetical, so its target says nothing.
    if (
        second.units === third.units ||
        first.targetShare === null ||
        second.targetShare === null
    )
        return summary;
    return `${summary} Porsi target mereka ${Math.round(first.targetShare + second.targetShare)}%.`;
}
