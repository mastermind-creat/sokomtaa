'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Logo } from '@/components/shared/Logo';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, Check } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';

export type AuthCanvasRole = 'resident' | 'trader' | 'delivery';
type CanvasLocale = 'en' | 'sw';

interface AuthCinematicSideProps {
    title?: string | React.ReactNode;
    subtitle?: string;
    activeRole?: AuthCanvasRole;
    onRoleSelect?: (role: AuthCanvasRole) => void;
}

const ROLE_COPY: Record<
    CanvasLocale,
    Record<
        AuthCanvasRole,
        { label: string; headline: string; summary: string; points: string[] }
    >
> = {
    en: {
        resident: {
            label: 'Resident',
            headline: 'Fresh produce from your neighbourhood stalls.',
            summary: 'Find open traders within 5 km, reserve ahead, and pay securely via M-Pesa for pickup or Niletee delivery.',
            points: [
                'See open and closed stalls on the live 5 km map',
                'Check real distance-based delivery fees before paying',
                'Reserve baskets and track every order with Soko AI',
            ],
        },
        trader: {
            label: 'Trader',
            headline: 'Your stall, open to the whole estate.',
            summary: 'Manage stock, pin your stall location, receive paid reservations, and track daily revenue from your phone.',
            points: [
                'AI-assisted product descriptions in seconds',
                'Instant order alerts and M-Pesa reservation payouts',
                'Clear sales analytics and low-stock reminders',
            ],
        },
        delivery: {
            label: 'Rider',
            headline: 'Flexible local deliveries, full fee kept.',
            summary: 'Go online whenever you like, accept nearby Niletee or Sasa jobs, and earn 100% of every completed delivery fee.',
            points: [
                'No fixed shifts or minimum daily order count',
                'Smart route suggestions for heading-to deliveries',
                'Simple delivery code confirmation and live wallet',
            ],
        },
    },
    sw: {
        resident: {
            label: 'Mkazi',
            headline: 'Bidhaa mbichi kutoka vibanda vya mtaa wako.',
            summary: 'Pata wafanyabiashara walio wazi ndani ya km 5, weka oda mapema, na lipa kwa M-Pesa kwa usalama.',
            points: [
                'Ona vibanda vilivyo wazi na vilivyofungwa kwenye ramani',
                'Angalia ada halisi ya usafirishaji kabla ya kulipa',
                'Fuatilia oda zako zote kwa urahisi kupitia Soko AI',
            ],
        },
        trader: {
            label: 'Mfanyabiashara',
            headline: 'Kibanda chako, wazi kwa mtaa mzima.',
            summary: 'Simamia bidhaa, weka eneo la kibanda chako, pokea oda zilizolipwa, na fuatilia mauzo ya kila siku.',
            points: [
                'Maelezo ya bidhaa yanayoandaliwa haraka na Soko AI',
                'Arifa za papo hapo za oda na malipo ya M-Pesa',
                'Takwimu za mauzo na tahadhari za bidhaa zinazoisha',
            ],
        },
        delivery: {
            label: 'Msafirishaji',
            headline: 'Kazi za ufikishaji huru, ada yote ni yako.',
            summary: 'Ingia mtandaoni wakati wowote, chukua oda za karibu za Niletee au Sasa, na upate ada yote ya usafirishaji.',
            points: [
                'Hakuna zamu maalum wala kiwango cha lazima cha oda',
                'Mapendekezo ya njia rahisi unapoelekea mtaani',
                'Thibitisha uwasilishaji kwa namba ya mteja',
            ],
        },
    },
};

const METRIC_LABELS: Record<CanvasLocale, { markets: string; traders: string; orders: string; counties: string; explore: string; footer: string }> = {
    en: {
        markets: 'Markets',
        traders: 'Traders',
        orders: 'Orders',
        counties: 'Counties',
        explore: 'Explore market',
        footer: 'Connecting neighbourhood markets across Kenya',
    },
    sw: {
        markets: 'Masoko',
        traders: 'Wafanyabiashara',
        orders: 'Oda',
        counties: 'Kaunti',
        explore: 'Chunguza soko',
        footer: 'Tunaunganisha masoko ya mitaa kote Kenya',
    },
};

export const AuthCinematicSide: React.FC<AuthCinematicSideProps> = ({
    title,
    subtitle,
    activeRole,
    onRoleSelect,
}) => {
    const router = useRouter();
    const [locale, setLocale] = useState<CanvasLocale>('en');
    const [internalRole, setInternalRole] = useState<AuthCanvasRole>('resident');
    const [imgFailed, setImgFailed] = useState(false);

    const role = activeRole ?? internalRole;
    const handleRoleChange = (nextRole: AuthCanvasRole) => {
        setInternalRole(nextRole);
        onRoleSelect?.(nextRole);
    };

    const { data: dynamicStats } = useQuery({
        queryKey: ['global-stats'],
        queryFn: async () => {
            const response = await api.get('/stats');
            return response.data;
        },
        staleTime: 1000 * 60 * 5,
    });

    const { data: featuredTraders } = useQuery<
        Array<{ id: number; business_name: string; avatar_url: string | null }>
    >({
        queryKey: ['featured-traders'],
        queryFn: async () => {
            const response = await api.get<
                never,
                { data: Array<{ id: number; business_name: string; avatar_url: string | null }> }
            >('/traders/featured');
            return response.data;
        },
        staleTime: 1000 * 60 * 10,
    });

    const copy = ROLE_COPY[locale][role];
    const labels = METRIC_LABELS[locale];

    const stats = dynamicStats
        ? [
              { label: labels.markets, value: String(dynamicStats.total_markets ?? 0) },
              { label: labels.traders, value: String(dynamicStats.total_traders ?? 0) },
              { label: labels.orders, value: Number(dynamicStats.total_reservations ?? 0).toLocaleString() },
              { label: labels.counties, value: String(dynamicStats.active_locations ?? 0) },
          ]
        : null;

    const visibleTraders = Array.isArray(featuredTraders) ? featuredTraders.slice(0, 4) : [];

    return (
        <aside className="hidden lg:flex lg:flex-col justify-between w-[52%] xl:w-[50%] shrink-0 min-h-screen sticky top-0 h-screen bg-[#072112] relative overflow-hidden">
            {/* Full-bleed editorial market canvas */}
            <div className="absolute inset-0 z-0">
                {!imgFailed ? (
                    <img
                        src="/images/soko-market-auth-canvas.jpg"
                        alt="Sunlit Kenyan neighbourhood fresh produce market stall"
                        referrerPolicy="no-referrer"
                        onError={() => setImgFailed(true)}
                        className="w-full h-full object-cover object-center"
                    />
                ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#0B3B21] via-[#124B2B] to-[#061C10]" />
                )}

                {/* Measured emerald contrast scrim for crisp WCAG AA legibility */}
                <div
                    className="absolute inset-0"
                    style={{
                        background:
                            'linear-gradient(180deg, rgba(6, 29, 16, 0.72) 0%, rgba(7, 33, 18, 0.42) 34%, rgba(6, 27, 15, 0.82) 70%, rgba(5, 22, 12, 0.96) 100%)',
                    }}
                />
            </div>

            {/* Top bar: brand mark + language toggle + explore link */}
            <div className="relative z-10 flex items-center justify-between gap-6 px-10 xl:px-14 pt-10">
                <button
                    type="button"
                    onClick={() => router.push('/')}
                    className="focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-lg transition-opacity hover:opacity-90 shrink-0"
                    aria-label="Soko Mtaa home"
                >
                    <Logo variant="green" width={156} />
                </button>

                <div className="flex items-center gap-5 shrink-0">
                    <div
                        className="flex items-center p-0.5 rounded-lg bg-black/30 backdrop-blur-sm border border-white/15"
                        role="group"
                        aria-label="Language"
                    >
                        {(['en', 'sw'] as const).map((lang) => (
                            <button
                                key={lang}
                                type="button"
                                onClick={() => setLocale(lang)}
                                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                                    locale === lang
                                        ? 'bg-white text-[#072112]'
                                        : 'text-white/80 hover:text-white'
                                }`}
                            >
                                {lang === 'en' ? 'EN' : 'SW'}
                            </button>
                        ))}
                    </div>

                    <Link
                        href="/"
                        className="inline-flex items-center gap-1 text-sm font-medium text-white/90 hover:text-white transition-colors whitespace-nowrap shrink-0 underline-offset-4 hover:underline"
                    >
                        {labels.explore}
                        <ArrowUpRight size={15} />
                    </Link>
                </div>
            </div>

            {/* Editorial core copy + interactive role switcher */}
            <div className="relative z-10 px-10 xl:px-14 pb-10 mt-auto flex flex-col gap-7">
                {/* Interactive role tabs */}
                <div
                    className="inline-flex items-center gap-1 p-1 rounded-xl bg-black/30 backdrop-blur-sm border border-white/15 self-start"
                    role="tablist"
                    aria-label="Preview experience by role"
                >
                    {(['resident', 'trader', 'delivery'] as const).map((r) => (
                        <button
                            key={r}
                            type="button"
                            role="tab"
                            aria-selected={role === r}
                            onClick={() => handleRoleChange(r)}
                            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                                role === r
                                    ? 'bg-[#F5A623] text-[#1A1205]'
                                    : 'text-white/80 hover:text-white'
                            }`}
                        >
                            {ROLE_COPY[locale][r].label}
                        </button>
                    ))}
                </div>

                {/* Headline & points */}
                <AnimatePresence mode="wait">
                    <motion.div
                        key={`${locale}-${role}`}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="max-w-lg"
                    >
                        <h2
                            className="text-4xl xl:text-[2.65rem] font-bold text-white leading-[1.12] tracking-tight mb-3"
                            style={{ textWrap: 'balance' }}
                        >
                            {title ?? copy.headline}
                        </h2>
                        <p className="text-[15px] text-white/80 leading-relaxed mb-5">
                            {subtitle ?? copy.summary}
                        </p>

                        <ul className="space-y-2.5">
                            {copy.points.map((point) => (
                                <li key={point} className="flex items-start gap-2.5 text-sm text-white/90">
                                    <Check size={16} className="text-[#F5A623] shrink-0 mt-0.5" />
                                    <span>{point}</span>
                                </li>
                            ))}
                        </ul>
                    </motion.div>
                </AnimatePresence>

                {/* Live unboxed metrics strip */}
                {stats && (
                    <div className="grid grid-cols-4 gap-4 pt-6 border-t border-white/15">
                        {stats.map((stat) => (
                            <div key={stat.label} className="min-w-0">
                                <p className="text-2xl font-bold text-white tabular-nums tracking-tight">
                                    {stat.value}
                                </p>
                                <p className="text-xs text-white/65 mt-0.5 truncate">{stat.label}</p>
                            </div>
                        ))}
                    </div>
                )}

                {/* Community attribution row */}
                <div className="pt-5 border-t border-white/10 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                        {visibleTraders.length > 0 && (
                            <div className="flex -space-x-2.5 shrink-0">
                                {visibleTraders.map((trader) => (
                                    <div
                                        key={trader.id}
                                        className="w-8 h-8 rounded-full border-2 border-[#072112] overflow-hidden bg-[#1B6B3A] flex items-center justify-center"
                                        title={trader.business_name}
                                    >
                                        {trader.avatar_url ? (
                                            <img
                                                src={trader.avatar_url}
                                                alt={trader.business_name}
                                                referrerPolicy="no-referrer"
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <span className="text-[11px] font-bold text-white">
                                                {trader.business_name.charAt(0).toUpperCase()}
                                            </span>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                        <p className="text-xs text-white/70 truncate">{labels.footer}</p>
                    </div>

                    <p className="text-xs text-white/55 whitespace-nowrap shrink-0">
                        sokomtaa.co.ke
                    </p>
                </div>
            </div>
        </aside>
    );
};
