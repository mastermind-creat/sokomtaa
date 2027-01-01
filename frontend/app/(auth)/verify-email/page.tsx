'use client';

import React from 'react';
import api from '@/lib/api';
import { useRouter } from 'next/navigation';
import { Loader2, MailCheck, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { motion } from 'framer-motion';
import { ApiResponse } from '@/types';
import {
    AuthFormShell,
    authPrimaryBtnClass,
    authErrorBannerClass,
    authSuccessBannerClass,
} from '@/components/auth/AuthFormShell';
import { AuthCinematicSide } from '@/components/auth/AuthCinematicSide';

export default function VerifyEmailPage() {
    const { user } = useAuthStore();
    const router = useRouter();
    const [resendLoading, setResendLoading] = React.useState(false);
    const [resendMessage, setResendMessage] = React.useState<string | null>(null);
    const [error, setError] = React.useState<string | null>(null);
    const [cooldown, setCooldown] = React.useState(0);

    React.useEffect(() => {
        if (!user) {
            router.push('/login');
        }
    }, [user, router]);

    // Countdown timer for resend cooldown
    React.useEffect(() => {
        if (cooldown <= 0) return;
        const timer = setInterval(() => setCooldown((prev) => prev - 1), 1000);
        return () => clearInterval(timer);
    }, [cooldown]);

    const handleResend = async () => {
        if (cooldown > 0 || resendLoading) return;
        try {
            setResendLoading(true);
            setError(null);
            setResendMessage(null);
            const response = await api.post<never, ApiResponse<null>>('/auth/email/resend');
            setResendMessage(response.message ?? 'Verification email sent.');
            setCooldown(60);
        } catch (err: unknown) {
            const apiErr = err as { response?: { status?: number; data?: { message?: string } } };
            if (apiErr.response?.status === 429) {
                setError('Too many requests — please wait a moment before trying again.');
            } else {
                setError(apiErr.response?.data?.message ?? 'Failed to resend. Please try again.');
            }
        } finally {
            setResendLoading(false);
        }
    };

    return (
        <div className="min-h-screen w-full flex bg-[#F3F8F4]">
            <AuthCinematicSide />

            <AuthFormShell ariaLabel="Email verification">
                <div className="mb-7 text-center sm:text-left">
                    <div className="w-11 h-11 rounded-2xl bg-brand-50/90 border border-brand-200/70 flex items-center justify-center text-brand-700 mb-4 mx-auto sm:mx-0 shadow-[0_4px_12px_-6px_rgba(22,101,52,0.28)]">
                        <MailCheck size={20} />
                    </div>
                    <h2 className="text-[1.75rem] sm:text-[2rem] font-bold text-green-950 tracking-[-0.025em] leading-tight mb-2">
                        Check your inbox
                    </h2>
                    <p className="text-[15px] text-green-950/65 leading-relaxed">
                        A verification email has been sent to{' '}
                        <span className="font-semibold text-green-950">{user?.email}</span>. Click the link
                        inside to activate your account.
                    </p>
                    <p className="text-green-950/55 text-sm mt-2">The link expires in 60 minutes.</p>
                </div>

                {/* Error */}
                {error && (
                    <motion.div
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`mb-5 ${authErrorBannerClass}`}
                        role="alert"
                    >
                        <span>{error}</span>
                    </motion.div>
                )}

                {/* Success */}
                {resendMessage && (
                    <motion.div
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`mb-5 ${authSuccessBannerClass}`}
                    >
                        <CheckCircle2 size={17} className="text-brand-600 shrink-0 mt-0.5" />
                        <span>{resendMessage}</span>
                    </motion.div>
                )}

                {/* Resend Button */}
                <button
                    onClick={handleResend}
                    disabled={resendLoading || cooldown > 0}
                    data-testid="resend-button"
                    className={`${authPrimaryBtnClass} tabular-nums`}
                >
                    {resendLoading ? (
                        <Loader2 className="animate-spin" size={20} />
                    ) : cooldown > 0 ? (
                        `Resend in ${cooldown}s`
                    ) : (
                        <>
                            <span>Resend email</span>
                            <ArrowRight size={17} className="transition-transform duration-200 group-hover:translate-x-0.5" />
                        </>
                    )}
                </button>

                <div className="mt-7 pt-5 border-t border-[#0A3D1F]/[0.08] text-center">
                    <p className="text-sm text-green-950/65">
                        Already verified?{' '}
                        <button
                            type="button"
                            onClick={() => router.push('/login')}
                            className="text-brand-700 font-semibold hover:text-brand-800 hover:underline underline-offset-2 transition-colors"
                        >
                            Sign in
                        </button>
                    </p>
                </div>
            </AuthFormShell>
        </div>
    );
}
