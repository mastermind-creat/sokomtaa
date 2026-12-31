'use client';

import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { 
    User as UserIcon, 
    Mail, 
    Phone, 
    Globe, 
    Lock, 
    LogOut, 
    Camera, 
    CheckCircle2, 
    ChevronRight,
    Loader2,
    Shield,
    Languages,
    Bell,
    CreditCard,
    History,
    Settings2,
    ShieldCheck,
    Palette,
    Store,
    MapPin,
    Clock
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import DashboardLayout from '@/components/shared/DashboardLayout';
import { motion, AnimatePresence } from 'framer-motion';
import { uploadToCloudinary } from '@/lib/cloudinary';
import { User, ApiResponse } from '@/types';
import { useAuthStore } from '@/store/authStore';
import Image from 'next/image';
import { useTranslation } from '@/hooks/useTranslation';
import DeliveryDefaultsCard from '@/components/resident/DeliveryDefaultsCard';
import { toast } from 'sonner';

interface TraderSummary {
    business_name?: string;
    stall_type?: 'managed' | 'independent';
    is_open?: boolean;
    opening_time?: string | null;
    closing_time?: string | null;
    avatar_url?: string | null;
    verification_status?: string;
    market?: { id: number; name: string } | null;
    stall?: { id: number; stall_number: string } | null;
}

export default function ResidentProfilePage() {
    const router = useRouter();
    const queryClient = useQueryClient();
    const { logout } = useAuthStore();
    const { t, locale, toggleLocale } = useTranslation();
    
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [isUpdating, setIsUpdating] = useState(false);

    const { data: user, isLoading } = useQuery<User>({
        queryKey: ['profile'],
        queryFn: async () => {
            const res = await api.get<never, ApiResponse<User>>('/profile');
            return res.data;
        },
    });

    const { data: traderSummary } = useQuery<TraderSummary | null>({
        queryKey: ['trader-profile-summary'],
        queryFn: async () => {
            try {
                const res = await api.get<never, ApiResponse<TraderSummary>>('/trader/me');
                return res.data ?? null;
            } catch {
                return null;
            }
        },
        enabled: user?.role === 'trader',
        retry: false,
    });

    useEffect(() => {
        if (user) {
            setName(user.name);
            setEmail(user.email || '');
        }
    }, [user]);

    const updateProfileMutation = useMutation({
        mutationFn: (data: Partial<User>) => api.patch('/profile', data),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['profile'] });
            useAuthStore.getState().refreshUser();
            setIsUpdating(false);
            toast.success('Profile updated.');
        },
        onError: () => {
            setIsUpdating(false);
            toast.error('Failed to update profile.');
        }
    });

    const { mutate: uploadAvatar, isPending: isUploadingAvatar } = useMutation({
        mutationFn: async (file: File) => {
            // 1. Upload directly to Cloudinary
            const url = await uploadToCloudinary(file, 'profiles');
            
            // 2. Update our backend with the new URL
            return api.patch('/profile', { avatar_url: url });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['profile'] });
            useAuthStore.getState().refreshUser();
            toast.success('Profile photo updated.');
        },
        onError: (err: any) => {
            toast.error(err.message || 'Failed to upload image');
        }
    });

    const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            uploadAvatar(e.target.files[0]);
        }
    };

    const handleLogout = async () => {
        try {
            await api.post('/auth/logout');
            logout();
            router.push('/login');
        } catch (error) {
            logout();
            router.push('/login');
        }
    };

    if (isLoading) {
        return (
            <div className="min-h-screen bg-surface-base flex flex-col items-center justify-center">
                <div className="relative">
                    <Loader2 className="animate-spin text-brand-600 mb-4" size={48} />
                    <div className="absolute inset-0 blur-xl bg-brand-400/20 animate-pulse" />
                </div>
                <p className="text-xs font-black text-brand-700 uppercase tracking-[0.3em] animate-pulse">Loading Profile...</p>
            </div>
        );
    }

    const isManagedStall = traderSummary?.stall_type === 'managed';

    return (
        <DashboardLayout title="My Account">
            <div className="max-w-4xl mx-auto space-y-6 sm:space-y-8 pb-32">
                
                {/* 1. Profile Hero Section */}
                <section className="relative">
                    <div className="bg-gradient-to-br from-green-950 via-green-900 to-brand-900 p-6 sm:p-10 lg:p-12 rounded-[2rem] sm:rounded-[3rem] text-white shadow-2xl relative overflow-hidden">
                        {/* Abstract background elements */}
                        <div className="absolute top-0 right-0 w-72 h-72 bg-white/5 rounded-full -mr-36 -mt-36 blur-3xl" />
                        <div className="absolute bottom-0 left-0 w-56 h-56 bg-brand-500/10 rounded-full -ml-28 -mb-28 blur-2xl" />
                        
                        <div className="relative flex flex-col sm:flex-row items-center gap-5 sm:gap-8 lg:gap-10">
                            <div className="relative shrink-0">
                                <motion.div 
                                    whileTap={{ scale: 0.97 }}
                                    className="w-24 h-24 sm:w-32 sm:h-32 lg:w-36 lg:h-36 bg-brand-500 rounded-[1.75rem] sm:rounded-[2.5rem] flex items-center justify-center text-4xl sm:text-5xl font-black shadow-2xl border-4 border-white/20 relative overflow-hidden"
                                >
                                    {user?.avatar_url ? (
                                        <Image src={user.avatar_url} alt={user.name} fill className="object-cover" unoptimized />
                                    ) : (
                                        <span className="text-white opacity-90">{user?.name?.charAt(0)}</span>
                                    )}
                                </motion.div>
                                <label className="absolute -bottom-1 -right-1 w-11 h-11 bg-white text-green-950 rounded-2xl flex items-center justify-center shadow-xl hover:bg-brand-50 active:scale-90 transition-all border border-gray-100 cursor-pointer">
                                    {isUploadingAvatar ? (
                                        <Loader2 size={18} className="animate-spin text-brand-600" />
                                    ) : (
                                        <Camera size={18} />
                                    )}
                                    <input type="file" accept="image/*" onChange={handleAvatarChange} className="hidden" />
                                </label>
                            </div>

                            <div className="text-center sm:text-left space-y-2.5 min-w-0 flex-1">
                                <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                                    <span className="px-3 py-1 bg-brand-500/20 backdrop-blur-md border border-brand-500/30 rounded-full text-[10px] font-black uppercase tracking-widest text-brand-200">
                                        {user?.role === 'trader' 
                                            ? 'Soko Mtaa Trader' 
                                            : user?.role === 'delivery' 
                                                ? 'Delivery Personnel' 
                                                : user?.role === 'admin' 
                                                    ? 'County Administrator' 
                                                    : 'Resident Member'}
                                    </span>
                                    {user?.role === 'trader' && traderSummary && (
                                        <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 border ${
                                            isManagedStall
                                                ? 'bg-blue-500/20 border-blue-400/40 text-blue-200'
                                                : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                                        }`}>
                                            {isManagedStall ? <Lock size={11} /> : <MapPin size={11} />}
                                            {isManagedStall ? 'Managed Stall' : 'Independent Stall'}
                                        </span>
                                    )}
                                    {user?.phone_verified ? (
                                        <span className="px-3 py-1 bg-blue-500/20 backdrop-blur-md border border-blue-500/30 rounded-full text-[10px] font-black uppercase tracking-widest text-blue-200 flex items-center gap-1.5">
                                            <CheckCircle2 size={12} /> Verified
                                        </span>
                                    ) : (
                                        <span className="px-3 py-1 bg-amber-500/20 backdrop-blur-md border border-amber-500/30 rounded-full text-[10px] font-black uppercase tracking-widest text-amber-200 flex items-center gap-1.5">
                                            <Shield size={12} /> Unverified
                                        </span>
                                    )}
                                </div>
                                <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight leading-tight truncate">{user?.name}</h2>
                                <p className="text-brand-200/90 text-xs sm:text-sm font-medium flex items-center justify-center sm:justify-start gap-2 truncate">
                                    <Mail size={14} className="shrink-0" /> {user?.email || 'No email provided'}
                                </p>
                            </div>
                        </div>
                    </div>
                </section>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
                    {/* Left Column */}
                    <div className="lg:col-span-2 space-y-6 sm:space-y-8">
                        {/* Trader Stall Summary & Manage Stall CTA */}
                        {user?.role === 'trader' && (
                            <div className="bg-white p-5 sm:p-8 rounded-3xl sm:rounded-[2.5rem] border border-gray-100 shadow-brand-sm space-y-5">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex items-center gap-3.5 min-w-0">
                                        <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-brand-50 border border-brand-100 flex items-center justify-center text-brand-600 shrink-0 overflow-hidden relative">
                                            {traderSummary?.avatar_url ? (
                                                <Image src={traderSummary.avatar_url} alt={traderSummary.business_name || 'Stall'} fill className="object-cover" unoptimized />
                                            ) : (
                                                <Store size={24} />
                                            )}
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h3 className="text-base sm:text-lg font-black text-green-950 truncate">
                                                    {traderSummary?.business_name || 'My Stall'}
                                                </h3>
                                                {traderSummary && (
                                                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                                                        traderSummary.is_open ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                                                    }`}>
                                                        {traderSummary.is_open ? 'Open' : 'Closed'}
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-xs text-text-secondary font-medium mt-0.5 truncate">
                                                {traderSummary?.market?.name
                                                    ? `${traderSummary.market.name}${traderSummary.stall?.stall_number ? ` · Stall ${traderSummary.stall.stall_number}` : ''}`
                                                    : 'Complete your stall setup to go live'}
                                            </p>
                                        </div>
                                    </div>
                                    {traderSummary && (
                                        <span className={`shrink-0 px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider border flex items-center gap-1 ${
                                            isManagedStall
                                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        }`}>
                                            {isManagedStall ? <Lock size={10} /> : <MapPin size={10} />}
                                            {isManagedStall ? 'Managed' : 'Independent'}
                                        </span>
                                    )}
                                </div>

                                <div className={`p-3.5 rounded-2xl border text-xs leading-relaxed font-medium ${
                                    isManagedStall
                                        ? 'bg-blue-50/70 border-blue-100 text-blue-950'
                                        : 'bg-emerald-50/70 border-emerald-100 text-emerald-950'
                                }`}>
                                    {isManagedStall ? (
                                        <span>You can update your stall <strong>name, photo, description, and hours</strong>. Stall location is locked to your county-allocated market.</span>
                                    ) : (
                                        <span>You can update your stall <strong>name, photo, description, exact GPS location, and hours</strong> anytime.</span>
                                    )}
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                    {(traderSummary?.opening_time || traderSummary?.closing_time) && (
                                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-500">
                                            <Clock size={14} className="text-brand-600" />
                                            {traderSummary.opening_time || '--:--'} – {traderSummary.closing_time || '--:--'}
                                        </span>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => router.push('/trader/profile')}
                                        className="w-full sm:w-auto sm:ml-auto h-12 px-6 bg-brand-600 hover:bg-brand-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-brand-200 active:scale-95 transition-all"
                                    >
                                        <Store size={16} />
                                        {traderSummary ? 'Manage Stall' : 'Set Up My Stall'}
                                        <ChevronRight size={16} />
                                    </button>
                                </div>
                            </div>
                        )}

                        <div className="bg-white p-5 sm:p-8 rounded-3xl sm:rounded-[2.5rem] border border-gray-100 shadow-brand-sm space-y-5 sm:space-y-6">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <h3 className="text-xs sm:text-sm font-black uppercase tracking-[0.18em] text-green-950 flex items-center gap-2.5">
                                    <div className="w-8 h-8 rounded-xl bg-brand-50 flex items-center justify-center text-brand-600 shrink-0">
                                        <UserIcon size={17} />
                                    </div>
                                    Personal Information
                                </h3>
                                {!isUpdating ? (
                                    <button 
                                        type="button"
                                        onClick={() => setIsUpdating(true)}
                                        className="h-9 px-3.5 rounded-xl bg-brand-50 text-[10px] font-black uppercase tracking-widest text-brand-700 hover:bg-brand-100 active:scale-95 transition-all"
                                    >
                                        Edit Details
                                    </button>
                                ) : (
                                    <button 
                                        type="button"
                                        onClick={() => setIsUpdating(false)}
                                        className="h-9 px-3.5 rounded-xl bg-gray-100 text-[10px] font-black uppercase tracking-widest text-text-muted hover:text-text-primary active:scale-95 transition-all"
                                    >
                                        Cancel
                                    </button>
                                )}
                            </div>
                            
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                                <div className="space-y-2">
                                     <label className="text-[10px] font-black text-text-muted uppercase tracking-[0.18em] pl-1">Display Name</label>
                                     <div className="relative group">
                                        <UserIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-brand-600 transition-colors" size={18} />
                                        <input 
                                            value={name}
                                            disabled={!isUpdating}
                                            onChange={(e) => setName(e.target.value)}
                                            className={`w-full h-12 sm:h-14 pl-11 pr-4 bg-neutral-50 rounded-2xl border-2 transition-all font-bold text-base sm:text-sm outline-none ${
                                                isUpdating ? 'border-brand-100 bg-white focus:border-brand-500 shadow-inner' : 'border-transparent'
                                            }`}
                                            placeholder="Your Name"
                                        />
                                     </div>
                                </div>

                                <div className="space-y-2">
                                     <label className="text-[10px] font-black text-text-muted uppercase tracking-[0.18em] pl-1">Email Address</label>
                                     <div className="relative group">
                                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-brand-600 transition-colors" size={18} />
                                        <input 
                                            value={email}
                                            disabled={!isUpdating}
                                            onChange={(e) => setEmail(e.target.value)}
                                            className={`w-full h-12 sm:h-14 pl-11 pr-4 bg-neutral-50 rounded-2xl border-2 transition-all font-bold text-base sm:text-sm outline-none ${
                                                isUpdating ? 'border-brand-100 bg-white focus:border-brand-500 shadow-inner' : 'border-transparent'
                                            }`}
                                            placeholder="Your Email"
                                        />
                                     </div>
                                </div>

                                <div className="space-y-2 md:col-span-2">
                                     <label className="text-[10px] font-black text-text-muted uppercase tracking-[0.18em] pl-1">Phone Number (Primary ID)</label>
                                     <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                                        <div className="relative flex-1">
                                            <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                                            <input 
                                                value={user?.phone || ''}
                                                disabled
                                                className="w-full h-12 sm:h-14 pl-11 pr-4 bg-neutral-50 rounded-2xl border-transparent font-mono font-black text-sm opacity-75"
                                            />
                                        </div>
                                        {user?.phone_verified ? (
                                            <div className="h-11 sm:h-14 flex items-center justify-center gap-2 bg-green-50 text-green-700 px-4 rounded-2xl border border-green-100 shrink-0">
                                                <ShieldCheck size={15} />
                                                <span className="text-[10px] font-black uppercase tracking-widest">Verified</span>
                                            </div>
                                        ) : (
                                            <button 
                                                type="button"
                                                onClick={() => router.push('/verify')}
                                                className="h-11 sm:h-14 bg-amber-500 hover:bg-amber-600 text-white px-5 rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-lg shadow-amber-500/20 active:scale-95 transition-all shrink-0"
                                            >
                                                Verify Now
                                            </button>
                                        )}
                                     </div>
                                </div>
                            </div>

                            <AnimatePresence>
                                {isUpdating && (
                                    <motion.button 
                                        initial={{ opacity: 0, y: 10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: 10 }}
                                        onClick={() => updateProfileMutation.mutate({ name, email })}
                                        disabled={updateProfileMutation.isPending}
                                        className="w-full h-14 bg-brand-600 text-white rounded-2xl flex items-center justify-center gap-3 text-xs sm:text-sm font-black uppercase tracking-[0.15em] shadow-xl shadow-brand-200 active:scale-95 transition-all"
                                    >
                                        {updateProfileMutation.isPending ? <Loader2 className="animate-spin" /> : 'Save Changes'}
                                    </motion.button>
                                )}
                            </AnimatePresence>
                        </div>

                        <DeliveryDefaultsCard user={user} />

                        {/* Order History Preview Card */}
                        <div className="bg-white p-5 sm:p-8 rounded-3xl sm:rounded-[2.5rem] border border-gray-100 shadow-brand-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 relative overflow-hidden group">
                            <div className="absolute top-0 right-0 w-32 h-32 bg-brand-50 rounded-full -mr-16 -mt-16 group-hover:scale-150 transition-transform duration-700" />
                            <div className="flex items-center gap-6 relative">
                                <div className="w-16 h-16 bg-brand-50 rounded-[1.5rem] flex items-center justify-center text-brand-600 shadow-inner shrink-0">
                                    <History size={32} />
                                </div>
                                <div className="space-y-1">
                                    <h4 className="text-xl font-black text-green-950 tracking-tight">Activity & History</h4>
                                    <p className="text-xs text-text-secondary font-medium">Track your recent reservations and market interactions.</p>
                                </div>
                            </div>
                            <button 
                                onClick={() => router.push('/reservations')}
                                className="px-8 h-14 bg-green-950 text-white rounded-2xl text-[10px] font-black uppercase tracking-[0.2em] shadow-xl hover:bg-brand-600 transition-all active:scale-95 relative"
                            >
                                View All Orders
                            </button>
                        </div>
                    </div>

                    {/* Right Column: Preferences & Security */}
                    <div className="space-y-6 sm:space-y-8">
                        <div className="bg-white p-5 sm:p-8 rounded-3xl sm:rounded-[2.5rem] border border-gray-100 shadow-brand-sm space-y-6">
                            <h3 className="text-xs font-black uppercase tracking-[0.2em] text-green-950 px-1 flex items-center gap-3">
                                <div className="w-8 h-8 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600">
                                    <Settings2 size={16} />
                                </div>
                                Preferences
                            </h3>

                            <div className="space-y-6">
                                {/* Language */}
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <Globe size={16} className="text-text-muted" />
                                            <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Language</span>
                                        </div>
                                        <span className="text-[10px] font-black text-brand-600 uppercase">{locale === 'en' ? 'English' : 'Swahili'}</span>
                                    </div>
                                    <div className="flex bg-neutral-50 p-1.5 rounded-2xl border border-neutral-100 shadow-inner">
                                        {(['en', 'sw'] as const).map((lang) => (
                                            <button
                                                key={lang}
                                                onClick={() => {
                                                    if (locale !== lang) toggleLocale();
                                                    updateProfileMutation.mutate({ preferred_language: lang });
                                                }}
                                                className={`flex-1 py-3 text-[10px] font-black uppercase rounded-xl transition-all ${
                                                    locale === lang ? 'bg-white text-green-950 shadow-md' : 'text-text-muted hover:text-text-primary'
                                                }`}
                                            >
                                                {lang === 'en' ? 'ENG' : 'SW'}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="h-[1px] bg-gray-50" />

                                {/* Notifications Toggle Mock */}
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <Bell size={20} className="text-text-muted" />
                                        <span className="text-sm font-bold text-green-950">Notifications</span>
                                    </div>
                                    <div className="w-12 h-6 bg-brand-600 rounded-full relative flex items-center px-1 shadow-inner">
                                        <div className="w-4 h-4 bg-white rounded-full ml-auto" />
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="bg-white p-5 sm:p-8 rounded-3xl sm:rounded-[2.5rem] border border-gray-100 shadow-brand-sm space-y-5">
                            <h3 className="text-xs font-black uppercase tracking-[0.2em] text-green-950 px-1 flex items-center gap-3">
                                <div className="w-8 h-8 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
                                    <Lock size={16} />
                                </div>
                                Security
                            </h3>

                            <div className="space-y-4">
                                <button className="w-full h-14 flex items-center justify-between px-4 bg-neutral-50 rounded-2xl hover:bg-neutral-100 transition-all border border-transparent hover:border-gray-100">
                                    <span className="text-xs font-bold text-green-950">Change Password</span>
                                    <ChevronRight size={16} className="text-text-muted" />
                                </button>
                                <button className="w-full h-14 flex items-center justify-between px-4 bg-neutral-50 rounded-2xl hover:bg-neutral-100 transition-all border border-transparent hover:border-gray-100">
                                    <span className="text-xs font-bold text-green-950">Two-Factor Auth</span>
                                    <span className="text-[9px] font-black uppercase text-text-muted">Off</span>
                                </button>
                            </div>
                        </div>

                        {/* Logout Button */}
                        <button 
                            onClick={handleLogout}
                            className="w-full h-20 bg-rose-50 text-rose-600 rounded-[2.5rem] flex items-center justify-center gap-3 text-xs font-black uppercase tracking-[0.25em] active:scale-95 transition-all border border-rose-100 shadow-sm shadow-rose-900/5 hover:bg-rose-100"
                        >
                            <LogOut size={22} />
                            Sign Out
                        </button>
                    </div>
                </div>

                <div className="text-center pt-10">
                    <div className="inline-flex items-center gap-2 px-4 py-2 bg-neutral-50 rounded-full border border-gray-100">
                        <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                        <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.3em]">Soko Mtaa Ecosystem v2.1.0</p>
                    </div>
                </div>
            </div>
        </DashboardLayout>
    );
}
