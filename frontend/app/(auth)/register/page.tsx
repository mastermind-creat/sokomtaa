'use client';

import React, { Suspense } from 'react';
import { useForm } from 'react-hook-form';
import api from '@/lib/api';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
    Loader2,
    Phone,
    Mail,
    User as UserIcon,
    Lock,
    ArrowRight,
    Store,
    Home,
    CheckCircle2,
    Eye,
    EyeOff,
    Package
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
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
import { normalizePhoneNumber, handleApiError } from '@/lib/utils';
import { appendNextParam } from '@/lib/authRedirect';
import TurnstileWidget from '@/components/shared/TurnstileWidget';
import { SocialAuthButtons } from '@/components/auth/SocialAuthButtons';

type RegistrationMode = 'phone' | 'email';

interface RegisterFormData {
    name: string;
    phone?: string;
    email?: string;
    role: 'resident' | 'trader' | 'delivery';
    password: string;
    password_confirmation: string;
    preferred_language: string;
}

// RFC 5322 email pattern
const EMAIL_PATTERN = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}$/;

function RegisterInner() {
    const { register, handleSubmit, watch, formState: { errors, isSubmitting }, clearErrors, setValue } =
        useForm<RegisterFormData>({
            defaultValues: {
                preferred_language: 'en',
                role: 'resident',
            } as RegisterFormData,
        });

    const setAuth = useAuthStore((state) => state.setAuth);
    const router = useRouter();
    const searchParams = useSearchParams();
    const next = searchParams.get('next');
    const [registrationMode, setRegistrationMode] = React.useState<RegistrationMode>('phone');
    const [error, setError] = React.useState<string | null>(null);
    const [showPassword, setShowPassword] = React.useState(false);
    const [isRedirecting, setIsRedirecting] = React.useState(false);
    const [turnstileToken, setTurnstileToken] = React.useState<string | null>(null);

    const selectedRole = watch('role');
    const password = watch('password');

    // Clear identifier field errors when switching modes
    const handleModeSwitch = (mode: RegistrationMode) => {
        setRegistrationMode(mode);
        setError(null);
        if (mode === 'phone') {
            setValue('email', '');
            clearErrors('email');
        } else {
            setValue('phone', '');
            clearErrors('phone');
        }
    };

    const passwordStrength = (() => {
        if (!password) return 0;
        let s = 0;
        if (password.length >= 8) s++;
        if (/[a-z]/.test(password) && /[A-Z]/.test(password)) s++;
        if (/\d/.test(password)) s++;
        if (/[@$!%*?&]/.test(password)) s++;
        return s;
    })();
    const isPasswordStrong = passwordStrength === 4;

    const onSubmit = async (data: RegisterFormData) => {
        try {
            setError(null);
            if (!turnstileToken) {
                setError('Please complete the security check.');
                return;
            }

            // Build payload — only include the active identifier
            const payload: Record<string, unknown> = {
                name: data.name,
                role: data.role,
                password: data.password,
                password_confirmation: data.password_confirmation,
                preferred_language: data.preferred_language,
                cf_turnstile_token: turnstileToken,
            };

            if (registrationMode === 'phone') {
                payload.phone = normalizePhoneNumber(data.phone ?? '');
            } else {
                payload.email = data.email;
            }

            const response = await api.post('/auth/register', payload) as unknown as ApiResponse<AuthResponse>;
            setAuth(response.data.user, response.data.token);
            setIsRedirecting(true);

            if (registrationMode === 'email') {
                router.replace(appendNextParam('/verify-email', next));
            } else {
                router.replace(appendNextParam('/verify', next));
            }
        } catch (err: unknown) {
            setError(handleApiError(err));
            setIsRedirecting(false);
        }
    };

    return (
        <div className="min-h-screen w-full flex bg-[#F3F8F4]">
            {/* Left Panel — Editorial Market Canvas */}
            <AuthCinematicSide
                activeRole={selectedRole}
                onRoleSelect={(r) => setValue('role', r)}
            />

            {/* Right Panel — Frosted Glass Form */}
            <AuthFormShell maxWidthClassName="max-w-[492px]" ariaLabel="Create account">
                <div className="mb-6">
                    <h2 className="text-[1.75rem] sm:text-[2rem] font-bold text-green-950 tracking-[-0.025em] leading-tight mb-1.5">
                        Create your account
                    </h2>
                    <p className="text-[15px] text-green-950/65 leading-relaxed">
                        Join residents, traders, and riders on Soko Mtaa.
                    </p>
                </div>

                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                    {/* Full Name */}
                    <div>
                        <label className={authLabelClass}>Full name</label>
                        <div className="relative group">
                            <div className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-green-900/40 group-focus-within:text-brand-700 transition-colors">
                                <UserIcon size={17} />
                            </div>
                            <input
                                {...register('name', { required: 'Full name is required' })}
                                className={authInputClass}
                                placeholder="e.g. John Kamau"
                                autoComplete="name"
                            />
                        </div>
                        {errors.name && <p className="text-red-600 text-xs font-medium mt-1.5">{errors.name.message}</p>}
                    </div>

                    {/* Phone / Email Toggle */}
                    <div>
                        <label className={authLabelClass}>Register with</label>
                        <div
                            className="flex rounded-xl border border-[#0A3D1F]/10 bg-green-950/[0.04] p-1 mb-2.5"
                            role="group"
                            aria-label="Registration method"
                        >
                            <button
                                type="button"
                                role="radio"
                                aria-checked={registrationMode === 'phone'}
                                data-testid="toggle-phone"
                                onClick={() => handleModeSwitch('phone')}
                                className={`flex-1 min-h-[42px] flex items-center justify-center gap-2 rounded-lg text-[13px] font-semibold transition-all duration-200 ${
                                    registrationMode === 'phone'
                                        ? 'bg-white text-brand-800 shadow-[0_2px_8px_-3px_rgba(7,33,18,0.16)]'
                                        : 'text-green-950/60 hover:text-green-950'
                                }`}
                            >
                                <Phone size={14} />
                                Phone number
                            </button>
                            <button
                                type="button"
                                role="radio"
                                aria-checked={registrationMode === 'email'}
                                data-testid="toggle-email"
                                onClick={() => handleModeSwitch('email')}
                                className={`flex-1 min-h-[42px] flex items-center justify-center gap-2 rounded-lg text-[13px] font-semibold transition-all duration-200 ${
                                    registrationMode === 'email'
                                        ? 'bg-white text-brand-800 shadow-[0_2px_8px_-3px_rgba(7,33,18,0.16)]'
                                        : 'text-green-950/60 hover:text-green-950'
                                }`}
                            >
                                <Mail size={14} />
                                Email address
                            </button>
                        </div>

                        {/* Phone input */}
                        {registrationMode === 'phone' && (
                            <div>
                                <div className="relative group">
                                    <div className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-green-900/40 group-focus-within:text-brand-700 transition-colors">
                                        <Phone size={17} />
                                    </div>
                                    <input
                                        {...register('phone', {
                                            required: registrationMode === 'phone' ? 'Phone number is required' : false,
                                            pattern: registrationMode === 'phone' ? {
                                                value: /^(?:\+254|254|0)?([17]\d{8})$/,
                                                message: 'Invalid Kenyan phone number format',
                                            } : undefined,
                                        })}
                                        className={authInputClass}
                                        placeholder="07XXXXXXXX or +254..."
                                        type="tel"
                                        autoComplete="tel"
                                        data-testid="input-phone"
                                    />
                                </div>
                                {errors.phone && (
                                    <p className="text-red-600 text-xs font-medium mt-1.5">{errors.phone.message}</p>
                                )}
                            </div>
                        )}

                        {/* Email input */}
                        {registrationMode === 'email' && (
                            <div>
                                <div className="relative group">
                                    <div className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-green-900/40 group-focus-within:text-brand-700 transition-colors">
                                        <Mail size={17} />
                                    </div>
                                    <input
                                        {...register('email', {
                                            required: registrationMode === 'email' ? 'Email address is required' : false,
                                            pattern: registrationMode === 'email' ? {
                                                value: EMAIL_PATTERN,
                                                message: 'Please enter a valid email address',
                                            } : undefined,
                                        })}
                                        className={authInputClass}
                                        placeholder="you@example.com"
                                        type="email"
                                        autoComplete="email"
                                        data-testid="input-email"
                                    />
                                </div>
                                {errors.email && (
                                    <p className="text-red-600 text-xs font-medium mt-1.5">{errors.email.message}</p>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Role Selection */}
                    <div>
                        <label className={authLabelClass}>I am joining as a...</label>
                        <div className="grid grid-cols-3 gap-2.5">
                            {(
                                [
                                    { value: 'resident', label: 'Resident', sub: 'Buy produce', Icon: Home },
                                    { value: 'trader', label: 'Trader', sub: 'Sell at market', Icon: Store },
                                    { value: 'delivery', label: 'Rider', sub: 'Deliver orders', Icon: Package },
                                ] as const
                            ).map(({ value, label, sub, Icon }) => {
                                const isSelected = selectedRole === value;
                                return (
                                    <label
                                        key={value}
                                        className={`relative flex flex-col items-center gap-1.5 px-2.5 py-3.5 rounded-xl border cursor-pointer transition-all duration-200 ${
                                            isSelected
                                                ? 'border-brand-600/80 bg-brand-50/85 shadow-[0_6px_18px_-10px_rgba(22,101,52,0.4)] ring-2 ring-brand-500/15'
                                                : 'border-[#0A3D1F]/10 bg-white/60 hover:bg-white/90 hover:border-[#0A3D1F]/22'
                                        }`}
                                    >
                                        <input {...register('role')} type="radio" value={value} className="sr-only" />
                                        <div
                                            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                                                isSelected ? 'bg-brand-600 text-white' : 'bg-green-950/[0.05] text-green-900/50'
                                            }`}
                                        >
                                            <Icon size={18} />
                                        </div>
                                        <span
                                            className={`font-semibold text-[13px] ${
                                                isSelected ? 'text-green-950' : 'text-green-950/80'
                                            }`}
                                        >
                                            {label}
                                        </span>
                                        <span className="text-[11px] text-green-950/55 text-center leading-tight">
                                            {sub}
                                        </span>
                                    </label>
                                );
                            })}
                        </div>
                    </div>

                    {/* Password */}
                    <div>
                        <label className={authLabelClass}>Password</label>
                        <div className="relative group">
                            <div className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-green-900/40 group-focus-within:text-brand-700 transition-colors">
                                <Lock size={17} />
                            </div>
                            <input
                                {...register('password', {
                                    required: 'Password is required',
                                    minLength: { value: 8, message: 'Password must be at least 8 characters' },
                                    pattern: {
                                        value: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/,
                                        message: 'Password must include uppercase, lowercase, number and special character',
                                    },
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

                        {/* Strength Indicator */}
                        {password && (
                            <div className="mt-2.5 space-y-2">
                                <div className="flex gap-1.5 h-1.5">
                                    {[1, 2, 3, 4].map((level) => {
                                        const colors = ['bg-red-500', 'bg-orange-500', 'bg-amber-500', 'bg-brand-600'];
                                        return (
                                            <div
                                                key={level}
                                                className={`flex-1 rounded-full transition-all duration-300 ${
                                                    level <= passwordStrength ? colors[passwordStrength - 1] : 'bg-green-950/10'
                                                }`}
                                            />
                                        );
                                    })}
                                </div>
                                <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                                    <Requirement item="8+ characters" met={password.length >= 8} />
                                    <Requirement item="Upper & lowercase" met={/[a-z]/.test(password) && /[A-Z]/.test(password)} />
                                    <Requirement item="At least one number" met={/\d/.test(password)} />
                                    <Requirement item="Special character" met={/[@$!%*?&]/.test(password)} />
                                </div>
                            </div>
                        )}

                        {errors.password && (
                            <p className="text-red-600 text-xs font-medium mt-1.5">{errors.password.message}</p>
                        )}
                    </div>

                    {/* Confirm Password */}
                    <div>
                        <label className={authLabelClass}>Confirm password</label>
                        <div className="relative group">
                            <div className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-green-900/40 group-focus-within:text-brand-700 transition-colors">
                                <Lock size={17} />
                            </div>
                            <input
                                {...register('password_confirmation', {
                                    required: 'Please confirm your password',
                                    validate: (val) => val === password || 'Passwords do not match',
                                })}
                                className={authInputClass}
                                placeholder="Repeat your password"
                                type="password"
                                autoComplete="new-password"
                            />
                        </div>
                        {errors.password_confirmation && (
                            <p className="text-red-600 text-xs font-medium mt-1.5">
                                {errors.password_confirmation.message}
                            </p>
                        )}
                    </div>

                    {/* Cloudflare Turnstile */}
                    <div className="pt-0.5">
                        <TurnstileWidget
                            onVerify={setTurnstileToken}
                            onExpire={() => setTurnstileToken(null)}
                            action="register"
                        />
                    </div>

                    {/* Error Banner */}
                    {error && (
                        <motion.div
                            initial={{ opacity: 0, y: -6 }}
                            animate={{ opacity: 1, y: 0 }}
                            className={authErrorBannerClass}
                            role="alert"
                        >
                            <span>{error}</span>
                        </motion.div>
                    )}

                    {/* Submit Button */}
                    <button
                        disabled={isSubmitting || isRedirecting || !isPasswordStrong || !turnstileToken}
                        className={`${authPrimaryBtnClass} mt-1`}
                        type="submit"
                    >
                        {isSubmitting || isRedirecting ? (
                            <Loader2 className="animate-spin" size={20} />
                        ) : (
                            <>
                                <span>Create account</span>
                                <ArrowRight size={17} className="transition-transform duration-200 group-hover:translate-x-0.5" />
                            </>
                        )}
                    </button>

                    <SocialAuthButtons next={next} />

                    <div className="pt-5 border-t border-[#0A3D1F]/[0.08] text-center">
                        <p className="text-sm text-green-950/65">
                            Already have an account?{' '}
                            <Link
                                href={appendNextParam('/login', next)}
                                className="text-brand-700 font-semibold hover:text-brand-800 hover:underline underline-offset-2 transition-colors"
                            >
                                Sign in
                            </Link>
                        </p>
                    </div>
                </form>
            </AuthFormShell>
        </div>
    );
}

export default function RegisterPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-[#F3F8F4] flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-brand-600" />
            </div>
        }>
            <RegisterInner />
        </Suspense>
    );
}

const Requirement = ({ item, met }: { item: string; met: boolean }) => (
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
