// No `@/` value imports: node --test runs this file directly.

export type RelatedDos = {
    total: number;
    points: number;
    rows: {
        date: string;
        customer: string;
        sales: string;
        points: number;
        public_id: string;
    }[];
};

export type AuditEntry = {
    key: string;
    at: string;
    actor: string | null;
    type: string | null;
    type_label: string;
    object: string;
    summary: string;
    reason: string | null;
    event_date: string | null;
    note: string | null;
    changes: { label: string; before: string; after: string }[];
    transaction: { public_id: string | null; deleted: boolean } | null;
    related_dos: RelatedDos | null;
};

const dayKey = new Intl.DateTimeFormat('en-CA', {
    dateStyle: 'short',
    timeZone: 'Asia/Jakarta',
});

/** Entries arrive newest first; each Jakarta day becomes one group. */
export function groupByDay<T extends Pick<AuditEntry, 'at'>>(
    entries: T[],
): { day: string; entries: T[] }[] {
    const groups: { day: string; entries: T[] }[] = [];
    for (const entry of entries) {
        const day = dayKey.format(new Date(entry.at));
        const last = groups.at(-1);
        if (last?.day === day) last.entries.push(entry);
        else groups.push({ day, entries: [entry] });
    }

    return groups;
}
