export type DeliveryMode = 'pickup' | 'drop_point' | 'na_rider' | 'sasa';

export interface DeliveryFeeBand {
  id: number;
  min_km: number;
  max_km: number;
  drop_point_fee: number;
  na_rider_fee: number;
  sasa_fee: number;
  sort_order: number;
}

export interface DeliverySettingItem {
  key: string;
  value: string;
  label: string;
  updated_by?: number | null;
  updated_at?: string;
}

export interface DeliveryFeeAuditLog {
  id: number;
  admin_id: number;
  admin_name: string;
  entity_type: 'band' | 'setting' | 'drop_point' | 'market' | 'rider';
  entity_id: number | null;
  field: string;
  old_value: string | null;
  new_value: string | null;
  created_at: string;
}

export interface DeliveryDropPoint {
  id: number;
  market_id: number;
  name: string;
  area: string;
  landmark: string;
  latitude: number;
  longitude: number;
  is_active: boolean;
}

export interface RiderProfile {
  id: number;
  user_id: number;
  vehicle_type: 'foot' | 'bicycle' | 'boda';
  license_plate: string | null;
  license_number: string | null;
  id_document_url: string | null;
  id_front_url: string | null;
  id_back_url: string | null;
  face_verification_url: string | null;
  license_image_url: string | null;
  referee_name: string | null;
  referee_phone: string | null;
  insurance_number: string | null;
  insurance_expiry: string | null;
  has_helmet: boolean;
  has_reflector: boolean;
  verification_status: 'not_submitted' | 'pending' | 'verified' | 'rejected';
  is_available: boolean;
  is_suspended: boolean;
  suspended_reason: string | null;
  earnings_balance: number;
  completed_deliveries_count: number;
  latitude: number | null;
  longitude: number | null;
  kyc_submitted_at: string | null;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371.0;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 100) / 100;
}

export function getSettingNum(settings: DeliverySettingItem[], key: string, fallback = 0): number {
  const found = settings.find((s) => s.key === key);
  if (!found || found.value === '') return fallback;
  const n = Number(found.value);
  return Number.isFinite(n) ? n : fallback;
}

export function getFeeVersion(settings: DeliverySettingItem[]): number {
  return Math.max(1, Math.round(getSettingNum(settings, 'fee_version', 1)));
}

export function validateBands(rawBands: any[]): { ok: true; bands: Omit<DeliveryFeeBand, 'id'>[] } | { ok: false; error: string } {
  if (!Array.isArray(rawBands) || rawBands.length === 0) {
    return { ok: false, error: 'At least one distance band is required.' };
  }

  const normalized: Omit<DeliveryFeeBand, 'id'>[] = [];
  for (let i = 0; i < rawBands.length; i++) {
    const b = rawBands[i] ?? {};
    const fields = ['min_km', 'max_km', 'drop_point_fee', 'na_rider_fee', 'sasa_fee'] as const;
    for (const f of fields) {
      const val = b[f];
      if (val === undefined || val === null || String(val).trim() === '') {
        return { ok: false, error: `Band ${i + 1}: '${f}' cannot be blank.` };
      }
      const num = Number(val);
      if (!Number.isFinite(num)) {
        return { ok: false, error: `Band ${i + 1}: '${f}' must be a valid number.` };
      }
      if (num < 0) {
        return { ok: false, error: `Band ${i + 1}: '${f}' cannot be negative.` };
      }
    }

    const minKm = Math.round(Number(b.min_km) * 100) / 100;
    const maxKm = Math.round(Number(b.max_km) * 100) / 100;
    if (maxKm <= minKm) {
      return { ok: false, error: `Band ${i + 1}: max_km (${maxKm}) must be greater than min_km (${minKm}).` };
    }

    normalized.push({
      min_km: minKm,
      max_km: maxKm,
      drop_point_fee: Math.round(Number(b.drop_point_fee) * 100) / 100,
      na_rider_fee: Math.round(Number(b.na_rider_fee) * 100) / 100,
      sasa_fee: Math.round(Number(b.sasa_fee) * 100) / 100,
      sort_order: i + 1,
    });
  }

  normalized.sort((a, b) => a.min_km - b.min_km || a.max_km - b.max_km);

  if (Math.abs(normalized[0].min_km) > 0.001) {
    return { ok: false, error: 'The first distance band must start at 0 km.' };
  }

  for (let i = 1; i < normalized.length; i++) {
    const prev = normalized[i - 1];
    const curr = normalized[i];
    if (curr.min_km < prev.max_km - 0.001) {
      return { ok: false, error: `Overlap detected between ${prev.min_km}-${prev.max_km} km and ${curr.min_km}-${curr.max_km} km.` };
    }
    if (curr.min_km > prev.max_km + 0.001) {
      return { ok: false, error: `Gap detected between ${prev.max_km} km and ${curr.min_km} km.` };
    }
  }

  normalized.forEach((row, idx) => {
    row.sort_order = idx + 1;
  });

  return { ok: true, bands: normalized };
}

export function getBandForDistance(distanceKm: number, bands: DeliveryFeeBand[]): DeliveryFeeBand | null {
  const sorted = [...bands].sort((a, b) => a.min_km - b.min_km);
  if (sorted.length === 0) return null;
  const d = Math.round(Math.max(0, distanceKm) * 100) / 100;

  for (let i = 0; i < sorted.length; i++) {
    const band = sorted[i];
    if (i === 0) {
      if (d >= band.min_km && d <= band.max_km) return band;
    } else {
      if (d > band.min_km && d <= band.max_km) return band;
    }
  }
  return null;
}

export function getMaxBandKm(bands: DeliveryFeeBand[]): number {
  if (bands.length === 0) return 0;
  return Math.max(...bands.map((b) => Number(b.max_km)));
}

export function feeFromBand(band: DeliveryFeeBand | null, mode: DeliveryMode): number {
  if (!band || mode === 'pickup') return 0;
  if (mode === 'drop_point') return Number(band.drop_point_fee);
  if (mode === 'na_rider') return Number(band.na_rider_fee);
  return Number(band.sasa_fee);
}

export function getRiderRangeKm(profile: RiderProfile, settings: DeliverySettingItem[]): number {
  if (profile.vehicle_type === 'foot') return getSettingNum(settings, 'foot_range_km', 1);
  if (profile.vehicle_type === 'bicycle') return getSettingNum(settings, 'bicycle_range_km', 3);
  return getSettingNum(settings, 'boda_range_km', 5);
}

export function getRiderLoadLimit(profile: RiderProfile, settings: DeliverySettingItem[]): number {
  if (profile.vehicle_type === 'foot') return Math.round(getSettingNum(settings, 'foot_load_limit', 2));
  if (profile.vehicle_type === 'bicycle') return Math.round(getSettingNum(settings, 'bicycle_load_limit', 3));
  return Math.round(getSettingNum(settings, 'boda_load_limit', 5));
}

export function isNewRider(profile: RiderProfile, settings: DeliverySettingItem[]): boolean {
  const minCompleted = Math.round(getSettingNum(settings, 'new_rider_min_completed', 5));
  return Number(profile.completed_deliveries_count || 0) < minCompleted;
}

export function canRiderAcceptJob(
  profile: RiderProfile,
  order: any,
  activeOrders: any[],
  settings: DeliverySettingItem[]
): { ok: true } | { ok: false; reason: string } {
  if (profile.verification_status !== 'verified') {
    return { ok: false, reason: 'Your rider account must be approved by an admin first.' };
  }
  if (profile.is_suspended) {
    return { ok: false, reason: 'Your rider account is suspended.' };
  }
  if (!order.delivery_option || order.delivery_mode === 'pickup') {
    return { ok: false, reason: 'Pickup orders do not need a rider.' };
  }
  if (order.status !== 'ready' || order.delivery_status !== 'pending_assignment' || order.delivery_rider_id) {
    return { ok: false, reason: 'This job has already been accepted by another rider.' };
  }

  const rangeKm = getRiderRangeKm(profile, settings);
  if (order.delivery_distance_km !== null && order.delivery_distance_km !== undefined) {
    const dist = Number(order.delivery_distance_km);
    if (Number.isFinite(dist) && dist > rangeKm + 0.001) {
      return { ok: false, reason: `Distance (${dist} km) exceeds your ${profile.vehicle_type} range (${rangeKm} km).` };
    }
  }

  if (isNewRider(profile, settings)) {
    const limit = getSettingNum(settings, 'new_rider_value_limit', 1000);
    const goodsValue = Number(order.unit_price || 0) * Number(order.quantity || 1);
    if (goodsValue > limit) {
      return { ok: false, reason: `New riders can only accept orders up to KSh ${limit}.` };
    }
  }

  const hasActiveSasa = activeOrders.some((o) => o.delivery_mode === 'sasa');
  if (hasActiveSasa) {
    return { ok: false, reason: 'Finish your active Niletee Sasa order before taking another.' };
  }
  if (order.delivery_mode === 'sasa' && activeOrders.length > 0) {
    return { ok: false, reason: 'A Niletee Sasa order must be carried alone.' };
  }

  const loadLimit = getRiderLoadLimit(profile, settings);
  if (activeOrders.length + 1 > loadLimit) {
    return { ok: false, reason: `Load limit reached (${loadLimit} active orders for ${profile.vehicle_type}).` };
  }

  return { ok: true };
}

/**
 * STRICT privacy filter for unassigned job board entries.
 * NEVER exposes exact delivery_address, coordinates, landmark, delivery image, customer phone, or delivery_code.
 */
export function serializeForJobBoard(order: any, markets: any[], products: any[]) {
  const trader = order.trader;
  const market = markets.find((m) => m.id === (trader?.market_id ?? order.market_id)) ?? trader?.market ?? null;
  const product = products.find((p) => p.id === order.product_id) ?? order.product ?? null;
  const goodsValue = Math.round(Number(order.unit_price || 0) * Number(order.quantity || 1) * 100) / 100;
  return {
    id: order.id,
    delivery_mode: order.delivery_mode || 'na_rider',
    delivery_mtaa: order.delivery_mtaa || 'Local Area',
    delivery_distance_km: order.delivery_distance_km !== undefined && order.delivery_distance_km !== null ? Number(order.delivery_distance_km) : null,
    delivery_fee: Number(order.delivery_fee || 0),
    rider_fee: Number(order.delivery_fee || 0), // 100% of delivery fee goes to rider in demo
    goods_value: goodsValue,
    quantity: Number(order.quantity || 1),
    status: order.status,
    delivery_status: order.delivery_status,
    ready_at: order.ready_at || order.created_at,
    created_at: order.created_at,
    market: market
      ? {
          id: market.id,
          name: market.name,
          area: market.estate || market.location || '',
          latitude: Number(market.latitude || 0) || null,
          longitude: Number(market.longitude || 0) || null,
        }
      : null,
    product: product
      ? {
          id: product.id,
          name: product.name,
          unit: product.unit || 'unit',
        }
      : null,
  };
}

/**
 * Suggest stop order for active jobs: ALL collect stops before ANY drop stops.
 */
export function suggestStopOrder(activeOrders: any[], riderLat?: number | null, riderLng?: number | null) {
  type Stop = { type: 'collect' | 'drop'; order_id: number; label: string; lat: number; lng: number; mode: string; sequence?: number };
  const collects: Stop[] = [];
  const drops: Stop[] = [];

  for (const order of activeOrders) {
    const market = order.trader?.market;
    if (order.delivery_status === 'assigned') {
      collects.push({
        type: 'collect',
        order_id: order.id,
        label: `Collect from ${order.trader?.business_name || 'Trader'}${market?.name ? ` (${market.name})` : ''}`,
        lat: Number(order.trader?.latitude || market?.latitude || 0),
        lng: Number(order.trader?.longitude || market?.longitude || 0),
        mode: order.delivery_mode || 'na_rider',
      });
    }
    drops.push({
      type: 'drop',
      order_id: order.id,
      label: `Drop at ${order.delivery_mtaa || order.delivery_address || 'Customer'}`,
      lat: Number(order.delivery_latitude || 0),
      lng: Number(order.delivery_longitude || 0),
      mode: order.delivery_mode || 'na_rider',
    });
  }

  let curLat = Number(riderLat || 0);
  let curLng = Number(riderLng || 0);

  const sortNearest = (arr: Stop[]): Stop[] => {
    const rem = [...arr];
    const out: Stop[] = [];
    while (rem.length > 0) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < rem.length; i++) {
        const s = rem[i];
        const d = curLat && curLng && s.lat && s.lng ? haversineKm(curLat, curLng, s.lat, s.lng) : i;
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      const [picked] = rem.splice(bestIdx, 1);
      if (picked.lat && picked.lng) {
        curLat = picked.lat;
        curLng = picked.lng;
      }
      out.push(picked);
    }
    return out;
  };

  const ordered = [...sortNearest(collects), ...sortNearest(drops)];
  return ordered.map((s, idx) => ({ ...s, sequence: idx + 1 }));
}
