'use client';

import React, { Suspense } from 'react';
import { useForm } from 'react-hook-form';
import api from '@/lib/api';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, ArrowRight, CheckCircle2, Smartphone } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { motion } from 'framer-motion';
import { ApiResponse } from '@/types';
import {
    AuthFormShell,
    authLabelClass,
    authOtpInputClass,
    authPrimaryBtnClass,
    authErrorBannerClass,
    authSuccessBannerClass,
} from '@/components/auth/AuthFormShell';
import { AuthCinematicSide } from '@/components/auth/AuthCinematicSide';
import { getRoleDashboardRoute, sanitizeNextPath } from '@/lib/authRedirect';

interface VerifyFormData {
    otp: string;
}

function VerifyInner() {
    const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<VerifyFormData>();
    const { user, refreshUser } = useAuthStore();
    const router = useRouter();
    const searchParams = useSearchParams();
    const next = sanitizeNextPath(searchParams.get('next'));

    const [error, setError] = React.useState<string | null>(null);
    const [resendLoading, setResendLoading] = React.useState(false);
    const [resendMessage, setResendMessage] = React.useState<string | null>(null);
    const [cooldown, setCooldown] = React.useState(0);

    React.useEffect(() => {
        if (!user) {
            router.replace('/login');
        } else if (user.phone_verified) {
            router.replace(next ?? getRoleDashboardRoute(user.role));
        }
    }, [user, router, next]);

    React.useEffect(() => {
        if (cooldown <= 0) return;
        const timer = setInterval(() => setCooldown((prev) => prev - 1), 1000);
        return () => clearInterval(timer);
    }, [cooldown]);

    const onSubmit = async (data: VerifyFormData) => {
        try {
            setError(null);
            setResendMessage(null);
            await api.post<ApiResponse<void>>('/auth/verify-phone', data);
            await refreshUser();

            const updatedUser = useAuthStore.getState().user;
            router.replace(next ?? getRoleDashboardRoute(updatedUser?.role));
        } catch (err: any) {
            setError(err.response?.data?.message || err.message || 'Verification failed. Try again.');
        }
    };

    const handleResend = async () => {
        if (cooldown > 0) return;

        try {
            setResendLoading(true);
            setError(null);
            setResendMessage(null);

            const response = await api.post<never, ApiResponse<any>>('/auth/resend-otp');
            setResendMessage(response.message || 'Verification code resent successfully.');
            setCooldown(60);
        } catch (err: any) {
            setError(err.response?.data?.message || 'Failed to resend code. Please try again.');
        } finally {
            setResendLoading(false);
        }
    };

    return (
        <div className="min-h-screen w-full flex bg-[#F3F8F4]">
            <AuthCinematicSide />

            <AuthFormShell ariaLabel="Phone verification">
                <div className="mb-7 text-center sm:text-left">
                    <div className="w-11 h-11 rounded-2xl bg-brand-50/90 border border-brand-200/70 flex items-center justify-center text-brand-700 mb-4 mx-auto sm:mx-0 shadow-[0_4px_12px_-6px_rgba(22,101,52,0.28)]">
                        <Smartphone size={20} />
                    </div>
                    <h2 className="text-[1.75rem] sm:text-[2rem] font-bold text-green-950 tracking-[-0.025em] leading-tight mb-1.5">
                        Check your phone
                    </h2>
                    <p className="text-[15px] text-green-950/65 leading-relaxed">
                        We sent a 6-digit code to <span className="font-semibold text-green-950 tabular-nums">{user?.phone}</span>.
                        Enter it below to activate your account.
                    </p>
                </div>

                <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
                    <div>
                        <label className={`${authLabelClass} text-center sm:text-left`}>
                            6-digit verification code
                        </label>
                        <input
                            {...register('otp', {
                                required: 'Please enter the code',
                                minLength: { value: 6, message: 'Code must be 6 digits' },
                                maxLength: 6,
                            })}
                            className={authOtpInputClass}
                            placeholder="000000"
                            maxLength={6}
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                        />
                        {errors.otp && (
                            <p className="text-red-600 text-xs font-medium mt-2 text-center sm:text-left">
                                {errors.otp.message as string}
                            </p>
                        )}
                    </div>

                    {error && (
                        <motion.div
                            initial={{ opacity: 0, y: -6 }}
                            animate={{ opacity: 1, y: 0 }}
                            className={authErrorBannerClass}
                            role="alert"
                        >
                            {error}
                        </motion.div>
                    )}

                    {resendMessage && (
                        <motion.div
                            initial={{ opacity: 0, y: -6 }}
                            animate={{ opacity: 1, y: 0 }}
                            className={authSuccessBannerClass}
                        >
                            <CheckCircle2 size={17} className="text-brand-600 shrink-0 mt-0.5" />
                            <span>{resendMessage}</span>
                        </motion.div>
                    )}

                    <button
                        disabled={isSubmitting}
                        className={authPrimaryBtnClass}
                        type="submit"
                    >
                        {isSubmitting ? (
                            <Loader2 className="animate-spin" size={20} />
                        ) : (
                            <>
                                <span>Verify account</span>
                                <ArrowRight size={17} className="transition-transform duration-200 group-hover:translate-x-0.5" />
                            </>
                        )}
                    </button>
                </form>

                <div className="mt-7 pt-5 border-t border-[#0A3D1F]/[0.08] text-center">
                    <p className="text-green-950/60 text-sm mb-1.5">Didn&apos;t receive the code?</p>
                    <button
                        type="button"
                        onClick={handleResend}
                        disabled={resendLoading || cooldown > 0}
                        className="text-brand-700 font-semibold text-sm hover:text-brand-800 hover:underline underline-offset-2 transition-colors inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed tabular-nums"
                    >
                        {resendLoading ? (
                            <Loader2 className="animate-spin" size={16} />
                        ) : cooldown > 0 ? (
                            `Resend in ${cooldown}s`
                        ) : (
                            'Resend SMS code'
                        )}
                    </button>
                </div>
            </AuthFormShell>
        </div>
    );
}

export default function VerifyPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-[#F3F8F4] flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-brand-600" />
            </div>
        }>
            <VerifyInner />
        </Suspense>
    );
}
