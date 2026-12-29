import { DatePicker, toDate } from '@/components/date-picker';
import { Field } from '@/components/transaction-fields';
import { eventDate, pulledStages } from '@/lib/transaction-detail';
import type { DateCorrection } from '@/types/history';

export type StageDates = { spk: string; do: string };

/** The SPK and DO dates that may still be corrected, with the stages a new SPK date pulls along. */
export function StageDateFields({
    limits,
    value,
    onChange,
    errors,
}: {
    limits: DateCorrection;
    value: StageDates;
    onChange: (value: StageDates) => void;
    errors: Record<string, string>;
}) {
    const field = (
        key: keyof StageDates,
        label: string,
        min: string,
        max: string,
    ) => {
        const saved = limits[key];

        return (
            saved !== null && (
                <Field
                    id={`correct-${key}-date`}
                    label={label}
                    error={errors[`${key}_date`]}
                >
                    <DatePicker
                        id={`correct-${key}-date`}
                        aria-invalid={!!errors[`${key}_date`]}
                        value={value[key]}
                        // The clear button returns to the saved date.
                        onChange={(date) =>
                            onChange({ ...value, [key]: date || saved })
                        }
                        calendarProps={{
                            required: true,
                            startMonth: toDate(limits.min),
                            endMonth: toDate(limits.max),
                            disabled: [
                                { before: toDate(min)! },
                                { after: toDate(max)! },
                            ],
                        }}
                    />
                </Field>
            )
        );
    };
    const pulled =
        limits.spk !== null && value.spk !== limits.spk
            ? pulledStages(limits.earlier, value.spk)
            : [];

    return (
        <>
            {field(
                'spk',
                'Tanggal SPK',
                limits.min,
                limits.do !== null ? value.do : limits.max,
            )}
            {field(
                'do',
                'Tanggal DO',
                limits.spk !== null ? value.spk : limits.min,
                limits.max,
            )}
            {pulled.length > 0 && (
                <div role="status" className="rounded-md border p-3 text-sm">
                    <p>Tahap sebelumnya ikut pindah:</p>
                    <ul className="mt-1 text-muted-foreground">
                        {pulled.map((stage) => (
                            <li key={stage.label}>
                                {stage.label}: {eventDate(stage.date)} →{' '}
                                {eventDate(value.spk)}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </>
    );
}
