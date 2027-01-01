'use client';

import React, { useState, Suspense } from 'react';
import { useForm } from 'react-hook-form';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { Phone, Home, Store, Package, ArrowRight, Loader2 } from 'lucide-react';
import api from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { normalizePhoneNumber, handleApiError } from '@/lib/utils';
import { getPostAuthRoute, appendNextParam } from '@/lib/authRedirect';
import { ApiResponse, User } from '@/types';
import {
    AuthFormShell,
    authLabelClass,
    authInputClass,
    authPrimaryBtnClass,
    authErrorBannerClass,
} from '@/components/auth/AuthFormShell';
import { AuthCinematicSide, AuthCanvasRole } from '@/components/auth/AuthCinematicSide';

interface CompleteProfileForm {
    phone: string;
    role: AuthCanvasRole;
}

function CompleteProfileInner() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const next = searchParams.get('next');
    const { user, token, setAuth } = useAuthStore();
    const [error, setError] = useState<string | null>(null);

    const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm<CompleteProfileForm>({
        defaultValues: { role: 'resident' },
    });

    const selectedRole = watch('role');

    const onSubmit = async (data: CompleteProfileForm) => {
        try {
            setError(null);
            const res = await api.post<never, ApiResponse<{ user: User } | User>>('/auth/complete-profile', {
                phone: normalizePhoneNumber(data.phone),
                role: data.role,
            });

            // Handle both Laravel ({ data: { user } }) and flat ({ data: user }) payloads
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const payload = (res as any)?.data ?? res;
            const updatedUser = (payload?.user ?? payload) as User | undefined;

            if (updatedUser && token) {
                setAuth(updatedUser, token);
                if (updatedUser.phone_verified) {
                    router.replace(getPostAuthRoute(updatedUser, { next, fromSocial: true }));
                    return;
                }
            }

            router.replace(appendNextParam('/verify', next));
        } catch (err) {
            setError(handleApiError(err));
        }
    };

    const roles = [
        { value: 'resident', label: 'Resident', sub: 'Buy produce', Icon: Home },
        { value: 'trader', label: 'Trader', sub: 'Sell at market', Icon: Store },
        { value: 'delivery', label: 'Rider', sub: 'Deliver orders', Icon: Package },
    ] as const;

    return (
        <div className="min-h-screen w-full flex bg-[#F3F8F4]">
            <AuthCinematicSide
                activeRole={selectedRole}
                onRoleSelect={(r) => setValue('role', r)}
            />

            <AuthFormShell maxWidthClassName="max-w-[492px]" ariaLabel="Complete your profile">
                <div className="mb-7">
                    <h2 className="text-[1.75rem] sm:text-[2rem] font-bold text-green-950 tracking-[-0.025em] leading-tight mb-1.5">
                        Complete your profile
                    </h2>
                    <p className="text-[15px] text-green-950/65 leading-relaxed">
                        {user?.name ? `Welcome, ${user.name}! ` : 'Welcome! '}
                        Add your Kenyan phone number and choose how you will use Soko Mtaa.
                    </p>
                </div>

                <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
                    <div>
                        <label className={authLabelClass}>Phone number</label>
                        <div className="relative group">
                            <div className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-green-900/40 group-focus-within:text-brand-700 transition-colors">
                                <Phone size={17} />
                            </div>
                            <input
                                {...register('phone', {
                                    required: 'Phone number is required',
                                    pattern: {
                                        value: /^(?:\+254|254|0)?([17]\d{8})$/,
                                        message: 'Invalid Kenyan phone number format',
                                    },
                                })}
                                className={authInputClass}
                                placeholder="07XXXXXXXX or +254..."
                                type="tel"
                                autoComplete="tel"
                            />
                        </div>
                        {errors.phone && (
                            <p className="text-red-600 text-xs font-medium mt-1.5">{errors.phone.message}</p>
                        )}
                    </div>

                    <div>
                        <label className={authLabelClass}>I am joining as a...</label>
                        <div className="grid grid-cols-3 gap-2.5">
                            {roles.map(({ value, label, sub, Icon }) => {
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
                        type="submit"
                        disabled={isSubmitting}
                        className={`${authPrimaryBtnClass} mt-1`}
                    >
                        {isSubmitting ? (
                            <Loader2 className="animate-spin" size={20} />
                        ) : (
                            <>
                                <span>Continue</span>
                                <ArrowRight size={17} className="transition-transform duration-200 group-hover:translate-x-0.5" />
                            </>
                        )}
                    </button>
                </form>
            </AuthFormShell>
        </div>
    );
}

export default function CompleteProfilePage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-[#F3F8F4] flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-brand-600" />
            </div>
        }>
            <CompleteProfileInner />
        </Suspense>
    );
}
