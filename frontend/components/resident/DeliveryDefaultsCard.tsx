import React, { useState, useEffect } from 'react';
import { MapPin, Image as ImageIcon, Loader2, Save, X } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { User } from '@/types';
import Image from 'next/image';
import { useAuthStore } from '@/store/authStore';
import { toast } from 'sonner';

export default function DeliveryDefaultsCard({ user }: { user?: User }) {
    const queryClient = useQueryClient();
    const [isUpdating, setIsUpdating] = useState(false);
    const [mtaa, setMtaa] = useState('');
    const [address, setAddress] = useState('');
    const [latitude, setLatitude] = useState('');
    const [longitude, setLongitude] = useState('');
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [isPinging, setIsPinging] = useState(false);
    const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
    const [gpsError, setGpsError] = useState<string | null>(null);

    useEffect(() => {
        if (user && !isUpdating) {
            setMtaa(user.default_delivery_mtaa || '');
            setAddress(user.default_delivery_address || '');
            setLatitude(user.default_delivery_latitude?.toString() || '');
            setLongitude(user.default_delivery_longitude?.toString() || '');
            setImagePreview(user.default_delivery_image_url || null);
        }
    }, [user, isUpdating]);

    const handlePingLocation = () => {
        setIsPinging(true);
        setGpsError(null);
        if (!navigator.geolocation) {
            setGpsError('Geolocation is not supported on this device. You can still use Pickup or a Drop Point at checkout.');
            setIsPinging(false);
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (position) => {
                const acc = Math.round(position.coords.accuracy || 0);
                setLatitude(position.coords.latitude.toFixed(6));
                setLongitude(position.coords.longitude.toFixed(6));
                setGpsAccuracy(acc);
                setIsPinging(false);
                if (acc > 100) {
                    toast.warning(`GPS accuracy is ~${acc} m. Try stepping outside and retrying, or adjust the coordinates.`);
                } else {
                    toast.success(`Delivery GPS captured (±${acc} m).`);
                }
            },
            () => {
                setGpsError('Could not capture GPS location. Retry or use Pickup / Drop Point at checkout.');
                toast.error('Location unavailable. Retry or choose Pickup / Drop Point at checkout.');
                setIsPinging(false);
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
    };

    const updateDefaultsMutation = useMutation({
        mutationFn: async () => {
            const formData = new FormData();
            formData.append('default_delivery_mtaa', mtaa);
            formData.append('default_delivery_address', address);
            if (latitude) formData.append('default_delivery_latitude', latitude);
            if (longitude) formData.append('default_delivery_longitude', longitude);
            if (selectedFile) formData.append('delivery_image', selectedFile);

            return api.post('/profile/default-delivery', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['profile'] });
            useAuthStore.getState().refreshUser();
            setIsUpdating(false);
            setSelectedFile(null);
            toast.success('Delivery address saved.');
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.message || err.message || 'Failed to update delivery defaults.');
        }
    });

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            setSelectedFile(file);
            setImagePreview(URL.createObjectURL(file));
        }
    };

    return (
        <div className="bg-white p-5 sm:p-8 rounded-3xl sm:rounded-[2.5rem] border border-gray-100 shadow-brand-sm space-y-5 sm:space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-xs sm:text-sm font-black uppercase tracking-[0.18em] text-green-950 flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600 shrink-0">
                        <MapPin size={17} />
                    </div>
                    Delivery Address
                </h3>
                {!isUpdating ? (
                    <button 
                        type="button"
                        onClick={() => setIsUpdating(true)}
                        className="h-9 px-3.5 rounded-xl bg-brand-50 text-[10px] font-black uppercase tracking-widest text-brand-700 hover:bg-brand-100 active:scale-95 transition-all"
                    >
                        Edit Address
                    </button>
                ) : (
                    <button 
                        type="button"
                        onClick={() => {
                            setIsUpdating(false);
                            setSelectedFile(null);
                            setImagePreview(user?.default_delivery_image_url || null);
                        }}
                        className="h-9 px-3.5 rounded-xl bg-gray-100 text-[10px] font-black uppercase tracking-widest text-text-muted hover:text-text-primary active:scale-95 transition-all"
                    >
                        Cancel
                    </button>
                )}
            </div>

            <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                Your default delivery location when ordering as a customer. Optionally add a photo of your gate or door so riders find you faster.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                <div className="space-y-2">
                    <label className="text-[10px] font-black text-text-muted uppercase tracking-[0.18em] pl-1">Mtaa / Neighborhood</label>
                    <div className="relative group">
                        <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-brand-600 transition-colors" size={18} />
                        <input 
                            value={mtaa}
                            disabled={!isUpdating}
                            onChange={(e) => setMtaa(e.target.value)}
                            className={`w-full h-12 sm:h-14 pl-11 pr-4 bg-neutral-50 rounded-2xl border-2 transition-all font-bold text-base sm:text-sm outline-none ${
                                isUpdating ? 'border-brand-100 bg-white focus:border-brand-500 shadow-inner' : 'border-transparent'
                            }`}
                            placeholder="e.g. Kibera, Langata, Ruaka"
                        />
                    </div>
                </div>

                <div className="space-y-2">
                    <label className="text-[10px] font-black text-text-muted uppercase tracking-[0.18em] pl-1">Detailed Address</label>
                    <div className="relative group">
                        <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-brand-600 transition-colors" size={18} />
                        <input 
                            value={address}
                            disabled={!isUpdating}
                            onChange={(e) => setAddress(e.target.value)}
                            className={`w-full h-12 sm:h-14 pl-11 pr-4 bg-neutral-50 rounded-2xl border-2 transition-all font-bold text-base sm:text-sm outline-none ${
                                isUpdating ? 'border-brand-100 bg-white focus:border-brand-500 shadow-inner' : 'border-transparent'
                            }`}
                            placeholder="e.g. Block A, Apt 12, Sunrise Est"
                        />
                    </div>
                </div>

                <div className="space-y-3 md:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-[0.18em] pl-1">GPS Coordinates</label>
                        {isUpdating && (
                            <button
                                type="button"
                                onClick={handlePingLocation}
                                disabled={isPinging}
                                className="h-10 text-[10px] font-black bg-brand-50 text-brand-700 px-3.5 rounded-xl border border-brand-100 uppercase tracking-widest flex items-center gap-1.5 hover:bg-brand-100 active:scale-95 transition-all"
                            >
                                {isPinging ? <Loader2 size={13} className="animate-spin" /> : <MapPin size={13} />}
                                Ping My Location
                            </button>
                        )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                        <div className="space-y-1.5">
                            <label className="text-[9px] font-bold text-text-muted uppercase tracking-widest pl-1">Latitude</label>
                            <input 
                                value={latitude}
                                disabled={!isUpdating}
                                onChange={(e) => setLatitude(e.target.value)}
                                className={`w-full h-12 sm:h-14 px-4 bg-neutral-50 rounded-2xl border-2 transition-all font-mono font-bold text-sm outline-none ${
                                    isUpdating ? 'border-brand-100 bg-white focus:border-brand-500 shadow-inner' : 'border-transparent'
                                }`}
                                placeholder="e.g. -1.2921"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[9px] font-bold text-text-muted uppercase tracking-widest pl-1">Longitude</label>
                            <input 
                                value={longitude}
                                disabled={!isUpdating}
                                onChange={(e) => setLongitude(e.target.value)}
                                className={`w-full h-12 sm:h-14 px-4 bg-neutral-50 rounded-2xl border-2 transition-all font-mono font-bold text-sm outline-none ${
                                    isUpdating ? 'border-brand-100 bg-white focus:border-brand-500 shadow-inner' : 'border-transparent'
                                }`}
                                placeholder="e.g. 36.8219"
                            />
                        </div>
                    </div>
                    {gpsAccuracy !== null && gpsAccuracy > 100 && (
                        <p className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                            GPS accuracy is low (±{gpsAccuracy} m). Please retry outdoors or manually adjust the coordinates above.
                        </p>
                    )}
                    {gpsError && (
                        <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                            {gpsError}
                        </p>
                    )}
                </div>

                <div className="space-y-4 md:col-span-2">
                    <label className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] pl-1">Door / Gate Image (Optional)</label>
                    
                    {imagePreview ? (
                        <div className="relative w-full h-48 md:h-64 rounded-2xl overflow-hidden border-2 border-dashed border-gray-200">
                            <Image src={imagePreview} alt="Delivery Location" fill className="object-cover" unoptimized />
                            {isUpdating && (
                                <button 
                                    onClick={() => {
                                        setImagePreview(null);
                                        setSelectedFile(null);
                                    }}
                                    className="absolute top-4 right-4 w-8 h-8 bg-black/50 text-white rounded-full flex items-center justify-center hover:bg-rose-500 transition-colors backdrop-blur-sm"
                                >
                                    <X size={16} />
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className={`w-full h-48 md:h-64 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-4 transition-colors ${isUpdating ? 'border-brand-300 bg-brand-50 hover:bg-brand-100 cursor-pointer' : 'border-gray-200 bg-gray-50 opacity-60'}`}>
                            {isUpdating ? (
                                <label className="flex flex-col items-center justify-center w-full h-full cursor-pointer">
                                    <ImageIcon size={32} className="text-brand-400 mb-2" />
                                    <span className="text-sm font-bold text-brand-700">Tap to upload image</span>
                                    <span className="text-[10px] text-brand-500 uppercase tracking-widest mt-1">JPG, PNG up to 5MB</span>
                                    <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                                </label>
                            ) : (
                                <>
                                    <ImageIcon size={32} className="text-gray-400 mb-2" />
                                    <span className="text-sm font-bold text-gray-500">No image provided</span>
                                </>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {isUpdating && (
                <button 
                    type="button"
                    onClick={() => {
                        if (mtaa && (!latitude || !longitude)) {
                            toast.error("Please tap 'Ping My Location' to set your GPS coordinates so riders can find you.");
                            return;
                        }
                        updateDefaultsMutation.mutate();
                    }}
                    disabled={updateDefaultsMutation.isPending}
                    className="w-full h-14 bg-brand-600 text-white rounded-2xl flex items-center justify-center gap-2.5 text-xs sm:text-sm font-black uppercase tracking-[0.15em] shadow-xl shadow-brand-200 active:scale-95 transition-all"
                >
                    {updateDefaultsMutation.isPending ? <Loader2 className="animate-spin" /> : <><Save size={18} /> Save Delivery Address</>}
                </button>
            )}
        </div>
    );
}
