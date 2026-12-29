import {
    categoryName,
    type SalesEvaluation,
} from '@/components/sales-category-badge';
import { amount } from '@/components/team-performance';

const nextCategory: Record<string, string> = {
    trainee: 'silver',
    silver: 'gold',
    gold: 'platinum',
};

const shortMonth = (month: string) =>
    new Intl.DateTimeFormat('id-ID', {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
    }).format(new Date(`${month}-01T00:00:00Z`));

export function EvaluationProgress({
    evaluation,
}: {
    evaluation: SalesEvaluation;
}) {
    const { period, zero_sales: zero } = evaluation;
    const extension = period.status === 'extension';
    const stay = extension ? null : period.stay_minimum;
    const promote = extension ? null : period.promote_minimum;
    const goal = extension
        ? period.extended_minimum
        : (promote ?? stay ?? period.extended_minimum);
    const max = Math.max(goal, period.points, 1);
    const at = (value: number) => `${Math.min(100, (value / max) * 100)}%`;
    // in the extension a Trainee at the threshold moves up; the others stay
    const extensionWhat =
        evaluation.category === 'trainee'
            ? `naik ke ${categoryName(nextCategory.trainee)}`
            : 'tetap';
    const steps: [number | null, string][] = extension
        ? [[period.extended_minimum, extensionWhat]]
        : [
              [stay, 'tetap'],
              [
                  promote,
                  `naik ke ${categoryName(nextCategory[evaluation.category] ?? null)}`,
              ],
          ];
    const unmet = steps.filter(
        (step): step is [number, string] =>
            step[0] !== null && period.points < step[0],
    );
    const remaining =
        unmet.length === 0
            ? 'Syarat poin sudah terpenuhi.'
            : `Kurang ${unmet
                  .map(
                      ([n, what], i) =>
                          `${amount(n - period.points)}${i === 0 ? ' poin' : ''} untuk ${what}`,
                  )
                  .join(', ')}`;
    return (
        <div className="grid basis-full gap-2 text-sm">
            <p className="text-muted-foreground">
                {extension ? 'Perpanjangan' : 'Evaluasi'}{' '}
                {shortMonth(period.start)} – {shortMonth(period.end)} · bulan
                ke-{period.month_index} dari {period.length}
            </p>
            <div
                role="meter"
                aria-label="Progres masa evaluasi"
                aria-valuemin={0}
                aria-valuemax={max}
                aria-valuenow={period.points}
                aria-valuetext={`${amount(period.points)} dari ${amount(max)} poin`}
                className="relative h-3 rounded-full bg-muted"
            >
                <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: at(period.points) }}
                />
                {[
                    stay,
                    promote,
                    extension ? period.extended_minimum : null,
                ].map(
                    (mark, i) =>
                        mark !== null && (
                            <span
                                key={i}
                                aria-hidden="true"
                                className="absolute -top-1 -bottom-1 w-0.5 bg-foreground"
                                style={{ left: at(mark) }}
                            />
                        ),
                )}
            </div>
            <p className="tabular-nums">
                {[
                    stay !== null && `Tetap ≥ ${amount(stay)}`,
                    promote !== null && `Naik ≥ ${amount(promote)}`,
                    extension &&
                        `${extension && evaluation.category === 'trainee' ? 'Naik' : 'Tetap'} ≥ ${amount(period.extended_minimum)}`,
                ]
                    .filter(Boolean)
                    .join(' · ')}
            </p>
            <p className="font-medium tabular-nums">{remaining}</p>
            {zero.warning && (
                <p role="status" className="font-medium text-destructive">
                    {zero.open_month
                        ? `${zero.months} bulan tanpa penjualan, dan ${shortMonth(zero.open_month)} juga belum ada DO. Bila tidak ada DO ${shortMonth(zero.open_month)} yang diinput sampai tanggal 5 = keluar.`
                        : `${zero.months} bulan tanpa penjualan. Satu bulan lagi tanpa penjualan = keluar.`}
                </p>
            )}
        </div>
    );
}
