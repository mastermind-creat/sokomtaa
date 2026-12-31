'use client';

import React, { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Camera, Store, Clock, Phone, Upload, User,
    Key, Save, Eye, EyeOff, Loader2, ShieldCheck,
    FileText, ChevronRight, AlertCircle, CheckCircle2,
    BadgeCheck, XCircle, ShoppingBag, Navigation2, MapPin, Lock
} from 'lucide-react';
import api from '@/lib/api';
import { ApiResponse, User as UserType } from '@/types';
import DeliveryDefaultsCard from '@/components/resident/DeliveryDefaultsCard';

import { useUIStore } from '@/store/uiStore';
import { uploadToCloudinary } from '@/lib/cloudinary';
import { useAuthStore } from '@/store/authStore';

import Image from 'next/image';
import dynamic from 'next/dynamic';
import { toast } from 'sonner';

const StallLocationPickerMap = dynamic(() => import('@/components/map/StallLocationPickerMap'), {
    ssr: false,
    loading: () => (
        <div className="h-64 sm:h-72 rounded-2xl bg-gray-100 border border-gray-200 animate-pulse flex items-center justify-center text-xs font-bold text-gray-400">
            Loading map…
        </div>
    ),
});

interface TraderProfile {
    business_name: string;
    business_name_sw: string;
    description: string;
    mpesa_number: string;
    opening_time: string;
    closing_time: string;
    is_open: boolean;
    permit_number: string;
    stall_type: 'managed' | 'independent';
    latitude: number | null;
    longitude: number | null;
    id_front_url: string | null;
    id_back_url: string | null;
    selfie_url: string | null;
    banner_url: string | null;
    avatar_url: string | null;
    permit_image_url: string | null;
    verification_status: 'unverified' | 'pending' | 'verified' | 'rejected';
    rejection_reason: string | null;
    user: { name: string; phone: string; email: string; };
    market?: { id: number; name: string; latitude?: string | number | null; longitude?: string | number | null };
    stall?: { stall_number: string; block?: string; zone?: string };
}

function FormField({ label, id, children, error }: { label: string; id: string; children: React.ReactNode; error?: string }) {
    return (
        <div className="space-y-2">
            <label htmlFor={id} className="block text-sm font-bold text-green-900">{label}</label>
            {children}
            {error && <p className="text-red-500 text-xs font-bold">{error}</p>}
        </div>
    );
}

// Camera Modal for Document Scanning
function CameraModal({ onCapture, onClose }: { onCapture: (file: File) => void, onClose: () => void }) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [stream, setStream] = useState<MediaStream | null>(null);
    const [isStarting, setIsStarting] = useState(true);

    React.useEffect(() => {
        let currentStream: MediaStream | null = null;
        const start = async () => {
            try {
                const s = await navigator.mediaDevices.getUserMedia({ 
                    video: { 
                        facingMode: 'environment',
                        width: { ideal: 1920 },
                        height: { ideal: 1080 }
                    } 
                });
                currentStream = s;
                setStream(s);
                if (videoRef.current) videoRef.current.srcObject = s;
                setIsStarting(false);
            } catch (err) {
                console.error('Camera access failed:', err);
                onClose();
            }
        };
        start();
        return () => {
            if (currentStream) {
                currentStream.getTracks().forEach(t => t.stop());
            }
        };
    }, [onClose]);

    const capture = () => {
        if (!videoRef.current) return;
        const canvas = document.createElement('canvas');
        canvas.width = videoRef.current.videoWidth;
        canvas.height = videoRef.current.videoHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        
        ctx.drawImage(videoRef.current, 0, 0);
        canvas.toBlob((blob) => {
            if (blob) {
                const file = new File([blob], `scan_${Date.now()}.jpg`, { type: 'image/jpeg' });
                onCapture(file);
                onClose();
            }
        }, 'image/jpeg', 0.9);
    };

    return (
        <div className="fixed inset-0 z-[150] bg-black flex flex-col animate-in fade-in duration-300">
            <div className="relative flex-1 flex items-center justify-center overflow-hidden">
                {isStarting && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-white gap-4">
                        <Loader2 className="animate-spin" size={48} />
                        <p className="font-black tracking-widest text-xs uppercase">Initializing Camera...</p>
                    </div>
                )}
                <video 
                    ref={videoRef} 
                    autoPlay 
                    playsInline 
                    className={`w-full h-full object-cover transition-opacity duration-500 ${isStarting ? 'opacity-0' : 'opacity-100'}`} 
                />
                
                {/* Guide Overlay */}
                <div className="absolute inset-0 border-[40px] border-black/40 pointer-events-none flex items-center justify-center">
                    <div className="w-full aspect-[4/3] border-2 border-white/50 rounded-3xl relative">
                        <div className="absolute -top-1 -left-1 w-8 h-8 border-t-4 border-l-4 border-brand-500 rounded-tl-xl" />
                        <div className="absolute -top-1 -right-1 w-8 h-8 border-t-4 border-r-4 border-brand-500 rounded-tr-xl" />
                        <div className="absolute -bottom-1 -left-1 w-8 h-8 border-b-4 border-l-4 border-brand-500 rounded-bl-xl" />
                        <div className="absolute -bottom-1 -right-1 w-8 h-8 border-b-4 border-r-4 border-brand-500 rounded-br-xl" />
                    </div>
                </div>
            </div>

            <div className="bg-green-950 p-8 pb-12 flex items-center justify-between relative">
                <button 
                    onClick={onClose}
                    className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center text-white hover:bg-white/20 transition-all"
                >
                    <XCircle size={24} />
                </button>

                <button 
                    onClick={capture}
                    className="w-20 h-20 rounded-full bg-white border-[6px] border-brand-500 shadow-2xl flex items-center justify-center active:scale-90 transition-all group"
                >
                    <div className="w-12 h-12 rounded-full bg-brand-500 group-hover:scale-110 transition-all" />
                </button>

                <div className="w-12" />

                <div className="absolute top-4 left-1/2 -translate-x-1/2 text-[10px] font-black text-brand-300 uppercase tracking-widest">
                    Position Document in Frame
                </div>
            </div>
        </div>
    );
}

// Helper: extract first readable message from a Laravel error response
function extractError(err: unknown): string {
    const e = err as { message?: string; errors?: Record<string, string[]> };
    if (e?.errors) {
        const first = Object.values(e.errors)[0];
        if (first?.length) return first[0];
    }
    return e?.message || 'Something went wrong. Please try again.';
}

// ── LocationSection sub-component ────────────────────────────────────────────
// Shown to independent traders so they can pin their stall's coordinates.
// Uses browser Geolocation API (high accuracy). The detected coords are
// stored in parent form state and saved alongside the next profile save.
interface LocationSectionProps {
    latitude: number | null;
    longitude: number | null;
    marketLatitude?: string | number | null;
    marketLongitude?: string | number | null;
    marketName?: string;
    stallLabel?: string;
    hasUnsavedLocation?: boolean;
    isSavingLocation?: boolean;
    showDirectSave?: boolean;
    isManaged?: boolean;
    onCoordsChange: (lat: number, lng: number) => void;
    onSaveLocation?: () => void;
}

function toFiniteCoord(val: string | number | null | undefined): number | null {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    return Number.isFinite(n) && n !== 0 ? n : null;
}

function LocationSection({
    latitude,
    longitude,
    marketLatitude = null,
    marketLongitude = null,
    marketName,
    stallLabel,
    hasUnsavedLocation = false,
    isSavingLocation = false,
    showDirectSave = false,
    isManaged = false,
    onCoordsChange,
    onSaveLocation,
}: LocationSectionProps) {
    const [isLocating, setIsLocating] = React.useState(false);
    const [locError, setLocError] = React.useState<string | null>(null);
    const [justDetected, setJustDetected] = React.useState(false);
    const [showManual, setShowManual] = React.useState(false);
    const [latInput, setLatInput] = React.useState(latitude !== null ? String(latitude) : '');
    const [lngInput, setLngInput] = React.useState(longitude !== null ? String(longitude) : '');

    React.useEffect(() => {
        setLatInput(latitude !== null ? String(latitude) : '');
        setLngInput(longitude !== null ? String(longitude) : '');
    }, [latitude, longitude]);

    const parsedLat = toFiniteCoord(latitude);
    const parsedLng = toFiniteCoord(longitude);
    const parsedMarketLat = toFiniteCoord(marketLatitude);
    const parsedMarketLng = toFiniteCoord(marketLongitude);

    const hasCoords = parsedLat !== null && parsedLng !== null;
    const hasMarketCoords = parsedMarketLat !== null && parsedMarketLng !== null;

    const isMatchingMarket =
        hasCoords &&
        hasMarketCoords &&
        Math.abs(parsedLat! - parsedMarketLat!) < 0.00015 &&
        Math.abs(parsedLng! - parsedMarketLng!) < 0.00015;

    const effectiveLat = parsedLat ?? parsedMarketLat;
    const effectiveLng = parsedLng ?? parsedMarketLng;

    const detect = () => {
        if (!navigator.geolocation) {
            setLocError('Your browser does not support location services.');
            return;
        }
        setIsLocating(true);
        setLocError(null);
        setJustDetected(false);

        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const lat = Number(pos.coords.latitude.toFixed(6));
                const lng = Number(pos.coords.longitude.toFixed(6));
                onCoordsChange(lat, lng);
                setIsLocating(false);
                setJustDetected(true);
                setTimeout(() => setJustDetected(false), 5000);
            },
            (err) => {
                setIsLocating(false);
                if (err.code === err.PERMISSION_DENIED) {
                    setLocError('Location access denied. Allow it in your browser settings, or tap the map below to place your pin manually.');
                } else if (err.code === err.TIMEOUT) {
                    setLocError('Location timed out. Try again outdoors or tap the map below to pin your stall.');
                } else {
                    setLocError('Could not determine your location. Tap the map below to pin your stall manually.');
                }
            },
            { timeout: 12000, maximumAge: 60000, enableHighAccuracy: true }
        );
    };

    const applyManualCoords = () => {
        const lat = Number(latInput);
        const lng = Number(lngInput);
        if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
            setLocError('Latitude must be a number between -90 and 90.');
            return;
        }
        if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
            setLocError('Longitude must be a number between -180 and 180.');
            return;
        }
        setLocError(null);
        onCoordsChange(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
        toast.success('Pin moved to entered coordinates');
    };

    const sourceBadge = isManaged
        ? { label: 'Admin Allocated', className: 'bg-blue-100 text-blue-800 border-blue-200' }
        : hasCoords
            ? isMatchingMarket
                ? { label: 'Market Default', className: 'bg-amber-100 text-amber-800 border-amber-200' }
                : { label: 'Custom Stall Pin', className: 'bg-green-100 text-green-800 border-green-200' }
            : hasMarketCoords
                ? { label: 'Using Market Center', className: 'bg-amber-100 text-amber-800 border-amber-200' }
                : { label: 'Not Pinned', className: 'bg-rose-100 text-rose-700 border-rose-200' };

    return (
        <section className="bg-white rounded-[2.5rem] border border-gray-100 shadow-sm p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h3 className="text-lg font-black text-green-950 flex items-center gap-2.5">
                        {isManaged ? <Lock className="text-blue-600 shrink-0" size={20} /> : <MapPin className="text-brand-600 shrink-0" />} Your Stall Location
                    </h3>
                    <p className="text-xs sm:text-sm text-gray-500 font-medium mt-1.5 leading-relaxed max-w-xl">
                        {isManaged
                            ? 'Your stall sits inside a county-managed market. Its GPS coordinates are locked to the market location assigned by the admin when allocating your stall.'
                            : 'Your pinned location is used to calculate accurate delivery fees and help customers & riders find your exact stall.'}
                    </p>
                </div>
                <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border shrink-0 flex items-center gap-1.5 ${sourceBadge.className}`}>
                    {isManaged && <Lock size={11} />}
                    {sourceBadge.label}
                </span>
            </div>

            {/* Interactive Map Picker (read-only for managed traders) */}
            <StallLocationPickerMap
                latitude={effectiveLat}
                longitude={effectiveLng}
                marketLatitude={parsedMarketLat}
                marketLongitude={parsedMarketLng}
                marketName={marketName}
                stallLabel={stallLabel || 'Your Stall'}
                interactive={!isManaged}
                onChange={isManaged ? undefined : (lat, lng) => {
                    setLocError(null);
                    onCoordsChange(lat, lng);
                }}
            />

            {/* Current coordinates readout */}
            <div className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${isManaged ? 'bg-blue-50/70 border-blue-100' : hasCoords ? 'bg-green-50 border-green-100' : hasMarketCoords ? 'bg-amber-50 border-amber-100' : 'bg-rose-50 border-rose-100'}`}>
                <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 ${isManaged ? 'bg-blue-600' : hasCoords ? 'bg-brand-600' : hasMarketCoords ? 'bg-amber-500' : 'bg-rose-500'}`}>
                        {isManaged ? <Lock size={18} /> : hasCoords ? <CheckCircle2 size={20} /> : <MapPin size={20} />}
                    </div>
                    <div className="min-w-0">
                        <p className="text-xs font-black text-green-950">
                            {isManaged
                                ? `Locked to ${marketName || 'Allocated Market'}`
                                : hasCoords ? 'Stall Coordinates Set' : hasMarketCoords ? 'Fallback to Market Coordinates' : 'No Location Pinned Yet'}
                        </p>
                        <p className="text-[11px] font-mono text-gray-700 mt-0.5 truncate">
                            {effectiveLat !== null && effectiveLng !== null
                                ? `${effectiveLat.toFixed(6)}, ${effectiveLng.toFixed(6)}`
                                : isManaged
                                    ? 'Waiting for county admin to pin the market location'
                                    : 'Tap the map or detect GPS to set your pin'}
                        </p>
                    </div>
                </div>
                {!isManaged && (
                    <button
                        type="button"
                        onClick={() => setShowManual((v) => !v)}
                        className="text-[11px] font-black uppercase tracking-wider text-brand-700 hover:text-brand-800 px-3 py-1.5 rounded-xl bg-white border border-gray-200 active:scale-95 transition-all"
                    >
                        {showManual ? 'Hide Manual' : 'Edit Coords'}
                    </button>
                )}
            </div>

            {isManaged ? (
                <div className="p-4 rounded-2xl bg-blue-50 border border-blue-100 flex gap-3 items-start">
                    <ShieldCheck size={18} className="text-blue-600 shrink-0 mt-0.5" />
                    <p className="text-xs sm:text-sm text-blue-950 font-medium leading-relaxed">
                        Only independent stall traders can move their own pin. If your market or stall coordinates need correction, please contact your county market administrator.
                    </p>
                </div>
            ) : (
                <>
                    {/* Manual lat/lng editor */}
                    {showManual && (
                        <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100 space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1">
                                    <label htmlFor="stall-lat" className="text-[10px] font-black uppercase tracking-wider text-gray-500">Latitude</label>
                                    <input
                                        id="stall-lat"
                                        type="number"
                                        step="any"
                                        value={latInput}
                                        onChange={(e) => setLatInput(e.target.value)}
                                        placeholder="-1.287400"
                                        className="w-full h-11 px-3.5 bg-white border border-gray-200 rounded-xl font-mono text-sm font-bold focus:outline-none focus:border-brand-600"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label htmlFor="stall-lng" className="text-[10px] font-black uppercase tracking-wider text-gray-500">Longitude</label>
                                    <input
                                        id="stall-lng"
                                        type="number"
                                        step="any"
                                        value={lngInput}
                                        onChange={(e) => setLngInput(e.target.value)}
                                        placeholder="36.835800"
                                        className="w-full h-11 px-3.5 bg-white border border-gray-200 rounded-xl font-mono text-sm font-bold focus:outline-none focus:border-brand-600"
                                    />
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={applyManualCoords}
                                className="h-10 px-4 bg-green-950 text-white rounded-xl text-[11px] font-black uppercase tracking-wider hover:bg-green-900 active:scale-95 transition-all"
                            >
                                Apply Coordinates
                            </button>
                        </div>
                    )}

                    {/* Success flash */}
                    {justDetected && (
                        <div className="p-3 bg-brand-50 border border-brand-100 rounded-2xl text-xs sm:text-sm font-bold text-brand-700 flex items-center gap-2">
                            <Navigation2 size={16} className="shrink-0" /> GPS pin detected! Save below to apply it to delivery fee calculations.
                        </div>
                    )}

                    {/* Error */}
                    {locError && (
                        <div className="p-3 bg-red-50 border border-red-100 rounded-2xl text-xs sm:text-sm font-bold text-red-700 flex items-center gap-2">
                            <AlertCircle size={16} className="shrink-0" /> <span>{locError}</span>
                        </div>
                    )}

                    {/* Action buttons */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                            type="button"
                            onClick={detect}
                            disabled={isLocating}
                            className="h-12 flex items-center justify-center gap-2.5 bg-brand-600 text-white rounded-2xl font-black text-xs uppercase tracking-wider shadow-lg shadow-brand-200 hover:bg-brand-700 active:scale-95 transition-all disabled:opacity-60"
                        >
                            {isLocating
                                ? <><Loader2 size={17} className="animate-spin" /> Detecting GPS…</>
                                : <><Navigation2 size={17} /> {hasCoords ? 'Use My Live GPS' : 'Detect My Location'}</>
                            }
                        </button>

                        {hasMarketCoords && (
                            <button
                                type="button"
                                onClick={() => {
                                    onCoordsChange(Number(parsedMarketLat!.toFixed(6)), Number(parsedMarketLng!.toFixed(6)));
                                    toast.success(`Pin snapped to ${marketName || 'market'} center`);
                                }}
                                className="h-12 flex items-center justify-center gap-2 bg-amber-50 text-amber-800 border border-amber-200 rounded-2xl font-black text-xs uppercase tracking-wider hover:bg-amber-100 active:scale-95 transition-all"
                            >
                                <Store size={16} /> Use Market Center
                            </button>
                        )}
                    </div>

                    {showDirectSave && hasUnsavedLocation && onSaveLocation && (
                        <button
                            type="button"
                            onClick={onSaveLocation}
                            disabled={isSavingLocation}
                            className="w-full h-12 flex items-center justify-center gap-2 bg-green-950 text-white rounded-2xl font-black text-xs uppercase tracking-wider shadow-lg hover:bg-green-900 active:scale-95 transition-all disabled:opacity-60"
                        >
                            {isSavingLocation ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                            {isSavingLocation ? 'Saving Location…' : 'Save Stall Location'}
                        </button>
                    )}
                </>
            )}
        </section>
    );
}
// ─────────────────────────────────────────────────────────────────────────────

export default function TraderProfilePage() {
    const router = useRouter();
    const queryClient = useQueryClient();
    const [saved, setSaved] = useState(false);
    const [activeTab, setActiveTab] = useState<'business' | 'kyc' | 'account'>('business');
    const [showChangePassword, setShowChangePassword] = useState(false);
    const [pwForm, setPwForm] = useState({ current: '', newPw: '', confirm: '' });
    const [showPw, setShowPw] = useState({ current: false, newPw: false, confirm: false });
    const [kycFiles, setKycFiles] = useState<{ id_front?: File, id_back?: File, permit?: File }>({});
    const [formError, setFormError] = useState<string | null>(null);
    const [isUploadingAvatarSetup, setIsUploadingAvatarSetup] = useState(false);
    const [isUploadingBannerSetup, setIsUploadingBannerSetup] = useState(false);
    
    const [isDeletingAccount, setIsDeletingAccount] = useState(false);
    const [deletionPassword, setDeletionPassword] = useState('');
    const [deletionError, setDeletionError] = useState<string | null>(null);

    const [activeCamera, setActiveCamera] = useState<null | 'id_front' | 'id_back' | 'permit'>(null);

    const avatarInputRef = useRef<HTMLInputElement>(null);
    const bannerInputRef = useRef<HTMLInputElement>(null);
    const permitInputRef = useRef<HTMLInputElement>(null);

    const { setPageTitle } = useUIStore();
    const { user: authUser, refreshUser } = useAuthStore();
    
    React.useEffect(() => {
        setPageTitle('Profile Management');
        refreshUser();
    }, [setPageTitle, refreshUser]);

    const { data: profile, isLoading, error: profileError } = useQuery<TraderProfile, { message: string, code: string }>({
        queryKey: ['trader-profile-full'],
        queryFn: async () => {
            const res = await api.get<never, ApiResponse<TraderProfile>>('/trader/me');
            return res.data;
        },
        retry: false
    });

    const { data: userProfile } = useQuery<UserType>({
        queryKey: ['profile'],
        queryFn: async () => {
            const res = await api.get<never, ApiResponse<UserType>>('/profile');
            return res.data;
        },
        retry: false,
    });

    // Fetch markets for the dropdown
    const { data: markets } = useQuery({
        queryKey: ['markets-list'],
        queryFn: async () => {
            const res = await api.get<never, ApiResponse<Array<{ id: number; name: string }>>>('/markets');
            return res.data;
        }
    });

    const isFirstTimeSetup = profileError?.code === 'NOT_FOUND';
    const isAllocated = !!profile?.stall?.stall_number;

    const [form, setForm] = useState<Partial<TraderProfile & { market_id: number; stall_number: string }>>({});
    
    // Default values from profile when available
    const initialMarketId = profile?.market?.id;
    const initialStallNumber = profile?.stall?.stall_number;

    const current: Partial<TraderProfile & { market_id: number; stall_number: string }> = { 
        ...profile, 
        market_id: initialMarketId,
        stall_number: initialStallNumber,
        ...form 
    };

    const { mutate: setupProfile, isPending: isSettingUp } = useMutation({
        mutationFn: (data: Partial<TraderProfile & { market_id?: number; stall_number?: string }>) =>
            api.post('/trader/setup', data),
        onSuccess: async () => {
            setFormError(null);
            await refreshUser();
            queryClient.invalidateQueries({ queryKey: ['trader-profile-full'] });
            setSaved(true);
            setTimeout(() => {
                setSaved(false);
                router.push('/trader/dashboard');
            }, 1500);
            setForm({});
        },
        onError: (err: unknown) => setFormError(extractError(err))
    });

    const { mutate: saveProfile, isPending: isUpdating } = useMutation({
        mutationFn: (data: Partial<TraderProfile & { market_id?: number; stall_number?: string }>) => api.put('/trader/update', data),
        onSuccess: () => {
            setFormError(null);
            queryClient.invalidateQueries({ queryKey: ['trader-profile-full'] });
            useAuthStore.getState().refreshUser();
            setSaved(true);
            setTimeout(() => setSaved(false), 2500);
            setForm({});
        },
        onError: (err: unknown) => setFormError(extractError(err))
    });

    const { mutate: deleteAccount, isPending: isDeleting } = useMutation({
        mutationFn: (password: string) => api.delete('/profile', { data: { password } }),
        onSuccess: () => {
            useAuthStore.getState().logout();
            router.push('/login');
        },
        onError: (err: unknown) => setDeletionError(extractError(err))
    });

    const { mutate: uploadAvatar, isPending: isUploadingAvatar } = useMutation({
        mutationFn: async (file: File) => {
            const url = await uploadToCloudinary(file, 'traders/logos');
            return api.put('/trader/update', { avatar_url: url });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['trader-profile-full'] });
            useAuthStore.getState().refreshUser();
        },
        onError: (err: unknown) => setFormError(extractError(err))
    });

    const { mutate: uploadBanner, isPending: isUploadingBanner } = useMutation({
        mutationFn: async (file: File) => {
            const url = await uploadToCloudinary(file, 'traders/banners');
            return api.put('/trader/update', { banner_url: url });
        },
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['trader-profile-full'] }),
        onError: (err: unknown) => setFormError(extractError(err))
    });

    const { mutate: uploadPermit, isPending: isUploadingPermit } = useMutation({
        mutationFn: async (file: File) => {
            const url = await uploadToCloudinary(file, 'traders/permits');
            return api.put('/trader/update', { permit_image_url: url });
        },
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['trader-profile-full'] }),
        onError: (err: unknown) => setFormError(extractError(err))
    });

    const { mutate: submitKyc, isPending: isSubmittingKyc } = useMutation({
        mutationFn: async (data: { id_front: File; id_back: File }) => {
            const [id_front_url, id_back_url] = await Promise.all([
                uploadToCloudinary(data.id_front, 'traders/kyc'),
                uploadToCloudinary(data.id_back, 'traders/kyc')
            ]);
            return api.post('/trader/kyc/update-urls', { id_front_url, id_back_url });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['trader-profile-full'] });
            setFormError(null);
            setKycFiles({});
        },
        onError: (err: unknown) => setFormError(extractError(err))
    });

    const isPending = isSettingUp || isUpdating || isSubmittingKyc || isUploadingAvatar || isUploadingBanner || isUploadingPermit || isUploadingAvatarSetup || isUploadingBannerSetup;

    // During first-time setup, store uploaded URL in form state (no profile exists yet).
    // For existing profiles, update backend immediately.
    const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (isFirstTimeSetup) {
            setIsUploadingAvatarSetup(true);
            try {
                const url = await uploadToCloudinary(file, 'traders/logos');
                setForm(f => ({ ...f, avatar_url: url }));
            } catch (err) { setFormError(extractError(err)); }
            finally { setIsUploadingAvatarSetup(false); }
        } else {
            uploadAvatar(file);
        }
    };

    const handleBannerChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (isFirstTimeSetup) {
            setIsUploadingBannerSetup(true);
            try {
                const url = await uploadToCloudinary(file, 'traders/banners');
                setForm(f => ({ ...f, banner_url: url }));
            } catch (err) { setFormError(extractError(err)); }
            finally { setIsUploadingBannerSetup(false); }
        } else {
            uploadBanner(file);
        }
    };

    const handlePermitChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        uploadPermit(file);
    };

    const set = (key: keyof (TraderProfile & { market_id: number; stall_number: string }), value: string | number | boolean | null) => {
        setFormError(null);
        setForm(f => ({ ...f, [key]: value }));
    };

    if (isLoading) {
        return (
            <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
                <div className="h-48 bg-gray-100 rounded-3xl animate-pulse" />
                <div className="h-64 bg-gray-100 rounded-3xl animate-pulse" />
            </div>
        );
    }

    const isManagedStall = !isFirstTimeSetup && current.stall_type === 'managed';
    const stallTypeLabel = isManagedStall ? 'Managed Stall' : 'Independent Stall';

    const tabs = [
        { id: 'business', label: 'Manage Stall', shortLabel: 'Stall', icon: Store },
        { id: 'kyc', label: 'Identity & KYC', shortLabel: 'KYC', icon: ShieldCheck },
        { id: 'account', label: 'Account & Delivery', shortLabel: 'Account', icon: User },
    ] as const;

    return (
        <div className="max-w-4xl mx-auto px-3 sm:px-4 py-4 sm:py-6 pb-32 sm:pb-24">
            {/* Stall Type & Status Hero Header */}
            {!isFirstTimeSetup && (
                <div className="mb-5 bg-gradient-to-br from-green-950 via-green-900 to-brand-900 rounded-3xl sm:rounded-[2.5rem] p-5 sm:p-7 text-white shadow-xl relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-48 h-48 bg-white/5 rounded-full -mr-20 -mt-20 blur-2xl" />
                    <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5 min-w-0">
                            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/15 border-2 border-white/25 overflow-hidden relative shrink-0 flex items-center justify-center text-2xl font-black">
                                {current.avatar_url ? (
                                    <Image src={current.avatar_url} alt={current.business_name || 'Stall'} fill className="object-cover" unoptimized />
                                ) : (
                                    <span>{current.business_name?.charAt(0) || 'S'}</span>
                                )}
                            </div>
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                    <span className={`px-2.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-black uppercase tracking-wider border flex items-center gap-1 ${
                                        isManagedStall
                                            ? 'bg-blue-500/25 border-blue-300/40 text-blue-100'
                                            : 'bg-emerald-500/25 border-emerald-300/40 text-emerald-100'
                                    }`}>
                                        {isManagedStall ? <Lock size={10} /> : <MapPin size={10} />}
                                        {stallTypeLabel}
                                    </span>
                                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                                        current.is_open ? 'bg-green-400/25 text-green-100' : 'bg-white/15 text-white/75'
                                    }`}>
                                        {current.is_open ? 'Open' : 'Closed'}
                                    </span>
                                </div>
                                <h2 className="text-lg sm:text-2xl font-black tracking-tight truncate">
                                    {current.business_name || 'Manage Your Stall'}
                                </h2>
                                <p className="text-xs text-brand-100/90 font-medium mt-0.5 truncate">
                                    {isManagedStall
                                        ? `${current.market?.name || 'County Market'}${current.stall?.stall_number ? ` · Stall ${current.stall.stall_number}` : ''} · Location locked by admin`
                                        : 'You control stall name, photo, exact GPS location & trading hours'}
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => router.push('/profile')}
                            className="h-11 px-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 active:scale-95 transition-all shrink-0"
                        >
                            <User size={14} /> Personal Profile
                        </button>
                    </div>
                </div>
            )}

            {/* Header / Tabs - Sticky on Mobile */}
            <div className="sticky top-0 z-40 -mx-3 sm:mx-0 px-3 sm:px-0 py-2.5 sm:py-0 bg-surface-base/95 backdrop-blur-md sm:bg-transparent sm:backdrop-blur-none border-b border-gray-100 sm:border-none mb-5 sm:mb-7">
                <div className="flex items-center gap-1 bg-gray-100/90 p-1 rounded-2xl">
                    {tabs.map(tab => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveTab(tab.id)}
                            className={`flex-1 min-h-[46px] flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-2.5 rounded-xl text-[11px] sm:text-sm font-black transition-all relative ${
                                activeTab === tab.id
                                    ? 'bg-white text-brand-600 shadow-sm border border-gray-100'
                                    : 'text-gray-500 hover:text-gray-700'
                            }`}
                        >
                            <tab.icon size={15} className={`shrink-0 ${activeTab === tab.id ? 'text-brand-600' : 'text-gray-400'}`} />
                            <span className="hidden sm:inline truncate">{tab.label}</span>
                            <span className="sm:hidden truncate">{tab.shortLabel}</span>
                        </button>
                    ))}
                </div>
            </div>

            {/* First-time Setup Banner */}
            {isFirstTimeSetup && (
                <div className="mb-5 flex items-start gap-3.5 bg-brand-50 border-2 border-brand-100 rounded-3xl p-4 sm:p-5">
                    <div className="w-10 h-10 rounded-2xl bg-brand-600 text-white flex items-center justify-center shrink-0">
                        <Store size={20} />
                    </div>
                    <div>
                        <h3 className="font-black text-green-950 text-sm">Welcome! Set up your store.</h3>
                        <p className="text-xs text-gray-500 mt-0.5 font-medium">Fill in your Business Name below and tap <strong>Complete Store Setup</strong> to get started. You can add more details later.</p>
                    </div>
                </div>
            )}

            <AnimatePresence mode="wait">
                <motion.div
                    key={activeTab}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-5 sm:space-y-6"
                >
                    {/* Tab 1: Manage Stall */}
                    {activeTab === 'business' && (
                        <div className="space-y-5 sm:space-y-6">
                            {/* Banner & Avatar Section */}
                            <section className="relative bg-white rounded-3xl sm:rounded-[2.5rem] border border-gray-100 shadow-sm overflow-hidden">
                                <div className="h-36 sm:h-44 relative">
                                    {current.banner_url ? (
                                        <Image src={current.banner_url} alt="Banner" fill className="object-cover" unoptimized />
                                    ) : (
                                        <div className="w-full h-full bg-gradient-to-br from-brand-600/15 via-brand-50 to-amber-50" />
                                    )}
                                    <div className="absolute inset-0 bg-black/15" />
                                    <button 
                                        type="button"
                                        onClick={() => bannerInputRef.current?.click()}
                                        className="absolute bottom-3 right-3 h-10 flex items-center gap-1.5 px-3.5 bg-white/95 backdrop-blur-md rounded-xl text-[11px] font-black text-brand-700 shadow-lg active:scale-95 transition-all"
                                    >
                                        <Camera size={14} />
                                        {(isUploadingBanner || isUploadingBannerSetup) ? 'Uploading...' : 'Change Cover'}
                                    </button>
                                    <input type="file" ref={bannerInputRef} onChange={handleBannerChange} className="hidden" accept="image/*" />
                                </div>

                                <div className="px-5 sm:px-6 pb-6 sm:pb-8 relative">
                                    <div className="absolute -top-11 left-5 sm:left-6">
                                        <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl sm:rounded-3xl border-4 border-white bg-white shadow-xl">
                                            <div className="w-full h-full rounded-xl sm:rounded-[1.25rem] overflow-hidden relative">
                                                {current.avatar_url ? (
                                                    <Image src={current.avatar_url} alt="Avatar" fill className="object-cover" unoptimized />
                                                ) : (
                                                    <div className="w-full h-full flex items-center justify-center text-3xl font-black text-brand-600 bg-brand-50">
                                                        {current.business_name?.charAt(0) ?? '?'}
                                                    </div>
                                                )}
                                                {(isUploadingAvatar || isUploadingAvatarSetup) && (
                                                    <div className="absolute inset-0 bg-white/80 flex items-center justify-center">
                                                        <Loader2 className="animate-spin text-brand-600" />
                                                    </div>
                                                )}
                                            </div>
                                            <button 
                                                type="button"
                                                onClick={() => avatarInputRef.current?.click()}
                                                aria-label="Change Stall Picture"
                                                className="absolute -bottom-1.5 -right-1.5 w-9 h-9 rounded-xl bg-brand-600 text-white border-2 border-white shadow-lg flex items-center justify-center active:scale-90 transition-all"
                                            >
                                                <Camera size={15} />
                                            </button>
                                            <input type="file" ref={avatarInputRef} onChange={handleAvatarChange} className="hidden" accept="image/*" />
                                        </div>
                                    </div>
                                    
                                    <div className="pt-14 sm:pt-16 grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                                        <FormField label="Stall / Business Name (English)" id="bizName">
                                            <input
                                                id="bizName"
                                                type="text"
                                                value={current.business_name ?? ''}
                                                onChange={e => set('business_name', e.target.value)}
                                                className="w-full h-12 sm:h-14 px-4 sm:px-5 bg-gray-50 border border-gray-100 rounded-2xl text-base font-bold text-green-950 focus:bg-white focus:ring-4 focus:ring-brand-600/5 focus:border-brand-600 transition-all"
                                                placeholder="e.g. Mama Mboga Fresh"
                                            />
                                        </FormField>
                                        <FormField label="Stall Name (Swahili)" id="bizNameSw">
                                            <input
                                                id="bizNameSw"
                                                type="text"
                                                value={current.business_name_sw ?? ''}
                                                onChange={e => set('business_name_sw', e.target.value)}
                                                className="w-full h-12 sm:h-14 px-4 sm:px-5 bg-gray-50 border border-gray-100 rounded-2xl text-base font-bold text-green-950 focus:bg-white focus:ring-4 focus:ring-brand-600/5 focus:border-brand-600 transition-all"
                                                placeholder="Optional Swahili name"
                                            />
                                        </FormField>
                                        <div className="md:col-span-2">
                                            <FormField label="Stall Description" id="desc">
                                                <textarea
                                                    id="desc"
                                                    value={current.description ?? ''}
                                                    onChange={e => set('description', e.target.value)}
                                                    rows={3}
                                                    className="w-full px-4 sm:px-5 py-3.5 sm:py-4 bg-gray-50 border border-gray-100 rounded-2xl text-base font-medium text-green-950 focus:bg-white focus:ring-4 focus:ring-brand-600/5 focus:border-brand-600 transition-all resize-none"
                                                    placeholder="Describe what you sell and why customers should choose you..."
                                                />
                                            </FormField>
                                        </div>
                                    </div>
                                </div>
                            </section>

                            {/* Market & Stall Section */}
                            <section className="bg-white rounded-3xl sm:rounded-[2.5rem] border border-gray-100 shadow-sm p-5 sm:p-8">
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-5 sm:mb-6">
                                    <h3 className="text-base sm:text-lg font-black text-green-950 flex items-center gap-2.5">
                                        <Store className="text-brand-600 shrink-0" size={20} /> Market &amp; Stall Details
                                    </h3>
                                    {!isFirstTimeSetup && (
                                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border flex items-center gap-1 ${
                                            isManagedStall
                                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        }`}>
                                            {isManagedStall ? <Lock size={11} /> : <MapPin size={11} />}
                                            {stallTypeLabel}
                                        </span>
                                    )}
                                </div>
                                
                                <div className="grid md:grid-cols-2 gap-6">
                                    <FormField label="Assigned Market" id="marketId">
                                        <div className="relative">
                                            <select
                                                id="marketId"
                                                disabled={isAllocated}
                                                value={current.market_id ?? ''}
                                                onChange={e => set('market_id', parseInt(e.target.value))}
                                                className="w-full h-14 px-5 bg-gray-50 border border-gray-100 rounded-2xl text-base font-bold text-green-950 focus:bg-white focus:ring-4 focus:ring-brand-600/5 focus:border-brand-600 transition-all appearance-none disabled:opacity-75 disabled:bg-gray-100 disabled:cursor-not-allowed"
                                            >
                                                <option value="">Select a market</option>
                                                {markets?.map(m => (
                                                    <option key={m.id} value={m.id}>{m.name}</option>
                                                ))}
                                            </select>
                                            <div className="absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                                <ChevronRight className="rotate-90" size={16} />
                                            </div>
                                        </div>
                                    </FormField>

                                    <FormField label="Stall Number" id="stallNum">
                                        <input
                                            id="stallNum"
                                            type="text"
                                            disabled={isAllocated}
                                            value={current.stall_number ?? ''}
                                            onChange={e => set('stall_number', e.target.value)}
                                            className="w-full h-14 px-5 bg-gray-50 border border-gray-100 rounded-2xl text-base font-bold text-green-955 focus:bg-white focus:ring-4 focus:ring-brand-600/5 focus:border-brand-600 transition-all disabled:opacity-75 disabled:bg-gray-100 disabled:cursor-not-allowed"
                                            placeholder="e.g. A1, B12"
                                        />
                                    </FormField>
                                    
                                    <div className="md:col-span-2">
                                        {isAllocated ? (
                                            <div className="p-4 rounded-2xl bg-brand-50 border border-brand-100 flex gap-3 items-start">
                                                <CheckCircle2 size={20} className="text-brand-600 shrink-0 mt-0.5" />
                                                <p className="text-sm text-brand-900 font-medium">
                                                    Your market and stall are officially allocated by the county office and cannot be changed here.
                                                </p>
                                            </div>
                                        ) : (
                                            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-100 flex gap-3 items-start">
                                                <AlertCircle size={20} className="text-amber-600 shrink-0 mt-0.5" />
                                                <p className="text-sm text-amber-900 font-medium">
                                                    Changing your stall or market may require administrative re-verification. 
                                                    Ensure you select the correct physical location.
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </section>

                            {/* Stall GPS Location Section — interactive for independent traders, locked to market coords for managed traders */}
                            <LocationSection
                                latitude={current.latitude ?? null}
                                longitude={current.longitude ?? null}
                                marketLatitude={current.market?.latitude ?? null}
                                marketLongitude={current.market?.longitude ?? null}
                                marketName={current.market?.name}
                                stallLabel={current.business_name || (current.stall?.stall_number ? `Stall ${current.stall.stall_number}` : 'Your Stall')}
                                isManaged={!isFirstTimeSetup && current.stall_type === 'managed'}
                                hasUnsavedLocation={form.latitude !== undefined || form.longitude !== undefined}
                                isSavingLocation={isUpdating}
                                showDirectSave={!isFirstTimeSetup}
                                onCoordsChange={(lat, lng) => {
                                    setForm(f => ({ ...f, latitude: lat, longitude: lng }));
                                }}
                                onSaveLocation={() => {
                                    const nextLat = form.latitude ?? current.latitude;
                                    const nextLng = form.longitude ?? current.longitude;
                                    if (nextLat !== undefined && nextLat !== null && nextLng !== undefined && nextLng !== null) {
                                        saveProfile(
                                            { latitude: Number(nextLat), longitude: Number(nextLng) },
                                            {
                                                onSuccess: () => toast.success('Stall location saved for delivery fee calculation'),
                                                onError: () => toast.error('Failed to save stall location. Please try again.'),
                                            }
                                        );
                                    }
                                }}
                            />

                            {/* Trading Hours Section */}
                            <section className="bg-white rounded-3xl sm:rounded-[2.5rem] border border-gray-100 shadow-sm p-5 sm:p-8">
                                <h3 className="text-base sm:text-lg font-black text-green-950 mb-5 flex items-center gap-2.5">
                                    <Clock className="text-brand-600 shrink-0" size={20} /> Trading Schedule
                                </h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                                    <FormField label="Opening Time" id="open">
                                        <input
                                            id="open"
                                            type="time"
                                            value={current.opening_time ?? ''}
                                            onChange={e => set('opening_time', e.target.value)}
                                            className="w-full h-12 sm:h-14 px-4 sm:px-5 bg-gray-50 border border-gray-100 rounded-2xl text-base font-bold focus:bg-white transition-all"
                                        />
                                    </FormField>
                                    <FormField label="Closing Time" id="close">
                                        <input
                                            id="close"
                                            type="time"
                                            value={current.closing_time ?? ''}
                                            onChange={e => set('closing_time', e.target.value)}
                                            className="w-full h-12 sm:h-14 px-4 sm:px-5 bg-gray-50 border border-gray-100 rounded-2xl text-base font-bold focus:bg-white transition-all"
                                        />
                                    </FormField>
                                </div>
                                <div className="mt-6 p-4 sm:p-6 bg-gray-50 rounded-2xl sm:rounded-3xl flex items-center justify-between gap-4">
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h4 className="text-xs sm:text-sm font-black text-green-900 uppercase tracking-wider">Operational Status</h4>
                                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${current.is_open ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-600'}`}>
                                                {current.is_open ? 'Live' : 'Closed'}
                                            </span>
                                        </div>
                                        <p className="text-xs font-bold text-gray-500 mt-1 leading-relaxed">
                                            Manual override. <span className="text-brand-600">Auto-closes outside hours.</span>
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => set('is_open', !current.is_open)}
                                        aria-label="Toggle operating status"
                                        className={`relative w-16 h-9 shrink-0 rounded-full transition-all duration-300 ${current.is_open ? 'bg-brand-600' : 'bg-gray-300'}`}
                                    >
                                        <div className={`absolute top-1.5 w-6 h-6 bg-white rounded-full shadow-md transition-all duration-300 ${current.is_open ? 'left-9' : 'left-1.5'}`} />
                                    </button>
                                </div>
                            </section>
                        </div>
                    )}

                    {/* Tab 2: Identity & KYC */}
                    {activeTab === 'kyc' && (
                        <div className="space-y-6">
                            {/* Status Banner */}
                            <section className={`p-6 rounded-[2.5rem] border-2 flex items-start gap-4 transition-all ${
                                current.verification_status === 'verified' ? 'bg-green-50 border-green-100' :
                                current.verification_status === 'rejected' ? 'bg-red-50 border-red-100' :
                                'bg-amber-50 border-amber-100'
                            }`}>
                                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                                    current.verification_status === 'verified' ? 'bg-green-600 text-white' :
                                    current.verification_status === 'rejected' ? 'bg-red-600 text-white' :
                                    'bg-amber-600 text-white'
                                }`}>
                                    {current.verification_status === 'verified' ? <BadgeCheck size={24} /> :
                                     current.verification_status === 'rejected' ? <XCircle size={24} /> :
                                     <AlertCircle size={24} />}
                                </div>
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h4 className="text-sm font-black text-green-950">
                                            {current.verification_status === 'verified' ? 'Account Verified' : 
                                             current.verification_status === 'rejected' ? 'Verification Rejected' :
                                             current.verification_status === 'unverified' ? 'Identity Verification Required' :
                                             'Verification Pending'}
                                        </h4>
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                            current.verification_status === 'verified' ? 'bg-green-200 text-green-800' :
                                            current.verification_status === 'rejected' ? 'bg-red-200 text-red-800' :
                                            current.verification_status === 'unverified' ? 'bg-gray-200 text-gray-800' :
                                            'bg-amber-200 text-amber-800'
                                        }`}>
                                            {current.verification_status === 'unverified' ? 'Not Submitted' : current.verification_status}
                                        </span>
                                    </div>
                                    <p className="text-gray-600 text-sm font-medium mt-1">
                                        {current.verification_status === 'verified' ? 'Your business is fully verified. Customers can trust your stall.' :
                                         current.verification_status === 'rejected' ? `Issue: ${current.rejection_reason ?? 'Invalid documents provided.'}` :
                                         current.verification_status === 'unverified' ? 'Please scan and upload your National ID to enable all trader features.' :
                                         'Our team is currently reviewing your documents. This usually takes 24-48 hours.'}
                                    </p>
                                </div>
                            </section>

                            {/* Document Grid */}
                            <div className="grid md:grid-cols-2 gap-6">
                                <section className="bg-white rounded-3xl sm:rounded-[2.5rem] border border-gray-100 shadow-sm p-5 sm:p-8 space-y-5">
                                    <h3 className="text-base font-black text-green-950 flex items-center gap-2.5">
                                        <FileText className="text-brand-600" size={19} /> National ID
                                    </h3>
                                    <div className="space-y-4">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            {/* ID Front */}
                                            <div className="space-y-2.5">
                                                <div className="relative aspect-[4/3] bg-gray-50 border-2 border-dashed border-gray-200 rounded-2xl flex items-center justify-center overflow-hidden">
                                                    {kycFiles.id_front ? (
                                                        <img src={URL.createObjectURL(kycFiles.id_front)} className="object-cover w-full h-full" alt="Preview" />
                                                    ) : current.id_front_url ? (
                                                        <Image src={current.id_front_url} alt="ID Front" fill className="object-cover" unoptimized />
                                                    ) : (
                                                        <Camera className="text-gray-300" size={32} />
                                                    )}
                                                </div>
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider">Front</span>
                                                    <div className="flex items-center gap-1.5">
                                                        <button 
                                                            type="button"
                                                            onClick={() => setActiveCamera('id_front')}
                                                            className="h-9 px-3 bg-brand-600 text-white text-[10px] font-black uppercase rounded-xl active:scale-95 transition-all"
                                                        >
                                                            Scan
                                                        </button>
                                                        <label className="h-9 px-3 bg-gray-100 text-gray-800 text-[10px] font-black uppercase rounded-xl cursor-pointer flex items-center active:scale-95 transition-all">
                                                            Upload
                                                            <input 
                                                                type="file" 
                                                                onChange={e => e.target.files?.[0] && setKycFiles(f => ({ ...f, id_front: e.target.files![0] }))}
                                                                className="hidden"
                                                                accept="image/*"
                                                            />
                                                        </label>
                                                    </div>
                                                </div>
                                            </div>
                                            {/* ID Back */}
                                            <div className="space-y-2.5">
                                                <div className="relative aspect-[4/3] bg-gray-50 border-2 border-dashed border-gray-200 rounded-2xl flex items-center justify-center overflow-hidden">
                                                    {kycFiles.id_back ? (
                                                        <img src={URL.createObjectURL(kycFiles.id_back)} className="object-cover w-full h-full" alt="Preview" />
                                                    ) : current.id_back_url ? (
                                                        <Image src={current.id_back_url} alt="ID Back" fill className="object-cover" unoptimized />
                                                    ) : (
                                                        <Camera className="text-gray-300" size={32} />
                                                    )}
                                                </div>
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider">Back</span>
                                                    <div className="flex items-center gap-1.5">
                                                        <button 
                                                            type="button"
                                                            onClick={() => setActiveCamera('id_back')}
                                                            className="h-9 px-3 bg-brand-600 text-white text-[10px] font-black uppercase rounded-xl active:scale-95 transition-all"
                                                        >
                                                            Scan
                                                        </button>
                                                        <label className="h-9 px-3 bg-gray-100 text-gray-800 text-[10px] font-black uppercase rounded-xl cursor-pointer flex items-center active:scale-95 transition-all">
                                                            Upload
                                                            <input 
                                                                type="file" 
                                                                onChange={e => e.target.files?.[0] && setKycFiles(f => ({ ...f, id_back: e.target.files![0] }))}
                                                                className="hidden"
                                                                accept="image/*"
                                                            />
                                                        </label>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                        {(kycFiles.id_front || kycFiles.id_back) && (
                                            <button 
                                                type="button"
                                                onClick={() => kycFiles.id_front && kycFiles.id_back && submitKyc({ id_front: kycFiles.id_front, id_back: kycFiles.id_back })}
                                                disabled={!kycFiles.id_front || !kycFiles.id_back || isSubmittingKyc}
                                                className="w-full h-12 bg-brand-600 text-white rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-brand-700 transition-all disabled:opacity-50"
                                            >
                                                {isSubmittingKyc ? <Loader2 className="animate-spin mx-auto" /> : 'Update Identity Docs'}
                                            </button>
                                        )}
                                    </div>
                                </section>

                                <section className="bg-white rounded-3xl sm:rounded-[2.5rem] border border-gray-100 shadow-sm p-5 sm:p-8 space-y-5">
                                    <h3 className="text-base font-black text-green-950 flex items-center gap-2.5">
                                        <Upload className="text-brand-600" size={19} /> Business Permit
                                    </h3>
                                    <FormField label="Permit Number" id="permitNum">
                                        <input
                                            id="permitNum"
                                            value={current.permit_number ?? ''}
                                            onChange={e => set('permit_number', e.target.value)}
                                            className="w-full h-12 px-4 sm:px-5 bg-gray-50 border border-gray-100 rounded-2xl text-base sm:text-sm font-bold focus:bg-white transition-all"
                                            placeholder="Enter permit number..."
                                        />
                                    </FormField>
                                    <div className="relative aspect-[16/9] bg-gray-50 border-2 border-dashed border-gray-200 rounded-2xl flex items-center justify-center overflow-hidden">
                                        {current.permit_image_url ? (
                                            <Image src={current.permit_image_url} alt="Permit" fill className="object-cover" unoptimized />
                                        ) : (
                                            <div className="text-center p-4">
                                                <Upload className="text-gray-300 mx-auto mb-2" size={32} />
                                                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">No permit photo yet</p>
                                            </div>
                                        )}
                                        <input type="file" ref={permitInputRef} onChange={handlePermitChange} className="hidden" accept="image/*" />
                                        {isUploadingPermit && (
                                            <div className="absolute inset-0 bg-white/80 flex items-center justify-center">
                                                <Loader2 className="animate-spin text-brand-600" />
                                            </div>
                                        )}
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <button 
                                            type="button"
                                            onClick={() => setActiveCamera('permit')}
                                            className="h-11 bg-brand-600 text-white text-[11px] font-black uppercase tracking-wider rounded-xl shadow-sm active:scale-95 transition-all"
                                        >
                                            Scan Permit
                                        </button>
                                        <button 
                                            type="button"
                                            onClick={() => permitInputRef.current?.click()}
                                            className="h-11 bg-gray-100 text-gray-800 text-[11px] font-black uppercase tracking-wider rounded-xl active:scale-95 transition-all"
                                        >
                                            Upload Photo
                                        </button>
                                    </div>
                                </section>
                            </div>
                        </div>
                    )}

                    {/* Tab 3: Account & Settings */}
                    {activeTab === 'account' && (
                        <div className="space-y-6">
                            {/* Personal Info Card (Read Only) */}
                            <section className="bg-gradient-to-br from-green-950 to-green-900 rounded-[2.5rem] p-8 text-white relative overflow-hidden">
                                <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/2 blur-3xl" />
                                <div className="relative z-10 flex flex-col md:flex-row md:items-center gap-8">
                                    <div className="w-24 h-24 rounded-3xl bg-white/10 backdrop-blur-md flex items-center justify-center text-4xl font-black shrink-0 border border-white/20 shadow-2xl">
                                        {(current.user?.name ?? authUser?.name ?? 'S').charAt(0)}
                                    </div>
                                    <div className="space-y-4 flex-1">
                                        <div className="space-y-1">
                                            <h3 className="text-2xl font-black">{current.user?.name ?? authUser?.name}</h3>
                                            <p className="text-green-300 font-bold flex items-center gap-2">
                                                <BadgeCheck size={16} /> Verified Soko Mtaa Partner
                                            </p>
                                        </div>
                                        <div className="grid grid-cols-2 gap-6 pt-4 border-t border-white/10">
                                            <div className="space-y-1">
                                                <span className="text-[10px] font-black uppercase text-green-400 tracking-widest">Phone</span>
                                                <p className="font-mono text-sm">{current.user?.phone ?? authUser?.phone}</p>
                                            </div>
                                            <div className="space-y-1">
                                                <span className="text-[10px] font-black uppercase text-green-400 tracking-widest">Email</span>
                                                <p className="text-sm truncate">{current.user?.email ?? authUser?.email ?? 'Not provided'}</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </section>

                            <section className="bg-white rounded-3xl sm:rounded-[2.5rem] border border-gray-100 shadow-sm p-5 sm:p-8 space-y-5">
                                <h3 className="text-base font-black text-green-950 flex items-center gap-2.5">
                                    <Phone className="text-brand-600" size={19} /> Payment &amp; Communication
                                </h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                                    <FormField label="M-Pesa Number" id="mpesa">
                                        <input
                                            id="mpesa"
                                            value={current.mpesa_number ?? ''}
                                            onChange={e => set('mpesa_number', e.target.value)}
                                            className="w-full h-12 sm:h-14 px-4 sm:px-5 bg-gray-50 border border-gray-100 rounded-2xl text-base sm:text-sm font-mono font-bold focus:bg-white transition-all"
                                            placeholder="+254 7XX XXX XXX"
                                        />
                                    </FormField>
                                    <FormField label="Contact Email" id="email">
                                        <input
                                            id="email"
                                            defaultValue={current.user?.email ?? authUser?.email ?? ''}
                                            className="w-full h-12 sm:h-14 px-4 sm:px-5 bg-gray-50 border border-gray-100 rounded-2xl text-base sm:text-sm font-bold focus:bg-white transition-all"
                                            placeholder="your@email.com"
                                        />
                                    </FormField>
                                </div>
                            </section>

                            {/* Personal Delivery Address — so traders can also order as customers */}
                            <DeliveryDefaultsCard user={userProfile} />

                            {/* User Actions */}
                            <section className="space-y-4">
                                <button
                                    onClick={() => router.push('/reservations')}
                                    className="w-full py-4 px-6 bg-brand-50 border border-brand-100 rounded-3xl flex items-center justify-between group hover:border-brand-600 transition-all"
                                >
                                    <div className="flex items-center gap-4">
                                        <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center text-brand-600 shadow-sm">
                                            <ShoppingBag size={20} />
                                        </div>
                                        <div className="text-left">
                                            <p className="text-sm font-black text-green-950">My Purchases</p>
                                            <p className="text-xs font-bold text-brand-600/70">View items you bought as a resident</p>
                                        </div>
                                    </div>
                                    <ChevronRight size={20} className="text-brand-300 group-hover:text-brand-600 group-hover:translate-x-1 transition-all" />
                                </button>

                                <button
                                    onClick={() => setShowChangePassword(!showChangePassword)}
                                    className="w-full py-4 px-6 bg-white border border-gray-100 rounded-3xl flex items-center justify-between group hover:border-brand-600 transition-all"
                                >
                                    <div className="flex items-center gap-4">
                                        <div className="w-10 h-10 rounded-xl bg-gray-50 flex items-center justify-center text-gray-400 group-hover:text-brand-600 group-hover:bg-brand-50 transition-all">
                                            <Key size={20} />
                                        </div>
                                        <div className="text-left">
                                            <p className="text-sm font-black text-green-950">Security & Password</p>
                                            <p className="text-xs font-bold text-gray-400">Update your account login credentials</p>
                                        </div>
                                    </div>
                                    <ChevronRight size={20} className="text-gray-300 group-hover:text-brand-600 group-hover:translate-x-1 transition-all" />
                                </button>

                                <AnimatePresence>
                                    {showChangePassword && (
                                        <motion.div
                                            initial={{ height: 0, opacity: 0 }}
                                            animate={{ height: 'auto', opacity: 1 }}
                                            exit={{ height: 0, opacity: 0 }}
                                            className="overflow-hidden"
                                        >
                                            <div className="bg-gray-50 rounded-[2.5rem] p-8 space-y-4 border border-gray-100 mt-2">
                                                {(['current', 'newPw', 'confirm'] as const).map(f => (
                                                    <FormField key={f} label={f === 'current' ? 'Current Password' : f === 'newPw' ? 'New Password' : 'Confirm New Password'} id={f}>
                                                        <div className="relative">
                                                            <input
                                                                id={f}
                                                                type={showPw[f] ? 'text' : 'password'}
                                                                value={pwForm[f]}
                                                                onChange={e => setPwForm(p => ({ ...p, [f]: e.target.value }))}
                                                                className="w-full h-12 pl-5 pr-12 bg-white border border-gray-100 rounded-2xl text-sm focus:ring-4 focus:ring-brand-600/5 focus:border-brand-600 transition-all"
                                                            />
                                                            <button 
                                                                type="button" 
                                                                onClick={() => setShowPw(p => ({ ...p, [f]: !p[f] }))}
                                                                aria-label={showPw[f] ? 'Hide password' : 'Show password'}
                                                                className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-brand-600"
                                                            >
                                                                {showPw[f] ? <EyeOff size={18} /> : <Eye size={18} />}
                                                            </button>
                                                        </div>
                                                    </FormField>
                                                ))}
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                <button
                                    onClick={() => setIsDeletingAccount(true)}
                                    className="w-full py-4 px-6 bg-red-50/30 border border-red-100/50 rounded-3xl flex items-center justify-between group hover:bg-red-50 hover:border-red-200 transition-all"
                                >
                                    <div className="flex items-center gap-4">
                                        <div className="w-10 h-10 rounded-xl bg-red-100/50 flex items-center justify-center text-red-400 group-hover:text-red-600 transition-all">
                                            <XCircle size={20} />
                                        </div>
                                        <div className="text-left">
                                            <p className="text-sm font-black text-red-900">Danger Zone</p>
                                            <p className="text-xs font-bold text-red-400">Request account deletion or deactivation</p>
                                        </div>
                                    </div>
                                    <ChevronRight size={20} className="text-red-200 group-hover:text-red-400 group-hover:translate-x-1 transition-all" />
                                </button>
                            </section>
                        </div>
                    )}
                </motion.div>
            </AnimatePresence>

            {/* Error Banner */}
            {formError && (
                <div className="mx-auto max-w-4xl mb-2">
                    <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-2xl px-5 py-4">
                        <AlertCircle className="text-red-500 shrink-0 mt-0.5" size={18} />
                        <p className="text-red-700 text-sm font-bold">{formError}</p>
                    </div>
                </div>
            )}

            {/* Save Button */}
            <div className="mt-8 mb-6">
                <button
                    type="button"
                    onClick={() => {
                        setFormError(null);
                        // Strip non-serialisable / server-computed fields before sending
                        const { user: _u, verification_status: _vs, rejection_reason: _rr, ...safe } = current as TraderProfile & { market_id?: number; stall_number?: string; user?: unknown; verification_status?: string; rejection_reason?: string };
                        void _u; void _vs; void _rr;
                        if (isFirstTimeSetup) {
                            setupProfile(safe as Partial<TraderProfile>);
                        } else {
                            saveProfile(safe as Partial<TraderProfile>);
                        }
                    }}
                    disabled={isPending || (!isFirstTimeSetup && Object.keys(form).length === 0)}
                    className={`w-full h-14 sm:h-16 rounded-2xl font-black text-sm sm:text-base shadow-xl flex items-center justify-center gap-2.5 transition-all active:scale-95 disabled:opacity-50 ${
                        saved ? 'bg-green-600 shadow-green-200' : 'bg-brand-600 shadow-brand-200 hover:bg-brand-700'
                    } text-white`}
                >
                    {isPending ? (
                        <Loader2 className="animate-spin" size={22} />
                    ) : saved ? (
                        <>
                            <CheckCircle2 size={22} />
                            Changes Saved Successfully!
                        </>
                    ) : (
                        <>
                            <Save size={22} />
                            {isFirstTimeSetup ? 'Complete Store Setup' : activeTab === 'business' ? 'Save Stall Changes' : 'Save Profile Changes'}
                        </>
                    )}
                </button>
            </div>

            {/* Account Deletion Confirmation Modal */}
            <AnimatePresence>
                {isDeletingAccount && (
                    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => !isDeleting && setIsDeletingAccount(false)}
                            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                        />
                        <motion.div
                            initial={{ y: '100%' }}
                            animate={{ y: 0 }}
                            exit={{ y: '100%' }}
                            className="relative w-full max-w-lg bg-white rounded-t-[2.5rem] sm:rounded-[2.5rem] p-8 shadow-2xl overflow-hidden"
                        >
                            <div className="absolute top-0 right-0 w-64 h-64 bg-red-50 rounded-full -translate-y-1/2 translate-x-1/2 -z-10" />
                            
                            <div className="space-y-6">
                                <div className="w-16 h-16 rounded-2xl bg-red-100 flex items-center justify-center text-red-600">
                                    <XCircle size={32} />
                                </div>
                                
                                <div className="space-y-2">
                                    <h2 className="text-2xl font-black text-gray-900">Delete Account?</h2>
                                    <p className="text-gray-500 font-bold leading-relaxed">
                                        This action is permanent. You will lose all your store data, products, and transaction history.
                                        <span className="block mt-2 text-red-600">Je, una uhakika unataka kufuta akaunti yako?</span>
                                    </p>
                                </div>

                                <div className="space-y-4 pt-4">
                                    <FormField label="Confirm with Password" id="delPw" error={deletionError ?? undefined}>
                                        <div className="relative">
                                            <input
                                                type={showPw.current ? 'text' : 'password'}
                                                id="delPw"
                                                value={deletionPassword}
                                                onChange={e => setDeletionPassword(e.target.value)}
                                                className="w-full h-14 px-5 bg-gray-50 border border-gray-100 rounded-2xl text-sm font-bold focus:bg-white focus:border-red-200 transition-all"
                                                placeholder="Enter your password to confirm..."
                                            />
                                            <button 
                                                type="button"
                                                onClick={() => setShowPw(p => ({ ...p, current: !p.current }))}
                                                className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400"
                                            >
                                                {showPw.current ? <EyeOff size={18} /> : <Eye size={18} />}
                                            </button>
                                        </div>
                                    </FormField>

                                    <div className="grid grid-cols-2 gap-4 pt-4">
                                        <button
                                            onClick={() => !isDeleting && setIsDeletingAccount(false)}
                                            className="h-14 rounded-2xl font-black text-gray-400 hover:bg-gray-50 transition-all"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            onClick={() => deleteAccount(deletionPassword)}
                                            disabled={!deletionPassword || isDeleting}
                                            className="h-14 rounded-2xl bg-red-600 text-white font-black shadow-lg shadow-red-100 hover:bg-red-700 transition-all flex items-center justify-center gap-2"
                                        >
                                            {isDeleting ? <Loader2 className="animate-spin" size={20} /> : 'Delete Account'}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Document Scanner Modal */}
            <AnimatePresence>
                {activeCamera && (
                    <CameraModal 
                        onClose={() => setActiveCamera(null)}
                        onCapture={(file) => {
                            if (activeCamera === 'id_front') setKycFiles(f => ({ ...f, id_front: file }));
                            else if (activeCamera === 'id_back') setKycFiles(f => ({ ...f, id_back: file }));
                            else if (activeCamera === 'permit') {
                                const event = { target: { files: [file] } } as unknown as React.ChangeEvent<HTMLInputElement>;
                                handlePermitChange(event);
                            }
                        }}
                    />
                )}
            </AnimatePresence>
        </div>
    );
}
