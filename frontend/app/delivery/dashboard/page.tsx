'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/lib/api';
import { ApiResponse } from '@/types';
import {
    Bike,
    CheckCircle2,
    CheckSquare,
    Clock,
    DollarSign,
    MapPin,
    Navigation,
    Package,
    Phone,
    Power,
    Route,
    ShieldCheck,
    Square,
    Truck,
    Wallet,
    Zap,
    Loader2,
    ArrowRight,
} from 'lucide-react';
import Link from 'next/link';

type TabKey = 'board' | 'active' | 'earnings';

const DEST_PRESETS = [
    { label: 'Wakulima Market', lat: -1.2874, lng: 36.8358 },
    { label: 'Muthurwa', lat: -1.2925, lng: 36.8420 },
    { label: 'Ngara', lat: -1.2745, lng: 36.8265 },
    { label: 'South B', lat: -1.3095, lng: 36.8355 },
    { label: 'Kilimani', lat: -1.2921, lng: 36.7856 },
    { label: 'Kibera / Toi', lat: -1.3095, lng: 36.7845 },
];

export default function DeliveryDashboardPage() {
    const queryClient = useQueryClient();
    const [tab, setTab] = useState<TabKey>('board');
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [deliveryCodes, setDeliveryCodes] = useState<Record<number, string>>({});

    // "I'm heading to..." state
    const [showHeadingTo, setShowHeadingTo] = useState(false);
    const [curLat, setCurLat] = useState('-1.2874');
    const [curLng, setCurLng] = useState('36.8358');
    const [destLat, setDestLat] = useState('-1.2925');
    const [destLng, setDestLng] = useState('36.8420');
    const [headingMatches, setHeadingMatches] = useState<any[] | null>(null);
    const [detourLimitKm, setDetourLimitKm] = useState<number>(1);

    const { data: statsRes, isLoading: statsLoading } = useQuery<ApiResponse<any>>({
        queryKey: ['delivery-stats'],
        queryFn: () => api.get('/delivery/stats'),
        refetchInterval: 20000,
    });

    const { data: boardRes, isLoading: boardLoading } = useQuery<ApiResponse<any[]>>({
        queryKey: ['delivery-board'],
        queryFn: () => api.get('/delivery/orders'),
        refetchInterval: 15000,
    });

    const stats = statsRes?.data;
    const profile = stats?.profile;
    const activeOrders: any[] = stats?.active_orders || [];
    const suggestedStops: any[] = stats?.suggested_stops || [];
    const transactions: any[] = stats?.recent_transactions || [];
    const jobs: any[] = headingMatches !== null ? headingMatches : (boardRes?.data || []);

    const refreshAll = () => {
        queryClient.invalidateQueries({ queryKey: ['delivery-stats'] });
        queryClient.invalidateQueries({ queryKey: ['delivery-board'] });
    };

    const toggleAvailMutation = useMutation({
        mutationFn: () => api.post('/delivery/toggle-availability'),
        onSuccess: (res: any) => {
            toast.success(res?.message || 'Status updated');
            refreshAll();
        },
        onError: (err: any) => toast.error(err?.response?.data?.message || 'Failed to update status'),
    });

    const acceptSingleMutation = useMutation({
        mutationFn: (id: number) => api.post(`/delivery/orders/${id}/accept`),
        onSuccess: () => {
            toast.success('Job accepted! Exact address & phone are now visible in My Jobs.');
            setSelectedIds([]);
            setHeadingMatches(null);
            refreshAll();
            setTab('active');
        },
        onError: (err: any) => toast.error(err?.response?.data?.message || 'Could not accept job'),
    });

    const acceptBatchMutation = useMutation({
        mutationFn: (ids: number[]) => api.post('/delivery/orders/accept-batch', { order_ids: ids }),
        onSuccess: (res: any) => {
            toast.success(res?.message || 'Selected jobs accepted!');
            setSelectedIds([]);
            setHeadingMatches(null);
            refreshAll();
            setTab('active');
        },
        onError: (err: any) => toast.error(err?.response?.data?.message || 'Batch accept rejected'),
    });

    const headingToMutation = useMutation({
        mutationFn: () =>
            api.post('/delivery/heading-to', {
                current_lat: Number(curLat),
                current_lng: Number(curLng),
                dest_lat: Number(destLat),
                dest_lng: Number(destLng),
            }),
        onSuccess: (res: any) => {
            setDetourLimitKm(Number(res?.data?.detour_limit_km ?? 1));
            setHeadingMatches(res?.data?.jobs || []);
            toast.success(`Found ${res?.data?.jobs?.length || 0} matching Na Rider job(s) on your route.`);
        },
        onError: (err: any) => toast.error(err?.response?.data?.message || 'Could not filter route jobs'),
    });

    const pickupMutation = useMutation({
        mutationFn: (id: number) => api.post(`/delivery/orders/${id}/pickup`),
        onSuccess: () => {
            toast.success('Marked as collected!');
            refreshAll();
        },
        onError: (err: any) => toast.error(err?.response?.data?.message || 'Failed to mark collected'),
    });

    const arriveMutation = useMutation({
        mutationFn: (id: number) => api.post(`/delivery/orders/${id}/notify-arrival`),
        onSuccess: (res: any) => toast.success(res?.message || 'Customer notified!'),
        onError: (err: any) => toast.error(err?.response?.data?.message || 'Could not notify customer'),
    });

    const completeMutation = useMutation({
        mutationFn: ({ id, code }: { id: number; code: string }) =>
            api.post(`/delivery/orders/${id}/complete`, { pickup_code: code }),
        onSuccess: (res: any) => {
            toast.success(res?.message || 'Delivery completed and fee credited!');
            setDeliveryCodes({});
            refreshAll();
        },
        onError: (err: any) => toast.error(err?.response?.data?.message || 'Incorrect delivery code'),
    });

    const captureMyGps = () => {
        if (!navigator.geolocation) {
            toast.error('GPS not supported on this device.');
            return;
        }
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                setCurLat(pos.coords.latitude.toFixed(5));
                setCurLng(pos.coords.longitude.toFixed(5));
                toast.success('Current position captured.');
            },
            () => toast.error('Could not capture GPS. You can keep or edit coordinates manually.'),
            { enableHighAccuracy: true, timeout: 8000 }
        );
    };

    const toggleSelectJob = (id: number) => {
        setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    return (
        <div className="min-h-screen bg-[#FAFAF8] pb-24">
            <div className="max-w-3xl mx-auto px-4 py-5 space-y-5">
                {/* Rider Header + Flexible Online/Offline */}
                <div className="bg-green-950 text-white rounded-3xl p-5 space-y-4 shadow-lg">
                    <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] font-black uppercase tracking-widest bg-white/15 px-2.5 py-1 rounded-lg">
                                    {profile?.vehicle_type || 'rider'} • {stats?.range_km ?? 5} km range
                                </span>
                                {stats?.is_new_rider && (
                                    <span className="text-[10px] font-black uppercase tracking-widest bg-amber-400 text-green-950 px-2 py-1 rounded-lg">
                                        Cap KSh {stats?.new_rider_value_limit}
                                    </span>
                                )}
                            </div>
                            <h1 className="text-xl font-black tracking-tight">Rider Deck</h1>
                            <p className="text-xs text-white/75">
                                Flexible riding — go online or offline anytime. 100% of fee goes to you.
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={() => toggleAvailMutation.mutate()}
                            disabled={toggleAvailMutation.isPending}
                            className={`min-h-[48px] px-4 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2 shrink-0 transition-all ${
                                profile?.is_available
                                    ? 'bg-emerald-500 text-white shadow-md'
                                    : 'bg-white/15 text-white border border-white/25'
                            }`}
                        >
                            <Power size={16} />
                            {profile?.is_available ? 'Online' : 'Offline'}
                        </button>
                    </div>

                    {/* Load meter + KYC link */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10 text-xs">
                        <div className="flex items-center gap-2">
                            <Package size={15} className="text-amber-400" />
                            <span className="font-bold">
                                Load: {activeOrders.length} / {stats?.load_limit ?? 5} orders
                            </span>
                        </div>
                        <Link
                            href="/delivery/kyc"
                            className="min-h-[38px] px-3 bg-white/10 hover:bg-white/20 rounded-xl font-bold flex items-center gap-1.5 text-[11px]"
                        >
                            <ShieldCheck size={14} />
                            {profile?.verification_status === 'verified' ? 'KYC Verified' : 'Complete KYC'}
                        </Link>
                    </div>
                </div>

                {/* Mobile-friendly Tabs (48px tap targets) */}
                <div className="grid grid-cols-3 gap-2 bg-white p-1.5 rounded-2xl border border-gray-200">
                    {([
                        { key: 'board', label: `Jobs (${(boardRes?.data || []).length})`, icon: Truck },
                        { key: 'active', label: `My Jobs (${activeOrders.length})`, icon: Route },
                        { key: 'earnings', label: 'Earnings', icon: Wallet },
                    ] as const).map((t) => {
                        const Icon = t.icon;
                        const active = tab === t.key;
                        return (
                            <button
                                key={t.key}
                                type="button"
                                onClick={() => setTab(t.key)}
                                className={`min-h-[48px] rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all ${
                                    active ? 'bg-brand-600 text-white shadow-sm' : 'text-text-secondary'
                                }`}
                            >
                                <Icon size={15} />
                                {t.label}
                            </button>
                        );
                    })}
                </div>

                {/* TAB 1: JOB BOARD */}
                {tab === 'board' && (
                    <div className="space-y-4">
                        {/* "I'm heading to..." Route Matcher */}
                        <div className="bg-white rounded-3xl border border-gray-200 p-4 space-y-3">
                            <button
                                type="button"
                                onClick={() => setShowHeadingTo((v) => !v)}
                                className="w-full min-h-[44px] flex items-center justify-between text-left"
                            >
                                <div className="flex items-center gap-2.5">
                                    <Navigation size={18} className="text-brand-600" />
                                    <div>
                                        <p className="text-sm font-black text-green-950">I&apos;m heading to...</p>
                                        <p className="text-[11px] text-text-secondary">Find Na Rider orders adding ~{detourLimitKm} km detour or less</p>
                                    </div>
                                </div>
                                <span className="text-xs font-bold text-brand-700">{showHeadingTo ? 'Hide' : 'Open'}</span>
                            </button>

                            {showHeadingTo && (
                                <div className="space-y-3 pt-2 border-t border-gray-100">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[10px] font-black uppercase text-text-muted">Current Position</span>
                                        <button
                                            type="button"
                                            onClick={captureMyGps}
                                            className="min-h-[38px] px-3 bg-brand-50 text-brand-700 rounded-xl text-[11px] font-bold"
                                        >
                                            Use My GPS
                                        </button>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <input
                                            value={curLat}
                                            onChange={(e) => setCurLat(e.target.value)}
                                            placeholder="Current Lat"
                                            className="h-12 px-3 bg-neutral-50 border border-gray-200 rounded-xl font-mono text-xs"
                                        />
                                        <input
                                            value={curLng}
                                            onChange={(e) => setCurLng(e.target.value)}
                                            placeholder="Current Lng"
                                            className="h-12 px-3 bg-neutral-50 border border-gray-200 rounded-xl font-mono text-xs"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <span className="text-[10px] font-black uppercase text-text-muted">Destination Preset</span>
                                        <div className="flex flex-wrap gap-1.5">
                                            {DEST_PRESETS.map((p) => (
                                                <button
                                                    key={p.label}
                                                    type="button"
                                                    onClick={() => { setDestLat(String(p.lat)); setDestLng(String(p.lng)); }}
                                                    className="min-h-[36px] px-2.5 bg-neutral-100 rounded-lg text-[11px] font-bold text-green-950"
                                                >
                                                    {p.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2">
                                        <input
                                            value={destLat}
                                            onChange={(e) => setDestLat(e.target.value)}
                                            placeholder="Dest Lat"
                                            className="h-12 px-3 bg-neutral-50 border border-gray-200 rounded-xl font-mono text-xs"
                                        />
                                        <input
                                            value={destLng}
                                            onChange={(e) => setDestLng(e.target.value)}
                                            placeholder="Dest Lng"
                                            className="h-12 px-3 bg-neutral-50 border border-gray-200 rounded-xl font-mono text-xs"
                                        />
                                    </div>

                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() => headingToMutation.mutate()}
                                            disabled={headingToMutation.isPending}
                                            className="flex-1 min-h-[48px] bg-brand-600 text-white rounded-xl text-xs font-black uppercase tracking-wider"
                                        >
                                            {headingToMutation.isPending ? 'Searching...' : 'Match Jobs on Route'}
                                        </button>
                                        {headingMatches !== null && (
                                            <button
                                                type="button"
                                                onClick={() => setHeadingMatches(null)}
                                                className="min-h-[48px] px-4 bg-neutral-100 text-text-secondary rounded-xl text-xs font-bold"
                                            >
                                                Clear
                                            </button>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                        <p className="text-[11px] text-text-secondary px-1">
                            Privacy: Before accepting, only the general area and fee are shown. Exact location and customer phone unlock after acceptance.
                        </p>

                        {boardLoading ? (
                            <div className="py-12 flex justify-center"><Loader2 className="animate-spin text-brand-600" /></div>
                        ) : jobs.length === 0 ? (
                            <div className="bg-white rounded-3xl border border-dashed border-gray-200 p-10 text-center space-y-2">
                                <Bike className="mx-auto text-gray-300" size={40} />
                                <p className="text-sm font-black text-green-950">No jobs on the board right now</p>
                                <p className="text-xs text-text-secondary">Paid orders appear here as soon as traders mark them ready.</p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {jobs.map((job) => {
                                    const checked = selectedIds.includes(job.id);
                                    const isSasa = job.delivery_mode === 'sasa';
                                    return (
                                        <div key={job.id} className={`bg-white rounded-3xl border-2 p-4 space-y-3 ${checked ? 'border-brand-600' : 'border-gray-100'}`}>
                                            <div className="flex items-start justify-between gap-3">
                                                <button
                                                    type="button"
                                                    onClick={() => toggleSelectJob(job.id)}
                                                    className="min-h-[44px] flex items-start gap-2.5 text-left flex-1"
                                                >
                                                    {checked ? (
                                                        <CheckSquare size={22} className="text-brand-600 shrink-0 mt-0.5" />
                                                    ) : (
                                                        <Square size={22} className="text-gray-300 shrink-0 mt-0.5" />
                                                    )}
                                                    <div>
                                                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                                                                isSasa ? 'bg-amber-100 text-amber-900' : 'bg-brand-50 text-brand-800'
                                                            }`}>
                                                                {isSasa ? '⚡ Niletee Sasa (Alone)' : 'Na Rider'}
                                                            </span>
                                                            {job.detour_km !== undefined && (
                                                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-800">
                                                                    +{job.detour_km} km detour
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="text-sm font-black text-green-950">
                                                            {job.market?.name || 'Market'} → {job.delivery_mtaa}
                                                        </p>
                                                        <p className="text-xs text-text-secondary mt-0.5">
                                                            {job.delivery_distance_km !== null ? `${job.delivery_distance_km} km • ` : ''}
                                                            Goods value KSh {Number(job.goods_value || 0).toFixed(0)}
                                                        </p>
                                                    </div>
                                                </button>
                                                <div className="text-right shrink-0">
                                                    <p className="text-lg font-black font-mono text-brand-700">KSh {Number(job.delivery_fee).toFixed(0)}</p>
                                                    <p className="text-[10px] text-text-muted font-bold">100% yours</p>
                                                </div>
                                            </div>

                                            <button
                                                type="button"
                                                disabled={acceptSingleMutation.isPending}
                                                onClick={() => acceptSingleMutation.mutate(job.id)}
                                                className="w-full min-h-[48px] bg-green-950 text-white rounded-2xl text-xs font-black uppercase tracking-wider active:scale-[0.98]"
                                            >
                                                Accept Job
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {selectedIds.length > 0 && (
                            <div className="sticky bottom-4 z-20">
                                <button
                                    type="button"
                                    disabled={acceptBatchMutation.isPending}
                                    onClick={() => acceptBatchMutation.mutate(selectedIds)}
                                    className="w-full min-h-[54px] bg-brand-600 text-white rounded-2xl shadow-xl text-sm font-black uppercase tracking-wider flex items-center justify-center gap-2"
                                >
                                    <CheckCircle2 size={18} />
                                    Accept Selected ({selectedIds.length})
                                </button>
                            </div>
                        )}
                    </div>
                )}

                {/* TAB 2: MY JOBS (Collect before Drop + Delivery Code) */}
                {tab === 'active' && (
                    <div className="space-y-4">
                        {suggestedStops.length > 1 && (
                            <div className="bg-blue-50 border border-blue-200 rounded-3xl p-4 space-y-2.5">
                                <h3 className="text-xs font-black uppercase tracking-wider text-blue-950 flex items-center gap-2">
                                    <Route size={15} />
                                    Suggested Stop Order (Collect Before Drop)
                                </h3>
                                <div className="space-y-1.5">
                                    {suggestedStops.map((stop) => (
                                        <div key={`${stop.type}-${stop.order_id}`} className="flex items-center gap-2.5 text-xs bg-white rounded-xl p-2.5 border border-blue-100">
                                            <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-[11px] font-black flex items-center justify-center shrink-0">
                                                {stop.sequence}
                                            </span>
                                            <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase shrink-0 ${
                                                stop.type === 'collect' ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'
                                            }`}>
                                                {stop.type}
                                            </span>
                                            <span className="font-bold text-green-950 truncate">{stop.label}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {statsLoading ? (
                            <div className="py-12 flex justify-center"><Loader2 className="animate-spin text-brand-600" /></div>
                        ) : activeOrders.length === 0 ? (
                            <div className="bg-white rounded-3xl border border-dashed border-gray-200 p-10 text-center space-y-2">
                                <Clock className="mx-auto text-gray-300" size={40} />
                                <p className="text-sm font-black text-green-950">No active deliveries</p>
                                <p className="text-xs text-text-secondary">Pick a job from the Job Board to start earning.</p>
                            </div>
                        ) : (
                            activeOrders.map((order) => (
                                <div key={order.id} className="bg-white rounded-3xl border border-gray-200 p-4 space-y-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-brand-50 text-brand-800">
                                                {order.delivery_mode === 'sasa' ? '⚡ Niletee Sasa' : 'Na Rider'} • {order.delivery_status}
                                            </span>
                                            <h3 className="text-sm font-black text-green-950 mt-1">
                                                {order.product?.name} (x{order.quantity})
                                            </h3>
                                            <p className="text-xs text-text-secondary">
                                                Pickup: {order.trader?.business_name} ({order.trader?.market?.name || 'Market'})
                                            </p>
                                        </div>
                                        <span className="font-mono font-black text-brand-700 text-base">KSh {Number(order.delivery_fee).toFixed(0)}</span>
                                    </div>

                                    {/* Exact location & phone unlocked after acceptance */}
                                    <div className="bg-neutral-50 rounded-2xl p-3 space-y-1.5 text-xs">
                                        <p className="flex items-start gap-2 font-bold text-green-950">
                                            <MapPin size={15} className="text-brand-600 shrink-0 mt-0.5" />
                                            <span>{order.delivery_address || order.delivery_mtaa}{order.delivery_landmark ? ` (${order.delivery_landmark})` : ''}</span>
                                        </p>
                                        {order.resident?.phone && (
                                            <a href={`tel:${order.resident.phone}`} className="flex items-center gap-2 text-brand-700 font-bold">
                                                <Phone size={14} /> {order.resident.name} • {order.resident.phone}
                                            </a>
                                        )}
                                        {order.delivery_latitude && order.delivery_longitude && (
                                            <a
                                                href={`https://www.google.com/maps/search/?api=1&query=${order.delivery_latitude},${order.delivery_longitude}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 underline"
                                            >
                                                Open Pin in Maps <ArrowRight size={12} />
                                            </a>
                                        )}
                                    </div>

                                    {order.delivery_status === 'assigned' && (
                                        <div className="space-y-1.5">
                                            <button
                                                type="button"
                                                disabled={pickupMutation.isPending}
                                                onClick={() => pickupMutation.mutate(order.id)}
                                                className="w-full min-h-[48px] bg-amber-500 text-white rounded-2xl text-xs font-black uppercase tracking-wider"
                                            >
                                                Mark Collected from Stall
                                            </button>
                                            <p className="text-[10px] text-amber-800 text-center">
                                                Uncollected jobs return to the board after 15 minutes.
                                            </p>
                                        </div>
                                    )}

                                    {order.delivery_status !== 'assigned' && (
                                        <div className="space-y-2.5 pt-1">
                                            <button
                                                type="button"
                                                onClick={() => arriveMutation.mutate(order.id)}
                                                className="w-full min-h-[44px] bg-blue-50 text-blue-800 border border-blue-200 rounded-xl text-xs font-black"
                                            >
                                                Notify Customer I&apos;ve Arrived
                                            </button>
                                            <div className="flex gap-2">
                                                <input
                                                    value={deliveryCodes[order.id] || ''}
                                                    onChange={(e) => setDeliveryCodes((p) => ({ ...p, [order.id]: e.target.value }))}
                                                    placeholder="Customer delivery code"
                                                    className="flex-1 h-12 px-3.5 bg-neutral-50 border border-gray-200 rounded-xl font-mono text-sm uppercase font-bold"
                                                />
                                                <button
                                                    type="button"
                                                    disabled={completeMutation.isPending}
                                                    onClick={() => completeMutation.mutate({ id: order.id, code: deliveryCodes[order.id] || '' })}
                                                    className="min-h-[48px] px-4 bg-brand-600 text-white rounded-xl text-xs font-black uppercase"
                                                >
                                                    Deliver
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                )}

                {/* TAB 3: EARNINGS (100% fee, no commission in demo) */}
                {tab === 'earnings' && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-3">
                            <div className="bg-white rounded-3xl border border-gray-200 p-4">
                                <DollarSign size={18} className="text-brand-600 mb-1" />
                                <p className="text-2xl font-black font-mono text-green-950">
                                    KSh {Number(profile?.earnings_balance ?? stats?.total_earnings ?? 0).toLocaleString()}
                                </p>
                                <p className="text-[10px] font-black uppercase tracking-wider text-text-muted mt-0.5">Balance (Demo)</p>
                            </div>
                            <div className="bg-white rounded-3xl border border-gray-200 p-4">
                                <Zap size={18} className="text-amber-500 mb-1" />
                                <p className="text-2xl font-black font-mono text-green-950">
                                    {stats?.completed_deliveries ?? 0}
                                </p>
                                <p className="text-[10px] font-black uppercase tracking-wider text-text-muted mt-0.5">Completed Jobs</p>
                            </div>
                        </div>

                        <div className="bg-white rounded-3xl border border-gray-200 p-4 space-y-3">
                            <h3 className="text-xs font-black uppercase tracking-wider text-green-950">Recent Credits (0% Commission)</h3>
                            {transactions.length === 0 ? (
                                <p className="text-xs text-text-secondary py-4 text-center">Complete a delivery with the customer&apos;s code to see earnings here.</p>
                            ) : (
                                <div className="space-y-2">
                                    {transactions.map((tx: any) => (
                                        <div key={tx.id} className="flex items-center justify-between p-3 bg-neutral-50 rounded-2xl">
                                            <div>
                                                <p className="text-xs font-bold text-green-950">Order {tx.reservation?.reservation_code || `#${tx.reservation_id}`}</p>
                                                <p className="text-[10px] text-text-muted">Full delivery fee credited (no commission)</p>
                                            </div>
                                            <span className="font-mono font-black text-emerald-700 text-sm">+KSh {Number(tx.amount).toFixed(0)}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
