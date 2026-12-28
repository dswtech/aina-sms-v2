export const CHANNEL_LABELS: Record<string, string> = {
    facebook: 'Facebook',
    instagram: 'Instagram',
    tiktok: 'TikTok',
    website: 'Website',
    other: 'Lainnya',
};

export type Area = {
    region_code: string | null;
    district_code: string | null;
    region_name: string | null;
    district_name: string | null;
    other_city: string | null;
};
export type RowDetail = {
    source: string;
    source_channel: string | null;
    area: Area;
    financing: {
        type: string | null;
        leasing_id: number | null;
        other_name: string | null;
        leasing_name?: string | null;
        tenor_months?: number | null;
        insurance_type?: string | null;
    };
    supervisors: { id: number; name: string }[];
};

/** An empty or past closing month (Y-m, Asia/Jakarta) is outside every forecast. */
export const closingMonthStale = (
    month: string | null | undefined,
    now: Date = new Date(),
) =>
    !month ||
    month <
        new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Jakarta',
            year: 'numeric',
            month: '2-digit',
        }).format(now);

/** 3 past months, current Jakarta month, and `future` months ahead, plus any non-'missing' URL selection. */
export const closingMonthOptions = (
    selected = '',
    now: Date = new Date(),
    future = 6,
): string[] => {
    const [year, month] = now
        .toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
        .split('-')
        .map(Number);
    const months = Array.from({ length: 4 + future }, (_, idx) => {
        const date = new Date(Date.UTC(year, month - 1 + (idx - 3), 1));

        return date.toISOString().slice(0, 7);
    });
    if (selected && selected !== 'missing') {
        months.push(selected);
    }

    return [...new Set(months)].sort();
};

export const formatDate = (value: string | null) =>
    value
        ? new Date(value).toLocaleDateString('id-ID', {
              timeZone: 'Asia/Jakarta',
              day: '2-digit',
              month: 'short',
              year: 'numeric',
          })
        : '-';
export const sourceLabel = (t: RowDetail) =>
    t.source_channel
        ? `${t.source} · ${CHANNEL_LABELS[t.source_channel] ?? t.source_channel}`
        : t.source;
export const areaLabel = (t: { area: Area }, full = false) => {
    const {
        district_name: district,
        region_name: region,
        other_city: city,
    } = t.area;
    if (city) return city;
    if (t.area.region_code === 'other') return 'Kota Lain';
    if (!district) return '-';
    // Names repeat across regions (e.g. Cisarua), so the parent is always shown in full mode.
    return full && region ? `${district}, ${region}` : district;
};
export const supervisorLabel = (t: RowDetail) =>
    t.supervisors.map((user) => user.name).join(', ') || '-';
const INSURANCE_LABELS: Record<string, string> = {
    tlo: 'TLO',
    all_risk: 'All Risk',
    combination: 'Kombinasi',
};
/** `main` is the type and leasing; `detail` the credit terms, shown on a second line where there is room. */
export const financingParts = (
    t: Pick<RowDetail, 'financing'>,
): { main: string; detail: string } => {
    if (t.financing.type === 'cash') return { main: 'Cash', detail: '' };
    if (t.financing.type !== 'credit')
        return { main: 'Belum ditentukan', detail: '' };
    const { leasing_name, other_name, tenor_months, insurance_type } =
        t.financing;

    return {
        main: ['Kredit', leasing_name ?? other_name]
            .filter(Boolean)
            .join(' · '),
        detail: [
            tenor_months ? `${tenor_months} bulan` : null,
            insurance_type
                ? (INSURANCE_LABELS[insurance_type] ?? insurance_type)
                : null,
        ]
            .filter(Boolean)
            .join(' · '),
    };
};
export const financingLabel = (t: RowDetail) => {
    const { main, detail } = financingParts(t);

    return [main, detail].filter(Boolean).join(' · ');
};
