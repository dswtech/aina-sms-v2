import { Head, Link, router, usePage } from '@inertiajs/react';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { DateRangeField } from '@/components/date-range-field';
import { FilterPanel } from '@/components/filter-panel';
import InputError from '@/components/input-error';
import { HistoryPagination } from '@/components/transaction-timeline';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { Combobox } from '@/components/ui/combobox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Spinner } from '@/components/ui/spinner';
import { groupByDay } from '@/lib/audit-log';
import type { AuditEntry, RelatedDos } from '@/lib/audit-log';
import { formatDay } from '@/lib/calendar';
import { chatTime } from '@/lib/coaching';
import { eventDate } from '@/lib/transaction-detail';
import type { HistoryPage } from '@/types/history';

type Filters = {
    q: string;
    date_from: string | null;
    date_to: string | null;
    actor: string | null;
    type: string | null;
};

type Props = {
    entries: HistoryPage<AuditEntry>;
    filters: Filters;
    actors: { id: number; name: string }[];
    types: { value: string; label: string }[];
};

const transactionUrl = (publicId: string) =>
    `/transactions?transaction=${publicId}&date_from=&date_to=`;

export default function AuditLogIndex({
    entries,
    filters,
    actors,
    types,
}: Props) {
    const { errors } = usePage().props;
    const [draft, setDraft] = useState(filters);
    const [isLoading, setIsLoading] = useState(false);

    const change = (values: Partial<Filters>) =>
        setDraft((current) => ({ ...current, ...values }));
    const visit = (query: Record<string, string | number>) =>
        router.get('/audit-log', query, {
            preserveState: true,
            onStart: () => setIsLoading(true),
            onSuccess: (page) =>
                setDraft((page.props as unknown as Props).filters),
            onFinish: () => setIsLoading(false),
        });
    // Empty dates are sent on purpose: a missing date means the last 30 days.
    const query = (values: Filters) => ({
        q: values.q,
        date_from: values.date_from ?? '',
        date_to: values.date_to ?? '',
        actor: values.actor ?? '',
        type: values.type ?? '',
    });
    const apply = (event: FormEvent) => {
        event.preventDefault();
        visit(query(draft));
    };
    const active = Object.values(filters).filter(Boolean).length;

    return (
        <>
            <Head title="Log Audit" />
            <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 pt-8 pb-28 sm:px-8 sm:pt-10 md:pb-10 lg:px-10">
                <h1 className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">
                    Log Audit
                </h1>
                <p className="mt-3 max-w-prose text-base leading-7 text-muted-foreground">
                    Siapa mengubah apa, kapan, dan nilai sebelum serta
                    sesudahnya.
                </p>

                <FilterPanel
                    className="mt-6"
                    title="Filter log audit"
                    summary={`${active} filter aktif`}
                    collapseOnMobile
                >
                    <form
                        onSubmit={apply}
                        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
                    >
                        <div className="sm:col-span-2">
                            <Label htmlFor="audit-search">Cari</Label>
                            <Input
                                id="audit-search"
                                type="search"
                                maxLength={100}
                                value={draft.q}
                                onChange={(event) =>
                                    change({ q: event.target.value })
                                }
                                className="mt-1.5 min-h-11"
                                placeholder="Model, pelanggan, pengguna, tim, alasan"
                                aria-invalid={!!errors.q}
                            />
                            <InputError message={errors.q} />
                        </div>
                        <DateRangeField
                            id="audit-date"
                            label="Rentang tanggal"
                            className="sm:col-span-2"
                            from={draft.date_from ?? ''}
                            to={draft.date_to ?? ''}
                            onChange={(date_from, date_to) =>
                                change({ date_from, date_to })
                            }
                            errorFrom={errors.date_from}
                            errorTo={errors.date_to}
                        />
                        <div>
                            <Label htmlFor="audit-actor">Pelaku</Label>
                            <Combobox
                                id="audit-actor"
                                className="mt-1.5"
                                value={draft.actor ?? ''}
                                onValueChange={(actor) => change({ actor })}
                                options={[
                                    { value: 'none', label: 'Tanpa pelaku' },
                                    ...actors.map((actor) => ({
                                        value: String(actor.id),
                                        label: actor.name,
                                    })),
                                ]}
                                placeholder="Semua pelaku"
                                searchPlaceholder="Cari pelaku..."
                                aria-invalid={!!errors.actor}
                            />
                            <InputError message={errors.actor} />
                        </div>
                        <div>
                            <Label htmlFor="audit-type">Jenis</Label>
                            <NativeSelect
                                id="audit-type"
                                className="mt-1.5"
                                value={draft.type ?? ''}
                                onChange={(event) =>
                                    change({ type: event.target.value })
                                }
                                aria-invalid={!!errors.type}
                            >
                                <option value="">Semua jenis</option>
                                {types.map((type) => (
                                    <option key={type.value} value={type.value}>
                                        {type.label}
                                    </option>
                                ))}
                            </NativeSelect>
                            <InputError message={errors.type} />
                        </div>
                        <div className="flex items-end gap-2 sm:col-span-2">
                            <Button type="submit" disabled={isLoading}>
                                {isLoading && <Spinner />}
                                Terapkan
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                disabled={isLoading}
                                onClick={() => visit({})}
                            >
                                Reset
                            </Button>
                        </div>
                    </form>
                </FilterPanel>

                <p role="status" className="mt-4 text-sm text-muted-foreground">
                    {isLoading ? 'Memuat…' : `${entries.total} perubahan`}
                </p>

                {entries.data.length === 0 ? (
                    <div className="mt-4 rounded-xl border bg-card px-4 py-8 text-center">
                        <p className="text-sm">
                            Tidak ada perubahan yang cocok dengan filter.
                        </p>
                        <Button
                            variant="outline"
                            className="mt-4"
                            disabled={isLoading}
                            onClick={() => visit({})}
                        >
                            Reset filter
                        </Button>
                    </div>
                ) : (
                    groupByDay(entries.data).map((group) => (
                        <section
                            key={group.day}
                            className="mt-5"
                            aria-labelledby={`audit-${group.day}`}
                        >
                            <h2
                                id={`audit-${group.day}`}
                                className="text-sm font-semibold"
                            >
                                {formatDay(group.day)}
                            </h2>
                            <ul className="mt-2 divide-y overflow-hidden rounded-xl border bg-card">
                                {group.entries.map((entry) => (
                                    <li key={entry.key}>
                                        <AuditRow entry={entry} />
                                    </li>
                                ))}
                            </ul>
                        </section>
                    ))
                )}

                {entries.data.length > 0 && (
                    <HistoryPagination
                        page={entries}
                        label="Log audit"
                        onPageChange={(page) =>
                            visit({ ...query(filters), page })
                        }
                    />
                )}
            </div>
        </>
    );
}

function AuditRow({ entry }: { entry: AuditEntry }) {
    return (
        <Collapsible>
            <CollapsibleTrigger className="group flex min-h-11 w-full items-start gap-3 px-4 py-3 text-left outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
                <time
                    dateTime={entry.at}
                    className="w-10 shrink-0 text-sm leading-6 text-muted-foreground tabular-nums"
                >
                    {chatTime(entry.at)}
                </time>
                <span className="min-w-0 flex-1 text-sm leading-6 wrap-anywhere">
                    <span className="block font-medium">{entry.object}</span>
                    <span className="block">{entry.summary}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <Badge variant="outline">{entry.type_label}</Badge>
                        {entry.actor ?? 'Tanpa pelaku'}
                    </span>
                </span>
                <ChevronDown
                    aria-hidden="true"
                    className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none"
                />
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-3 border-t bg-muted/30 px-4 py-4 text-sm leading-6 wrap-anywhere">
                {entry.changes.length > 0 ? (
                    <table className="w-full table-fixed text-left">
                        <thead className="text-xs text-muted-foreground">
                            <tr>
                                {['Data', 'Sebelum', 'Sesudah'].map((head) => (
                                    <th
                                        key={head}
                                        scope="col"
                                        className="py-1 pr-3 font-medium"
                                    >
                                        {head}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {entry.changes.map((change, index) => (
                                <tr
                                    key={index}
                                    className="border-t align-top [&>*]:py-1.5 [&>*]:pr-3"
                                >
                                    <th scope="row" className="font-normal">
                                        {change.label}
                                    </th>
                                    <td className="text-muted-foreground">
                                        {change.before}
                                    </td>
                                    <td className="font-medium">
                                        {change.after}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) : (
                    <p className="text-muted-foreground">
                        Tidak ada nilai yang tercatat untuk perubahan ini.
                    </p>
                )}
                {entry.reason && (
                    <p>
                        <span className="text-muted-foreground">Alasan: </span>
                        {entry.reason}
                    </p>
                )}
                {entry.event_date && (
                    <p>
                        <span className="text-muted-foreground">
                            Tanggal kejadian:{' '}
                        </span>
                        {eventDate(entry.event_date)}
                    </p>
                )}
                {entry.note && (
                    <p className="text-muted-foreground">{entry.note}</p>
                )}
                {entry.related_dos && entry.related_dos.total > 0 && (
                    <RelatedDoList
                        model={entry.object}
                        related={entry.related_dos}
                    />
                )}
                {entry.transaction?.deleted && (
                    <p className="text-muted-foreground">
                        Transaksi sudah dihapus
                    </p>
                )}
                {entry.transaction?.public_id && (
                    <Button asChild variant="outline">
                        <Link
                            href={transactionUrl(entry.transaction.public_id)}
                        >
                            Buka transaksi
                        </Link>
                    </Button>
                )}
            </CollapsibleContent>
        </Collapsible>
    );
}

function RelatedDoList({
    model,
    related,
}: {
    model: string;
    related: RelatedDos;
}) {
    return (
        <div>
            <h3 className="font-medium">
                {related.total} DO {model} terkunci di poin selain{' '}
                {related.points}
            </h3>
            <p className="text-muted-foreground">
                Poin dikunci saat DO dicatat, jadi perbedaan ini belum tentu
                salah.
            </p>
            <ul className="mt-2 divide-y border-y">
                {related.rows.map((row) => (
                    <li
                        key={row.public_id}
                        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1"
                    >
                        <span className="min-w-0">
                            {eventDate(row.date)} · {row.customer} · {row.sales}{' '}
                            · {row.points} poin
                        </span>
                        <Button asChild variant="link" className="px-0">
                            <Link
                                href={transactionUrl(row.public_id)}
                                aria-label={`Buka transaksi ${row.customer}`}
                            >
                                Buka transaksi
                            </Link>
                        </Button>
                    </li>
                ))}
            </ul>
            {related.total > related.rows.length && (
                <p className="mt-2 text-muted-foreground">
                    Menampilkan {related.rows.length} terbaru dari{' '}
                    {related.total}.
                </p>
            )}
        </div>
    );
}
