import { useState } from 'react';
import {
    ChevronDown,
    Download,
    FileSpreadsheet,
    Image,
    LoaderCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { chartCsv, chartFilename } from '@/lib/chart-export';
import type { ChartExportData } from '@/lib/chart-export';
import { chartPng } from '@/lib/chart-export-png';

function download(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    try {
        link.href = url;
        link.download = filename;
        link.hidden = true;
        document.body.append(link);
        link.click();
    } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

type ExportFormat = 'png' | 'csv';

export function ChartExportMenu({ chart }: { chart: ChartExportData }) {
    return (
        <ExportMenu
            title={chart.title}
            make={async (format) => {
                const snapshot = {
                    ...chart,
                    rows: chart.rows.map((row) => ({ ...row })),
                };
                return {
                    filename: chartFilename(snapshot, format),
                    blob:
                        format === 'png'
                            ? await chartPng(snapshot)
                            : new Blob([chartCsv(snapshot)], {
                                  type: 'text/csv;charset=utf-8',
                              }),
                };
            }}
        />
    );
}

/** PNG/CSV download menu; `make` builds the file when an item is chosen. */
export function ExportMenu({
    title,
    make,
}: {
    title: string;
    make: (format: ExportFormat) => Promise<{ blob: Blob; filename: string }>;
}) {
    const [busy, setBusy] = useState(false);
    async function exportChart(format: ExportFormat) {
        if (busy) return;
        setBusy(true);
        const id = toast.loading(
            `Menyiapkan ${format.toUpperCase()} ${title}…`,
        );
        try {
            const { blob, filename } = await make(format);
            download(blob, filename);
            toast.success(`Unduhan ${format.toUpperCase()} dimulai.`, { id });
        } catch {
            toast.error(
                'Unduhan belum dapat dibuat. Buka menu unduh dan coba lagi.',
                { id },
            );
        } finally {
            setBusy(false);
        }
    }
    return (
        <DropdownMenu>
            <Tooltip>
                <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="shrink-0 gap-1 px-2"
                            aria-busy={busy}
                            aria-label={`Unduh ${title}`}
                        >
                            {busy ? (
                                <LoaderCircle
                                    className="size-4 animate-spin motion-reduce:animate-none"
                                    aria-hidden="true"
                                />
                            ) : (
                                <Download
                                    className="size-4"
                                    aria-hidden="true"
                                />
                            )}
                            <ChevronDown
                                className="size-3"
                                aria-hidden="true"
                            />
                        </Button>
                    </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent>Unduh {title}</TooltipContent>
            </Tooltip>
            <DropdownMenuContent
                align="end"
                aria-label={`Pilihan unduhan ${title}`}
            >
                <DropdownMenuItem
                    disabled={busy}
                    onSelect={() => {
                        void exportChart('png');
                    }}
                >
                    <Image aria-hidden="true" />
                    Unduh PNG
                </DropdownMenuItem>
                <DropdownMenuItem
                    disabled={busy}
                    onSelect={() => {
                        void exportChart('csv');
                    }}
                >
                    <FileSpreadsheet aria-hidden="true" />
                    Unduh CSV
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
