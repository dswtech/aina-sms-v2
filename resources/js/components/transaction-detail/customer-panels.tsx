import { NativeSelect } from '@/components/ui/native-select';
import { Link, router } from '@inertiajs/react';
import { useState } from 'react';
import { CustomerContactPreferences } from '@/components/customer-contact-preferences';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDate } from '@/lib/transaction-labels';
import type { TransactionDetailData } from '@/types/history';

type SalesUser = { id: number; name: string };

// Separate bags keep each form's errors apart from the properties panel and the page.
const BAG = {
    assign: 'detailAssignment',
    activity: 'detailActivity',
    followUp: 'detailFollowUp',
};

/** Posts through Inertia with the page state kept, so the open modal survives the redirect. */
function usePost(
    method: 'post' | 'patch',
    url: string,
    bag: string,
    onSaved: () => void,
) {
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const send = (data: Record<string, unknown>, onDone?: () => void) => {
        if (saving) return;
        router[method](url, data as never, {
            preserveScroll: true,
            preserveState: true,
            async: true,
            errorBag: bag,
            onStart: () => {
                setError('');
                setSaving(true);
            },
            onFinish: () => setSaving(false),
            onSuccess: () => {
                onDone?.();
                onSaved();
            },
            onError: (errors) => setError(Object.values(errors).join(' ')),
            onNetworkError: () => {
                setError(
                    'Koneksi terputus. Isian tetap tersedia. Periksa riwayat sebelum mencoba lagi.',
                );

                return false;
            },
            onHttpException: (response) => {
                if (response.status < 500) return;
                setError(
                    'Belum dapat dipastikan tersimpan. Isian tetap tersedia. Periksa riwayat sebelum mencoba lagi.',
                );

                return false;
            },
        });
    };

    return { saving, error, send };
}

function Message({ error }: { error: string }) {
    return error ? (
        <p role="alert" className="text-sm text-destructive">
            {error}
        </p>
    ) : null;
}

export function CustomerPanel({
    detail,
    assignableSales,
    onSaved,
}: {
    detail: TransactionDetailData;
    assignableSales: SalesUser[];
    onSaved: () => void;
}) {
    const { customer } = detail;
    const [salesId, setSalesId] = useState('');
    const assign = usePost(
        'patch',
        `/customers/${customer.public_id}/assignment`,
        BAG.assign,
        onSaved,
    );

    if (!customer.public_id) return null;

    return (
        <div className="space-y-4">
            <dl className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-y-2 text-sm">
                <dt className="text-muted-foreground">Terakhir dihubungi</dt>
                <dd>
                    {customer.last_contact_at
                        ? formatDate(customer.last_contact_at)
                        : '-'}
                </dd>
                <dt className="text-muted-foreground">PIC Sales</dt>
                <dd>{customer.assigned_sales?.name ?? '-'}</dd>
            </dl>
            {detail.can_assign_customer && assignableSales.length > 0 && (
                <form
                    className="space-y-2 rounded-lg border p-3"
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (salesId)
                            assign.send({ sales_id: Number(salesId) }, () =>
                                setSalesId(''),
                            );
                    }}
                >
                    <Label htmlFor="detail-reassign">Ganti PIC Sales</Label>
                    <NativeSelect
                        id="detail-reassign"
                        value={salesId}
                        onChange={(event) => setSalesId(event.target.value)}
                    >
                        <option value="">Pilih Sales</option>
                        {assignableSales
                            .filter((s) => s.id !== customer.assigned_sales?.id)
                            .map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.name}
                                </option>
                            ))}
                    </NativeSelect>
                    <p className="text-xs text-muted-foreground">
                        Transaksi terbuka dan follow-up tertunda ikut pindah. DO
                        dan Lost tetap milik Sales lama.
                    </p>
                    <Message error={assign.error} />
                    <Button
                        type="submit"
                        variant="secondary"
                        disabled={!salesId || assign.saving}
                    >
                        {assign.saving ? 'Menyimpan…' : 'Ganti PIC'}
                    </Button>
                </form>
            )}
            <Button asChild variant="outline">
                <Link
                    href={`/transactions/create?customer=${customer.public_id}`}
                >
                    Buat transaksi baru
                </Link>
            </Button>
            {detail.can_edit_customer && (
                <CustomerContactPreferences
                    key={`${customer.opt_out}-${customer.contact_channel_preference}`}
                    customer={{
                        public_id: customer.public_id,
                        contact_channel_preference:
                            customer.contact_channel_preference,
                        opt_out: customer.opt_out,
                    }}
                    keepState
                    onSaved={onSaved}
                />
            )}
        </div>
    );
}

const jakartaDate = (date: Date) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(date);

/** The pending follow-up an activity can close: one scheduled for today or earlier (Jakarta days). */
function dueFollowUp(
    next: TransactionDetailData['customer']['next_follow_up'],
) {
    return next &&
        jakartaDate(new Date(next.scheduled_at)) <= jakartaDate(new Date())
        ? next
        : null;
}

export function ActivityForm({
    detail,
    onSaved,
}: {
    detail: TransactionDetailData;
    onSaved: () => void;
}) {
    const [type, setType] = useState('call');
    const [notes, setNotes] = useState('');
    const due = dueFollowUp(detail.customer.next_follow_up);
    const [complete, setComplete] = useState(true);
    const post = usePost(
        'post',
        `/customers/${detail.customer.public_id}/activities`,
        BAG.activity,
        onSaved,
    );

    return (
        <form
            className="space-y-2 border-t p-3"
            aria-label="Catat aktivitas"
            onSubmit={(event) => {
                event.preventDefault();
                post.send(
                    {
                        type,
                        notes,
                        deal_transaction_id: detail.deal_id,
                        follow_up_id: due && complete ? due.id : undefined,
                    },
                    () => setNotes(''),
                );
            }}
        >
            <Label htmlFor="detail-act-type">Kanal aktivitas</Label>
            <NativeSelect
                id="detail-act-type"
                value={type}
                onChange={(event) => setType(event.target.value)}
            >
                <option value="call">Telepon langsung</option>
                <option value="whatsapp">Chat WhatsApp</option>
                <option value="visit">Kunjungan rumah / kantor</option>
                <option value="meeting">Pertemuan showroom</option>
                <option value="note">Catatan tambahan</option>
            </NativeSelect>
            <Label htmlFor="detail-act-notes">Hasil komunikasi</Label>
            <Input
                id="detail-act-notes"
                required
                maxLength={2000}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                className="min-h-11"
            />
            {due && (
                <Label
                    htmlFor="detail-act-complete"
                    className="flex min-h-11 items-center gap-3 leading-5 font-normal"
                >
                    <Checkbox
                        id="detail-act-complete"
                        checked={complete}
                        onCheckedChange={(value) => setComplete(value === true)}
                    />
                    <span>
                        Selesaikan follow-up {formatDate(due.scheduled_at)} ·{' '}
                        {due.plan_notes}
                    </span>
                </Label>
            )}
            <Message error={post.error} />
            <Button type="submit" disabled={post.saving || !notes.trim()}>
                {post.saving ? 'Menyimpan…' : 'Catat aktivitas'}
            </Button>
        </form>
    );
}

export function FollowUpPanel({
    detail,
    onSaved,
}: {
    detail: TransactionDetailData;
    onSaved: () => void;
}) {
    const [date, setDate] = useState('');
    const [notes, setNotes] = useState('');
    const next = detail.customer.next_follow_up;
    // Mirrors PipelineStage::isClosed(); the server refuses plans on DO and Lost deals.
    const closed = ['do', 'lost'].includes(detail.current_stage);
    const post = usePost(
        'post',
        `/customers/${detail.customer.public_id}/follow-ups`,
        BAG.followUp,
        onSaved,
    );

    return (
        <div className="space-y-4">
            <div className="text-sm">
                <p className="text-muted-foreground">Follow-up berikutnya</p>
                {next ? (
                    <p>
                        {formatDate(next.scheduled_at)} · {next.plan_notes}
                    </p>
                ) : (
                    <p>Belum ada jadwal.</p>
                )}
            </div>
            {closed ? (
                <p className="rounded-lg border p-3 text-sm text-muted-foreground">
                    Transaksi sudah selesai, follow-up tidak dapat dijadwalkan.
                </p>
            ) : (
                <form
                    className="space-y-2 rounded-lg border p-3"
                    aria-label="Jadwalkan follow-up"
                    onSubmit={(event) => {
                        event.preventDefault();
                        post.send(
                            {
                                scheduled_at: date,
                                plan_notes: notes,
                                deal_transaction_id: detail.deal_id,
                            },
                            () => {
                                setDate('');
                                setNotes('');
                            },
                        );
                    }}
                >
                    <Label htmlFor="detail-fu-date">Waktu follow-up</Label>
                    <Input
                        id="detail-fu-date"
                        type="datetime-local"
                        required
                        value={date}
                        onChange={(event) => setDate(event.target.value)}
                        className="min-h-11"
                    />
                    <Label htmlFor="detail-fu-notes">Rencana</Label>
                    <Input
                        id="detail-fu-notes"
                        required
                        maxLength={2000}
                        value={notes}
                        onChange={(event) => setNotes(event.target.value)}
                        className="min-h-11"
                    />
                    <Message error={post.error} />
                    <Button
                        type="submit"
                        disabled={post.saving || !date || !notes.trim()}
                    >
                        {post.saving ? 'Menyimpan…' : 'Jadwalkan'}
                    </Button>
                </form>
            )}
            <section aria-label="Riwayat follow-up">
                <h3 className="text-sm font-medium">Riwayat follow-up</h3>
                {detail.customer.follow_up_history.length === 0 ? (
                    <p className="mt-2 text-sm text-muted-foreground">
                        Belum ada follow-up yang selesai atau dibatalkan.
                    </p>
                ) : (
                    <ul className="mt-2 divide-y">
                        {detail.customer.follow_up_history.map((item) => {
                            const cancelled = item.status === 'cancelled';

                            return (
                                <li
                                    key={item.id}
                                    className="flex items-start justify-between gap-2 py-2 text-sm [overflow-wrap:anywhere]"
                                >
                                    <div className="min-w-0">
                                        <p
                                            className={
                                                cancelled
                                                    ? 'text-muted-foreground line-through'
                                                    : undefined
                                            }
                                        >
                                            {item.plan_notes}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            {formatDate(item.scheduled_at)}
                                            {item.completed_at &&
                                                ` · selesai ${formatDate(item.completed_at)}`}
                                        </p>
                                        {(item.result ||
                                            item.cancel_reason) && (
                                            <p className="text-xs text-muted-foreground">
                                                {cancelled
                                                    ? item.cancel_reason
                                                    : item.result}
                                            </p>
                                        )}
                                    </div>
                                    <span className="shrink-0 rounded-full border px-2 text-[11px] text-muted-foreground">
                                        {cancelled ? 'Batal' : 'Selesai'}
                                    </span>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>
        </div>
    );
}
