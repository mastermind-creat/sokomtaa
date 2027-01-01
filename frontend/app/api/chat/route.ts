import { generateText, tool, stepCountIs, jsonSchema } from 'ai';
import { createGroq } from '@ai-sdk/groq';
import { createOpenAI } from '@ai-sdk/openai';
import type { ChatAction, Product } from '@/types';

export const maxDuration = 60;

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface IncomingCartItem {
  id: number;
  name?: string;
  price?: number;
  active_price?: number;
  unit?: string;
  quantity?: number;
  cartQuantity?: number;
}

interface AgentReply {
  response: string;
  actions: ChatAction[];
  suggestions?: string[];
  mode?: 'llm' | 'direct';
}

const DEFAULT_LAT = -1.286389;
const DEFAULT_LNG = 36.817223;
const MAX_MESSAGES = 30;
const MAX_MESSAGE_LENGTH = 2000;
const MAX_CART_ITEMS = 50;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;

const chatRateBuckets = new Map<string, number[]>();

function checkChatRateLimit(req: Request): boolean {
  const forwarded = req.headers.get('x-forwarded-for') || '';
  const ip = forwarded.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown';
  const now = Date.now();
  const recent = (chatRateBuckets.get(ip) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    chatRateBuckets.set(ip, recent);
    return false;
  }
  recent.push(now);
  chatRateBuckets.set(ip, recent);
  if (chatRateBuckets.size > 5000) {
    for (const [k, timestamps] of chatRateBuckets.entries()) {
      const kept = timestamps.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
      if (kept.length === 0) chatRateBuckets.delete(k);
      else chatRateBuckets.set(k, kept);
    }
  }
  return true;
}

function sanitizeCoordinates(loc: unknown): { lat: number; lng: number } | null {
  if (!loc || typeof loc !== 'object') return null;
  const lat = Number((loc as any).lat);
  const lng = Number((loc as any).lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

function resolveApiBase(req: Request): string {
  const configured = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || '';
  if (configured && configured.startsWith('http')) {
    return configured.replace(/\/$/, '');
  }
  try {
    const url = new URL(req.url);
    return `${url.origin}/api`;
  } catch {
    return 'http://127.0.0.1:3000/api';
  }
}

async function apiFetch(baseUrl: string, path: string, token: string | null, options: RequestInit = {}) {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
    cache: 'no-store',
  });
}

function unwrapArray(payload: any): any[] {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.data?.data)) return payload.data.data;
  if (Array.isArray(payload?.results)) return payload.results;
  if (Array.isArray(payload?.data?.results)) return payload.data.results;
  return [];
}

function formatMoney(n: unknown): string {
  const num = Number(n ?? 0);
  if (!Number.isFinite(num)) return 'KSh 0';
  return `KSh ${Math.round(num).toLocaleString('en-KE')}`;
}

function formatDistance(km: unknown): string {
  const n = Number(km);
  if (!Number.isFinite(n)) return '';
  return n < 1 ? `${Math.round(n * 1000)} m` : `${n.toFixed(1)} km`;
}

function extractQuantity(text: string): number {
  const m = text.match(/\b(\d{1,3})\s*(?:x|kg|kgs|bunch|bunches|piece|pieces|pack|packs|litre|litres|tray|trays|of)?\b/i);
  if (!m) return 1;
  const val = parseInt(m[1], 10);
  return Number.isFinite(val) && val > 0 && val <= 100 ? val : 1;
}

function extractPhone(text: string): string | null {
  const m = text.match(/\b(254[17]\d{8}|0[17]\d{8})\b/);
  return m ? m[1] : null;
}

function extractCleanProductTerm(text: string): string {
  return text
    .toLowerCase()
    .replace(/\b(add|put|reserve|order|buy|book|get|find|search|show|me|my|to|in|into|the|a|an|some|please|for|from|cart|basket|kikapuni|weka|nataka|niletee|check|price|of|how|much|is|are|cost|kg|kgs|bunch|bunches|piece|pieces|tray|trays|litre|litres|pack|packs|units?|x)\b/g, ' ')
    .replace(/\b\d+\b/g, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchProductInList(products: any[], text: string): any | null {
  const lower = text.toLowerCase();
  const term = extractCleanProductTerm(text);

  // Direct substring match on name / swahili name
  const direct = products.find((p) => {
    const name = String(p.name || '').toLowerCase();
    const sw = String(p.name_sw || '').toLowerCase();
    return (name && lower.includes(name)) || (sw && sw.length >= 3 && lower.includes(sw));
  });
  if (direct) return direct;

  // Token overlap match (including common Kenyan aliases)
  const aliases: Record<string, string[]> = {
    kale: ['sukuma', 'sukuma wiki'],
    sukuma: ['kale', 'sukuma wiki'],
    nyanya: ['tomato', 'tomatoes'],
    tomato: ['nyanya', 'tomatoes'],
    tomatoes: ['nyanya', 'tomato'],
    vitunguu: ['onion', 'onions'],
    onion: ['vitunguu', 'onions'],
    dhania: ['coriander'],
    coriander: ['dhania'],
    parachichi: ['avocado', 'avocados'],
    avocado: ['parachichi', 'avocados'],
    maembe: ['mango', 'mangoes'],
    mango: ['maembe', 'mangoes'],
    ndizi: ['banana', 'bananas'],
    banana: ['ndizi', 'bananas'],
    unga: ['maize flour', 'flour'],
    flour: ['maize flour', 'unga'],
    ndengu: ['green grams'],
    mchele: ['rice', 'pishori'],
    rice: ['mchele', 'pishori'],
    maziwa: ['milk'],
    milk: ['maziwa'],
    mayai: ['eggs', 'egg'],
    eggs: ['mayai', 'egg'],
    egg: ['mayai', 'eggs'],
  };

  const words = term.split(' ').filter((w) => w.length >= 3);
  const expanded = new Set<string>(words);
  for (const w of words) {
    for (const a of aliases[w] ?? []) expanded.add(a);
  }

  let best: any = null;
  let bestScore = 0;
  for (const p of products) {
    const hay = `${p.name || ''} ${p.name_sw || ''} ${p.category?.name || ''}`.toLowerCase();
    let score = 0;
    for (const kw of expanded) {
      if (hay.includes(kw)) score += kw.length;
    }
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return bestScore > 0 ? best : null;
}

function loginReminder(reason: string, redirect = '/login'): AgentReply {
  return {
    response: `Please **log in first** to ${reason}. Once signed in, come right back and I'll finish it for you.`,
    actions: [{ type: 'login_required', reason, redirect }],
    suggestions: ['Browse markets', 'Traders within 5 km', 'Delivery fees'],
    mode: 'direct',
  };
}

// ── Replay tool side effects in the browser (LLM mode) ────────────────────────
type ToolStepLike = {
  toolResults?: Array<{ toolName?: string; output?: Record<string, unknown> | null }>;
};

function collectActions(steps: unknown): ChatAction[] {
  const actions: ChatAction[] = [];

  for (const step of (steps as ToolStepLike[] | undefined) ?? []) {
    for (const result of step?.toolResults ?? []) {
      const output = result?.output;
      if (!output) continue;
      if (output.requires_login) {
        actions.push({
          type: 'login_required',
          reason: String(output.reason || 'continue this action'),
          redirect: '/login',
        });
        continue;
      }
      if (output.error || output.success !== true) continue;

      switch (result.toolName) {
        case 'add_to_cart':
          if (output.product) {
            const quantity = Number(output.quantity);
            actions.push({
              type: 'cart_add',
              product: output.product as Product,
              quantity: quantity > 0 ? quantity : 1,
            });
          }
          break;
        case 'checkout_cart':
          actions.push({ type: 'cart_clear' });
          actions.push({
            type: 'reservation_created',
            reservation_id: output.reservation_id as number | undefined,
            reservation_code: output.reservation_code as string | undefined,
            total_amount: output.total_amount as string | number | undefined,
          });
          if (output.payment_initiated === true) {
            actions.push({
              type: 'payment_initiated',
              reservation_id: output.reservation_id as number | undefined,
            });
          }
          break;
        case 'create_reservation':
          actions.push({
            type: 'reservation_created',
            reservation_id: output.reservation_id as number | undefined,
            reservation_code: output.reservation_code as string | undefined,
            total_amount: output.total_amount as string | number | undefined,
          });
          break;
        case 'trigger_mpesa_payment':
          actions.push({
            type: 'payment_initiated',
            reservation_id: output.reservation_id as number | undefined,
          });
          break;
        case 'add_product':
        case 'update_stock':
          actions.push({ type: 'products_changed' });
          break;
        case 'suggest_product_description':
          if (output.suggestion) {
            actions.push({
              type: 'suggestion',
              field: 'description',
              value: String(output.suggestion),
              product_name: String(output.product_name || ''),
            });
          }
          break;
      }
    }
  }

  return actions;
}

// ── Direct Live-Data Agent (runs when no external LLM key is configured) ──────
async function runDirectAgent(params: {
  baseUrl: string;
  messages: IncomingMessage[];
  token: string | null;
  role: string | null;
  phone?: string | null;
  userLocation: { lat: number; lng: number } | null;
  cartItems: IncomingCartItem[];
}): Promise<AgentReply> {
  const { baseUrl, messages, token, role, phone, userLocation, cartItems } = params;
  const lastMsg = messages[messages.length - 1]?.content?.trim() || '';
  const prevAssistant = [...messages].reverse().find((m) => m.role === 'assistant')?.content || '';
  const lower = lastMsg.toLowerCase();
  const isGuest = !token;

  // Use the server-verified role & phone from POST (never trust client-supplied role)
  const validRoles = ['resident', 'trader', 'delivery', 'admin'];
  const effectiveRole = isGuest
    ? 'guest'
    : role && validRoles.includes(role.toLowerCase())
      ? role.toLowerCase()
      : 'resident';
  const userPhone: string | null = phone ?? null;

  const lat = userLocation?.lat ?? DEFAULT_LAT;
  const lng = userLocation?.lng ?? DEFAULT_LNG;

  const loadProducts = async (): Promise<any[]> => {
    const res = await apiFetch(baseUrl, '/search?q=', null).catch(() => null);
    if (res && res.ok) {
      const data = await res.json().catch(() => null);
      const list = unwrapArray(data?.data?.products ?? data?.products ?? data?.data?.results ?? data);
      if (list.length > 0) return list;
    }
    return [];
  };

  // ── 1. M-Pesa phone reply / Payment trigger ───────────────────────────────
  const phoneInMsg = extractPhone(lastMsg);
  const wantsPayment = /\b(pay|m-?pesa|mpesa|stk|lipa|checkout|complete payment)\b/i.test(lower);
  const isCheckoutIntent = /(checkout|check out|place order|pay.*cart|buy.*cart)/i.test(lower);
  const prevAskedForPhone = /m-?pesa number|phone number.*payment|send the payment prompt/i.test(prevAssistant);

  if (phoneInMsg && !isCheckoutIntent && (prevAskedForPhone || wantsPayment || lastMsg.replace(/\D/g, '').length >= 9)) {
    if (isGuest) return loginReminder('complete your M-Pesa payment');
    const rRes = await apiFetch(baseUrl, '/reservations?status=pending', token);
    const pending = rRes.ok ? unwrapArray(await rRes.json().catch(() => null)) : [];
    const target = pending[0];
    if (!target) {
      return {
        response: 'You have no pending reservation awaiting payment right now. Pick an item to reserve or check out your cart first!',
        actions: [{ type: 'navigate', path: '/reservations', label: 'My Reservations' }],
        suggestions: ['Find sukuma wiki', 'Reserve 2 kg tomatoes', 'View my cart'],
        mode: 'direct',
      };
    }
    const stkRes = await apiFetch(baseUrl, '/payments/mpesa/stkpush', token, {
      method: 'POST',
      body: JSON.stringify({
        phone_number: phoneInMsg,
        type: 'reservation',
        target_ids: [target.id],
      }),
    });
    const stkJson = await stkRes.json().catch(() => null);
    if (!stkRes.ok) {
      return {
        response: `Could not start M-Pesa payment: ${stkJson?.message || 'Please check the phone number and try again.'}`,
        actions: [],
        suggestions: ['My reservations', 'Try again'],
        mode: 'direct',
      };
    }
    return {
      response: [
        `### M-Pesa Payment Prompt Sent`,
        `- **Order:** ${target.reservation_code} (${target.product?.name || 'Item'})`,
        `- **Amount:** ${formatMoney(target.total_amount)}`,
        `- **Phone:** ${phoneInMsg}`,
        ``,
        `Check your phone and enter your M-Pesa PIN to complete the payment.`,
        `*(Note: In preview mode, M-Pesa STK Push is simulated and marks the order as paid automatically.)*`,
      ].join('\n'),
      actions: [
        { type: 'payment_initiated', reservation_id: target.id },
        { type: 'navigate', path: '/reservations', label: 'View Order' },
      ],
      suggestions: ['Track my orders', 'Traders within 5 km', 'Trending items'],
      mode: 'direct',
    };
  }

  // ── 2. Generate Item Description (Trader / Any User) ──────────────────────
  if (/(description|describe|write.*copy|product bio|ai magic|listing text)/i.test(lower)) {
    const rawName = lastMsg
      .replace(/.*?(description|describe|copy|bio|text)\s*(for|of|about)?\s*/i, '')
      .replace(/[?.!"']/g, '')
      .trim();
    const productName = rawName.length >= 2 ? rawName : 'Fresh Farm Tomatoes';
    const sugRes = await apiFetch(
      baseUrl,
      `/ai/suggest-description?name=${encodeURIComponent(productName)}`,
      token
    );
    const sugJson = sugRes.ok ? await sugRes.json().catch(() => null) : null;
    const suggestion = sugJson?.data?.suggestion || sugJson?.suggestion;
    if (!suggestion) {
      return {
        response: 'Please tell me the product name (for example: "Write a description for fresh ripe mangoes") and I will draft one for you.',
        actions: [],
        suggestions: ['Write a description for ripe mangoes', 'Write a description for kienyeji eggs'],
        mode: 'direct',
      };
    }
    return {
      response: [
        `### Suggested Description for **${productName}**`,
        suggestion,
        ``,
        `You can copy this straight into your product listing or click **Add Product** to post it.`,
      ].join('\n'),
      actions: [
        { type: 'suggestion', field: 'description', value: suggestion, product_name: productName },
        ...(effectiveRole === 'trader'
          ? [{ type: 'navigate' as const, path: '/trader/products/add', label: 'Add Product' }]
          : []),
      ],
      suggestions: effectiveRole === 'trader'
        ? ['Analyze my stock', 'My sales analytics', 'Describe Grade 1 maize flour']
        : ['Describe Hass avocados', 'Find ripe mangoes'],
      mode: 'direct',
    };
  }

  // ── 3. Delivery Fees & Quotes (DB-backed bands — zero hardcoded fees) ─────
  if (/(deliver(?:y|ing)?\s*(?:fee|cost|price|charge|band|rate)|how much.*deliver|niletee|sasa|drop.?point|shipping)/i.test(lower)) {
    const bandsRes = await apiFetch(baseUrl, '/delivery/bands', null).catch(() => null);
    const bandsJson = bandsRes && bandsRes.ok ? await bandsRes.json().catch(() => null) : null;
    const bands: any[] = bandsJson?.data?.bands ?? bandsJson?.bands ?? [];
    const maxKm = bandsJson?.data?.max_delivery_distance_km ?? bandsJson?.max_delivery_distance_km ?? null;

    if (!bandsRes || !bandsRes.ok || bands.length === 0) {
      return {
        response: 'I could not load the live delivery fee bands from the database right now. Please try again in a moment, or check your cart at checkout for the latest fee.',
        actions: cartItems.length > 0 ? [{ type: 'open_cart', label: 'Open Cart' }] : [],
        suggestions: ['Browse markets', 'Traders within 5 km', 'Trending items'],
        mode: 'direct',
      };
    }

    const lines = [
      `### Current Delivery Fees (per market basket)`,
      ...bands.map(
        (b) => `- **${b.min_km}–${b.max_km} km:** Drop Point ${formatMoney(b.drop_point_fee)} · Niletee na Rider ${formatMoney(b.na_rider_fee)} · Niletee Sasa ${formatMoney(b.sasa_fee)}`
      ),
      `- **Pickup from stall:** Free`,
      ...(maxKm !== null ? [`- **Beyond ${maxKm} km:** Pickup only`] : []),
    ];

    if (cartItems.length > 0 && userLocation) {
      const qRes = await apiFetch(baseUrl, '/delivery/quote', token, {
        method: 'POST',
        body: JSON.stringify({
          delivery_mode: /sasa/i.test(lower) ? 'sasa' : /drop/i.test(lower) ? 'drop_point' : 'na_rider',
          delivery_latitude: userLocation.lat,
          delivery_longitude: userLocation.lng,
          items: cartItems.map((i) => ({ product_id: i.id, quantity: Math.max(1, Number(i.quantity ?? i.cartQuantity ?? 1)) })),
        }),
      });
      if (qRes.ok) {
        const q = (await qRes.json().catch(() => null))?.data;
        if (q) {
          lines.push('');
          lines.push(`**Live quote for your cart:** Goods ${formatMoney(q.goods_total)} + Delivery ${formatMoney(q.delivery_fee)} = **${formatMoney(q.grand_total)}**`);
          if (q.high_fee_warning && q.high_fee_message) lines.push(`> ${q.high_fee_message}`);
        }
      }
    }

    return {
      response: lines.join('\n'),
      actions: cartItems.length > 0 ? [{ type: 'open_cart', label: 'Open Cart & Checkout' }] : [],
      suggestions: ['View my cart', 'Traders within 5 km', 'Checkout my cart'],
      mode: 'direct',
    };
  }

  // ── 4. Checkout Cart / View Cart ──────────────────────────────────────────
  if (/(checkout|check out|place order|pay.*cart|buy.*cart)/i.test(lower)) {
    if (isGuest) return loginReminder('check out your cart');
    if (!cartItems.length) {
      return {
        response: 'Your cart is empty right now. Add some items first, or ask me to reserve a product directly.',
        actions: [],
        suggestions: ['Add 2 tomatoes to cart', 'Reserve sukuma wiki'],
        mode: 'direct',
      };
    }
    const normalizedItems = cartItems.map((i) => ({
      product_id: i.id,
      quantity: Math.max(1, Number(i.quantity ?? i.cartQuantity ?? 1)),
    }));
    const bulkRes = await apiFetch(baseUrl, '/reservations/bulk', token, {
      method: 'POST',
      body: JSON.stringify({
        items: normalizedItems,
        delivery_option: false,
        delivery_mode: 'pickup',
      }),
    });
    const bulkJson = await bulkRes.json().catch(() => null);
    if (!bulkRes.ok) {
      return {
        response: `Checkout could not finish: ${bulkJson?.message || 'Please open your cart to review delivery options.'}`,
        actions: [{ type: 'open_cart', label: 'Open Cart' }],
        suggestions: ['View my cart', 'Delivery fees'],
        mode: 'direct',
      };
    }
    const created = unwrapArray(bulkJson);
    const createdIds = created.map((r) => Number(r.id)).filter((id) => Number.isFinite(id) && id > 0);
    const total = created.reduce((s, r) => s + Number(r.total_amount || 0), 0);
    const stkPhone = phoneInMsg || userPhone;

    const baseActions: ChatAction[] = [
      { type: 'cart_clear' },
      {
        type: 'reservation_created',
        reservation_id: created[0]?.id,
        reservation_code: created[0]?.reservation_code,
        total_amount: total,
      },
    ];

    if (stkPhone && createdIds.length > 0) {
      const stkRes = await apiFetch(baseUrl, '/payments/mpesa/stkpush', token, {
        method: 'POST',
        body: JSON.stringify({
          phone_number: stkPhone,
          type: 'reservation',
          target_ids: createdIds,
        }),
      });
      const stkJson = await stkRes.json().catch(() => null);

      if (stkRes.ok) {
        return {
          response: [
            `### Order Placed & M-Pesa STK Push Sent`,
            ...created.map((r) => `- **${r.reservation_code}** — ${r.product?.name || 'Item'} ×${r.quantity} · ${formatMoney(r.total_amount)}`),
            ``,
            `- **Total:** ${formatMoney(total)} (Stall Pickup — Free)`,
            `- **M-Pesa Prompt Sent To:** ${stkPhone}`,
            ``,
            `Please check your phone and **enter your M-Pesa PIN now** to complete your order.`,
            `*(Note: In preview mode, M-Pesa STK Push is simulated and marks the order as paid automatically.)*`,
          ].join('\n'),
          actions: [
            ...baseActions,
            { type: 'payment_initiated', reservation_id: created[0]?.id },
            { type: 'navigate', path: '/reservations', label: 'My Reservations' },
          ],
          suggestions: ['Track my orders', 'Traders within 5 km', 'Trending items'],
          mode: 'direct',
        };
      }

      return {
        response: [
          `### Cart Checked Out (${created.length} order${created.length !== 1 ? 's' : ''})`,
          ...created.map((r) => `- **${r.reservation_code}** — ${r.product?.name || 'Item'} ×${r.quantity} · ${formatMoney(r.total_amount)}`),
          ``,
          `**Total:** ${formatMoney(total)} (Stall Pickup — Free).`,
          `Your order is saved, but we could not send the M-Pesa prompt automatically: ${stkJson?.message || 'Please reply with your M-Pesa phone number to try again.'}`,
        ].join('\n'),
        actions: [
          ...baseActions,
          { type: 'navigate', path: '/reservations', label: 'My Reservations' },
        ],
        suggestions: ['Pay with 0712345678', 'Track my orders'],
        mode: 'direct',
      };
    }

    return {
      response: [
        `### Cart Checked Out (${created.length} order${created.length !== 1 ? 's' : ''})`,
        ...created.map((r) => `- **${r.reservation_code}** — ${r.product?.name || 'Item'} ×${r.quantity} · ${formatMoney(r.total_amount)}`),
        ``,
        `**Total:** ${formatMoney(total)} (Stall Pickup — Free).`,
        `I couldn't find an M-Pesa phone number on your profile. Reply with your M-Pesa number so I can send the STK Push right away.`,
      ].join('\n'),
      actions: [
        ...baseActions,
        { type: 'navigate', path: '/reservations', label: 'My Reservations' },
      ],
      suggestions: ['Pay with 0712345678', 'Track my orders'],
      mode: 'direct',
    };
  }

  if (/(view|show|what.*in).*cart|my basket|my cart/i.test(lower)) {
    if (!cartItems.length) {
      return {
        response: 'Your shopping cart is currently empty. Tell me an item to add (e.g. **"Add 2 kg tomatoes to my cart"**).',
        actions: [],
        suggestions: ['Find sukuma wiki', 'Add 2 tomatoes to cart', 'Trending items'],
        mode: 'direct',
      };
    }
    const getQty = (it: any) => Math.max(1, Number(it.quantity ?? it.cartQuantity ?? 1));
    const total = cartItems.reduce((s, it) => s + Number(it.active_price ?? it.price ?? 0) * getQty(it), 0);
    const totalItems = cartItems.reduce((s, it) => s + getQty(it), 0);
    return {
      response: [
        `### Your Shopping Cart (${totalItems} item${totalItems !== 1 ? 's' : ''})`,
        ...cartItems.map(
          (i) => `- **${i.name || `Item #${i.id}`}** ×${getQty(i)} — ${formatMoney(Number(i.active_price ?? i.price ?? 0) * getQty(i))}`
        ),
        ``,
        `**Estimated goods total:** ${formatMoney(total)} (before any delivery fee).`,
      ].join('\n'),
      actions: [{ type: 'open_cart', label: 'Open Cart & Checkout' }],
      suggestions: ['Checkout my cart', 'Delivery fees', 'Find more items'],
      mode: 'direct',
    };
  }

  // ── 5. Add to Cart / Create Reservation ───────────────────────────────────
  const wantsAddToCart = /\b(add to cart|add .* cart|add to basket|weka kikapuni|put .* cart)\b/i.test(lower);
  const wantsReserve = /\b(reserve|book|order|buy|nataka|nipatie|weka)\b/i.test(lower) && !wantsAddToCart;

  if (wantsAddToCart || wantsReserve) {
    if (isGuest) {
      return loginReminder(wantsAddToCart ? 'add items to your cart' : 'make a reservation');
    }
    const products = await loadProducts();
    const matched = matchProductInList(products, lastMsg);
    if (!matched) {
      return {
        response: 'I could not match that product in the marketplace. Which item would you like? For example: **Sukuma Wiki**, **Ripe Tomatoes**, **Hass Avocados**, or **Pishori Rice**.',
        actions: [],
        suggestions: ['Reserve 2 ripe tomatoes', 'Add 3 Hass avocados to cart', 'Trending items'],
        mode: 'direct',
      };
    }
    const qty = extractQuantity(lastMsg);

    if (wantsAddToCart) {
      const pubRes = await apiFetch(baseUrl, `/products/${matched.id}/public`, token);
      const fullProd = (pubRes.ok ? (await pubRes.json().catch(() => null))?.data : null) ?? matched;
      return {
        response: `Added **${fullProd.name} ×${qty}** (${formatMoney(Number(fullProd.active_price ?? fullProd.price) * qty)}) to your cart. Ready to check out or keep browsing?`,
        actions: [
          { type: 'cart_add', product: fullProd as Product, quantity: qty },
          { type: 'open_cart', label: 'Open Cart' },
        ],
        suggestions: ['Checkout my cart', 'Delivery fees', 'Find more products'],
        mode: 'direct',
      };
    }

    const resCreate = await apiFetch(baseUrl, '/reservations', token, {
      method: 'POST',
      body: JSON.stringify({ product_id: matched.id, quantity: qty, notes: 'Reserved via Soko AI' }),
    });
    const resJson = await resCreate.json().catch(() => null);
    if (!resCreate.ok) {
      return {
        response: `Could not create reservation: ${resJson?.message || 'Please try again.'}`,
        actions: [],
        suggestions: ['My reservations', 'Find sukuma wiki'],
        mode: 'direct',
      };
    }
    const created = resJson?.data ?? resJson;
    return {
      response: [
        `### Reservation Created`,
        `- **Code:** ${created.reservation_code}`,
        `- **Item:** ${created.product?.name || matched.name} ×${qty}`,
        `- **Total:** ${formatMoney(created.total_amount)}`,
        ``,
        `What M-Pesa number should I send the payment prompt to?`,
      ].join('\n'),
      actions: [
        {
          type: 'reservation_created',
          reservation_id: created.id,
          reservation_code: created.reservation_code,
          total_amount: created.total_amount,
        },
      ],
      suggestions: ['Pay with 0712345678', 'Track my orders'],
      mode: 'direct',
    };
  }

  // ── 6. Trigger payment for pending reservation ────────────────────────────
  if (wantsPayment) {
    if (isGuest) return loginReminder('pay for your reservation via M-Pesa');
    const rRes = await apiFetch(baseUrl, '/reservations?status=pending', token);
    const pending = rRes.ok ? unwrapArray(await rRes.json().catch(() => null)) : [];
    if (!pending.length) {
      return {
        response: 'You have no pending reservations awaiting payment right now. Reserve an item or check out your cart first.',
        actions: [{ type: 'navigate', path: '/reservations', label: 'My Reservations' }],
        suggestions: ['Reserve 2 ripe tomatoes', 'View my cart'],
        mode: 'direct',
      };
    }
    const first = pending[0];
    return {
      response: `You have pending order **${first.reservation_code}** (${first.product?.name || 'Item'}, **${formatMoney(first.total_amount)}**). What M-Pesa number should I send the payment prompt to?`,
      actions: [],
      suggestions: ['0712345678', 'Track my orders'],
      mode: 'direct',
    };
  }

  // ── 7. Track Reservations / My Orders ─────────────────────────────────────
  if (/(my order|my reservation|track|pending order|order status)/i.test(lower)) {
    if (isGuest) return loginReminder('view and track your reservations');
    const rRes = await apiFetch(baseUrl, '/reservations', token);
    const list = rRes.ok ? unwrapArray(await rRes.json().catch(() => null)) : [];
    if (!list.length) {
      return {
        response: 'You do not have any reservations yet. Ask me to find products or reserve an item!',
        actions: [],
        suggestions: ['Find sukuma wiki', 'Traders within 5 km'],
        mode: 'direct',
      };
    }
    return {
      response: [
        `### Your Recent Reservations (${list.length})`,
        ...list.slice(0, 6).map(
          (r) => `- **${r.reservation_code}** · ${r.product?.name || 'Item'} ×${r.quantity} · ${formatMoney(r.total_amount)} — **${String(r.status || '').toUpperCase()}**`
        ),
      ].join('\n'),
      actions: [{ type: 'navigate', path: '/reservations', label: 'Open Reservations' }],
      suggestions: list.some((r) => r.status === 'pending')
        ? ['Pay my pending order', 'Delivery fees']
        : ['Traders within 5 km', 'Trending items'],
      mode: 'direct',
    };
  }

  // ── 8. Update Stock (Trader) ──────────────────────────────────────────────
  const stockUpdateMatch = lower.match(/(?:update|set|restock)\s+stock\s+(?:for\s+)?([a-z\s]+?)\s+(?:to|=)\s*(\d+)/i);
  if (stockUpdateMatch) {
    if (isGuest) return loginReminder('update product stock');
    if (effectiveRole !== 'trader' && effectiveRole !== 'admin') {
      return {
        response: 'Only registered traders can update product stock levels.',
        actions: [],
        suggestions: ['Find sukuma wiki', 'My reservations'],
        mode: 'direct',
      };
    }
    const products = await loadProducts();
    const matched = matchProductInList(products, stockUpdateMatch[1]);
    const newQty = Math.max(0, parseInt(stockUpdateMatch[2], 10));
    if (!matched) {
      return {
        response: `I could not find a product matching "${stockUpdateMatch[1].trim()}" in your inventory.`,
        actions: [],
        suggestions: ['Analyze my stock', 'My sales analytics'],
        mode: 'direct',
      };
    }
    const uRes = await apiFetch(baseUrl, `/products/${matched.id}`, token, {
      method: 'PUT',
      body: JSON.stringify({
        name: matched.name,
        category_id: matched.category_id,
        price: matched.price,
        unit: matched.unit,
        stock_quantity: newQty,
      }),
    });
    if (!uRes.ok) {
      return {
        response: 'Could not update stock right now. Please try from the Products page.',
        actions: [{ type: 'navigate', path: '/trader/products', label: 'Manage Products' }],
        mode: 'direct',
      };
    }
    return {
      response: `Updated **${matched.name}** stock to **${newQty} ${matched.unit || 'units'}**.`,
      actions: [
        { type: 'products_changed' },
        { type: 'navigate', path: '/trader/products', label: 'View Products' },
      ],
      suggestions: ['Analyze my stock', 'My sales analytics'],
      mode: 'direct',
    };
  }

  // ── 9. Trader Stock & Inventory Analysis ──────────────────────────────────
  if (/(stock|inventory|low stock|out of stock)/i.test(lower)) {
    if (isGuest) return loginReminder('analyze your stall inventory');
    if (effectiveRole === 'trader' || effectiveRole === 'admin') {
      const pRes = await apiFetch(baseUrl, '/products', token);
      const products = pRes.ok ? unwrapArray(await pRes.json().catch(() => null)) : [];
      const out = products.filter((p) => p.stock_status === 'out_of_stock' || Number(p.stock_quantity) === 0);
      const low = products.filter((p) => p.stock_status === 'low' || (Number(p.stock_quantity) > 0 && Number(p.stock_quantity) <= 5));
      return {
        response: [
          `### Inventory Health (${products.length} items)`,
          `- **In stock:** ${products.length - out.length - low.length}`,
          `- **Low stock (≤5):** ${low.length}${low.length ? ` — ${low.map((p) => `${p.name} (${p.stock_quantity})`).join(', ')}` : ''}`,
          `- **Out of stock:** ${out.length}${out.length ? ` — ${out.map((p) => p.name).join(', ')}` : ''}`,
        ].join('\n'),
        actions: [{ type: 'navigate', path: effectiveRole === 'trader' ? '/trader/products' : '/admin/markets', label: 'Manage Inventory' }],
        suggestions: ['My sales analytics', 'Write a description for tomatoes', 'Trending items'],
        mode: 'direct',
      };
    }
  }

  // ── 10. Rider / Delivery Assistant ────────────────────────────────────────
  if (/(delivery job|job board|my earning|rider earning|my deliver)/i.test(lower)) {
    if (isGuest) return loginReminder('view delivery jobs and rider earnings');
    if (effectiveRole !== 'delivery' && effectiveRole !== 'admin') {
      return {
        response: 'Delivery job boards and rider earnings are for approved delivery riders. You can still check **delivery fees** anytime!',
        actions: [],
        suggestions: ['Delivery fees', 'Traders within 5 km'],
        mode: 'direct',
      };
    }
    const [jobsRes, statsRes] = await Promise.all([
      apiFetch(baseUrl, '/delivery/orders', token),
      apiFetch(baseUrl, '/delivery/stats', token),
    ]);
    const jobs = jobsRes.ok ? unwrapArray(await jobsRes.json().catch(() => null)) : [];
    const stats = statsRes.ok ? (await statsRes.json().catch(() => null))?.data : null;
    const balance = stats?.profile?.earnings_balance ?? stats?.total_earnings ?? 0;
    const todayEarnings = stats?.today_earnings ?? 0;
    const completed = stats?.completed_deliveries ?? 0;
    return {
      response: [
        `### Rider Snapshot`,
        `- **Ready jobs on board:** ${jobs.length}`,
        ...(jobs.slice(0, 4).map((j: any) => `  - ${j.delivery_mtaa || 'Local area'} · ${j.delivery_mode} · Fee **${formatMoney(j.delivery_fee)}**`)),
        `- **Earnings balance:** ${formatMoney(balance)} (Today: ${formatMoney(todayEarnings)} · Completed: ${completed})`,
      ].join('\n'),
      actions: [{ type: 'navigate', path: '/delivery/dashboard', label: 'Open Rider Board' }],
      suggestions: ['Delivery fees', 'Markets overview'],
      mode: 'direct',
    };
  }

  // ── 11. Admin Operations (Defaulters / Complaints) ────────────────────────
  if (/(defaulter|delinquent|unpaid fee|fee owe)/i.test(lower)) {
    if (isGuest) return loginReminder('view market fee defaulters');
    if (effectiveRole !== 'admin') {
      return {
        response: 'Market fee defaulter records are restricted to **county admins**.',
        actions: [],
        suggestions: ['My sales analytics', 'Delivery fees'],
        mode: 'direct',
      };
    }
    const dRes = await apiFetch(baseUrl, '/admin/fees/delinquents', token);
    const list = dRes.ok ? unwrapArray(await dRes.json().catch(() => null)) : [];
    return {
      response: list.length
        ? [
            `### Delinquent Market Fees (${list.length})`,
            ...list.slice(0, 8).map((d: any) => `- **${d.business_name || d.trader?.business_name || 'Trader'}** — ${formatMoney(d.debt ?? d.amount ?? d.balance ?? 0)} (${d.unpaid_count ? `${d.unpaid_count} unpaid` : (d.period || 'Unpaid')})`),
          ].join('\n')
        : 'Great news — there are no delinquent market fee records right now.',
      actions: [{ type: 'navigate', path: '/admin/fees', label: 'View Market Fees' }],
      suggestions: ['Market health analytics', 'Open complaints'],
      mode: 'direct',
    };
  }

  if (/(complaint|dispute|issue)/i.test(lower)) {
    if (isGuest) return loginReminder('view or submit complaints');
    const cRes = await apiFetch(baseUrl, '/complaints?status=open', token);
    const list = cRes.ok ? unwrapArray(await cRes.json().catch(() => null)) : [];
    return {
      response: list.length
        ? [
            `### Open Complaints (${list.length})`,
            ...list.slice(0, 5).map((c: any) => `- **${c.subject}** (${c.category}) — ${c.description}`),
          ].join('\n')
        : 'There are no open complaints right now.',
      actions: [{ type: 'navigate', path: effectiveRole === 'admin' ? '/admin/complaints' : '/complaints', label: 'View Complaints' }],
      suggestions: effectiveRole === 'admin' ? ['Market health analytics', 'Fee defaulters'] : ['My reservations'],
      mode: 'direct',
    };
  }

  // ── 12. Analytics (Role-Adaptive: Admin, Trader, Resident, Guest) ─────────
  if (/(analytic|stats|revenue|sales|insight|report|performance|health|summary|earnings)/i.test(lower)) {
    if (isGuest) {
      return {
        response: [
          `Here is the **public marketplace overview**. Log in for personal, trader, or admin revenue analytics!`,
          ``,
          `Tap **Log In** below to unlock your full dashboard insights.`,
        ].join('\n'),
        actions: [{ type: 'login_required', reason: 'view personalized sales and revenue analytics', redirect: '/login' }],
        suggestions: ['Trending items', 'Browse markets', 'Traders within 5 km'],
        mode: 'direct',
      };
    }

    if (effectiveRole === 'admin') {
      const [statsRes, trendsRes] = await Promise.all([
        apiFetch(baseUrl, '/admin/stats', token),
        apiFetch(baseUrl, '/admin/analytics', token),
      ]);
      const st = statsRes.ok ? (await statsRes.json().catch(() => null))?.data : null;
      const an = trendsRes.ok ? (await trendsRes.json().catch(() => null))?.data : null;
      const totalMarkets = st?.total_markets ?? st?.markets?.total ?? null;
      const occupiedStalls = st?.occupied_stalls ?? st?.stalls?.occupied ?? 0;
      const totalStalls = st?.total_stalls ?? st?.stalls?.total ?? 0;
      const occupancyRate = st?.occupancy_rate ?? st?.stalls?.occupancy_rate ?? 0;
      const verifiedTraders = st?.verified_traders ?? st?.traders?.total ?? 0;
      const pendingTraders = st?.pending_traders ?? st?.traders?.pending ?? 0;
      const totalTraders = st?.total_traders ?? (verifiedTraders + pendingTraders);
      const totalRevenue = st?.total_revenue ?? st?.revenue?.total ?? 0;
      const monthlyFees = st?.monthly_fees_collected ?? st?.revenue?.this_month ?? 0;
      const openComplaints = st?.open_complaints ?? st?.complaints?.pending ?? 0;
      const pendingRiders = st?.delivery?.pending ?? null;
      const growth = an?.growth ?? st?.revenue?.percentage ?? 0;
      return {
        response: [
          `### Admin Market Health & Analytics`,
          `- ${totalMarkets !== null ? `**Markets:** ${totalMarkets} active · ` : ''}**Stalls:** ${occupiedStalls}/${totalStalls} occupied (${occupancyRate}%)`,
          `- **Traders:** ${totalTraders} registered (${verifiedTraders} verified, ${pendingTraders} pending)`,
          `- **Total Revenue:** ${formatMoney(totalRevenue)} · **Growth:** ${growth}%`,
          `- **Monthly Fees Collected:** ${formatMoney(monthlyFees)}`,
          `- **Open Complaints:** ${openComplaints}${pendingRiders !== null ? ` · **Pending Riders:** ${pendingRiders}` : ''}`,
        ].join('\n'),
        actions: [
          { type: 'navigate', path: '/admin/dashboard', label: 'Admin Dashboard' },
          { type: 'navigate', path: '/admin/delivery-settings', label: 'Delivery Settings' },
        ],
        suggestions: ['Fee defaulters', 'Open complaints', 'Delivery fees'],
        mode: 'direct',
      };
    }

    if (effectiveRole === 'trader') {
      const [statsRes, trendsRes] = await Promise.all([
        apiFetch(baseUrl, '/trader/stats', token),
        apiFetch(baseUrl, '/trader/analytics/revenue', token),
      ]);
      const st = statsRes.ok ? (await statsRes.json().catch(() => null))?.data : null;
      const tr = trendsRes.ok ? (await trendsRes.json().catch(() => null))?.data?.summary : null;
      return {
        response: [
          `### Your Trader Analytics`,
          `- **Total Revenue:** ${formatMoney(st?.total_revenue ?? 0)} (${st?.growth || '+0%'})`,
          `- **Pending Reservations:** ${st?.pending_reservations ?? 0} · **Completed:** ${st?.completed_reservations ?? 0}`,
          `- **Inventory Alerts:** ${st?.low_stock_items ?? 0} low stock · ${st?.out_of_stock_items ?? 0} out of stock`,
          `- **Profile Views:** ${st?.profile_views ?? 0}`,
          ...(tr ? [`- **7-Day Peak:** ${formatMoney(tr.peak_revenue)} · **Daily Avg:** ${formatMoney(tr.average_daily)}`] : []),
        ].join('\n'),
        actions: [{ type: 'navigate', path: '/trader/analytics', label: 'Open Analytics' }],
        suggestions: ['Analyze my stock', 'Write a description for mangoes', 'Trending items'],
        mode: 'direct',
      };
    }

    // Resident spending summary
    const rRes = await apiFetch(baseUrl, '/reservations', token);
    const list = rRes.ok ? unwrapArray(await rRes.json().catch(() => null)) : [];
    const totalSpent = list.filter((r) => ['paid', 'ready', 'completed'].includes(r.status)).reduce((s, r) => s + Number(r.total_amount || 0), 0);
    return {
      response: [
        `### Your Shopping Analytics`,
        `- **Total Orders:** ${list.length}`,
        `- **Pending Payment:** ${list.filter((r) => r.status === 'pending').length}`,
        `- **Completed / Active Spend:** ${formatMoney(totalSpent)}`,
      ].join('\n'),
      actions: [{ type: 'navigate', path: '/reservations', label: 'My Orders' }],
      suggestions: ['Trending items', 'Traders within 5 km', 'Delivery fees'],
      mode: 'direct',
    };
  }

  // ── 13. Trending Items ────────────────────────────────────────────────────
  if (/(trend|popular|best.?sell|top product|hot item)/i.test(lower)) {
    const trRes = await apiFetch(baseUrl, '/ai/trends', null);
    const trData = trRes.ok ? (await trRes.json().catch(() => null))?.data : null;
    const topProducts: any[] = trData?.top_products ?? [];
    if (topProducts.length) {
      return {
        response: [
          `### Trending Items on Soko Mtaa`,
          ...topProducts.map((p, idx) => `${idx + 1}. **${p.name}** — ${formatMoney(p.price)}/${p.unit} (${p.total_reservations} orders)`),
        ].join('\n'),
        actions: [],
        suggestions: [`Reserve 1 ${topProducts[0].name}`, `Add ${topProducts[0].name} to cart`, 'Traders within 5 km'],
        mode: 'direct',
      };
    }
  }

  // ── 14. Community Notices ─────────────────────────────────────────────────
  if (/(notice|announcement|news|alert|update|event)/i.test(lower)) {
    const nRes = await apiFetch(baseUrl, '/notices', null);
    const notices = nRes.ok ? unwrapArray(await nRes.json().catch(() => null)) : [];
    return {
      response: notices.length
        ? [
            `### Community Notice Board`,
            ...notices.slice(0, 4).map((n) => `- **${n.title}** (${n.type}) — ${n.content}`),
          ].join('\n')
        : 'There are no active notices right now.',
      actions: [],
      suggestions: ['Browse markets', 'Traders within 5 km'],
      mode: 'direct',
    };
  }

  // ── 15. Markets / Nearby Traders (5 km, active vs closed) ─────────────────
  if (/(market|soko|near|5\s*km|5km|karibu|who is open|open trader|closed trader|trader|shop|stall|map|featured|best rated|top trader)/i.test(lower)) {
    const radiusMatch = lower.match(/(\d{1,2})\s*km/);
    const radius = radiusMatch ? Math.min(50, Math.max(1, Number(radiusMatch[1]))) : 5;
    const res = await apiFetch(baseUrl, `/map/nearby?lat=${lat}&lng=${lng}&radius=${radius}`, null);
    const data = res.ok ? (await res.json().catch(() => null))?.data : null;
    const markets: any[] = data?.markets ?? [];
    const traders: any[] = data?.traders ?? [];

    const wantsMarketsOnly = /\bmarkets?\b|\bsoko\b/i.test(lower) && !/trader|near|open|closed|5\s*km/i.test(lower);
    if (wantsMarketsOnly && markets.length) {
      return {
        response: [
          `### Active Markets (${radius} km)`,
          ...markets.map(
            (m) => `- **${m.name}** (${m.location}) · ${m.occupied_stalls_count ?? m.active_stalls_count ?? 0} stalls occupied${m.distance_km !== undefined ? ` · ${formatDistance(m.distance_km)}` : ''}`
          ),
        ].join('\n'),
        actions: [{ type: 'navigate', path: '/map', label: 'Open 5 km Map' }],
        suggestions: ['Traders within 5 km', 'Trending items', 'Delivery fees'],
        mode: 'direct',
      };
    }

    const activeTraders = traders.filter((t) => Boolean(t.is_currently_open ?? t.is_open));
    const closedTraders = traders.filter((t) => !Boolean(t.is_currently_open ?? t.is_open));
    const locLabel = userLocation ? 'your location' : 'Nairobi CBD (enable GPS for exact distance)';

    return {
      response: [
        `### Traders Within ${radius} km of ${locLabel}`,
        `**${activeTraders.length} Active (Open)** · **${closedTraders.length} Inactive (Closed)**`,
        ``,
        ...traders.slice(0, 8).map((t) => {
          const isOpen = Boolean(t.is_currently_open ?? t.is_open);
          const type = t.stall_type === 'independent' ? 'Independent' : `${t.market?.name || 'Market'}`;
          return `- **${t.business_name}** — ${isOpen ? 'Active · Open' : 'Inactive · Closed'} · ${type}${t.distance_km !== undefined ? ` · ${formatDistance(t.distance_km)}` : ''} · ★ ${t.average_rating ?? 'New'}`;
        }),
      ].join('\n'),
      actions: [{ type: 'navigate', path: '/map', label: 'Open 5 km Map' }],
      suggestions: ['Find sukuma wiki', 'Browse markets', 'Delivery fees'],
      mode: 'direct',
    };
  }

  // ── 16. Product Search (English + Swahili) ────────────────────────────────
  const products = await loadProducts();
  const qTerm = extractCleanProductTerm(lastMsg);
  const directMatch = matchProductInList(products, lastMsg);
  if (directMatch || (qTerm && qTerm.length >= 3)) {
    const matched = products.filter((p) => {
      if (!qTerm) return directMatch && p.id === directMatch.id;
      const hay = `${p.name || ''} ${p.name_sw || ''} ${p.category?.name || ''} ${p.description || ''}`.toLowerCase();
      return qTerm.split(' ').some((w) => w.length >= 3 && hay.includes(w));
    });
    const list = matched.length ? matched : (directMatch ? [directMatch] : []);
    if (list.length) {
      return {
        response: [
          `### Matching Products (${list.length})`,
          ...list.slice(0, 6).map(
            (p) => `- **${p.name}**${p.name_sw ? ` (${p.name_sw})` : ''} — **${formatMoney(p.active_price ?? p.price)}/${p.unit}** · ${p.stock_status} · *${p.trader?.business_name || 'Local Trader'}*`
          ),
          ``,
          `Want me to add one to your cart or reserve it now?`,
        ].join('\n'),
        actions: [],
        suggestions: [
          `Add 1 ${list[0].name} to cart`,
          `Reserve 1 ${list[0].name}`,
          'Delivery fees',
        ],
        mode: 'direct',
      };
    }
  }

  // ── 17. Smart Role-Aware Welcome / Help ───────────────────────────────────
  const roleLabel = isGuest
    ? 'Guest'
    : effectiveRole.charAt(0).toUpperCase() + effectiveRole.slice(1);
  return {
    response: [
      `### Habari! I am **Soko AI** (${roleLabel})`,
      `I can help you using **live marketplace data**:`,
      `- Explore **markets** & **all traders within 5 km** (active vs closed)`,
      `- Search products, check **delivery fees**, **add to cart**, **reserve**, and **check out with M-Pesa**`,
      `- View **sales & stock analytics** and write **product descriptions** for traders`,
      `- Monitor **admin market health**, **fee defaulters**, and **complaints**`,
    ].join('\n'),
    actions: [{ type: 'navigate', path: '/map', label: 'Explore 5 km Map' }],
    suggestions: isGuest
      ? ['Traders within 5 km', 'Trending items', 'Delivery fees', 'Reserve tomatoes']
      : effectiveRole === 'trader'
        ? ['My sales analytics', 'Analyze my stock', 'Write a description for fresh mangoes']
        : effectiveRole === 'admin'
          ? ['Market health analytics', 'Fee defaulters', 'Open complaints']
          : effectiveRole === 'delivery'
            ? ['Show delivery jobs', 'My rider earnings', 'Delivery fees']
            : ['Traders within 5 km', 'Find sukuma wiki', 'Trending items', 'My reservations'],
    mode: 'direct',
  };
}

// ── Main POST Handler ─────────────────────────────────────────────────────────
export async function POST(req: Request) {
  try {
    if (!checkChatRateLimit(req)) {
      return Response.json(
        { error: 'Too many requests. Please wait a moment and try again.' },
        { status: 429 }
      );
    }

    const rawBody = await req.json().catch(() => null);
    if (!rawBody || typeof rawBody !== 'object') {
      return Response.json({ error: 'Invalid request body.' }, { status: 400 });
    }

    const rawMessages: unknown[] = Array.isArray((rawBody as any).messages) ? (rawBody as any).messages : [];
    if (rawMessages.length > MAX_MESSAGES) {
      return Response.json(
        { error: `Too many messages in conversation (max ${MAX_MESSAGES}).` },
        { status: 400 }
      );
    }
    const messages: IncomingMessage[] = rawMessages
      .filter((m: any) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map((m: any) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content.slice(0, MAX_MESSAGE_LENGTH),
      }));

    if (messages.length === 0) {
      return Response.json({ error: 'At least one message is required.' }, { status: 400 });
    }

    const authHeader = req.headers.get('authorization') || '';
    const headerTokenMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    const headerToken = headerTokenMatch?.[1]?.trim() || '';
    const bodyToken = typeof (rawBody as any).token === 'string' ? (rawBody as any).token.trim() : '';
    const rawToken = headerToken || bodyToken;
    const token: string | null = rawToken.length > 0 && rawToken.length <= 2048 ? rawToken : null;
    const browserLocation = sanitizeCoordinates((rawBody as any).location);
    const rawCart: unknown[] = Array.isArray((rawBody as any).cartItems) ? (rawBody as any).cartItems : [];
    if (rawCart.length > MAX_CART_ITEMS) {
      return Response.json({ error: `Cart exceeds maximum item count (${MAX_CART_ITEMS}).` }, { status: 400 });
    }
    const cartItems: IncomingCartItem[] = rawCart
      .filter((i: any) => i && Number.isFinite(Number(i.id)) && Number(i.id) > 0)
      .map((i: any) => ({
        id: Number(i.id),
        name: typeof i.name === 'string' ? i.name.slice(0, 120) : undefined,
        price: Number.isFinite(Number(i.price)) ? Number(i.price) : undefined,
        active_price: Number.isFinite(Number(i.active_price)) ? Number(i.active_price) : undefined,
        unit: typeof i.unit === 'string' ? i.unit.slice(0, 40) : undefined,
        quantity: Number.isFinite(Number(i.quantity)) ? Math.min(1000, Math.max(1, Number(i.quantity))) : undefined,
        cartQuantity: Number.isFinite(Number(i.cartQuantity)) ? Math.min(1000, Math.max(1, Number(i.cartQuantity))) : undefined,
      }));

    const apiUrl = resolveApiBase(req);

    // Derive authenticated role & phone strictly from the server (/auth/me, then /profile) — never trust client-supplied role
    let verifiedToken: string | null = token;
    let role: string = 'guest';
    let verifiedPhone: string | null = null;
    if (verifiedToken) {
      let resolved = false;
      let saw401 = false;
      for (const endpoint of ['/auth/me', '/profile']) {
        try {
          const meRes = await apiFetch(apiUrl, endpoint, verifiedToken);
          if (meRes.ok) {
            const meJson = await meRes.json().catch(() => null);
            const meUser = meJson?.data?.user ?? meJson?.data ?? meJson;
            const serverRole = String(meUser?.role ?? '').trim().toLowerCase();
            role = ['resident', 'trader', 'delivery', 'admin'].includes(serverRole) ? serverRole : 'resident';
            if (meUser?.phone) {
              verifiedPhone = extractPhone(String(meUser.phone)) || String(meUser.phone).trim();
            }
            resolved = true;
            break;
          }
          if (meRes.status === 401) {
            saw401 = true;
          } else {
            console.warn(`[chat] Auth lookup ${endpoint} returned status ${meRes.status}`);
          }
        } catch (err) {
          console.warn(`[chat] Auth lookup ${endpoint} failed:`, err instanceof Error ? err.message : 'network error');
        }
      }
      if (!resolved) {
        if (saw401) {
          console.warn('[chat] Token rejected with 401 by auth endpoints; treating request as guest');
          verifiedToken = null;
          role = 'guest';
        } else {
          role = 'resident';
        }
      }
    }

    const internalSecret = process.env.INTERNAL_API_SECRET || '';
    const externalConfigured = Boolean(
      process.env.API_URL &&
      internalSecret &&
      !(process.env.NODE_ENV === 'production' && (process.env.API_URL.includes('127.0.0.1') || process.env.API_URL.includes('localhost')))
    );

    // Try external LLM config when configured; otherwise use the live Direct Data Agent
    let aiConfig: any = null;
    if (externalConfigured) {
      try {
        const configRes = await fetch(`${apiUrl}/internal/ai-config`, {
          method: 'GET',
          headers: { 'X-Internal-Secret': internalSecret, Accept: 'application/json' },
          cache: 'no-store',
        });
        if (configRes.ok) {
          const parsed = await configRes.json();
          aiConfig = parsed.data ?? parsed;
        }
      } catch {
        console.warn('[chat] External AI config unavailable, falling back to direct agent');
      }
    }

    let model: any = null;
    if (aiConfig) {
      if (aiConfig.provider === 'openai' && aiConfig.openai_api_key) {
        const openai = createOpenAI({ apiKey: aiConfig.openai_api_key });
        const openaiModel =
          !aiConfig.model || aiConfig.model.includes('llama') || aiConfig.model.includes('mixtral')
            ? 'gpt-4o-mini'
            : aiConfig.model;
        model = openai.chat(openaiModel);
      } else if (aiConfig.groq_api_key) {
        const groq = createGroq({ apiKey: aiConfig.groq_api_key });
        const groqModel =
          !aiConfig.model || aiConfig.model.includes('gpt')
            ? 'llama-3.3-70b-versatile'
            : aiConfig.model;
        model = groq(groqModel);
      }
    }

    // Fallback to live Direct Data Agent whenever no external LLM key is active
    if (!model) {
      const reply = await runDirectAgent({
        baseUrl: apiUrl,
        messages,
        token: verifiedToken,
        role,
        phone: verifiedPhone,
        userLocation: browserLocation,
        cartItems,
      });
      return Response.json(reply);
    }

    // ── Full LLM Agent with live Tool Calling ─────────────────────────────────
    let userLocation = browserLocation;
    if (!userLocation && verifiedToken) {
      try {
        const path = role === 'trader' ? '/trader/me' : '/profile';
        const pRes = await apiFetch(apiUrl, path, verifiedToken);
        if (pRes.ok) {
          const pData = await pRes.json();
          const u = pData.data ?? pData;
          const pLat = role === 'trader' ? u.latitude : u.default_delivery_latitude;
          const pLng = role === 'trader' ? u.longitude : u.default_delivery_longitude;
          if (pLat && pLng) userLocation = { lat: Number(pLat), lng: Number(pLng) };
        }
      } catch {
        // ignore profile location failure
      }
    }

    let pendingReservations = '';
    if (verifiedToken && role !== 'trader' && role !== 'admin') {
      try {
        const res = await apiFetch(apiUrl, '/reservations?status=pending', verifiedToken);
        if (res.ok) {
          const rows = unwrapArray(await res.json());
          if (rows.length) {
            pendingReservations = rows
              .slice(0, 5)
              .map(
                (r: any) =>
                  `- reservation_id=${r.id} | code=${r.reservation_code} | item=${r.product?.name ?? 'item'} | qty=${r.quantity} | total=KSh ${r.total_amount}`
              )
              .join('\n');
          }
        }
      } catch {
        // ignore
      }
    }

    const systemInstruction = `You are Soko AI, the intelligent assistant for Soko Mtaa — a Kenyan neighbourhood digital marketplace.
You can perform everything the user can do using real database tools: explore markets & all registered traders within 5 km (showing active vs closed), search products, check live delivery fee bands & quotes, manage cart, reserve, check out, trigger M-Pesa STK Push, track orders, generate trader product descriptions, and provide live analytics for residents, traders, riders, and admins.

AUTH STATUS:
- ${verifiedToken ? `AUTHENTICATED (role=${role}). The user IS logged in — NEVER tell them to log in unless a tool explicitly returns requires_login: true.` : 'GUEST (NOT logged in). If the user requests cart, reservation, checkout, payment, orders, or private analytics, call the tool or remind them clearly to log in first and proceed.'}

USER ROLE: ${role || (verifiedToken ? 'resident' : 'guest')}
LOCATION: ${userLocation ? `lat=${userLocation.lat.toFixed(5)}, lng=${userLocation.lng.toFixed(5)}` : 'unavailable (default to Nairobi CBD for 5 km map previews)'}
CART ITEMS: ${cartItems.length ? cartItems.map((i) => `${i.name || i.id} x${i.quantity}`).join(', ') : 'Empty'}

PAYMENT FLOW:
- When calling checkout_cart, immediately send the M-Pesa STK Push (the tool uses the user's profile phone or any phone_number they provided) and tell the user to check their phone and **enter their M-Pesa PIN now** to complete the order.
- Reuse pending reservation_id if already listed below. Never duplicate a pending reservation.
- For a standalone pending reservation without a phone number on file, ask for their M-Pesa phone number BEFORE calling trigger_mpesa_payment.

PENDING RESERVATIONS:
${pendingReservations || '- None'}

RULES:
- Never invent prices, fees, ratings, or analytics — always call tools and quote real returned data.
- Default to English unless the user writes in Swahili.
- Keep responses concise, structured, and actionable.`;

    const historyPrompt = messages
      .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
      .join('\n');

    const tools = {
      get_markets: tool({
        description: 'List active markets with stall counts and optional distance from user.',
        inputSchema: jsonSchema<Record<string, never>>({ type: 'object', properties: {}, required: [] }),
        execute: async () => {
          const lat = userLocation?.lat ?? DEFAULT_LAT;
          const lng = userLocation?.lng ?? DEFAULT_LNG;
          const res = await apiFetch(apiUrl, `/map/nearby?lat=${lat}&lng=${lng}&radius=50`, null);
          if (!res.ok) return { error: 'Failed to load markets.' };
          const d = (await res.json())?.data;
          return { markets: d?.markets ?? [] };
        },
      }),
      find_nearby_traders: tool({
        description: 'Find all registered traders (managed & independent) within a radius (default 5 km), showing active/open vs closed status.',
        inputSchema: jsonSchema<{ radius_km: number }>({
          type: 'object',
          properties: { radius_km: { type: 'number', description: 'Radius in km, default 5.' } },
          required: ['radius_km'],
        }),
        execute: async ({ radius_km }) => {
          const lat = userLocation?.lat ?? DEFAULT_LAT;
          const lng = userLocation?.lng ?? DEFAULT_LNG;
          const res = await apiFetch(apiUrl, `/map/nearby?lat=${lat}&lng=${lng}&radius=${radius_km || 5}`, null);
          if (!res.ok) return { error: 'Failed to fetch nearby traders.' };
          const d = (await res.json())?.data;
          return {
            radius_km: d?.radius_km ?? radius_km,
            active_traders_count: d?.active_traders_count,
            inactive_traders_count: d?.inactive_traders_count,
            traders: d?.traders ?? [],
          };
        },
      }),
      get_delivery_bands: tool({
        description: 'Get live admin-configured delivery fee bands and max delivery distance from the database.',
        inputSchema: jsonSchema<Record<string, never>>({ type: 'object', properties: {}, required: [] }),
        execute: async () => {
          const res = await apiFetch(apiUrl, '/delivery/bands', null).catch(() => null);
          if (!res || !res.ok) {
            return { error: `Failed to load delivery bands from database (status ${res?.status ?? 'network_error'}).` };
          }
          const json = await res.json().catch(() => null);
          return json?.data ?? json ?? {};
        },
      }),
      get_trends: tool({
        description: 'Get top trending marketplace products based on real reservations.',
        inputSchema: jsonSchema<Record<string, never>>({ type: 'object', properties: {}, required: [] }),
        execute: async () => {
          const res = await apiFetch(apiUrl, '/ai/trends', null);
          if (!res.ok) return { error: 'Failed to load trends.' };
          return (await res.json())?.data ?? {};
        },
      }),
      search_products: tool({
        description: 'Search marketplace products by keyword in English or Swahili.',
        inputSchema: jsonSchema<{ query: string }>({
          type: 'object',
          properties: { query: { type: 'string' } },
          required: ['query'],
        }),
        execute: async ({ query }) => {
          const res = await apiFetch(apiUrl, `/search?q=${encodeURIComponent(query)}`, null);
          if (!res.ok) return { error: 'Search failed.' };
          const d = (await res.json())?.data;
          return { products: d?.products ?? [] };
        },
      }),
      add_to_cart: tool({
        description: 'Add a product to the authenticated resident shopping cart.',
        inputSchema: jsonSchema<{ product_id: number; quantity: number }>({
          type: 'object',
          properties: { product_id: { type: 'number' }, quantity: { type: 'number' } },
          required: ['product_id', 'quantity'],
        }),
        execute: async ({ product_id, quantity }) => {
          if (!verifiedToken) return { requires_login: true, reason: 'add items to your cart' };
          const res = await apiFetch(apiUrl, `/products/${product_id}/public`, verifiedToken);
          const data = await res.json().catch(() => null);
          if (!res.ok || !data?.data) return { error: 'Product not found.' };
          return { success: true, product: data.data, quantity: Math.max(1, quantity) };
        },
      }),
      create_reservation: tool({
        description: 'Create a reservation for an item. Requires login.',
        inputSchema: jsonSchema<{ product_id: number; quantity: number; notes: string }>({
          type: 'object',
          properties: { product_id: { type: 'number' }, quantity: { type: 'number' }, notes: { type: 'string' } },
          required: ['product_id', 'quantity', 'notes'],
        }),
        execute: async ({ product_id, quantity, notes }) => {
          if (!verifiedToken) return { requires_login: true, reason: 'create a reservation' };
          const res = await apiFetch(apiUrl, '/reservations', verifiedToken, {
            method: 'POST',
            body: JSON.stringify({ product_id, quantity, notes }),
          });
          const data = await res.json().catch(() => null);
          if (!res.ok) return { error: data?.message ?? 'Reservation failed.' };
          const r = data?.data ?? data;
          return { success: true, reservation_id: r.id, reservation_code: r.reservation_code, total_amount: r.total_amount };
        },
      }),
      checkout_cart: tool({
        description: 'Check out all items currently in the user browser cart as stall pickup reservations and immediately send an M-Pesa STK Push using the provided phone_number or the user profile phone.',
        inputSchema: jsonSchema<{ phone_number?: string }>({
          type: 'object',
          properties: { phone_number: { type: 'string' } },
          required: [],
        }),
        execute: async ({ phone_number }) => {
          if (!verifiedToken) return { requires_login: true, reason: 'check out your cart' };
          if (!cartItems.length) return { error: 'Cart is empty.' };
          const res = await apiFetch(apiUrl, '/reservations/bulk', verifiedToken, {
            method: 'POST',
            body: JSON.stringify({
              items: cartItems.map((i) => ({ product_id: i.id, quantity: Math.max(1, Number(i.quantity ?? i.cartQuantity ?? 1)) })),
              delivery_option: false,
              delivery_mode: 'pickup',
            }),
          });
          const data = await res.json().catch(() => null);
          if (!res.ok) return { error: data?.message ?? 'Checkout failed.' };
          const created = unwrapArray(data);
          const createdIds = created.map((r) => Number(r.id)).filter((id) => Number.isFinite(id) && id > 0);
          const total = created.reduce((s, r) => s + Number(r.total_amount || 0), 0);

          let stkPhone = phone_number ? (extractPhone(phone_number) || phone_number.trim()) : null;
          if (!stkPhone) {
            try {
              const pRes = await apiFetch(apiUrl, '/profile', verifiedToken);
              if (pRes.ok) {
                const pJson = await pRes.json().catch(() => null);
                const pUser = pJson?.data ?? pJson;
                if (pUser?.phone) stkPhone = extractPhone(String(pUser.phone)) || String(pUser.phone).trim();
              }
            } catch {
              // ignore profile phone lookup error
            }
          }

          let paymentInitiated = false;
          let stkError: string | undefined;
          let checkoutRequestId: string | undefined;
          if (stkPhone && createdIds.length > 0) {
            const stkRes = await apiFetch(apiUrl, '/payments/mpesa/stkpush', verifiedToken, {
              method: 'POST',
              body: JSON.stringify({ phone_number: stkPhone, type: 'reservation', target_ids: createdIds }),
            });
            const stkJson = await stkRes.json().catch(() => null);
            if (stkRes.ok) {
              paymentInitiated = true;
              checkoutRequestId = stkJson?.data?.checkout_request_id;
            } else {
              stkError = stkJson?.message ?? 'Could not initiate M-Pesa STK Push.';
            }
          }

          return {
            success: true,
            reservations: created,
            reservation_id: created[0]?.id,
            reservation_code: created[0]?.reservation_code,
            total_amount: total,
            phone_number: stkPhone,
            payment_initiated: paymentInitiated,
            checkout_request_id: checkoutRequestId,
            stk_error: stkError,
          };
        },
      }),
      trigger_mpesa_payment: tool({
        description: 'Initiate M-Pesa STK Push payment for a reservation after the user provides their phone number.',
        inputSchema: jsonSchema<{ reservation_id: number; phone_number: string }>({
          type: 'object',
          properties: { reservation_id: { type: 'number' }, phone_number: { type: 'string' } },
          required: ['reservation_id', 'phone_number'],
        }),
        execute: async ({ reservation_id, phone_number }) => {
          if (!verifiedToken) return { requires_login: true, reason: 'pay via M-Pesa' };
          const res = await apiFetch(apiUrl, '/payments/mpesa/stkpush', verifiedToken, {
            method: 'POST',
            body: JSON.stringify({ phone_number, type: 'reservation', target_ids: [reservation_id] }),
          });
          const data = await res.json().catch(() => null);
          if (!res.ok) return { error: data?.message ?? 'M-Pesa payment failed.' };
          return { success: true, reservation_id, checkout_request_id: data?.data?.checkout_request_id };
        },
      }),
      track_reservation: tool({
        description: 'Fetch the logged-in user recent reservations.',
        inputSchema: jsonSchema<Record<string, never>>({ type: 'object', properties: {}, required: [] }),
        execute: async () => {
          if (!verifiedToken) return { requires_login: true, reason: 'view your reservations' };
          const res = await apiFetch(apiUrl, '/reservations', verifiedToken);
          if (!res.ok) return { error: 'Failed to load reservations.' };
          return { reservations: unwrapArray(await res.json()).slice(0, 6) };
        },
      }),
      suggest_product_description: tool({
        description: 'Generate a catchy Kenyan marketplace product description for a trader item.',
        inputSchema: jsonSchema<{ name: string; category: string }>({
          type: 'object',
          properties: { name: { type: 'string' }, category: { type: 'string' } },
          required: ['name', 'category'],
        }),
        execute: async ({ name, category }) => {
          const res = await apiFetch(apiUrl, `/ai/suggest-description?name=${encodeURIComponent(name)}&category=${encodeURIComponent(category || '')}`, verifiedToken);
          if (!res.ok) return { error: 'Could not generate description.' };
          const d = (await res.json())?.data;
          return { success: true, product_name: name, suggestion: d?.suggestion };
        },
      }),
      get_sales_insights: tool({
        description: 'Fetch trader revenue, order counts, low-stock alerts, and 7-day trends.',
        inputSchema: jsonSchema<Record<string, never>>({ type: 'object', properties: {}, required: [] }),
        execute: async () => {
          if (!verifiedToken) return { requires_login: true, reason: 'view trader sales analytics' };
          const [sRes, tRes] = await Promise.all([
            apiFetch(apiUrl, '/trader/stats', verifiedToken),
            apiFetch(apiUrl, '/trader/analytics/revenue', verifiedToken),
          ]);
          if (!sRes.ok) return { error: 'Failed to load trader analytics.' };
          return {
            stats: (await sRes.json().catch(() => null))?.data,
            trends: tRes.ok ? (await tRes.json().catch(() => null))?.data : null,
          };
        },
      }),
      analyze_stock: tool({
        description: 'Analyze trader inventory for low-stock and out-of-stock products.',
        inputSchema: jsonSchema<Record<string, never>>({ type: 'object', properties: {}, required: [] }),
        execute: async () => {
          if (!verifiedToken) return { requires_login: true, reason: 'analyze your inventory' };
          const res = await apiFetch(apiUrl, '/products', verifiedToken);
          if (!res.ok) return { error: 'Failed to load products.' };
          const products = unwrapArray(await res.json());
          return {
            total: products.length,
            out_of_stock: products.filter((p) => p.stock_status === 'out_of_stock'),
            low_stock: products.filter((p) => p.stock_status === 'low'),
          };
        },
      }),
      add_product: tool({
        description: 'Add a new product to the trader stall.',
        inputSchema: jsonSchema<{ name: string; category_id: number; price: number; stock_quantity: number; unit: string; description: string }>({
          type: 'object',
          properties: {
            name: { type: 'string' }, category_id: { type: 'number' }, price: { type: 'number' },
            stock_quantity: { type: 'number' }, unit: { type: 'string' }, description: { type: 'string' },
          },
          required: ['name', 'category_id', 'price', 'stock_quantity', 'unit', 'description'],
        }),
        execute: async (payload) => {
          if (!verifiedToken) return { requires_login: true, reason: 'add products' };
          const res = await apiFetch(apiUrl, '/products', verifiedToken, { method: 'POST', body: JSON.stringify(payload) });
          const data = await res.json().catch(() => null);
          if (!res.ok) return { error: data?.message ?? 'Failed to add product.' };
          return { success: true, product: data?.data ?? data };
        },
      }),
      update_stock: tool({
        description: 'Update stock quantity for an existing product.',
        inputSchema: jsonSchema<{ product_id: number; stock_quantity: number }>({
          type: 'object',
          properties: { product_id: { type: 'number' }, stock_quantity: { type: 'number' } },
          required: ['product_id', 'stock_quantity'],
        }),
        execute: async ({ product_id, stock_quantity }) => {
          if (!verifiedToken) return { requires_login: true, reason: 'update product stock' };
          const getRes = await apiFetch(apiUrl, `/products/${product_id}`, verifiedToken);
          if (!getRes.ok) return { error: 'Product not found.' };
          const p = (await getRes.json())?.data;
          const res = await apiFetch(apiUrl, `/products/${product_id}`, verifiedToken, {
            method: 'PUT',
            body: JSON.stringify({ name: p.name, category_id: p.category_id, price: p.price, unit: p.unit, stock_quantity }),
          });
          if (!res.ok) return { error: 'Failed to update stock.' };
          return { success: true, product_id, stock_quantity };
        },
      }),
      get_market_health: tool({
        description: 'Fetch admin market health, occupancy, revenue, and open complaints.',
        inputSchema: jsonSchema<Record<string, never>>({ type: 'object', properties: {}, required: [] }),
        execute: async () => {
          if (!verifiedToken) return { requires_login: true, reason: 'view admin market analytics' };
          const res = await apiFetch(apiUrl, '/admin/stats', verifiedToken);
          if (res.status === 401) return { requires_login: true, reason: 'refresh your session to view market health analytics' };
          if (res.status === 403) return { error: 'Admin access required.' };
          if (!res.ok) return { error: 'Unable to load market health analytics right now.' };
          return { market_health: (await res.json())?.data };
        },
      }),
      get_fee_defaulters: tool({
        description: 'Fetch delinquent market fee records (admin only).',
        inputSchema: jsonSchema<Record<string, never>>({ type: 'object', properties: {}, required: [] }),
        execute: async () => {
          if (!verifiedToken) return { requires_login: true, reason: 'view fee defaulters' };
          const res = await apiFetch(apiUrl, '/admin/fees/delinquents', verifiedToken);
          if (res.status === 401) return { requires_login: true, reason: 'refresh your session to view fee defaulters' };
          if (res.status === 403) return { error: 'Admin access required.' };
          if (!res.ok) return { error: 'Unable to load fee defaulters right now.' };
          return { defaulters: unwrapArray(await res.json()).slice(0, 10) };
        },
      }),
      summarize_complaints: tool({
        description: 'Fetch open complaints to summarize.',
        inputSchema: jsonSchema<Record<string, never>>({ type: 'object', properties: {}, required: [] }),
        execute: async () => {
          if (!verifiedToken) return { requires_login: true, reason: 'view complaints' };
          const res = await apiFetch(apiUrl, '/complaints?status=open', verifiedToken);
          if (!res.ok) return { error: 'Failed to load complaints.' };
          return { complaints: unwrapArray(await res.json()).slice(0, 6) };
        },
      }),
    };

    const result = await generateText({
      model,
      system: systemInstruction,
      prompt: historyPrompt,
      tools,
      stopWhen: stepCountIs(6),
    });

    return Response.json({
      response: result.text,
      actions: collectActions(result.steps),
      mode: 'llm',
    });
  } catch (error: unknown) {
    console.error('[chat] API error:', error instanceof Error ? error.message : 'Unknown error');
    return Response.json(
      { error: 'Unable to process your request right now. Please try again.' },
      { status: 500 }
    );
  }
}
