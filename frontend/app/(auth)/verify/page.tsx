'use client';

import React, { Suspense } from 'react';
import { useForm } from 'react-hook-form';
import api from '@/lib/api';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { motion } from 'framer-motion';
import { ApiResponse } from '@/types';
import { Logo } from '@/components/shared/Logo';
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
        <div className="min-h-screen w-full flex bg-white">
            <AuthCinematicSide />

            <motion.div
                className="w-full lg:w-[48%] xl:w-[50%] flex flex-col justify-center items-center px-6 py-12 lg:px-16 bg-white"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.35 }}
            >
                <div className="w-full max-w-md">
                    <div className="lg:hidden flex flex-col items-center mb-10">
                        <Logo variant="icon" width={56} height={56} className="mb-3" />
                        <h1 className="text-2xl font-bold text-green-950">Soko Mtaa</h1>
                    </div>

                    <div className="mb-8 lg:text-left text-center">
                        <p className="text-xs font-semibold text-brand-700 mb-2">Phone verification</p>
                        <h2 className="text-3xl font-bold text-green-950 tracking-tight mb-2">Check your phone</h2>
                        <p className="text-[15px] text-text-secondary leading-relaxed">
                            We sent a 6-digit code to <span className="font-semibold text-green-950">{user?.phone}</span>.
                            Enter it below to activate your account.
                        </p>
                    </div>

                    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                        <div>
                            <label className="block text-sm font-semibold text-green-950 mb-3 lg:text-left text-center">
                                6-digit verification code
                            </label>
                            <input
                                {...register('otp', {
                                    required: 'Please enter the code',
                                    minLength: { value: 6, message: 'Code must be 6 digits' },
                                    maxLength: 6,
                                })}
                                className="w-full h-18 text-center text-3xl tracking-[0.75rem] font-bold tabular-nums rounded-xl border border-gray-200 bg-gray-50/70 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 focus:bg-white outline-none transition-all placeholder:text-gray-300"
                                placeholder="000000"
                                maxLength={6}
                                type="text"
                                inputMode="numeric"
                            />
                            {errors.otp && (
                                <p className="text-red-600 text-xs font-medium mt-2 text-center lg:text-left">
                                    {errors.otp.message as string}
                                </p>
                            )}
                        </div>

                        {error && (
                            <motion.div
                                initial={{ opacity: 0, y: -6 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="bg-red-50 text-red-700 p-3.5 rounded-xl text-sm border border-red-100 font-medium"
                            >
                                {error}
                            </motion.div>
                        )}

                        {resendMessage && (
                            <motion.div
                                initial={{ opacity: 0, y: -6 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="bg-green-50 text-green-700 p-3.5 rounded-xl text-sm border border-green-100 font-medium flex items-center gap-2.5"
                            >
                                <CheckCircle2 size={18} className="text-green-600 shrink-0" />
                                {resendMessage}
                            </motion.div>
                        )}

                        <button
                            disabled={isSubmitting}
                            className="w-full h-[52px] bg-brand-600 hover:bg-brand-700 active:scale-[0.98] text-white font-semibold text-base rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                            type="submit"
                        >
                            {isSubmitting ? (
                                <Loader2 className="animate-spin" size={20} />
                            ) : (
                                <>
                                    Verify account
                                    <ArrowRight size={18} />
                                </>
                            )}
                        </button>
                    </form>

                    <div className="mt-8 text-center">
                        <p className="text-text-secondary text-sm mb-1.5">Didn&apos;t receive the code?</p>
                        <button
                            onClick={handleResend}
                            disabled={resendLoading || cooldown > 0}
                            className="text-brand-700 font-semibold text-sm hover:underline transition-colors inline-flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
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
                </div>
            </motion.div>
        </div>
    );
}

export default function VerifyPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-white flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-brand-600" />
            </div>
        }>
            <VerifyInner />
        </Suspense>
    );
}
