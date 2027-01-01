'use client';

import React from 'react';
import { sanitizeNextPath } from '@/lib/authRedirect';

const API_URL = process.env.NEXT_PUBLIC_API_URL || '/api';

function handleSocialLogin(provider: 'google' | 'apple', next?: string | null) {
    const safeNext = sanitizeNextPath(next);
    const query = safeNext ? `?next=${encodeURIComponent(safeNext)}` : '';
    window.location.href = `${API_URL}/auth/${provider}/redirect${query}`;
}

const GoogleIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
);

const AppleIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.04 2.26-.82 3.55-.86 1.54-.03 2.82.5 3.65 1.6-3.11 1.68-2.52 5.92.51 7.15-.71 1.83-1.57 3.35-2.79 4.28zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.35 2.37-2.07 4.29-3.74 4.25z" />
    </svg>
);

interface Props {
    dividerLabel?: string;
    next?: string | null;
}

export function SocialAuthButtons({ dividerLabel = 'Or continue with', next }: Props) {
    return (
        <>
            <div className="flex items-center my-6">
                <div className="grow h-px bg-gradient-to-r from-transparent via-[#0A3D1F]/14 to-[#0A3D1F]/14" />
                <span className="px-3.5 text-xs font-semibold text-green-950/55 tracking-wide whitespace-nowrap">
                    {dividerLabel}
                </span>
                <div className="grow h-px bg-gradient-to-l from-transparent via-[#0A3D1F]/14 to-[#0A3D1F]/14" />
            </div>

            <div className="grid grid-cols-2 gap-3">
                <button
                    type="button"
                    onClick={() => handleSocialLogin('google', next)}
                    aria-label="Sign in with Google"
                    className="flex items-center justify-center gap-2.5 h-[48px] rounded-xl border border-[#0A3D1F]/12 bg-white/75 backdrop-blur-md hover:bg-white hover:border-[#0A3D1F]/22 shadow-[0_2px_8px_-4px_rgba(7,33,18,0.12),inset_0_1px_0_rgba(255,255,255,0.9)] hover:shadow-[0_6px_16px_-8px_rgba(7,33,18,0.2)] text-green-950 text-sm font-semibold transition-all duration-200 active:scale-[0.98] whitespace-nowrap focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/15"
                >
                    <GoogleIcon />
                    Google
                </button>
                <button
                    type="button"
                    onClick={() => handleSocialLogin('apple', next)}
                    aria-label="Sign in with Apple"
                    className="flex items-center justify-center gap-2.5 h-[48px] rounded-xl border border-[#0A3D1F]/12 bg-white/75 backdrop-blur-md hover:bg-white hover:border-[#0A3D1F]/22 shadow-[0_2px_8px_-4px_rgba(7,33,18,0.12),inset_0_1px_0_rgba(255,255,255,0.9)] hover:shadow-[0_6px_16px_-8px_rgba(7,33,18,0.2)] text-green-950 text-sm font-semibold transition-all duration-200 active:scale-[0.98] whitespace-nowrap focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/15"
                >
                    <AppleIcon />
                    Apple
                </button>
            </div>
        </>
    );
}
