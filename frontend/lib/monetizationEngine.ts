export type MonetizationPlanType =
  | 'product_ad'
  | 'storefront_priority'
  | 'verified_badge'
  | 'sms_blast'
  | 'category_spotlight';

export type CampaignStatus = 'active' | 'paused' | 'expired' | 'cancelled' | 'pending_payment';

export interface MonetizationPlan {
  id: number;
  slug: string;
  name: string;
  type: MonetizationPlanType;
  description: string;
  price_kes: number;
  duration_hours: number;
  quota_units?: number | null; // e.g., SMS recipients for sms_blast
  is_active: boolean;
  is_popular?: boolean;
  sort_order: number;
  updated_at: string;
}

export interface MonetizationCampaign {
  id: number;
  trader_id: number;
  user_id: number;
  product_id: number | null;
  category_id: number | null;
  plan_id: number;
  plan_type: MonetizationPlanType;
  plan_name: string;
  title: string;
  tagline?: string | null;
  cta_label?: string | null;
  amount_paid_kes: number;
  payment_method: 'mpesa' | 'wallet';
  payment_ref: string;
  status: CampaignStatus;
  starts_at: string;
  ends_at: string;
  impressions: number;
  clicks: number;
  conversions: number;
  quota_total?: number | null;
  quota_used?: number | null;
  created_at: string;
  updated_at: string;
}

export interface MonetizationAuditLog {
  id: number;
  admin_id: number;
  admin_name: string;
  action: 'plan_created' | 'plan_updated' | 'plan_deleted' | 'campaign_status_changed' | 'fee_policy_updated';
  target_type: 'plan' | 'campaign' | 'setting';
  target_id: number | string;
  target_label: string;
  old_value: string | null;
  new_value: string;
  created_at: string;
}

export const PLAN_TYPE_LABELS: Record<MonetizationPlanType, string> = {
  product_ad: 'In-App Product Ad',
  storefront_priority: 'Featured Storefront',
  verified_badge: 'Verified Trust Badge',
  sms_blast: 'Flash Deal SMS Blast',
  category_spotlight: 'Category Spotlight',
};

export function formatDurationLabel(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return 'One-time';
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'}`;
  const days = Math.round((hours / 24) * 10) / 10;
  if (days === 7) return '7 days';
  if (days === 14) return '14 days';
  if (days === 30) return '30 days';
  if (days === 365) return '1 year';
  return `${days} day${days === 1 ? '' : 's'}`;
}

export function createSeedMonetizationPlans(nowIso: () => string): MonetizationPlan[] {
  const ts = nowIso();
  return [
    {
      id: 1,
      slug: 'ad-flash-12h',
      name: 'Quick Flash Ad',
      type: 'product_ad',
      description: 'Ideal for perishable fresh stock that needs to sell out before market close.',
      price_kes: 30,
      duration_hours: 12,
      quota_units: null,
      is_active: true,
      is_popular: false,
      sort_order: 1,
      updated_at: ts,
    },
    {
      id: 2,
      slug: 'ad-daily-24h',
      name: '24-Hour Sponsored Ad',
      type: 'product_ad',
      description: 'Feature one product as a sponsored card across Home, Search, and Marketplace feeds.',
      price_kes: 50,
      duration_hours: 24,
      quota_units: null,
      is_active: true,
      is_popular: true,
      sort_order: 2,
      updated_at: ts,
    },
    {
      id: 3,
      slug: 'ad-weekend-72h',
      name: '3-Day Market Push',
      type: 'product_ad',
      description: 'Extended ad placement across peak shopping days for high-margin or bulk produce.',
      price_kes: 120,
      duration_hours: 72,
      quota_units: null,
      is_active: true,
      is_popular: false,
      sort_order: 3,
      updated_at: ts,
    },
    {
      id: 4,
      slug: 'storefront-7d',
      name: 'Storefront Priority (7 Days)',
      type: 'storefront_priority',
      description: 'All your active products automatically appear first when shoppers browse and search.',
      price_kes: 150,
      duration_hours: 168,
      quota_units: null,
      is_active: true,
      is_popular: true,
      sort_order: 4,
      updated_at: ts,
    },
    {
      id: 5,
      slug: 'storefront-30d',
      name: 'Storefront Priority (30 Days)',
      type: 'storefront_priority',
      description: 'Full month of top search & directory placement across your entire stall catalogue.',
      price_kes: 500,
      duration_hours: 720,
      quota_units: null,
      is_active: true,
      is_popular: false,
      sort_order: 5,
      updated_at: ts,
    },
    {
      id: 6,
      slug: 'verified-badge-30d',
      name: 'Verified Trust Badge',
      type: 'verified_badge',
      description: 'Display a verified stall badge that boosts buyer confidence and reservation rates.',
      price_kes: 200,
      duration_hours: 720,
      quota_units: null,
      is_active: true,
      is_popular: false,
      sort_order: 6,
      updated_at: ts,
    },
    {
      id: 7,
      slug: 'sms-blast-100',
      name: 'Flash Deal SMS Blast',
      type: 'sms_blast',
      description: 'Notify up to 100 nearby & watchlist shoppers instantly when fresh stock or discounts drop.',
      price_kes: 100,
      duration_hours: 24,
      quota_units: 100,
      is_active: true,
      is_popular: false,
      sort_order: 7,
      updated_at: ts,
    },
    {
      id: 8,
      slug: 'category-spotlight-7d',
      name: 'Category Spotlight',
      type: 'category_spotlight',
      description: 'Pin your top listing at the head of a chosen product category for a full week.',
      price_kes: 250,
      duration_hours: 168,
      quota_units: null,
      is_active: true,
      is_popular: false,
      sort_order: 8,
      updated_at: ts,
    },
  ];
}

export function isCampaignLive(c: MonetizationCampaign, nowMs = Date.now()): boolean {
  if (c.status !== 'active') return false;
  const startMs = new Date(c.starts_at).getTime();
  const endMs = new Date(c.ends_at).getTime();
  return Number.isFinite(startMs) && Number.isFinite(endMs) && startMs <= nowMs && endMs >= nowMs;
}

export function refreshExpiredCampaigns(campaigns: MonetizationCampaign[], nowMs = Date.now()): number {
  let expiredCount = 0;
  for (const c of campaigns) {
    if (c.status === 'active' && new Date(c.ends_at).getTime() < nowMs) {
      c.status = 'expired';
      c.updated_at = new Date(nowMs).toISOString();
      expiredCount++;
    }
  }
  return expiredCount;
}

export function getActiveStorefrontTraderIds(campaigns: MonetizationCampaign[], nowMs = Date.now()): Set<number> {
  const ids = new Set<number>();
  for (const c of campaigns) {
    if (c.plan_type === 'storefront_priority' && isCampaignLive(c, nowMs)) {
      ids.add(c.trader_id);
    }
  }
  return ids;
}

export function getActiveVerifiedBadgeTraderIds(campaigns: MonetizationCampaign[], nowMs = Date.now()): Set<number> {
  const ids = new Set<number>();
  for (const c of campaigns) {
    if (c.plan_type === 'verified_badge' && isCampaignLive(c, nowMs)) {
      ids.add(c.trader_id);
    }
  }
  return ids;
}

export function getActiveProductAdIds(campaigns: MonetizationCampaign[], nowMs = Date.now()): Set<number> {
  const ids = new Set<number>();
  for (const c of campaigns) {
    if (
      (c.plan_type === 'product_ad' || c.plan_type === 'category_spotlight') &&
      c.product_id &&
      isCampaignLive(c, nowMs)
    ) {
      ids.add(c.product_id);
    }
  }
  return ids;
}

export function computeCtr(impressions: number, clicks: number): number {
  if (!impressions || impressions <= 0) return 0;
  return Math.round((clicks / impressions) * 1000) / 10;
}

export function validatePlanInput(input: {
  name?: unknown;
  type?: unknown;
  price_kes?: unknown;
  duration_hours?: unknown;
  quota_units?: unknown;
  description?: unknown;
}): { ok: true; value: { name: string; type: MonetizationPlanType; description: string; price_kes: number; duration_hours: number; quota_units: number | null } } | { ok: false; error: string } {
  const allowedTypes: MonetizationPlanType[] = [
    'product_ad',
    'storefront_priority',
    'verified_badge',
    'sms_blast',
    'category_spotlight',
  ];
  const name = String(input.name ?? '').trim().slice(0, 80);
  if (name.length < 3) return { ok: false, error: 'Plan name must be at least 3 characters.' };

  const type = String(input.type ?? '') as MonetizationPlanType;
  if (!allowedTypes.includes(type)) return { ok: false, error: 'Select a valid promotion type.' };

  const price = Number(input.price_kes);
  if (!Number.isFinite(price) || price <= 0 || price > 100000) {
    return { ok: false, error: 'Price must be a positive amount between KES 1 and KES 100,000.' };
  }

  const durationHours = Number(input.duration_hours);
  if (!Number.isFinite(durationHours) || durationHours < 1 || durationHours > 8760) {
    return { ok: false, error: 'Duration must be between 1 and 8,760 hours (1 year).' };
  }

  let quotaUnits: number | null = null;
  if (input.quota_units !== undefined && input.quota_units !== null && input.quota_units !== '') {
    const q = Math.floor(Number(input.quota_units));
    if (!Number.isFinite(q) || q < 1 || q > 50000) {
      return { ok: false, error: 'Quota units must be between 1 and 50,000.' };
    }
    quotaUnits = q;
  }

  const description = String(input.description ?? '').trim().slice(0, 260);
  return {
    ok: true,
    value: {
      name,
      type,
      description,
      price_kes: Math.round(price * 100) / 100,
      duration_hours: Math.round(durationHours),
      quota_units: quotaUnits,
    },
  };
}
