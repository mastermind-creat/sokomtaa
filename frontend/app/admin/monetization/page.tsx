'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    AlertCircle,
    ArrowUpRight,
    CheckCircle2,
    Clock,
    Coins,
    Edit3,
    Eye,
    History,
    Loader2,
    Megaphone,
    MousePointerClick,
    PauseCircle,
    PlayCircle,
    Plus,
    Trash2,
    TrendingUp,
    X,
    XCircle,
} from 'lucide-react';
import api from '@/lib/api';
import {
    CampaignStatus,
    MonetizationAuditLog,
    MonetizationCampaign,
    MonetizationPlan,
    MonetizationPlanType,
    PLAN_TYPE_LABELS,
    computeCtr,
    formatDurationLabel,
} from '@/lib/monetizationEngine';
import { ApiResponse } from '@/types';
import { cn } from '@/lib/utils';

interface AdminCampaign extends MonetizationCampaign {
    trader_name?: string;
    product_name?: string | null;
}

interface AdminMonetizationSummary {
    total_revenue_kes: number;
    promotions_revenue_kes: number;
    service_fee_revenue_kes: number;
    active_campaigns: number;
    total_impressions: number;
    total_clicks: number;
    revenue_by_type: Record<string, number>;
}

interface AdminMonetizationPayload {
    plans: MonetizationPlan[];
    campaigns: AdminCampaign[];
    audit_logs: MonetizationAuditLog[];
    summary: AdminMonetizationSummary;
}

type TabId = 'plans' | 'campaigns' | 'audit';

interface PlanFormState {
    id?: number;
    name: string;
    type: MonetizationPlanType;
    description: string;
    price_kes: string;
    duration_hours: string;
    quota_units: string;
    is_active: boolean;
    is_popular: boolean;
}

const EMPTY_PLAN_FORM: PlanFormState = {
    name: '',
    type: 'product_ad',
    description: '',
    price_kes: '50',
    duration_hours: '24',
    quota_units: '',
    is_active: true,
    is_popular: false,
};

function getErrMsg(err: unknown): string {
    if (!err) return 'Request failed. Please try again.';
    if (typeof err === 'string') return err;
    const obj = err as { message?: string; response?: { data?: { message?: string } } };
    return obj.message || obj.response?.data?.message || 'Request failed. Please try again.';
}

function formatDateTime(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-KE', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function statusClass(status: CampaignStatus): string {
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

export default function AdminMonetizationPage() {
    const queryClient = useQueryClient();
    const [tab, setTab] = useState<TabId>('plans');
    const [formOpen, setFormOpen] = useState(false);
    const [form, setForm] = useState<PlanFormState>(EMPTY_PLAN_FORM);
    const [formError, setFormError] = useState<string | null>(null);
    const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
    const [confirmDeletePlan, setConfirmDeletePlan] = useState<MonetizationPlan | null>(null);

    const notify = (text: string, kind: 'ok' | 'err' = 'ok') => {
        setToast({ kind, text });
        setTimeout(() => setToast(null), 5000);
    };

    const { data: res, isLoading, isError } = useQuery<ApiResponse<AdminMonetizationPayload>>({
        queryKey: ['admin-monetization'],
        queryFn: () => api.get('/admin/monetization'),
    });

    const data = res?.data;
    const plans = data?.plans || [];
    const campaigns = data?.campaigns || [];
    const auditLogs = data?.audit_logs || [];
    const summary = data?.summary;

    const revenueBars = useMemo(() => {
        const byType = summary?.revenue_by_type || {};
        const items = [
            { key: 'product_ad', label: 'In-App Product Ads', amount: Number(byType.product_ad || 0), color: 'bg-[#1B6B3A]' },
            { key: 'storefront_priority', label: 'Storefront Priority', amount: Number(byType.storefront_priority || 0), color: 'bg-[#F5A623]' },
            { key: 'verified_badge', label: 'Verified Trust Badges', amount: Number(byType.verified_badge || 0), color: 'bg-emerald-600' },
            { key: 'sms_blast', label: 'Flash Deal SMS Blasts', amount: Number(byType.sms_blast || 0), color: 'bg-sky-600' },
            { key: 'category_spotlight', label: 'Category Spotlights', amount: Number(byType.category_spotlight || 0), color: 'bg-amber-600' },
            { key: 'service_fees', label: 'Buyer Service Fees', amount: Number(summary?.service_fee_revenue_kes || 0), color: 'bg-green-950' },
        ];
        const max = Math.max(1, ...items.map((i) => i.amount));
        return items.map((i) => ({ ...i, pct: Math.round((i.amount / max) * 100) }));
    }, [summary]);

    const savePlanMutation = useMutation({
        mutationFn: async () => {
            const name = form.name.trim();
            const price = Number(form.price_kes);
            const duration = Number(form.duration_hours);
            if (name.length < 3) throw new Error('Plan name must be at least 3 characters.');
            if (!Number.isFinite(price) || price <= 0 || price > 100000) {
                throw new Error('Price must be between KES 1 and KES 100,000.');
            }
            if (!Number.isFinite(duration) || duration < 1 || duration > 8760) {
                throw new Error('Duration must be between 1 and 8,760 hours.');
            }
            const payload = {
                name,
                type: form.type,
                description: form.description.trim(),
                price_kes: price,
                duration_hours: Math.round(duration),
                quota_units: form.quota_units.trim() ? Number(form.quota_units) : null,
                is_active: form.is_active,
                is_popular: form.is_popular,
            };
            if (form.id) {
                return api.put(`/admin/monetization/plans/${form.id}`, payload);
            }
            return api.post('/admin/monetization/plans', payload);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['admin-monetization'] });
            queryClient.invalidateQueries({ queryKey: ['monetization-plans'] });
            setFormOpen(false);
            setForm(EMPTY_PLAN_FORM);
            notify(form.id ? 'Pricing plan updated and logged.' : 'New pricing plan created.');
        },
        onError: (err) => setFormError(getErrMsg(err)),
    });

    const deletePlanMutation = useMutation({
        mutationFn: (id: number) => api.delete(`/admin/monetization/plans/${id}`),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['admin-monetization'] });
            queryClient.invalidateQueries({ queryKey: ['monetization-plans'] });
            setConfirmDeletePlan(null);
            notify('Pricing plan removed and recorded in audit log.');
        },
        onError: (err) => notify(getErrMsg(err), 'err'),
    });

    const campaignStatusMutation = useMutation({
        mutationFn: ({ id, status }: { id: number; status: CampaignStatus }) =>
            api.patch(`/admin/monetization/campaigns/${id}/status`, { status }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['admin-monetization'] });
            queryClient.invalidateQueries({ queryKey: ['public-sponsored-ads'] });
            queryClient.invalidateQueries({ queryKey: ['recommendations'] });
            notify('Campaign status updated.');
        },
        onError: (err) => notify(getErrMsg(err), 'err'),
    });

    const openCreateModal = () => {
        setFormError(null);
        setForm(EMPTY_PLAN_FORM);
        setFormOpen(true);
    };

    const openEditModal = (plan: MonetizationPlan) => {
        setFormError(null);
        setForm({
            id: plan.id,
            name: plan.name,
            type: plan.type,
            description: plan.description,
            price_kes: String(plan.price_kes),
            duration_hours: String(plan.duration_hours),
            quota_units: plan.quota_units != null ? String(plan.quota_units) : '',
            is_active: plan.is_active,
            is_popular: !!plan.is_popular,
        });
        setFormOpen(true);
    };

    return (
        <div className="min-h-screen bg-[#FAFAF8] pb-24 px-4 sm:px-6 lg:px-10 pt-6 max-w-[1440px] mx-auto">
            {/* Header */}
            <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-8">
                <div>
                    <p className="text-[11px] font-black uppercase tracking-[0.18em] text-[#1B6B3A] mb-2">
                        Platform Revenue
                    </p>
                    <h1 className="text-3xl sm:text-4xl font-black text-green-950 tracking-tight">
                        Monetization &amp; Ads
                    </h1>
                    <p className="text-sm sm:text-base text-neutral-600 mt-1.5 max-w-2xl">
                        Control pricing and duration for in-app product ads, storefront priority passes, verified badges,
                        SMS flash deal blasts, and category spotlights. Every change is audit-logged.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <Link
                        href="/admin/settings"
                        className="h-12 px-4 inline-flex items-center gap-2 rounded-xl border border-neutral-200 bg-white text-sm font-bold text-green-950 hover:border-[#1B6B3A] transition-colors"
                    >
                        Service Fee Rules
                        <ArrowUpRight size={16} />
                    </Link>
                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="h-12 px-5 inline-flex items-center gap-2 rounded-xl bg-[#1B6B3A] hover:bg-[#2D9653] text-white text-sm font-bold shadow-sm transition-colors"
                    >
                        <Plus size={18} />
                        New Plan
                    </button>
                </div>
            </header>

            {toast && (
                <div
                    className={cn(
                        'mb-6 flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold border',
                        toast.kind === 'ok'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-rose-50 border-rose-200 text-rose-800'
                    )}
                >
                    {toast.kind === 'ok' ? (
                        <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                    ) : (
                        <AlertCircle size={18} className="text-rose-600 shrink-0" />
                    )}
                    <span className="flex-1">{toast.text}</span>
                    <button
                        type="button"
                        onClick={() => setToast(null)}
                        className="p-1 rounded-lg hover:bg-black/5"
                        aria-label="Dismiss message"
                    >
                        <X size={16} />
                    </button>
                </div>
            )}

            {isLoading ? (
                <div className="py-24 flex flex-col items-center justify-center gap-3 text-neutral-500">
                    <Loader2 size={32} className="animate-spin text-[#1B6B3A]" />
                    <p className="text-sm font-semibold">Loading revenue metrics...</p>
                </div>
            ) : isError ? (
                <div className="bg-white rounded-2xl border border-rose-200 p-10 text-center">
                    <AlertCircle size={32} className="mx-auto text-rose-500 mb-3" />
                    <p className="font-bold text-green-950">Unable to load monetization data</p>
                    <p className="text-sm text-neutral-500 mt-1">
                        Confirm you are signed in with an administrator account and refresh.
                    </p>
                </div>
            ) : (
                <>
                    {/* KPI Summary */}
                    <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                        <div className="bg-white rounded-2xl border border-neutral-200 p-5 shadow-sm">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                                    Total Revenue
                                </span>
                                <Coins size={18} className="text-[#1B6B3A]" />
                            </div>
                            <p className="font-mono text-2xl font-black text-green-950">
                                KES {Number(summary?.total_revenue_kes || 0).toLocaleString()}
                            </p>
                            <p className="text-xs text-neutral-500 mt-1">Promotions + buyer service fees</p>
                        </div>

                        <div className="bg-white rounded-2xl border border-neutral-200 p-5 shadow-sm">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                                    Promotions Revenue
                                </span>
                                <TrendingUp size={18} className="text-[#D4891A]" />
                            </div>
                            <p className="font-mono text-2xl font-black text-green-950">
                                KES {Number(summary?.promotions_revenue_kes || 0).toLocaleString()}
                            </p>
                            <p className="text-xs text-neutral-500 mt-1">
                                Buyer fees: KES {Number(summary?.service_fee_revenue_kes || 0).toLocaleString()}
                            </p>
                        </div>

                        <div className="bg-white rounded-2xl border border-neutral-200 p-5 shadow-sm">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                                    Active Campaigns
                                </span>
                                <Megaphone size={18} className="text-[#1B6B3A]" />
                            </div>
                            <p className="font-mono text-2xl font-black text-green-950">
                                {summary?.active_campaigns || 0}
                            </p>
                            <p className="text-xs text-neutral-500 mt-1">
                                {campaigns.length} total campaign{campaigns.length === 1 ? '' : 's'}
                            </p>
                        </div>

                        <div className="bg-white rounded-2xl border border-neutral-200 p-5 shadow-sm">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                                    Ad Engagement
                                </span>
                                <MousePointerClick size={18} className="text-[#D4891A]" />
                            </div>
                            <p className="font-mono text-2xl font-black text-green-950">
                                {Number(summary?.total_impressions || 0).toLocaleString()}
                            </p>
                            <p className="text-xs text-neutral-500 mt-1">
                                {Number(summary?.total_clicks || 0).toLocaleString()} clicks ·{' '}
                                {computeCtr(summary?.total_impressions || 0, summary?.total_clicks || 0)}% CTR
                            </p>
                        </div>
                    </section>

                    {/* Revenue Breakdown */}
                    <section className="bg-white rounded-2xl border border-neutral-200 p-6 shadow-sm mb-8">
                        <h2 className="text-sm font-black uppercase tracking-wider text-neutral-500 mb-4">
                            Revenue by Stream
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
                            {revenueBars.map((bar) => (
                                <div key={bar.key} className="space-y-1.5">
                                    <div className="flex items-center justify-between text-xs font-bold">
                                        <span className="text-green-950">{bar.label}</span>
                                        <span className="font-mono text-neutral-700">
                                            KES {bar.amount.toLocaleString()}
                                        </span>
                                    </div>
                                    <div className="h-2.5 rounded-full bg-neutral-100 overflow-hidden">
                                        <div
                                            className={cn('h-full rounded-full transition-all', bar.color)}
                                            style={{ width: `${bar.amount > 0 ? Math.max(4, bar.pct) : 0}%` }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* Tabs */}
                    <div className="flex items-center gap-2 mb-5 overflow-x-auto pb-1 no-scrollbar">
                        {[
                            { id: 'plans' as TabId, label: `Pricing & Plans (${plans.length})` },
                            { id: 'campaigns' as TabId, label: `Live Campaigns (${campaigns.length})` },
                            { id: 'audit' as TabId, label: `Audit Log (${auditLogs.length})` },
                        ].map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => setTab(item.id)}
                                className={cn(
                                    'shrink-0 h-11 px-4 rounded-xl text-sm font-bold border transition-colors',
                                    tab === item.id
                                        ? 'bg-green-950 text-white border-green-950'
                                        : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400'
                                )}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>

                    {/* Plans Tab */}
                    {tab === 'plans' && (
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                            {plans.map((plan) => (
                                <div
                                    key={plan.id}
                                    className={cn(
                                        'flex flex-col bg-white rounded-2xl border p-5 shadow-sm',
                                        plan.is_active ? 'border-neutral-200' : 'border-neutral-200 opacity-70'
                                    )}
                                >
                                    <div className="flex items-start justify-between gap-2 mb-3">
                                        <div>
                                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#1B6B3A]">
                                                {PLAN_TYPE_LABELS[plan.type]}
                                            </span>
                                            <h3 className="text-lg font-black text-green-950 mt-0.5">
                                                {plan.name}
                                            </h3>
                                        </div>
                                        <span
                                            className={cn(
                                                'shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold border',
                                                plan.is_active
                                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                    : 'bg-neutral-100 text-neutral-600 border-neutral-200'
                                            )}
                                        >
                                            {plan.is_active ? 'Active' : 'Hidden'}
                                        </span>
                                    </div>

                                    <p className="text-sm text-neutral-600 flex-1">{plan.description}</p>

                                    <div className="mt-4 pt-4 border-t border-neutral-100 flex items-center justify-between gap-3">
                                        <div>
                                            <p className="font-mono text-xl font-black text-green-950">
                                                KES {Number(plan.price_kes).toLocaleString()}
                                            </p>
                                            <p className="flex items-center gap-1 text-xs font-semibold text-neutral-500">
                                                <Clock size={12} />
                                                {formatDurationLabel(plan.duration_hours)}
                                                {plan.quota_units ? ` · ${plan.quota_units} SMS` : ''}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => openEditModal(plan)}
                                                className="h-10 px-3.5 rounded-xl border border-neutral-200 bg-white text-xs font-bold text-green-950 inline-flex items-center gap-1.5 hover:border-[#1B6B3A]"
                                            >
                                                <Edit3 size={14} /> Edit
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setConfirmDeletePlan(plan)}
                                                className="h-10 w-10 rounded-xl border border-rose-200 bg-rose-50 text-rose-600 inline-flex items-center justify-center hover:bg-rose-100"
                                                aria-label={`Delete ${plan.name}`}
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Campaigns Tab */}
                    {tab === 'campaigns' && (
                        <div className="bg-white rounded-2xl border border-neutral-200 shadow-sm overflow-hidden">
                            {campaigns.length === 0 ? (
                                <div className="p-12 text-center text-neutral-500 text-sm">
                                    No trader campaigns have been launched yet.
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-sm min-w-[780px]">
                                        <thead className="bg-neutral-50 text-[11px] uppercase tracking-wider text-neutral-500 font-bold border-b border-neutral-100">
                                            <tr>
                                                <th className="px-6 py-3.5 sticky left-0 bg-neutral-50">Campaign</th>
                                                <th className="px-4 py-3.5">Trader</th>
                                                <th className="px-4 py-3.5">Type</th>
                                                <th className="px-4 py-3.5">Status</th>
                                                <th className="px-4 py-3.5 text-right">Reach / Clicks</th>
                                                <th className="px-4 py-3.5 text-right">Paid</th>
                                                <th className="px-6 py-3.5 text-right">Moderation</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-neutral-100">
                                            {campaigns.map((c) => (
                                                <tr key={c.id} className="hover:bg-neutral-50/70">
                                                    <td className="px-6 py-4 sticky left-0 bg-white">
                                                        <p className="font-bold text-green-950">{c.title}</p>
                                                        <p className="text-xs text-neutral-500 font-mono">{c.payment_ref}</p>
                                                    </td>
                                                    <td className="px-4 py-4 font-medium text-neutral-800">
                                                        {c.trader_name || `Trader #${c.trader_id}`}
                                                    </td>
                                                    <td className="px-4 py-4 text-xs font-semibold text-neutral-600">
                                                        {PLAN_TYPE_LABELS[c.plan_type]}
                                                    </td>
                                                    <td className="px-4 py-4">
                                                        <span
                                                            className={cn(
                                                                'inline-flex px-2.5 py-1 rounded-lg border text-[11px] font-bold capitalize',
                                                                statusClass(c.status)
                                                            )}
                                                        >
                                                            {c.status.replace('_', ' ')}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-4 text-right font-mono text-xs text-neutral-700">
                                                        <span className="inline-flex items-center gap-1 mr-2">
                                                            <Eye size={12} /> {Number(c.impressions || 0).toLocaleString()}
                                                        </span>
                                                        <span className="font-bold text-[#1B6B3A]">
                                                            {Number(c.clicks || 0)} ({computeCtr(c.impressions, c.clicks)}%)
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-4 text-right font-mono font-bold text-green-950">
                                                        KES {Number(c.amount_paid_kes || 0).toLocaleString()}
                                                        <span className="block text-[10px] font-sans uppercase text-neutral-400">
                                                            {c.payment_method}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4 text-right">
                                                        <div className="inline-flex items-center gap-1.5">
                                                            {c.status === 'active' && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        campaignStatusMutation.mutate({
                                                                            id: c.id,
                                                                            status: 'paused',
                                                                        })
                                                                    }
                                                                    className="h-9 px-3 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-xs font-bold inline-flex items-center gap-1 hover:bg-amber-100"
                                                                >
                                                                    <PauseCircle size={13} /> Pause
                                                                </button>
                                                            )}
                                                            {c.status === 'paused' && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        campaignStatusMutation.mutate({
                                                                            id: c.id,
                                                                            status: 'active',
                                                                        })
                                                                    }
                                                                    className="h-9 px-3 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-bold inline-flex items-center gap-1 hover:bg-emerald-100"
                                                                >
                                                                    <PlayCircle size={13} /> Resume
                                                                </button>
                                                            )}
                                                            {c.status !== 'cancelled' && c.status !== 'expired' && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        campaignStatusMutation.mutate({
                                                                            id: c.id,
                                                                            status: 'cancelled',
                                                                        })
                                                                    }
                                                                    className="h-9 px-3 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold inline-flex items-center gap-1 hover:bg-rose-100"
                                                                >
                                                                    <XCircle size={13} /> Cancel
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Audit Log Tab */}
                    {tab === 'audit' && (
                        <div className="bg-white rounded-2xl border border-neutral-200 shadow-sm overflow-hidden">
                            {auditLogs.length === 0 ? (
                                <div className="p-12 text-center text-neutral-500 text-sm">
                                    No pricing or campaign changes recorded yet.
                                </div>
                            ) : (
                                <div className="divide-y divide-neutral-100">
                                    {auditLogs.map((log) => (
                                        <div key={log.id} className="p-5 flex flex-col sm:flex-row sm:items-center gap-3">
                                            <div className="w-10 h-10 rounded-xl bg-neutral-100 text-neutral-600 flex items-center justify-center shrink-0">
                                                <History size={18} />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm font-bold text-green-950">
                                                    {log.target_label}{' '}
                                                    <span className="font-normal text-neutral-500">
                                                        · {log.action.replace(/_/g, ' ')}
                                                    </span>
                                                </p>
                                                <p className="text-xs text-neutral-600 mt-0.5">
                                                    {log.old_value ? (
                                                        <>
                                                            <span className="line-through text-neutral-400">
                                                                {log.old_value}
                                                            </span>{' '}
                                                            →{' '}
                                                        </>
                                                    ) : null}
                                                    <span className="font-semibold text-green-950">{log.new_value}</span>
                                                </p>
                                            </div>
                                            <div className="text-xs text-neutral-500 sm:text-right shrink-0">
                                                <p className="font-semibold text-neutral-700">{log.admin_name}</p>
                                                <p>{formatDateTime(log.created_at)}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </>
            )}

            {/* Create / Edit Plan Modal */}
            {formOpen && (
                <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
                    <div
                        role="dialog"
                        aria-modal="true"
                        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-neutral-200 max-h-[90vh] overflow-y-auto"
                    >
                        <div className="p-6 border-b border-neutral-100 flex items-center justify-between sticky top-0 bg-white">
                            <h2 className="text-xl font-black text-green-950">
                                {form.id ? 'Edit Pricing Plan' : 'Create Pricing Plan'}
                            </h2>
                            <button
                                type="button"
                                onClick={() => setFormOpen(false)}
                                className="w-10 h-10 rounded-xl bg-neutral-100 text-neutral-600 flex items-center justify-center hover:bg-neutral-200"
                                aria-label="Close modal"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form
                            className="p-6 space-y-4"
                            onSubmit={(e) => {
                                e.preventDefault();
                                setFormError(null);
                                savePlanMutation.mutate();
                            }}
                        >
                            {formError && (
                                <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
                                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                                    <span>{formError}</span>
                                </div>
                            )}

                            <div>
                                <label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1">
                                    Plan Name
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={form.name}
                                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                                    placeholder="e.g. 24-Hour Sponsored Ad"
                                    className="w-full h-12 px-3.5 rounded-xl border border-neutral-300 text-base text-green-950 focus:outline-none focus:border-[#1B6B3A]"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1">
                                    Monetization Stream
                                </label>
                                <select
                                    value={form.type}
                                    onChange={(e) =>
                                        setForm({ ...form, type: e.target.value as MonetizationPlanType })
                                    }
                                    className="w-full h-12 px-3.5 rounded-xl border border-neutral-300 bg-white text-base text-green-950 focus:outline-none focus:border-[#1B6B3A]"
                                >
                                    {(Object.keys(PLAN_TYPE_LABELS) as MonetizationPlanType[]).map((key) => (
                                        <option key={key} value={key}>
                                            {PLAN_TYPE_LABELS[key]}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1">
                                        Price (KES)
                                    </label>
                                    <input
                                        type="number"
                                        min="1"
                                        step="1"
                                        required
                                        value={form.price_kes}
                                        onChange={(e) => setForm({ ...form, price_kes: e.target.value })}
                                        className="w-full h-12 px-3.5 rounded-xl border border-neutral-300 font-mono text-base text-green-950 focus:outline-none focus:border-[#1B6B3A]"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1">
                                        Duration (Hours)
                                    </label>
                                    <input
                                        type="number"
                                        min="1"
                                        step="1"
                                        required
                                        value={form.duration_hours}
                                        onChange={(e) => setForm({ ...form, duration_hours: e.target.value })}
                                        className="w-full h-12 px-3.5 rounded-xl border border-neutral-300 font-mono text-base text-green-950 focus:outline-none focus:border-[#1B6B3A]"
                                    />
                                </div>
                            </div>

                            {form.type === 'sms_blast' && (
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1">
                                        SMS Recipient Quota
                                    </label>
                                    <input
                                        type="number"
                                        min="1"
                                        max="50000"
                                        value={form.quota_units}
                                        onChange={(e) => setForm({ ...form, quota_units: e.target.value })}
                                        placeholder="e.g. 100"
                                        className="w-full h-12 px-3.5 rounded-xl border border-neutral-300 font-mono text-base text-green-950 focus:outline-none focus:border-[#1B6B3A]"
                                    />
                                </div>
                            )}

                            <div>
                                <label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1">
                                    Description
                                </label>
                                <textarea
                                    rows={3}
                                    value={form.description}
                                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                                    placeholder="Explain what traders get with this package."
                                    className="w-full p-3.5 rounded-xl border border-neutral-300 text-sm text-green-950 focus:outline-none focus:border-[#1B6B3A]"
                                />
                            </div>

                            <div className="flex items-center gap-6 pt-1">
                                <label className="inline-flex items-center gap-2 text-sm font-semibold text-green-950 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={form.is_active}
                                        onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                                        className="w-4 h-4 accent-[#1B6B3A]"
                                    />
                                    Visible to traders
                                </label>
                                <label className="inline-flex items-center gap-2 text-sm font-semibold text-green-950 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={form.is_popular}
                                        onChange={(e) => setForm({ ...form, is_popular: e.target.checked })}
                                        className="w-4 h-4 accent-[#F5A623]"
                                    />
                                    Highlight as popular
                                </label>
                            </div>

                            <div className="pt-3 flex items-center gap-3">
                                <button
                                    type="button"
                                    onClick={() => setFormOpen(false)}
                                    className="flex-1 h-12 rounded-xl border border-neutral-200 font-bold text-sm text-neutral-700 hover:bg-neutral-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={savePlanMutation.isPending}
                                    className="flex-1 h-12 rounded-xl bg-[#1B6B3A] hover:bg-[#2D9653] text-white font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
                                >
                                    {savePlanMutation.isPending && <Loader2 size={16} className="animate-spin" />}
                                    {form.id ? 'Save Changes' : 'Create Plan'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Delete confirmation modal */}
            {confirmDeletePlan && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
                    <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-neutral-200">
                        <h3 className="text-lg font-black text-green-950">Delete Pricing Plan?</h3>
                        <p className="text-sm text-neutral-600 mt-2">
                            Remove <strong>{confirmDeletePlan.name}</strong> from trader promotions? Existing paid
                            campaigns will continue until they expire.
                        </p>
                        <div className="mt-6 flex items-center gap-3">
                            <button
                                type="button"
                                onClick={() => setConfirmDeletePlan(null)}
                                className="flex-1 h-11 rounded-xl border border-neutral-200 text-sm font-bold text-neutral-700"
                            >
                                Keep Plan
                            </button>
                            <button
                                type="button"
                                disabled={deletePlanMutation.isPending}
                                onClick={() => deletePlanMutation.mutate(confirmDeletePlan.id)}
                                className="flex-1 h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold disabled:opacity-50"
                            >
                                {deletePlanMutation.isPending ? 'Removing...' : 'Delete'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
