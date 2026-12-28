import { router } from '@inertiajs/react';
import {
    AtSign,
    BadgeCheck,
    Briefcase,
    CalendarDays,
    Car,
    Cake,
    Coins,
    CreditCard,
    Home,
    MapPin,
    Palette,
    Phone,
    Store,
    User,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { VehicleOption } from '@/components/transaction-fields';
import type { ReactNode } from 'react';
import { formatMonth } from '@/lib/calendar';
import {
    GENDERS,
    INSURANCES,
    OCCUPATIONS,
    OWNERSHIPS,
    TENORS,
    ownershipLabel,
} from '@/lib/customer-profile';
import {
    areaPatch,
    financingPatch,
    rupiahValue,
    sourcePatch,
} from '@/lib/transaction-detail';
import {
    CHANNEL_LABELS,
    areaLabel,
    closingMonthOptions,
    closingMonthStale,
    financingParts,
    sourceLabel,
} from '@/lib/transaction-labels';
import type { TransactionDetailData } from '@/types/history';
import { PropertyPicker } from './property-picker';
import type { PickerStep } from './property-picker';

type Props = {
    detail: TransactionDetailData;
    regions: { code: string; name: string }[];
    districts: { code: string; region_code: string; name: string }[];
    leasings: { id: number; name: string }[];
    vehicleOptions: VehicleOption[];
    sources: { value: string; label: string }[];
    canEdit: boolean;
    onSaved: () => void;
    /** Shown beside the Transaksi card when the panel is wide enough (the stage timeline). */
    aside?: ReactNode;
};

// Stages from which a value is required: shown beside an empty value so it can be filled early.
const REQUIRED_AT = {
    gender: 'Prospect',
    address: 'Prospect',
    birth_date: 'DO',
    occupation: 'SPK',
    area: 'SPK',
    vehicle: 'SPK',
    ownership: 'DO',
};
const LOCKED_VEHICLE_STAGES = ['spk', 'do'];

// Keeps this panel's validation errors apart from the page's own forms.
const ERROR_BAG = 'transactionDetail';

function Card({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div
            role="group"
            aria-label={title}
            className="rounded-lg border px-3 pt-2 pb-1"
        >
            <h3 className="text-xs text-muted-foreground">{title}</h3>
            {children}
        </div>
    );
}

function Row({
    icon: Icon,
    label,
    children,
    wide = false,
}: {
    icon: typeof MapPin;
    label: string;
    children: ReactNode;
    /** Spans both columns of the two-column Pelanggan grid. */
    wide?: boolean;
}) {
    return (
        <div
            className={`grid grid-cols-1 items-start text-sm @min-[22rem]:grid-cols-[8rem_minmax(0,1fr)] ${wide ? '@min-[34rem]:col-span-full' : ''}`}
        >
            <span className="flex min-h-6 items-center gap-2 pt-1 text-muted-foreground @min-[22rem]:min-h-11 @min-[22rem]:pt-0">
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                {label}
            </span>
            {children}
        </div>
    );
}

export function DetailProperties({
    detail,
    regions,
    districts,
    leasings,
    vehicleOptions,
    sources,
    canEdit,
    onSaved,
    aside,
}: Props) {
    const canEditCustomer = detail.can_edit_customer;
    const [error, setError] = useState<string | null>(null);
    const [saved, setSaved] = useState(false);
    const savedTimer = useRef<number | undefined>(undefined);
    // Draft is dropped whenever the server notes change (adjust-state-during-render pattern).
    const [draft, setDraft] = useState<string | null>(null);
    const [seenNotes, setSeenNotes] = useState(detail.notes);
    if (seenNotes !== detail.notes) {
        setSeenNotes(detail.notes);
        setDraft(null);
    }
    const notes = draft ?? detail.notes ?? '';

    // Closing the modal (Escape) removes the textarea without a blur: send what is still unsaved.
    const unsaved = useRef<{ url: string; value: string } | null>(null);
    useEffect(() => {
        unsaved.current =
            canEdit && draft !== null && draft !== (detail.notes ?? '')
                ? { url: `/transactions/${detail.public_id}`, value: draft }
                : null;
    }, [canEdit, draft, detail.notes, detail.public_id]);
    useEffect(
        () => () => {
            const pending = unsaved.current;
            if (pending)
                router.patch(
                    pending.url,
                    { notes: pending.value || null },
                    {
                        preserveScroll: true,
                        preserveState: true,
                        async: true,
                        errorBag: ERROR_BAG,
                    },
                );
        },
        [],
    );

    const save = (
        data: Record<string, unknown>,
        url = `/transactions/${detail.public_id}`,
    ) => {
        setError(null);
        // Pickers show server values, so they revert on their own; a typed note stays for another try.
        const fail = (message: string) => setError(message);
        router.patch(url, data as never, {
            preserveScroll: true,
            preserveState: true,
            async: true, // a following edit must not cancel this request
            errorBag: ERROR_BAG,
            onSuccess: () => {
                setSaved(true);
                // An earlier save's timer must not hide this one.
                window.clearTimeout(savedTimer.current);
                savedTimer.current = window.setTimeout(
                    () => setSaved(false),
                    1600,
                );
                onSaved();
            },
            onError: (errors) =>
                fail(
                    Object.values(errors)[0] ??
                        'Perubahan belum tersimpan. Coba lagi.',
                ),
            onHttpException: () => {
                fail('Perubahan belum tersimpan. Muat ulang lalu coba lagi.');

                return false;
            },
            onNetworkError: () => {
                fail('Koneksi terputus. Perubahan belum tersimpan.');

                return false;
            },
        });
    };

    const commit = (patch: Record<string, unknown> | null) => {
        if (patch) save(patch);
    };
    const commitCustomer = (patch: Record<string, unknown> | null) => {
        if (patch && detail.customer.public_id)
            save(
                { customer: patch },
                `/customers/${detail.customer.public_id}/profile`,
            );
    };

    const hint = (field: keyof typeof REQUIRED_AT, filled: boolean) =>
        filled ? '' : `Belum diisi · wajib di ${REQUIRED_AT[field]}`;
    const vehicleLocked = LOCKED_VEHICLE_STAGES.includes(detail.current_stage);
    const vehicleStep = (chosen: string[]): PickerStep | null =>
        chosen.length > 0
            ? null
            : {
                  title: 'Kendaraan',
                  options: [
                      ...(vehicleLocked
                          ? []
                          : [{ value: '', label: 'Belum ditentukan' }]),
                      ...vehicleOptions.flatMap((group) =>
                          group.models.map((model) => ({
                              value: model.name,
                              label: `${model.name} · ${group.type}`,
                          })),
                      ),
                  ],
              };
    const optionStep =
        (title: string, options: { value: string; label: string }[]) =>
        (chosen: string[]): PickerStep | null =>
            chosen.length > 0 ? null : { title, options };
    const textStep =
        (title: string, type?: 'date') =>
        (chosen: string[]): PickerStep | null =>
            chosen.length > 0 ? null : { title, text: true, type };
    const customerAreaStep = (chosen: string[]): PickerStep | null => {
        const next = areaStep(chosen);

        // The server never blanks a customer value, so there is no "Belum diisi" choice here.
        return next && 'options' in next
            ? { ...next, options: next.options.filter((o) => o.value !== '') }
            : next;
    };

    const regionName = (code: string) =>
        regions.find((region) => region.code === code)?.name ?? code;

    const areaStep = (chosen: string[]): PickerStep | null => {
        if (chosen.length === 0)
            return {
                title: 'Kabupaten/Kota',
                options: [
                    { value: '', label: 'Belum diisi' },
                    ...regions.map((r) => ({ value: r.code, label: r.name })),
                    { value: 'other', label: 'Kota Lain' },
                ],
            };
        if (chosen.length > 1 || chosen[0] === '') return null;
        if (chosen[0] === 'other')
            return {
                title: 'Nama kota (boleh dikosongkan)',
                text: true,
                optional: true,
            };

        return {
            title: `Kecamatan di ${regionName(chosen[0])}`,
            options: districts
                .filter((d) => d.region_code === chosen[0])
                .map((d) => ({ value: d.code, label: d.name })),
        };
    };

    // A past month is outside every forecast, so only this month and the next twelve are offered.
    const closingOptions = [
        { value: '', label: 'Belum diisi' },
        ...closingMonthOptions('', new Date(), 12)
            .filter((month) => !closingMonthStale(month))
            .map((month) => ({
                value: month,
                label: formatMonth(`${month}-01`),
            })),
    ];

    const sourceStep = (chosen: string[]): PickerStep | null => {
        if (chosen.length === 0)
            return { title: 'Sumber lead', options: sources };
        if (chosen.length > 1 || chosen[0] !== 'digital_ad') return null;

        return {
            title: 'Kanal digital',
            options: Object.entries(CHANNEL_LABELS).map(([value, label]) => ({
                value,
                label,
            })),
        };
    };

    const financingStep = (chosen: string[]): PickerStep | null => {
        if (chosen.length === 0)
            return {
                title: 'Pembiayaan',
                options: [
                    { value: '', label: 'Belum ditentukan' },
                    { value: 'cash', label: 'Cash' },
                    { value: 'credit', label: 'Kredit' },
                ],
            };
        if (chosen[0] !== 'credit') return null;
        if (chosen.length === 1)
            return {
                title: 'Leasing',
                options: [
                    ...leasings.map((l) => ({
                        value: String(l.id),
                        label: l.name,
                    })),
                    { value: 'other', label: 'Kredit Lain' },
                ],
            };
        if (chosen.length === 2 && chosen[1] === 'other')
            return { title: 'Nama leasing', text: true };
        // Past the leasing (and its name for Kredit Lain): tenor, then insurance.
        const done = chosen[1] === 'other' ? 3 : 2;
        if (chosen.length === done)
            return {
                title: 'Tenor',
                options: TENORS.map((months) => ({
                    value: String(months),
                    label: `${months} bulan`,
                })),
            };
        if (chosen.length === done + 1)
            return {
                title: 'Jenis asuransi',
                options: INSURANCES.map((i) => ({
                    value: i.value,
                    label: i.label,
                })),
            };

        return null;
    };

    const customerArea = detail.customer.area;
    const customerAreaLabel = customerArea.other_city
        ? customerArea.other_city
        : customerArea.region_code === 'other'
          ? 'Kota Lain'
          : (districts.find((d) => d.code === customerArea.district_code)
                ?.name ?? '-');
    const optionLabel = (
        options: { value: string; label: string }[],
        value: string | null,
    ) => options.find((o) => o.value === value)?.label ?? '-';

    return (
        // @container: the layout follows the width of this panel, which depends on the right panel, not the window.
        <section
            aria-label="Properti transaksi"
            className="@container space-y-3"
        >
            <Card title="Pelanggan">
                <div className="grid grid-cols-1 gap-x-6 @min-[34rem]:grid-cols-2">
                    <Row icon={Phone} label="Telepon">
                        <PropertyPicker
                            label="Telepon"
                            display={detail.customer.phone || '-'}
                            disabled={!canEditCustomer}
                            getStep={textStep('Telepon')}
                            onCommit={(chosen) =>
                                commitCustomer({ phone: chosen[0]?.trim() })
                            }
                        />
                    </Row>
                    <Row icon={AtSign} label="Media sosial">
                        <PropertyPicker
                            label="Media sosial"
                            display={
                                detail.customer.social_media_account ??
                                'Belum diisi'
                            }
                            disabled={!canEditCustomer}
                            getStep={textStep('Media sosial')}
                            onCommit={(chosen) =>
                                commitCustomer({
                                    social_media_account: chosen[0]?.trim(),
                                })
                            }
                        />
                    </Row>
                    <Row icon={User} label="Gender">
                        <PropertyPicker
                            label="Gender"
                            display={
                                detail.customer.gender
                                    ? optionLabel(
                                          GENDERS,
                                          detail.customer.gender,
                                      )
                                    : hint('gender', false)
                            }
                            disabled={!canEditCustomer}
                            getStep={optionStep('Gender', GENDERS)}
                            onCommit={(chosen) =>
                                commitCustomer({ gender: chosen[0] })
                            }
                        />
                    </Row>
                    <Row icon={Cake} label="Tanggal lahir">
                        <PropertyPicker
                            label="Tanggal lahir"
                            display={
                                detail.customer.birth_date ??
                                hint('birth_date', false)
                            }
                            disabled={!canEditCustomer}
                            getStep={textStep('Tanggal lahir', 'date')}
                            onCommit={(chosen) =>
                                commitCustomer({
                                    birth_date: chosen[0]?.trim(),
                                })
                            }
                        />
                    </Row>
                    <Row icon={Briefcase} label="Pekerjaan">
                        <PropertyPicker
                            label="Pekerjaan"
                            display={
                                detail.customer.occupation
                                    ? optionLabel(
                                          OCCUPATIONS,
                                          detail.customer.occupation,
                                      )
                                    : hint('occupation', false)
                            }
                            disabled={!canEditCustomer}
                            getStep={optionStep('Pekerjaan', OCCUPATIONS)}
                            onCommit={(chosen) =>
                                commitCustomer({ occupation: chosen[0] })
                            }
                        />
                    </Row>
                    <Row icon={MapPin} label="Kecamatan">
                        <PropertyPicker
                            label="Kecamatan pelanggan"
                            display={
                                customerAreaLabel === '-'
                                    ? hint('area', false)
                                    : customerAreaLabel
                            }
                            disabled={!canEditCustomer}
                            getStep={customerAreaStep}
                            onCommit={(chosen) =>
                                commitCustomer(areaPatch(chosen))
                            }
                        />
                    </Row>
                    <Row icon={Home} label="Alamat" wide>
                        <PropertyPicker
                            label="Alamat"
                            display={
                                detail.customer.address ??
                                hint('address', false)
                            }
                            disabled={!canEditCustomer}
                            getStep={textStep('Alamat')}
                            onCommit={(chosen) =>
                                commitCustomer({ address: chosen[0]?.trim() })
                            }
                        />
                    </Row>
                </div>
            </Card>
            <div
                className={`grid items-start gap-3 ${aside ? '@min-[35rem]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]' : ''}`}
            >
                <Card title="Transaksi">
                    <Row icon={Car} label="Kendaraan">
                        <PropertyPicker
                            label="Kendaraan"
                            display={
                                detail.vehicle_model ?? hint('vehicle', false)
                            }
                            disabled={!canEdit}
                            getStep={vehicleStep}
                            onCommit={(chosen) =>
                                commit({ vehicle_model: chosen[0] || null })
                            }
                        />
                    </Row>
                    <Row icon={Palette} label="Warna">
                        <PropertyPicker
                            label="Warna"
                            display={detail.vehicle_color ?? 'Belum diisi'}
                            disabled={!canEdit}
                            getStep={textStep('Warna kendaraan')}
                            onCommit={(chosen) =>
                                commit({
                                    vehicle_color: chosen[0]?.trim() || null,
                                })
                            }
                        />
                    </Row>
                    <Row icon={BadgeCheck} label="Ownership">
                        <PropertyPicker
                            label="Ownership"
                            display={
                                ownershipLabel(detail.vehicle_ownership) ??
                                hint('ownership', false)
                            }
                            disabled={!canEdit}
                            getStep={optionStep('Ownership', OWNERSHIPS)}
                            onCommit={(chosen) =>
                                commit({ vehicle_ownership: chosen[0] })
                            }
                        />
                    </Row>
                    <Row icon={MapPin} label="Area">
                        <PropertyPicker
                            label="Area"
                            display={areaLabel(detail, true)}
                            disabled={!canEdit}
                            getStep={areaStep}
                            onCommit={(chosen) => commit(areaPatch(chosen))}
                        />
                    </Row>
                    <Row icon={CreditCard} label="Pembiayaan">
                        <PropertyPicker
                            label="Pembiayaan"
                            display={financingParts(detail).main}
                            detail={financingParts(detail).detail}
                            disabled={!canEdit}
                            getStep={financingStep}
                            onCommit={(chosen) =>
                                commit(financingPatch(chosen))
                            }
                        />
                    </Row>
                    <Row icon={Store} label="Sumber">
                        <PropertyPicker
                            label="Sumber"
                            display={sourceLabel(detail)}
                            disabled={!canEdit}
                            getStep={sourceStep}
                            onCommit={(chosen) => commit(sourcePatch(chosen))}
                        />
                    </Row>
                    <Row icon={Coins} label="Estimasi nilai">
                        <PropertyPicker
                            label="Estimasi nilai"
                            display={
                                detail.estimated_value?.toLocaleString(
                                    'id-ID',
                                ) ?? 'Belum diisi'
                            }
                            disabled={!canEdit}
                            getStep={textStep(
                                'Estimasi nilai (Rp, contoh 250.000.000)',
                            )}
                            onCommit={(chosen) =>
                                commit({
                                    estimated_value: rupiahValue(chosen[0]),
                                })
                            }
                        />
                    </Row>
                    <Row icon={CalendarDays} label="Estimasi closing">
                        <PropertyPicker
                            label="Estimasi closing"
                            display={
                                detail.expected_closing_month
                                    ? formatMonth(
                                          `${detail.expected_closing_month}-01`,
                                      )
                                    : 'Belum diisi'
                            }
                            disabled={!canEdit}
                            getStep={optionStep(
                                'Estimasi bulan closing',
                                closingOptions,
                            )}
                            onCommit={(chosen) =>
                                commit({
                                    expected_closing_month: chosen[0] || null,
                                })
                            }
                        />
                    </Row>
                    <div className="mt-1 border-t pt-1">
                        <textarea
                            aria-label="Keterangan"
                            placeholder={
                                canEdit
                                    ? 'Tambah keterangan…'
                                    : 'Tidak ada keterangan'
                            }
                            value={notes}
                            readOnly={!canEdit}
                            maxLength={2000}
                            onChange={(event) => setDraft(event.target.value)}
                            onBlur={() => {
                                if (
                                    draft !== null &&
                                    draft !== (detail.notes ?? '')
                                )
                                    save({ notes: draft || null });
                                else setDraft(null);
                            }}
                            className="-mx-2 block field-sizing-content min-h-16 w-[calc(100%+1rem)] resize-none rounded-md border-0 bg-transparent px-2 py-2 text-sm leading-6 outline-none hover:bg-muted read-only:hover:bg-transparent focus:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                        />
                    </div>
                </Card>
                {aside}
            </div>
            <div className="min-h-5 text-right text-xs">
                {error && (
                    <p role="alert" className="text-destructive">
                        {error}
                    </p>
                )}
                {saved && !error && (
                    <p role="status" className="text-green-600">
                        Tersimpan
                    </p>
                )}
            </div>
        </section>
    );
}
