import { NativeSelect } from '@/components/ui/native-select';
import { router } from '@inertiajs/react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useState } from 'react';
import { CustomerProfileFields } from '@/components/customer-profile-fields';
import { DatePicker, toDate } from '@/components/date-picker';
import { DoChecklist, emptyDoChecklist } from '@/components/do-checklist';
import { ClosingMonthForm } from '@/components/team-performance';
import { VehicleSelect } from '@/components/transaction-fields';
import type { VehicleOption } from '@/components/transaction-fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    draftFromProfile,
    missingProfileFields,
    OWNERSHIPS,
    profilePayload,
    requiredProfileFields,
} from '@/lib/customer-profile';
import {
    canMoveTo,
    eventDate,
    stageChoice,
    stageDirection,
} from '@/lib/transaction-detail';
import type { TransactionDetailData } from '@/types/history';

export type StageAction =
    | 'cancel'
    | 'delete'
    | 'correct'
    | 'correct-spk-date'
    | null;

type Option = { value: string; label: string };

type Props = {
    detail: TransactionDetailData;
    action: Exclude<StageAction, 'correct' | 'correct-spk-date'>;
    stages: Option[];
    lostReasons: Option[];
    vehicleOptions: VehicleOption[];
    regions: { code: string; name: string }[];
    districts: { code: string; region_code: string; name: string }[];
    onDone: () => void;
    onStale: () => void;
    onCancel: () => void;
};

// Keeps this form's validation errors apart from the properties panel and the page.
const ERROR_BAG = 'transactionStage';

const selectClass = 'mt-2';

const titles = {
    cancel: 'Batalkan DO',
    delete: 'Hapus transaksi',
    stage: 'Ubah tahap',
};

export function StageForm({
    detail,
    action,
    stages,
    lostReasons,
    vehicleOptions,
    regions,
    districts,
    onDone,
    onStale,
    onCancel,
}: Props) {
    const choices = stages.filter(
        (item) =>
            canMoveTo(detail.current_stage, item.value) &&
            (item.value !== 'do' || detail.can_record_do),
    );
    // Starts on the next stage forward, and returns there if a refresh withdraws the chosen stage.
    const [chosenStage, setChosenStage] = useState('');
    const toStage = stageChoice(
        chosenStage,
        detail.current_stage,
        choices.map((item) => item.value),
    );
    const stageTone = (value: string, way: string | null) =>
        value === 'do'
            ? 'font-bold text-emerald-700 dark:text-emerald-400'
            : value === 'lost'
              ? 'font-bold text-red-600 dark:text-red-400'
              : way === 'backward'
                ? 'text-amber-700 dark:text-amber-400'
                : way === 'forward'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : '';
    const [notes, setNotes] = useState('');
    const [bookingFee, setBookingFee] = useState(false);
    const [vehicle, setVehicle] = useState('');
    const [color, setColor] = useState('');
    const [ownership, setOwnership] = useState('');
    const [profile, setProfile] = useState(draftFromProfile());
    const [doChecklist, setDoChecklist] = useState(emptyDoChecklist);
    const [lostReason, setLostReason] = useState('');
    const [lostNotes, setLostNotes] = useState('');
    const [pickedDate, setPickedDate] = useState('');
    const [saving, setSaving] = useState(false);
    const [networkError, setNetworkError] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const target = action ?? toStage;
    const direction = action
        ? null
        : stageDirection(detail.current_stage, toStage);
    const backward = direction === 'backward';
    // Fields the saved profile still lacks. The left panel edits the same data; this is a shortcut.
    const profileFields = missingProfileFields(target, detail.customer_profile);
    const title = titles[action ?? 'stage'];
    const dateLimits =
        !action && (toStage === 'spk' || toStage === 'do')
            ? detail.stage_date
            : null;
    // Today unless the picked day is still allowed: a refresh may narrow the limits.
    const stageDate =
        dateLimits &&
        (pickedDate >= dateLimits.min && pickedDate <= dateLimits.max
            ? pickedDate
            : dateLimits.max);

    const submit = (event: React.FormEvent) => {
        event.preventDefault();
        if (saving) return;
        if (!action) {
            const label = choices.find((item) => item.value === toStage)?.label;
            const locks =
                toStage === 'do' || toStage === 'lost'
                    ? ` Setelah ${label}, transaksi terkunci.`
                    : '';
            // Not dateLimits.max: the form may have been open since before midnight.
            const today = new Date().toLocaleDateString('en-CA', {
                timeZone: 'Asia/Jakarta',
            });
            const dated =
                stageDate && stageDate !== today
                    ? ` dengan tanggal ${eventDate(stageDate)}`
                    : '';
            if (
                !window.confirm(
                    `Ubah tahap dari ${detail.stage_label} ke ${label}${dated}?${locks}`,
                )
            )
                return;
        }
        const options = {
            preserveScroll: true,
            preserveState: true,
            async: true,
            errorBag: ERROR_BAG,
            onStart: () => {
                setNetworkError(false);
                setErrors({});
                setSaving(true);
            },
            onFinish: () => setSaving(false),
            onError: (bag: Record<string, string>) => {
                setErrors(bag);
                // The stage or the date limits moved on: show the current ones beside the message.
                if (bag.to_stage || bag.stage_date) onStale();
            },
            onNetworkError: () => {
                setNetworkError(true);
                return false;
            },
            onSuccess: onDone,
        };
        const url = `/transactions/${detail.public_id}`;
        if (action === 'cancel') {
            router.post(
                `${url}/cancel-do`,
                { reason: notes.trim(), do_event_id: detail.do_event_id },
                options,
            );

            return;
        }
        if (action === 'delete') {
            router.delete(url, { ...options, data: { reason: notes.trim() } });

            return;
        }
        router.patch(
            `${url}/stage`,
            {
                to_stage: target,
                stage_event_id: detail.stage_event_id,
                stage_date: stageDate ?? undefined,
                notes: notes || null,
                booking_fee_confirmed: bookingFee,
                vehicle_model: vehicle || undefined,
                vehicle_color: (vehicle && color.trim()) || undefined,
                vehicle_ownership: ownership || undefined,
                customer: profilePayload(
                    profile,
                    requiredProfileFields(target),
                ),
                ...doChecklist,
                lost_reason: lostReason || null,
                lost_notes: lostNotes || null,
            },
            options,
        );
    };

    const messages = Object.values(errors);

    return (
        <div className="space-y-4">
            {/* A sibling of the stage form: nested forms would swallow its submit. */}
            {!action && (
                <ClosingMonthForm
                    key={detail.public_id}
                    transactionId={detail.public_id}
                    month={detail.expected_closing_month}
                />
            )}
            <form onSubmit={submit} className="space-y-4" aria-label={title}>
                {!action && (
                    <>
                        <div>
                            <Label htmlFor="stage-to">Tahap baru</Label>
                            <NativeSelect
                                id="stage-to"
                                value={toStage}
                                onChange={(event) =>
                                    setChosenStage(event.target.value)
                                }
                                className={`${selectClass} ${stageTone(toStage, direction)}`}
                            >
                                {!toStage && (
                                    <option value="">Pilih tahap</option>
                                )}
                                {choices.map((item) => {
                                    const way = stageDirection(
                                        detail.current_stage,
                                        item.value,
                                    );

                                    return (
                                        <option
                                            key={item.value}
                                            value={item.value}
                                            className={stageTone(
                                                item.value,
                                                way,
                                            )}
                                        >
                                            {way === 'forward'
                                                ? `▲ ${item.label}`
                                                : way === 'backward'
                                                  ? `▼ ${item.label}`
                                                  : item.label}
                                        </option>
                                    );
                                })}
                            </NativeSelect>
                            {detail.current_stage === 'spk' &&
                                !detail.can_record_do && (
                                    <p className="mt-2 text-sm text-muted-foreground">
                                        DO dicatat oleh Sales atau Supervisor.
                                        Bila tanggal SPK atau DO salah, jangan
                                        memundurkan tahap: pakai Koreksi tanggal
                                        SPK, atau Koreksi DO setelah DO dicatat.
                                    </p>
                                )}
                            {direction && (
                                <p
                                    className={`mt-2 flex items-center gap-1.5 text-sm font-medium ${backward ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}
                                >
                                    {backward ? (
                                        <ArrowDown
                                            className="size-4"
                                            aria-hidden="true"
                                        />
                                    ) : (
                                        <ArrowUp
                                            className="size-4"
                                            aria-hidden="true"
                                        />
                                    )}
                                    {backward
                                        ? 'Mundur tahap: alasan wajib diisi pada catatan.'
                                        : 'Maju tahap.'}
                                </p>
                            )}
                        </div>
                        {dateLimits && stageDate && (
                            <div>
                                <Label htmlFor="stage-date">
                                    {toStage === 'do'
                                        ? 'Tanggal DO'
                                        : 'Tanggal SPK'}
                                </Label>
                                <DatePicker
                                    id="stage-date"
                                    className="mt-2"
                                    aria-invalid={!!errors.stage_date}
                                    aria-describedby="stage-date-note"
                                    value={stageDate}
                                    onChange={setPickedDate}
                                    calendarProps={{
                                        // Picking the selected day again must not reset it to today.
                                        required: true,
                                        startMonth: toDate(dateLimits.min),
                                        endMonth: toDate(dateLimits.max),
                                        disabled: [
                                            {
                                                before: toDate(dateLimits.min)!,
                                            },
                                            { after: toDate(dateLimits.max)! },
                                        ],
                                    }}
                                />
                                <p
                                    id="stage-date-note"
                                    className="mt-2 text-sm text-muted-foreground"
                                >
                                    {dateLimits.note}
                                </p>
                            </div>
                        )}
                    </>
                )}
                {action ? (
                    <div className="space-y-1">
                        <Label htmlFor="stage-cancel-reason">
                            {action === 'delete'
                                ? 'Alasan penghapusan'
                                : 'Alasan pembatalan'}
                        </Label>
                        <Input
                            id="stage-cancel-reason"
                            required
                            maxLength={2000}
                            value={notes}
                            onChange={(event) => setNotes(event.target.value)}
                        />
                        <p className="text-sm text-muted-foreground">
                            {action === 'delete'
                                ? 'Transaksi hilang dari daftar, laporan dan export, dan tidak dapat dipulihkan dari aplikasi. Alasan tercatat di audit.'
                                : 'Transaksi kembali ke SPK dan DO ini dikeluarkan dari realisasi.'}
                        </p>
                    </div>
                ) : (
                    <div>
                        <Label htmlFor="stage-notes">
                            {backward ? 'Catatan alasan mundur' : 'Catatan'}
                        </Label>
                        <Input
                            id="stage-notes"
                            required={backward}
                            value={notes}
                            onChange={(event) => setNotes(event.target.value)}
                            className="mt-2 min-h-11"
                        />
                    </div>
                )}
                {!action && profileFields.length > 0 && (
                    <div className="space-y-3 rounded-lg border p-3">
                        <p className="text-sm text-muted-foreground">
                            Lengkapi data pelanggan untuk tahap ini. Data yang
                            sama bisa diisi kapan saja di panel kiri.
                        </p>
                        <CustomerProfileFields
                            fields={profileFields}
                            requiredFields={profileFields}
                            value={profile}
                            onChange={setProfile}
                            regions={regions}
                            districts={districts}
                            errors={errors}
                            errorPrefix="customer."
                            idPrefix="stage-"
                        />
                    </div>
                )}
                {!action && toStage === 'spk' && !detail.vehicle_model && (
                    <div>
                        <Label htmlFor="stage-vehicle">
                            Kendaraan (wajib untuk SPK)
                        </Label>
                        <div className="mt-2">
                            <VehicleSelect
                                id="stage-vehicle"
                                value={vehicle}
                                options={vehicleOptions}
                                onChange={setVehicle}
                            />
                        </div>
                        <Label htmlFor="stage-color" className="mt-3 block">
                            Warna (opsional)
                        </Label>
                        <Input
                            id="stage-color"
                            maxLength={50}
                            placeholder="mis. Putih Mutiara"
                            value={color}
                            onChange={(event) => setColor(event.target.value)}
                            className="mt-2 min-h-11"
                        />
                    </div>
                )}
                {!action && toStage === 'do' && !detail.vehicle_ownership && (
                    <div>
                        <Label htmlFor="stage-ownership">
                            Ownership (wajib untuk DO)
                        </Label>
                        <NativeSelect
                            id="stage-ownership"
                            required
                            value={ownership}
                            onChange={(event) =>
                                setOwnership(event.target.value)
                            }
                            className={selectClass}
                        >
                            <option value="">Pilih ownership</option>
                            {OWNERSHIPS.map((o) => (
                                <option key={o.value} value={o.value}>
                                    {o.label}
                                </option>
                            ))}
                        </NativeSelect>
                    </div>
                )}
                {!action && toStage === 'spk' && (
                    <label className="flex items-center gap-2 text-sm">
                        <input
                            type="checkbox"
                            checked={bookingFee}
                            onChange={(event) =>
                                setBookingFee(event.target.checked)
                            }
                        />
                        Konfirmasi booking fee
                    </label>
                )}
                {!action && toStage === 'do' && (
                    <DoChecklist
                        value={doChecklist}
                        onChange={setDoChecklist}
                    />
                )}
                {!action && toStage === 'lost' && (
                    <>
                        <div>
                            <Label htmlFor="stage-lost-reason">
                                Alasan lost
                            </Label>
                            <NativeSelect
                                id="stage-lost-reason"
                                value={lostReason}
                                onChange={(event) =>
                                    setLostReason(event.target.value)
                                }
                                className={selectClass}
                            >
                                <option value="">Pilih alasan</option>
                                {lostReasons.map((item) => (
                                    <option key={item.value} value={item.value}>
                                        {item.label}
                                    </option>
                                ))}
                            </NativeSelect>
                        </div>
                        <div>
                            <Label htmlFor="stage-lost-notes">
                                Catatan lost
                            </Label>
                            <Input
                                id="stage-lost-notes"
                                value={lostNotes}
                                onChange={(event) =>
                                    setLostNotes(event.target.value)
                                }
                                className="mt-2 min-h-11"
                            />
                        </div>
                    </>
                )}
                {networkError ? (
                    <p role="alert" className="text-sm text-destructive">
                        Koneksi terputus saat{' '}
                        {action === 'delete'
                            ? 'menghapus transaksi'
                            : 'menyimpan tahap'}
                        . Draft tetap tersedia. Periksa status transaksi sebelum
                        mencoba lagi.
                    </p>
                ) : (
                    messages.length > 0 && (
                        <p role="alert" className="text-sm text-destructive">
                            {messages.join(' ')}
                        </p>
                    )
                )}
                <div className="flex flex-wrap justify-end gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        disabled={saving}
                        onClick={onCancel}
                    >
                        Batal
                    </Button>
                    <Button
                        type="submit"
                        variant={action ? 'destructive' : 'default'}
                        className="min-h-11"
                        disabled={
                            saving ||
                            (!action && !toStage) ||
                            (action !== null && !notes.trim()) ||
                            (backward && !notes.trim()) ||
                            (!action &&
                                toStage === 'do' &&
                                !Object.values(doChecklist).every(Boolean))
                        }
                    >
                        {saving
                            ? 'Menyimpan…'
                            : action
                              ? title
                              : 'Simpan tahap'}
                    </Button>
                </div>
            </form>
        </div>
    );
}
