'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    Search, 
    Filter, 
    Download, 
    ArrowUpRight, 
    Copy, 
    CheckCircle2, 
    XCircle, 
    Clock,
    CreditCard,
    DollarSign,
    Repeat,
    Phone,
    ArrowRight,
    ChevronRight,
    SearchX,
    FileText
} from 'lucide-react';
import { useUIStore } from '@/store/uiStore';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export default function AdminPaymentsPage() {
    const { setPageTitle } = useUIStore();
    const [activeTab, setActiveTab] = useState<'fees' | 'reservations'>('fees');
    const [searchQuery, setSearchQuery] = useState('');
    const [page, setPage] = useState(1);

    React.useEffect(() => {
        setPageTitle('Financial Registry');
    }, [setPageTitle]);

    const { data: paymentsDataRaw, isLoading, isError, refetch } = useQuery<any>({
        queryKey: ['admin-payments', activeTab, page],
        queryFn: () => api.get('/admin/payments', { params: { type: activeTab, page } }),
    });

    const paymentsEnvelope = paymentsDataRaw?.data;
    const payments: any[] = Array.isArray(paymentsEnvelope?.data)
        ? paymentsEnvelope.data
        : Array.isArray(paymentsEnvelope)
            ? paymentsEnvelope
            : [];
    const meta = paymentsEnvelope?.meta ?? paymentsDataRaw?.meta;
    const summary = paymentsEnvelope?.summary ?? paymentsDataRaw?.summary;

    const filteredPayments = React.useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return payments;
        return payments.filter((txn: any) =>
            [txn.mpesa_id, txn.ref, txn.code, txn.trader_name, txn.trader, txn.resident, txn.product, txn.period]
                .some((v) => String(v || '').toLowerCase().includes(q))
        );
    }, [payments, searchQuery]);

    const handleCopy = async (value?: string) => {
        if (!value) return;
        try {
            await navigator.clipboard.writeText(value);
            toast.success(`Copied ${value}`);
        } catch {
            toast.error('Could not copy reference');
        }
    };

    const stats = [
        { label: 'Volume', value: `KES ${Number(summary?.total_volume || 0).toLocaleString()}`, color: 'text-brand-600', icon: CreditCard },
        { label: 'Total Logs', value: meta?.total ?? payments.length, color: 'text-blue-600', icon: Repeat },
        { label: 'Pending', value: Number(summary?.pending_count || 0), color: 'text-orange-600', icon: Clock },
    ];

    const getStatusStyles = (status: string) => {
        switch (status) {
            case 'completed': return 'bg-green-50 text-green-700 border-green-100';
            case 'pending': return 'bg-amber-50 text-amber-700 border-amber-100';
            case 'failed': return 'bg-red-50 text-red-700 border-red-100';
            case 'refunded': return 'bg-gray-50 text-gray-700 border-gray-100';
            default: return 'bg-gray-50 text-gray-600 border-gray-100';
        }
    };

    return (
        <div className="pb-32 -mx-4 md:-mx-0">
            {/* ── Liquidity Matrix (3-col Mobile) ── */}
            <div className="grid grid-cols-3 gap-2 px-4 mb-6">
                {stats.map((s, i) => (
                    <div key={i} className="bg-white p-3 rounded-2xl border border-gray-100 shadow-sm flex flex-col items-center">
                        <span className={cn("text-[8px] font-black uppercase tracking-widest mb-1", s.color)}>{s.label}</span>
                        <div className="text-sm font-black text-green-950 tracking-tight text-center truncate w-full">
                            {isLoading ? '...' : s.value}
                        </div>
                    </div>
                ))}
            </div>

            {/* ── Tab Selector (Scrollable) ── */}
            <div className="px-4 mb-6">
                <div className="flex gap-2 p-1 bg-white border border-gray-100 rounded-2xl shadow-sm overflow-x-auto no-scrollbar">
                    {[
                        { id: 'fees', label: 'Market Levies' },
                        { id: 'reservations', label: 'Escrow Items' }
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => { setActiveTab(tab.id as any); setPage(1); }}
                            className={cn(
                                "flex-1 px-4 h-10 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap",
                                activeTab === tab.id 
                                    ? 'bg-gray-950 text-white shadow-xl' 
                                    : 'text-text-muted hover:bg-gray-50'
                            )}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* ── Fiscal Search ── */}
            <div className="px-4 mb-8">
                <div className="relative group">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-brand-600" size={18} />
                    <input 
                        type="text"
                        placeholder="Search MPesa ID or Trader..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full h-12 pl-12 pr-4 bg-white border border-gray-100 rounded-2xl text-sm font-bold shadow-sm outline-none focus:border-brand-300 focus:ring-4 focus:ring-brand-50"
                    />
                </div>
            </div>

            {/* ── Transaction Cards ── */}
            <div className="px-4">
                {isLoading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {[1, 2, 3].map(i => <div key={i} className="h-40 bg-gray-100 rounded-3xl animate-pulse" />)}
                    </div>
                ) : isError ? (
                    <div className="py-16 text-center bg-rose-50 border border-rose-100 rounded-3xl space-y-3">
                        <XCircle size={36} className="mx-auto text-rose-500" />
                        <p className="text-xs font-black text-rose-900 uppercase tracking-widest">Failed to load payments</p>
                        <button onClick={() => refetch()} className="px-4 h-9 bg-rose-600 text-white rounded-xl text-xs font-bold">Retry</button>
                    </div>
                ) : filteredPayments.length === 0 ? (
                    <div className="py-20 text-center opacity-60">
                        <SearchX size={48} className="mx-auto mb-4 text-gray-300" />
                        <p className="text-xs font-black uppercase tracking-widest text-green-950">No transactions found</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        <AnimatePresence mode="popLayout">
                            {filteredPayments.map((txn: any) => {
                                const displayRef = txn.mpesa_id || txn.ref || `REF-${txn.id}`;
                                const paidDate = txn.paid_at ? new Date(txn.paid_at) : null;
                                const paidLabel = paidDate && !Number.isNaN(paidDate.getTime())
                                    ? paidDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
                                    : 'Pending settlement';

                                return (
                                    <motion.div
                                        initial={{ opacity: 0, y: 10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        key={txn.id}
                                        className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden flex flex-col"
                                    >
                                        <div className="p-5 flex-1">
                                            <div className="flex items-start justify-between gap-2 mb-4">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="w-11 h-11 bg-green-950 text-white rounded-xl flex items-center justify-center shrink-0">
                                                        <DollarSign size={20} className="text-brand-400" />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <h4 className="text-xs font-black text-green-950 uppercase tracking-tight truncate">
                                                            {activeTab === 'fees' ? (txn.trader_name || 'Trader') : (txn.resident || 'Resident')}
                                                        </h4>
                                                        <div className="flex items-center gap-1.5 mt-0.5">
                                                            <span className="font-mono text-[10px] font-bold text-text-muted uppercase truncate">
                                                                {displayRef}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleCopy(displayRef)}
                                                                className="text-brand-600 hover:text-brand-700 active:scale-90 transition-all shrink-0"
                                                                aria-label="Copy reference"
                                                            >
                                                                <Copy size={12} />
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>
                                                <span className={cn(
                                                    "px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border shrink-0",
                                                    getStatusStyles(txn.status)
                                                )}>
                                                    {txn.status}
                                                </span>
                                            </div>

                                            <div className="grid grid-cols-2 gap-3">
                                                <div className="bg-gray-50 p-3 rounded-xl border border-gray-100/50">
                                                    <p className="text-[9px] font-bold text-text-muted uppercase tracking-wider mb-1">Purpose</p>
                                                    <p className="text-xs font-black text-green-950 truncate">
                                                        {activeTab === 'fees' ? `${txn.period || 'Monthly'} Levy` : (txn.product || txn.code || 'Reservation')}
                                                    </p>
                                                </div>
                                                <div className="bg-brand-50/40 p-3 rounded-xl border border-brand-100/40">
                                                    <p className="text-[9px] font-bold text-brand-700 uppercase tracking-wider mb-1">Amount</p>
                                                    <p className="text-xs font-black font-mono text-green-950">
                                                        KES {Number(txn.amount || 0).toLocaleString()}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="bg-gray-50/80 px-5 py-3 flex justify-between items-center border-t border-gray-100">
                                            <span className="text-[10px] font-semibold text-text-secondary">
                                                {paidLabel}
                                            </span>
                                            <span className="text-[10px] font-bold text-brand-600 uppercase tracking-wider">
                                                {activeTab === 'fees' ? (txn.stall ? `Stall ${txn.stall}` : 'Market Fee') : (txn.trader || 'Escrow')}
                                            </span>
                                        </div>
                                    </motion.div>
                                );
                            })}
                        </AnimatePresence>
                    </div>
                )}

                {/* Pagination Controls */}
                {meta && meta.last_page > 1 && (
                    <div className="flex items-center justify-between mt-8 mb-4">
                        <button
                            disabled={page === 1}
                            onClick={() => setPage(p => Math.max(1, p - 1))}
                            className="h-10 px-4 bg-white border border-gray-200 rounded-xl text-[10px] font-black uppercase tracking-widest disabled:opacity-50"
                        >
                            Previous
                        </button>
                        <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">
                            Page {page} of {meta.last_page}
                        </span>
                        <button
                            disabled={page === meta.last_page}
                            onClick={() => setPage(p => Math.min(meta.last_page, p + 1))}
                            className="h-10 px-4 bg-white border border-gray-200 rounded-xl text-[10px] font-black uppercase tracking-widest disabled:opacity-50"
                        >
                            Next
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
