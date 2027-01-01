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
import { Logo } from '@/components/shared/Logo';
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
        <div className="bg-white min-h-screen w-full flex">
            <AuthCinematicSide
                activeRole={selectedRole}
                onRoleSelect={(r) => setValue('role', r)}
            />

            <motion.div
                className="w-full lg:w-[48%] xl:w-[50%] flex flex-col justify-center items-center px-6 py-12 lg:px-16 bg-white"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.35 }}
            >
                <div className="w-full max-w-md">
                    <div className="lg:hidden flex flex-col items-center mb-8">
                        <Logo variant="icon" width={56} height={56} className="mb-3" />
                    </div>

                    <div className="mb-8">
                        <p className="text-xs font-semibold text-brand-700 mb-2">Final step</p>
                        <h2 className="text-3xl font-bold text-green-950 tracking-tight mb-2">
                            Complete your profile
                        </h2>
                        <p className="text-[15px] text-text-secondary">
                            {user?.name ? `Welcome, ${user.name}! ` : 'Welcome! '}
                            Add your Kenyan phone number and choose how you will use Soko Mtaa.
                        </p>
                    </div>

                    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
                        <div>
                            <label className="block text-sm font-semibold text-green-950 mb-2">Phone number</label>
                            <div className="relative">
                                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400">
                                    <Phone size={18} />
                                </div>
                                <input
                                    {...register('phone', {
                                        required: 'Phone number is required',
                                        pattern: {
                                            value: /^(?:\+254|254|0)?([17]\d{8})$/,
                                            message: 'Invalid Kenyan phone number format',
                                        },
                                    })}
                                    className="w-full h-[52px] pl-12 pr-4 rounded-xl border border-gray-200 bg-gray-50/70 text-green-950 placeholder:text-gray-400 text-base focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent focus:bg-white transition-all"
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
                            <label className="block text-sm font-semibold text-green-950 mb-3">I am joining as a...</label>
                            <div className="grid grid-cols-3 gap-3">
                                {roles.map(({ value, label, sub, Icon }) => (
                                    <label
                                        key={value}
                                        className={`relative flex flex-col items-center gap-2 p-4 rounded-xl border cursor-pointer transition-all ${
                                            selectedRole === value
                                                ? 'border-brand-600 bg-brand-50/70'
                                                : 'border-gray-200 bg-gray-50/70 hover:border-gray-300'
                                        }`}
                                    >
                                        <input {...register('role')} type="radio" value={value} className="sr-only" />
                                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                                            selectedRole === value ? 'bg-brand-100' : 'bg-gray-100'
                                        }`}>
                                            <Icon size={20} className={selectedRole === value ? 'text-brand-700' : 'text-gray-400'} />
                                        </div>
                                        <span className={`font-semibold text-sm ${selectedRole === value ? 'text-brand-800' : 'text-gray-700'}`}>
                                            {label}
                                        </span>
                                        <span className="text-xs text-gray-500 text-center leading-tight">{sub}</span>
                                    </label>
                                ))}
                            </div>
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

                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="w-full h-[52px] bg-brand-600 hover:bg-brand-700 active:scale-[0.98] text-white font-semibold text-base rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 mt-2 disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                            {isSubmitting ? (
                                <Loader2 className="animate-spin" size={20} />
                            ) : (
                                <>Continue <ArrowRight size={18} /></>
                            )}
                        </button>
                    </form>
                </div>
            </motion.div>
        </div>
    );
}

export default function CompleteProfilePage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-white flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-brand-600" />
            </div>
        }>
            <CompleteProfileInner />
        </Suspense>
    );
}
