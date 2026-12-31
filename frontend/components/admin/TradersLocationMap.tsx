'use client';

import React, { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Trader } from '@/types';
import { ExternalLink, MapPin, ShieldCheck, Store } from 'lucide-react';

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

export interface ResolvedTraderLocation {
    trader: Trader;
    lat: number;
    lng: number;
    source: 'custom' | 'market';
}

export function resolveTraderCoords(trader: Trader): { lat: number | null; lng: number | null; source: 'custom' | 'market' | 'none' } {
    const tLat = Number(trader.latitude ?? 0);
    const tLng = Number(trader.longitude ?? 0);
    const mLat = Number(trader.market?.latitude ?? 0);
    const mLng = Number(trader.market?.longitude ?? 0);

    const hasTrader = Number.isFinite(tLat) && Number.isFinite(tLng) && tLat !== 0 && tLng !== 0;
    const hasMarket = Number.isFinite(mLat) && Number.isFinite(mLng) && mLat !== 0 && mLng !== 0;

    if (trader.location_source === 'custom' && hasTrader) {
        return { lat: tLat, lng: tLng, source: 'custom' };
    }
    if (trader.location_source === 'market') {
        if (hasTrader) return { lat: tLat, lng: tLng, source: 'market' };
        if (hasMarket) return { lat: mLat, lng: mLng, source: 'market' };
    }
    if (hasTrader && (!hasMarket || Math.abs(tLat - mLat) > 0.00015 || Math.abs(tLng - mLng) > 0.00015)) {
        return { lat: tLat, lng: tLng, source: 'custom' };
    }
    if (hasTrader) return { lat: tLat, lng: tLng, source: 'market' };
    if (hasMarket) return { lat: mLat, lng: mLng, source: 'market' };
    return { lat: null, lng: null, source: 'none' };
}

function createTraderPin(source: 'custom' | 'market', isFocused: boolean) {
    const bg = source === 'custom' ? '#1B6B3A' : '#F5A623';
    const size = isFocused ? 42 : 34;
    const border = isFocused ? '#111827' : '#ffffff';
    return L.divIcon({
        html: `
            <div style="position:relative;display:flex;flex-direction:column;align-items:center;">
                <div style="
                    width:${size}px;height:${size}px;background:${bg};border-radius:12px;border:3px solid ${border};
                    box-shadow:0 4px 14px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;
                ">
                    <svg xmlns="http://www.w3.org/2000/svg" width="${isFocused ? 18 : 15}" height="${isFocused ? 18 : 15}" fill="white" viewBox="0 0 24 24">
                        <path d="M20 7H4l1-4h14l1 4zm-1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8h14z"/>
                    </svg>
                </div>
                <div style="
                    width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;
                    border-top:8px solid ${bg};margin-top:-2px;
                "></div>
            </div>`,
        className: 'bg-transparent border-none',
        iconSize: [size, size + 8],
        iconAnchor: [size / 2, size + 8],
        popupAnchor: [0, -(size + 8)],
    });
}

function BoundsAndFocusController({
    points,
    focusPoint,
}: {
    points: ResolvedTraderLocation[];
    focusPoint: ResolvedTraderLocation | null;
}) {
    const map = useMap();

    useEffect(() => {
        if (focusPoint) {
            map.flyTo([focusPoint.lat, focusPoint.lng], 17, { duration: 0.7 });
            return;
        }
        if (points.length === 1) {
            map.setView([points[0].lat, points[0].lng], 16);
            return;
        }
        if (points.length > 1) {
            const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number]));
            map.fitBounds(bounds, { padding: [48, 48], maxZoom: 16 });
        }
    }, [points, focusPoint, map]);

    return null;
}

interface TradersLocationMapProps {
    traders: Trader[];
    focusTraderId?: number | null;
    onSelectTrader: (trader: Trader) => void;
}

export default function TradersLocationMap({
    traders,
    focusTraderId = null,
    onSelectTrader,
}: TradersLocationMapProps) {
    const resolved: ResolvedTraderLocation[] = useMemo(() => {
        return traders
            .map((trader) => {
                const { lat, lng, source } = resolveTraderCoords(trader);
                if (lat === null || lng === null || source === 'none') return null;
                return { trader, lat, lng, source };
            })
            .filter((x): x is ResolvedTraderLocation => x !== null);
    }, [traders]);

    const unpinnedCount = traders.length - resolved.length;
    const customCount = resolved.filter((r) => r.source === 'custom').length;
    const marketCount = resolved.filter((r) => r.source === 'market').length;

    const focusPoint = useMemo(
        () => resolved.find((r) => r.trader.id === focusTraderId) ?? null,
        [resolved, focusTraderId]
    );

    const defaultCenter: [number, number] = focusPoint
        ? [focusPoint.lat, focusPoint.lng]
        : resolved[0]
            ? [resolved[0].lat, resolved[0].lng]
            : [-1.2921, 36.8219];

    if (resolved.length === 0) {
        return (
            <div className="bg-white border border-gray-100 rounded-3xl p-12 text-center shadow-sm">
                <MapPin size={40} className="mx-auto text-gray-300 mb-3" />
                <p className="text-sm font-black text-green-950 uppercase tracking-tight">No Mapped Traders</p>
                <p className="text-xs text-text-muted mt-1">
                    None of the currently filtered traders have GPS or market coordinates set.
                </p>
            </div>
        );
    }

    return (
        <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
            {/* Legend Bar */}
            <div className="px-4 py-3 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2 text-[10px] font-black uppercase tracking-wider">
                <div className="flex flex-wrap items-center gap-3">
                    <span className="flex items-center gap-1.5 text-green-800">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#1B6B3A]" />
                        Custom Stall Pin ({customCount})
                    </span>
                    <span className="flex items-center gap-1.5 text-amber-700">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#F5A623]" />
                        Market Center ({marketCount})
                    </span>
                    {unpinnedCount > 0 && (
                        <span className="text-rose-600">
                            No Coords ({unpinnedCount})
                        </span>
                    )}
                </div>
                <span className="text-text-muted">{resolved.length} plotted</span>
            </div>

            <div className="h-[460px] sm:h-[540px] w-full relative z-0">
                <MapContainer
                    center={defaultCenter}
                    zoom={13}
                    scrollWheelZoom
                    className="h-full w-full"
                    style={{ zIndex: 0 }}
                >
                    <TileLayer
                        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />
                    <BoundsAndFocusController points={resolved} focusPoint={focusPoint} />

                    {resolved.map(({ trader, lat, lng, source }) => (
                        <Marker
                            key={trader.id}
                            position={[lat, lng]}
                            icon={createTraderPin(source, trader.id === focusTraderId)}
                        >
                            <Popup minWidth={210}>
                                <div className="space-y-2 font-sans">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <p className="font-black text-green-950 text-xs uppercase leading-tight">
                                                {trader.business_name}
                                            </p>
                                            <p className="text-[11px] text-gray-500 mt-0.5">
                                                {trader.user?.name || 'Unknown Owner'}
                                            </p>
                                        </div>
                                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                                            source === 'custom'
                                                ? 'bg-green-100 text-green-800'
                                                : 'bg-amber-100 text-amber-800'
                                        }`}>
                                            {source === 'custom' ? 'Exact Pin' : 'Market'}
                                        </span>
                                    </div>

                                    <div className="text-[10px] text-gray-600 space-y-0.5 border-t border-gray-100 pt-1.5">
                                        <p className="flex items-center gap-1">
                                            <Store size={11} className="text-brand-600" />
                                            {trader.market?.name || 'Unassigned'}
                                            {trader.stall?.stall_number ? ` · Stall ${trader.stall.stall_number}` : ''}
                                        </p>
                                        <p className="font-mono text-[10px] text-gray-500">
                                            {lat.toFixed(6)}, {lng.toFixed(6)}
                                        </p>
                                    </div>

                                    <div className="flex gap-1.5 pt-1">
                                        <button
                                            type="button"
                                            onClick={() => onSelectTrader(trader)}
                                            className="flex-1 h-8 px-2 bg-green-950 text-white rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1"
                                        >
                                            <ShieldCheck size={11} /> Inspect
                                        </button>
                                        <a
                                            href={`https://www.google.com/maps?q=${lat},${lng}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="h-8 px-2 bg-gray-100 text-gray-700 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1 hover:bg-gray-200"
                                        >
                                            <ExternalLink size={11} />
                                        </a>
                                    </div>
                                </div>
                            </Popup>
                        </Marker>
                    ))}
                </MapContainer>
            </div>
        </div>
    );
}
