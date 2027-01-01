'use client';

import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { Market, Trader } from '@/types';
import { useRouter } from 'next/navigation';
import {
    Store, User, ArrowRight, Loader2, Navigation,
    MapPin, List, X, SlidersHorizontal, Search, Clock
} from 'lucide-react';

import NearbyDiscoveryPanel from './NearbyDiscoveryPanel';

// ─── Leaflet Icon Fix ─────────────────────────────────────────────────────────
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

// ─── Custom Icons ─────────────────────────────────────────────────────────────
const createMarketIcon = () => {
    const bg = '#1B6B3A';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="white" viewBox="0 0 24 24"><path d="M20 7H4l1-4h14l1 4zm-1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8h14zm-8 2v5h2v-5h-2z"/></svg>`;
    const html = `
        <div style="position:relative;display:flex;flex-direction:column;align-items:center;">
            <div style="
                width:40px;height:40px;background:${bg};border-radius:12px;border:3px solid white;
                box-shadow:0 4px 14px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;
            ">${svg}</div>
            <div style="
                width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;
                border-top:8px solid ${bg};margin-top:-2px;
            "></div>
        </div>`;

    return L.divIcon({
        html,
        className: 'bg-transparent border-none',
        iconSize: [40, 48],
        iconAnchor: [20, 48],
        popupAnchor: [0, -50],
    });
};

const createTraderIcon = (isActive: boolean, isIndependent: boolean) => {
    const bg = isActive ? '#16A34A' : '#64748B';
    const dotColor = isActive ? '#4ADE80' : '#CBD5E1';
    const ring = isIndependent ? '#F5A623' : 'white';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="white" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>`;
    const html = `
        <div style="position:relative;display:flex;flex-direction:column;align-items:center;opacity:${isActive ? '1' : '0.88'};">
            <span style="
                position:absolute;top:-3px;right:-3px;width:12px;height:12px;border-radius:9999px;
                background:${dotColor};border:2px solid white;box-shadow:0 1px 4px rgba(0,0,0,0.25);z-index:2;
            "></span>
            <div style="
                width:34px;height:34px;background:${bg};border-radius:9999px;border:3px solid ${ring};
                box-shadow:0 4px 12px rgba(0,0,0,0.24);display:flex;align-items:center;justify-content:center;
            ">${svg}</div>
            <div style="
                width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;
                border-top:7px solid ${bg};margin-top:-2px;
            "></div>
        </div>`;

    return L.divIcon({
        html,
        className: 'bg-transparent border-none',
        iconSize: [34, 42],
        iconAnchor: [17, 42],
        popupAnchor: [0, -44],
    });
};

const userIcon = L.divIcon({
    html: `<div style="
        width:18px;height:18px;background:#2563EB;border:3px solid white;border-radius:50%;
        box-shadow:0 0 0 6px rgba(37,99,235,0.25);
    "></div>`,
    className: 'bg-transparent border-none',
    iconSize: [18, 18],
    iconAnchor: [9, 9],
});

// ─── Helper: fly map to position & zoom suited to radius ──────────────────────
function zoomForRadius(radiusKm: number): number {
    if (radiusKm <= 2) return 14;
    if (radiusKm <= 5) return 13;
    if (radiusKm <= 10) return 12;
    if (radiusKm <= 25) return 11;
    return 10;
}

function FlyToController({ target, radiusKm }: { target: [number, number] | null; radiusKm: number }) {
    const map = useMap();
    useEffect(() => {
        if (target) {
            map.flyTo(target, zoomForRadius(radiusKm), { duration: 1.0 });
        }
    }, [map, target, radiusKm]);
    return null;
}

// Slightly separate overlapping pins that share exact market coordinates
function jitterOverlappingTraders(traders: NearbyTrader[]): Array<NearbyTrader & { pinLat: number; pinLng: number }> {
    const seen = new Map<string, number>();
    return traders.map((t) => {
        const lat = Number(t.latitude);
        const lng = Number(t.longitude);
        const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
        const count = seen.get(key) ?? 0;
        seen.set(key, count + 1);
        if (count === 0) return { ...t, pinLat: lat, pinLng: lng };
        const angle = (count * 137.5 * Math.PI) / 180;
        const offset = 0.00055 * Math.ceil(count / 4);
        return {
            ...t,
            pinLat: lat + Math.sin(angle) * offset,
            pinLng: lng + Math.cos(angle) * offset,
        };
    });
}

// ─── Types ────────────────────────────────────────────────────────────────────
interface NearbyMarket extends Market { distance_km?: number; }
interface NearbyTrader extends Trader { distance_km?: number; }
interface NearbyData {
    markets: NearbyMarket[];
    traders: NearbyTrader[];
    radius_km: number;
    active_traders_count?: number;
    inactive_traders_count?: number;
    total: number;
}

const RADIUS_OPTIONS = [2, 5, 10, 25, 50] as const;
type RadiusKm = typeof RADIUS_OPTIONS[number];
type StatusFilter = 'all' | 'active' | 'inactive';

const DEFAULT_FALLBACK_CENTER: [number, number] = [-1.286389, 36.817223]; // Nairobi CBD

// ─── Main Component ───────────────────────────────────────────────────────────
export default function DiscoveryMap() {
    const router = useRouter();
    const [userLoc, setUserLoc] = useState<[number, number] | null>(null);
    const [isFallbackLoc, setIsFallbackLoc] = useState(false);
    const [flyTarget, setFlyTarget] = useState<[number, number] | null>(null);
    const [radiusKm, setRadiusKm] = useState<RadiusKm>(5);
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
    const [showPanel, setShowPanel] = useState(false);
    const [showSlider, setShowSlider] = useState(false);
    const [locError, setLocError] = useState<string | null>(null);
    const [isLocating, setIsLocating] = useState(true);

    const marketIcon = useMemo(() => createMarketIcon(), []);
    const activeIndepIcon = useMemo(() => createTraderIcon(true, true), []);
    const activeManagedIcon = useMemo(() => createTraderIcon(true, false), []);
    const inactiveIndepIcon = useMemo(() => createTraderIcon(false, true), []);
    const inactiveManagedIcon = useMemo(() => createTraderIcon(false, false), []);
    const sliderRef = useRef<HTMLDivElement>(null);

    const applyFallbackLocation = useCallback((message?: string) => {
        setUserLoc(DEFAULT_FALLBACK_CENTER);
        setFlyTarget(DEFAULT_FALLBACK_CENTER);
        setIsFallbackLoc(true);
        setIsLocating(false);
        if (message) setLocError(message);
    }, []);

    // ── Auto-request geolocation on mount ────────────────────────────────────
    useEffect(() => {
        if (!navigator.geolocation) {
            applyFallbackLocation('Location unavailable — showing 5 km around Nairobi CBD. Search your area or tap Relocate.');
            return;
        }
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const coords: [number, number] = [pos.coords.latitude, pos.coords.longitude];
                setUserLoc(coords);
                setFlyTarget(coords);
                setIsFallbackLoc(false);
                setLocError(null);
                setIsLocating(false);
            },
            () => {
                applyFallbackLocation('Showing traders within 5 km of Nairobi CBD. Allow location or search your area.');
            },
            { timeout: 10000, maximumAge: 60000, enableHighAccuracy: true }
        );
    }, [applyFallbackLocation]);

    // ── Location Search Overrides (Nominatim) ─────────────────────────────────
    const [searchLocQuery, setSearchLocQuery] = useState('');
    const [locSuggestions, setLocSuggestions] = useState<any[]>([]);
    const [isSearchingLoc, setIsSearchingLoc] = useState(false);

    const handleLocSearch = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!searchLocQuery.trim()) return;
        setIsSearchingLoc(true);
        setLocError(null);
        try {
            const response = await fetch(
                `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
                    searchLocQuery
                )}&countrycodes=ke&limit=5`
            );
            const data = await response.json();
            if (data && data.length > 0) {
                setLocSuggestions(data);
            } else {
                setLocError('No locations found for that search query.');
            }
        } catch {
            setLocError('Failed to search location. Please try again.');
        } finally {
            setIsSearchingLoc(false);
        }
    };

    // ── Nearby query (fires as soon as we have user or fallback coords) ───────
    const { data: nearbyData, isLoading: isLoadingNearby, isFetching } = useQuery<NearbyData>({
        queryKey: ['map-nearby', userLoc?.[0], userLoc?.[1], radiusKm],
        queryFn: async () => {
            const res = await api.get('/map/nearby', {
                params: { lat: userLoc![0], lng: userLoc![1], radius: radiusKm }
            });
            return (res?.data ?? res) as NearbyData;
        },
        enabled: !!userLoc,
        staleTime: 1000 * 60 * 2,
    });

    const markets: NearbyMarket[] = nearbyData?.markets ?? [];
    const allTraders: NearbyTrader[] = useMemo(() => nearbyData?.traders ?? [], [nearbyData]);

    const activeCount = useMemo(
        () => allTraders.filter((t) => Boolean(t.is_currently_open ?? t.is_open)).length,
        [allTraders]
    );
    const inactiveCount = allTraders.length - activeCount;

    const filteredTraders = useMemo(() => {
        if (statusFilter === 'active') return allTraders.filter((t) => Boolean(t.is_currently_open ?? t.is_open));
        if (statusFilter === 'inactive') return allTraders.filter((t) => !Boolean(t.is_currently_open ?? t.is_open));
        return allTraders;
    }, [allTraders, statusFilter]);

    const pinnedTraders = useMemo(() => jitterOverlappingTraders(filteredTraders), [filteredTraders]);

    // ── "Find Near Me" handler ────────────────────────────────────────────────
    const handleLocateMe = useCallback(() => {
        if (!navigator.geolocation) {
            setLocError('Your browser does not support location services.');
            return;
        }
        setIsLocating(true);
        setLocError(null);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const coords: [number, number] = [pos.coords.latitude, pos.coords.longitude];
                setUserLoc(coords);
                setFlyTarget(coords);
                setIsFallbackLoc(false);
                setIsLocating(false);
            },
            () => {
                setIsLocating(false);
                setLocError('Could not access GPS. Check location permission or search your neighbourhood.');
            },
            { timeout: 12000, maximumAge: 60000, enableHighAccuracy: true }
        );
    }, []);

    // ── Close slider on outside click ─────────────────────────────────────────
    useEffect(() => {
        function handleClick(e: MouseEvent) {
            if (sliderRef.current && !sliderRef.current.contains(e.target as Node)) {
                setShowSlider(false);
            }
        }
        document.addEventListener('mousedown', handleClick);
        return () => document.removeEventListener('mousedown', handleClick);
    }, []);

    const activeCenter: [number, number] = userLoc ?? DEFAULT_FALLBACK_CENTER;

    return (
        <div className="relative w-full h-[calc(100vh-200px)] min-h-[520px] rounded-[2rem] md:rounded-[2.5rem] overflow-hidden border border-gray-100 shadow-sm z-0 bg-gray-100">

            {/* ── Top-Left: Search Bar + Status Filter Chips ── */}
            <div className="absolute top-3 left-3 right-3 sm:right-auto sm:top-4 sm:left-4 z-[1000] sm:w-80 flex flex-col gap-2">
                <form onSubmit={handleLocSearch} className="relative flex items-center bg-white/95 backdrop-blur-md rounded-2xl shadow-lg border border-gray-100 p-1">
                    <input
                        type="text"
                        value={searchLocQuery}
                        onChange={(e) => {
                            setSearchLocQuery(e.target.value);
                            if (!e.target.value) setLocSuggestions([]);
                        }}
                        placeholder="Search area (e.g. Ngara, Kibera)..."
                        className="flex-1 h-11 pl-3 pr-2 bg-transparent text-sm sm:text-xs font-semibold text-green-950 placeholder:text-text-muted outline-none min-w-0"
                    />
                    <button
                        type="submit"
                        disabled={isSearchingLoc}
                        aria-label="Search location"
                        className="w-10 h-10 bg-brand-600 text-white rounded-xl flex items-center justify-center hover:bg-brand-700 active:scale-95 transition-all shrink-0"
                    >
                        {isSearchingLoc ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                    </button>
                </form>

                {/* Suggestions Dropdown */}
                {locSuggestions.length > 0 && (
                    <div className="bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden max-h-56 overflow-y-auto">
                        {locSuggestions.map((item, idx) => (
                            <button
                                key={idx}
                                onClick={() => {
                                    const coords: [number, number] = [Number(item.lat), Number(item.lon)];
                                    setUserLoc(coords);
                                    setFlyTarget(coords);
                                    setIsFallbackLoc(false);
                                    setLocError(null);
                                    setSearchLocQuery(item.display_name.split(',')[0]);
                                    setLocSuggestions([]);
                                }}
                                className="w-full text-left px-4 py-3 hover:bg-gray-50 active:bg-gray-100 transition-colors border-b border-gray-50 last:border-0 flex items-start gap-2.5"
                            >
                                <MapPin size={14} className="text-brand-600 mt-0.5 shrink-0" />
                                <div className="flex flex-col min-w-0">
                                    <span className="text-xs font-black text-green-950 truncate">
                                        {item.display_name.split(',')[0]}
                                    </span>
                                    <span className="text-[10px] font-medium text-text-muted truncate">
                                        {item.display_name.split(',').slice(1).join(',')}
                                    </span>
                                </div>
                            </button>
                        ))}
                    </div>
                )}

                {/* Active / Inactive Filter Chips */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    <button
                        type="button"
                        onClick={() => setStatusFilter('all')}
                        className={`px-3 py-2 rounded-xl text-[11px] font-black shadow-md border transition-all shrink-0 min-h-[38px] ${
                            statusFilter === 'all'
                                ? 'bg-green-950 text-white border-green-950'
                                : 'bg-white/95 text-green-950 border-gray-100'
                        }`}
                    >
                        All ({allTraders.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setStatusFilter('active')}
                        className={`px-3 py-2 rounded-xl text-[11px] font-black shadow-md border transition-all flex items-center gap-1.5 shrink-0 min-h-[38px] ${
                            statusFilter === 'active'
                                ? 'bg-green-600 text-white border-green-600'
                                : 'bg-white/95 text-green-700 border-gray-100'
                        }`}
                    >
                        <span className={`w-2 h-2 rounded-full ${statusFilter === 'active' ? 'bg-white' : 'bg-green-500'}`} />
                        Active ({activeCount})
                    </button>
                    <button
                        type="button"
                        onClick={() => setStatusFilter('inactive')}
                        className={`px-3 py-2 rounded-xl text-[11px] font-black shadow-md border transition-all flex items-center gap-1.5 shrink-0 min-h-[38px] ${
                            statusFilter === 'inactive'
                                ? 'bg-slate-600 text-white border-slate-600'
                                : 'bg-white/95 text-slate-600 border-gray-100'
                        }`}
                    >
                        <span className={`w-2 h-2 rounded-full ${statusFilter === 'inactive' ? 'bg-white' : 'bg-slate-400'}`} />
                        Closed ({inactiveCount})
                    </button>
                </div>
            </div>

            {/* ── Fetching Indicator ── */}
            {isFetching && userLoc && (
                <div className="hidden sm:flex absolute top-4 left-1/2 -translate-x-1/2 z-[1000] bg-white/95 backdrop-blur-md px-4 py-2 rounded-full shadow-lg items-center gap-2 border border-gray-100 pointer-events-none">
                    <Loader2 size={14} className="animate-spin text-brand-600" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-green-950">
                        Scanning {radiusKm} km…
                    </span>
                </div>
            )}

            {/* ── Map ── */}
            <MapContainer
                center={activeCenter}
                zoom={zoomForRadius(radiusKm)}
                className="w-full h-full z-0"
                zoomControl={false}
            >
                <TileLayer
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    maxZoom={19}
                />

                <FlyToController target={flyTarget} radiusKm={radiusKm} />

                {/* User / Search Center dot + radius circle */}
                {userLoc && (
                    <>
                        <Marker position={userLoc} icon={userIcon}>
                            <Popup className="custom-popup" closeButton={false}>
                                <div className="px-2 py-1 text-xs font-black text-blue-700">
                                    {isFallbackLoc ? 'Default center (Nairobi CBD)' : 'Your current position'} · {radiusKm} km radius
                                </div>
                            </Popup>
                        </Marker>
                        <Circle
                            center={userLoc}
                            radius={radiusKm * 1000}
                            pathOptions={{
                                color: '#1B6B3A',
                                fillColor: '#1B6B3A',
                                fillOpacity: 0.06,
                                weight: 2,
                                dashArray: '8 6',
                            }}
                        />
                    </>
                )}

                {/* Market markers */}
                {markets.map((market) =>
                    market.latitude && market.longitude ? (
                        <Marker
                            key={`m-${market.id}`}
                            position={[Number(market.latitude), Number(market.longitude)]}
                            icon={marketIcon}
                        >
                            <Popup className="custom-popup" closeButton={false}>
                                <div className="p-1 w-[235px]">
                                    <div className="flex items-center gap-3 mb-2">
                                        <div className="w-10 h-10 bg-brand-50 rounded-xl flex items-center justify-center text-brand-600 shrink-0">
                                            <Store size={20} />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <h4 className="text-sm font-black text-green-950 uppercase leading-tight truncate">
                                                {market.name}
                                            </h4>
                                            <p className="text-[10px] font-bold text-brand-600 uppercase tracking-wider">
                                                {market.active_stalls_count ?? market.traders_count ?? 0} Stalls occupied
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center justify-between mb-3 gap-2">
                                        <p className="text-[11px] text-gray-500 flex items-center gap-1 truncate">
                                            <MapPin size={11} className="shrink-0" /> {market.location}
                                        </p>
                                        {market.distance_km !== undefined && (
                                            <span className="text-[10px] font-black text-green-700 bg-green-50 px-2 py-0.5 rounded-full shrink-0">
                                                {market.distance_km < 1
                                                    ? `${Math.round(market.distance_km * 1000)} m`
                                                    : `${market.distance_km.toFixed(1)} km`}
                                            </span>
                                        )}
                                    </div>
                                    <button
                                        onClick={() => router.push(`/resident/markets/${market.id}`)}
                                        className="w-full h-11 bg-green-950 text-white rounded-xl text-[11px] font-black uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-brand-600 transition-colors"
                                    >
                                        Enter Market <ArrowRight size={14} />
                                    </button>
                                </div>
                            </Popup>
                        </Marker>
                    ) : null
                )}

                {/* All Registered Trader markers (Managed + Independent, Active vs Closed) */}
                {pinnedTraders.map((trader) => {
                    const isActive = Boolean(trader.is_currently_open ?? trader.is_open);
                    const isIndependent = trader.stall_type === 'independent';
                    const icon = isActive
                        ? (isIndependent ? activeIndepIcon : activeManagedIcon)
                        : (isIndependent ? inactiveIndepIcon : inactiveManagedIcon);

                    return (
                        <Marker
                            key={`t-${trader.id}`}
                            position={[trader.pinLat, trader.pinLng]}
                            icon={icon}
                        >
                            <Popup className="custom-popup" closeButton={false}>
                                <div className="p-1 w-[245px]">
                                    <div className="flex items-center gap-3 mb-2">
                                        <div className={`w-10 h-10 rounded-xl overflow-hidden flex items-center justify-center shrink-0 ${
                                            isActive ? 'bg-green-50 text-green-600' : 'bg-slate-100 text-slate-500'
                                        }`}>
                                            {trader.avatar_url
                                                ? <img src={trader.avatar_url} alt="" className="w-full h-full object-cover" />
                                                : <User size={20} />}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                                                    isActive ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'
                                                }`}>
                                                    <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-green-500' : 'bg-slate-400'}`} />
                                                    {isActive ? 'Active · Open' : 'Inactive · Closed'}
                                                </span>
                                            </div>
                                            <h4 className="text-sm font-black text-green-950 leading-tight truncate">
                                                {trader.business_name}
                                            </h4>
                                        </div>
                                    </div>

                                    <div className="text-[11px] text-gray-600 mb-2 space-y-1">
                                        <p className="flex items-center gap-1.5 truncate font-medium">
                                            <MapPin size={11} className="text-brand-600 shrink-0" />
                                            {isIndependent
                                                ? 'Independent Stall'
                                                : `${trader.market?.name || 'Market'}${trader.stall?.stall_number ? ` · Stall ${trader.stall.stall_number}` : ''}`}
                                        </p>
                                        {trader.opening_time && trader.closing_time && (
                                            <p className="flex items-center gap-1.5 text-gray-500">
                                                <Clock size={11} className="shrink-0" />
                                                Hours: {trader.opening_time} – {trader.closing_time}
                                            </p>
                                        )}
                                    </div>

                                    <div className="flex items-center justify-between mb-3">
                                        <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md">
                                            ★ {trader.average_rating || 'New'}
                                        </span>
                                        {trader.distance_km !== undefined && (
                                            <span className="text-[10px] font-black text-green-700 bg-green-50 px-2 py-0.5 rounded-full">
                                                {trader.distance_km < 1
                                                    ? `${Math.round(trader.distance_km * 1000)} m away`
                                                    : `${trader.distance_km.toFixed(1)} km away`}
                                            </span>
                                        )}
                                    </div>
                                    <button
                                        onClick={() => router.push(`/trader/${trader.id}`)}
                                        className={`w-full h-11 text-white rounded-xl text-[11px] font-black uppercase tracking-widest flex items-center justify-center gap-2 transition-colors ${
                                            isActive ? 'bg-brand-600 hover:bg-brand-700' : 'bg-slate-600 hover:bg-slate-700'
                                        }`}
                                    >
                                        Visit Shop <ArrowRight size={14} />
                                    </button>
                                </div>
                            </Popup>
                        </Marker>
                    );
                })}
            </MapContainer>

            {/* ── Control Panel — top-right (stacks cleanly on mobile below search) ── */}
            <div className="absolute top-[116px] sm:top-4 right-3 sm:right-4 z-[1000] flex flex-col gap-2 items-end">
                {/* Find Near Me button */}
                <button
                    onClick={handleLocateMe}
                    disabled={isLocating}
                    className={[
                        'flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-2xl text-[11px] font-black uppercase tracking-wider shadow-lg transition-all active:scale-95',
                        userLoc && !isFallbackLoc
                            ? 'bg-brand-600 text-white hover:bg-brand-700'
                            : 'bg-green-950 text-white hover:bg-green-800',
                    ].join(' ')}
                >
                    {isLocating ? <Loader2 size={15} className="animate-spin" /> : <Navigation size={15} />}
                    <span className="hidden xs:inline">{isLocating ? 'Locating…' : isFallbackLoc ? 'Use My GPS' : 'Relocate'}</span>
                </button>

                {/* Radius picker */}
                <div ref={sliderRef} className="relative">
                    <button
                        onClick={() => setShowSlider(v => !v)}
                        className="flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] bg-white/95 backdrop-blur-md rounded-xl text-[11px] font-black text-green-950 shadow-lg border border-gray-100 hover:bg-white transition-all"
                    >
                        <SlidersHorizontal size={14} className="text-brand-600" />
                        {radiusKm} km
                    </button>

                    {showSlider && (
                        <div className="absolute right-0 top-full mt-2 bg-white rounded-2xl shadow-2xl border border-gray-100 p-3 w-44">
                            <p className="text-[10px] font-black text-text-muted uppercase tracking-widest mb-2 px-1">
                                Search Radius
                            </p>
                            <div className="flex flex-col gap-1">
                                {RADIUS_OPTIONS.map(r => (
                                    <button
                                        key={r}
                                        onClick={() => { setRadiusKm(r); setShowSlider(false); }}
                                        className={`w-full py-2.5 rounded-xl text-xs font-black transition-all ${
                                            radiusKm === r
                                                ? 'bg-brand-600 text-white'
                                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                        }`}
                                    >
                                        {r} km {r === 5 ? '(default)' : ''}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Live Trader Summary */}
                {!isLoadingNearby && (
                    <div className="bg-white/95 backdrop-blur-md px-3 py-1.5 rounded-xl shadow-md border border-gray-100 text-[10px] font-black text-green-950">
                        {filteredTraders.length} trader{filteredTraders.length !== 1 ? 's' : ''} · {markets.length} mkt{markets.length !== 1 ? 's' : ''}
                    </div>
                )}
            </div>

            {/* ── "List View" FAB — bottom-left ── */}
            <button
                onClick={() => setShowPanel(true)}
                className="absolute bottom-4 left-3 sm:bottom-6 sm:left-4 z-[1000] flex items-center gap-2 px-4 py-3 min-h-[48px] bg-white rounded-2xl shadow-xl border border-gray-100 text-[11px] font-black text-green-950 uppercase tracking-wider hover:bg-gray-50 active:scale-95 transition-all"
            >
                <List size={16} className="text-brand-600" />
                Traders List
                <span className="min-w-[22px] h-[22px] px-1.5 bg-brand-600 text-white rounded-full text-[10px] flex items-center justify-center">
                    {filteredTraders.length}
                </span>
            </button>

            {/* ── Error / Fallback Notice Banner ── */}
            {locError && (
                <div className="absolute bottom-[74px] sm:bottom-6 left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-[1000] bg-green-950/95 text-white px-4 py-2.5 rounded-2xl shadow-xl flex items-center gap-3 text-[11px] font-semibold sm:max-w-[380px]">
                    <span className="flex-1">{locError}</span>
                    <button onClick={() => setLocError(null)} className="shrink-0 p-1" aria-label="Dismiss message">
                        <X size={14} />
                    </button>
                </div>
            )}

            {/* ── Legend — bottom-right ── */}
            <div className="absolute bottom-4 right-3 sm:bottom-6 sm:right-4 z-[1000] bg-white/95 backdrop-blur-md px-3 py-2 rounded-2xl border border-white shadow-xl flex items-center gap-3 text-[9px] font-black uppercase tracking-wider">
                <span className="flex items-center gap-1 text-green-700">
                    <span className="w-2.5 h-2.5 rounded-full bg-green-600 inline-block" /> Active
                </span>
                <span className="flex items-center gap-1 text-slate-600">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-500 inline-block" /> Closed
                </span>
                <span className="hidden sm:flex items-center gap-1 text-brand-700">
                    <span className="w-2.5 h-2.5 rounded bg-brand-700 inline-block" /> Market
                </span>
                <span className="hidden sm:flex items-center gap-1 text-blue-600">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" /> You
                </span>
            </div>

            {/* ── Popup Styles ── */}
            <style jsx global>{`
                .custom-popup .leaflet-popup-content-wrapper {
                    border-radius: 1.25rem;
                    box-shadow: 0 10px 40px -5px rgba(0,0,0,0.18);
                    padding: 4px;
                    border: 1px solid #f3f4f6;
                }
                .custom-popup .leaflet-popup-tip { background: white; }
                .custom-popup .leaflet-popup-content { margin: 8px; }
            `}</style>

            {/* ── Nearby Discovery Panel ── */}
            <NearbyDiscoveryPanel
                markets={markets}
                traders={allTraders}
                radiusKm={radiusKm}
                statusFilter={statusFilter}
                onStatusFilterChange={setStatusFilter}
                isOpen={showPanel}
                onClose={() => setShowPanel(false)}
            />
        </div>
    );
}
