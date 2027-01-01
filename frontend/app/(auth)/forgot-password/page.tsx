'use client';

import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import api from '@/lib/api';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Loader2, Phone, Lock, ArrowRight, ShieldCheck, KeyRound, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    AuthFormShell,
    authLabelClass,
    authInputClass,
    authInputWithRightIconClass,
    authOtpInputClass,
    authPrimaryBtnClass,
    authErrorBannerClass,
} from '@/components/auth/AuthFormShell';
import { AuthCinematicSide } from '@/components/auth/AuthCinematicSide';
import TurnstileWidget from '@/components/shared/TurnstileWidget';

interface ForgotPasswordForm {
    phone: string;
}

interface ResetPasswordForm {
    otp: string;
    password: string;
    password_confirmation: string;
}

const PasswordRequirement = ({ item, met }: { item: string; met: boolean }) => (
    <div className="flex items-center gap-1.5">
        <div
            className={`w-3.5 h-3.5 rounded-full flex items-center justify-center transition-colors ${
                met ? 'bg-emerald-100 text-brand-700' : 'bg-green-950/[0.06] text-green-950/35'
            }`}
        >
            {met ? <CheckCircle2 size={10} /> : <div className="w-1 h-1 rounded-full bg-current" />}
        </div>
        <span className={`text-[11px] font-medium transition-colors ${met ? 'text-brand-800' : 'text-green-950/50'}`}>
            {item}
        </span>
    </div>
);

export default function ForgotPasswordPage() {
    const [step, setStep] = useState<1 | 2 | 3>(1); // 1: phone, 2: otp+password, 3: success
    const [phone, setPhone] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [turnstileToken, setTurnstileToken] = useState<string | null>(null);

    const router = useRouter();

    const {
        register: registerForgot,
        handleSubmit: handleForgotSubmit,
        formState: { errors: forgotErrors }
    } = useForm<ForgotPasswordForm>();

    const {
        register: registerReset,
        handleSubmit: handleResetSubmit,
        formState: { errors: resetErrors },
        watch
    } = useForm<ResetPasswordForm>();

    const password = watch('password');

    const getStrength = (pwd: string) => {
        let s = 0;
        if (pwd.length >= 8) s++;
        if (/[a-z]/.test(pwd) && /[A-Z]/.test(pwd)) s++;
        if (/\d/.test(pwd)) s++;
        if (/[@$!%*?&]/.test(pwd)) s++;
        return s;
    };

    const onForgotSubmit = async (data: ForgotPasswordForm) => {
        try {
            setIsLoading(true);
            setError(null);
            if (!turnstileToken) {
                setError('Please complete the security check.');
                setIsLoading(false);
                return;
            }
            await api.post('/auth/forgot-password', { ...data, cf_turnstile_token: turnstileToken });
            setPhone(data.phone);
            setStep(2);
            setTurnstileToken(null); // reset for step 2
        } catch (err: unknown) {
            const errObj = err as { message?: string } | string;
            setError(typeof errObj === 'string' ? errObj : errObj?.message ?? 'Failed to send reset code.');
        } finally {
            setIsLoading(false);
        }
    };

    const onResetSubmit = async (data: ResetPasswordForm) => {
        try {
            setIsLoading(true);
            setError(null);
            await api.post('/auth/reset-password', {
                ...data,
                phone
            });
            setStep(3);
        } catch (err: unknown) {
            const errObj = err as { message?: string } | string;
            setError(typeof errObj === 'string' ? errObj : errObj?.message ?? 'Failed to reset password.');
        } finally {
            setIsLoading(false);
        }
    };

    // suppress unused var lint in case router is referenced later
    void router;

    return (
        <div className="min-h-screen w-full flex bg-[#F3F8F4]">
            {/* Left Panel — Cinematic Branding */}
            <AuthCinematicSide />

            {/* Right Panel — Frosted Glass Form */}
            <AuthFormShell ariaLabel="Password recovery">
                <AnimatePresence mode="wait">
                    {step === 1 && (
                        <motion.div
                            key="step1"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                        >
                            <div className="mb-7">
                                <div className="w-11 h-11 rounded-2xl bg-brand-50/90 border border-brand-200/70 flex items-center justify-center text-brand-700 mb-4 shadow-[0_4px_12px_-6px_rgba(22,101,52,0.28)]">
                                    <KeyRound size={20} />
                                </div>
                                <h2 className="text-[1.75rem] sm:text-[2rem] font-bold text-green-950 tracking-[-0.025em] leading-tight mb-1.5">
                                    Forgot password?
                                </h2>
                                <p className="text-[15px] text-green-950/65 leading-relaxed">
                                    Enter your registered phone number and we&apos;ll send a reset code via SMS.
                                </p>
                            </div>

                            <form onSubmit={handleForgotSubmit(onForgotSubmit)} className="space-y-4">
                                <div>
                                    <label className={authLabelClass}>
                                        Phone number
                                    </label>
                                    <div className="relative group">
                                        <div className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-green-900/40 group-focus-within:text-brand-700 transition-colors">
                                            <Phone size={17} />
                                        </div>
                                        <input
                                            {...registerForgot('phone', {
                                                required: 'Phone number is required',
                                                pattern: {
                                                    value: /^(?:\+254|254|0)?([17]\d{8})$/,
                                                    message: 'Invalid Kenyan phone number format'
                                                }
                                            })}
                                            className={authInputClass}
                                            placeholder="07XXXXXXXX or +254..."
                                            type="tel"
                                            autoComplete="tel"
                                        />
                                    </div>
                                    {forgotErrors.phone && (
                                        <p className="text-red-600 text-xs font-medium mt-1.5">{forgotErrors.phone.message}</p>
                                    )}
                                </div>

                                {error && (
                                    <div className={authErrorBannerClass} role="alert">
                                        <span>{error}</span>
                                    </div>
                                )}

                                <div className="pt-0.5">
                                    <TurnstileWidget
                                        onVerify={setTurnstileToken}
                                        onExpire={() => setTurnstileToken(null)}
                                        action="forgot-password"
                                    />
                                </div>

                                <button
                                    disabled={isLoading || !turnstileToken}
                                    className={`${authPrimaryBtnClass} mt-1`}
                                    type="submit"
                                >
                                    {isLoading ? (
                                        <Loader2 className="animate-spin" size={20} />
                                    ) : (
                                        <>
                                            <span>Send reset code</span>
                                            <ArrowRight size={17} className="transition-transform duration-200 group-hover:translate-x-0.5" />
                                        </>
                                    )}
                                </button>
                            </form>

                            <div className="mt-7 pt-5 border-t border-[#0A3D1F]/[0.08] text-center">
                                <Link
                                    href="/login"
                                    className="text-brand-700 font-semibold hover:text-brand-800 hover:underline underline-offset-2 text-sm inline-flex items-center justify-center gap-1.5 transition-colors"
                                >
                                    <ArrowRight size={15} className="rotate-180" />
                                    Back to sign in
                                </Link>
                            </div>
                        </motion.div>
                    )}

                    {step === 2 && (
                        <motion.div
                            key="step2"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                        >
                            <div className="mb-7">
                                <div className="w-11 h-11 rounded-2xl bg-brand-50/90 border border-brand-200/70 flex items-center justify-center text-brand-700 mb-4 shadow-[0_4px_12px_-6px_rgba(22,101,52,0.28)]">
                                    <ShieldCheck size={20} />
                                </div>
                                <h2 className="text-[1.75rem] sm:text-[2rem] font-bold text-green-950 tracking-[-0.025em] leading-tight mb-1.5">
                                    Reset password
                                </h2>
                                <p className="text-[15px] text-green-950/65 leading-relaxed">
                                    Enter the 6-digit code sent to <span className="font-semibold text-green-950 tabular-nums">{phone}</span>.
                                </p>
                            </div>

                            <form onSubmit={handleResetSubmit(onResetSubmit)} className="space-y-4">
                                <div>
                                    <label className={authLabelClass}>Reset code (OTP)</label>
                                    <input
                                        {...registerReset('otp', {
                                            required: 'Code is required',
                                            minLength: { value: 6, message: 'Code must be 6 digits' }
                                        })}
                                        className={authOtpInputClass}
                                        placeholder="••••••"
                                        maxLength={6}
                                        inputMode="numeric"
                                    />
                                    {resetErrors.otp && (
                                        <p className="text-red-600 text-xs font-medium mt-1.5 text-center">{resetErrors.otp.message}</p>
                                    )}
                                </div>

                                <div>
                                    <label className={authLabelClass}>New password</label>
                                    <div className="relative group">
                                        <div className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-green-900/40 group-focus-within:text-brand-700 transition-colors">
                                            <Lock size={17} />
                                        </div>
                                        <input
                                            {...registerReset('password', {
                                                required: 'Password is required',
                                                minLength: { value: 8, message: 'Password must be at least 8 characters' },
                                                pattern: {
                                                    value: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/,
                                                    message: 'Password must include uppercase, lowercase, number and special character'
                                                }
                                            })}
                                            className={authInputWithRightIconClass}
                                            placeholder="Create a strong password"
                                            type={showPassword ? 'text' : 'password'}
                                            autoComplete="new-password"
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

                                    {password && (
                                        <div className="mt-2.5 space-y-2">
                                            <div className="flex gap-1.5 h-1.5">
                                                {[1, 2, 3, 4].map((level) => {
                                                    const strength = getStrength(password);
                                                    const colors = ['bg-red-500', 'bg-orange-500', 'bg-amber-500', 'bg-brand-600'];
                                                    return (
                                                        <div
                                                            key={level}
                                                            className={`flex-1 rounded-full transition-all duration-300 ${
                                                                level <= strength ? colors[strength - 1] : 'bg-green-950/10'
                                                            }`}
                                                        />
                                                    );
                                                })}
                                            </div>
                                            <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                                                <PasswordRequirement item="8+ characters" met={password.length >= 8} />
                                                <PasswordRequirement item="Upper & lowercase" met={/[a-z]/.test(password) && /[A-Z]/.test(password)} />
                                                <PasswordRequirement item="At least one number" met={/\d/.test(password)} />
                                                <PasswordRequirement item="Special character" met={/[@$!%*?&]/.test(password)} />
                                            </div>
                                        </div>
                                    )}

                                    {resetErrors.password && (
                                        <p className="text-red-600 text-xs font-medium mt-1.5">{resetErrors.password.message}</p>
                                    )}
                                </div>

                                <div>
                                    <label className={authLabelClass}>Confirm password</label>
                                    <div className="relative group">
                                        <div className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-green-900/40 group-focus-within:text-brand-700 transition-colors">
                                            <Lock size={17} />
                                        </div>
                                        <input
                                            {...registerReset('password_confirmation', {
                                                required: 'Please confirm your password',
                                                validate: value => value === password || 'Passwords do not match'
                                            })}
                                            className={authInputClass}
                                            placeholder="Repeat your password"
                                            type={showPassword ? 'text' : 'password'}
                                            autoComplete="new-password"
                                        />
                                    </div>
                                    {resetErrors.password_confirmation && (
                                        <p className="text-red-600 text-xs font-medium mt-1.5">{resetErrors.password_confirmation.message}</p>
                                    )}
                                </div>

                                {error && (
                                    <div className={authErrorBannerClass} role="alert">
                                        <span>{error}</span>
                                    </div>
                                )}

                                <button
                                    disabled={isLoading || getStrength(password ?? '') < 4}
                                    className={`${authPrimaryBtnClass} mt-1`}
                                    type="submit"
                                >
                                    {isLoading ? <Loader2 className="animate-spin" size={20} /> : 'Save new password'}
                                </button>
                            </form>

                            <div className="mt-6 pt-5 border-t border-[#0A3D1F]/[0.08] text-center">
                                <button
                                    type="button"
                                    onClick={() => setStep(1)}
                                    className="text-green-950/65 text-sm font-semibold hover:text-brand-700 transition-colors"
                                >
                                    Didn&apos;t receive the code? Try again
                                </button>
                            </div>
                        </motion.div>
                    )}

                    {step === 3 && (
                        <motion.div
                            key="step3"
                            initial={{ opacity: 0, scale: 0.97 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                            className="text-center py-2"
                        >
                            <div className="w-16 h-16 bg-emerald-50 border border-emerald-200/70 rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-[0_8px_20px_-8px_rgba(22,101,52,0.28)]">
                                <CheckCircle2 size={32} className="text-brand-600" />
                            </div>
                            <h2 className="text-[1.75rem] font-bold text-green-950 tracking-[-0.025em] mb-2">
                                Password updated
                            </h2>
                            <p className="text-[15px] text-green-950/65 mb-7 leading-relaxed">
                                Your password has been reset. You can now sign in with your new password.
                            </p>

                            <Link
                                href="/login"
                                className={authPrimaryBtnClass}
                            >
                                <span>Proceed to sign in</span>
                                <ArrowRight size={17} className="transition-transform duration-200 group-hover:translate-x-0.5" />
                            </Link>
                        </motion.div>
                    )}
                </AnimatePresence>
            </AuthFormShell>
        </div>
    );
}
