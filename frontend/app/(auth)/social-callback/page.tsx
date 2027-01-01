'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import api from '@/lib/api';
import { ApiResponse, User } from '@/types';
import { getPostAuthRoute, appendNextParam } from '@/lib/authRedirect';
import { Loader2, AlertTriangle } from 'lucide-react';
import { AuthFormShell, authPrimaryBtnClass } from '@/components/auth/AuthFormShell';

export const dynamic = 'force-dynamic';

function SocialCallbackInner() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { setAuth } = useAuthStore();
    const [error, setError] = useState<string | null>(null);
    const next = searchParams.get('next');

    useEffect(() => {
        const token = searchParams.get('token');
        const requiresCompletion = searchParams.get('requires_completion') === '1';
        const err = searchParams.get('error');

        if (err) {
            const messages: Record<string, string> = {
                auth_failed: 'Google sign-in could not be completed. Please try again.',
                unsupported_provider: 'This sign-in method is not supported.',
                access_denied: 'Sign-in was cancelled. You can try again anytime.',
                provider_not_configured: 'Google sign-in requires OAuth credentials configured on the backend server. Please sign in with your phone number or email for now.',
            };
            setError(messages[err] ?? 'Something went wrong during sign-in. Please try again.');
            return;
        }

        if (!token) {
            setError('No authentication token received. Please try signing in again.');
            return;
        }

        localStorage.setItem('sokomtaa_token', token);

        api.get<never, ApiResponse<User | { user: User }>>('/auth/me')
            .then((res) => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const payload = (res as any)?.data ?? res;
                const user = (payload?.user ?? payload) as User;

                if (!user || !user.id) {
                    throw new Error('Invalid user payload');
                }

                setAuth(user, token);

                const destination = getPostAuthRoute(user, {
                    requiresCompletion,
                    next,
                    fromSocial: true,
                });
                router.replace(destination);
            })
            .catch(() => {
                localStorage.removeItem('sokomtaa_token');
                setError('Failed to load your profile. Please try signing in again.');
            });
    }, [searchParams, setAuth, router, next]);

    if (error) {
        return (
            <AuthFormShell fullWidth maxWidthClassName="max-w-[420px]" ariaLabel="Sign-in status">
                <div className="text-center py-2">
                    <div className="w-14 h-14 bg-red-50 border border-red-200/70 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-[0_6px_16px_-8px_rgba(220,38,38,0.2)]">
                        <AlertTriangle className="w-7 h-7 text-red-500" />
                    </div>
                    <h2 className="text-xl font-bold text-green-950 tracking-[-0.02em] mb-2">
                        Sign-in could not finish
                    </h2>
                    <p className="text-sm text-green-950/65 leading-relaxed mb-6">{error}</p>
                    <button
                        onClick={() => router.replace(appendNextParam('/login', next))}
                        className={authPrimaryBtnClass}
                    >
                        Back to sign in
                    </button>
                </div>
            </AuthFormShell>
        );
    }

    return (
        <AuthFormShell fullWidth showBackLink={false} maxWidthClassName="max-w-[400px]" ariaLabel="Finishing sign-in">
            <div className="flex flex-col items-center justify-center text-center gap-4 py-4">
                <div className="w-14 h-14 bg-brand-50/90 border border-brand-200/70 rounded-2xl flex items-center justify-center shadow-[0_6px_16px_-8px_rgba(22,101,52,0.28)]">
                    <Loader2 className="w-7 h-7 animate-spin text-brand-600" />
                </div>
                <div>
                    <h2 className="text-lg font-bold text-green-950 tracking-[-0.02em] mb-1">
                        Finishing sign-in
                    </h2>
                    <p className="text-sm text-green-950/65">Opening your Soko Mtaa account...</p>
                </div>
            </div>
        </AuthFormShell>
    );
}

export default function SocialCallbackPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-[#F3F8F4] flex flex-col items-center justify-center gap-4">
                <Loader2 className="w-8 h-8 animate-spin text-brand-600" />
            </div>
        }>
            <SocialCallbackInner />
        </Suspense>
    );
}
