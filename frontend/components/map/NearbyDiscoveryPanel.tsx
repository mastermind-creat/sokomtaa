'use client';

import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';
import {
    X, Store, User, MapPin, ArrowRight, Star,
    ChevronDown, ShoppingBag, Navigation2, Clock
} from 'lucide-react';
import { Market, Trader } from '@/types';

interface NearbyMarket extends Market {
    distance_km?: number;
}

interface NearbyTrader extends Trader {
    distance_km?: number;
}

type StatusFilter = 'all' | 'active' | 'inactive';

interface NearbyDiscoveryPanelProps {
    markets: NearbyMarket[];
    traders: NearbyTrader[];
    radiusKm: number;
    statusFilter?: StatusFilter;
    onStatusFilterChange?: (next: StatusFilter) => void;
    isOpen: boolean;
    onClose: () => void;
}

function formatDistance(km?: number): string {
    if (!km && km !== 0) return '—';
    if (km < 1) return `${Math.round(km * 1000)} m`;
    return `${km.toFixed(1)} km`;
}

function DistanceBadge({ km }: { km?: number }) {
    const color = km === undefined ? 'bg-gray-100 text-gray-500'
        : km <= 5 ? 'bg-green-100 text-green-700'
        : km <= 20 ? 'bg-amber-100 text-amber-700'
        : 'bg-blue-100 text-blue-700';

    return (
        <span className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider shrink-0 ${color}`}>
            <Navigation2 size={9} />
            {formatDistance(km)}
        </span>
    );
}

export default function NearbyDiscoveryPanel({
    markets,
    traders,
    radiusKm,
    statusFilter: controlledFilter,
    onStatusFilterChange,
    isOpen,
    onClose,
}: NearbyDiscoveryPanelProps) {
    const router = useRouter();
    const [activeTab, setActiveTab] = useState<'traders' | 'markets'>('traders');
    const [localFilter, setLocalFilter] = useState<StatusFilter>('all');
    const [showAll, setShowAll] = useState(false);

    const statusFilter = controlledFilter ?? localFilter;
    const setStatusFilter = onStatusFilterChange ?? setLocalFilter;

    const activeCount = useMemo(
        () => traders.filter((t) => Boolean(t.is_currently_open ?? t.is_open)).length,
        [traders]
    );
    const inactiveCount = traders.length - activeCount;

    const filteredTraders = useMemo(() => {
        if (statusFilter === 'active') return traders.filter((t) => Boolean(t.is_currently_open ?? t.is_open));
        if (statusFilter === 'inactive') return traders.filter((t) => !Boolean(t.is_currently_open ?? t.is_open));
        return traders;
    }, [traders, statusFilter]);

    const displayedMarkets = showAll ? markets : markets.slice(0, 10);
    const displayedTraders = showAll ? filteredTraders : filteredTraders.slice(0, 12);

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    {/* Backdrop — mobile only */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="fixed inset-0 bg-black/40 z-[1100] lg:hidden"
                    />

                    {/* Panel */}
                    <motion.div
                        initial={{ y: '100%' }}
                        animate={{ y: 0 }}
                        exit={{ y: '100%' }}
                        transition={{ type: 'spring', damping: 28, stiffness: 220 }}
                        className={[
                            'fixed z-[1101] bg-white shadow-2xl flex flex-col',
                            'bottom-0 left-0 right-0 rounded-t-[2rem] max-h-[82vh]',
                            'lg:top-0 lg:right-0 lg:bottom-0 lg:left-auto lg:w-[400px] lg:rounded-none lg:rounded-l-[2rem] lg:max-h-full',
                        ].join(' ')}
                    >
                        {/* Handle — mobile */}
                        <div className="w-10 h-1.5 bg-gray-200 rounded-full mx-auto mt-3 lg:hidden shrink-0" />

                        {/* Header */}
                        <div className="px-5 pt-4 pb-3 border-b border-gray-100 flex items-start justify-between shrink-0">
                            <div>
                                <h2 className="text-lg font-black text-green-950 tracking-tight">
                                    Traders Within {radiusKm} km
                                </h2>
                                <p className="text-xs font-semibold text-text-secondary mt-0.5">
                                    <span className="text-green-700">{activeCount} active</span>
                                    {' · '}
                                    <span className="text-slate-600">{inactiveCount} closed</span>
                                    {' · '}
                                    <span>{markets.length} market{markets.length !== 1 ? 's' : ''}</span>
                                </p>
                            </div>
                            <button
                                onClick={onClose}
                                aria-label="Close list"
                                className="w-10 h-10 bg-gray-100 rounded-xl flex items-center justify-center text-gray-600 hover:bg-gray-200 transition-all active:scale-90 shrink-0"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Tab Switcher */}
                        <div className="px-5 pt-3 flex gap-2 shrink-0">
                            <button
                                onClick={() => { setActiveTab('traders'); setShowAll(false); }}
                                className={`flex-1 py-2.5 min-h-[44px] rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                                    activeTab === 'traders'
                                        ? 'bg-green-950 text-white shadow-md'
                                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                }`}
                            >
                                Traders ({traders.length})
                            </button>
                            <button
                                onClick={() => { setActiveTab('markets'); setShowAll(false); }}
                                className={`flex-1 py-2.5 min-h-[44px] rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                                    activeTab === 'markets'
                                        ? 'bg-green-950 text-white shadow-md'
                                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                }`}
                            >
                                Markets ({markets.length})
                            </button>
                        </div>

                        {/* Status Filter for Traders Tab */}
                        {activeTab === 'traders' && (
                            <div className="px-5 pt-3 flex gap-1.5 shrink-0">
                                {(['all', 'active', 'inactive'] as const).map((f) => (
                                    <button
                                        key={f}
                                        onClick={() => setStatusFilter(f)}
                                        className={`px-3 py-1.5 rounded-lg text-[11px] font-black transition-all border ${
                                            statusFilter === f
                                                ? f === 'active'
                                                    ? 'bg-green-600 text-white border-green-600'
                                                    : f === 'inactive'
                                                        ? 'bg-slate-600 text-white border-slate-600'
                                                        : 'bg-green-950 text-white border-green-950'
                                                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                                        }`}
                                    >
                                        {f === 'all' ? `All (${traders.length})` : f === 'active' ? `Active (${activeCount})` : `Closed (${inactiveCount})`}
                                    </button>
                                ))}
                            </div>
                        )}

                        {/* List */}
                        <div className="overflow-y-auto flex-1 px-5 pt-3 pb-8 space-y-2.5">

                            {/* ── Traders Tab ── */}
                            {activeTab === 'traders' && (
                                <>
                                    {displayedTraders.length === 0 ? (
                                        <EmptyState
                                            icon={<User size={40} />}
                                            title="No traders found"
                                            subtitle={`No ${statusFilter === 'all' ? '' : statusFilter === 'active' ? 'active ' : 'closed '}traders within ${radiusKm} km. Try expanding the radius.`}
                                        />
                                    ) : (
                                        displayedTraders.map(trader => {
                                            const isActive = Boolean(trader.is_currently_open ?? trader.is_open);
                                            const isIndependent = trader.stall_type === 'independent';
                                            return (
                                                <button
                                                    key={trader.id}
                                                    onClick={() => router.push(`/trader/${trader.id}`)}
                                                    className={`w-full bg-white border rounded-2xl p-3.5 flex items-center gap-3.5 text-left transition-all active:scale-[0.98] shadow-sm ${
                                                        isActive
                                                            ? 'border-green-100 hover:border-green-300'
                                                            : 'border-gray-100 hover:border-slate-300 opacity-90'
                                                    }`}
                                                >
                                                    <div className={`w-12 h-12 rounded-xl overflow-hidden shrink-0 flex items-center justify-center border ${
                                                        isActive ? 'bg-green-50 border-green-100 text-green-600' : 'bg-slate-100 border-slate-200 text-slate-500'
                                                    }`}>
                                                        {trader.avatar_url
                                                            ? <img src={trader.avatar_url} className="w-full h-full object-cover" alt="" />
                                                            : <User size={22} />
                                                        }
                                                    </div>

                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                                                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                                                                isActive ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'
                                                            }`}>
                                                                <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-green-500' : 'bg-slate-400'}`} />
                                                                {isActive ? 'Active' : 'Closed'}
                                                            </span>
                                                            <span className="text-[9px] font-bold text-gray-500 uppercase">
                                                                {isIndependent ? 'Independent' : (trader.market?.name || 'Market')}
                                                            </span>
                                                        </div>
                                                        <p className="text-sm font-black text-green-950 truncate leading-tight">
                                                            {trader.business_name}
                                                        </p>
                                                        <div className="flex items-center gap-2.5 mt-1 flex-wrap">
                                                            {trader.average_rating > 0 && (
                                                                <span className="text-[10px] font-bold text-amber-600 flex items-center gap-0.5">
                                                                    <Star size={10} fill="currentColor" />
                                                                    {Number(trader.average_rating).toFixed(1)}
                                                                </span>
                                                            )}
                                                            {trader.opening_time && trader.closing_time && (
                                                                <span className="text-[10px] font-medium text-text-muted flex items-center gap-0.5">
                                                                    <Clock size={10} />
                                                                    {trader.opening_time}–{trader.closing_time}
                                                                </span>
                                                            )}
                                                            {(trader.products_count ?? 0) > 0 && (
                                                                <span className="text-[10px] font-medium text-text-muted flex items-center gap-0.5">
                                                                    <ShoppingBag size={10} />
                                                                    {trader.products_count} items
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                                                        <DistanceBadge km={trader.distance_km} />
                                                        <ArrowRight size={14} className="text-gray-300" />
                                                    </div>
                                                </button>
                                            );
                                        })
                                    )}

                                    {filteredTraders.length > 12 && !showAll && (
                                        <LoadMoreButton
                                            remaining={filteredTraders.length - 12}
                                            onClick={() => setShowAll(true)}
                                        />
                                    )}
                                </>
                            )}

                            {/* ── Markets Tab ── */}
                            {activeTab === 'markets' && (
                                <>
                                    {displayedMarkets.length === 0 ? (
                                        <EmptyState
                                            icon={<Store size={40} />}
                                            title="No markets nearby"
                                            subtitle={`No markets found within ${radiusKm} km of this location.`}
                                        />
                                    ) : (
                                        displayedMarkets.map(market => (
                                            <button
                                                key={market.id}
                                                onClick={() => router.push(`/resident/markets/${market.id}`)}
                                                className="w-full bg-white border border-gray-100 hover:border-brand-200 hover:bg-brand-50/30 rounded-2xl p-3.5 flex items-center gap-3.5 text-left transition-all active:scale-[0.98] shadow-sm"
                                            >
                                                <div className="w-12 h-12 bg-brand-50 rounded-xl flex items-center justify-center text-brand-600 shrink-0 border border-brand-100">
                                                    {market.icon_url
                                                        ? <img src={market.icon_url} className="w-full h-full object-cover rounded-xl" alt="" />
                                                        : <Store size={22} />
                                                    }
                                                </div>

                                                <div className="flex-1 min-w-0">
                                                    <p className="text-sm font-black text-green-950 truncate leading-tight">
                                                        {market.name}
                                                    </p>
                                                    <div className="flex items-center gap-1 mt-1 text-text-secondary">
                                                        <MapPin size={10} />
                                                        <span className="text-[11px] font-medium truncate">{market.location}</span>
                                                    </div>
                                                    <span className="text-[10px] font-bold text-brand-600 mt-0.5 block">
                                                        {market.active_stalls_count ?? market.traders_count ?? 0} occupied stalls
                                                    </span>
                                                </div>

                                                <div className="flex flex-col items-end gap-1.5 shrink-0">
                                                    <DistanceBadge km={market.distance_km} />
                                                    <ArrowRight size={14} className="text-gray-300" />
                                                </div>
                                            </button>
                                        ))
                                    )}

                                    {markets.length > 10 && !showAll && (
                                        <LoadMoreButton
                                            remaining={markets.length - 10}
                                            onClick={() => setShowAll(true)}
                                        />
                                    )}
                                </>
                            )}
                        </div>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
}

function EmptyState({ icon, title, subtitle }: { icon: React.ReactNode; title: string; subtitle: string }) {
    return (
        <div className="flex flex-col items-center justify-center py-12 text-center gap-2.5">
            <div className="text-gray-300">{icon}</div>
            <p className="font-black text-green-950 text-sm">{title}</p>
            <p className="text-xs text-text-secondary font-medium max-w-[230px]">{subtitle}</p>
        </div>
    );
}

function LoadMoreButton({ remaining, onClick }: { remaining: number; onClick: () => void }) {
    return (
        <button
            onClick={onClick}
            className="w-full py-3.5 border-2 border-dashed border-gray-200 rounded-2xl text-xs font-black text-gray-500 hover:border-brand-300 hover:text-brand-600 transition-all flex items-center justify-center gap-2"
        >
            <ChevronDown size={14} />
            Show {remaining} more
        </button>
    );
}
