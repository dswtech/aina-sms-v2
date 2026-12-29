import { router } from '@inertiajs/react';
import { useState } from 'react';
import { Field } from '@/components/transaction-fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { DateCorrection, TransactionDetailData } from '@/types/history';
import { StageDateFields } from './stage-date-fields';

export function CorrectSpkDateForm({
    detail,
    limits,
    onDone,
    onCancel,
}: {
    detail: TransactionDetailData;
    limits: DateCorrection;
    onDone: () => void;
    onCancel: () => void;
}) {
    const [dates, setDates] = useState({ spk: limits.spk ?? '', do: '' });
    const [reason, setReason] = useState('');
    const [saving, setSaving] = useState(false);
    const [networkError, setNetworkError] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const submit = (event: React.FormEvent) => {
        event.preventDefault();
        if (saving) return;
        router.patch(
            `/transactions/${detail.public_id}/correct-spk-date`,
            {
                do_version: detail.do_version,
                reason: reason.trim(),
                spk_date: dates.spk,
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

    return (
        <form
            onSubmit={submit}
            className="space-y-4"
            aria-label="Koreksi tanggal SPK"
        >
            <StageDateFields
                limits={limits}
                value={dates}
                onChange={setDates}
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
                    Laporan mengikuti tanggal baru. Tahap transaksi tidak
                    berubah.
                </p>
            </Field>
            {(networkError || errors.do_version) && (
                <p role="alert" className="text-sm text-destructive">
                    {networkError
                        ? 'Koneksi terputus saat menyimpan koreksi. Isian tetap tersedia. Periksa status transaksi sebelum mencoba lagi.'
                        : errors.do_version}
                </p>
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
                    disabled={
                        saving || !reason.trim() || dates.spk === limits.spk
                    }
                >
                    {saving ? 'Menyimpan…' : 'Simpan koreksi'}
                </Button>
            </div>
        </form>
    );
}
