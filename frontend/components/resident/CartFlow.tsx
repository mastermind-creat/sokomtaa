'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    ShoppingBag,
    Plus,
    Minus,
    AlertCircle,
    Loader2,
    CheckCircle2,
    ChevronRight,
    Smartphone,
    Trash2,
    Lock,
    Clock,
    CreditCard,
    Truck,
    MapPin,
    Zap,
    Store,
    Navigation,
    RefreshCw,
} from 'lucide-react';
import { useCartStore } from '@/store/cartStore';
import { useMpesa } from '@/hooks/useMpesa';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { useTranslation } from '@/hooks/useTranslation';
import { ApiResponse, Reservation } from '@/types';
import api from '@/lib/api';
import { normalizePhoneNumber, handleApiError } from '@/lib/utils';

type DeliveryMode = 'pickup' | 'drop_point' | 'na_rider' | 'sasa';

interface DropPointItem {
    id: number;
    market_id: number;
    name: string;
    area?: string;
    landmark?: string;
}

interface QuoteOption {
    available: boolean;
    fee: number | null;
    label: string;
}

interface QuoteBasket {
    market_id: number;
    market_name: string;
    distance_km: number | null;
    max_delivery_distance_km: number;
    pickup_only: boolean;
    delivery_fee: number;
    goods_value: number;
    high_fee_warning: boolean;
    options: Record<DeliveryMode, QuoteOption>;
    drop_points: DropPointItem[];
}

interface QuoteResponse {
    fee_version: number;
    goods_total: number;
    service_fee: number;
    delivery_fee: number;
    grand_total: number;
    pickup_only: boolean;
    high_fee_warning: boolean;
    high_fee_message: string | null;
    baskets: QuoteBasket[];
}

interface CartFlowProps {
    onClose: () => void;
}

type Step = 'cart' | 'payment' | 'processing' | 'success';

export default function CartFlow({ onClose }: CartFlowProps) {
    const { t } = useTranslation();
    const [step, setStep] = useState<Step>('cart');
    const [phoneNumber, setPhoneNumber] = useState('');
    const [secondsLeft, setSecondsLeft] = useState(60);
    const [localError, setLocalError] = useState<string | null>(null);
    const [reservations, setReservations] = useState<Reservation[]>([]);

    const { items, updateQuantity, removeItem, getTotalAmount, clearCart } = useCartStore();
    const { user } = useAuthStore();
    const router = useRouter();
    const { initiateStk, isPolling, status } = useMpesa();

    // Delivery state — reuses existing user default delivery location
    const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('pickup');
    const [deliveryMtaa, setDeliveryMtaa] = useState('');
    const [deliveryAddress, setDeliveryAddress] = useState('');
    const [deliveryLandmark, setDeliveryLandmark] = useState('');
    const [deliveryLat, setDeliveryLat] = useState<number | null>(null);
    const [deliveryLng, setDeliveryLng] = useState<number | null>(null);
    const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
    const [gpsError, setGpsError] = useState<string | null>(null);
    const [isPingingGps, setIsPingingGps] = useState(false);
    const [dropPointId, setDropPointId] = useState<number | null>(null);

    // Server-only quote state (zero client-side fee calculation)
    const [quote, setQuote] = useState<QuoteResponse | null>(null);
    const [isQuoting, setIsQuoting] = useState(false);
    const [feeChangedData, setFeeChangedData] = useState<{
        old_delivery_fee: number;
        new_delivery_fee: number;
        grand_total: number;
        fee_version: number;
    } | null>(null);

    useEffect(() => {
        if (user?.phone) setPhoneNumber(user.phone);
        if (user?.default_delivery_mtaa && !deliveryMtaa) setDeliveryMtaa(user.default_delivery_mtaa);
        if (user?.default_delivery_address && !deliveryAddress) setDeliveryAddress(user.default_delivery_address);
        if (user?.default_delivery_latitude && user?.default_delivery_longitude && deliveryLat === null && deliveryLng === null) {
            setDeliveryLat(Number(user.default_delivery_latitude));
            setDeliveryLng(Number(user.default_delivery_longitude));
        }
    }, [user]);

    const fetchQuote = useCallback(async () => {
        if (items.length === 0) return;
        setIsQuoting(true);
        try {
            const payload: any = {
                items: items.map((i) => ({ product_id: i.id, quantity: i.cartQuantity })),
                delivery_mode: deliveryMode,
            };
            if (deliveryLat !== null && deliveryLng !== null) {
                payload.delivery_latitude = deliveryLat;
                payload.delivery_longitude = deliveryLng;
            }
            if (deliveryMode === 'drop_point' && dropPointId) {
                payload.drop_point_id = dropPointId;
            }
            const res = await api.post<any, ApiResponse<QuoteResponse>>('/delivery/quote', payload);
            if (res?.data) {
                setQuote(res.data);
                const firstDrop = res.data.baskets?.flatMap((b) => b.drop_points || [])[0];
                if (deliveryMode === 'drop_point' && !dropPointId && firstDrop) {
                    setDropPointId(firstDrop.id);
                }
            }
        } catch {
            // Keep prior quote visible; server validates again on submit
        } finally {
            setIsQuoting(false);
        }
    }, [items, deliveryMode, deliveryLat, deliveryLng, dropPointId]);

    useEffect(() => {
        fetchQuote();
    }, [fetchQuote]);

    const handleRetryGps = () => {
        setGpsError(null);
        setIsPingingGps(true);
        if (!navigator.geolocation) {
            setGpsError('GPS is unavailable on this device. Choose Pickup or a Drop Point.');
            setIsPingingGps(false);
            return;
        }
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                setDeliveryLat(Number(pos.coords.latitude.toFixed(6)));
                setDeliveryLng(Number(pos.coords.longitude.toFixed(6)));
                setGpsAccuracy(Math.round(pos.coords.accuracy || 0));
                setIsPingingGps(false);
            },
            () => {
                setGpsError('Could not capture GPS location. Retry or choose Pickup / Drop Point.');
                setIsPingingGps(false);
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
    };

    const allDropPoints: DropPointItem[] = quote?.baskets?.flatMap((b) => b.drop_points || []) || [];
    const primaryBasket = quote?.baskets?.[0];
    const optionMeta = primaryBasket?.options;
    const isRiderMode = deliveryMode === 'na_rider' || deliveryMode === 'sasa';
    const isPickupOnly = Boolean(quote?.pickup_only);

    const goodsTotal = quote ? quote.goods_total : getTotalAmount();
    const serviceFee = quote ? quote.service_fee : 0;
    const deliveryFee = deliveryMode === 'pickup' ? 0 : (quote ? quote.delivery_fee : 0);
    const grandTotal = quote ? quote.grand_total : goodsTotal;

    const missingRiderLocation = isRiderMode && (deliveryLat === null || deliveryLng === null || !deliveryMtaa);
    const riderModeBlocked = isRiderMode && isPickupOnly;
    const missingDropPoint = deliveryMode === 'drop_point' && !dropPointId;

    useEffect(() => {
        let timer: NodeJS.Timeout;
        if (step === 'processing' && secondsLeft > 0) {
            timer = setInterval(() => setSecondsLeft((prev) => prev - 1), 1000);
        }
        return () => clearInterval(timer);
    }, [step, secondsLeft]);

    useEffect(() => {
        if (status === 'completed') {
            setStep('success');
            clearCart();
        }
    }, [status, clearCart]);

    const handleConfirmPayment = async (confirmedFee?: number, confirmedVersion?: number) => {
        setLocalError(null);
        try {
            const normalizedPhone = normalizePhoneNumber(phoneNumber);
            if (!normalizedPhone) {
                throw new Error('Please enter a valid M-Pesa phone number');
            }

            const payload: any = {
                items: items.map((item) => ({ product_id: item.id, quantity: item.cartQuantity })),
                delivery_mode: deliveryMode,
                delivery_option: deliveryMode !== 'pickup',
                quoted_delivery_fee: confirmedFee !== undefined ? confirmedFee : deliveryFee,
                fee_version: confirmedVersion !== undefined ? confirmedVersion : quote?.fee_version,
            };

            if (deliveryMode === 'drop_point') {
                payload.drop_point_id = dropPointId;
                payload.delivery_mtaa = deliveryMtaa || 'Drop Point';
                payload.delivery_address = deliveryAddress || 'Drop Point Collection';
                if (deliveryLandmark) payload.delivery_landmark = deliveryLandmark;
            } else if (isRiderMode) {
                if (deliveryLat === null || deliveryLng === null || !deliveryMtaa) {
                    throw new Error('Please set your delivery area and GPS location first.');
                }
                payload.delivery_mtaa = deliveryMtaa;
                payload.delivery_address = deliveryAddress || `${deliveryMtaa} Area`;
                if (deliveryLandmark) payload.delivery_landmark = deliveryLandmark;
                payload.delivery_latitude = deliveryLat;
                payload.delivery_longitude = deliveryLng;
                if (gpsAccuracy !== null) payload.delivery_gps_accuracy_m = gpsAccuracy;
            }

            const response = await api.post<ApiResponse<Reservation[]>>('/reservations/bulk', payload);
            const createdReservations = (response as any).data as Reservation[];
            if (!Array.isArray(createdReservations) || createdReservations.length === 0) {
                throw new Error('No reservations were created. Please try again.');
            }
            setFeeChangedData(null);
            setReservations(createdReservations);

            await initiateStk(normalizedPhone, 'reservation', createdReservations.map((r) => r.id));
            setStep('processing');
            setSecondsLeft(60);
        } catch (err: any) {
            const errData = err?.response?.data;
            if (err?.response?.status === 409 && errData?.code === 'FEE_CHANGED') {
                setFeeChangedData({
                    old_delivery_fee: Number(errData.data?.old_delivery_fee ?? deliveryFee),
                    new_delivery_fee: Number(errData.data?.new_delivery_fee ?? deliveryFee),
                    grand_total: Number(errData.data?.grand_total ?? grandTotal),
                    fee_version: Number(errData.data?.fee_version ?? quote?.fee_version ?? 1),
                });
                await fetchQuote();
                return;
            }
            setLocalError(handleApiError(err));
        }
    };

    const modeOptions: { key: DeliveryMode; title: string; subtitle: string; icon: any }[] = [
        { key: 'pickup', title: 'Pickup', subtitle: 'Free at stall', icon: Store },
        { key: 'drop_point', title: 'Drop Point', subtitle: 'Collect at point', icon: MapPin },
        { key: 'na_rider', title: 'Niletee na Rider', subtitle: 'Passing rider', icon: Truck },
        { key: 'sasa', title: 'Niletee Sasa', subtitle: 'Direct & immediate', icon: Zap },
    ];

    return (
        <div className="fixed inset-0 z-[100] flex flex-col justify-end">
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={onClose}
                className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />

            <motion.div
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                className="bg-white rounded-t-[2.5rem] p-5 sm:p-7 max-w-[500px] mx-auto w-full relative shadow-2xl overflow-y-auto max-h-[95vh] no-scrollbar"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="w-12 h-1.5 bg-neutral-200 rounded-full mx-auto mb-5" />

                <AnimatePresence mode="wait">
                    {step === 'cart' && (
                        <motion.div
                            key="cart"
                            initial={{ x: 20, opacity: 0 }}
                            animate={{ x: 0, opacity: 1 }}
                            exit={{ x: -20, opacity: 0 }}
                            className="space-y-5"
                        >
                            <div>
                                <h3 className="text-xl font-black text-green-950">{t('storefront.your_cart') || 'Market Cart'}</h3>
                                <p className="text-xs text-text-secondary">One delivery fee per basket per market</p>
                            </div>

                            {/* Cart items */}
                            <div className="space-y-3 max-h-[30vh] overflow-y-auto no-scrollbar">
                                {items.map((item) => (
                                    <div key={item.id} className="flex gap-3 items-center bg-neutral-50 p-3 rounded-2xl border border-neutral-100">
                                        <div className="w-14 h-14 bg-white rounded-xl overflow-hidden border border-neutral-100 shrink-0">
                                            {item.image_url ? (
                                                <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                                            ) : (
                                                <div className="w-full h-full flex items-center justify-center text-neutral-300">
                                                    <ShoppingBag size={20} />
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <h4 className="font-bold text-sm text-green-950 truncate">{item.name}</h4>
                                            <p className="text-xs text-text-muted font-mono">
                                                KSh {Number(item.active_price ?? item.price)} / {item.unit}
                                            </p>
                                        </div>
                                        <div className="flex flex-col items-end gap-1.5">
                                            <div className="flex items-center gap-1 bg-white rounded-xl border border-neutral-200 p-0.5">
                                                <button
                                                    type="button"
                                                    onClick={() => updateQuantity(item.id, item.cartQuantity - 1)}
                                                    className="w-9 h-9 flex items-center justify-center rounded-lg active:bg-neutral-100"
                                                    aria-label="Decrease quantity"
                                                >
                                                    <Minus size={14} />
                                                </button>
                                                <span className="text-xs font-black w-5 text-center">{item.cartQuantity}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => updateQuantity(item.id, item.cartQuantity + 1)}
                                                    className="w-9 h-9 flex items-center justify-center rounded-lg active:bg-neutral-100"
                                                    aria-label="Increase quantity"
                                                >
                                                    <Plus size={14} />
                                                </button>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => removeItem(item.id)}
                                                className="text-rose-500 text-[11px] font-bold flex items-center gap-1 px-1 py-0.5"
                                            >
                                                <Trash2 size={12} /> Remove
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* 4 Delivery Options */}
                            <div className="bg-neutral-50 p-4 rounded-3xl border border-neutral-100 space-y-3">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-xs font-black uppercase tracking-wider text-green-950 flex items-center gap-2">
                                        <Truck size={14} className="text-brand-600" />
                                        Delivery Option
                                    </h4>
                                    {isQuoting && <Loader2 size={14} className="animate-spin text-brand-600" />}
                                </div>

                                <div className="grid grid-cols-2 gap-2.5">
                                    {modeOptions.map((opt) => {
                                        const Icon = opt.icon;
                                        const serverOpt = optionMeta?.[opt.key];
                                        const disabled = (opt.key === 'na_rider' || opt.key === 'sasa') && isPickupOnly;
                                        const active = deliveryMode === opt.key;
                                        const feeLabel =
                                            opt.key === 'pickup'
                                                ? 'FREE'
                                                : serverOpt?.fee !== null && serverOpt?.fee !== undefined
                                                  ? `KSh ${Number(serverOpt.fee).toFixed(0)}`
                                                  : disabled
                                                    ? 'Out of range'
                                                    : '—';

                                        return (
                                            <button
                                                key={opt.key}
                                                type="button"
                                                disabled={disabled}
                                                onClick={() => setDeliveryMode(opt.key)}
                                                className={`min-h-[76px] p-3 rounded-2xl border-2 text-left transition-all flex flex-col justify-between ${
                                                    active
                                                        ? 'border-brand-600 bg-white shadow-sm'
                                                        : disabled
                                                          ? 'border-neutral-200 bg-neutral-100 opacity-55 cursor-not-allowed'
                                                          : 'border-transparent bg-white/70 active:scale-[0.98]'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between w-full gap-1">
                                                    <Icon size={15} className={active ? 'text-brand-600' : 'text-text-muted'} />
                                                    <span className={`text-[11px] font-mono font-black ${active ? 'text-brand-700' : 'text-text-secondary'}`}>
                                                        {feeLabel}
                                                    </span>
                                                </div>
                                                <div>
                                                    <p className="text-xs font-black text-green-950 leading-tight">{opt.title}</p>
                                                    <p className="text-[10px] text-text-secondary leading-tight mt-0.5">{opt.subtitle}</p>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Drop Point Selector */}
                                {deliveryMode === 'drop_point' && (
                                    <div className="space-y-2 pt-1">
                                        <label className="text-[10px] font-black uppercase tracking-wider text-text-muted">Select Collection Point</label>
                                        {allDropPoints.length === 0 ? (
                                            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                                                No active drop points for this market yet. Please pick up from the stall.
                                            </p>
                                        ) : (
                                            <div className="space-y-2">
                                                {allDropPoints.map((dp) => (
                                                    <button
                                                        key={dp.id}
                                                        type="button"
                                                        onClick={() => setDropPointId(dp.id)}
                                                        className={`w-full min-h-[48px] p-3 rounded-xl border-2 text-left flex items-center justify-between gap-2 ${
                                                            dropPointId === dp.id ? 'border-brand-600 bg-white' : 'border-neutral-200 bg-white/60'
                                                        }`}
                                                    >
                                                        <div>
                                                            <p className="text-xs font-bold text-green-950">{dp.name}</p>
                                                            <p className="text-[11px] text-text-secondary">{dp.area}{dp.landmark ? ` • ${dp.landmark}` : ''}</p>
                                                        </div>
                                                        {dropPointId === dp.id && <CheckCircle2 size={16} className="text-brand-600 shrink-0" />}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Existing Saved Delivery Location + Accuracy + Landmark */}
                                {isRiderMode && (
                                    <div className="space-y-3 pt-1">
                                        {deliveryLat !== null && deliveryLng !== null ? (
                                            <div className="p-3 bg-brand-50 rounded-2xl border border-brand-100 space-y-2">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="flex items-start gap-2">
                                                        <MapPin className="text-brand-600 mt-0.5 shrink-0" size={16} />
                                                        <div>
                                                            <p className="text-xs font-bold text-brand-950">
                                                                {deliveryMtaa || 'Saved Delivery Pin'}
                                                                {primaryBasket?.distance_km !== null && primaryBasket?.distance_km !== undefined
                                                                    ? ` • ${primaryBasket.distance_km.toFixed(2)} km`
                                                                    : ''}
                                                            </p>
                                                            <p className="text-[11px] text-brand-800/80">{deliveryAddress || 'Saved address from your profile'}</p>
                                                            {gpsAccuracy !== null && (
                                                                <p className="text-[10px] font-mono text-brand-700 mt-0.5">GPS accuracy: ±{gpsAccuracy} m</p>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={handleRetryGps}
                                                        disabled={isPingingGps}
                                                        className="min-h-[40px] px-2.5 bg-white border border-brand-200 rounded-xl text-[10px] font-black text-brand-700 flex items-center gap-1 shrink-0"
                                                    >
                                                        {isPingingGps ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                                                        Retry
                                                    </button>
                                                </div>

                                                {gpsAccuracy !== null && gpsAccuracy > 100 && (
                                                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 font-medium">
                                                        GPS accuracy is worse than 100 m (±{gpsAccuracy} m). Retry outdoors or{' '}
                                                        <button
                                                            type="button"
                                                            onClick={() => { onClose(); router.push('/profile'); }}
                                                            className="underline font-bold"
                                                        >
                                                            adjust your pin in Profile
                                                        </button>.
                                                    </div>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="p-3.5 bg-rose-50 rounded-2xl border border-rose-200 space-y-2.5">
                                                <div className="flex gap-2">
                                                    <AlertCircle className="text-rose-600 shrink-0 mt-0.5" size={18} />
                                                    <div>
                                                        <p className="text-xs font-bold text-rose-900">Delivery Location Needed</p>
                                                        <p className="text-[11px] text-rose-800 mt-0.5">
                                                            {gpsError || 'Capture your current GPS or update your saved address in Profile.'}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="flex flex-wrap gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={handleRetryGps}
                                                        className="min-h-[44px] px-3.5 bg-rose-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                                                    >
                                                        <Navigation size={14} /> Capture GPS
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setDeliveryMode('drop_point')}
                                                        className="min-h-[44px] px-3.5 bg-white border border-rose-200 text-rose-800 rounded-xl text-xs font-bold"
                                                    >
                                                        Use Drop Point
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setDeliveryMode('pickup')}
                                                        className="min-h-[44px] px-3.5 bg-white border border-neutral-200 text-green-950 rounded-xl text-xs font-bold"
                                                    >
                                                        Pickup Free
                                                    </button>
                                                </div>
                                            </div>
                                        )}

                                        {/* Beyond largest band notice */}
                                        {isPickupOnly && (
                                            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 font-medium">
                                                Your pin is beyond the maximum delivery distance ({primaryBasket?.max_delivery_distance_km ?? 5} km). Rider delivery is unavailable — please choose Pickup.
                                            </div>
                                        )}

                                        {/* Optional landmark note */}
                                        <div className="space-y-1">
                                            <label className="text-[10px] font-black uppercase tracking-wider text-text-muted pl-1">
                                                Landmark Note (Optional)
                                            </label>
                                            <input
                                                type="text"
                                                value={deliveryLandmark}
                                                onChange={(e) => setDeliveryLandmark(e.target.value)}
                                                placeholder="e.g. Blue gate opposite chemist"
                                                className="w-full h-12 px-3.5 bg-white rounded-xl border border-neutral-200 focus:border-brand-500 outline-none text-base sm:text-sm font-medium"
                                            />
                                        </div>
                                    </div>
                                )}

                                {/* Non-blocking High Fee Warning (> 50% of goods value) */}
                                {quote?.high_fee_warning && deliveryMode !== 'pickup' && (
                                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 space-y-2">
                                        <p className="font-bold flex items-center gap-1.5">
                                            <AlertCircle size={14} className="shrink-0" />
                                            Delivery fee is over half your goods value
                                        </p>
                                        <p className="text-[11px] leading-relaxed">{quote.high_fee_message}</p>
                                        <div className="flex flex-wrap gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setDeliveryMode('pickup')}
                                                className="min-h-[38px] px-3 bg-white border border-amber-300 rounded-lg text-[11px] font-bold text-amber-950"
                                            >
                                                Switch to Pickup
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setDeliveryMode('drop_point')}
                                                className="min-h-[38px] px-3 bg-white border border-amber-300 rounded-lg text-[11px] font-bold text-amber-950"
                                            >
                                                Choose Drop Point
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* Multi-market basket breakdown */}
                                {quote && quote.baskets.length > 1 && deliveryMode !== 'pickup' && (
                                    <div className="bg-white rounded-xl p-2.5 border border-neutral-200 space-y-1">
                                        <p className="text-[10px] font-black uppercase text-text-muted">Per-Market Fees</p>
                                        {quote.baskets.map((b) => (
                                            <div key={b.market_id} className="flex justify-between text-[11px]">
                                                <span className="text-green-950 font-semibold">{b.market_name}</span>
                                                <span className="font-mono font-bold">KSh {b.delivery_fee.toFixed(0)}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Totals before checkout */}
                            <div className="space-y-2 pt-3 border-t border-neutral-100">
                                <div className="flex justify-between text-xs text-text-muted font-bold px-1">
                                    <span>Goods</span>
                                    <span className="font-mono text-green-950">KSh {goodsTotal.toFixed(2)}</span>
                                </div>
                                <div className="flex justify-between text-xs text-text-muted font-bold px-1">
                                    <span className="flex items-center gap-1">Service Fee <Lock size={10} /></span>
                                    <span className="font-mono text-green-950">{serviceFee > 0 ? `KSh ${serviceFee.toFixed(2)}` : 'FREE'}</span>
                                </div>
                                <div className="flex justify-between text-xs text-text-muted font-bold px-1">
                                    <span className="flex items-center gap-1">Delivery Fee <Truck size={10} /></span>
                                    <span className="font-mono text-green-950">{deliveryFee > 0 ? `KSh ${deliveryFee.toFixed(2)}` : 'FREE'}</span>
                                </div>
                                <div className="flex justify-between items-center px-1 pt-2 border-t border-dashed border-neutral-200">
                                    <span className="text-sm font-black text-green-950 uppercase tracking-wider">Total</span>
                                    <span className="text-2xl font-black text-brand-700 font-mono">KSh {grandTotal.toFixed(2)}</span>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => { setFeeChangedData(null); setStep('payment'); }}
                                    disabled={missingRiderLocation || riderModeBlocked || missingDropPoint || isQuoting}
                                    className="w-full h-14 bg-brand-600 text-white rounded-2xl flex items-center justify-between px-6 text-sm font-black uppercase tracking-wider shadow-lg mt-2 disabled:opacity-50"
                                >
                                    <span>Proceed to M-Pesa</span>
                                    <ChevronRight size={20} />
                                </button>
                            </div>
                        </motion.div>
                    )}

                    {step === 'payment' && (
                        <motion.div
                            key="payment"
                            initial={{ x: 20, opacity: 0 }}
                            animate={{ x: 0, opacity: 1 }}
                            exit={{ x: -20, opacity: 0 }}
                            className="space-y-5"
                        >
                            <div className="text-center space-y-1.5">
                                <div className="w-14 h-14 bg-amber-50 rounded-2xl flex items-center justify-center text-amber-500 mx-auto mb-2">
                                    <CreditCard size={28} />
                                </div>
                                <h3 className="text-xl font-black text-green-950">Review & Pay via M-Pesa</h3>
                                <p className="text-xs text-text-secondary">Confirm totals before the STK Push is sent</p>
                            </div>

                            {/* Breakdown summary */}
                            <div className="bg-neutral-50 rounded-2xl p-4 border border-neutral-100 space-y-1.5 text-xs">
                                <div className="flex justify-between"><span className="text-text-secondary">Goods</span><span className="font-mono font-bold">KSh {goodsTotal.toFixed(2)}</span></div>
                                <div className="flex justify-between"><span className="text-text-secondary">Service Fee</span><span className="font-mono font-bold">{serviceFee > 0 ? `KSh ${serviceFee.toFixed(2)}` : 'FREE'}</span></div>
                                <div className="flex justify-between"><span className="text-text-secondary">Delivery ({deliveryMode.replace('_', ' ')})</span><span className="font-mono font-bold">{deliveryFee > 0 ? `KSh ${deliveryFee.toFixed(2)}` : 'FREE'}</span></div>
                                <div className="flex justify-between pt-2 border-t border-neutral-200 text-sm font-black text-green-950">
                                    <span>Total to Pay</span>
                                    <span className="font-mono text-brand-700">KSh {(feeChangedData?.grand_total ?? grandTotal).toFixed(2)}</span>
                                </div>
                            </div>

                            {/* 409 Fee Changed Banner */}
                            {feeChangedData && (
                                <div className="p-4 bg-amber-50 border-2 border-amber-300 rounded-2xl space-y-2 text-xs text-amber-950">
                                    <p className="font-black">Delivery Fee Updated</p>
                                    <p>
                                        The delivery fee changed from <span className="font-mono font-bold">KSh {feeChangedData.old_delivery_fee}</span> to{' '}
                                        <span className="font-mono font-bold">KSh {feeChangedData.new_delivery_fee}</span>. Your new total is{' '}
                                        <span className="font-mono font-black">KSh {feeChangedData.grand_total.toFixed(2)}</span>.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => handleConfirmPayment(feeChangedData.new_delivery_fee, feeChangedData.fee_version)}
                                        className="w-full h-12 bg-amber-600 text-white rounded-xl font-black uppercase tracking-wider text-xs"
                                    >
                                        Confirm New Total & Pay KSh {feeChangedData.grand_total.toFixed(2)}
                                    </button>
                                </div>
                            )}

                            <div className="relative">
                                <Smartphone className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                                <input
                                    type="tel"
                                    value={phoneNumber}
                                    onChange={(e) => setPhoneNumber(e.target.value)}
                                    className="w-full h-14 pl-12 pr-4 bg-neutral-50 rounded-2xl border-2 border-transparent focus:border-brand-500 outline-none font-mono text-base font-black"
                                    placeholder="07XXXXXXXX or +254..."
                                />
                            </div>

                            {localError && (
                                <div className="p-3 bg-rose-50 text-rose-700 rounded-xl text-xs font-bold border border-rose-200">
                                    {localError}
                                </div>
                            )}

                            <div className="flex flex-col gap-2.5 pt-2">
                                {!feeChangedData && (
                                    <button
                                        type="button"
                                        onClick={() => handleConfirmPayment()}
                                        disabled={!phoneNumber || isPolling}
                                        className="w-full h-14 bg-brand-600 text-white rounded-2xl flex items-center justify-center gap-2 text-sm font-black uppercase tracking-wider shadow-lg disabled:opacity-50"
                                    >
                                        {isPolling ? <Loader2 className="animate-spin" size={18} /> : <Smartphone size={18} />}
                                        Pay KSh {grandTotal.toFixed(2)}
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => { setFeeChangedData(null); setStep('cart'); }}
                                    className="w-full min-h-[48px] text-xs font-black text-text-muted uppercase tracking-wider"
                                >
                                    Back to Cart
                                </button>
                            </div>
                        </motion.div>
                    )}

                    {step === 'processing' && (
                        <motion.div
                            key="processing"
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            className="text-center py-8 space-y-6"
                        >
                            <div className="w-24 h-24 mx-auto bg-white rounded-full border-4 border-brand-100 shadow-lg flex items-center justify-center text-brand-600">
                                <Loader2 size={40} className="animate-spin" />
                            </div>
                            <div className="space-y-2">
                                <h3 className="text-xl font-black text-green-950">Confirming M-Pesa Payment...</h3>
                                <p className="text-xs text-text-secondary px-4">Enter your <strong>M-Pesa PIN</strong> on your phone to complete payment.</p>
                            </div>
                            <div className="bg-neutral-50 px-5 py-3 rounded-xl inline-flex items-center gap-2">
                                <Clock size={14} className="text-brand-600" />
                                <span className="font-mono font-black text-brand-700 text-sm">{secondsLeft}s remaining</span>
                            </div>
                        </motion.div>
                    )}

                    {step === 'success' && (
                        <motion.div
                            key="success"
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            className="text-center py-5 space-y-6"
                        >
                            <div className="w-20 h-20 bg-green-50 rounded-full mx-auto flex items-center justify-center text-green-600">
                                <CheckCircle2 size={48} />
                            </div>
                            <div>
                                <h3 className="text-2xl font-black text-green-950">Order Confirmed!</h3>
                                <p className="text-xs text-text-secondary mt-1">Share your delivery code with the rider when they arrive.</p>
                            </div>
                            <div className="space-y-2 max-h-[22vh] overflow-y-auto no-scrollbar">
                                {reservations.map((res) => (
                                    <div key={res.id} className="bg-neutral-50 p-3.5 rounded-2xl flex justify-between items-center border border-neutral-100">
                                        <div className="text-left">
                                            <p className="text-[10px] font-bold text-text-muted uppercase">{res.product?.name}</p>
                                            <p className="text-sm font-black text-green-950 font-mono">{res.reservation_code}</p>
                                        </div>
                                        <span className="text-[10px] font-black text-brand-700 bg-brand-50 px-2.5 py-1 rounded-lg uppercase">Paid</span>
                                    </div>
                                ))}
                            </div>
                            <div className="flex flex-col gap-2">
                                <button
                                    type="button"
                                    onClick={() => { onClose(); router.push('/reservations'); }}
                                    className="w-full h-14 bg-brand-600 text-white rounded-2xl text-sm font-black uppercase tracking-wider"
                                >
                                    View My Reservations
                                </button>
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="w-full min-h-[48px] text-xs font-black text-text-muted uppercase tracking-wider"
                                >
                                    Continue Shopping
                                </button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </motion.div>
        </div>
    );
}
