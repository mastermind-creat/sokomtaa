'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, Store } from 'lucide-react';

// Fix Leaflet default icon URLs in Next.js bundler
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

const stallPinIcon = L.divIcon({
    html: `
        <div style="position:relative;display:flex;flex-direction:column;align-items:center;">
            <div style="
                width:38px;height:38px;background:#1B6B3A;border-radius:12px;border:3px solid #ffffff;
                box-shadow:0 4px 14px rgba(27,107,58,0.45);display:flex;align-items:center;justify-content:center;
            ">
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                    <circle cx="12" cy="10" r="3"/>
                </svg>
            </div>
            <div style="
                width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;
                border-top:8px solid #1B6B3A;margin-top:-2px;
            "></div>
        </div>`,
    className: 'bg-transparent border-none',
    iconSize: [38, 46],
    iconAnchor: [19, 46],
    popupAnchor: [0, -46],
});

const marketRefIcon = L.divIcon({
    html: `
        <div style="position:relative;display:flex;flex-direction:column;align-items:center;">
            <div style="
                width:30px;height:30px;background:#F5A623;border-radius:10px;border:2.5px solid #ffffff;
                box-shadow:0 3px 10px rgba(245,166,35,0.4);display:flex;align-items:center;justify-content:center;
            ">
                <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" fill="white" viewBox="0 0 24 24">
                    <path d="M20 7H4l1-4h14l1 4zm-1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8h14z"/>
                </svg>
            </div>
        </div>`,
    className: 'bg-transparent border-none',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -18],
});

function MapClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
    useMapEvents({
        click(e) {
            onPick(
                Number(e.latlng.lat.toFixed(6)),
                Number(e.latlng.lng.toFixed(6))
            );
        },
    });
    return null;
}

function MapCenterUpdater({ center, trigger }: { center: [number, number]; trigger: number }) {
    const map = useMap();
    const prevTrigger = useRef(trigger);
    useEffect(() => {
        if (prevTrigger.current !== trigger) {
            map.flyTo(center, Math.max(map.getZoom(), 16), { duration: 0.6 });
            prevTrigger.current = trigger;
        }
    }, [center, trigger, map]);
    return null;
}

interface StallLocationPickerMapProps {
    latitude: number | null;
    longitude: number | null;
    marketLatitude?: number | null;
    marketLongitude?: number | null;
    marketName?: string;
    stallLabel?: string;
    interactive?: boolean;
    heightClassName?: string;
    hintText?: string;
    pinLegendLabel?: string;
    centerLabel?: string;
    onChange?: (lat: number, lng: number) => void;
}

export default function StallLocationPickerMap({
    latitude,
    longitude,
    marketLatitude = null,
    marketLongitude = null,
    marketName,
    stallLabel = 'Your Stall',
    interactive = true,
    heightClassName = 'h-64 sm:h-72',
    hintText = 'Tap anywhere on the map or drag the green pin to set your exact stall location.',
    pinLegendLabel = 'Stall Pin',
    centerLabel = 'Stall',
    onChange,
}: StallLocationPickerMapProps) {
    const [flyState, setFlyState] = React.useState<{ center: [number, number]; trigger: number }>({
        center: [-1.2921, 36.8219],
        trigger: 0,
    });

    const hasStall = latitude !== null && longitude !== null && Number.isFinite(latitude) && Number.isFinite(longitude) && (latitude !== 0 || longitude !== 0);
    const hasMarket = marketLatitude !== null && marketLongitude !== null && Number.isFinite(marketLatitude) && Number.isFinite(marketLongitude) && (marketLatitude !== 0 || marketLongitude !== 0);

    const initialCenter: [number, number] = useMemo(() => {
        if (hasStall) return [latitude!, longitude!];
        if (hasMarket) return [marketLatitude!, marketLongitude!];
        return [-1.2921, 36.8219]; // Nairobi CBD default view when nothing pinned yet
    }, [hasStall, hasMarket, latitude, longitude, marketLatitude, marketLongitude]);

    const showConnector = useMemo(() => {
        if (!hasStall || !hasMarket) return false;
        return Math.abs(latitude! - marketLatitude!) > 0.0001 || Math.abs(longitude! - marketLongitude!) > 0.0001;
    }, [hasStall, hasMarket, latitude, longitude, marketLatitude, marketLongitude]);

    const eventHandlers = useMemo(
        () => ({
            dragend(e: L.DragEndEvent) {
                if (!interactive || !onChange) return;
                const pos = e.target.getLatLng();
                onChange(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
            },
        }),
        [interactive, onChange]
    );

    const flyTo = (coords: [number, number]) => {
        setFlyState((prev) => ({ center: coords, trigger: prev.trigger + 1 }));
    };

    return (
        <div className="relative rounded-2xl overflow-hidden border border-gray-200 bg-gray-100 shadow-inner">
            <div className={`${heightClassName} w-full relative z-0`}>
                <MapContainer
                    center={initialCenter}
                    zoom={hasStall ? 17 : hasMarket ? 16 : 13}
                    scrollWheelZoom={interactive}
                    className="h-full w-full"
                    style={{ zIndex: 0 }}
                >
                    <TileLayer
                        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />

                    {interactive && onChange && <MapClickHandler onPick={onChange} />}
                    <MapCenterUpdater center={flyState.center} trigger={flyState.trigger} />

                    {showConnector && (
                        <Polyline
                            positions={[
                                [marketLatitude!, marketLongitude!],
                                [latitude!, longitude!],
                            ]}
                            pathOptions={{ color: '#1B6B3A', weight: 2, dashArray: '6 6', opacity: 0.7 }}
                        />
                    )}

                    {hasMarket && (
                        <Marker position={[marketLatitude!, marketLongitude!]} icon={marketRefIcon}>
                            <Popup>
                                <div className="text-xs font-sans">
                                    <p className="font-bold text-amber-700">{marketName || 'Market Center'}</p>
                                    <p className="text-gray-500 font-mono text-[10px] mt-0.5">
                                        {marketLatitude!.toFixed(6)}, {marketLongitude!.toFixed(6)}
                                    </p>
                                </div>
                            </Popup>
                        </Marker>
                    )}

                    {hasStall && (
                        <Marker
                            position={[latitude!, longitude!]}
                            icon={stallPinIcon}
                            draggable={interactive && !!onChange}
                            eventHandlers={eventHandlers}
                        >
                            <Popup>
                                <div className="text-xs font-sans">
                                    <p className="font-bold text-green-900">{stallLabel}</p>
                                    <p className="text-gray-500 font-mono text-[10px] mt-0.5">
                                        {latitude!.toFixed(6)}, {longitude!.toFixed(6)}
                                    </p>
                                    {interactive && (
                                        <p className="text-[10px] text-green-700 mt-1">Drag pin or tap map to adjust</p>
                                    )}
                                </div>
                            </Popup>
                        </Marker>
                    )}
                </MapContainer>
            </div>

            {/* Map Overlay Controls */}
            <div className="absolute top-2.5 right-2.5 z-[400] flex flex-col gap-1.5">
                {hasStall && (
                    <button
                        type="button"
                        onClick={() => flyTo([latitude!, longitude!])}
                        className="h-9 px-2.5 bg-white/95 backdrop-blur border border-gray-200 rounded-xl shadow-sm flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-green-950 hover:bg-green-50 active:scale-95 transition-all"
                        title="Center on stall"
                    >
                        <Crosshair size={13} className="text-brand-600" />
                        {centerLabel}
                    </button>
                )}
                {hasMarket && (
                    <button
                        type="button"
                        onClick={() => flyTo([marketLatitude!, marketLongitude!])}
                        className="h-9 px-2.5 bg-white/95 backdrop-blur border border-gray-200 rounded-xl shadow-sm flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-800 hover:bg-amber-50 active:scale-95 transition-all"
                        title="Center on market"
                    >
                        <Store size={13} className="text-amber-500" />
                        Market
                    </button>
                )}
            </div>

            {interactive && (
                <div className="px-3 py-2 bg-white/95 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold text-gray-500">
                    <span>{hintText}</span>
                    <div className="flex items-center gap-3 shrink-0">
                        <span className="flex items-center gap-1 text-green-800">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#1B6B3A] inline-block" /> {pinLegendLabel}
                        </span>
                        {hasMarket && (
                            <span className="flex items-center gap-1 text-amber-700">
                                <span className="w-2.5 h-2.5 rounded-full bg-[#F5A623] inline-block" /> Market
                            </span>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
