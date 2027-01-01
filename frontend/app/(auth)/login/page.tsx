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
import {
    AuthFormShell,
    authLabelClass,
    authInputClass,
    authInputWithRightIconClass,
    authPrimaryBtnClass,
    authErrorBannerClass,
} from '@/components/auth/AuthFormShell';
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
        <div className="min-h-screen w-full flex bg-[#F3F8F4]">
            <AuthCinematicSide />

            <AuthFormShell ariaLabel="Account sign-in">
                <div className="mb-7">
                    <h2 className="text-[1.75rem] sm:text-[2rem] font-bold text-green-950 tracking-[-0.025em] leading-tight mb-1.5">
                        Welcome back
                    </h2>
                    <p className="text-[15px] text-green-950/65 leading-relaxed">
                        Sign in with your phone number or email to continue.
                    </p>
                </div>

                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                    <div>
                        <label className={authLabelClass}>
                            Phone number or email
                        </label>
                        <div className="relative group">
                            <div className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-green-900/40 group-focus-within:text-brand-700 transition-colors">
                                <AtSign size={17} />
                            </div>
                            <input
                                {...register('identifier', {
                                    required: 'Please enter your phone number or email',
                                })}
                                className={authInputClass}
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
                        <div className="flex justify-between items-center mb-1.5">
                            <label className="text-[13px] font-semibold text-green-950/90 tracking-[-0.01em]">
                                Password
                            </label>
                            <Link
                                href="/forgot-password"
                                className="text-xs text-brand-700 font-semibold hover:text-brand-800 hover:underline underline-offset-2 transition-colors"
                            >
                                Forgot password?
                            </Link>
                        </div>
                        <div className="relative group">
                            <div className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-green-900/40 group-focus-within:text-brand-700 transition-colors">
                                <Lock size={17} />
                            </div>
                            <input
                                {...register('password', { required: 'Password is required' })}
                                className={authInputWithRightIconClass}
                                placeholder="Enter your password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="current-password"
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-green-900/45 hover:text-brand-700 hover:bg-brand-50/70 transition-colors"
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                            >
                                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                            </button>
                        </div>
                        {errors.password && (
                            <p className="text-red-600 text-xs font-medium mt-1.5">{errors.password.message}</p>
                        )}
                    </div>

                    <div className="pt-0.5">
                        <TurnstileWidget onVerify={setTurnstileToken} onExpire={() => setTurnstileToken(null)} action="login" />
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

                    <button
                        disabled={isSubmitting || isRedirecting || !turnstileToken}
                        className={`${authPrimaryBtnClass} mt-1`}
                        type="submit"
                    >
                        {(isSubmitting || isRedirecting)
                            ? <Loader2 className="animate-spin" size={20} />
                            : (
                                <>
                                    <span>Sign in</span>
                                    <ArrowRight size={17} className="transition-transform duration-200 group-hover:translate-x-0.5" />
                                </>
                            )}
                    </button>
                </form>

                <SocialAuthButtons next={next} />

                <div className="mt-7 pt-5 border-t border-[#0A3D1F]/[0.08] text-center">
                    <p className="text-green-950/65 text-sm">
                        Don&apos;t have an account?{' '}
                        <Link
                            href={appendNextParam('/register', next)}
                            className="text-brand-700 font-semibold hover:text-brand-800 hover:underline underline-offset-2 transition-colors"
                        >
                            Create an account
                        </Link>
                    </p>
                </div>
            </AuthFormShell>
        </div>
    );
}

export default function LoginPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-[#F3F8F4] flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-brand-600" />
            </div>
        }>
            <LoginInner />
        </Suspense>
    );
}
