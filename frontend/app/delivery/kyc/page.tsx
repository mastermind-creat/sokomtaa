'use client';

import React, { useState, useEffect } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/lib/api';
import { ApiResponse } from '@/types';
import { ShieldCheck, ArrowLeft, CheckCircle2, Bike, Footprints, Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';

export default function DeliveryKycPage() {
    const router = useRouter();
    const { data: profileRes } = useQuery<ApiResponse<any>>({
        queryKey: ['delivery-profile'],
        queryFn: () => api.get('/delivery/profile'),
    });

    const [vehicleType, setVehicleType] = useState<'foot' | 'bicycle' | 'boda'>('foot');
    const [refereeName, setRefereeName] = useState('');
    const [refereePhone, setRefereePhone] = useState('');
    const [idFrontUrl, setIdFrontUrl] = useState('https://demo.sokomtaa.co.ke/kyc/id-front.jpg');
    const [idBackUrl, setIdBackUrl] = useState('https://demo.sokomtaa.co.ke/kyc/id-back.jpg');
    const [faceUrl, setFaceUrl] = useState('https://demo.sokomtaa.co.ke/kyc/selfie.jpg');
    const [licensePlate, setLicensePlate] = useState('');
    const [licenseNumber, setLicenseNumber] = useState('');
    const [licenseImageUrl, setLicenseImageUrl] = useState('https://demo.sokomtaa.co.ke/kyc/license.jpg');
    const [insuranceNumber, setInsuranceNumber] = useState('');
    const [insuranceExpiry, setInsuranceExpiry] = useState('');
    const [hasHelmet, setHasHelmet] = useState(false);
    const [hasReflector, setHasReflector] = useState(false);

    useEffect(() => {
        const p = profileRes?.data;
        if (!p) return;
        if (['foot', 'bicycle', 'boda'].includes(p.vehicle_type)) setVehicleType(p.vehicle_type);
        if (p.referee_name) setRefereeName(p.referee_name);
        if (p.referee_phone) setRefereePhone(p.referee_phone);
        if (p.license_plate) setLicensePlate(p.license_plate);
        if (p.license_number) setLicenseNumber(p.license_number);
        if (p.insurance_number) setInsuranceNumber(p.insurance_number);
        if (p.insurance_expiry) setInsuranceExpiry(String(p.insurance_expiry).slice(0, 10));
        setHasHelmet(Boolean(p.has_helmet));
        setHasReflector(Boolean(p.has_reflector));
    }, [profileRes]);

    const submitMutation = useMutation({
        mutationFn: () =>
            api.post('/delivery/kyc', {
                vehicle_type: vehicleType,
                referee_name: refereeName,
                referee_phone: refereePhone,
                id_front_url: idFrontUrl,
                id_back_url: idBackUrl,
                face_verification_url: faceUrl,
                license_plate: vehicleType === 'boda' ? licensePlate : null,
                license_number: vehicleType === 'boda' ? licenseNumber : null,
                license_image_url: vehicleType === 'boda' ? licenseImageUrl : null,
                insurance_number: vehicleType === 'boda' ? insuranceNumber : null,
                insurance_expiry: vehicleType === 'boda' ? insuranceExpiry : null,
                has_helmet: hasHelmet,
                has_reflector: hasReflector,
            }),
        onSuccess: (res: any) => {
            toast.success(res?.message || 'KYC submitted for admin review.');
            router.push('/delivery/dashboard');
        },
        onError: (err: any) => toast.error(err?.response?.data?.message || 'Could not submit KYC'),
    });

    const isVerified = profileRes?.data?.verification_status === 'verified';

    return (
        <div className="min-h-screen bg-[#FAFAF8] pb-20">
            <div className="max-w-xl mx-auto px-4 py-6 space-y-5">
                <div className="flex items-center gap-3">
                    <button
                        type="button"
                        onClick={() => router.push('/delivery/dashboard')}
                        className="w-12 h-12 rounded-2xl bg-white border border-gray-200 flex items-center justify-center"
                        aria-label="Back"
                    >
                        <ArrowLeft size={20} />
                    </button>
                    <div>
                        <h1 className="text-xl font-black text-green-950">Rider Sign-Up & KYC</h1>
                        <p className="text-xs text-text-secondary">ID, licence, and referee details are admin-only.</p>
                    </div>
                </div>

                {isVerified && (
                    <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-2.5 text-emerald-900 text-sm font-bold">
                        <CheckCircle2 size={18} />
                        Your rider account is approved and verified.
                    </div>
                )}

                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        submitMutation.mutate();
                    }}
                    className="bg-white rounded-3xl border border-gray-200 p-5 space-y-5"
                >
                    <div className="space-y-2">
                        <label className="text-[11px] font-black uppercase tracking-wider text-text-muted">Rider Type</label>
                        <div className="grid grid-cols-3 gap-2">
                            {([
                                { key: 'foot', label: 'Foot', sub: '1 km', icon: Footprints },
                                { key: 'bicycle', label: 'Bicycle', sub: '3 km', icon: Bike },
                                { key: 'boda', label: 'Boda', sub: '5 km', icon: ShieldCheck },
                            ] as const).map((opt) => {
                                const Icon = opt.icon;
                                const active = vehicleType === opt.key;
                                return (
                                    <button
                                        key={opt.key}
                                        type="button"
                                        onClick={() => setVehicleType(opt.key)}
                                        className={`min-h-[68px] rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 ${
                                            active ? 'border-brand-600 bg-brand-50 text-brand-900' : 'border-gray-200 text-text-secondary'
                                        }`}
                                    >
                                        <Icon size={18} />
                                        <span className="text-xs font-black">{opt.label}</span>
                                        <span className="text-[10px] opacity-75">{opt.sub}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="space-y-3">
                        <h3 className="text-xs font-black uppercase tracking-wider text-green-950">Local Referee (Required)</h3>
                        <div>
                            <label className="text-[10px] font-bold text-text-muted uppercase">Referee Full Name</label>
                            <input
                                required
                                value={refereeName}
                                onChange={(e) => setRefereeName(e.target.value)}
                                className="w-full h-12 mt-1 px-3.5 bg-neutral-50 border border-gray-200 rounded-xl text-base sm:text-sm"
                                placeholder="e.g. Jane Njeri"
                            />
                        </div>
                        <div>
                            <label className="text-[10px] font-bold text-text-muted uppercase">Referee Phone Number</label>
                            <input
                                required
                                value={refereePhone}
                                onChange={(e) => setRefereePhone(e.target.value)}
                                className="w-full h-12 mt-1 px-3.5 bg-neutral-50 border border-gray-200 rounded-xl text-base sm:text-sm font-mono"
                                placeholder="07XXXXXXXX"
                            />
                        </div>
                    </div>

                    <div className="space-y-3">
                        <h3 className="text-xs font-black uppercase tracking-wider text-green-950">ID Verification Documents</h3>
                        <input value={idFrontUrl} onChange={(e) => setIdFrontUrl(e.target.value)} placeholder="ID Front URL" className="w-full h-12 px-3.5 bg-neutral-50 border border-gray-200 rounded-xl text-xs" />
                        <input value={idBackUrl} onChange={(e) => setIdBackUrl(e.target.value)} placeholder="ID Back URL" className="w-full h-12 px-3.5 bg-neutral-50 border border-gray-200 rounded-xl text-xs" />
                        <input value={faceUrl} onChange={(e) => setFaceUrl(e.target.value)} placeholder="Selfie / Face URL" className="w-full h-12 px-3.5 bg-neutral-50 border border-gray-200 rounded-xl text-xs" />
                    </div>

                    {vehicleType === 'boda' && (
                        <div className="space-y-3 p-4 rounded-2xl bg-amber-50 border border-amber-200">
                            <h3 className="text-xs font-black uppercase tracking-wider text-amber-950">Boda Boda Requirements</h3>
                            <input required value={licensePlate} onChange={(e) => setLicensePlate(e.target.value)} placeholder="Plate Number (e.g. KMFA 482J)" className="w-full h-12 px-3.5 bg-white border border-amber-200 rounded-xl text-base sm:text-sm font-mono" />
                            <input required value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} placeholder="Driving Licence Number" className="w-full h-12 px-3.5 bg-white border border-amber-200 rounded-xl text-base sm:text-sm font-mono" />
                            <input required value={licenseImageUrl} onChange={(e) => setLicenseImageUrl(e.target.value)} placeholder="Licence Image URL" className="w-full h-12 px-3.5 bg-white border border-amber-200 rounded-xl text-xs" />
                            <input required value={insuranceNumber} onChange={(e) => setInsuranceNumber(e.target.value)} placeholder="Insurance Policy Number" className="w-full h-12 px-3.5 bg-white border border-amber-200 rounded-xl text-base sm:text-sm font-mono" />
                            <div>
                                <label className="text-[10px] font-bold text-amber-900 uppercase">Insurance Expiry Date</label>
                                <input required type="date" value={insuranceExpiry} onChange={(e) => setInsuranceExpiry(e.target.value)} className="w-full h-12 mt-1 px-3.5 bg-white border border-amber-200 rounded-xl text-base sm:text-sm" />
                            </div>
                            <label className="flex items-center gap-3 min-h-[44px] text-xs font-bold text-amber-950">
                                <input type="checkbox" checked={hasHelmet} onChange={(e) => setHasHelmet(e.target.checked)} className="w-5 h-5" />
                                I have a certified riding helmet
                            </label>
                            <label className="flex items-center gap-3 min-h-[44px] text-xs font-bold text-amber-950">
                                <input type="checkbox" checked={hasReflector} onChange={(e) => setHasReflector(e.target.checked)} className="w-5 h-5" />
                                I have a high-visibility reflector jacket
                            </label>
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={submitMutation.isPending}
                        className="w-full min-h-[52px] bg-brand-600 text-white rounded-2xl text-sm font-black uppercase tracking-wider flex items-center justify-center gap-2"
                    >
                        {submitMutation.isPending ? <Loader2 className="animate-spin" size={18} /> : 'Submit KYC for Admin Approval'}
                    </button>
                </form>
            </div>
        </div>
    );
}
