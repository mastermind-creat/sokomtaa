'use client';

import React, { useEffect, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Megaphone, ShoppingBag, Store } from 'lucide-react';
import api from '@/lib/api';
import { ApiResponse, Product } from '@/types';
import { useAuthStore } from '@/store/authStore';

interface SponsoredAdItem {
    id: number;
    trader_id: number;
    product_id: number | null;
    plan_type: string;
    title: string;
    tagline?: string | null;
    product: Product | null;
    trader: {
        id: number;
        business_name: string;
        market_id: number;
        avatar_url?: string | null;
        average_rating?: number;
        market?: { id: number; name: string } | null;
    } | null;
}

interface SponsoredAdsStripProps {
    categoryId?: string | number | null;
    limit?: number;
    title?: string;
    className?: string;
}

function safeImageSrc(url?: string | null): string | null {
    if (!url) return null;
    if (url.startsWith('/')) return url;
    try {
        const parsed = new URL(url);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
        return null;
    } catch {
        return null;
    }
}

export function SponsoredAdsStrip({
    categoryId,
    limit = 6,
    title = 'Sponsored Deals',
    className = '',
}: SponsoredAdsStripProps) {
    const { isAuthenticated } = useAuthStore();
    const impressedIds = useRef<Set<number>>(new Set());
    const [mounted, setMounted] = React.useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    const { data: res } = useQuery<ApiResponse<SponsoredAdItem[]>>({
        queryKey: ['public-sponsored-ads', categoryId || 'all', limit],
        queryFn: () => {
            const qs = new URLSearchParams({ limit: String(limit) });
            if (categoryId) qs.set('category_id', String(categoryId));
            return api.get(`/promotions/ads?${qs.toString()}`);
        },
        staleTime: 60_000,
    });

    const ads = (res?.data || []).filter((ad) => ad.product);

    useEffect(() => {
        if (!ads.length) return;
        ads.forEach((ad) => {
            if (!impressedIds.current.has(ad.id)) {
                impressedIds.current.add(ad.id);
                api.post(`/promotions/ads/${ad.id}/impression`, {}).catch(() => {
                    // Non-blocking impression metric
                });
            }
        });
    }, [ads]);

    if (!ads.length) return null;

    const handleAdClick = (adId: number) => {
        api.post(`/promotions/ads/${adId}/click`, {}).catch(() => {
            // Non-blocking click metric
        });
    };

    return (
        <section className={`rounded-3xl bg-amber-50/60 border border-amber-200/70 p-5 sm:p-6 ${className}`}>
            <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                    <Megaphone size={16} className="text-[#D4891A]" />
                    <h3 className="text-xs font-black uppercase tracking-[0.16em] text-amber-900">
                        {title}
                    </h3>
                </div>
                <span className="text-[11px] font-semibold text-amber-800/80">
                    Paid promotions from local traders
                </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {ads.map((ad) => {
                    const product = ad.product!;
                    const img = safeImageSrc(product.image_url);
                    const price = Number(product.active_price ?? product.price);
                    const href =
                        mounted && isAuthenticated
                            ? `/trader/${ad.trader_id}`
                            : '/login';

                    return (
                        <Link
                            key={ad.id}
                            href={href}
                            prefetch={false}
                            onClick={() => handleAdClick(ad.id)}
                            className="group flex items-center gap-3.5 bg-white rounded-2xl border border-amber-200/80 p-3 shadow-sm hover:shadow-md hover:border-[#F5A623] transition-all"
                        >
                            <div className="w-20 h-20 rounded-xl bg-neutral-100 relative overflow-hidden shrink-0">
                                {img ? (
                                    <Image
                                        src={img}
                                        alt={product.name}
                                        fill
                                        className="object-cover transition-transform duration-500 group-hover:scale-105"
                                    />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center text-neutral-300">
                                        <ShoppingBag size={22} />
                                    </div>
                                )}
                            </div>

                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-0.5">
                                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded">
                                        Sponsored
                                    </span>
                                    {ad.trader?.market?.name && (
                                        <span className="text-[11px] text-neutral-500 truncate">
                                            {ad.trader.market.name}
                                        </span>
                                    )}
                                </div>

                                <h4 className="font-bold text-sm text-green-950 truncate group-hover:text-[#1B6B3A] transition-colors">
                                    {product.name}
                                </h4>

                                {ad.tagline && (
                                    <p className="text-[11px] text-neutral-600 line-clamp-1 mt-0.5">
                                        {ad.tagline}
                                    </p>
                                )}

                                <div className="flex items-center justify-between gap-2 mt-1.5">
                                    <span className="font-mono text-sm font-black text-[#1B6B3A]">
                                        KES {price.toLocaleString()}
                                        <span className="text-[10px] font-bold text-neutral-500">/{product.unit}</span>
                                    </span>
                                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1B6B3A]">
                                        <Store size={12} />
                                        View
                                        <ArrowRight size={11} />
                                    </span>
                                </div>
                            </div>
                        </Link>
                    );
                })}
            </div>
        </section>
    );
}
