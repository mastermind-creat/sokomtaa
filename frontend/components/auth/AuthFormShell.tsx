'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Logo } from '@/components/shared/Logo';

export const authLabelClass =
    'block text-[13px] font-semibold text-green-950/90 tracking-[-0.01em] mb-1.5';

export const authInputClass =
    'w-full h-[52px] pl-11 pr-4 rounded-xl border border-[#0A3D1F]/12 bg-white/72 backdrop-blur-sm text-green-950 placeholder:text-gray-400 text-[15px] sm:text-base font-medium shadow-[inset_0_1px_2px_rgba(7,33,18,0.03)] hover:border-[#0A3D1F]/22 hover:bg-white/88 focus:outline-none focus:bg-white focus:border-brand-600 focus:ring-4 focus:ring-brand-500/15 transition-all duration-200';

export const authInputWithRightIconClass =
    'w-full h-[52px] pl-11 pr-12 rounded-xl border border-[#0A3D1F]/12 bg-white/72 backdrop-blur-sm text-green-950 placeholder:text-gray-400 text-[15px] sm:text-base font-medium shadow-[inset_0_1px_2px_rgba(7,33,18,0.03)] hover:border-[#0A3D1F]/22 hover:bg-white/88 focus:outline-none focus:bg-white focus:border-brand-600 focus:ring-4 focus:ring-brand-500/15 transition-all duration-200';

export const authOtpInputClass =
    'w-full h-[64px] px-4 rounded-xl border border-[#0A3D1F]/14 bg-white/75 backdrop-blur-sm text-green-950 placeholder:text-gray-300 text-center tracking-[0.55em] pl-[calc(1rem+0.55em)] text-2xl sm:text-3xl font-bold tabular-nums shadow-[inset_0_1px_3px_rgba(7,33,18,0.04)] hover:border-[#0A3D1F]/25 focus:outline-none focus:bg-white focus:border-brand-600 focus:ring-4 focus:ring-brand-500/15 transition-all duration-200';

export const authPrimaryBtnClass =
    'group relative overflow-hidden w-full h-[52px] rounded-xl bg-gradient-to-b from-[#218F49] to-[#166534] hover:from-[#249B50] hover:to-[#187039] active:scale-[0.985] text-white font-semibold text-[15px] sm:text-base tracking-[-0.01em] shadow-[0_12px_24px_-10px_rgba(22,101,52,0.55),inset_0_1px_0_rgba(255,255,255,0.22)] hover:shadow-[0_16px_28px_-10px_rgba(22,101,52,0.62),inset_0_1px_0_rgba(255,255,255,0.28)] transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-55 disabled:cursor-not-allowed disabled:shadow-none disabled:hover:from-[#218F49] disabled:hover:to-[#166534] focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/30';

export const authSecondaryBtnClass =
    'w-full h-[50px] rounded-xl border border-[#0A3D1F]/12 bg-white/70 hover:bg-white hover:border-[#0A3D1F]/20 active:scale-[0.985] text-green-950 font-semibold text-[15px] transition-all duration-200 flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/15';

export const authErrorBannerClass =
    'flex items-start gap-2.5 bg-red-50/90 backdrop-blur-sm text-red-800 px-3.5 py-3 rounded-xl text-sm border border-red-200/80 font-medium shadow-[0_2px_10px_-4px_rgba(220,38,38,0.18)]';

export const authSuccessBannerClass =
    'flex items-start gap-2.5 bg-emerald-50/90 backdrop-blur-sm text-emerald-900 px-3.5 py-3 rounded-xl text-sm border border-emerald-200/80 font-medium shadow-[0_2px_10px_-4px_rgba(22,163,74,0.16)]';

interface AuthFormShellProps {
    children: React.ReactNode;
    /** Show a subtle "Back to marketplace" link in the top right of the column. */
    showBackLink?: boolean;
    /** Optional max width override (defaults to max-w-[464px]). */
    maxWidthClassName?: string;
    /** Compact vertical centering when used without a left column (e.g. callback states). */
    fullWidth?: boolean;
    /** Accessible label for the right column region. */
    ariaLabel?: string;
}

export function AuthFormShell({
    children,
    showBackLink = true,
    maxWidthClassName = 'max-w-[464px]',
    fullWidth = false,
    ariaLabel = 'Authentication',
}: AuthFormShellProps) {
    const prefersReducedMotion = useReducedMotion();
    const containerRef = useRef<HTMLElement | null>(null);
    const [pointer, setPointer] = useState<{ x: number; y: number; active: boolean }>({
        x: 50,
        y: 35,
        active: false,
    });

    const handlePointerMove = (e: React.MouseEvent<HTMLElement>) => {
        if (prefersReducedMotion || !containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        setPointer({ x, y, active: true });
    };

    const handlePointerLeave = () => {
        setPointer((prev) => ({ ...prev, active: false }));
    };

    return (
        <section
            ref={containerRef}
            aria-label={ariaLabel}
            onMouseMove={handlePointerMove}
            onMouseLeave={handlePointerLeave}
            className={`relative min-h-screen ${
                fullWidth ? 'w-full' : 'flex-1 min-w-0'
            } flex flex-col justify-between overflow-x-hidden px-5 py-6 sm:px-8 sm:py-8 lg:px-12 xl:px-16 bg-gradient-to-br from-[#F3F8F4] via-[#F8FAF7] to-[#FAF5EA]`}
        >
            {/* Layered soft ambient light blobs behind the frosted glass */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                {/* Deep emerald wash top-right */}
                <div
                    className="absolute -top-28 -right-24 w-[460px] h-[460px] rounded-full opacity-75 blur-[88px]"
                    style={{
                        background:
                            'radial-gradient(circle, rgba(34,163,74,0.20) 0%, rgba(27,107,58,0.08) 48%, transparent 72%)',
                    }}
                />
                {/* Warm amber-gold sun wash bottom-left (mirrors market canvas light) */}
                <div
                    className="absolute -bottom-32 -left-24 w-[440px] h-[440px] rounded-full opacity-80 blur-[92px]"
                    style={{
                        background:
                            'radial-gradient(circle, rgba(245,166,35,0.22) 0%, rgba(251,191,36,0.08) 50%, transparent 74%)',
                    }}
                />
                {/* Subtle cool sage wash mid-left to enrich glass refraction */}
                <div
                    className="absolute top-[38%] left-[12%] w-[300px] h-[300px] rounded-full opacity-60 blur-[80px]"
                    style={{
                        background:
                            'radial-gradient(circle, rgba(16,120,66,0.12) 0%, transparent 70%)',
                    }}
                />

                {/* Subtle architectural dot-grid texture fading cleanly toward the edges */}
                <div
                    className="absolute inset-0 opacity-[0.42]"
                    style={{
                        backgroundImage:
                            'radial-gradient(rgba(10,61,31,0.14) 1px, transparent 1px)',
                        backgroundSize: '24px 24px',
                        maskImage:
                            'radial-gradient(ellipse 75% 68% at 50% 48%, #000 35%, transparent 100%)',
                        WebkitMaskImage:
                            'radial-gradient(ellipse 75% 68% at 50% 48%, #000 35%, transparent 100%)',
                    }}
                />

                {/* Soft desktop cursor-tracking light spot for tactile glass depth */}
                {!prefersReducedMotion && (
                    <div
                        className="hidden lg:block absolute inset-0 transition-opacity duration-500"
                        style={{
                            opacity: pointer.active ? 1 : 0,
                            background: `radial-gradient(420px circle at ${pointer.x}% ${pointer.y}%, rgba(34,163,74,0.11), rgba(245,166,35,0.05) 36%, transparent 70%)`,
                        }}
                    />
                )}
            </div>

            {/* Top utility bar */}
            <header className="relative z-10 flex items-center justify-between gap-4 w-full max-w-[540px] mx-auto lg:max-w-none">
                <div className={fullWidth ? 'flex items-center' : 'lg:hidden flex items-center'}>
                    <Link
                        href="/"
                        className="inline-flex items-center gap-2.5 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600/40"
                        aria-label="Soko Mtaa home"
                    >
                        <Logo variant="icon" width={36} height={36} />
                        <span className="text-lg font-bold tracking-tight text-green-950">
                            Soko Mtaa
                        </span>
                    </Link>
                </div>

                {showBackLink && (
                    <Link
                        href="/"
                        className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-[13px] font-semibold text-green-950/75 hover:text-green-950 bg-white/55 hover:bg-white/85 backdrop-blur-md border border-white/80 shadow-[0_2px_10px_-6px_rgba(7,33,18,0.18)] transition-all duration-200 whitespace-nowrap"
                    >
                        <ArrowLeft size={14} aria-hidden="true" />
                        <span>Back to market</span>
                    </Link>
                )}
            </header>

            {/* Centered frosted-glass form surface */}
            <div className="relative z-10 flex-1 flex flex-col justify-center items-center py-6 sm:py-8">
                <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
                    className={`relative w-full ${maxWidthClassName}`}
                >
                    {/* Subtle tinted backplate halo for crisp frosted separation */}
                    <div
                        aria-hidden="true"
                        className="hidden sm:block absolute -inset-[1px] rounded-[29px] bg-gradient-to-br from-white/95 via-white/50 to-brand-200/40 pointer-events-none"
                    />

                    <div className="relative rounded-[28px] bg-white/74 backdrop-blur-xl border border-white/85 ring-1 ring-[#0A3D1F]/[0.06] shadow-[0_28px_72px_-28px_rgba(7,33,18,0.20),0_4px_14px_-6px_rgba(7,33,18,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] p-6 sm:p-9 lg:p-10">
                        {/* Delicate top specular light sheen */}
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute top-0 left-8 right-8 h-px bg-gradient-to-r from-transparent via-white to-transparent"
                        />

                        {children}
                    </div>
                </motion.div>
            </div>

            {/* Quiet footer reassurance */}
            <footer className="relative z-10 w-full max-w-[464px] mx-auto pt-2 text-center">
                <p className="inline-flex items-center justify-center gap-1.5 text-[12px] font-medium text-green-950/55">
                    <ShieldCheck size={14} className="text-brand-700/80 shrink-0" aria-hidden="true" />
                    <span>Protected sign-in · Verified Kenyan neighbourhood markets</span>
                </p>
            </footer>
        </section>
    );
}
