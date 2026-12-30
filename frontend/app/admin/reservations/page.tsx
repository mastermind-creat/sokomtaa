'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Search,
    ShoppingBag,
    User,
    Store,
    ArrowRight,
    Package,
    ChevronRight,
    Activity,
    ShieldCheck,
    CreditCard,
    RefreshCcw,
    Clock,
    AlertCircle,
    CheckCircle2,
    XCircle,
    Inbox,
} from 'lucide-react';
import { useUIStore } from '@/store/uiStore';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface AdminReservation {
    id: number;
    reservation_code: string;
    resident?: { id?: number | null; name?: string } | string;
    trader?: { id?: number | null; business_name?: string } | string;
    product?: { id?: number | null; name?: string } | string;
    quantity: number;
    status: string;
    total_amount?: number | string;
    amount?: number | string;
    product_subtotal?: number | string;
    delivery_fee?: number | string;
    service_fee?: number | string;
    pickup_deadline?: string | null;
    created_at?: string;
}

interface ReservationStats {
    active_rev?: number;
    product_rev?: number;
    delivery_rev?: number;
    service_rev?: number;
    total_rev?: number;
    pickup_ready?: number;
    integrity?: number;
}

const STATUS_TABS = ['all', 'pending', 'paid', 'ready', 'completed', 'cancelled', 'expired'] as const;

function extractName(value: { name?: string; business_name?: string } | string | undefined, fallback: string) {
    if (!value) return fallback;
    if (typeof value === 'string') return value;
    return value.business_name || value.name || fallback;
}

function getDeadlineProgress(res: AdminReservation): { label: string; pct: number; barClass: string; textClass: string } {
    if (res.status === 'completed') {
        return { label: 'Fulfilled', pct: 100, barClass: 'bg-emerald-500', textClass: 'text-emerald-700' };
    }
    if (res.status === 'cancelled' || res.status === 'expired') {
        return { label: res.status === 'cancelled' ? 'Cancelled' : 'Expired', pct: 100, barClass: 'bg-rose-400', textClass: 'text-rose-600' };
    }
    if (!res.created_at || !res.pickup_deadline) {
        return { label: 'In progress', pct: 35, barClass: 'bg-brand-500', textClass: 'text-brand-700' };
    }
    const start = new Date(res.created_at).getTime();
    const end = new Date(res.pickup_deadline).getTime();
    const now = Date.now();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
        return { label: 'In progress', pct: 35, barClass: 'bg-brand-500', textClass: 'text-brand-700' };
    }
    const pct = Math.min(100, Math.max(4, Math.round(((now - start) / (end - start)) * 100)));
    const remainingMs = end - now;
    if (remainingMs <= 0) {
        return { label: 'Past deadline', pct: 100, barClass: 'bg-rose-500', textClass: 'text-rose-600' };
    }
    const remainingHours = Math.ceil(remainingMs / (1000 * 60 * 60));
    const label = remainingHours >= 24 ? `${Math.ceil(remainingHours / 24)}d left` : `${remainingHours}h left`;
    const barClass = pct >= 80 ? 'bg-rose-500' : pct >= 55 ? 'bg-amber-400' : 'bg-brand-500';
    const textClass = pct >= 80 ? 'text-rose-600' : pct >= 55 ? 'text-amber-700' : 'text-brand-700';
    return { label, pct, barClass, textClass };
}

export default function AdminReservationsPage() {
    const { setPageTitle } = useUIStore();
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('all');
    const [isPropagating, setIsPropagating] = useState(false);

    React.useEffect(() => {
        setPageTitle('Reservations');
    }, [setPageTitle]);

    // axios interceptor returns response.data ({ success, message, data }) directly
    const { data: reservationsRaw, isLoading, isError, refetch, isFetching } = useQuery<any>({
        queryKey: ['admin-reservations', statusFilter],
        queryFn: () => api.get('/admin/reservations', { params: { status: statusFilter } }),
    });

    const { data: statsRaw, isLoading: statsLoading } = useQuery<any>({
        queryKey: ['admin-reservations-stats'],
        queryFn: () => api.get('/admin/reservations/stats'),
    });

    const reservations: AdminReservation[] = Array.isArray(reservationsRaw)
        ? reservationsRaw
        : Array.isArray(reservationsRaw?.data)
            ? reservationsRaw.data
            : Array.isArray(reservationsRaw?.data?.data)
                ? reservationsRaw.data.data
                : [];

    const statsData: ReservationStats = statsRaw?.data && !Array.isArray(statsRaw.data)
        ? statsRaw.data
        : (statsRaw && !Array.isArray(statsRaw) ? statsRaw : {});

    const filteredReservations = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return reservations;
        return reservations.filter((res) => {
            const code = (res.reservation_code || '').toLowerCase();
            const resident = extractName(res.resident, '').toLowerCase();
            const trader = extractName(res.trader, '').toLowerCase();
            const product = extractName(res.product, '').toLowerCase();
            return code.includes(q) || resident.includes(q) || trader.includes(q) || product.includes(q);
        });
    }, [reservations, searchQuery]);

    const formatCompactCurrency = (amount: number) => {
        if (amount >= 1000) return `KES ${(amount / 1000).toFixed(1)}K`;
        return `KES ${amount.toLocaleString()}`;
    };

    const stats = [
        {
            label: 'Active Rev',
            value: formatCompactCurrency(Number(statsData.active_rev ?? statsData.total_rev ?? 0)),
            color: 'text-brand-600',
            bg: 'bg-brand-50',
            icon: Activity,
        },
        {
            label: 'Pickup Ready',
            value: `${Number(statsData.pickup_ready ?? 0)} Orders`,
            color: 'text-amber-600',
            bg: 'bg-amber-50',
            icon: Package,
        },
        {
            label: 'Integrity',
            value: `${Number(statsData.integrity ?? 100)}%`,
            color: 'text-blue-600',
            bg: 'bg-blue-50',
            icon: ShieldCheck,
        },
    ];

    const handlePropagateReport = async () => {
        setIsPropagating(true);
        try {
            const res: any = await api.post('/admin/reservations/propagate-report');
            toast.success(res?.message || 'Revenue report sent to all administrators.');
        } catch (error) {
            console.error('Propagation failed', error);
            toast.error('Failed to propagate revenue report. Please try again.');
        } finally {
            setIsPropagating(false);
        }
    };

    const getStatusStyles = (status: string) => {
        switch (status) {
            case 'ready': return 'bg-orange-50 text-orange-700 border-orange-200';
            case 'completed': return 'bg-emerald-50 text-emerald-700 border-emerald-200';
            case 'pending': return 'bg-amber-50 text-amber-700 border-amber-200';
            case 'paid': return 'bg-blue-50 text-blue-700 border-blue-200';
            case 'cancelled':
            case 'expired': return 'bg-rose-50 text-rose-700 border-rose-200';
            default: return 'bg-gray-50 text-gray-600 border-gray-200';
        }
    };

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'completed': return <CheckCircle2 size={11} />;
            case 'cancelled':
            case 'expired': return <XCircle size={11} />;
            case 'ready': return <Package size={11} />;
            default: return <Clock size={11} />;
        }
    };

    return (
        <div className="pb-44 lg:pb-28 font-sans">
            {/* ── Header ── */}
            <div className="flex items-center justify-between mb-5 gap-3">
                <div>
                    <h1 className="text-xl sm:text-2xl font-black text-green-950 tracking-tight">Reservations</h1>
                    <p className="text-xs font-medium text-text-secondary">
                        Track active orders, pickups, and revenue breakdown
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => refetch()}
                    disabled={isFetching}
                    className="h-10 px-3.5 bg-white border border-gray-200 text-green-950 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-gray-50 active:scale-95 transition-all shrink-0"
                    aria-label="Refresh reservations"
                >
                    <RefreshCcw size={14} className={cn(isFetching && 'animate-spin')} />
                    <span className="hidden sm:inline">Refresh</span>
                </button>
            </div>

            {/* ── KPI Summary Row ── */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4 mb-5">
                {stats.map((s) => (
                    <div
                        key={s.label}
                        className="bg-white p-3.5 sm:p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col items-center sm:items-start text-center sm:text-left"
                    >
                        <div className={cn('mb-2 p-2 rounded-xl', s.bg, s.color)}>
                            <s.icon size={15} />
                        </div>
                        <span className="text-[10px] font-bold text-text-secondary uppercase tracking-wider mb-0.5 truncate w-full">
                            {s.label}
                        </span>
                        <div className="text-sm sm:text-lg font-black text-green-950 tracking-tight leading-tight">
                            {statsLoading ? '...' : s.value}
                        </div>
                    </div>
                ))}
            </div>

            {/* ── Status Filter Tabs (no scrollbar) ── */}
            <div className="mb-4 -mx-4 px-4 lg:mx-0 lg:px-0">
                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                    {STATUS_TABS.map((tab) => (
                        <button
                            key={tab}
                            type="button"
                            onClick={() => setStatusFilter(tab)}
                            className={cn(
                                'flex-shrink-0 px-4 h-10 rounded-xl text-xs font-bold capitalize transition-all active:scale-95 border',
                                statusFilter === tab
                                    ? 'bg-green-950 text-white border-green-950 shadow-md shadow-green-950/15'
                                    : 'bg-white text-text-secondary border-gray-200 hover:border-brand-200'
                            )}
                        >
                            {tab}
                        </button>
                    ))}
                </div>
            </div>

            {/* ── Search Bar ── */}
            <div className="mb-6">
                <div className="relative group">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-brand-600 transition-colors" size={18} />
                    <input
                        type="text"
                        placeholder="Search by order code, buyer, trader, or item..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full h-12 pl-11 pr-10 bg-white border border-gray-200 rounded-2xl text-sm font-medium text-green-950 shadow-sm outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-50 transition-all placeholder:text-gray-400"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400 hover:text-gray-700 px-2 py-1"
                        >
                            Clear
                        </button>
                    )}
                </div>
            </div>

            {/* ── Orders List ── */}
            {isLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {[1, 2, 3].map((i) => (
                        <div key={i} className="h-56 bg-white rounded-3xl border border-gray-100 animate-pulse" />
                    ))}
                </div>
            ) : isError ? (
                <div className="bg-rose-50 border border-rose-100 rounded-3xl p-8 text-center space-y-3">
                    <AlertCircle size={32} className="mx-auto text-rose-500" />
                    <h3 className="text-sm font-black text-rose-900">Could not load reservations</h3>
                    <p className="text-xs text-rose-700">Please check your connection and try again.</p>
                    <button
                        type="button"
                        onClick={() => refetch()}
                        className="mt-2 px-5 h-10 bg-rose-600 text-white rounded-xl text-xs font-bold"
                    >
                        Retry
                    </button>
                </div>
            ) : filteredReservations.length === 0 ? (
                <div className="bg-white border border-dashed border-gray-200 rounded-3xl py-16 px-6 text-center space-y-3">
                    <div className="w-14 h-14 bg-gray-50 rounded-2xl flex items-center justify-center mx-auto text-gray-300">
                        <Inbox size={28} />
                    </div>
                    <h3 className="text-sm font-black text-green-950">No reservations found</h3>
                    <p className="text-xs text-text-secondary max-w-xs mx-auto">
                        {searchQuery
                            ? `No orders matched "${searchQuery}".`
                            : statusFilter !== 'all'
                                ? `There are no ${statusFilter} reservations right now.`
                                : 'New customer reservations will appear here automatically.'}
                    </p>
                    {(searchQuery || statusFilter !== 'all') && (
                        <button
                            type="button"
                            onClick={() => {
                                setSearchQuery('');
                                setStatusFilter('all');
                            }}
                            className="mt-1 px-4 h-9 bg-brand-50 text-brand-700 rounded-xl text-xs font-bold"
                        >
                            Clear filters
                        </button>
                    )}
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    <AnimatePresence mode="popLayout">
                        {filteredReservations.map((res) => {
                            const residentName = extractName(res.resident, 'Unknown Buyer');
                            const traderName = extractName(res.trader, 'Unknown Trader');
                            const productName = extractName(res.product, 'Produce Item');
                            const total = Number(res.total_amount ?? res.amount ?? 0);
                            const deliveryFee = Number(res.delivery_fee ?? 0);
                            const serviceFee = Number(res.service_fee ?? 0);
                            const progress = getDeadlineProgress(res);
                            const createdDate = res.created_at ? new Date(res.created_at) : null;

                            return (
                                <motion.div
                                    layout
                                    initial={{ opacity: 0, y: 12 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.96 }}
                                    key={res.id}
                                    className="bg-white rounded-3xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow overflow-hidden flex flex-col"
                                >
                                    <div className="p-5 flex-1 flex flex-col gap-4">
                                        {/* Card Header */}
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="w-10 h-10 bg-brand-50 rounded-xl flex items-center justify-center text-brand-600 shrink-0">
                                                    <ShoppingBag size={18} />
                                                </div>
                                                <div className="min-w-0">
                                                    <h4 className="font-mono text-sm font-black text-green-950 leading-tight truncate">
                                                        #{res.reservation_code}
                                                    </h4>
                                                    <p className="text-[11px] font-medium text-text-muted truncate">
                                                        {createdDate && !Number.isNaN(createdDate.getTime())
                                                            ? createdDate.toLocaleDateString('en-GB', {
                                                                day: 'numeric',
                                                                month: 'short',
                                                                hour: '2-digit',
                                                                minute: '2-digit',
                                                            })
                                                            : 'Recent order'}
                                                    </p>
                                                </div>
                                            </div>
                                            <span
                                                className={cn(
                                                    'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold capitalize border shrink-0',
                                                    getStatusStyles(res.status)
                                                )}
                                            >
                                                {getStatusIcon(res.status)}
                                                {res.status}
                                            </span>
                                        </div>

                                        {/* Buyer -> Trader */}
                                        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 py-2.5 border-y border-gray-50">
                                            <div className="min-w-0">
                                                <span className="text-[10px] font-semibold text-text-muted block mb-0.5">Buyer</span>
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                    <div className="w-5 h-5 bg-blue-50 rounded-md flex items-center justify-center text-blue-600 shrink-0">
                                                        <User size={11} />
                                                    </div>
                                                    <span className="text-xs font-bold text-green-950 truncate">{residentName}</span>
                                                </div>
                                            </div>
                                            <ArrowRight size={14} className="text-gray-300 shrink-0" />
                                            <div className="min-w-0 text-right">
                                                <span className="text-[10px] font-semibold text-text-muted block mb-0.5">Trader</span>
                                                <div className="flex items-center justify-end gap-1.5 min-w-0">
                                                    <span className="text-xs font-bold text-green-950 truncate">{traderName}</span>
                                                    <div className="w-5 h-5 bg-amber-50 rounded-md flex items-center justify-center text-amber-600 shrink-0">
                                                        <Store size={11} />
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Product & Amount */}
                                        <div className="bg-gray-50/80 p-3.5 rounded-2xl border border-gray-100 space-y-3">
                                            <div className="flex items-center justify-between gap-3">
                                                <div className="min-w-0">
                                                    <h5 className="text-xs font-black text-green-950 truncate">{productName}</h5>
                                                    <p className="text-[11px] font-medium text-text-secondary">
                                                        Qty: {res.quantity}
                                                        {deliveryFee > 0 ? ` • Delivery KES ${deliveryFee.toLocaleString()}` : ''}
                                                        {serviceFee > 0 ? ` • Fee KES ${serviceFee.toLocaleString()}` : ''}
                                                    </p>
                                                </div>
                                                <div className="text-right shrink-0">
                                                    <span className="text-sm font-black font-mono text-green-950">
                                                        KES {total.toLocaleString()}
                                                    </span>
                                                    <div className="flex items-center justify-end gap-1 text-[10px] font-bold text-brand-600">
                                                        <CreditCard size={10} />
                                                        {res.status === 'pending' ? 'Awaiting' : 'Recorded'}
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Real Deadline Progress */}
                                            <div className="space-y-1">
                                                <div className="flex justify-between text-[10px] font-bold">
                                                    <span className="text-text-secondary">Pickup Window</span>
                                                    <span className={progress.textClass}>{progress.label}</span>
                                                </div>
                                                <div className="h-1.5 w-full bg-white rounded-full overflow-hidden border border-gray-100">
                                                    <div
                                                        className={cn('h-full rounded-full transition-all', progress.barClass)}
                                                        style={{ width: `${progress.pct}%` }}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </motion.div>
                            );
                        })}
                    </AnimatePresence>
                </div>
            )}

            {/* ── Sticky Action Bar (sits cleanly ABOVE mobile BottomNav) ── */}
            <div className="fixed bottom-[72px] lg:bottom-0 left-0 right-0 lg:left-[300px] px-4 py-3 bg-white/90 backdrop-blur-xl border-t border-gray-100 z-30">
                <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-3">
                    <div className="hidden sm:block text-xs font-semibold text-text-secondary">
                        Showing <span className="font-black text-green-950">{filteredReservations.length}</span> of{' '}
                        <span className="font-black text-green-950">{reservations.length}</span> orders
                    </div>
                    <button
                        type="button"
                        onClick={handlePropagateReport}
                        disabled={isPropagating}
                        className={cn(
                            'w-full sm:w-auto sm:px-6 h-12 bg-green-950 hover:bg-green-900 text-white rounded-2xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-3 active:scale-[0.98] transition-all shadow-lg shadow-green-950/20',
                            isPropagating && 'opacity-80 cursor-wait'
                        )}
                    >
                        {isPropagating ? (
                            <>
                                <RefreshCcw className="animate-spin text-brand-400" size={16} />
                                Sending Report...
                            </>
                        ) : (
                            <>
                                <span>Send Revenue Report</span>
                                <span className="w-6 h-6 bg-brand-400 rounded-full flex items-center justify-center text-green-950">
                                    <ChevronRight size={14} />
                                </span>
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
