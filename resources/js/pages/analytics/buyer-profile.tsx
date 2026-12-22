import { Head } from '@inertiajs/react';
import { BuyerProfileReport } from '@/components/buyer-profile/report';
import type { BuyerProfileData } from '@/lib/chart-export';

export default function BuyerProfilePage({
    report,
}: {
    report: BuyerProfileData;
}) {
    return (
        <>
            <Head title="Profil Pembeli" />
            <div className="mx-auto w-full max-w-screen-2xl flex-1 px-5 pt-8 pb-28 sm:px-8 sm:pt-10 md:pb-12 lg:px-10">
                <header className="mb-6">
                    <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                        Profil Pembeli
                    </h1>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                        Siapa yang membeli, dari DO yang sudah terealisasi.
                    </p>
                </header>
                <BuyerProfileReport report={report} />
            </div>
        </>
    );
}
