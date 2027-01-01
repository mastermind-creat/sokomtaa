'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import api from '@/lib/api';
import { ApiResponse, User } from '@/types';
import { getPostAuthRoute, appendNextParam } from '@/lib/authRedirect';
import { Loader2, AlertTriangle } from 'lucide-react';
import { Logo } from '@/components/shared/Logo';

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
            <div className="min-h-screen bg-white flex flex-col items-center justify-center px-6">
                <Logo variant="icon" width={56} height={56} className="mb-6" />
                <div className="w-full max-w-sm text-center">
                    <div className="w-14 h-14 bg-red-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
                        <AlertTriangle className="w-7 h-7 text-red-500" />
                    </div>
                    <h2 className="text-xl font-bold text-green-950 mb-2">Sign-in could not finish</h2>
                    <p className="text-sm text-gray-600 leading-relaxed mb-6">{error}</p>
                    <button
                        onClick={() => router.replace(appendNextParam('/login', next))}
                        className="w-full h-12 bg-brand-600 hover:bg-brand-700 text-white font-semibold rounded-xl transition-colors"
                    >
                        Back to Login
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-white flex flex-col items-center justify-center gap-4">
            <Logo variant="icon" width={56} height={56} />
            <Loader2 className="w-8 h-8 animate-spin text-brand-600" />
            <p className="text-sm font-medium text-gray-600">Finishing sign-in and opening your account...</p>
        </div>
    );
}

export default function SocialCallbackPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-white flex flex-col items-center justify-center gap-4">
                <Loader2 className="w-8 h-8 animate-spin text-brand-600" />
            </div>
        }>
            <SocialCallbackInner />
        </Suspense>
    );
}
