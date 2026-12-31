'use client';

import React from 'react';
import { useForm, SubmitHandler } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { ApiResponse, Region, County, Center } from '@/types';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { 
    X, 
    MapPin, 
    Globe, 
    Compass, 
    Building2, 
    ShieldCheck, 
    Save, 
    Loader2,
    CreditCard,
    Map as MapIcon,
    Navigation
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { motion, AnimatePresence } from 'framer-motion';
import { Market } from '@/types';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const StallLocationPickerMap = dynamic(() => import('@/components/map/StallLocationPickerMap'), {
    ssr: false,
    loading: () => (
        <div className="h-56 rounded-2xl bg-gray-100 border border-gray-200 animate-pulse flex items-center justify-center text-xs font-bold text-gray-400">
            Loading map…
        </div>
    ),
});

function toCoord(val: string | number | null | undefined): number | null {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    return Number.isFinite(n) && n !== 0 ? n : null;
}

const marketSchema = z.object({
    name: z.string().min(3, 'Market name is required (min 3 chars)'),
    county: z.string().min(2, 'County is required'),
    location: z.string().min(2, 'Location is required'),
    estate: z.string().min(2, 'Estate/Street is required'),
    latitude: z.string().nullable().optional(),
    longitude: z.string().nullable().optional(),
    is_active: z.boolean().default(true),
    banner_image: z.any().optional(),
    icon_image: z.any().optional(),
    default_monthly_fee: z.coerce.number().default(0),
    region_id: z.string().or(z.number()).optional(),
    county_id: z.string().or(z.number()).optional(),
    center_id: z.union([
        z.string().min(1, 'Please select a center'),
        z.number().min(1, 'Please select a center')
    ]),
});

type MarketFormValues = z.infer<typeof marketSchema>;

interface MarketModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: FormData) => void;
    initialData?: Market | null;
    isLoading?: boolean;
}

export const MarketModal: React.FC<MarketModalProps> = ({
    isOpen,
    onClose,
    onSubmit,
    initialData,
    isLoading = false
}) => {
    const {
        register,
        handleSubmit,
        reset,
        watch,
        setValue,
        formState: { errors }
    } = useForm<MarketFormValues>({
        resolver: zodResolver(marketSchema),
        defaultValues: {
            name: '',
            county: '',
            location: '',
            estate: '',
            latitude: '',
            longitude: '',
            is_active: true,
            default_monthly_fee: 0,
            region_id: '',
            county_id: '',
            center_id: '',
        }
    });

    const selectedRegionId = watch('region_id');
    const selectedCountyId = watch('county_id');
    const watchedLat = watch('latitude');
    const watchedLng = watch('longitude');
    const watchedName = watch('name');
    const parsedLat = toCoord(watchedLat);
    const parsedLng = toCoord(watchedLng);
    const hasPinnedCoords = parsedLat !== null && parsedLng !== null;

    const [isLocating, setIsLocating] = React.useState(false);

    const handleDetectGps = () => {
        if (!navigator.geolocation) {
            toast.error('Your browser does not support GPS location.');
            return;
        }
        setIsLocating(true);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const lat = Number(pos.coords.latitude.toFixed(6));
                const lng = Number(pos.coords.longitude.toFixed(6));
                setValue('latitude', String(lat), { shouldDirty: true });
                setValue('longitude', String(lng), { shouldDirty: true });
                setIsLocating(false);
                toast.success('Market hub GPS pin detected.');
            },
            (err) => {
                setIsLocating(false);
                if (err.code === err.PERMISSION_DENIED) {
                    toast.error('Location permission denied. Tap the map below to pin manually.');
                } else {
                    toast.error('Could not detect GPS. Tap the map below to place the pin.');
                }
            },
            { timeout: 12000, maximumAge: 60000, enableHighAccuracy: true }
        );
    };

    // ── Queries ──
    const { data: regions } = useQuery<ApiResponse<Region[]>>({
        queryKey: ['admin-regions-simple'],
        queryFn: () => api.get('/admin/regions'),
        enabled: isOpen,
    });

    const { data: counties } = useQuery<ApiResponse<County[]>>({
        queryKey: ['admin-counties-simple'],
        queryFn: () => api.get('/admin/counties'),
        enabled: isOpen,
    });

    const { data: centers } = useQuery<ApiResponse<Center[]>>({
        queryKey: ['admin-centers-simple'],
        queryFn: () => api.get('/admin/centers'),
        enabled: isOpen,
    });

    const filteredCounties = React.useMemo(() => {
        if (!counties?.data || !selectedRegionId) return [];
        return counties.data.filter(c => c.region_id.toString() === selectedRegionId.toString());
    }, [counties, selectedRegionId]);

    const filteredCenters = React.useMemo(() => {
        if (!centers?.data || !selectedCountyId) return [];
        return centers.data.filter(c => c.county_id?.toString() === selectedCountyId.toString());
    }, [centers, selectedCountyId]);

    const handleFormSubmit: SubmitHandler<MarketFormValues> = (data) => {
        const formData = new FormData();
        Object.entries(data).forEach(([key, value]) => {
            if (key === 'banner_image' || key === 'icon_image') {
                if (value instanceof FileList && value[0]) {
                    formData.append(key, value[0]);
                }
            } else if (value !== undefined && value !== null) {
                formData.append(key, value.toString());
            }
        });
        onSubmit(formData);
    };

    React.useEffect(() => {
        if (initialData) {
            reset({
                name: initialData.name,
                county: initialData.county,
                location: initialData.location,
                estate: initialData.estate,
                latitude: initialData.latitude || '',
                longitude: initialData.longitude || '',
                is_active: initialData.is_active,
                default_monthly_fee: initialData.default_monthly_fee || 0,
                center_id: initialData.center_id || '',
            });
            
            // Set hierarchy values if available
            if (initialData.center) {
                setValue('center_id', initialData.center_id ? initialData.center_id.toString() : '');
                if (initialData.center.county_id) {
                    setValue('county_id', initialData.center.county_id.toString());
                }
                if (initialData.center.region_id) {
                    setValue('region_id', initialData.center.region_id.toString());
                } else if (initialData.center.county?.region_id) {
                    setValue('region_id', initialData.center.county.region_id.toString());
                }
            }
        } else {
            reset({
                name: '',
                county: '',
                location: '',
                estate: '',
                latitude: '',
                longitude: '',
                is_active: true,
                default_monthly_fee: 0,
                region_id: '',
                county_id: '',
                center_id: '',
            });
        }
    }, [initialData, reset, setValue]);

    if (!isOpen) return null;

    return (
        <AnimatePresence>
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={onClose}
                    className="absolute inset-0 bg-black/40 backdrop-blur-md"
                />
                
                <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: 20 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 20 }}
                    className="relative w-full max-w-lg bg-white rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[95vh] md:max-h-[90vh]"
                >
                    <div className="p-8 border-b border-gray-100 flex items-center justify-between shrink-0">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-brand-50 text-brand-600 rounded-2xl flex items-center justify-center">
                                <MapPin size={24} />
                            </div>
                            <div>
                                <h2 className="text-xl font-black text-green-950 uppercase tracking-tight">
                                    {initialData ? 'Edit Market Hub' : 'Register New Hub'}
                                </h2>
                                <p className="text-[10px] font-black text-text-muted uppercase tracking-widest">
                                    Configure core market infrastructure
                                </p>
                            </div>
                        </div>
                        <button 
                            onClick={onClose}
                            className="w-10 h-10 rounded-xl hover:bg-gray-50 flex items-center justify-center transition-colors"
                        >
                            <X size={20} className="text-gray-400" />
                        </button>
                    </div>

                    <form onSubmit={handleSubmit(handleFormSubmit)} className="flex flex-col flex-1 overflow-hidden">
                        <div className="p-8 space-y-6 overflow-y-auto no-scrollbar flex-1">
                            <div className="space-y-4">
                                {/* Market Name */}
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-black text-green-950 uppercase tracking-widest ml-1">
                                        Market Site Name
                                    </label>
                                    <div className="relative">
                                        <Building2 className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                                        <input 
                                            {...register('name')}
                                            placeholder="e.g. Gikomba Main Hub"
                                            className={cn(
                                                "w-full h-14 pl-12 pr-4 bg-gray-50 border border-transparent rounded-2xl text-sm font-bold focus:bg-white focus:border-brand-200 transition-all outline-none",
                                                errors.name && "border-red-200 bg-red-50"
                                            )}
                                        />
                                    </div>
                                    {errors.name && <p className="text-[10px] font-bold text-red-600 ml-1">{errors.name.message}</p>}
                                </div>

                                <div className="space-y-4 p-5 bg-neutral-50 rounded-3xl border border-gray-100">
                                    <p className="text-[10px] font-black text-brand-600 uppercase tracking-[0.2em] mb-2">Location Hierarchy</p>
                                    
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                        {/* Region Selection */}
                                        <div className="space-y-1.5">
                                            <label className="text-[9px] font-black text-green-950 uppercase tracking-widest ml-1">
                                                Region
                                            </label>
                                            <select 
                                                {...register('region_id', {
                                                    onChange: (e) => {
                                                        setValue('county_id', '');
                                                        setValue('center_id', '');
                                                    }
                                                })}
                                                className="w-full h-10 px-3 bg-white border border-gray-100 rounded-xl text-xs font-bold focus:border-brand-500 outline-none"
                                            >
                                                <option value="">Region...</option>
                                                {regions?.data?.map(r => (
                                                    <option key={r.id} value={r.id}>{r.name}</option>
                                                ))}
                                            </select>
                                        </div>

                                        {/* County Selection */}
                                        <div className="space-y-1.5">
                                            <label className="text-[9px] font-black text-green-950 uppercase tracking-widest ml-1">
                                                County
                                            </label>
                                            <select 
                                                {...register('county_id', {
                                                    onChange: (e) => {
                                                        setValue('center_id', '');
                                                        
                                                        // Auto-fill the text county field for compatibility
                                                        const countyName = counties?.data?.find(c => c.id.toString() === e.target.value.toString())?.name;
                                                        if (countyName) setValue('county', countyName);
                                                    }
                                                })}
                                                disabled={!selectedRegionId}
                                                className="w-full h-10 px-3 bg-white border border-gray-100 rounded-xl text-xs font-bold focus:border-brand-500 outline-none disabled:opacity-50"
                                            >
                                                <option value="">County...</option>
                                                {filteredCounties.map(c => (
                                                    <option key={c.id} value={c.id}>{c.name}</option>
                                                ))}
                                            </select>
                                        </div>

                                        {/* Center Selection */}
                                        <div className="space-y-1.5">
                                            <label className="text-[9px] font-black text-green-950 uppercase tracking-widest ml-1">
                                                Center
                                            </label>
                                            <select 
                                                {...register('center_id')}
                                                disabled={!selectedCountyId}
                                                className={cn(
                                                    "w-full h-10 px-3 bg-white border border-gray-100 rounded-xl text-xs font-bold focus:border-brand-500 outline-none disabled:opacity-50",
                                                    errors.center_id && "border-red-200"
                                                )}
                                            >
                                                <option value="">Center...</option>
                                                {filteredCenters.map(c => (
                                                    <option key={c.id} value={c.id}>{c.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                    {errors.center_id && <p className="text-[10px] font-bold text-red-600 ml-1">{errors.center_id.message as string}</p>}
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    {/* County (Legacy Text Field - auto-filled) */}
                                    <div className="space-y-1.5">
                                        <label className="text-[10px] font-black text-green-950 uppercase tracking-widest ml-1">
                                            County Name (Text)
                                        </label>
                                        <div className="relative">
                                            <Globe className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                                            <input 
                                                {...register('county')}
                                                placeholder="e.g. Nairobi"
                                                className={cn(
                                                    "w-full h-12 pl-11 pr-4 bg-gray-50 border border-transparent rounded-xl text-sm font-bold focus:bg-white focus:border-brand-200 transition-all outline-none",
                                                    errors.county && "border-red-200 bg-red-50"
                                                )}
                                            />
                                        </div>
                                        {errors.county && <p className="text-[10px] font-bold text-red-600 ml-1">{errors.county.message}</p>}
                                    </div>

                                    {/* Location */}
                                    <div className="space-y-1.5">
                                        <label className="text-[10px] font-black text-green-950 uppercase tracking-widest ml-1">
                                            Location / Area
                                        </label>
                                        <div className="relative">
                                            <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                                            <input 
                                                {...register('location')}
                                                placeholder="e.g. Central"
                                                className={cn(
                                                    "w-full h-12 pl-11 pr-4 bg-gray-50 border border-transparent rounded-xl text-sm font-bold focus:bg-white focus:border-brand-200 transition-all outline-none",
                                                    errors.location && "border-red-200 bg-red-50"
                                                )}
                                            />
                                        </div>
                                        {errors.location && <p className="text-[10px] font-bold text-red-600 ml-1">{errors.location.message}</p>}
                                    </div>
                                </div>

                                {/* Estate */}
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-black text-green-950 uppercase tracking-widest ml-1">
                                        Estate / Specific Area
                                    </label>
                                    <div className="relative">
                                        <Compass className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                                        <input 
                                            {...register('estate')}
                                            placeholder="e.g. Kamukunji Area"
                                            className={cn(
                                                "w-full h-12 pl-12 pr-4 bg-gray-50 border border-transparent rounded-xl text-sm font-bold focus:bg-white focus:border-brand-200 transition-all outline-none",
                                                errors.estate && "border-red-200 bg-red-50"
                                            )}
                                        />
                                    </div>
                                    {errors.estate && <p className="text-[10px] font-bold text-red-600 ml-1">{errors.estate.message}</p>}
                                </div>

                                {/* Interactive Market Location Pin */}
                                <div className="space-y-3 p-4 bg-neutral-50 rounded-3xl border border-gray-100">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div>
                                            <p className="text-[10px] font-black text-green-950 uppercase tracking-widest">
                                                Market Hub GPS Pin
                                            </p>
                                            <p className="text-[10px] font-medium text-text-muted mt-0.5">
                                                Assigned automatically to all managed traders allocated stalls here.
                                            </p>
                                        </div>
                                        <span className={cn(
                                            "px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider border",
                                            hasPinnedCoords
                                                ? "bg-green-100 text-green-800 border-green-200"
                                                : "bg-amber-100 text-amber-800 border-amber-200"
                                        )}>
                                            {hasPinnedCoords ? 'GPS Pinned' : 'Auto-geocode on save'}
                                        </span>
                                    </div>

                                    <StallLocationPickerMap
                                        latitude={parsedLat}
                                        longitude={parsedLng}
                                        stallLabel={watchedName || 'Market Hub'}
                                        interactive
                                        heightClassName="h-56"
                                        centerLabel="Market"
                                        pinLegendLabel="Market Pin"
                                        hintText="Tap anywhere on the map or drag the green pin to set the exact market hub location."
                                        onChange={(lat, lng) => {
                                            setValue('latitude', String(lat), { shouldDirty: true });
                                            setValue('longitude', String(lng), { shouldDirty: true });
                                        }}
                                    />

                                    <button
                                        type="button"
                                        onClick={handleDetectGps}
                                        disabled={isLocating}
                                        className="w-full h-11 bg-brand-600 hover:bg-brand-700 text-white rounded-xl font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-60"
                                    >
                                        {isLocating ? (
                                            <><Loader2 size={14} className="animate-spin" /> Detecting GPS…</>
                                        ) : (
                                            <><Navigation size={14} /> Use My Live GPS</>
                                        )}
                                    </button>

                                    <div className="grid grid-cols-2 gap-3">
                                        {/* Latitude */}
                                        <div className="space-y-1">
                                            <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">
                                                Latitude
                                            </label>
                                            <input 
                                                {...register('latitude')}
                                                placeholder="-1.286389"
                                                className="w-full h-11 px-3.5 bg-white border border-gray-200 rounded-xl text-xs font-mono font-bold focus:border-brand-400 transition-all outline-none"
                                            />
                                        </div>

                                        {/* Longitude */}
                                        <div className="space-y-1">
                                            <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">
                                                Longitude
                                            </label>
                                            <input 
                                                {...register('longitude')}
                                                placeholder="36.817223"
                                                className="w-full h-11 px-3.5 bg-white border border-gray-200 rounded-xl text-xs font-mono font-bold focus:border-brand-400 transition-all outline-none"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Default Monthly Fee */}
                                <div className="space-y-1.5 p-5 bg-amber-50 rounded-3xl border border-amber-100">
                                    <label className="text-[10px] font-black text-amber-900 uppercase tracking-widest ml-1">
                                        Global Market Fee (KES)
                                    </label>
                                    <div className="relative">
                                        <CreditCard className="absolute left-4 top-1/2 -translate-y-1/2 text-amber-600" size={18} />
                                        <input 
                                            type="number"
                                            {...register('default_monthly_fee')}
                                            placeholder="e.g. 1500"
                                            className={cn(
                                                "w-full h-14 pl-12 pr-4 bg-white border border-transparent rounded-2xl text-lg font-black text-amber-950 focus:border-amber-400 transition-all outline-none",
                                                errors.default_monthly_fee && "border-red-200 bg-red-50"
                                            )}
                                        />
                                    </div>
                                    <p className="text-[9px] font-bold text-amber-700/60 ml-1">Standard monthly fee applied to all stalls in this hub</p>
                                    {errors.default_monthly_fee && <p className="text-[10px] font-bold text-red-600 ml-1">{errors.default_monthly_fee.message as string}</p>}
                                </div>

                                {/* Images Section */}
                                <div className="grid grid-cols-2 gap-4 pt-4 border-t border-gray-100 mt-4">
                                    <div className="space-y-1.5">
                                        <label className="text-[10px] font-black text-green-950 uppercase tracking-widest ml-1">
                                            Banner Image
                                        </label>
                                        <input 
                                            type="file"
                                            accept="image/*"
                                            {...register('banner_image')}
                                            className="w-full text-[10px] file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-[10px] file:font-black file:bg-brand-50 file:text-brand-700 hover:file:bg-brand-100"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-[10px] font-black text-green-950 uppercase tracking-widest ml-1">
                                            Market Icon
                                        </label>
                                        <input 
                                            type="file"
                                            accept="image/*"
                                            {...register('icon_image')}
                                            className="w-full text-[10px] file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-[10px] file:font-black file:bg-amber-50 file:text-amber-700 hover:file:bg-amber-100"
                                        />
                                    </div>
                                </div>

                                {/* Status Toggle */}
                                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl border border-gray-100 mt-4">
                                    <div className="flex items-center gap-3">
                                        <ShieldCheck className="text-brand-600" size={20} />
                                        <div>
                                            <p className="text-xs font-black text-green-950 uppercase tracking-tight">Active Status</p>
                                            <p className="text-[10px] font-bold text-text-muted">Allow visibility in directory</p>
                                        </div>
                                    </div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input 
                                            type="checkbox" 
                                            {...register('is_active')}
                                            className="sr-only peer" 
                                        />
                                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-600"></div>
                                    </label>
                                </div>
                            </div>
                        </div>

                        <div className="p-8 border-t border-gray-100 flex gap-3 shrink-0">
                            <button
                                type="button"
                                onClick={onClose}
                                className="flex-1 h-14 bg-gray-50 text-text-secondary rounded-2xl font-black text-[10px] uppercase tracking-widest active:scale-95 transition-all"
                            >
                                Discard
                            </button>
                            <button
                                type="submit"
                                disabled={isLoading}
                                className="flex-[2] h-14 bg-gray-950 text-white rounded-2xl font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-3 active:scale-95 transition-all shadow-xl shadow-gray-200 disabled:opacity-70"
                            >
                                {isLoading ? (
                                    <Loader2 size={16} className="animate-spin" />
                                ) : (
                                    <Save size={16} className="text-brand-400" />
                                )}
                                {initialData ? 'Commit Changes' : 'Initialize Site'}
                            </button>
                        </div>
                    </form>
                </motion.div>

            </div>
        </AnimatePresence>
    );
};
