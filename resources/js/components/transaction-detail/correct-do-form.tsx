import { router } from '@inertiajs/react';
import { useState } from 'react';
import {
    AreaFields,
    areaPayload,
    Field,
    FinancingFields,
    financingPayload,
    VehicleSelect,
} from '@/components/transaction-fields';
import type {
    AreaFinancing,
    VehicleOption,
} from '@/components/transaction-fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { OWNERSHIPS } from '@/lib/customer-profile';
import type { TransactionDetailData } from '@/types/history';
import { StageDateFields } from './stage-date-fields';

type Props = {
    detail: TransactionDetailData;
    vehicleOptions: VehicleOption[];
    regions: { code: string; name: string }[];
    districts: { code: string; region_code: string; name: string }[];
    leasings: { id: number; name: string }[];
    onDone: () => void;
    onCancel: () => void;
};

// Errors shown beside their own field; anything else goes to the alert above the buttons.
const FIELD_ERRORS = [
    'spk_date',
    'do_date',
    'vehicle_model',
    'vehicle_color',
    'vehicle_ownership',
    'area.region_code',
    'area.district_code',
    'area.other_city',
    'financing.type',
    'financing.leasing_id',
    'financing.other_name',
    'financing.tenor_months',
    'financing.insurance_type',
    'reason',
];

export function CorrectDoForm({
    detail,
    vehicleOptions,
    regions,
    districts,
    leasings,
    onDone,
    onCancel,
}: Props) {
    const { area, financing, date_correction: limits } = detail;
    const [dates, setDates] = useState({
        spk: limits?.spk ?? '',
        do: limits?.do ?? '',
    });
    const [vehicle, setVehicle] = useState(detail.vehicle_model ?? '');
    const [color, setColor] = useState(detail.vehicle_color ?? '');
    const [ownership, setOwnership] = useState(detail.vehicle_ownership ?? '');
    const [terms, setTerms] = useState<AreaFinancing>({
        region: area.region_code ?? '',
        district: area.district_code ?? '',
        city: area.other_city ?? '',
        financing: financing.type ?? '',
        leasing:
            financing.other_name !== null
                ? 'other'
                : String(financing.leasing_id ?? ''),
        otherLeasing: financing.other_name ?? '',
        tenor: String(financing.tenor_months ?? ''),
        insurance: financing.insurance_type ?? '',
    });
    const [reason, setReason] = useState('');
    const [saving, setSaving] = useState(false);
    const [networkError, setNetworkError] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    // The saved model or leasing may be inactive by now; without its option the form would look empty.
    const saved = detail.vehicle_model;
    const vehicles =
        saved === null ||
        vehicleOptions.some((group) =>
            group.models.some((model) => model.name === saved),
        )
            ? vehicleOptions
            : [
                  {
                      type: 'Tersimpan',
                      models: [
                          { name: saved, price_min: null, price_max: null },
                      ],
                  },
                  ...vehicleOptions,
              ];
    const leasingId = financing.leasing_id;
    const leasingOptions =
        leasingId === null || leasings.some((l) => l.id === leasingId)
            ? leasings
            : [
                  {
                      id: leasingId,
                      name: financing.leasing_name ?? 'Leasing tersimpan',
                  },
                  ...leasings,
              ];

    const submit = (event: React.FormEvent) => {
        event.preventDefault();
        if (saving) return;
        // Everything is sent; the server ignores what equals the saved data.
        router.patch(
            `/transactions/${detail.public_id}/correct-do`,
            {
                do_event_id: detail.do_event_id,
                do_version: detail.do_version,
                reason: reason.trim(),
                spk_date: dates.spk || null,
                do_date: dates.do || null,
                vehicle_model: vehicle || null,
                vehicle_color: color.trim() || null,
                vehicle_ownership: ownership || null,
                area: areaPayload(terms),
                financing: financingPayload(terms),
            },
            {
                preserveScroll: true,
                preserveState: true,
                async: true,
                errorBag: 'transactionCorrection',
                onStart: () => {
                    setNetworkError(false);
                    setErrors({});
                    setSaving(true);
                },
                onFinish: () => setSaving(false),
                onError: (bag: Record<string, string>) => setErrors(bag),
                onNetworkError: () => {
                    setNetworkError(true);
                    return false;
                },
                onSuccess: onDone,
            },
        );
    };

    const otherErrors = Object.entries(errors)
        .filter(([key]) => !FIELD_ERRORS.includes(key))
        .map(([, message]) => message);

    return (
        <form onSubmit={submit} className="space-y-4" aria-label="Koreksi DO">
            {limits && (
                <StageDateFields
                    limits={limits}
                    value={dates}
                    onChange={setDates}
                    errors={errors}
                />
            )}
            <Field
                id="correct-vehicle"
                label="Kendaraan"
                error={errors.vehicle_model}
            >
                <VehicleSelect
                    id="correct-vehicle"
                    value={vehicle}
                    options={vehicles}
                    onChange={setVehicle}
                />
            </Field>
            <Field
                id="correct-color"
                label="Warna"
                error={errors.vehicle_color}
            >
                <Input
                    id="correct-color"
                    className="min-h-11"
                    maxLength={50}
                    value={color}
                    onChange={(event) => setColor(event.target.value)}
                />
            </Field>
            <Field
                id="correct-ownership"
                label="Ownership"
                error={errors.vehicle_ownership}
            >
                <NativeSelect
                    id="correct-ownership"
                    value={ownership}
                    onChange={(event) => setOwnership(event.target.value)}
                >
                    <option value="">Pilih ownership</option>
                    {OWNERSHIPS.map((o) => (
                        <option key={o.value} value={o.value}>
                            {o.label}
                        </option>
                    ))}
                </NativeSelect>
            </Field>
            <AreaFields
                idPrefix="correct-"
                value={terms}
                onChange={setTerms}
                regions={regions}
                districts={districts}
                errors={errors}
            />
            <FinancingFields
                idPrefix="correct-"
                value={terms}
                onChange={setTerms}
                leasings={leasingOptions}
                errors={errors}
            />
            <Field id="correct-reason" label="Alasan *" error={errors.reason}>
                <Input
                    id="correct-reason"
                    className="min-h-11"
                    required
                    maxLength={2000}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                />
                <p className="text-sm text-muted-foreground">
                    Jumlah unit tidak berubah. Poin Sales dan laporan mengikuti
                    data baru.
                    {limits &&
                        limits.do === null &&
                        ' Tanggal SPK dan DO bulan sebelumnya terkunci.'}
                </p>
            </Field>
            {networkError ? (
                <p role="alert" className="text-sm text-destructive">
                    Koneksi terputus saat menyimpan koreksi. Isian tetap
                    tersedia. Periksa status transaksi sebelum mencoba lagi.
                </p>
            ) : (
                otherErrors.length > 0 && (
                    <p role="alert" className="text-sm text-destructive">
                        {otherErrors.join(' ')}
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
                    className="min-h-11"
                    disabled={saving || !reason.trim()}
                >
                    {saving ? 'Menyimpan…' : 'Simpan koreksi'}
                </Button>
            </div>
        </form>
    );
}
