// Pure helpers for the transaction detail modal. No `@/` imports: node --test runs this file directly.

const RIGHT_MIN = 160;
const LEFT_MIN = 300;

export const clampPanelWidth = (requested: number, container: number) =>
    Math.max(RIGHT_MIN, Math.min(container - LEFT_MIN, requested));

export const daysInStageLabel = (days: number | null) =>
    days === null
        ? null
        : days === 0
          ? 'Baru pindah tahap hari ini'
          : `${days} hari di tahap ini`;

export const eventDate = (value: string) =>
    new Intl.DateTimeFormat('id-ID', {
        dateStyle: 'medium',
        timeZone: 'Asia/Jakarta',
    }).format(new Date(value));

/** `page` is newest first; the result reads oldest to newest and never repeats a key. */
export function mergeEarlier<T extends { key: string }>(
    shown: T[],
    page: T[],
): T[] {
    const known = new Set(shown.map((event) => event.key));

    return [...[...page].reverse().filter((e) => !known.has(e.key)), ...shown];
}

/** `null` while the choice is incomplete: nothing may be sent yet. */
export function areaPatch(chosen: string[]) {
    const [region, second] = chosen;
    if (!region) return { area: null };
    if (region === 'other')
        // The city step may be left empty; only a pending step (no second value) is incomplete.
        return second === undefined
            ? null
            : {
                  area: {
                      region_code: 'other',
                      district_code: null,
                      other_city: second.trim() || null,
                  },
              };

    return second
        ? {
              area: {
                  region_code: region,
                  district_code: second,
                  other_city: null,
              },
          }
        : null;
}

/** Only Iklan Digital has a channel; `null` until it is chosen. */
export function sourcePatch(chosen: string[]) {
    const [source, channel] = chosen;
    if (!source || (source === 'digital_ad' && !channel)) return null;

    return {
        source,
        source_channel: source === 'digital_ad' ? channel : null,
    };
}

/**
 * Whole rupiah, plain or grouped ("682000000", "Rp 682.000.000"). Anything else ("682 jt", "1,5") is
 * sent as typed so the server rejects it instead of a wrong amount being stored.
 */
export function rupiahValue(text: string): number | string {
    const amount = text.trim().replace(/^rp\.?\s*/i, '');

    return /^(\d+|\d{1,3}(\.\d{3})+)$/.test(amount)
        ? Number(amount.replaceAll('.', ''))
        : text;
}

/** Credit needs every step: leasing (and its name for Kredit Lain), then tenor, then insurance. */
export function financingPatch(chosen: string[]) {
    const [type, leasing, ...rest] = chosen;
    if (!type) return { financing: null };
    if (type === 'cash')
        return {
            financing: {
                type: 'cash',
                leasing_id: null,
                other_name: null,
                tenor_months: null,
                insurance_type: null,
            },
        };
    if (!leasing) return null;
    const other = leasing === 'other';
    const [name, tenor, insurance] = other ? rest : [null, ...rest];
    if ((other && !name?.trim()) || !tenor || !insurance) return null;

    return {
        financing: {
            type: 'credit',
            leasing_id: leasing,
            other_name: other ? name!.trim() : null,
            tenor_months: Number(tenor),
            insurance_type: insurance,
        },
    };
}

/** Tells the reader when the stage list holds fewer moves than the transaction has. */
export const stageCutoffLabel = (shown: number, total: number) =>
    total > shown
        ? `Menampilkan ${shown} perpindahan terbaru dari ${total}.`
        : null;

/** Remount key for the comment form: edit and reply on the same comment must not share state. */
export const composerKey = (
    editing: { id: number } | null,
    replyTo: { id: number } | null,
) => (editing ? `edit-${editing.id}` : replyTo ? `reply-${replyTo.id}` : 'new');

/** Pages are newest first and may overlap when a comment arrived in between; result is oldest to newest. */
export function combinePages<T extends { key: string }>(pages: T[][]): T[] {
    const seen = new Set<string>();

    return pages
        .flat()
        .filter((event) => !seen.has(event.key) && seen.add(event.key))
        .reverse();
}

const OPEN_STAGES = ['lead', 'prospect', 'hot_prospect', 'spk'];

/** Direction between two open stages; null when either is DO or Lost, or they are equal. */
export function stageDirection(from: string, to: string) {
    const a = OPEN_STAGES.indexOf(from);
    const b = OPEN_STAGES.indexOf(to);
    if (a < 0 || b < 0 || a === b) return null;

    return b > a ? 'forward' : 'backward';
}

/** Mirrors DealTransaction::transitionTo: one stage forward, any open stage back, or Lost. */
export function canMoveTo(from: string, to: string) {
    const at = OPEN_STAGES.indexOf(from);
    if (at < 0) return false;

    return (
        to === 'lost' ||
        to === (OPEN_STAGES[at + 1] ?? 'do') ||
        stageDirection(from, to) === 'backward'
    );
}

/** Earlier stages dated after a new SPK date: the server moves them along. One line per stage, its latest date. */
export function pulledStages(
    earlier: { label: string; date: string }[],
    spk: string,
) {
    const latest = new Map(earlier.map((stage) => [stage.label, stage.date]));

    return [...latest]
        .filter(([, date]) => date > spk)
        .map(([label, date]) => ({ label, date }));
}

/** The user's choice while it is still offered, else the next stage, else none: never a move back by default. */
export function stageChoice(
    chosen: string,
    current: string,
    offered: string[],
) {
    const next = OPEN_STAGES[OPEN_STAGES.indexOf(current) + 1] ?? 'do';

    return [chosen, next].find((stage) => offered.includes(stage)) ?? '';
}
