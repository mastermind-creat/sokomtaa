'use client';

import React, { Suspense } from 'react';
import { useForm } from 'react-hook-form';
import { useAuthStore } from '@/store/authStore';
import api from '@/lib/api';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Loader2, AtSign, Lock, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { motion } from 'framer-motion';
import { ApiResponse, AuthResponse } from '@/types';
import { Logo } from '@/components/shared/Logo';
import { AuthCinematicSide } from '@/components/auth/AuthCinematicSide';
import { handleApiError } from '@/lib/utils';
import { getPostAuthRoute, appendNextParam } from '@/lib/authRedirect';
import TurnstileWidget from '@/components/shared/TurnstileWidget';
import { SocialAuthButtons } from '@/components/auth/SocialAuthButtons';

interface LoginFormData {
    identifier: string;
    password: string;
}

function LoginInner() {
    const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<LoginFormData>();
    const { user, isAuthenticated, setAuth } = useAuthStore();
    const router = useRouter();
    const searchParams = useSearchParams();
    const next = searchParams.get('next');

    const [error, setError] = React.useState<string | null>(null);
    const [showPassword, setShowPassword] = React.useState(false);
    const [isRedirecting, setIsRedirecting] = React.useState(false);
    const [turnstileToken, setTurnstileToken] = React.useState<string | null>(null);

    React.useEffect(() => {
        if (isAuthenticated && user) {
            router.replace(getPostAuthRoute(user, { next }));
        }
    }, [isAuthenticated, user, router, next]);

    const onSubmit = async (data: LoginFormData) => {
        try {
            setError(null);
            if (!turnstileToken) {
                setError('Please complete the security check.');
                return;
            }

            const response = await api.post('/auth/login', {
                identifier: data.identifier.trim(),
                password: data.password,
                cf_turnstile_token: turnstileToken,
            }) as unknown as ApiResponse<AuthResponse>;

            const { user: loggedInUser, token } = response.data;
            setAuth(loggedInUser, token);
            setIsRedirecting(true);

            router.replace(getPostAuthRoute(loggedInUser, { next }));
        } catch (err: unknown) {
            setError(handleApiError(err));
            setIsRedirecting(false);
        }
    };

    return (
        <div className="bg-white">
            <div className="min-h-screen w-full flex">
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

                        <div className="mb-8">
                            <p className="text-xs font-semibold text-brand-700 mb-2">Account sign-in</p>
                            <h2 className="text-3xl font-bold text-green-950 tracking-tight mb-2">Welcome back</h2>
                            <p className="text-[15px] text-text-secondary">
                                Enter your phone number or email to continue.
                            </p>
                        </div>

                        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
                            <div>
                                <label className="block text-sm font-semibold text-green-950 mb-2">
                                    Phone number or email
                                </label>
                                <div className="relative">
                                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400">
                                        <AtSign size={18} />
                                    </div>
                                    <input
                                        {...register('identifier', {
                                            required: 'Please enter your phone number or email',
                                        })}
                                        className="w-full h-[52px] pl-12 pr-4 rounded-xl border border-gray-200 bg-gray-50/70 text-green-950 placeholder:text-gray-400 text-base focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent focus:bg-white transition-all"
                                        placeholder="07XXXXXXXX or you@example.com"
                                        autoComplete="username"
                                        inputMode="email"
                                    />
                                </div>
                                {errors.identifier && (
                                    <p className="text-red-600 text-xs font-medium mt-1.5">{errors.identifier.message}</p>
                                )}
                            </div>

                            <div>
                                <div className="flex justify-between items-center mb-2">
                                    <label className="text-sm font-semibold text-green-950">Password</label>
                                    <Link href="/forgot-password" className="text-xs text-brand-700 font-semibold hover:underline">
                                        Forgot password?
                                    </Link>
                                </div>
                                <div className="relative">
                                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400">
                                        <Lock size={18} />
                                    </div>
                                    <input
                                        {...register('password', { required: 'Password is required' })}
                                        className="w-full h-[52px] pl-12 pr-12 rounded-xl border border-gray-200 bg-gray-50/70 text-green-950 placeholder:text-gray-400 text-base focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent focus:bg-white transition-all"
                                        placeholder="Enter your password"
                                        type={showPassword ? 'text' : 'password'}
                                        autoComplete="current-password"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-brand-700 transition-colors"
                                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                                    >
                                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                </div>
                                {errors.password && (
                                    <p className="text-red-600 text-xs font-medium mt-1.5">{errors.password.message}</p>
                                )}
                            </div>

                            <TurnstileWidget onVerify={setTurnstileToken} onExpire={() => setTurnstileToken(null)} action="login" />

                            {error && (
                                <motion.div
                                    initial={{ opacity: 0, y: -6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className="bg-red-50 text-red-700 p-3.5 rounded-xl text-sm border border-red-100 font-medium"
                                >
                                    {error}
                                </motion.div>
                            )}

                            <button
                                disabled={isSubmitting || isRedirecting || !turnstileToken}
                                className="w-full h-[52px] bg-brand-600 hover:bg-brand-700 active:scale-[0.98] text-white font-semibold text-base rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 mt-2 disabled:opacity-60 disabled:cursor-not-allowed"
                                type="submit"
                            >
                                {(isSubmitting || isRedirecting)
                                    ? <Loader2 className="animate-spin" size={20} />
                                    : <><span>Sign in</span><ArrowRight size={18} /></>}
                            </button>
                        </form>

                        <SocialAuthButtons next={next} />

                        <div className="mt-8 text-center">
                            <p className="text-text-secondary text-sm">
                                Don&apos;t have an account?{' '}
                                <Link
                                    href={appendNextParam('/register', next)}
                                    className="text-brand-700 font-semibold hover:underline"
                                >
                                    Create an account
                                </Link>
                            </p>
                        </div>
                    </div>
                </motion.div>
            </div>
        </div>
    );
}

export default function LoginPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-white flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-brand-600" />
            </div>
        }>
            <LoginInner />
        </Suspense>
    );
}
