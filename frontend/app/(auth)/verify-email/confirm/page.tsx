'use client';

import React, { Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Loader2, CheckCircle2, XCircle, MailCheck } from 'lucide-react';
import { motion } from 'framer-motion';
import { AuthCinematicSide } from '@/components/auth/AuthCinematicSide';
import {
    AuthFormShell,
    authPrimaryBtnClass,
    authSecondaryBtnClass,
} from '@/components/auth/AuthFormShell';
import { useAuthStore } from '@/store/authStore';

type Status = 'loading' | 'success' | 'error' | 'already_verified';

/**
 * Handles the email verification link: /verify-email/confirm?id=XXX&token=YYY
 *
 * The backend sends this URL in the verification email. This page reads the
 * params, calls the backend, shows the result, and then directs the user to
 * sign in — it never auto-redirects to the dashboard.
 *
 * The work lives in a child component because useSearchParams() opts the page
 * out of static prerendering; without a Suspense boundary above it the export
 * fails with "useSearchParams() should be wrapped in a suspense boundary".
 */
function VerifyEmailConfirmContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const { logout } = useAuthStore();

    const [status, setStatus] = React.useState<Status>('loading');
    const [message, setMessage] = React.useState('');

    React.useEffect(() => {
        const id = searchParams.get('id');
        const token = searchParams.get('token');

        if (!id || !token) {
            setStatus('error');
            setMessage('Invalid verification link. Please request a new one.');
            return;
        }

        const apiUrl = process.env.NEXT_PUBLIC_API_URL || '/api';

        fetch(`${apiUrl}/auth/email/verify/${id}/${token}`, {
            method: 'GET',
            headers: { Accept: 'application/json' },
        })
            .then(async (res) => {
                const data = await res.json();
                if (res.ok && data.success) {
                    if (data.message?.toLowerCase().includes('already')) {
                        setStatus('already_verified');
                    } else {
                        setStatus('success');
                    }
                    setMessage(data.message ?? 'Email verified successfully.');
                } else {
                    setStatus('error');
                    setMessage(data.message ?? 'This verification link is invalid or has expired.');
                }
            })
            .catch(() => {
                setStatus('error');
                setMessage('Could not connect to the server. Please try again.');
            });
    }, [searchParams]);

    const handleSignIn = () => {
        // Clear any existing auth state so they go through login fresh
        logout();
        router.push('/login');
    };

    return (
        <div className="min-h-screen w-full flex bg-[#F3F8F4]">
            <AuthCinematicSide />

            <AuthFormShell ariaLabel="Email confirmation">
                <div className="text-center space-y-6 py-2">
                    {status === 'loading' && (
                        <>
                            <div className="w-16 h-16 bg-brand-50/90 border border-brand-200/70 rounded-2xl flex items-center justify-center mx-auto shadow-[0_6px_16px_-8px_rgba(22,101,52,0.28)]">
                                <Loader2 size={30} className="text-brand-600 animate-spin" />
                            </div>
                            <div>
                                <h2 className="text-2xl font-bold text-green-950 tracking-[-0.02em] mb-1.5">
                                    Verifying your email...
                                </h2>
                                <p className="text-[15px] text-green-950/65">Please wait a moment.</p>
                            </div>
                        </>
                    )}

                    {(status === 'success' || status === 'already_verified') && (
                        <>
                            <motion.div
                                initial={{ scale: 0.8, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                                className="w-16 h-16 bg-emerald-50 border border-emerald-200/70 rounded-2xl flex items-center justify-center mx-auto shadow-[0_8px_20px_-8px_rgba(22,101,52,0.28)]"
                            >
                                <CheckCircle2 size={32} className="text-brand-600" />
                            </motion.div>
                            <div>
                                <h2 className="text-2xl font-bold text-green-950 tracking-[-0.02em] mb-1.5">
                                    {status === 'already_verified' ? 'Already verified' : 'Email verified'}
                                </h2>
                                <p className="text-[15px] text-green-950/65">{message}</p>
                                <p className="text-green-950/55 text-sm mt-2">
                                    Your account is ready. Please sign in to continue.
                                </p>
                            </div>
                            <button
                                onClick={handleSignIn}
                                className={authPrimaryBtnClass}
                            >
                                <MailCheck size={17} />
                                <span>Sign in to your account</span>
                            </button>
                        </>
                    )}

                    {status === 'error' && (
                        <>
                            <motion.div
                                initial={{ scale: 0.8, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                                className="w-16 h-16 bg-red-50 border border-red-200/70 rounded-2xl flex items-center justify-center mx-auto shadow-[0_8px_20px_-8px_rgba(220,38,38,0.2)]"
                            >
                                <XCircle size={32} className="text-red-500" />
                            </motion.div>
                            <div>
                                <h2 className="text-2xl font-bold text-green-950 tracking-[-0.02em] mb-1.5">
                                    Verification failed
                                </h2>
                                <p className="text-[15px] text-green-950/65">{message}</p>
                            </div>
                            <div className="space-y-3">
                                <button
                                    onClick={() => router.push('/verify-email')}
                                    className={authPrimaryBtnClass}
                                >
                                    Request new verification email
                                </button>
                                <button
                                    onClick={handleSignIn}
                                    className={authSecondaryBtnClass}
                                >
                                    Go to sign in
                                </button>
                            </div>
                        </>
                    )}
                </div>
            </AuthFormShell>
        </div>
    );
}

export default function VerifyEmailConfirmPage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen w-full bg-[#F3F8F4] flex flex-col items-center justify-center gap-4">
                    <Loader2 size={36} className="text-brand-600 animate-spin" />
                    <p className="text-green-950/65">Verifying your email...</p>
                </div>
            }
        >
            <VerifyEmailConfirmContent />
        </Suspense>
    );
}
