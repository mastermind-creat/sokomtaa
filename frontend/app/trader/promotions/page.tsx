'use client';

import React, { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    BadgeCheck,
    CheckCircle2,
    Clock,
    Crown,
    Eye,
    Layers,
    Loader2,
    Megaphone,
    MessageSquare,
    MousePointerClick,
    Phone,
    ShieldCheck,
    Sparkles,
    Wallet,
    X,
    AlertCircle,
    ArrowRight,
} from 'lucide-react';
import api from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import {
    MonetizationCampaign,
    MonetizationPlan,
    MonetizationPlanType,
    PLAN_TYPE_LABELS,
    computeCtr,
    formatDurationLabel,
} from '@/lib/monetizationEngine';
import { ApiResponse, Category, Product } from '@/types';
import { cn } from '@/lib/utils';

interface TraderPromotionsPayload {
    campaigns: MonetizationCampaign[];
    wallet_balance: number;
    storefront_priority_until: string | null;
    verified_badge_until: string | null;
    products: Product[];
}

type PlanFilter = 'all' | MonetizationPlanType;

const PLAN_FILTERS: { id: PlanFilter; label: string }[] = [
    { id: 'all', label: 'All Plans' },
    { id: 'product_ad', label: 'In-App Ads' },
    { id: 'storefront_priority', label: 'Storefront Priority' },
    { id: 'verified_badge', label: 'Verified Badge' },
    { id: 'sms_blast', label: 'SMS Flash Blast' },
    { id: 'category_spotlight', label: 'Category Spotlight' },
];

function getPlanIcon(type: MonetizationPlanType) {
    switch (type) {
        case 'product_ad':
            return Megaphone;
        case 'storefront_priority':
            return Crown;
        case 'verified_badge':
            return BadgeCheck;
        case 'sms_blast':
            return MessageSquare;
        case 'category_spotlight':
            return Layers;
    }
}

function getErrMsg(err: unknown): string {
    if (!err) return 'Something went wrong. Please try again.';
    if (typeof err === 'string') return err;
    const obj = err as { message?: string; response?: { data?: { message?: string } } };
    return obj.message || obj.response?.data?.message || 'Something went wrong. Please try again.';
}

function formatTimeRemaining(endsAt: string): string {
    const diff = new Date(endsAt).getTime() - Date.now();
    if (diff <= 0) return 'Ended';
    const hrs = Math.floor(diff / 3_600_000);
    if (hrs < 24) return `${Math.max(1, hrs)}h left`;
    const days = Math.ceil(hrs / 24);
    return `${days}d left`;
}

function formatDateShort(iso: string | null): string {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-KE', { month: 'short', day: 'numeric', year: 'numeric' });
}

function statusPillClass(status: MonetizationCampaign['status']): string {
    switch (status) {
        case 'active':
            return 'bg-emerald-50 text-emerald-700 border-emerald-200';
        case 'paused':
            return 'bg-amber-50 text-amber-800 border-amber-200';
        case 'pending_payment':
            return 'bg-sky-50 text-sky-700 border-sky-200';
        case 'cancelled':
            return 'bg-rose-50 text-rose-700 border-rose-200';
        default:
            return 'bg-neutral-100 text-neutral-600 border-neutral-200';
    }
}

function TraderPromotionsContent() {
    const searchParams = useSearchParams();
    const preselectedProductParam = searchParams.get('product');
    const queryClient = useQueryClient();
    const { user } = useAuthStore();

    const [filter, setFilter] = useState<PlanFilter>(preselectedProductParam ? 'product_ad' : 'all');
    const [selectedPlan, setSelectedPlan] = useState<MonetizationPlan | null>(null);
    const [selectedProductId, setSelectedProductId] = useState<string>(preselectedProductParam || '');
    const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
    const [tagline, setTagline] = useState('');
    const [paymentMethod, setPaymentMethod] = useState<'mpesa' | 'wallet'>('mpesa');
    const [phone, setPhone] = useState(user?.phone || '0712345678');
    const [checkoutError, setCheckoutError] = useState<string | null>(null);
    const [toast, setToast] = useState<string | null>(null);

    const { data: plansRes, isLoading: plansLoading } = useQuery<ApiResponse<MonetizationPlan[]>>({
        queryKey: ['monetization-plans'],
        queryFn: () => api.get('/promotions/plans'),
    });

    const { data: promosRes, isLoading: promosLoading } = useQuery<ApiResponse<TraderPromotionsPayload>>({
        queryKey: ['trader-promotions'],
        queryFn: () => api.get('/trader/promotions'),
        enabled: !!user,
    });

    const { data: categoriesRes } = useQuery<ApiResponse<Category[]>>({
        queryKey: ['categories-public'],
        queryFn: () => api.get('/categories'),
    });

    const plans = plansRes?.data || [];
    const payload = promosRes?.data;
    const campaigns = payload?.campaigns || [];
    const products = payload?.products || [];
    const walletBalance = Number(payload?.wallet_balance || 0);
    const categories = categoriesRes?.data || [];

    const filteredPlans = useMemo(
        () => (filter === 'all' ? plans : plans.filter((p) => p.type === filter)),
        [plans, filter]
    );

    const activeStats = useMemo(() => {
        const live = campaigns.filter((c) => c.status === 'active');
        const impressions = campaigns.reduce((sum, c) => sum + Number(c.impressions || 0), 0);
        const clicks = campaigns.reduce((sum, c) => sum + Number(c.clicks || 0), 0);
        return {
            liveCount: live.length,
            impressions,
            clicks,
            ctr: computeCtr(impressions, clicks),
        };
    }, [campaigns]);

    const storefrontLive =
        !!payload?.storefront_priority_until &&
        new Date(payload.storefront_priority_until).getTime() > Date.now();
    const verifiedLive =
        !!payload?.verified_badge_until &&
        new Date(payload.verified_badge_until).getTime() > Date.now();

    const openCheckout = (plan: MonetizationPlan) => {
        setCheckoutError(null);
        setSelectedPlan(plan);
        setTagline('');
        if (plan.type === 'product_ad' || plan.type === 'category_spotlight') {
            if (preselectedProductParam && products.some((p) => String(p.id) === preselectedProductParam)) {
                setSelectedProductId(preselectedProductParam);
            } else if (!selectedProductId && products.length > 0) {
                setSelectedProductId(String(products[0].id));
            }
        }
        if (plan.type === 'category_spotlight' && !selectedCategoryId && categories.length > 0) {
            setSelectedCategoryId(String(categories[0].id));
        }
        if (walletBalance >= plan.price_kes) {
            setPaymentMethod('wallet');
        } else {
            setPaymentMethod('mpesa');
        }
    };

    const purchaseMutation = useMutation({
        mutationFn: async () => {
            if (!selectedPlan) throw new Error('Select a promotion plan first.');
            const body: Record<string, unknown> = {
                plan_id: selectedPlan.id,
                payment_method: paymentMethod,
                tagline: tagline.trim() || undefined,
            };
            if (selectedPlan.type === 'product_ad' || selectedPlan.type === 'category_spotlight') {
                if (!selectedProductId) throw new Error('Choose a product to promote.');
                body.product_id = Number(selectedProductId);
            }
            if (selectedPlan.type === 'category_spotlight' && selectedCategoryId) {
                body.category_id = Number(selectedCategoryId);
            }
            if (paymentMethod === 'mpesa') {
                const cleanPhone = phone.trim();
                if (cleanPhone.length < 9) throw new Error('Enter a valid M-Pesa phone number.');
                body.phone = cleanPhone;
            }
            return api.post('/trader/promotions/purchase', body) as Promise<
                ApiResponse<{ campaign: MonetizationCampaign; amount_charged_kes: number }>
            >;
        },
        onSuccess: (res) => {
            queryClient.invalidateQueries({ queryKey: ['trader-promotions'] });
            queryClient.invalidateQueries({ queryKey: ['public-sponsored-ads'] });
            queryClient.invalidateQueries({ queryKey: ['recommendations'] });
            const msg =
                res?.message ||
                `Promotion activated! Charged KES ${res?.data?.amount_charged_kes ?? selectedPlan?.price_kes ?? ''}.`;
            setToast(msg);
            setSelectedPlan(null);
            setTimeout(() => setToast(null), 6000);
        },
        onError: (err) => {
            setCheckoutError(getErrMsg(err));
        },
    });

    const needsProduct =
        selectedPlan?.type === 'product_ad' || selectedPlan?.type === 'category_spotlight';
    const insufficientWallet =
        selectedPlan != null && paymentMethod === 'wallet' && walletBalance < selectedPlan.price_kes;

    return (
        <div className="min-h-screen bg-[#FAFAF8] pb-28 px-4 sm:px-6 lg:px-10 pt-6 max-w-[1440px] mx-auto">
            {/* Header */}
            <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
                <div>
                    <p className="text-[11px] font-black uppercase tracking-[0.18em] text-[#1B6B3A] mb-2">
                        Grow Your Stall
                    </p>
                    <h1 className="text-3xl sm:text-4xl font-black text-green-950 tracking-tight">
                        Promotions &amp; Ads
                    </h1>
                    <p className="text-sm sm:text-base text-neutral-600 mt-1.5 max-w-2xl">
                        Move fast-selling produce with in-app sponsored ads, rank your entire stall first in search,
                        or reach nearby buyers directly. Prices and durations are set centrally by Soko Mtaa.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-3 bg-white border border-neutral-200 rounded-2xl px-4 py-3 shadow-sm">
                        <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#1B6B3A] flex items-center justify-center">
                            <Wallet size={20} />
                        </div>
                        <div>
                            <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">
                                Wallet Balance
                            </p>
                            <p className="font-mono text-lg font-black text-green-950">
                                KES {walletBalance.toLocaleString()}
                            </p>
                        </div>
                    </div>
                    <Link
                        href="/trader/wallet"
                        className="h-[58px] px-4 inline-flex items-center gap-2 rounded-2xl border border-neutral-200 bg-white text-sm font-bold text-green-950 hover:border-[#1B6B3A] hover:text-[#1B6B3A] transition-colors"
                    >
                        Top Up
                        <ArrowRight size={16} />
                    </Link>
                </div>
            </header>

            {toast && (
                <div className="mb-6 flex items-center gap-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl px-4 py-3.5 text-sm font-semibold">
                    <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                    <span className="flex-1">{toast}</span>
                    <button
                        type="button"
                        onClick={() => setToast(null)}
                        className="p-1 rounded-lg hover:bg-emerald-100"
                        aria-label="Dismiss notification"
                    >
                        <X size={16} />
                    </button>
                </div>
            )}

            {/* Active Perks + Summary Strip */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                <div className="bg-white rounded-2xl border border-neutral-200 p-5 shadow-sm">
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                            Storefront Priority
                        </span>
                        <Crown
                            size={18}
                            className={storefrontLive ? 'text-[#D4891A]' : 'text-neutral-300'}
                        />
                    </div>
                    <p className="text-lg font-black text-green-950">
                        {storefrontLive ? 'Active' : 'Standard Rank'}
                    </p>
                    <p className="text-xs text-neutral-500 mt-1">
                        {storefrontLive
                            ? `Until ${formatDateShort(payload?.storefront_priority_until || null)}`
                            : 'Appear first in browse & search'}
                    </p>
                </div>

                <div className="bg-white rounded-2xl border border-neutral-200 p-5 shadow-sm">
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                            Verified Trust Badge
                        </span>
                        <BadgeCheck
                            size={18}
                            className={verifiedLive ? 'text-[#1B6B3A]' : 'text-neutral-300'}
                        />
                    </div>
                    <p className="text-lg font-black text-green-950">
                        {verifiedLive ? 'Active' : 'Not Activated'}
                    </p>
                    <p className="text-xs text-neutral-500 mt-1">
                        {verifiedLive
                            ? `Until ${formatDateShort(payload?.verified_badge_until || null)}`
                            : 'Build instant buyer confidence'}
                    </p>
                </div>

                <div className="bg-white rounded-2xl border border-neutral-200 p-5 shadow-sm">
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                            Live Campaigns
                        </span>
                        <Megaphone size={18} className="text-[#1B6B3A]" />
                    </div>
                    <p className="font-mono text-2xl font-black text-green-950">
                        {activeStats.liveCount}
                    </p>
                    <p className="text-xs text-neutral-500 mt-1">
                        {campaigns.length} total run{campaigns.length === 1 ? '' : 's'}
                    </p>
                </div>

                <div className="bg-white rounded-2xl border border-neutral-200 p-5 shadow-sm">
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                            Ad Reach &amp; CTR
                        </span>
                        <MousePointerClick size={18} className="text-[#D4891A]" />
                    </div>
                    <p className="font-mono text-2xl font-black text-green-950">
                        {activeStats.impressions.toLocaleString()}
                    </p>
                    <p className="text-xs text-neutral-500 mt-1">
                        {activeStats.clicks.toLocaleString()} clicks · {activeStats.ctr}% CTR
                    </p>
                </div>
            </section>

            {/* Filter Tabs */}
            <section className="mb-10">
                <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-5 no-scrollbar">
                    {PLAN_FILTERS.map((item) => {
                        const active = filter === item.id;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => setFilter(item.id)}
                                className={cn(
                                    'shrink-0 h-11 px-4 rounded-xl text-sm font-bold border transition-colors',
                                    active
                                        ? 'bg-[#1B6B3A] text-white border-[#1B6B3A] shadow-sm'
                                        : 'bg-white text-neutral-700 border-neutral-200 hover:border-[#1B6B3A]/40'
                                )}
                            >
                                {item.label}
                            </button>
                        );
                    })}
                </div>

                {plansLoading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                        {[1, 2, 3].map((n) => (
                            <div
                                key={n}
                                className="h-60 rounded-2xl bg-white border border-neutral-200 animate-pulse"
                            />
                        ))}
                    </div>
                ) : filteredPlans.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-neutral-200 p-10 text-center">
                        <p className="font-bold text-green-950">No active plans in this category</p>
                        <p className="text-sm text-neutral-500 mt-1">
                            Market administrators can enable or add new packages at any time.
                        </p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                        {filteredPlans.map((plan) => {
                            const Icon = getPlanIcon(plan.type);
                            const isFeatured = !!plan.is_popular;
                            return (
                                <div
                                    key={plan.id}
                                    className={cn(
                                        'flex flex-col bg-white rounded-2xl border p-6 shadow-sm transition-shadow hover:shadow-md',
                                        isFeatured ? 'border-[#F5A623]' : 'border-neutral-200'
                                    )}
                                >
                                    <div className="flex items-start justify-between gap-3 mb-4">
                                        <div
                                            className={cn(
                                                'w-12 h-12 rounded-2xl flex items-center justify-center shrink-0',
                                                isFeatured
                                                    ? 'bg-amber-50 text-[#D4891A]'
                                                    : 'bg-emerald-50 text-[#1B6B3A]'
                                            )}
                                        >
                                            <Icon size={22} />
                                        </div>
                                        <div className="flex flex-col items-end gap-1">
                                            <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                                                {PLAN_TYPE_LABELS[plan.type]}
                                            </span>
                                            {isFeatured && (
                                                <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md">
                                                    Popular
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <h3 className="text-lg font-black text-green-950 tracking-tight">
                                        {plan.name}
                                    </h3>
                                    <p className="text-sm text-neutral-600 mt-1.5 leading-relaxed flex-1">
                                        {plan.description}
                                    </p>

                                    <div className="mt-5 pt-4 border-t border-neutral-100 flex items-end justify-between gap-3">
                                        <div>
                                            <div className="flex items-baseline gap-1 font-mono">
                                                <span className="text-xs font-bold text-[#1B6B3A]">KES</span>
                                                <span className="text-2xl font-black text-green-950">
                                                    {Number(plan.price_kes).toLocaleString()}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-500 mt-0.5">
                                                <Clock size={12} />
                                                <span>{formatDurationLabel(plan.duration_hours)}</span>
                                                {plan.quota_units ? (
                                                    <span>· {plan.quota_units} SMS</span>
                                                ) : null}
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => openCheckout(plan)}
                                            className={cn(
                                                'h-12 px-5 rounded-xl text-sm font-bold transition-colors shrink-0',
                                                isFeatured
                                                    ? 'bg-[#F5A623] hover:bg-[#D4891A] text-green-950'
                                                    : 'bg-[#1B6B3A] hover:bg-[#2D9653] text-white'
                                            )}
                                        >
                                            Launch
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>

            {/* My Campaigns */}
            <section className="bg-white rounded-2xl border border-neutral-200 shadow-sm overflow-hidden">
                <div className="p-5 sm:p-6 border-b border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                        <h2 className="text-lg font-black text-green-950">My Campaigns</h2>
                        <p className="text-xs text-neutral-500 mt-0.5">
                            Live reach, clicks, and billing history for every promotion you have launched.
                        </p>
                    </div>
                </div>

                {promosLoading ? (
                    <div className="p-10 flex items-center justify-center text-neutral-500 gap-2">
                        <Loader2 size={20} className="animate-spin text-[#1B6B3A]" />
                        <span className="text-sm font-semibold">Loading campaigns...</span>
                    </div>
                ) : campaigns.length === 0 ? (
                    <div className="p-10 text-center">
                        <Sparkles size={32} className="mx-auto text-neutral-300 mb-3" />
                        <p className="font-bold text-green-950">No promotions launched yet</p>
                        <p className="text-sm text-neutral-500 mt-1">
                            Pick a package above to promote a fast-selling item or boost your entire stall.
                        </p>
                    </div>
                ) : (
                    <>
                        {/* Desktop Table */}
                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-neutral-50 text-[11px] uppercase tracking-wider text-neutral-500 font-bold border-b border-neutral-100">
                                    <tr>
                                        <th className="px-6 py-3.5">Campaign</th>
                                        <th className="px-4 py-3.5">Type</th>
                                        <th className="px-4 py-3.5">Status</th>
                                        <th className="px-4 py-3.5">Window</th>
                                        <th className="px-4 py-3.5 text-right">Views</th>
                                        <th className="px-4 py-3.5 text-right">Clicks</th>
                                        <th className="px-4 py-3.5 text-right">CTR</th>
                                        <th className="px-6 py-3.5 text-right">Paid</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-neutral-100">
                                    {campaigns.map((c) => (
                                        <tr key={c.id} className="hover:bg-neutral-50/60">
                                            <td className="px-6 py-4">
                                                <p className="font-bold text-green-950">{c.title}</p>
                                                <p className="text-xs text-neutral-500">{c.plan_name}</p>
                                            </td>
                                            <td className="px-4 py-4 text-xs font-semibold text-neutral-700">
                                                {PLAN_TYPE_LABELS[c.plan_type]}
                                            </td>
                                            <td className="px-4 py-4">
                                                <span
                                                    className={cn(
                                                        'inline-flex px-2.5 py-1 rounded-lg border text-[11px] font-bold capitalize',
                                                        statusPillClass(c.status)
                                                    )}
                                                >
                                                    {c.status.replace('_', ' ')}
                                                </span>
                                            </td>
                                            <td className="px-4 py-4 text-xs text-neutral-600">
                                                {c.status === 'active'
                                                    ? formatTimeRemaining(c.ends_at)
                                                    : formatDateShort(c.ends_at)}
                                            </td>
                                            <td className="px-4 py-4 text-right font-mono font-semibold text-neutral-800">
                                                {Number(c.impressions || 0).toLocaleString()}
                                            </td>
                                            <td className="px-4 py-4 text-right font-mono font-semibold text-neutral-800">
                                                {Number(c.clicks || 0).toLocaleString()}
                                            </td>
                                            <td className="px-4 py-4 text-right font-mono font-semibold text-[#1B6B3A]">
                                                {computeCtr(c.impressions, c.clicks)}%
                                            </td>
                                            <td className="px-6 py-4 text-right font-mono font-bold text-green-950">
                                                KES {Number(c.amount_paid_kes || 0).toLocaleString()}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* Mobile Card List */}
                        <div className="md:hidden divide-y divide-neutral-100">
                            {campaigns.map((c) => (
                                <div key={c.id} className="p-4 space-y-2.5">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="font-bold text-green-950 text-sm truncate">{c.title}</p>
                                            <p className="text-xs text-neutral-500">
                                                {PLAN_TYPE_LABELS[c.plan_type]} · {c.plan_name}
                                            </p>
                                        </div>
                                        <span
                                            className={cn(
                                                'shrink-0 px-2.5 py-1 rounded-lg border text-[11px] font-bold capitalize',
                                                statusPillClass(c.status)
                                            )}
                                        >
                                            {c.status.replace('_', ' ')}
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-600">
                                        <span className="inline-flex items-center gap-1 font-mono">
                                            <Eye size={13} /> {Number(c.impressions || 0).toLocaleString()}
                                        </span>
                                        <span className="inline-flex items-center gap-1 font-mono">
                                            <MousePointerClick size={13} /> {Number(c.clicks || 0).toLocaleString()}
                                        </span>
                                        <span className="font-mono font-semibold text-[#1B6B3A]">
                                            {computeCtr(c.impressions, c.clicks)}% CTR
                                        </span>
                                        <span className="ml-auto font-mono font-bold text-green-950">
                                            KES {Number(c.amount_paid_kes || 0).toLocaleString()}
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-neutral-500">
                                        {c.status === 'active'
                                            ? formatTimeRemaining(c.ends_at)
                                            : `Ended ${formatDateShort(c.ends_at)}`}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </section>

            {/* Checkout Modal / Mobile Bottom Sheet */}
            {selectedPlan && (
                <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="checkout-title"
                        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-neutral-200 max-h-[90vh] overflow-y-auto"
                    >
                        <div className="p-6 border-b border-neutral-100 flex items-start justify-between gap-4 sticky top-0 bg-white">
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-widest text-[#1B6B3A]">
                                    {PLAN_TYPE_LABELS[selectedPlan.type]}
                                </p>
                                <h2 id="checkout-title" className="text-xl font-black text-green-950 mt-0.5">
                                    {selectedPlan.name}
                                </h2>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedPlan(null)}
                                className="w-11 h-11 rounded-xl bg-neutral-100 text-neutral-600 flex items-center justify-center hover:bg-neutral-200"
                                aria-label="Close checkout"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="p-6 space-y-5">
                            {checkoutError && (
                                <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
                                    <AlertCircle size={18} className="shrink-0 mt-0.5" />
                                    <span>{checkoutError}</span>
                                </div>
                            )}

                            {/* Server-verified summary */}
                            <div className="rounded-2xl bg-[#FAFAF8] border border-neutral-200 p-4 flex items-center justify-between gap-4">
                                <div>
                                    <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                                        Official Plan Fee
                                    </p>
                                    <p className="font-mono text-2xl font-black text-green-950">
                                        KES {Number(selectedPlan.price_kes).toLocaleString()}
                                    </p>
                                </div>
                                <div className="text-right">
                                    <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                                        Duration
                                    </p>
                                    <p className="text-sm font-black text-[#1B6B3A]">
                                        {formatDurationLabel(selectedPlan.duration_hours)}
                                    </p>
                                </div>
                            </div>

                            {/* Product selector */}
                            {needsProduct && (
                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="promo-product"
                                        className="block text-xs font-bold uppercase tracking-wider text-neutral-600"
                                    >
                                        Select Product to Promote
                                    </label>
                                    {products.length === 0 ? (
                                        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
                                            Add a product first before launching a product ad.{' '}
                                            <Link href="/trader/products" className="underline font-bold">
                                                Go to Products
                                            </Link>
                                        </p>
                                    ) : (
                                        <select
                                            id="promo-product"
                                            value={selectedProductId}
                                            onChange={(e) => setSelectedProductId(e.target.value)}
                                            className="w-full h-12 px-3.5 rounded-xl border border-neutral-300 bg-white text-base text-green-950 font-medium focus:outline-none focus:border-[#1B6B3A]"
                                        >
                                            {products.map((p) => (
                                                <option key={p.id} value={p.id}>
                                                    {p.name} — KES {Number(p.active_price ?? p.price).toLocaleString()}/{p.unit}
                                                </option>
                                            ))}
                                        </select>
                                    )}
                                </div>
                            )}

                            {/* Category selector for category spotlight */}
                            {selectedPlan.type === 'category_spotlight' && (
                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="promo-category"
                                        className="block text-xs font-bold uppercase tracking-wider text-neutral-600"
                                    >
                                        Spotlight Category
                                    </label>
                                    <select
                                        id="promo-category"
                                        value={selectedCategoryId}
                                        onChange={(e) => setSelectedCategoryId(e.target.value)}
                                        className="w-full h-12 px-3.5 rounded-xl border border-neutral-300 bg-white text-base text-green-950 font-medium focus:outline-none focus:border-[#1B6B3A]"
                                    >
                                        {categories.map((cat) => (
                                            <option key={cat.id} value={cat.id}>
                                                {cat.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            {/* Short tagline */}
                            <div className="space-y-1.5">
                                <label
                                    htmlFor="promo-tagline"
                                    className="block text-xs font-bold uppercase tracking-wider text-neutral-600"
                                >
                                    Short Callout (Optional)
                                </label>
                                <input
                                    id="promo-tagline"
                                    type="text"
                                    maxLength={90}
                                    value={tagline}
                                    onChange={(e) => setTagline(e.target.value)}
                                    placeholder="e.g. Fresh harvest today — limited crates!"
                                    className="w-full h-12 px-3.5 rounded-xl border border-neutral-300 bg-white text-base text-green-950 placeholder:text-neutral-400 focus:outline-none focus:border-[#1B6B3A]"
                                />
                            </div>

                            {/* Payment method */}
                            <div className="space-y-2">
                                <span className="block text-xs font-bold uppercase tracking-wider text-neutral-600">
                                    Payment Method
                                </span>
                                <div className="grid grid-cols-2 gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setPaymentMethod('mpesa')}
                                        className={cn(
                                            'h-14 rounded-xl border-2 px-3 flex items-center justify-center gap-2 text-sm font-bold transition-colors',
                                            paymentMethod === 'mpesa'
                                                ? 'border-[#1B6B3A] bg-emerald-50 text-[#1B6B3A]'
                                                : 'border-neutral-200 bg-white text-neutral-700'
                                        )}
                                    >
                                        <Phone size={16} />
                                        M-Pesa STK
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setPaymentMethod('wallet')}
                                        className={cn(
                                            'h-14 rounded-xl border-2 px-3 flex flex-col items-center justify-center text-sm font-bold transition-colors',
                                            paymentMethod === 'wallet'
                                                ? 'border-[#1B6B3A] bg-emerald-50 text-[#1B6B3A]'
                                                : 'border-neutral-200 bg-white text-neutral-700'
                                        )}
                                    >
                                        <span className="inline-flex items-center gap-1.5">
                                            <Wallet size={15} /> Wallet
                                        </span>
                                        <span className="text-[11px] font-mono font-semibold text-neutral-500">
                                            KES {walletBalance.toLocaleString()}
                                        </span>
                                    </button>
                                </div>
                            </div>

                            {paymentMethod === 'mpesa' ? (
                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="promo-mpesa"
                                        className="block text-xs font-bold uppercase tracking-wider text-neutral-600"
                                    >
                                        M-Pesa Phone Number
                                    </label>
                                    <input
                                        id="promo-mpesa"
                                        type="tel"
                                        value={phone}
                                        onChange={(e) => setPhone(e.target.value)}
                                        placeholder="0712345678"
                                        className="w-full h-12 px-3.5 rounded-xl border border-neutral-300 bg-white text-base font-mono text-green-950 focus:outline-none focus:border-[#1B6B3A]"
                                    />
                                    <p className="text-xs text-neutral-500">
                                        You will receive an M-Pesa prompt for KES{' '}
                                        {Number(selectedPlan.price_kes).toLocaleString()} on your phone.
                                    </p>
                                </div>
                            ) : insufficientWallet ? (
                                <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                                    Insufficient wallet balance. Switch to M-Pesa STK Push or{' '}
                                    <Link href="/trader/wallet" className="underline font-bold">
                                        top up your wallet
                                    </Link>
                                    .
                                </p>
                            ) : null}

                            <p className="flex items-center gap-2 text-xs text-neutral-500">
                                <ShieldCheck size={14} className="text-[#1B6B3A] shrink-0" />
                                The final charge is verified by Soko Mtaa when your promotion starts.
                            </p>

                            <button
                                type="button"
                                disabled={
                                    purchaseMutation.isPending ||
                                    (needsProduct && products.length === 0) ||
                                    insufficientWallet
                                }
                                onClick={() => purchaseMutation.mutate()}
                                className="w-full h-14 rounded-2xl bg-[#1B6B3A] hover:bg-[#2D9653] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-base flex items-center justify-center gap-2 transition-colors"
                            >
                                {purchaseMutation.isPending ? (
                                    <>
                                        <Loader2 size={18} className="animate-spin" />
                                        Activating...
                                    </>
                                ) : (
                                    <>
                                        Confirm &amp; Pay KES{' '}
                                        {Number(selectedPlan.price_kes).toLocaleString()}
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function TraderPromotionsPage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen bg-[#FAFAF8] flex items-center justify-center">
                    <Loader2 size={32} className="animate-spin text-[#1B6B3A]" />
                </div>
            }
        >
            <TraderPromotionsContent />
        </Suspense>
    );
}
