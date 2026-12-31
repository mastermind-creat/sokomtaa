'use client';

import React, { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/lib/api';
import AdminSidebar from '@/components/admin/AdminSidebar';
import MobileSidebar from '@/components/admin/MobileSidebar';
import {
    Menu,
    Plus,
    Trash2,
    Save,
    Truck,
    MapPin,
    ShieldCheck,
    History,
    SlidersHorizontal,
    Loader2,
    CheckCircle2,
    Ban,
    AlertCircle,
} from 'lucide-react';

type AdminTab = 'bands' | 'rules' | 'locations' | 'riders' | 'audit';

interface BandDraft {
    min_km: string;
    max_km: string;
    drop_point_fee: string;
    na_rider_fee: string;
    sasa_fee: string;
}

export default function AdminDeliverySettingsPage() {
    const queryClient = useQueryClient();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [tab, setTab] = useState<AdminTab>('bands');
    const [bandError, setBandError] = useState<string | null>(null);
    const [bands, setBands] = useState<BandDraft[]>([]);
    const [settingsDraft, setSettingsDraft] = useState<Record<string, string>>({});
    const [marketCoords, setMarketCoords] = useState<Record<number, { lat: string; lng: string }>>({});
    const [newDp, setNewDp] = useState({ market_id: '1', name: '', area: '', landmark: '', latitude: '', longitude: '' });

    const { data: res, isLoading, error } = useQuery<any>({
        queryKey: ['admin-delivery-settings'],
        queryFn: () => api.get('/admin/delivery-settings'),
    });

    const payload = res?.data;

    useEffect(() => {
        if (!payload) return;
        setBands(
            (payload.bands || []).map((b: any) => ({
                min_km: String(b.min_km),
                max_km: String(b.max_km),
                drop_point_fee: String(b.drop_point_fee),
                na_rider_fee: String(b.na_rider_fee),
                sasa_fee: String(b.sasa_fee),
            }))
        );
        const sMap: Record<string, string> = {};
        (payload.settings || []).forEach((s: any) => {
            sMap[s.key] = String(s.value);
        });
        setSettingsDraft(sMap);
        const mMap: Record<number, { lat: string; lng: string }> = {};
        (payload.markets || []).forEach((m: any) => {
            mMap[m.id] = { lat: String(m.latitude ?? ''), lng: String(m.longitude ?? '') };
        });
        setMarketCoords(mMap);
        if (payload.markets?.[0] && !newDp.market_id) {
            setNewDp((p) => ({ ...p, market_id: String(payload.markets[0].id) }));
        }
    }, [payload]);

    const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin-delivery-settings'] });

    const saveBandsMutation = useMutation({
        mutationFn: () =>
            api.put('/admin/delivery-settings/bands', {
                bands: bands.map((b) => ({
                    min_km: b.min_km === '' ? '' : Number(b.min_km),
                    max_km: b.max_km === '' ? '' : Number(b.max_km),
                    drop_point_fee: b.drop_point_fee === '' ? '' : Number(b.drop_point_fee),
                    na_rider_fee: b.na_rider_fee === '' ? '' : Number(b.na_rider_fee),
                    sasa_fee: b.sasa_fee === '' ? '' : Number(b.sasa_fee),
                })),
            }),
        onSuccess: (r: any) => {
            setBandError(null);
            toast.success(r?.message || 'Fee bands updated immediately.');
            refresh();
        },
        onError: (err: any) => {
            const msg = err?.response?.data?.message || 'Invalid fee bands.';
            setBandError(msg);
            toast.error(msg);
        },
    });

    const saveSettingsMutation = useMutation({
        mutationFn: () => api.put('/admin/delivery-settings', { settings: settingsDraft }),
        onSuccess: () => {
            toast.success('Delivery rules saved.');
            refresh();
        },
        onError: (err: any) => toast.error(err?.response?.data?.message || 'Could not save settings.'),
    });

    const createDpMutation = useMutation({
        mutationFn: () =>
            api.post('/admin/delivery-settings/drop-points', {
                ...newDp,
                market_id: Number(newDp.market_id),
                latitude: Number(newDp.latitude || -1.2874),
                longitude: Number(newDp.longitude || 36.8358),
            }),
        onSuccess: () => {
            toast.success('Drop point added.');
            setNewDp((p) => ({ ...p, name: '', area: '', landmark: '', latitude: '', longitude: '' }));
            refresh();
        },
        onError: (err: any) => toast.error(err?.response?.data?.message || 'Failed to add drop point.'),
    });

    const deleteDpMutation = useMutation({
        mutationFn: (id: number) => api.delete(`/admin/delivery-settings/drop-points/${id}`),
        onSuccess: () => {
            toast.success('Drop point removed.');
            refresh();
        },
    });

    const saveMarketCoordMutation = useMutation({
        mutationFn: ({ id, lat, lng }: { id: number; lat: number; lng: number }) =>
            api.put(`/admin/delivery-settings/markets/${id}`, { latitude: lat, longitude: lng }),
        onSuccess: () => {
            toast.success('Market coordinates updated.');
            refresh();
        },
        onError: (err: any) => toast.error(err?.response?.data?.message || 'Failed to update coordinates.'),
    });

    const riderActionMutation = useMutation({
        mutationFn: ({ id, action, reason }: { id: number; action: 'verify' | 'reject' | 'suspend' | 'unsuspend'; reason?: string }) =>
            api.patch(`/admin/delivery-riders/${id}/${action}`, reason ? { reason } : {}),
        onSuccess: (r: any) => {
            toast.success(r?.message || 'Rider updated.');
            refresh();
        },
        onError: (err: any) => toast.error(err?.response?.data?.message || 'Action failed.'),
    });

    const settingFields = [
        { key: 'foot_range_km', label: 'Foot Rider Range (km)' },
        { key: 'bicycle_range_km', label: 'Bicycle Rider Range (km)' },
        { key: 'boda_range_km', label: 'Boda Rider Range (km)' },
        { key: 'foot_load_limit', label: 'Foot Load Limit (orders)' },
        { key: 'bicycle_load_limit', label: 'Bicycle Load Limit (orders)' },
        { key: 'boda_load_limit', label: 'Boda Load Limit (orders)' },
        { key: 'heading_detour_km', label: 'Heading-To Max Detour (km)' },
        { key: 'collect_timeout_minutes', label: 'Uncollected Job Release (min)' },
        { key: 'ready_wait_alert_minutes', label: 'Unassigned Customer Alert (min)' },
        { key: 'new_rider_value_limit', label: 'New Rider Max Order Value (KSh)' },
        { key: 'new_rider_min_completed', label: 'Completed Jobs to Graduate Rider' },
    ];

    const addBand = () => {
        const lastMax = bands.length > 0 ? bands[bands.length - 1].max_km : '0';
        const nextMax = String((Number(lastMax) || 0) + 2);
        setBands([...bands, { min_km: lastMax, max_km: nextMax, drop_point_fee: '20', na_rider_fee: '50', sasa_fee: '120' }]);
    };

    const updateBand = (idx: number, field: keyof BandDraft, value: string) => {
        setBandError(null);
        setBands((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)));
    };

    return (
        <div className="min-h-screen bg-[#FAFAF8] flex">
            <AdminSidebar />
            <MobileSidebar isOpen={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />

            <main className="flex-1 min-w-0 p-4 sm:p-8 space-y-6 pb-24">
                {/* Header */}
                <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={() => setMobileMenuOpen(true)}
                            className="lg:hidden w-12 h-12 rounded-2xl bg-white border border-gray-200 flex items-center justify-center"
                            aria-label="Open menu"
                        >
                            <Menu size={20} />
                        </button>
                        <div>
                            <h1 className="text-2xl font-black text-green-950 tracking-tight">Delivery Settings</h1>
                            <p className="text-xs text-text-secondary">
                                Admin-only fee bands, rules, drop points, riders & audit log • Fee v{payload?.fee_version ?? 1}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Tab bar */}
                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                    {([
                        { key: 'bands', label: 'Fee Bands', icon: Truck },
                        { key: 'rules', label: 'Rules & Limits', icon: SlidersHorizontal },
                        { key: 'locations', label: 'Drop Points & Markets', icon: MapPin },
                        { key: 'riders', label: 'Riders', icon: ShieldCheck },
                        { key: 'audit', label: 'Audit Log', icon: History },
                    ] as const).map((t) => {
                        const Icon = t.icon;
                        const active = tab === t.key;
                        return (
                            <button
                                key={t.key}
                                type="button"
                                onClick={() => setTab(t.key)}
                                className={`min-h-[48px] px-4 rounded-2xl text-xs font-black whitespace-nowrap flex items-center gap-2 border transition-all ${
                                    active
                                        ? 'bg-green-950 text-white border-green-950'
                                        : 'bg-white text-text-secondary border-gray-200'
                                }`}
                            >
                                <Icon size={15} />
                                {t.label}
                            </button>
                        );
                    })}
                </div>

                {error && (
                    <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-sm font-bold text-rose-700 flex items-center gap-2">
                        <AlertCircle size={18} />
                        {(error as any)?.response?.data?.message || 'Admin access is required to manage delivery settings.'}
                    </div>
                )}

                {isLoading ? (
                    <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-brand-600" size={36} /></div>
                ) : payload && (
                    <>
                        {/* FEE BANDS */}
                        {tab === 'bands' && (
                            <div className="bg-white rounded-3xl border border-gray-200 p-4 sm:p-6 space-y-4">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <h2 className="text-base font-black text-green-950">Distance Fee Bands (KSh)</h2>
                                        <p className="text-xs text-text-secondary">
                                            Changes apply immediately to new checkouts. Existing orders keep their original fee. Beyond the largest band is pickup only.
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={addBand}
                                        className="min-h-[44px] px-4 bg-brand-50 text-brand-800 border border-brand-200 rounded-xl text-xs font-black flex items-center gap-1.5"
                                    >
                                        <Plus size={15} /> Add Band
                                    </button>
                                </div>

                                {bandError && (
                                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-700">
                                        {bandError}
                                    </div>
                                )}

                                <div className="space-y-3">
                                    {bands.map((b, idx) => (
                                        <div key={idx} className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 p-3.5 bg-neutral-50 rounded-2xl border border-gray-200 items-end">
                                            <div>
                                                <label className="text-[10px] font-bold uppercase text-text-muted">Min km</label>
                                                <input type="number" step="0.01" value={b.min_km} onChange={(e) => updateBand(idx, 'min_km', e.target.value)} className="w-full h-11 mt-1 px-2.5 bg-white border border-gray-200 rounded-xl font-mono text-sm" />
                                            </div>
                                            <div>
                                                <label className="text-[10px] font-bold uppercase text-text-muted">Max km</label>
                                                <input type="number" step="0.01" value={b.max_km} onChange={(e) => updateBand(idx, 'max_km', e.target.value)} className="w-full h-11 mt-1 px-2.5 bg-white border border-gray-200 rounded-xl font-mono text-sm" />
                                            </div>
                                            <div>
                                                <label className="text-[10px] font-bold uppercase text-text-muted">Drop Point</label>
                                                <input type="number" step="1" value={b.drop_point_fee} onChange={(e) => updateBand(idx, 'drop_point_fee', e.target.value)} className="w-full h-11 mt-1 px-2.5 bg-white border border-gray-200 rounded-xl font-mono text-sm" />
                                            </div>
                                            <div>
                                                <label className="text-[10px] font-bold uppercase text-text-muted">Na Rider</label>
                                                <input type="number" step="1" value={b.na_rider_fee} onChange={(e) => updateBand(idx, 'na_rider_fee', e.target.value)} className="w-full h-11 mt-1 px-2.5 bg-white border border-gray-200 rounded-xl font-mono text-sm" />
                                            </div>
                                            <div>
                                                <label className="text-[10px] font-bold uppercase text-text-muted">Sasa</label>
                                                <input type="number" step="1" value={b.sasa_fee} onChange={(e) => updateBand(idx, 'sasa_fee', e.target.value)} className="w-full h-11 mt-1 px-2.5 bg-white border border-gray-200 rounded-xl font-mono text-sm" />
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setBands((prev) => prev.filter((_, i) => i !== idx))}
                                                className="h-11 px-3 bg-rose-50 text-rose-600 rounded-xl flex items-center justify-center border border-rose-200"
                                                aria-label="Remove band"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    ))}
                                </div>

                                <button
                                    type="button"
                                    disabled={saveBandsMutation.isPending}
                                    onClick={() => saveBandsMutation.mutate()}
                                    className="w-full sm:w-auto min-h-[48px] px-6 bg-brand-600 text-white rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2"
                                >
                                    <Save size={16} /> Save Fee Bands
                                </button>
                            </div>
                        )}

                        {/* RULES & LIMITS */}
                        {tab === 'rules' && (
                            <div className="bg-white rounded-3xl border border-gray-200 p-4 sm:p-6 space-y-5">
                                <h2 className="text-base font-black text-green-950">Rider Ranges, Limits & Timeouts</h2>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {settingFields.map((f) => (
                                        <div key={f.key}>
                                            <label className="text-[11px] font-bold text-text-secondary">{f.label}</label>
                                            <input
                                                type="number"
                                                step="any"
                                                value={settingsDraft[f.key] ?? ''}
                                                onChange={(e) => setSettingsDraft((p) => ({ ...p, [f.key]: e.target.value }))}
                                                className="w-full h-12 mt-1 px-3.5 bg-neutral-50 border border-gray-200 rounded-xl font-mono text-sm font-bold"
                                            />
                                        </div>
                                    ))}
                                </div>
                                <button
                                    type="button"
                                    disabled={saveSettingsMutation.isPending}
                                    onClick={() => saveSettingsMutation.mutate()}
                                    className="w-full sm:w-auto min-h-[48px] px-6 bg-brand-600 text-white rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2"
                                >
                                    <Save size={16} /> Save Rules & Limits
                                </button>
                            </div>
                        )}

                        {/* DROP POINTS & MARKET COORDS */}
                        {tab === 'locations' && (
                            <div className="space-y-5">
                                <div className="bg-white rounded-3xl border border-gray-200 p-4 sm:p-6 space-y-4">
                                    <h2 className="text-base font-black text-green-950">Market Coordinates</h2>
                                    <div className="space-y-3">
                                        {(payload.markets || []).map((m: any) => (
                                            <div key={m.id} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 p-3.5 bg-neutral-50 rounded-2xl border border-gray-200 items-end">
                                                <div className="sm:col-span-1">
                                                    <p className="text-sm font-black text-green-950">{m.name}</p>
                                                    <p className="text-[11px] text-text-secondary">{m.estate || m.location}</p>
                                                </div>
                                                <input
                                                    value={marketCoords[m.id]?.lat ?? ''}
                                                    onChange={(e) => setMarketCoords((p) => ({ ...p, [m.id]: { ...p[m.id], lat: e.target.value } }))}
                                                    placeholder="Latitude"
                                                    className="h-11 px-3 bg-white border border-gray-200 rounded-xl font-mono text-xs"
                                                />
                                                <input
                                                    value={marketCoords[m.id]?.lng ?? ''}
                                                    onChange={(e) => setMarketCoords((p) => ({ ...p, [m.id]: { ...p[m.id], lng: e.target.value } }))}
                                                    placeholder="Longitude"
                                                    className="h-11 px-3 bg-white border border-gray-200 rounded-xl font-mono text-xs"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => saveMarketCoordMutation.mutate({ id: m.id, lat: Number(marketCoords[m.id]?.lat), lng: Number(marketCoords[m.id]?.lng) })}
                                                    className="min-h-[44px] px-4 bg-green-950 text-white rounded-xl text-xs font-black"
                                                >
                                                    Update Pin
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="bg-white rounded-3xl border border-gray-200 p-4 sm:p-6 space-y-4">
                                    <h2 className="text-base font-black text-green-950">Drop Points</h2>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3.5 bg-brand-50 rounded-2xl border border-brand-100">
                                        <select
                                            value={newDp.market_id}
                                            onChange={(e) => setNewDp((p) => ({ ...p, market_id: e.target.value }))}
                                            className="h-12 px-3 bg-white border border-gray-200 rounded-xl text-xs font-bold"
                                        >
                                            {(payload.markets || []).map((m: any) => (
                                                <option key={m.id} value={m.id}>{m.name}</option>
                                            ))}
                                        </select>
                                        <input value={newDp.name} onChange={(e) => setNewDp((p) => ({ ...p, name: e.target.value }))} placeholder="Drop point name" className="h-12 px-3 bg-white border border-gray-200 rounded-xl text-xs" />
                                        <input value={newDp.area} onChange={(e) => setNewDp((p) => ({ ...p, area: e.target.value }))} placeholder="Area / Mtaa" className="h-12 px-3 bg-white border border-gray-200 rounded-xl text-xs" />
                                        <input value={newDp.landmark} onChange={(e) => setNewDp((p) => ({ ...p, landmark: e.target.value }))} placeholder="Landmark" className="h-12 px-3 bg-white border border-gray-200 rounded-xl text-xs" />
                                        <input value={newDp.latitude} onChange={(e) => setNewDp((p) => ({ ...p, latitude: e.target.value }))} placeholder="Latitude" className="h-12 px-3 bg-white border border-gray-200 rounded-xl font-mono text-xs" />
                                        <input value={newDp.longitude} onChange={(e) => setNewDp((p) => ({ ...p, longitude: e.target.value }))} placeholder="Longitude" className="h-12 px-3 bg-white border border-gray-200 rounded-xl font-mono text-xs" />
                                        <button
                                            type="button"
                                            onClick={() => createDpMutation.mutate()}
                                            className="sm:col-span-3 min-h-[48px] bg-brand-600 text-white rounded-xl text-xs font-black uppercase"
                                        >
                                            Add Drop Point
                                        </button>
                                    </div>

                                    <div className="space-y-2.5">
                                        {(payload.drop_points || []).map((dp: any) => (
                                            <div key={dp.id} className="flex items-center justify-between gap-3 p-3.5 bg-neutral-50 rounded-2xl border border-gray-200">
                                                <div>
                                                    <p className="text-sm font-black text-green-950">{dp.name}</p>
                                                    <p className="text-xs text-text-secondary">
                                                        {dp.market?.name} • {dp.area} {dp.landmark ? `• ${dp.landmark}` : ''}
                                                    </p>
                                                    <p className="text-[10px] font-mono text-text-muted">{dp.latitude}, {dp.longitude}</p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => deleteDpMutation.mutate(dp.id)}
                                                    className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center shrink-0"
                                                    aria-label="Delete drop point"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* RIDERS (ADMIN-ONLY KYC VIEW) */}
                        {tab === 'riders' && (
                            <div className="space-y-3">
                                <p className="text-xs text-text-secondary px-1">
                                    ID, licence, insurance, and referee details are strictly visible to admins only.
                                </p>
                                {(payload.riders || []).map((r: any) => (
                                    <div key={r.id} className="bg-white rounded-3xl border border-gray-200 p-4 sm:p-5 space-y-3">
                                        <div className="flex flex-wrap items-start justify-between gap-2">
                                            <div>
                                                <h3 className="text-base font-black text-green-950">{r.user?.name || `Rider #${r.id}`}</h3>
                                                <p className="text-xs text-text-secondary font-mono">{r.user?.phone} • {r.vehicle_type?.toUpperCase()} • {r.completed_deliveries_count ?? 0} deliveries</p>
                                            </div>
                                            <div className="flex gap-1.5">
                                                <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase ${
                                                    r.verification_status === 'verified' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'
                                                }`}>
                                                    {r.verification_status}
                                                </span>
                                                {r.is_suspended && (
                                                    <span className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase bg-rose-50 text-rose-700">Suspended</span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-neutral-50 rounded-2xl p-3">
                                            <p><span className="font-bold">Referee:</span> {r.referee_name || '—'} ({r.referee_phone || '—'})</p>
                                            <p><span className="font-bold">Plate / Licence:</span> {r.license_plate || '—'} / {r.license_number || '—'}</p>
                                            <p><span className="font-bold">Insurance:</span> {r.insurance_number || '—'} {r.insurance_expiry ? `(exp ${String(r.insurance_expiry).slice(0, 10)})` : ''}</p>
                                            <p><span className="font-bold">Safety:</span> Helmet {r.has_helmet ? 'Yes' : 'No'} • Reflector {r.has_reflector ? 'Yes' : 'No'}</p>
                                        </div>

                                        <div className="flex flex-wrap gap-2">
                                            {r.verification_status !== 'verified' && (
                                                <button
                                                    type="button"
                                                    onClick={() => riderActionMutation.mutate({ id: r.id, action: 'verify' })}
                                                    className="min-h-[44px] px-4 bg-emerald-600 text-white rounded-xl text-xs font-black flex items-center gap-1.5"
                                                >
                                                    <CheckCircle2 size={14} /> Approve Rider
                                                </button>
                                            )}
                                            {!r.is_suspended ? (
                                                <button
                                                    type="button"
                                                    onClick={() => riderActionMutation.mutate({ id: r.id, action: 'suspend', reason: 'Admin review' })}
                                                    className="min-h-[44px] px-4 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-xs font-black flex items-center gap-1.5"
                                                >
                                                    <Ban size={14} /> Suspend
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => riderActionMutation.mutate({ id: r.id, action: 'unsuspend' })}
                                                    className="min-h-[44px] px-4 bg-brand-600 text-white rounded-xl text-xs font-black"
                                                >
                                                    Reinstate
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* AUDIT LOG */}
                        {tab === 'audit' && (
                            <div className="bg-white rounded-3xl border border-gray-200 p-4 sm:p-6 space-y-3">
                                <h2 className="text-base font-black text-green-950">Fee & Settings Change Log</h2>
                                {(payload.audit_logs || []).length === 0 ? (
                                    <p className="text-xs text-text-secondary">No changes recorded yet.</p>
                                ) : (
                                    <div className="space-y-2.5">
                                        {(payload.audit_logs || []).map((log: any) => (
                                            <div key={log.id} className="p-3.5 bg-neutral-50 rounded-2xl border border-gray-200 text-xs space-y-1">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <span className="font-black text-green-950">
                                                        {log.admin_name || log.admin?.name || 'Admin'} • {log.entity_type}:{log.field}
                                                    </span>
                                                    <span className="font-mono text-[10px] text-text-muted">
                                                        {new Date(log.created_at).toLocaleString()}
                                                    </span>
                                                </div>
                                                <p className="font-mono text-[11px] text-text-secondary break-all">
                                                    <span className="text-rose-600">{log.old_value ?? 'none'}</span> → <span className="text-emerald-700">{log.new_value ?? 'deleted'}</span>
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </>
                )}
            </main>
        </div>
    );
}
