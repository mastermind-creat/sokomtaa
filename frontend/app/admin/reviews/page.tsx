'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    Star, 
    Search, 
    Filter, 
    Eye, 
    EyeOff, 
    Trash2, 
    ShieldAlert,
    TrendingUp,
    Quote,
    ChevronRight,
    Flag,
    Award
} from 'lucide-react';
import { useUIStore } from '@/store/uiStore';
import { cn } from '@/lib/utils';
import { ApiResponse } from '@/types';
import { toast } from 'sonner';

interface AdminReview {
    id: number;
    resident: string;
    trader: string;
    rating: number;
    comment: string;
    is_visible: boolean;
    created_at: string;
    verified: boolean;
}

export default function AdminReviewsPage() {
    const { setPageTitle } = useUIStore();
    const queryClient = useQueryClient();
    const [searchQuery, setSearchQuery] = useState('');

    const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

    React.useEffect(() => {
        setPageTitle('Reviews');
    }, [setPageTitle]);

    // axios interceptor returns response.data ({ success, message, data }) directly
    const { data: reviewsDataRaw, isLoading: isLoadingReviews, isError: isReviewsError, refetch: refetchReviews } = useQuery<any>({
        queryKey: ['admin-reviews'],
        queryFn: () => api.get('/admin/reviews'),
    });

    const { data: statsDataRaw, isLoading: isLoadingStats } = useQuery<any>({
        queryKey: ['admin-reviews-stats'],
        queryFn: () => api.get('/admin/reviews/stats'),
    });

    const rawReviews = Array.isArray(reviewsDataRaw)
        ? reviewsDataRaw
        : Array.isArray(reviewsDataRaw?.data)
            ? reviewsDataRaw.data
            : [];
    const reviews: AdminReview[] = rawReviews.map((r: any) => ({
        id: r.id,
        resident: typeof r.resident === 'string' ? r.resident : (r.resident?.name || 'Unknown Resident'),
        trader: typeof r.trader === 'string' ? r.trader : (r.trader?.business_name || 'Unknown Trader'),
        rating: Number(r.rating || 0),
        comment: r.comment || '',
        is_visible: r.is_visible !== false,
        created_at: r.created_at,
        verified: Boolean(r.verified ?? true),
    }));

    const statsObj = statsDataRaw?.data && !Array.isArray(statsDataRaw.data)
        ? statsDataRaw.data
        : (statsDataRaw && !Array.isArray(statsDataRaw) ? statsDataRaw : null);
    const statsData = {
        avg_rating: Number(statsObj?.avg_rating ?? 0),
        flagged: Number(statsObj?.flagged ?? 0),
        total: Number(statsObj?.total ?? reviews.length),
    };

    const stats = [
        { label: 'Avg Rating', value: `${statsData.avg_rating} ★`, color: 'text-brand-600', icon: Star },
        { label: 'Hidden', value: statsData.flagged.toString(), color: 'text-rose-600', icon: ShieldAlert },
        { label: 'Total Reviews', value: statsData.total.toString(), color: 'text-blue-600', icon: TrendingUp },
    ];

    const toggleVisibilityMutation = useMutation({
        mutationFn: (id: number) => api.post(`/admin/reviews/${id}/toggle-visibility`),
        onSuccess: (res: any) => {
            toast.success(res?.message || 'Review visibility updated');
            queryClient.invalidateQueries({ queryKey: ['admin-reviews'] });
            queryClient.invalidateQueries({ queryKey: ['admin-reviews-stats'] });
        },
        onError: () => toast.error('Failed to update review visibility'),
    });

    const deleteMutation = useMutation({
        mutationFn: (id: number) => api.delete(`/admin/reviews/${id}`),
        onSuccess: () => {
            setConfirmDeleteId(null);
            toast.success('Review deleted');
            queryClient.invalidateQueries({ queryKey: ['admin-reviews'] });
            queryClient.invalidateQueries({ queryKey: ['admin-reviews-stats'] });
        },
        onError: () => toast.error('Failed to delete review'),
    });

    const RatingStars = ({ count }: { count: number }) => (
        <div className="flex gap-0.5">
            {[...Array(5)].map((_, i) => (
                <Star key={i} className={cn(
                    "w-3 h-3 transition-all",
                    i < count ? 'text-brand-500 fill-brand-500' : 'text-gray-200'
                )} />
            ))}
        </div>
    );

    const getSentimentStyles = (rating: number) => {
        if (rating >= 4) return 'shadow-[0_0_20px_rgba(27,107,58,0.1)] border-brand-100 bg-brand-50/10';
        if (rating <= 2) return 'shadow-[0_0_20px_rgba(220,38,38,0.05)] border-rose-100 bg-rose-50/10';
        return 'border-gray-100 bg-white';
    };

    const filteredReviews = reviews.filter((r) => 
        r.resident.toLowerCase().includes(searchQuery.toLowerCase()) || 
        (r.comment && r.comment.toLowerCase().includes(searchQuery.toLowerCase())) ||
        r.trader.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
        <div className="pb-32 -mx-4 md:-mx-0 font-sans">
            {/* ── Reputation Matrix (3-col Mobile) ── */}
            <div className="grid grid-cols-3 gap-2 px-4 mb-6">
                {stats.map((s, i) => (
                    <div key={i} className="bg-white p-3 rounded-2xl border border-gray-100 shadow-sm flex flex-col items-center text-center">
                        <span className={cn("text-[8px] font-black uppercase tracking-widest mb-1", s.color)}>{s.label}</span>
                        <div className="text-sm font-black text-green-950 tracking-tight">
                            {isLoadingStats ? '...' : s.value}
                        </div>
                    </div>
                ))}
            </div>

            {/* ── Reputation Search ── */}
            <div className="px-4 mb-8">
                <div className="relative group">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-brand-600" size={18} />
                    <input 
                        type="text"
                        placeholder="Search feedback or reviewer..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full h-12 pl-12 pr-4 bg-white border border-gray-100 rounded-2xl text-sm font-bold shadow-sm outline-none focus:border-brand-300 focus:ring-4 focus:ring-brand-50"
                    />
                </div>
            </div>

            {/* ── Reputation Triage Cards ── */}
            <div className="px-4">
                {isLoadingReviews ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {[1, 2, 3].map(i => <div key={i} className="h-40 bg-gray-100 rounded-3xl animate-pulse" />)}
                    </div>
                ) : isReviewsError ? (
                    <div className="py-16 text-center bg-rose-50 border border-rose-100 rounded-3xl space-y-3">
                        <ShieldAlert size={36} className="mx-auto text-rose-500" />
                        <p className="text-xs font-black text-rose-900 uppercase tracking-widest">Failed to load reviews</p>
                        <button onClick={() => refetchReviews()} className="px-4 h-9 bg-rose-600 text-white rounded-xl text-xs font-bold">Retry</button>
                    </div>
                ) : filteredReviews.length === 0 ? (
                    <div className="py-16 text-center">
                        <ShieldAlert size={48} className="mx-auto text-gray-200 mb-4" />
                        <h3 className="text-sm font-black text-text-primary uppercase tracking-widest">No Reviews Found</h3>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        <AnimatePresence mode="popLayout">
                            {filteredReviews.map((review) => (
                                <motion.div
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.96 }}
                                    key={review.id}
                                    className={cn(
                                        "rounded-3xl border overflow-hidden transition-all flex flex-col",
                                        getSentimentStyles(review.rating),
                                        !review.is_visible && 'opacity-70 bg-gray-50'
                                    )}
                                >
                                    <div className="p-5 flex-1">
                                        <div className="flex items-start justify-between mb-4">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="relative shrink-0">
                                                    <div className="w-11 h-11 bg-green-950 text-white rounded-xl flex items-center justify-center font-black uppercase">
                                                        {review.resident.charAt(0)}
                                                    </div>
                                                    {review.verified && (
                                                        <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-brand-600 border-2 border-white rounded-full flex items-center justify-center">
                                                            <Award size={9} className="text-white" />
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="min-w-0">
                                                    <h4 className="text-sm font-black text-green-950 tracking-tight leading-tight truncate">
                                                        {review.resident}
                                                    </h4>
                                                    <p className="text-[11px] font-semibold text-text-muted truncate">
                                                        on {review.trader}
                                                    </p>
                                                </div>
                                            </div>
                                            <RatingStars count={review.rating} />
                                        </div>

                                        <div className="relative mb-5">
                                            <Quote size={18} className="absolute -top-1 -left-1 text-brand-100 -z-0" />
                                            <p className="relative z-10 text-xs font-medium text-green-900 leading-relaxed pl-3">
                                                {review.comment ? `"${review.comment}"` : "No written feedback provided."}
                                            </p>
                                        </div>

                                        <div className="flex gap-2">
                                            <button
                                                type="button"
                                                onClick={() => toggleVisibilityMutation.mutate(review.id)}
                                                disabled={toggleVisibilityMutation.isPending}
                                                className={cn(
                                                    "flex-1 h-10 rounded-xl flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-wider active:scale-95 transition-all",
                                                    review.is_visible ? 'bg-white border border-gray-200 text-text-secondary' : 'bg-brand-600 text-white',
                                                    toggleVisibilityMutation.isPending && 'opacity-50 pointer-events-none'
                                                )}
                                            >
                                                {review.is_visible ? <EyeOff size={14} /> : <Eye size={14} />}
                                                {review.is_visible ? 'Hide' : 'Restore'}
                                            </button>
                                            {confirmDeleteId === review.id ? (
                                                <button
                                                    type="button"
                                                    onClick={() => deleteMutation.mutate(review.id)}
                                                    disabled={deleteMutation.isPending}
                                                    className="h-10 px-3 bg-rose-600 text-white rounded-xl text-[10px] font-black uppercase tracking-wider active:scale-95 transition-all"
                                                >
                                                    Confirm
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => setConfirmDeleteId(review.id)}
                                                    className="h-10 w-10 bg-rose-50 text-rose-600 rounded-xl border border-rose-100 flex items-center justify-center active:scale-95 transition-all"
                                                    title="Delete Review"
                                                >
                                                    <Trash2 size={15} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                    <div className="bg-gray-50/70 px-5 py-2.5 flex justify-between items-center border-t border-gray-100">
                                        <span className="text-[10px] font-semibold text-text-secondary">
                                            {review.verified ? 'Verified Buyer' : 'Unverified'} • {review.created_at ? new Date(review.created_at).toLocaleDateString('en-GB', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Recent'}
                                        </span>
                                    </div>
                                </motion.div>
                            ))}
                        </AnimatePresence>
                    </div>
                )}
            </div>
        </div>
    );
}
