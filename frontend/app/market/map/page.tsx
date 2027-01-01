'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { MapPin, ArrowLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';
import BottomNav from '@/components/shared/BottomNav';

const DiscoveryMap = dynamic(() => import('@/components/map/DiscoveryMap'), {
    ssr: false,
    loading: () => (
        <div className="w-full h-[calc(100vh-200px)] min-h-[520px] bg-neutral-100 animate-pulse rounded-[2rem] flex items-center justify-center text-xs font-black text-brand-700 uppercase tracking-widest">
            Loading 5 km Traders Map...
        </div>
    ),
});

export default function MarketMapPage() {
    const router = useRouter();

    return (
        <div className="min-h-screen bg-[#FAFAF8] pb-24">
            <div className="max-w-[1400px] mx-auto px-3 sm:px-6 pt-4 pb-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <button
                            onClick={() => router.back()}
                            aria-label="Go back"
                            className="w-11 h-11 bg-white rounded-xl flex items-center justify-center text-green-950 shadow-sm border border-gray-100 active:scale-95 transition-all shrink-0"
                        >
                            <ArrowLeft size={20} />
                        </button>
                        <div className="min-w-0">
                            <h1 className="text-lg sm:text-xl font-black text-green-950 tracking-tight truncate">
                                Nearby Traders Map
                            </h1>
                            <p className="text-[11px] font-semibold text-text-muted flex items-center gap-1 truncate">
                                <MapPin size={11} className="text-brand-600 shrink-0" />
                                All registered traders within 5 km · live open status
                            </p>
                        </div>
                    </div>
                </div>

                <DiscoveryMap />
            </div>

            <BottomNav />
        </div>
    );
}
