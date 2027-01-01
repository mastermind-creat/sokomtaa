import { NextRequest, NextResponse } from 'next/server';
import {
  DeliveryDropPoint,
  DeliveryFeeAuditLog,
  DeliveryFeeBand,
  DeliveryMode,
  DeliverySettingItem,
  RiderProfile,
  canRiderAcceptJob,
  feeFromBand,
  getBandForDistance,
  getFeeVersion,
  getMaxBandKm,
  getRiderLoadLimit,
  getRiderRangeKm,
  getSettingNum,
  haversineKm,
  isNewRider,
  serializeForJobBoard,
  suggestStopOrder,
  validateBands,
} from '@/lib/deliveryEngine';
import {
  MonetizationAuditLog,
  MonetizationCampaign,
  MonetizationPlan,
  createSeedMonetizationPlans,
  getActiveProductAdIds,
  getActiveStorefrontTraderIds,
  getActiveVerifiedBadgeTraderIds,
  isCampaignLive,
  refreshExpiredCampaigns,
  validatePlanInput,
} from '@/lib/monetizationEngine';

type Role = 'resident' | 'trader' | 'admin' | 'delivery';

interface MockStore {
  users: any[];
  regions: any[];
  counties: any[];
  centers: any[];
  markets: any[];
  categories: any[];
  stalls: any[];
  traders: any[];
  products: any[];
  reservations: any[];
  reviews: any[];
  complaints: any[];
  notices: any[];
  notifications: any[];
  marketFees: any[];
  allocations: any[];
  applications: any[];
  payments: any[];
  walletTransactions: any[];
  watchlist: number[];
  settings: any[];
  searchAliases: any[];
  auditLogs: any[];
  reports: any[];
  deliveryFeeBands: DeliveryFeeBand[];
  deliverySettings: DeliverySettingItem[];
  deliveryFeeAuditLogs: DeliveryFeeAuditLog[];
  deliveryDropPoints: DeliveryDropPoint[];
  riderProfiles: RiderProfile[];
  deliveryTransactions: any[];
  monetizationPlans: MonetizationPlan[];
  monetizationCampaigns: MonetizationCampaign[];
  monetizationAuditLogs: MonetizationAuditLog[];
  maintenanceMode: boolean;
  nextId: number;
}

function nowIso(offsetMs = 0) {
  return new Date(Date.now() + offsetMs).toISOString();
}

function createInitialStore(): MockStore {
  const ts = nowIso();

  const regions = [
    { id: 1, name: 'Nairobi Region', description: 'Nairobi metropolitan markets', is_active: true, counties_count: 1, centers_count: 2, created_at: ts, updated_at: ts },
    { id: 2, name: 'Rift Valley Region', description: 'Rift Valley urban markets', is_active: true, counties_count: 1, centers_count: 1, created_at: ts, updated_at: ts },
  ];

  const counties = [
    { id: 1, region_id: 1, name: 'Nairobi', description: 'Nairobi City County', is_active: true, centers_count: 2, created_at: ts, updated_at: ts },
    { id: 2, region_id: 2, name: 'Nakuru', description: 'Nakuru County', is_active: true, centers_count: 1, created_at: ts, updated_at: ts },
  ];

  const centers = [
    { id: 1, county_id: 1, region_id: 1, name: 'Nairobi CBD', description: 'Central business district', is_active: true, markets_count: 2, created_at: ts, updated_at: ts },
    { id: 2, county_id: 1, region_id: 1, name: 'Kibera', description: 'Kibera sub-county', is_active: true, markets_count: 1, created_at: ts, updated_at: ts },
  ];

  const markets = [
    {
      id: 1,
      name: 'Wakulima Market',
      location: 'Haile Selassie Avenue, Nairobi',
      county: 'Nairobi',
      estate: 'Muthurwa',
      description: 'Wholesale and retail fresh produce hub serving central Nairobi.',
      latitude: '-1.2874',
      longitude: '36.8358',
      is_active: true,
      default_monthly_fee: 1500,
      default_daily_fee: 70,
      default_weekly_fee: 400,
      is_fee_enabled: true,
      banner_url: '/images/hero-market.png',
      icon_url: null,
      stalls_count: 12,
      occupied_stalls_count: 8,
      active_stalls_count: 10,
      traders_count: 4,
      center_id: 1,
      center: centers[0],
      region: regions[0],
    },
    {
      id: 2,
      name: 'Toi Market',
      location: 'Suna Road, Kibera',
      county: 'Nairobi',
      estate: 'Kibera',
      description: 'Community marketplace known for affordable produce, grains, and apparel.',
      latitude: '-1.3095',
      longitude: '36.7845',
      is_active: true,
      default_monthly_fee: 1200,
      default_daily_fee: 50,
      default_weekly_fee: 300,
      is_fee_enabled: true,
      banner_url: '/images/hero-market.png',
      icon_url: null,
      stalls_count: 10,
      occupied_stalls_count: 6,
      active_stalls_count: 9,
      traders_count: 3,
      center_id: 2,
      center: centers[1],
      region: regions[0],
    },
    {
      id: 3,
      name: 'Gikomba Market',
      location: 'Kamukunji Road, Nairobi',
      county: 'Nairobi',
      estate: 'Kamukunji',
      description: 'Historic Nairobi market offering dry grains, fresh groceries, and household goods.',
      latitude: '-1.2848',
      longitude: '36.8492',
      is_active: true,
      default_monthly_fee: 1400,
      default_daily_fee: 60,
      default_weekly_fee: 350,
      is_fee_enabled: true,
      banner_url: '/images/hero-market.png',
      icon_url: null,
      stalls_count: 12,
      occupied_stalls_count: 9,
      active_stalls_count: 11,
      traders_count: 3,
      center_id: 1,
      center: centers[0],
      region: regions[0],
    },
  ];

  const categories = [
    { id: 1, name: 'Vegetables', name_sw: 'Mboga', icon: 'Carrot', color: '#16A34A' },
    { id: 2, name: 'Fruits', name_sw: 'Matunda', icon: 'Apple', color: '#EA580C' },
    { id: 3, name: 'Grains & Cereals', name_sw: 'Nafaka', icon: 'Wheat', color: '#D97706' },
    { id: 4, name: 'Dairy & Eggs', name_sw: 'Maziwa na Mayai', icon: 'Milk', color: '#2563EB' },
    { id: 5, name: 'Herbs & Spices', name_sw: 'Viungo', icon: 'Leaf', color: '#059669' },
    { id: 6, name: 'Fish & Meat', name_sw: 'Samaki na Nyama', icon: 'Fish', color: '#DC2626' },
  ];

  const stalls = [
    { id: 1, market_id: 1, stall_number: 'A1', block: 'A', zone: 'A', size_sqm: 6, map_x: 40, map_y: 60, status: 'occupied', monthly_fee: 1500, daily_fee: 70, weekly_fee: 400 },
    { id: 2, market_id: 1, stall_number: 'A2', block: 'A', zone: 'A', size_sqm: 6, map_x: 40, map_y: 120, status: 'available', monthly_fee: 1500, daily_fee: 70, weekly_fee: 400 },
    { id: 3, market_id: 1, stall_number: 'B1', block: 'A', zone: 'B', size_sqm: 8, map_x: 180, map_y: 60, status: 'occupied', monthly_fee: 1500, daily_fee: 70, weekly_fee: 400 },
    { id: 4, market_id: 1, stall_number: 'B2', block: 'A', zone: 'B', size_sqm: 8, map_x: 180, map_y: 120, status: 'occupied', monthly_fee: 1500, daily_fee: 70, weekly_fee: 400 },
    { id: 5, market_id: 1, stall_number: 'C1', block: 'A', zone: 'C', size_sqm: 6, map_x: 410, map_y: 60, status: 'maintenance', monthly_fee: 1500, daily_fee: 70, weekly_fee: 400 },
    { id: 6, market_id: 2, stall_number: 'A1', block: 'A', zone: 'A', size_sqm: 6, map_x: 40, map_y: 60, status: 'occupied', monthly_fee: 1200, daily_fee: 50, weekly_fee: 300 },
    { id: 7, market_id: 3, stall_number: 'B1', block: 'A', zone: 'B', size_sqm: 8, map_x: 180, map_y: 60, status: 'occupied', monthly_fee: 1400, daily_fee: 60, weekly_fee: 350 },
    { id: 8, market_id: 3, stall_number: 'C2', block: 'A', zone: 'C', size_sqm: 6, map_x: 410, map_y: 120, status: 'available', monthly_fee: 1400, daily_fee: 60, weekly_fee: 350 },
  ];

  const users = [
    {
      id: 1,
      name: 'Amina Wanjiku',
      phone: '0712345678',
      email: 'resident@sokomtaa.co.ke',
      email_verified: true,
      role: 'resident' as Role,
      preferred_language: 'en',
      phone_verified: true,
      default_delivery_address: 'Kilimani, Nairobi',
      default_delivery_mtaa: 'Kilimani',
      default_delivery_latitude: -1.2921,
      default_delivery_longitude: 36.7856,
    },
    {
      id: 2,
      name: 'James Kamau',
      phone: '0722334455',
      email: 'trader@sokomtaa.co.ke',
      email_verified: true,
      role: 'trader' as Role,
      preferred_language: 'en',
      phone_verified: true,
    },
    {
      id: 3,
      name: 'Grace Otieno',
      phone: '0700112233',
      email: 'admin@sokomtaa.co.ke',
      email_verified: true,
      role: 'admin' as Role,
      preferred_language: 'en',
      phone_verified: true,
    },
    {
      id: 4,
      name: 'Brian Kiprop',
      phone: '0733445566',
      email: 'delivery@sokomtaa.co.ke',
      email_verified: true,
      role: 'delivery' as Role,
      preferred_language: 'en',
      phone_verified: true,
    },
    {
      id: 5,
      name: 'Samuel Mwangi',
      phone: '0711000101',
      email: 'foot.rider@sokomtaa.co.ke',
      email_verified: true,
      role: 'delivery' as Role,
      preferred_language: 'en',
      phone_verified: true,
    },
    {
      id: 6,
      name: 'Peter Omondi',
      phone: '0711000102',
      email: 'bicycle.rider@sokomtaa.co.ke',
      email_verified: true,
      role: 'delivery' as Role,
      preferred_language: 'en',
      phone_verified: true,
    },
  ];

  const traders = [
    {
      id: 1,
      user_id: 2,
      stall_id: 1,
      market_id: 1,
      business_name: 'Mali Safi Greens',
      business_name_sw: 'Mboga za Mali Safi',
      description: 'Farm-fresh kale, tomatoes, onions, and herbs delivered every morning from Kiambu.',
      mpesa_number: '0722334455',
      permit_number: 'NRB-2025-1042',
      verification_status: 'verified',
      stall_type: 'managed',
      latitude: -1.2874,
      longitude: 36.8358,
      avatar_url: null,
      banner_url: '/images/hero-market.png',
      is_open: true,
      is_currently_open: true,
      opening_time: '06:00',
      closing_time: '18:30',
      average_rating: 4.8,
      total_reviews: 42,
      profile_views: 318,
      products_count: 4,
      market: markets[0],
      stall: stalls[0],
    },
    {
      id: 2,
      user_id: 2,
      stall_id: 3,
      market_id: 1,
      business_name: 'Mkulima Fresh Fruits',
      business_name_sw: 'Matunda ya Mkulima',
      description: 'Sweet mangoes, avocados, bananas, and citrus sourced directly from Makueni farms.',
      mpesa_number: '0723445566',
      permit_number: 'NRB-2025-1109',
      verification_status: 'verified',
      stall_type: 'managed',
      latitude: -1.2869,
      longitude: 36.8364,
      avatar_url: null,
      banner_url: '/images/hero-market.png',
      is_open: true,
      is_currently_open: true,
      opening_time: '06:30',
      closing_time: '19:00',
      average_rating: 4.7,
      total_reviews: 29,
      profile_views: 245,
      products_count: 3,
      market: markets[0],
      stall: stalls[2],
    },
    {
      id: 3,
      user_id: 2,
      stall_id: 6,
      market_id: 2,
      business_name: 'Kibera Cereals & Grains',
      business_name_sw: 'Nafaka za Kibera',
      description: 'Quality dry maize, beans, green grams, rice, and freshly milled flour.',
      mpesa_number: '0724556677',
      permit_number: 'NRB-2025-1188',
      verification_status: 'verified',
      stall_type: 'managed',
      latitude: -1.3095,
      longitude: 36.7845,
      avatar_url: null,
      banner_url: '/images/hero-market.png',
      is_open: false,
      is_currently_open: false,
      opening_time: '07:00',
      closing_time: '18:00',
      average_rating: 4.6,
      total_reviews: 19,
      profile_views: 176,
      products_count: 3,
      market: markets[1],
      stall: stalls[5],
    },
    {
      id: 4,
      user_id: 2,
      stall_id: 7,
      market_id: 3,
      business_name: 'Rift Dairy & Eggs',
      business_name_sw: 'Maziwa na Mayai',
      description: 'Daily farm milk, kienyeji eggs, and mala straight from Naivasha smallholders.',
      mpesa_number: '0725667788',
      permit_number: 'NRB-2025-1203',
      verification_status: 'verified',
      stall_type: 'managed',
      latitude: -1.2848,
      longitude: 36.8492,
      avatar_url: null,
      banner_url: '/images/hero-market.png',
      is_open: true,
      is_currently_open: true,
      opening_time: '05:30',
      closing_time: '17:30',
      average_rating: 4.9,
      total_reviews: 34,
      profile_views: 289,
      products_count: 2,
      market: markets[2],
      stall: stalls[6],
    },
    {
      id: 5,
      user_id: 2,
      stall_id: null,
      market_id: 1,
      business_name: 'Mama Asha Mboga Kiosk',
      business_name_sw: 'Kibanda cha Mama Asha',
      description: 'Independent roadside fresh greens, tomatoes, potatoes, and ripe bananas in Ngara.',
      mpesa_number: '0726778899',
      permit_number: 'NRB-2025-1310',
      verification_status: 'verified',
      stall_type: 'independent',
      latitude: -1.275,
      longitude: 36.826,
      avatar_url: null,
      banner_url: '/images/hero-market.png',
      is_open: true,
      is_currently_open: true,
      opening_time: '06:00',
      closing_time: '20:00',
      average_rating: 4.8,
      total_reviews: 27,
      profile_views: 214,
      products_count: 4,
      market: markets[0],
      stall: null,
    },
    {
      id: 6,
      user_id: 2,
      stall_id: null,
      market_id: 1,
      business_name: 'South B Spices & Tea',
      business_name_sw: 'Viungo vya South B',
      description: 'Independent neighbourhood kiosk selling pilau masala, ginger, garlic, and Kenyan tea.',
      mpesa_number: '0727889900',
      permit_number: 'NRB-2025-1402',
      verification_status: 'verified',
      stall_type: 'independent',
      latitude: -1.3065,
      longitude: 36.834,
      avatar_url: null,
      banner_url: '/images/hero-market.png',
      is_open: false,
      is_currently_open: false,
      opening_time: '08:00',
      closing_time: '19:00',
      average_rating: 4.5,
      total_reviews: 12,
      profile_views: 98,
      products_count: 2,
      market: markets[0],
      stall: null,
    },
    {
      id: 7,
      user_id: 2,
      stall_id: null,
      market_id: 1,
      business_name: 'Ruaka Farm Direct',
      business_name_sw: 'Mazao ya Ruaka',
      description: 'Organic vegetables and dairy directly from Ruaka farms (outside 5 km CBD radius).',
      mpesa_number: '0728990011',
      permit_number: 'NRB-2025-1505',
      verification_status: 'verified',
      stall_type: 'independent',
      latitude: -1.209,
      longitude: 36.7805,
      avatar_url: null,
      banner_url: '/images/hero-market.png',
      is_open: true,
      is_currently_open: true,
      opening_time: '06:30',
      closing_time: '18:30',
      average_rating: 4.7,
      total_reviews: 15,
      profile_views: 132,
      products_count: 3,
      market: markets[0],
      stall: null,
    },
  ];

  (users[1] as any).trader = traders[0];

  const makeProduct = (
    id: number,
    traderIdx: number,
    catIdx: number,
    name: string,
    name_sw: string,
    price: number,
    unit: string,
    stock_quantity: number,
    opts: { discount_price?: number | null; is_boosted?: boolean; total_reservations?: number; description?: string } = {}
  ) => ({
    id,
    trader_id: traders[traderIdx].id,
    category_id: categories[catIdx].id,
    name,
    name_sw,
    description: opts.description ?? `Fresh ${name.toLowerCase()} sourced daily from trusted local farmers.`,
    price,
    discount_price: opts.discount_price ?? null,
    active_price: opts.discount_price ?? price,
    unit,
    stock_status: stock_quantity === 0 ? 'out_of_stock' : stock_quantity <= 5 ? 'low' : 'available',
    stock_quantity,
    image_url: null,
    is_active: true,
    is_boosted: opts.is_boosted ?? false,
    total_reservations: opts.total_reservations ?? 12,
    category: categories[catIdx],
    trader: traders[traderIdx],
  });

  const products = [
    makeProduct(1, 0, 0, 'Sukuma Wiki (Kale)', 'Sukuma Wiki', 30, 'bunch', 45, { is_boosted: true, total_reservations: 64 }),
    makeProduct(2, 0, 0, 'Ripe Tomatoes', 'Nyanya', 120, 'kg', 28, { discount_price: 100, is_boosted: true, total_reservations: 53 }),
    makeProduct(3, 0, 0, 'Red Onions', 'Vitunguu', 140, 'kg', 32, { total_reservations: 39 }),
    makeProduct(4, 0, 4, 'Fresh Coriander', 'Dhania', 20, 'bunch', 4, { total_reservations: 27 }),
    makeProduct(5, 1, 1, 'Hass Avocados', 'Parachichi', 40, 'piece', 35, { is_boosted: true, total_reservations: 48 }),
    makeProduct(6, 1, 1, 'Apple Mangoes', 'Maembe', 180, 'kg', 20, { discount_price: 150, total_reservations: 31 }),
    makeProduct(7, 1, 1, 'Sweet Bananas', 'Ndizi', 80, 'bunch', 18, { total_reservations: 29 }),
    makeProduct(8, 2, 2, 'Grade 1 Maize Flour', 'Unga wa Mahindi', 165, 'kg', 50, { total_reservations: 41 }),
    makeProduct(9, 2, 2, 'Green Grams', 'Ndengu', 220, 'kg', 24, { total_reservations: 22 }),
    makeProduct(10, 2, 2, 'Pishori Rice', 'Mchele wa Pishori', 240, 'kg', 19, { total_reservations: 36 }),
    makeProduct(11, 3, 3, 'Fresh Farm Milk', 'Maziwa Freshi', 75, 'litre', 30, { total_reservations: 44 }),
    makeProduct(12, 3, 3, 'Kienyeji Eggs (Tray)', 'Mayai ya Kienyeji', 480, 'tray', 12, { discount_price: 450, total_reservations: 33 }),
  ];

  const reservations = [
    {
      id: 1,
      reservation_code: 'SM-10421',
      resident_id: 1,
      trader_id: 1,
      product_id: 2,
      quantity: 2,
      unit_price: 100,
      service_fee: 10,
      total_amount: 210,
      status: 'pending',
      delivery_option: false,
      notes: 'Pick up around 4 PM',
      pickup_deadline: nowIso(3600 * 6 * 1000),
      created_at: nowIso(-3600 * 2 * 1000),
      product: products[1],
      resident: users[0],
      trader: traders[0],
    },
    {
      id: 2,
      reservation_code: 'SM-10418',
      delivery_code: 'SM-10418',
      resident_id: 1,
      trader_id: 2,
      product_id: 5,
      quantity: 4,
      unit_price: 40,
      service_fee: 0,
      total_amount: 190,
      status: 'ready',
      delivery_option: true,
      delivery_mode: 'na_rider',
      delivery_rider_id: null,
      delivery_status: 'pending_assignment',
      delivery_mtaa: 'Muthurwa',
      delivery_address: 'Muthurwa Flats, Block C, Door 4',
      delivery_landmark: 'Blue gate near chemist',
      delivery_latitude: -1.2925,
      delivery_longitude: 36.842,
      delivery_distance_km: 0.89,
      delivery_fee: 20,
      delivery_fee_version: 1,
      rider_fee: 20,
      system_delivery_fee: 0,
      ready_at: nowIso(-15 * 60 * 1000),
      created_at: nowIso(-3600 * 1000),
      product: products[4],
      resident: users[0],
      trader: traders[1],
    },
    {
      id: 3,
      reservation_code: 'SM-10402',
      delivery_code: 'SM-10402',
      resident_id: 1,
      trader_id: 4,
      product_id: 12,
      quantity: 1,
      unit_price: 450,
      service_fee: 15,
      total_amount: 465,
      status: 'completed',
      delivery_option: false,
      delivery_mode: 'pickup',
      picked_up_at: nowIso(-86400 * 1000),
      created_at: nowIso(-86400 * 2 * 1000),
      product: products[11],
      resident: users[0],
      trader: traders[3],
    },
    {
      id: 4,
      reservation_code: 'SM-10429',
      delivery_code: 'SM-10429',
      resident_id: 1,
      trader_id: 1,
      product_id: 1,
      quantity: 3,
      unit_price: 60,
      service_fee: 0,
      total_amount: 210,
      status: 'ready',
      delivery_option: true,
      delivery_mode: 'na_rider',
      delivery_rider_id: null,
      delivery_status: 'pending_assignment',
      delivery_mtaa: 'Ngara',
      delivery_address: 'Ngara Park Road, Apt 9B',
      delivery_landmark: 'Opposite Shell Petrol Station',
      delivery_latitude: -1.2745,
      delivery_longitude: 36.8265,
      delivery_distance_km: 1.77,
      delivery_fee: 30,
      delivery_fee_version: 1,
      rider_fee: 30,
      system_delivery_fee: 0,
      ready_at: nowIso(-50 * 60 * 1000),
      unassigned_alert_sent_at: nowIso(-5 * 60 * 1000),
      created_at: nowIso(-3600 * 2 * 1000),
      product: products[0],
      resident: users[0],
      trader: traders[0],
    },
    {
      id: 5,
      reservation_code: 'SM-10433',
      delivery_code: 'SM-10433',
      resident_id: 1,
      trader_id: 2,
      product_id: 4,
      quantity: 5,
      unit_price: 120,
      service_fee: 10,
      total_amount: 690,
      status: 'ready',
      delivery_option: true,
      delivery_mode: 'sasa',
      delivery_rider_id: null,
      delivery_status: 'pending_assignment',
      delivery_mtaa: 'South B',
      delivery_address: 'Sana Sana Estate, House 14',
      delivery_landmark: 'Red roof next to kiosk',
      delivery_latitude: -1.3095,
      delivery_longitude: 36.8355,
      delivery_distance_km: 2.46,
      delivery_fee: 80,
      delivery_fee_version: 1,
      rider_fee: 80,
      system_delivery_fee: 0,
      ready_at: nowIso(-10 * 60 * 1000),
      created_at: nowIso(-1800 * 1000),
      product: products[3],
      resident: users[0],
      trader: traders[1],
    },
  ];

  const reviews = [
    {
      id: 1,
      resident_id: 1,
      trader_id: 1,
      reservation_id: 3,
      rating: 5,
      comment: 'Very fresh vegetables and friendly service at Stall A1!',
      is_visible: true,
      created_at: nowIso(-86400 * 1000),
      resident: users[0],
    },
    {
      id: 2,
      resident_id: 1,
      trader_id: 2,
      reservation_id: null,
      rating: 5,
      comment: 'The Hass avocados were perfectly ripe.',
      is_visible: true,
      created_at: nowIso(-86400 * 3 * 1000),
      resident: users[0],
    },
  ];

  const notices = [
    {
      id: 1,
      market_id: 1,
      title: 'Saturday Cleaning & Inspection Drive',
      title_sw: 'Usafi wa Jumamosi na Ukaguzi',
      content: 'All stalls in Blocks A and B are reminded to clear walkways before 9:00 AM for the county sanitation exercise.',
      content_sw: 'Wafanyabiashara wote wanakumbushwa kusafisha njia kabla ya saa tatu asubuhi.',
      type: 'maintenance',
      audience: 'all',
      is_pinned: true,
      expires_at: nowIso(86400 * 7 * 1000),
      created_at: nowIso(-86400 * 1000),
    },
    {
      id: 2,
      market_id: 2,
      title: 'Fresh Harvest Weekend Market',
      title_sw: 'Soko la Mavuno Mapya',
      content: 'Special discounts on leafy greens, tomatoes, and cereals every Friday and Saturday.',
      content_sw: 'Punguzo maalum kwa mboga, nyanya na nafaka kila Ijumaa na Jumamosi.',
      type: 'promotion',
      audience: 'residents',
      is_pinned: false,
      expires_at: nowIso(86400 * 14 * 1000),
      created_at: nowIso(-86400 * 2 * 1000),
    },
  ];

  const complaints = [
    {
      id: 1,
      user_id: 1,
      trader_id: 1,
      reservation_id: 1,
      market_id: 1,
      category: 'cleanliness',
      subject: 'Drainage near Zone C entrance',
      description: 'Water pools near the eastern gate after morning rains.',
      status: 'open',
      priority: 2,
      created_at: nowIso(-86400 * 1000),
      user: users[0],
      trader: traders[0],
    },
  ];

  const notifications = [
    {
      id: 1,
      user_id: 1,
      title: 'Order Ready for Pickup',
      body: 'Reservation SM-10418 from Mkulima Fresh Fruits is ready.',
      type: 'reservation',
      is_read: false,
      created_at: nowIso(-3600 * 1000),
    },
    {
      id: 2,
      user_id: 1,
      title: 'Welcome to Soko Mtaa',
      body: 'Discover fresh produce from verified neighbourhood traders.',
      type: 'general',
      is_read: true,
      created_at: nowIso(-86400 * 1000),
    },
  ];

  const marketFees = [
    {
      id: 1,
      trader_id: 1,
      market_id: 1,
      amount: 1500,
      period: new Date().toISOString().slice(0, 7),
      status: 'paid',
      due_date: nowIso(86400 * 10 * 1000),
      paid_at: nowIso(-86400 * 3 * 1000),
      created_at: nowIso(-86400 * 15 * 1000),
      trader: traders[0],
      market: markets[0],
    },
    {
      id: 2,
      trader_id: 2,
      market_id: 1,
      amount: 1500,
      period: new Date().toISOString().slice(0, 7),
      status: 'unpaid',
      due_date: nowIso(86400 * 5 * 1000),
      created_at: nowIso(-86400 * 10 * 1000),
      trader: traders[1],
      market: markets[0],
    },
  ];

  const allocations = [
    {
      id: 1,
      stall_id: 1,
      trader_id: 1,
      allocated_by: 3,
      start_date: '2025-01-01',
      status: 'active',
      created_at: nowIso(-86400 * 60 * 1000),
      stall: stalls[0],
      trader: traders[0],
    },
  ];

  const applications = [
    {
      id: 1,
      trader_id: 3,
      market_id: 1,
      preferred_stall_id: 2,
      preferred_zone: 'A',
      motivation: 'Expanding grain stall into Wakulima Market.',
      status: 'pending',
      created_at: nowIso(-86400 * 2 * 1000),
      trader: traders[2],
      market: markets[0],
    },
  ];

  const payments = [
    {
      id: 1,
      reservation_id: 3,
      user_id: 1,
      mpesa_transaction_id: 'QJK8412PLM',
      amount: 465,
      phone_number: '254712345678',
      type: 'reservation',
      status: 'completed',
      paid_at: nowIso(-86400 * 2 * 1000),
      created_at: nowIso(-86400 * 2 * 1000),
    },
  ];

  const walletTransactions = [
    {
      id: 1,
      type: 'credit',
      amount: 1200,
      description: 'Wallet Top-up via M-Pesa',
      reference: 'QJK8412TOP',
      status: 'completed',
      created_at: nowIso(-86400 * 4 * 1000),
    },
    {
      id: 2,
      type: 'debit',
      amount: 465,
      description: 'Payment for SM-10402',
      reference: 'SM-10402',
      status: 'completed',
      created_at: nowIso(-86400 * 2 * 1000),
    },
  ];

  const settings = [
    { id: 1, key: 'platform_name', value: 'Soko Mtaa', group: 'general', type: 'string', label: 'Platform Name', description: 'Displayed marketplace title' },
    { id: 2, key: 'service_fee_percent', value: '2', group: 'payments', type: 'decimal', label: 'Service Fee (%)', description: 'Fee added to resident reservations' },
    { id: 3, key: 'mpesa_enabled', value: 'true', group: 'payments', type: 'boolean', label: 'M-Pesa Enabled', description: 'Allow STK push payments' },
    { id: 4, key: 'ai_provider', value: 'groq', group: 'ai', type: 'string', label: 'AI Provider', description: 'Active LLM provider for Soko AI' },
  ];

  const searchAliases = [
    { id: 1, term: 'kale', alias: 'sukuma wiki', created_at: ts },
    { id: 2, term: 'coriander', alias: 'dhania', created_at: ts },
    { id: 3, term: 'mung beans', alias: 'ndengu', created_at: ts },
  ];

  const auditLogs = [
    { id: 1, action: 'stall.allocated', user_name: 'Grace Otieno', description: 'Allocated stall A1 to Mali Safi Greens', created_at: nowIso(-86400 * 5 * 1000) },
    { id: 2, action: 'notice.created', user_name: 'Grace Otieno', description: 'Published Saturday Cleaning Drive notice', created_at: nowIso(-86400 * 1000) },
  ];

  const reports = [
    {
      id: 1,
      title: 'Monthly Revenue Summary',
      type: 'revenue',
      format: 'pdf',
      start_date: nowIso(-86400 * 30 * 1000).slice(0, 10),
      end_date: ts.slice(0, 10),
      created_at: nowIso(-86400 * 2 * 1000),
    },
    {
      id: 2,
      title: 'Market Activity Audit',
      type: 'activity',
      format: 'xlsx',
      start_date: nowIso(-86400 * 7 * 1000).slice(0, 10),
      end_date: ts.slice(0, 10),
      created_at: nowIso(-86400 * 1000),
    },
  ];

  const deliveryFeeBands: DeliveryFeeBand[] = [
    { id: 1, min_km: 0, max_km: 1, drop_point_fee: 10, na_rider_fee: 20, sasa_fee: 50, sort_order: 1 },
    { id: 2, min_km: 1, max_km: 3, drop_point_fee: 10, na_rider_fee: 30, sasa_fee: 80, sort_order: 2 },
    { id: 3, min_km: 3, max_km: 5, drop_point_fee: 20, na_rider_fee: 50, sasa_fee: 120, sort_order: 3 },
  ];

  const deliverySettings: DeliverySettingItem[] = [
    { key: 'foot_range_km', value: '1', label: 'Foot Rider Range (km)' },
    { key: 'bicycle_range_km', value: '3', label: 'Bicycle Rider Range (km)' },
    { key: 'boda_range_km', value: '5', label: 'Boda Rider Range (km)' },
    { key: 'foot_load_limit', value: '2', label: 'Foot Rider Load Limit (orders)' },
    { key: 'bicycle_load_limit', value: '3', label: 'Bicycle Rider Load Limit (orders)' },
    { key: 'boda_load_limit', value: '5', label: 'Boda Rider Load Limit (orders)' },
    { key: 'heading_detour_km', value: '1', label: 'Heading-To Max Detour (km)' },
    { key: 'collect_timeout_minutes', value: '15', label: 'Uncollected Job Release Timeout (min)' },
    { key: 'ready_wait_alert_minutes', value: '45', label: 'Unassigned Customer Alert Timeout (min)' },
    { key: 'new_rider_value_limit', value: '1000', label: 'New Rider Max Order Value (KSh)' },
    { key: 'new_rider_min_completed', value: '5', label: 'Completed Orders to Graduate New Rider' },
    { key: 'fee_version', value: '1', label: 'Current Delivery Fee Version' },
  ];

  const deliveryDropPoints: DeliveryDropPoint[] = [
    { id: 1, market_id: 1, name: 'Wakulima Main Gate Kiosk', area: 'Muthurwa', landmark: 'Next to Security Booth', latitude: -1.2852, longitude: 36.8375, is_active: true },
    { id: 2, market_id: 1, name: 'Muthurwa Matatu Stage Point', area: 'Muthurwa', landmark: 'Opposite Blue Stage Shelter', latitude: -1.2912, longitude: 36.8392, is_active: true },
    { id: 3, market_id: 2, name: 'Toi Market Gate Drop Point', area: 'Kibera', landmark: 'Suna Road Entry', latitude: -1.3075, longitude: 36.7865, is_active: true },
    { id: 4, market_id: 3, name: 'Gikomba Bridge Collection Point', area: 'Kamukunji', landmark: 'Next to Footbridge', latitude: -1.2830, longitude: 36.8510, is_active: true },
  ];

  const riderProfiles: RiderProfile[] = [
    {
      id: 1,
      user_id: 4,
      vehicle_type: 'boda',
      license_plate: 'KMFA 482J',
      license_number: 'DL-2024-88412',
      id_document_url: 'https://demo.sokomtaa.co.ke/kyc/id-brian.jpg',
      id_front_url: 'https://demo.sokomtaa.co.ke/kyc/id-brian-front.jpg',
      id_back_url: 'https://demo.sokomtaa.co.ke/kyc/id-brian-back.jpg',
      face_verification_url: 'https://demo.sokomtaa.co.ke/kyc/face-brian.jpg',
      license_image_url: 'https://demo.sokomtaa.co.ke/kyc/dl-brian.jpg',
      referee_name: 'Joseph Cheruiyot',
      referee_phone: '0722111003',
      insurance_number: 'INS-BODA-99210',
      insurance_expiry: '2027-08-30',
      has_helmet: true,
      has_reflector: true,
      verification_status: 'verified',
      is_available: true,
      is_suspended: false,
      suspended_reason: null,
      earnings_balance: 2640,
      completed_deliveries_count: 24,
      latitude: -1.2880,
      longitude: 36.8350,
      kyc_submitted_at: nowIso(-86400 * 14 * 1000),
    },
    {
      id: 2,
      user_id: 5,
      vehicle_type: 'foot',
      license_plate: null,
      license_number: null,
      id_document_url: 'https://demo.sokomtaa.co.ke/kyc/id-sam.jpg',
      id_front_url: 'https://demo.sokomtaa.co.ke/kyc/id-sam-front.jpg',
      id_back_url: 'https://demo.sokomtaa.co.ke/kyc/id-sam-back.jpg',
      face_verification_url: 'https://demo.sokomtaa.co.ke/kyc/face-sam.jpg',
      license_image_url: null,
      referee_name: 'Jane Njeri',
      referee_phone: '0722111001',
      insurance_number: null,
      insurance_expiry: null,
      has_helmet: false,
      has_reflector: true,
      verification_status: 'verified',
      is_available: true,
      is_suspended: false,
      suspended_reason: null,
      earnings_balance: 420,
      completed_deliveries_count: 8,
      latitude: -1.2870,
      longitude: 36.8360,
      kyc_submitted_at: nowIso(-86400 * 9 * 1000),
    },
    {
      id: 3,
      user_id: 6,
      vehicle_type: 'bicycle',
      license_plate: null,
      license_number: null,
      id_document_url: 'https://demo.sokomtaa.co.ke/kyc/id-peter.jpg',
      id_front_url: 'https://demo.sokomtaa.co.ke/kyc/id-peter-front.jpg',
      id_back_url: 'https://demo.sokomtaa.co.ke/kyc/id-peter-back.jpg',
      face_verification_url: 'https://demo.sokomtaa.co.ke/kyc/face-peter.jpg',
      license_image_url: null,
      referee_name: 'Mary Akinyi',
      referee_phone: '0722111002',
      insurance_number: null,
      insurance_expiry: null,
      has_helmet: true,
      has_reflector: true,
      verification_status: 'verified',
      is_available: true,
      is_suspended: false,
      suspended_reason: null,
      earnings_balance: 180,
      completed_deliveries_count: 2, // new rider demo (value limit applies)
      latitude: -1.2865,
      longitude: 36.8345,
      kyc_submitted_at: nowIso(-86400 * 3 * 1000),
    },
  ];

  const deliveryFeeAuditLogs: DeliveryFeeAuditLog[] = [
    {
      id: 1,
      admin_id: 3,
      admin_name: 'Grace Otieno',
      entity_type: 'band',
      entity_id: null,
      field: 'initial_seed',
      old_value: null,
      new_value: '0-1km (10/20/50), 1-3km (10/30/80), 3-5km (20/50/120)',
      created_at: nowIso(-86400 * 7 * 1000),
    },
  ];

  const monetizationPlans = createSeedMonetizationPlans(() => nowIso());
  const firstTrader = traders[0];
  const secondTrader = traders[1] ?? traders[0];
  const firstProduct = products[0];
  const secondProduct = products[1] ?? products[0];

  const monetizationCampaigns: MonetizationCampaign[] = [
    ...(firstTrader && firstProduct ? [{
      id: 1,
      trader_id: firstTrader.id,
      user_id: firstTrader.user_id,
      product_id: firstProduct.id,
      category_id: firstProduct.category_id,
      plan_id: 2,
      plan_type: 'product_ad' as const,
      plan_name: '24-Hour Sponsored Ad',
      title: firstProduct.name,
      tagline: 'Fresh harvest picked this morning — reserve before it sells out.',
      cta_label: 'Reserve now',
      amount_paid_kes: 50,
      payment_method: 'mpesa' as const,
      payment_ref: 'QKL9A2M1X0',
      status: 'active' as const,
      starts_at: nowIso(-2 * 3600 * 1000),
      ends_at: nowIso(22 * 3600 * 1000),
      impressions: 342,
      clicks: 48,
      conversions: 9,
      quota_total: null,
      quota_used: 0,
      created_at: nowIso(-2 * 3600 * 1000),
      updated_at: nowIso(-10 * 60 * 1000),
    }] : []),
    ...(secondTrader && secondProduct ? [{
      id: 2,
      trader_id: secondTrader.id,
      user_id: secondTrader.user_id,
      product_id: secondProduct.id,
      category_id: secondProduct.category_id,
      plan_id: 3,
      plan_type: 'product_ad' as const,
      plan_name: '3-Day Market Push',
      title: secondProduct.name,
      tagline: 'Bulk & household packs available for pickup or Niletee delivery.',
      cta_label: 'View deal',
      amount_paid_kes: 120,
      payment_method: 'wallet' as const,
      payment_ref: 'WAL-AD-DEMO02',
      status: 'active' as const,
      starts_at: nowIso(-12 * 3600 * 1000),
      ends_at: nowIso(60 * 3600 * 1000),
      impressions: 618,
      clicks: 79,
      conversions: 16,
      quota_total: null,
      quota_used: 0,
      created_at: nowIso(-12 * 3600 * 1000),
      updated_at: nowIso(-30 * 60 * 1000),
    }] : []),
    ...(firstTrader ? [{
      id: 3,
      trader_id: firstTrader.id,
      user_id: firstTrader.user_id,
      product_id: null,
      category_id: null,
      plan_id: 4,
      plan_type: 'storefront_priority' as const,
      plan_name: 'Storefront Priority (7 Days)',
      title: firstTrader.business_name,
      tagline: 'Featured storefront — top placement in browse & search',
      cta_label: null,
      amount_paid_kes: 150,
      payment_method: 'mpesa' as const,
      payment_ref: 'QKL7T5R8P2',
      status: 'active' as const,
      starts_at: nowIso(-24 * 3600 * 1000),
      ends_at: nowIso(144 * 3600 * 1000),
      impressions: 1280,
      clicks: 164,
      conversions: 24,
      quota_total: null,
      quota_used: 0,
      created_at: nowIso(-24 * 3600 * 1000),
      updated_at: nowIso(-24 * 3600 * 1000),
    }] : []),
    ...(secondTrader ? [{
      id: 4,
      trader_id: secondTrader.id,
      user_id: secondTrader.user_id,
      product_id: null,
      category_id: null,
      plan_id: 6,
      plan_type: 'verified_badge' as const,
      plan_name: 'Verified Trust Badge',
      title: secondTrader.business_name,
      tagline: 'Verified neighbourhood stall',
      cta_label: null,
      amount_paid_kes: 200,
      payment_method: 'mpesa' as const,
      payment_ref: 'QKL4B8N2V1',
      status: 'active' as const,
      starts_at: nowIso(-5 * 86400 * 1000),
      ends_at: nowIso(25 * 86400 * 1000),
      impressions: 840,
      clicks: 92,
      conversions: 15,
      quota_total: null,
      quota_used: 0,
      created_at: nowIso(-5 * 86400 * 1000),
      updated_at: nowIso(-5 * 86400 * 1000),
    }] : []),
  ];

  const monetizationAuditLogs: MonetizationAuditLog[] = [
    {
      id: 1,
      admin_id: 1,
      admin_name: 'County Admin',
      action: 'plan_updated',
      target_type: 'plan',
      target_id: 2,
      target_label: '24-Hour Sponsored Ad',
      old_value: 'KES 20 / 24h',
      new_value: 'KES 50 / 24h (active)',
      created_at: nowIso(-3 * 86400 * 1000),
    },
  ];

  return {
    users,
    regions,
    counties,
    centers,
    markets,
    categories,
    stalls,
    traders,
    products,
    reservations,
    reviews,
    complaints,
    notices,
    notifications,
    marketFees,
    allocations,
    applications,
    payments,
    walletTransactions,
    watchlist: [1, 5],
    settings,
    searchAliases,
    auditLogs,
    reports,
    deliveryFeeBands,
    deliverySettings,
    deliveryFeeAuditLogs,
    deliveryDropPoints,
    riderProfiles,
    deliveryTransactions: [],
    monetizationPlans,
    monetizationCampaigns,
    monetizationAuditLogs,
    maintenanceMode: false,
    nextId: 100,
  };
}

const g = globalThis as unknown as { __sokoMockStore?: MockStore };
function getStore(): MockStore {
  if (!g.__sokoMockStore) {
    g.__sokoMockStore = createInitialStore();
  } else {
    if (!g.__sokoMockStore.monetizationPlans) {
      g.__sokoMockStore.monetizationPlans = createSeedMonetizationPlans(() => nowIso());
    }
    if (!g.__sokoMockStore.monetizationCampaigns) {
      g.__sokoMockStore.monetizationCampaigns = [];
    }
    if (!g.__sokoMockStore.monetizationAuditLogs) {
      g.__sokoMockStore.monetizationAuditLogs = [];
    }
  }
  return g.__sokoMockStore;
}

function ok(data: any, message = 'OK', status = 200) {
  return NextResponse.json({ success: true, message, data }, { status });
}

function fail(message: string, status = 400) {
  return NextResponse.json({ success: false, message, data: null }, { status });
}

function getAuthUser(req: NextRequest, store: MockStore) {
  const auth = req.headers.get('authorization') || '';
  const token = auth.replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;
  const match = token.match(/^mock-token-(\d+)-/);
  if (match) {
    const id = Number(match[1]);
    return store.users.find((u) => u.id === id) ?? null;
  }
  return null;
}

function sanitizeNextPath(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return null;
  }
  try {
    const parsed = new URL(trimmed, 'http://localhost');
    if (parsed.origin !== 'http://localhost') return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

function safeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function safeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function isValidLatLng(lat: unknown, lng: unknown): { lat: number; lng: number } | null {
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return null;
  if (nLat < -90 || nLat > 90 || nLng < -180 || nLng > 180) return null;
  return { lat: nLat, lng: nLng };
}

function requireAuth(req: NextRequest, store: MockStore): { user: any; error: null } | { user: null; error: NextResponse } {
  const user = getAuthUser(req, store);
  if (!user) return { user: null, error: fail('Unauthenticated', 401) };
  return { user, error: null };
}

function requireAdmin(req: NextRequest, store: MockStore): { user: any; error: null } | { user: null; error: NextResponse } {
  const auth = requireAuth(req, store);
  if (auth.error) return auth;
  if (auth.user.role !== 'admin') return { user: null, error: fail('Forbidden: admin access only.', 403) };
  return auth;
}

function getUserTraderIds(store: MockStore, userId: number): Set<number> {
  return new Set(store.traders.filter((t) => t.user_id === userId).map((t) => t.id));
}

function runDeliveryHousekeeping(store: MockStore) {
  const collectTimeoutMin = getSettingNum(store.deliverySettings, 'collect_timeout_minutes', 15);
  const waitAlertMin = getSettingNum(store.deliverySettings, 'ready_wait_alert_minutes', 45);
  const nowMs = Date.now();
  let released = 0;
  let alerted = 0;

  for (const r of store.reservations) {
    if (r.delivery_option && r.delivery_status === 'assigned' && r.delivery_rider_id && r.assigned_at) {
      const assignedMs = new Date(r.assigned_at).getTime();
      if (nowMs - assignedMs >= collectTimeoutMin * 60 * 1000) {
        r.delivery_rider_id = null;
        r.delivery_status = 'pending_assignment';
        r.assigned_at = null;
        released++;
      }
    }
    if (
      r.delivery_option &&
      ['na_rider', 'sasa'].includes(r.delivery_mode) &&
      r.status === 'ready' &&
      r.delivery_status === 'pending_assignment' &&
      !r.delivery_rider_id &&
      !r.unassigned_alert_sent_at &&
      r.ready_at
    ) {
      const readyMs = new Date(r.ready_at).getTime();
      if (nowMs - readyMs >= waitAlertMin * 60 * 1000) {
        r.unassigned_alert_sent_at = nowIso();
        alerted++;
      }
    }
  }
  return { released, alerted };
}

function recordDeliveryAudit(
  store: MockStore,
  admin: any,
  entity_type: DeliveryFeeAuditLog['entity_type'],
  entity_id: number | null,
  field: string,
  old_value: string | null,
  new_value: string | null
) {
  store.deliveryFeeAuditLogs.unshift({
    id: store.nextId++,
    admin_id: admin.id,
    admin_name: admin.name || 'Admin',
    entity_type,
    entity_id,
    field,
    old_value,
    new_value,
    created_at: nowIso(),
  });
}

function quoteMarketBasket(
  store: MockStore,
  market: any,
  mode: DeliveryMode,
  destLat: number | null,
  destLng: number | null,
  goodsValue: number,
  dropPointId?: number | null
) {
  const mLat = Number(market?.latitude || 0);
  const mLng = Number(market?.longitude || 0);
  const hasCoords = mLat !== 0 && mLng !== 0 && destLat !== null && destLng !== null && (destLat !== 0 || destLng !== 0);
  const distanceKm = hasCoords ? haversineKm(mLat, mLng, destLat!, destLng!) : null;
  const band = distanceKm !== null ? getBandForDistance(distanceKm, store.deliveryFeeBands) : null;
  const maxKm = getMaxBandKm(store.deliveryFeeBands);
  const dropPoints = store.deliveryDropPoints.filter((d) => d.market_id === market.id && d.is_active);
  const sortedBands = [...store.deliveryFeeBands].sort((a, b) => a.min_km - b.min_km);
  const pickupOnly = hasCoords && band === null;

  const options = {
    pickup: { available: true, fee: 0, label: 'Pickup from stall' },
    drop_point: {
      available: dropPoints.length > 0 && (band !== null || !hasCoords),
      fee: band ? Number(band.drop_point_fee) : sortedBands[0] ? Number(sortedBands[0].drop_point_fee) : null,
      label: 'Drop point',
    },
    na_rider: {
      available: band !== null,
      fee: band ? Number(band.na_rider_fee) : null,
      label: 'Niletee na Rider',
    },
    sasa: {
      available: band !== null,
      fee: band ? Number(band.sasa_fee) : null,
      label: 'Niletee Sasa',
    },
  };

  let selectedFee = 0;
  if (mode === 'drop_point') {
    const dp = dropPointId ? dropPoints.find((d) => d.id === dropPointId) : null;
    if (dp && mLat && mLng && dp.latitude && dp.longitude) {
      const dpDist = haversineKm(mLat, mLng, dp.latitude, dp.longitude);
      const dpBand = getBandForDistance(dpDist, store.deliveryFeeBands);
      selectedFee = dpBand ? Number(dpBand.drop_point_fee) : Number(options.drop_point.fee || 0);
    } else {
      selectedFee = Number(options.drop_point.fee || 0);
    }
  } else if (mode === 'na_rider' || mode === 'sasa') {
    selectedFee = band ? feeFromBand(band, mode) : 0;
  }

  const highFeeWarning = mode !== 'pickup' && goodsValue > 0 && selectedFee > goodsValue * 0.5;
  return {
    market_id: market.id,
    market_name: market.name,
    distance_km: distanceKm,
    max_delivery_distance_km: maxKm,
    pickup_only: pickupOnly,
    fee_version: getFeeVersion(store.deliverySettings),
    goods_value: Math.round(goodsValue * 100) / 100,
    selected_mode: mode,
    delivery_fee: Math.round(selectedFee * 100) / 100,
    high_fee_warning: highFeeWarning,
    high_fee_message: highFeeWarning
      ? 'Delivery fee is more than half of your goods value. Consider pickup, a drop point, or adding more items.'
      : null,
    options,
    drop_points: dropPoints,
  };
}

function detectRoleFromIdentifier(identifier: string): Role {
  const lower = identifier.toLowerCase();
  if (lower.includes('admin')) return 'admin';
  if (lower.includes('trader')) return 'trader';
  if (lower.includes('delivery') || lower.includes('rider')) return 'delivery';
  return 'resident';
}

function paginate<T>(items: T[], req: NextRequest) {
  const page = Math.max(1, Number(req.nextUrl.searchParams.get('page') || 1));
  const perPage = Math.max(1, Number(req.nextUrl.searchParams.get('per_page') || 20));
  const start = (page - 1) * perPage;
  const slice = items.slice(start, start + perPage);
  return {
    data: slice,
    current_page: page,
    per_page: perPage,
    total: items.length,
    last_page: Math.max(1, Math.ceil(items.length / perPage)),
  };
}

async function parseBody(req: NextRequest): Promise<any> {
  try {
    const ct = req.headers.get('content-type') || '';
    if (ct.includes('application/json')) return await req.json();
    if (ct.includes('multipart/form-data') || ct.includes('application/x-www-form-urlencoded')) {
      const form = await req.formData();
      const obj: Record<string, any> = {};
      form.forEach((v, k) => { obj[k] = typeof v === 'string' ? v : v.name; });
      return obj;
    }
    const text = await req.text();
    return text ? JSON.parse(text) : {};
  } catch {
    return {};
  }
}

function buildTrends(days = 7) {
  const trends = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400 * 1000);
    trends.push({
      date: d.toISOString().slice(0, 10),
      total: 1200 + ((i * 530) % 2400),
      revenue: 1200 + ((i * 530) % 2400),
      reservations: 6 + ((i * 3) % 10),
    });
  }
  return trends;
}

async function handle(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await context.params;
  const path = '/' + (segments || []).join('/');
  const method = req.method.toUpperCase();
  const store = getStore();
  const sp = req.nextUrl.searchParams;

  if (method === 'OPTIONS') {
    return new NextResponse(null, { status: 204 });
  }

  if (path === '/health') {
    return NextResponse.json({ status: 'ok', timestamp: nowIso() });
  }
  if (path === '/ping-session') {
    return NextResponse.json({ success: true });
  }
  if (path === '/push-subscriptions/vapid-key' && method === 'GET') {
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';
    if (!publicKey) {
      return NextResponse.json(
        {
          status: 'error',
          message: 'VAPID keys are not configured on the server yet. Run: php artisan webpush:vapid',
        },
        { status: 503 }
      );
    }
    return NextResponse.json({
      status: 'success',
      public_key: publicKey,
    });
  }
  if (path === '/push-subscriptions' && (method === 'POST' || method === 'DELETE')) {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    return NextResponse.json({
      status: 'success',
      message: method === 'POST' ? 'Subscription saved.' : 'Subscription deleted.',
    });
  }

  if (path === '/stats' && method === 'GET') {
    const activeLocations = new Set(store.markets.map((m) => m.county).filter(Boolean)).size || 1;
    return ok({
      total_markets: store.markets.length,
      total_traders: store.traders.length,
      total_products: store.products.length,
      total_reservations: store.reservations.length + 124,
      total_users: store.users.length + 310,
      active_locations: activeLocations,
    });
  }
  if (path === '/settings/public' && method === 'GET') {
    return ok({
      fees: [
        { id: 1, key: 'resident_service_fee', value: '10.00', group: 'fees', type: 'decimal', label: 'Resident Service Fee', description: 'The fee charged to residents per reservation.' },
        { id: 2, key: 'service_fee_threshold', value: '200.00', group: 'fees', type: 'decimal', label: 'Service Fee Threshold', description: 'The minimum order amount required to apply the service fee.' },
      ],
      delivery: [
        { id: 3, key: 'delivery_fee_type', value: 'base_plus_per_km', group: 'delivery', type: 'string', label: 'Delivery Fee Type', description: 'base_plus_per_km or per_km_only' },
        { id: 4, key: 'delivery_base_fee', value: '50.00', group: 'delivery', type: 'decimal', label: 'Delivery Base Fee (KES)', description: 'Flat base fee charged per delivery.' },
        { id: 5, key: 'delivery_fee_per_km', value: '20.00', group: 'delivery', type: 'decimal', label: 'Delivery Fee Per KM (KES)', description: 'Amount charged per kilometre.' },
        { id: 6, key: 'delivery_max_distance_km', value: '15.00', group: 'delivery', type: 'decimal', label: 'Max Delivery Distance (KM)', description: 'Maximum distance used in delivery fee calculation.' },
        { id: 7, key: 'delivery_max_fee', value: '300.00', group: 'delivery', type: 'decimal', label: 'Max Delivery Fee (KES)', description: 'Maximum rider delivery fee cap.' },
      ],
    });
  }

  if (path === '/delivery/bands' && method === 'GET') {
    const sorted = [...store.deliveryFeeBands].sort((a, b) => a.min_km - b.min_km);
    return ok({
      bands: sorted,
      max_delivery_distance_km: getMaxBandKm(sorted),
      fee_version: getFeeVersion(store.deliverySettings),
    });
  }

  if (path === '/auth/login' && method === 'POST') {
    const body = await parseBody(req);
    const identifier = String(body.identifier || body.email || body.phone || '').trim();
    if (!identifier) return fail('Please enter your phone number or email.', 422);
    const found = store.users.find(
      (u) => u.email?.toLowerCase() === identifier.toLowerCase() || u.phone === identifier
    );
    const role = found ? found.role : detectRoleFromIdentifier(identifier);
    const user = found ?? store.users.find((u) => u.role === role) ?? store.users[0];
    const token = `mock-token-${user.id}-${user.role}`;
    return ok({ user, token }, 'Login successful');
  }

  if (path === '/auth/register' && method === 'POST') {
    const body = await parseBody(req);
    const id = store.nextId++;
    const role: Role = ['resident', 'trader', 'delivery'].includes(body.role) ? body.role : 'resident';
    const user = {
      id,
      name: String(body.name || 'New Soko User').slice(0, 120),
      phone: String(body.phone || `07${String(id).padStart(8, '0').slice(0, 8)}`).slice(0, 20),
      email: typeof body.email === 'string' && body.email.trim() ? body.email.trim().slice(0, 160) : null,
      email_verified: true,
      phone_verified: true,
      role,
      preferred_language: body.preferred_language === 'sw' ? 'sw' : 'en',
    };
    store.users.push(user);
    const token = `mock-token-${user.id}-${user.role}`;
    return ok({ user, token }, 'Account created successfully', 201);
  }

  if (path === '/auth/me' && method === 'GET') {
    const user = getAuthUser(req, store);
    if (!user) return fail('Unauthenticated', 401);
    return ok(user);
  }

  if (path === '/auth/logout' && method === 'POST') return ok(null, 'Logged out');
  if (path === '/auth/forgot-password' && method === 'POST') return ok(null, 'Password reset instructions sent (preview mode).');
  if (path === '/auth/reset-password' && method === 'POST') return ok(null, 'Password updated successfully.');
  if (path === '/auth/verify-phone' && method === 'POST') return ok({ verified: true }, 'Phone verified successfully.');
  if (path === '/auth/resend-otp' && method === 'POST') return ok(null, 'OTP sent (use any 6-digit code in preview mode).');
  if (path === '/auth/email/resend' && method === 'POST') return ok(null, 'Verification email resent.');
  if (/^\/auth\/email\/verify\/[^/]+\/[^/]+$/.test(path)) return ok(null, 'Email verified successfully.');
  if (/^\/auth\/(google|apple)\/(redirect|callback)$/.test(path)) {
    const nextParam = sanitizeNextPath(sp.get('next'));
    const qs = new URLSearchParams({ error: 'provider_not_configured' });
    if (nextParam) qs.set('next', nextParam);
    return NextResponse.redirect(new URL(`/social-callback?${qs.toString()}`, req.url));
  }
  if (path === '/auth/complete-profile' && method === 'POST') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    const user = auth.user;
    const body = await parseBody(req);
    if (typeof body.phone === 'string' && body.phone.trim()) user.phone = body.phone.trim().slice(0, 20);
    if (typeof body.national_id === 'string') user.national_id = body.national_id.trim().slice(0, 32);
    if (
      user.role !== 'admin' &&
      ['resident', 'trader', 'delivery'].includes(body.role)
    ) {
      user.role = body.role;
    }
    return ok({ user }, 'Profile updated');
  }

  if (path === '/categories' && method === 'GET') return ok(store.categories);
  if (path === '/categories' && method === 'POST') {
    const auth = requireAdmin(req, store);
    if (auth.error) return auth.error;
    const body = await parseBody(req);
    if (!body.name || typeof body.name !== 'string') return fail('Category name is required.', 422);
    const cat = {
      id: store.nextId++,
      name: body.name.trim().slice(0, 100),
      name_sw: typeof body.name_sw === 'string' ? body.name_sw.trim().slice(0, 100) : body.name.trim().slice(0, 100),
      icon: typeof body.icon === 'string' ? body.icon.trim().slice(0, 60) : 'Package',
      color: typeof body.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.color) ? body.color : '#1B6B3A',
    };
    store.categories.push(cat);
    return ok(cat, 'Category created', 201);
  }
  if (path === '/regions' && method === 'GET') return ok(store.regions);
  if (path === '/centers' && method === 'GET') return ok(store.centers);

  if ((path === '/markets' || path === '/markets/nearby') && method === 'GET') return ok(store.markets);
  const marketMatch = path.match(/^\/markets\/(\d+)(\/(compare|stalls|traders|products))?$/);
  if (marketMatch && method === 'GET') {
    const marketId = Number(marketMatch[1]);
    const sub = marketMatch[3];
    const market = store.markets.find((m) => m.id === marketId) ?? store.markets[0];
    if (sub === 'stalls') return ok(store.stalls.filter((s) => s.market_id === market.id));
    if (sub === 'traders') return ok(store.traders.filter((t) => t.market_id === market.id));
    if (sub === 'products') {
      const tIds = new Set(store.traders.filter((t) => t.market_id === market.id).map((t) => t.id));
      return ok(store.products.filter((p) => tIds.has(p.trader_id)));
    }
    if (sub === 'compare') return ok({ market, markets: store.markets });
    return ok({
      ...market,
      stalls: store.stalls.filter((s) => s.market_id === market.id),
      traders: store.traders.filter((t) => t.market_id === market.id),
    });
  }

  if (path === '/recommendations' && method === 'GET') {
    refreshExpiredCampaigns(store.monetizationCampaigns);
    const adProductIds = getActiveProductAdIds(store.monetizationCampaigns);
    const storefrontIds = getActiveStorefrontTraderIds(store.monetizationCampaigns);
    const verifiedIds = getActiveVerifiedBadgeTraderIds(store.monetizationCampaigns);

    const enrichProduct = (p: any) => ({
      ...p,
      is_boosted: Boolean(p.is_boosted || adProductIds.has(p.id) || storefrontIds.has(p.trader_id)),
      is_sponsored_ad: adProductIds.has(p.id),
      is_featured_storefront: storefrontIds.has(p.trader_id),
      trader: p.trader
        ? {
            ...p.trader,
            has_storefront_priority: storefrontIds.has(p.trader_id),
            has_verified_badge: verifiedIds.has(p.trader_id),
          }
        : p.trader,
    });

    const enrichedProducts = store.products.map(enrichProduct).sort((a, b) => {
      const score = (x: any) => (x.is_sponsored_ad ? 4 : 0) + (x.is_featured_storefront ? 2 : 0) + (x.is_boosted ? 1 : 0);
      return score(b) - score(a);
    });

    const enrichedTraders = [...store.traders]
      .map((t) => ({
        ...t,
        has_storefront_priority: storefrontIds.has(t.id),
        has_verified_badge: verifiedIds.has(t.id),
      }))
      .sort((a, b) => {
        if (a.has_storefront_priority !== b.has_storefront_priority) return a.has_storefront_priority ? -1 : 1;
        return b.average_rating - a.average_rating;
      });

    return ok({
      popular_products: enrichedProducts,
      boosted_products: enrichedProducts.filter((p) => p.is_boosted),
      top_traders: enrichedTraders,
    });
  }

  if (path === '/search' && method === 'GET') {
    refreshExpiredCampaigns(store.monetizationCampaigns);
    const adProductIds = getActiveProductAdIds(store.monetizationCampaigns);
    const storefrontIds = getActiveStorefrontTraderIds(store.monetizationCampaigns);
    const verifiedIds = getActiveVerifiedBadgeTraderIds(store.monetizationCampaigns);

    const q = (sp.get('q') || '').trim().toLowerCase();
    const cat = sp.get('category');
    let prods = store.products;
    let traders = store.traders;
    if (cat) {
      const catId = Number(cat);
      if (!Number.isNaN(catId) && catId > 0) {
        prods = prods.filter((p) => p.category_id === catId);
      } else {
        prods = prods.filter((p) => p.category?.name.toLowerCase().includes(cat.toLowerCase()));
      }
    }
    if (q) {
      prods = prods.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.name_sw || '').toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q)
      );
      traders = traders.filter(
        (t) =>
          t.business_name.toLowerCase().includes(q) ||
          (t.description || '').toLowerCase().includes(q)
      );
    }

    const rankProduct = (p: any) =>
      (adProductIds.has(p.id) ? 4 : 0) +
      (storefrontIds.has(p.trader_id) ? 2 : 0) +
      (p.is_boosted ? 1 : 0);

    const enrichedProds = prods
      .map((p) => ({
        ...p,
        is_boosted: Boolean(p.is_boosted || adProductIds.has(p.id) || storefrontIds.has(p.trader_id)),
        is_sponsored_ad: adProductIds.has(p.id),
        is_featured_storefront: storefrontIds.has(p.trader_id),
        trader: p.trader
          ? {
              ...p.trader,
              has_storefront_priority: storefrontIds.has(p.trader_id),
              has_verified_badge: verifiedIds.has(p.trader_id),
            }
          : p.trader,
      }))
      .sort((a, b) => rankProduct(b) - rankProduct(a));

    const enrichedTraders = traders
      .map((t) => ({
        ...t,
        has_storefront_priority: storefrontIds.has(t.id),
        has_verified_badge: verifiedIds.has(t.id),
      }))
      .sort((a, b) => (b.has_storefront_priority ? 1 : 0) - (a.has_storefront_priority ? 1 : 0));

    const results = [
      ...enrichedProds.map((p) => ({ ...p, search_type: 'product' })),
      ...enrichedTraders.map((t) => ({ ...t, search_type: 'trader' })),
    ];
    return ok({ results, products: enrichedProds, traders: enrichedTraders, total: results.length });
  }

  if ((path === '/map/discover' || path === '/map/nearby') && method === 'GET') {
    const latParam = sp.get('lat');
    const lngParam = sp.get('lng');
    const radiusParam = sp.get('radius');
    const radius = radiusParam !== null && radiusParam !== '' && Number.isFinite(Number(radiusParam))
      ? Math.max(0.5, Number(radiusParam))
      : 5;
    const hasCoords = latParam !== null && lngParam !== null && Number.isFinite(Number(latParam)) && Number.isFinite(Number(lngParam));
    const userLat = hasCoords ? Number(latParam) : null;
    const userLng = hasCoords ? Number(lngParam) : null;

    const enrichTrader = (t: any) => {
      const mkt = store.markets.find((m) => m.id === t.market_id) ?? t.market ?? null;
      const stl = t.stall_id ? store.stalls.find((s) => s.id === t.stall_id) ?? t.stall ?? null : null;
      const hasCustom = t.latitude !== null && t.latitude !== undefined && t.longitude !== null && t.longitude !== undefined;
      const effLat = hasCustom ? Number(t.latitude) : mkt?.latitude !== undefined ? Number(mkt.latitude) : null;
      const effLng = hasCustom ? Number(t.longitude) : mkt?.longitude !== undefined ? Number(mkt.longitude) : null;
      const distance_km =
        userLat !== null && userLng !== null && effLat !== null && effLng !== null
          ? haversineKm(userLat, userLng, effLat, effLng)
          : undefined;
      const isActive = Boolean(t.is_currently_open ?? t.is_open);
      return {
        ...t,
        latitude: effLat,
        longitude: effLng,
        location_source: hasCustom ? 'custom' : effLat !== null ? 'market' : 'none',
        is_currently_open: isActive,
        market: mkt,
        stall: stl,
        ...(distance_km !== undefined ? { distance_km } : {}),
      };
    };

    const enrichMarket = (m: any) => {
      const effLat = Number(m.latitude);
      const effLng = Number(m.longitude);
      const distance_km =
        userLat !== null && userLng !== null && Number.isFinite(effLat) && Number.isFinite(effLng)
          ? haversineKm(userLat, userLng, effLat, effLng)
          : undefined;
      return {
        ...m,
        ...(distance_km !== undefined ? { distance_km } : {}),
      };
    };

    let markets = store.markets.filter((m) => m.is_active !== false && m.latitude && m.longitude).map(enrichMarket);
    let traders = store.traders.map(enrichTrader).filter((t) => t.latitude !== null && t.longitude !== null);

    if (path === '/map/nearby' && hasCoords) {
      markets = markets.filter((m) => (m.distance_km ?? Infinity) <= radius).sort((a, b) => (a.distance_km ?? 0) - (b.distance_km ?? 0));
      traders = traders.filter((t) => (t.distance_km ?? Infinity) <= radius).sort((a, b) => (a.distance_km ?? 0) - (b.distance_km ?? 0));
    }

    const active_traders_count = traders.filter((t) => t.is_currently_open).length;
    const inactive_traders_count = traders.length - active_traders_count;

    const fallbackMarket = store.markets[0];
    const fallback_location = sp.get('needs_fallback') === 'true'
      ? {
          latitude: fallbackMarket ? Number(fallbackMarket.latitude) : -1.286389,
          longitude: fallbackMarket ? Number(fallbackMarket.longitude) : 36.817223,
        }
      : null;

    return ok({
      markets,
      traders,
      stalls: store.stalls,
      ...(hasCoords ? { user_location: { latitude: userLat, longitude: userLng }, radius_km: radius } : {}),
      active_traders_count,
      inactive_traders_count,
      total: markets.length + traders.length,
      fallback_location,
    });
  }

  if (path === '/traders/featured' && method === 'GET') return ok(store.traders);
  if ((path === '/traders/nearby' || path === '/traders/search') && method === 'GET') {
    const q = (sp.get('q') || '').toLowerCase();
    const latParam = sp.get('lat');
    const lngParam = sp.get('lng');
    const radiusParam = sp.get('radius');
    const radius = radiusParam !== null && radiusParam !== '' && Number.isFinite(Number(radiusParam))
      ? Math.max(0.5, Number(radiusParam))
      : 5;
    const hasCoords = latParam !== null && lngParam !== null && Number.isFinite(Number(latParam)) && Number.isFinite(Number(lngParam));

    let list = store.traders.map((t) => {
      const mkt = store.markets.find((m) => m.id === t.market_id) ?? t.market ?? null;
      const effLat = t.latitude !== null && t.latitude !== undefined ? Number(t.latitude) : Number(mkt?.latitude);
      const effLng = t.longitude !== null && t.longitude !== undefined ? Number(t.longitude) : Number(mkt?.longitude);
      const distance_km =
        hasCoords && Number.isFinite(effLat) && Number.isFinite(effLng)
          ? haversineKm(Number(latParam), Number(lngParam), effLat, effLng)
          : undefined;
      return {
        ...t,
        latitude: Number.isFinite(effLat) ? effLat : null,
        longitude: Number.isFinite(effLng) ? effLng : null,
        is_currently_open: Boolean(t.is_currently_open ?? t.is_open),
        market: mkt,
        ...(distance_km !== undefined ? { distance_km } : {}),
      };
    });

    if (q) list = list.filter((t) => t.business_name.toLowerCase().includes(q));
    if (hasCoords) {
      list = list
        .filter((t) => (t.distance_km ?? Infinity) <= radius)
        .sort((a, b) => (a.distance_km ?? 0) - (b.distance_km ?? 0));
    }
    return ok(list);
  }
  const traderPublicMatch = path.match(/^\/traders\/(\d+)(\/(products|reviews))?$/);
  if (traderPublicMatch && method === 'GET') {
    const tId = Number(traderPublicMatch[1]);
    const sub = traderPublicMatch[3];
    const trader = store.traders.find((t) => t.id === tId) ?? store.traders[0];
    if (sub === 'products') return ok(store.products.filter((p) => p.trader_id === trader.id));
    if (sub === 'reviews') return ok(store.reviews.filter((r) => r.trader_id === trader.id));
    return ok({
      ...trader,
      products: store.products.filter((p) => p.trader_id === trader.id),
      reviews: store.reviews.filter((r) => r.trader_id === trader.id),
    });
  }

  const publicProductMatch = path.match(/^\/products\/(\d+)\/public$/);
  if (publicProductMatch && method === 'GET') {
    const product = store.products.find((p) => p.id === Number(publicProductMatch[1]));
    return product ? ok(product) : fail('Product not found', 404);
  }

  if (path === '/profile') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    const user = auth.user;
    if (method === 'GET') return ok(user);
    const body = await parseBody(req);
    if (typeof body.name === 'string' && body.name.trim()) user.name = body.name.trim().slice(0, 120);
    if (typeof body.email === 'string' && body.email.trim()) user.email = body.email.trim().slice(0, 160);
    if (body.preferred_language === 'sw' || body.preferred_language === 'en') user.preferred_language = body.preferred_language;
    if (typeof body.national_id === 'string') user.national_id = body.national_id.trim().slice(0, 32);
    if (body.avatar_url !== undefined) {
      const safeAvatar = safeHttpUrl(body.avatar_url);
      if (body.avatar_url && !safeAvatar) return fail('Avatar URL must be a valid http/https URL.', 422);
      user.avatar_url = safeAvatar;
    }
    return ok(user, 'Profile updated');
  }
  if (path === '/profile/default-delivery' && method === 'POST') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    const user = auth.user;
    const body = await parseBody(req);
    if (body.default_delivery_mtaa !== undefined) user.default_delivery_mtaa = String(body.default_delivery_mtaa).slice(0, 120);
    if (body.default_delivery_address !== undefined) user.default_delivery_address = String(body.default_delivery_address).slice(0, 255);
    if (
      body.default_delivery_latitude !== undefined &&
      body.default_delivery_latitude !== '' &&
      body.default_delivery_longitude !== undefined &&
      body.default_delivery_longitude !== ''
    ) {
      const coords = isValidLatLng(body.default_delivery_latitude, body.default_delivery_longitude);
      if (!coords) return fail('Coordinates must be valid latitude (-90 to 90) and longitude (-180 to 180).', 422);
      user.default_delivery_latitude = coords.lat;
      user.default_delivery_longitude = coords.lng;
    }
    return ok(user, 'Default delivery address updated');
  }

  if (path === '/delivery/drop-points' && method === 'GET') {
    const mId = sp.get('market_id');
    const items = store.deliveryDropPoints
      .filter((d) => d.is_active && (!mId || String(d.market_id) === mId))
      .map((d) => ({ ...d, market: store.markets.find((m) => m.id === d.market_id) ?? null }));
    return ok(items);
  }

  if (path === '/delivery/quote' && method === 'POST') {
    const body = await parseBody(req);
    const items = Array.isArray(body.items) ? body.items : [];
    const mode: DeliveryMode = ['pickup', 'drop_point', 'na_rider', 'sasa'].includes(body.delivery_mode)
      ? body.delivery_mode
      : 'pickup';
    const destLat = body.delivery_latitude !== undefined && body.delivery_latitude !== null && body.delivery_latitude !== '' ? Number(body.delivery_latitude) : null;
    const destLng = body.delivery_longitude !== undefined && body.delivery_longitude !== null && body.delivery_longitude !== '' ? Number(body.delivery_longitude) : null;
    const dropPointId = body.drop_point_id ? Number(body.drop_point_id) : null;

    const marketTotals = new Map<number, number>();
    const marketsById = new Map<number, any>();
    for (const item of items) {
      const prod = store.products.find((p) => p.id === Number(item.product_id));
      if (!prod) continue;
      const trader = store.traders.find((t) => t.id === prod.trader_id) ?? prod.trader;
      const market = store.markets.find((m) => m.id === trader?.market_id) ?? trader?.market;
      if (!market) continue;
      marketsById.set(market.id, market);
      const sub = Number(prod.active_price ?? prod.price) * Math.max(1, Number(item.quantity || 1));
      marketTotals.set(market.id, (marketTotals.get(market.id) ?? 0) + sub);
    }

    const baskets: any[] = [];
    let goodsTotal = 0;
    let deliveryTotal = 0;
    let anyPickupOnly = false;
    let anyHighFee = false;

    for (const [mId, gVal] of marketTotals.entries()) {
      const q = quoteMarketBasket(store, marketsById.get(mId), mode, destLat, destLng, gVal, dropPointId);
      baskets.push(q);
      goodsTotal += gVal;
      deliveryTotal += q.delivery_fee;
      if (q.pickup_only) anyPickupOnly = true;
      if (q.high_fee_warning) anyHighFee = true;
    }

    const serviceFee = goodsTotal > 200 ? 10 : 0;
    return ok({
      fee_version: getFeeVersion(store.deliverySettings),
      goods_total: Math.round(goodsTotal * 100) / 100,
      service_fee: serviceFee,
      delivery_fee: Math.round(deliveryTotal * 100) / 100,
      grand_total: Math.round((goodsTotal + serviceFee + deliveryTotal) * 100) / 100,
      pickup_only: anyPickupOnly,
      high_fee_warning: anyHighFee,
      high_fee_message: anyHighFee
        ? 'Delivery fee is more than half your goods value. You could switch to pickup, choose a drop point, or add more items.'
        : null,
      baskets,
    });
  }

  if (path === '/reservations/bulk' && method === 'POST') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    const user = auth.user;
    const body = await parseBody(req);
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) return fail('Cart is empty.', 422);
    if (items.length > 50) return fail('Too many items in a single order (max 50).', 422);

    const mode: DeliveryMode = ['pickup', 'drop_point', 'na_rider', 'sasa'].includes(body.delivery_mode)
      ? body.delivery_mode
      : body.delivery_option
        ? 'na_rider'
        : 'pickup';
    const isDelivery = mode !== 'pickup';

    const destLat = body.delivery_latitude !== undefined && body.delivery_latitude !== null && body.delivery_latitude !== '' ? Number(body.delivery_latitude) : null;
    const destLng = body.delivery_longitude !== undefined && body.delivery_longitude !== null && body.delivery_longitude !== '' ? Number(body.delivery_longitude) : null;
    const dropPointId = body.drop_point_id ? Number(body.drop_point_id) : null;

    if ((mode === 'na_rider' || mode === 'sasa') && !isValidLatLng(destLat, destLng)) {
      return fail('Valid GPS coordinates are required for rider delivery. You can also choose pickup or a drop point.', 422);
    }
    if (mode === 'drop_point' && !dropPointId) {
      return fail('Please select a drop point.', 422);
    }

    const marketTotals = new Map<number, number>();
    const marketsById = new Map<number, any>();
    let totalSubtotal = 0;

    for (const item of items) {
      const p = store.products.find((prod) => prod.id === Number(item.product_id)) ?? store.products[0];
      const sub = Number(p.active_price ?? p.price) * Math.max(1, Number(item.quantity || 1));
      totalSubtotal += sub;
      const trader = store.traders.find((t) => t.id === p.trader_id) ?? p.trader;
      const market = store.markets.find((m) => m.id === trader?.market_id) ?? trader?.market;
      if (market) {
        marketsById.set(market.id, market);
        marketTotals.set(market.id, (marketTotals.get(market.id) ?? 0) + sub);
      }
    }

    const marketQuotes = new Map<number, any>();
    let totalDeliveryFee = 0;
    for (const [mId, gVal] of marketTotals.entries()) {
      const q = quoteMarketBasket(store, marketsById.get(mId), mode, destLat, destLng, gVal, dropPointId);
      if ((mode === 'na_rider' || mode === 'sasa') && q.pickup_only) {
        return fail(`${q.market_name} is beyond the maximum delivery distance (${q.max_delivery_distance_km} km). Please choose pickup.`, 422);
      }
      marketQuotes.set(mId, q);
      totalDeliveryFee += q.delivery_fee;
    }

    const currentFeeVersion = getFeeVersion(store.deliverySettings);
    const applyServiceFee = totalSubtotal > 200;
    const serviceFeeTotal = applyServiceFee ? 10 : 0;

    if (
      isDelivery &&
      body.quoted_delivery_fee !== undefined &&
      body.quoted_delivery_fee !== null &&
      Math.abs(Number(body.quoted_delivery_fee) - totalDeliveryFee) > 0.01
    ) {
      return NextResponse.json(
        {
          success: false,
          code: 'FEE_CHANGED',
          message: 'Delivery fees changed during checkout. Please confirm the new total before paying.',
          data: {
            old_delivery_fee: Number(body.quoted_delivery_fee),
            new_delivery_fee: totalDeliveryFee,
            goods_total: totalSubtotal,
            service_fee: serviceFeeTotal,
            grand_total: totalSubtotal + serviceFeeTotal + totalDeliveryFee,
            fee_version: currentFeeVersion,
            baskets: Array.from(marketQuotes.values()),
          },
        },
        { status: 409 }
      );
    }

    const basketGroupId = `BKT-${store.nextId}`;
    const chargedMarkets = new Set<number>();
    const created = items.map((item: any, idx: number) => {
      const product = store.products.find((p) => p.id === Number(item.product_id)) ?? store.products[0];
      const trader = store.traders.find((t) => t.id === product.trader_id) ?? product.trader;
      const qty = Math.max(1, Number(item.quantity || 1));
      const unitPrice = Number(product.active_price ?? product.price);
      const serviceFee = idx === 0 && applyServiceFee ? 10 : 0;

      let deliveryFee = 0;
      let distKm: number | null = null;
      const mId = trader?.market_id;
      if (isDelivery && mId && !chargedMarkets.has(mId) && marketQuotes.has(mId)) {
        const q = marketQuotes.get(mId);
        deliveryFee = q.delivery_fee;
        distKm = q.distance_km;
        chargedMarkets.add(mId);
      }

      const id = store.nextId++;
      const code = `SM-${10400 + id}`;
      const reservation = {
        id,
        reservation_code: code,
        delivery_code: code,
        resident_id: user.id,
        trader_id: product.trader_id,
        product_id: product.id,
        quantity: qty,
        unit_price: unitPrice,
        service_fee: serviceFee,
        delivery_fee: deliveryFee,
        delivery_fee_version: currentFeeVersion,
        basket_group_id: basketGroupId,
        rider_fee: deliveryFee, // 100% of delivery fee goes to rider in demo
        system_delivery_fee: 0,
        total_amount: unitPrice * qty + serviceFee + deliveryFee,
        status: 'pending',
        delivery_option: isDelivery,
        delivery_mode: mode,
        drop_point_id: mode === 'drop_point' ? dropPointId : null,
        delivery_status: mode === 'na_rider' || mode === 'sasa' ? 'pending_assignment' : mode === 'drop_point' ? 'drop_point_pending' : null,
        delivery_rider_id: null,
        delivery_mtaa: isDelivery ? (body.delivery_mtaa ?? user.default_delivery_mtaa ?? null) : null,
        delivery_address: isDelivery ? (body.delivery_address ?? user.default_delivery_address ?? null) : null,
        delivery_landmark: isDelivery ? (body.delivery_landmark ?? null) : null,
        delivery_latitude: isDelivery ? destLat : null,
        delivery_longitude: isDelivery ? destLng : null,
        delivery_distance_km: distKm,
        delivery_gps_accuracy_m: body.delivery_gps_accuracy_m ?? null,
        notes: body.notes ?? '',
        refund_owed_amount: 0,
        sasa_upgrade_diff: 0,
        pickup_deadline: nowIso(3600 * 24 * 1000),
        ready_at: null,
        assigned_at: null,
        collected_at: null,
        unassigned_alert_sent_at: null,
        created_at: nowIso(),
        product,
        resident: user,
        trader,
      };
      store.reservations.unshift(reservation);
      return reservation;
    });
    return ok(created, 'Bulk reservations created', 201);
  }

  const unassignedMatch = path.match(/^\/reservations\/(\d+)\/unassigned-action$/);
  if (unassignedMatch && method === 'POST') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    const user = auth.user;
    const r = store.reservations.find((res) => res.id === Number(unassignedMatch[1]));
    if (!r) return fail('Reservation not found', 404);
    if (r.resident_id !== user.id && user.role !== 'admin') return fail('Forbidden', 403);
    if (r.delivery_rider_id || r.delivery_status !== 'pending_assignment') {
      return fail('A rider has already accepted this job.', 422);
    }
    const body = await parseBody(req);
    const action = String(body.action || '');
    if (action === 'wait') {
      r.unassigned_alert_sent_at = nowIso();
      return ok(r, 'We will keep looking for a rider.');
    }
    if (action === 'collect') {
      const refund = Number(r.delivery_fee || 0);
      r.delivery_option = false;
      r.delivery_mode = 'pickup';
      r.delivery_status = null;
      r.refund_owed_amount = refund;
      return ok(r, `Switched to stall pickup. KSh ${refund} recorded as refund owed.`);
    }
    if (action === 'upgrade_sasa') {
      const market = store.markets.find((m) => m.id === (r.trader?.market_id ?? 1)) ?? store.markets[0];
      const q = quoteMarketBasket(store, market, 'sasa', r.delivery_latitude, r.delivery_longitude, Number(r.unit_price) * Number(r.quantity));
      if (q.pickup_only) return fail('Beyond maximum Sasa delivery distance.', 422);
      const diff = Math.max(0, Math.round((q.delivery_fee - Number(r.delivery_fee || 0)) * 100) / 100);
      r.delivery_mode = 'sasa';
      r.sasa_upgrade_diff = diff;
      r.delivery_fee = q.delivery_fee;
      r.rider_fee = q.delivery_fee;
      r.total_amount = Number(r.total_amount || 0) + diff;
      r.delivery_fee_version = q.fee_version;
      return ok({ reservation: r, upgrade_diff: diff }, `Upgraded to Niletee Sasa. Difference to pay: KSh ${diff}.`);
    }
    return fail('Invalid action', 422);
  }

  if (path === '/reservations') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    const user = auth.user;
    if (method === 'GET') {
      const statusFilter = sp.get('status');
      const traderIds = user.role === 'trader' ? getUserTraderIds(store, user.id) : new Set<number>();
      const visible = store.reservations.filter((r) => {
        if (user.role === 'admin') return true;
        if (user.role === 'trader') return traderIds.has(r.trader_id) || r.resident_id === user.id;
        return r.resident_id === user.id;
      });
      return ok(statusFilter ? visible.filter((r) => r.status === statusFilter) : visible);
    }
    if (method === 'POST') {
      const body = await parseBody(req);
      const product = store.products.find((p) => p.id === Number(body.product_id));
      if (!product) return fail('Product not found', 404);
      const rawQty = Number(body.quantity || 1);
      if (!Number.isFinite(rawQty) || rawQty < 1 || rawQty > 1000) return fail('Quantity must be between 1 and 1000.', 422);
      const qty = Math.floor(rawQty);
      const unitPrice = Number(product.active_price ?? product.price);
      const subtotal = unitPrice * qty;
      const serviceFee = subtotal > 200 ? 10 : 0;
      let deliveryFee = 0;
      if (body.delivery_option) {
        const trader = store.traders.find((t) => t.id === product.trader_id) ?? product.trader;
        const market = store.markets.find((m) => m.id === trader?.market_id) ?? trader?.market;
        if (market) {
          const coords = isValidLatLng(body.delivery_latitude, body.delivery_longitude);
          if (coords) {
            const q = quoteMarketBasket(store, market, body.delivery_mode || 'na_rider', coords.lat, coords.lng, subtotal);
            deliveryFee = q.delivery_fee;
          }
        }
      }
      const id = store.nextId++;
      const reservation = {
        id,
        reservation_code: `SM-${10400 + id}`,
        resident_id: user.id,
        trader_id: product.trader_id,
        product_id: product.id,
        quantity: qty,
        unit_price: unitPrice,
        service_fee: serviceFee,
        delivery_fee: deliveryFee,
        rider_fee: deliveryFee > 0 ? Math.round(deliveryFee * 0.8 * 100) / 100 : 0,
        system_delivery_fee: deliveryFee > 0 ? Math.round(deliveryFee * 0.2 * 100) / 100 : 0,
        total_amount: subtotal + serviceFee + deliveryFee,
        status: 'pending',
        delivery_option: Boolean(body.delivery_option),
        delivery_mtaa: typeof body.delivery_mtaa === 'string' ? body.delivery_mtaa.slice(0, 120) : (user.default_delivery_mtaa ?? null),
        delivery_address: typeof body.delivery_address === 'string' ? body.delivery_address.slice(0, 255) : (user.default_delivery_address ?? null),
        notes: typeof body.notes === 'string' ? body.notes.slice(0, 500) : '',
        pickup_deadline: nowIso(3600 * 12 * 1000),
        created_at: nowIso(),
        product,
        resident: user,
        trader: product.trader,
      };
      store.reservations.unshift(reservation);
      return ok(reservation, 'Reservation created', 201);
    }
  }

  const resReceiptMatch = path.match(/^\/reservations\/(\d+)\/receipt$/);
  if (resReceiptMatch && method === 'GET') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    const user = auth.user;
    const r = store.reservations.find((x) => x.id === Number(resReceiptMatch[1]));
    if (!r) return fail('Reservation not found', 404);
    const traderIds = user.role === 'trader' ? getUserTraderIds(store, user.id) : new Set<number>();
    const canView =
      user.role === 'admin' ||
      r.resident_id === user.id ||
      traderIds.has(r.trader_id) ||
      r.delivery_rider_id === user.id;
    if (!canView) return fail('Forbidden', 403);
    const safeCode = String(r.reservation_code || r.id).replace(/[^a-zA-Z0-9_-]/g, '');
    const receiptText = `Soko Mtaa E-Receipt\nCode: ${safeCode}\nItem: ${r.product?.name ?? 'Produce'} x${r.quantity}\nTotal: KES ${r.total_amount}\nStatus: ${r.status}\n`;
    return new NextResponse(receiptText, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="Receipt_${safeCode}.txt"`,
      },
    });
  }

  const resMatch = path.match(/^\/reservations\/(\d+)(\/(cancel|complete|pay|status))?$/);
  if (resMatch) {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    const user = auth.user;
    const rId = Number(resMatch[1]);
    const sub = resMatch[3];
    const res = store.reservations.find((x) => x.id === rId);
    if (!res) return fail('Reservation not found', 404);
    const traderIds = user.role === 'trader' ? getUserTraderIds(store, user.id) : new Set<number>();
    const isOwner = res.resident_id === user.id;
    const isTrader = traderIds.has(res.trader_id);
    const isAdmin = user.role === 'admin';
    if (!isOwner && !isTrader && !isAdmin && res.delivery_rider_id !== user.id) {
      return fail('Forbidden', 403);
    }
    if (method === 'GET') return ok(res);
    if (sub === 'cancel') {
      if (!isOwner && !isAdmin) return fail('Forbidden', 403);
      if (res.status === 'completed' || res.status === 'cancelled') return fail('Cannot cancel this reservation.', 422);
      res.status = 'cancelled';
      return ok(res, 'Reservation cancelled');
    }
    if (sub === 'complete') {
      if (!isTrader && !isAdmin) return fail('Forbidden', 403);
      if (!['paid', 'ready'].includes(res.status)) return fail('Order must be paid or ready before completion.', 422);
      res.status = 'completed';
      return ok(res, 'Reservation completed');
    }
    if (sub === 'pay') {
      if (!isOwner && !isAdmin) return fail('Forbidden', 403);
      if (res.status !== 'pending') return fail('Only pending reservations can be paid.', 422);
      res.status = 'paid';
      return ok(res, 'Reservation paid');
    }
    const body = await parseBody(req);
    const allowedTransitions: Record<string, string[]> = {
      pending: ['cancelled'],
      paid: ['ready', 'cancelled'],
      ready: ['completed', 'cancelled'],
    };
    const nextStatus = String(body.status || '');
    if (!isAdmin && !isTrader) return fail('Forbidden', 403);
    if (!allowedTransitions[res.status]?.includes(nextStatus)) {
      return fail(`Invalid status transition from ${res.status} to ${nextStatus}.`, 422);
    }
    res.status = nextStatus;
    return ok(res, 'Reservation updated');
  }

  if (path === '/resident/dashboard/stats' && method === 'GET') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    const myRes = store.reservations.filter((r) => r.resident_id === auth.user.id);
    const myNotifs = store.notifications.filter((n) => !n.user_id || n.user_id === auth.user.id);
    return ok({
      active_reservations: myRes.filter((r) => ['pending', 'paid', 'ready'].includes(r.status)).length,
      total_reservations: myRes.length,
      unread_notifications: myNotifs.filter((n) => !n.is_read).length,
      points: 185,
    });
  }
  if (path === '/resident/menu-counts' && method === 'GET') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    const myRes = store.reservations.filter((r) => r.resident_id === auth.user.id);
    const myNotifs = store.notifications.filter((n) => !n.user_id || n.user_id === auth.user.id);
    return ok({
      reservations: myRes.filter((r) => r.status === 'pending').length,
      notifications: myNotifs.filter((n) => !n.is_read).length,
      watchlist: store.watchlist.length,
    });
  }
  if (path === '/resident/reviews' && method === 'GET') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    return ok(auth.user.role === 'admin' ? store.reviews : store.reviews.filter((r) => r.resident_id === auth.user.id));
  }
  if (path === '/resident/payments' && method === 'GET') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    return ok(auth.user.role === 'admin' ? store.payments : store.payments.filter((p) => p.user_id === auth.user.id));
  }
  if (path === '/resident/complaints') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    if (method === 'GET') {
      return ok(auth.user.role === 'admin' ? store.complaints : store.complaints.filter((c) => c.user_id === auth.user.id));
    }
    const body = await parseBody(req);
    const subject = String(body.subject || '').trim().slice(0, 160);
    const description = String(body.description || '').trim().slice(0, 2000);
    if (!subject || !description) return fail('Subject and description are required.', 422);
    const item = {
      id: store.nextId++,
      user_id: auth.user.id,
      market_id: Number(body.market_id) || 1,
      trader_id: body.trader_id ? Number(body.trader_id) : null,
      reservation_id: body.reservation_id ? Number(body.reservation_id) : null,
      category: ['trader_conduct', 'product_quality', 'payment_dispute', 'cleanliness', 'security', 'water_sanitation', 'stall_allocation', 'other'].includes(body.category)
        ? body.category
        : 'other',
      subject,
      description,
      status: 'open',
      priority: 1,
      created_at: nowIso(),
    };
    store.complaints.unshift(item);
    return ok(item, 'Complaint submitted', 201);
  }
  if (path.startsWith('/resident/wallet')) {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    if (path.includes('transactions')) return ok(store.walletTransactions);
    if (method === 'POST') return ok({ balance: 1735, status: 'completed' }, 'Wallet updated');
    return ok({ balance: 1735, currency: 'KES', transactions: store.walletTransactions });
  }

  if (path === '/watchlist') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    if (method === 'GET') return ok(store.products.filter((p) => store.watchlist.includes(p.id)));
    const body = await parseBody(req);
    const pid = Number(body.product_id);
    if (pid && !store.watchlist.includes(pid)) store.watchlist.push(pid);
    return ok({ product_id: pid }, 'Added to watchlist');
  }
  const watchMatch = path.match(/^\/watchlist\/(\d+)$/);
  if (watchMatch && method === 'DELETE') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    store.watchlist = store.watchlist.filter((id) => id !== Number(watchMatch[1]));
    return ok(null, 'Removed from watchlist');
  }

  if (path.startsWith('/payments/mpesa/')) {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    if (path.endsWith('/stkpush') && method === 'POST') {
      const body = await parseBody(req);
      if (body.type === 'product_boost') {
        const targetId = Number(body.target_id);
        const product = store.products.find((p) => p.id === targetId);
        if (!product) return fail('Product not found.', 404);
        const traderIds = getUserTraderIds(store, auth.user.id);
        if (auth.user.role !== 'admin' && !traderIds.has(product.trader_id)) {
          return fail('Forbidden: you can only boost your own products.', 403);
        }
        // Always derive price & duration from server-side active plan
        const activeAdPlan =
          store.monetizationPlans.find((pl) => pl.type === 'product_ad' && pl.is_active && pl.is_popular) ??
          store.monetizationPlans.find((pl) => pl.type === 'product_ad' && pl.is_active);
        const serverAmount = activeAdPlan ? activeAdPlan.price_kes : 50;
        const durationHours = activeAdPlan ? activeAdPlan.duration_hours : 24;
        const nowMs = Date.now();
        product.is_boosted = true;
        product.boosted_until = new Date(nowMs + durationHours * 3600 * 1000).toISOString();
        const checkoutId = `ws_CO_${nowMs}`;
        const camp: MonetizationCampaign = {
          id: store.nextId++,
          trader_id: product.trader_id,
          user_id: auth.user.id,
          product_id: product.id,
          category_id: product.category_id,
          plan_id: activeAdPlan?.id ?? 2,
          plan_type: 'product_ad',
          plan_name: activeAdPlan?.name ?? '24-Hour Sponsored Ad',
          title: product.name,
          tagline: product.description ? String(product.description).slice(0, 120) : 'Promoted product — reserve now.',
          cta_label: 'Reserve now',
          amount_paid_kes: serverAmount,
          payment_method: 'mpesa',
          payment_ref: checkoutId,
          status: 'active',
          starts_at: new Date(nowMs).toISOString(),
          ends_at: product.boosted_until,
          impressions: 0,
          clicks: 0,
          conversions: 0,
          quota_total: null,
          quota_used: 0,
          created_at: new Date(nowMs).toISOString(),
          updated_at: new Date(nowMs).toISOString(),
        };
        store.monetizationCampaigns.unshift(camp);
        return ok({
          checkout_request_id: checkoutId,
          merchant_request_id: `MR-${nowMs}`,
          amount: serverAmount,
          duration_hours: durationHours,
          response_description: `Ad boost activated for KES ${serverAmount} (${durationHours}h)`,
        }, 'M-Pesa prompt sent (preview mode)');
      }
      if (Array.isArray(body.target_ids)) {
        const targets = body.target_ids.map((id: unknown) => store.reservations.find((x) => x.id === Number(id)));
        if (targets.some((r) => !r)) return fail('One or more reservations were not found.', 404);
        if (auth.user.role !== 'admin' && targets.some((r) => r && r.resident_id !== auth.user.id)) {
          return fail('Forbidden: you can only pay for your own reservations.', 403);
        }
        for (const r of targets) {
          if (r && r.status === 'pending') r.status = 'paid';
        }
      }
      return ok({
        checkout_request_id: `ws_CO_${Date.now()}`,
        merchant_request_id: `MR-${Date.now()}`,
        response_description: 'Mock M-Pesa STK prompt accepted',
      }, 'M-Pesa prompt sent (preview mode)');
    }
    return ok({ status: 'completed', result_code: 0 });
  }

  if (path === '/notifications') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    return ok(store.notifications.filter((n) => !n.user_id || n.user_id === auth.user.id));
  }
  if (path === '/notifications/read-all' && method === 'POST') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    store.notifications.forEach((n) => {
      if (!n.user_id || n.user_id === auth.user.id) n.is_read = true;
    });
    return ok(null, 'All notifications marked as read');
  }
  const notifReadMatch = path.match(/^\/notifications\/(\d+)\/read$/);
  if (notifReadMatch) {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    const n = store.notifications.find((x) => x.id === Number(notifReadMatch[1]));
    if (!n) return fail('Notification not found', 404);
    if (n.user_id && n.user_id !== auth.user.id && auth.user.role !== 'admin') return fail('Forbidden', 403);
    n.is_read = true;
    return ok(n, 'Marked as read');
  }

  if (path === '/notices') {
    if (method === 'GET') return ok(store.notices);
    const auth = requireAdmin(req, store);
    if (auth.error) return auth.error;
    const body = await parseBody(req);
    const title = String(body.title || '').trim().slice(0, 160);
    const content = String(body.content || '').trim().slice(0, 2000);
    if (!title || !content) return fail('Title and content are required.', 422);
    const item = {
      id: store.nextId++,
      market_id: Number(body.market_id) || 1,
      created_by: auth.user.id,
      title,
      content,
      type: ['general', 'event', 'maintenance', 'promotion', 'urgent'].includes(body.type) ? body.type : 'general',
      audience: ['all', 'traders', 'residents'].includes(body.audience) ? body.audience : 'all',
      is_pinned: Boolean(body.is_pinned),
      created_at: nowIso(),
    };
    store.notices.unshift(item);
    return ok(item, 'Notice created', 201);
  }
  const resolveComplaintMatch = path.match(/^\/complaints\/(\d+)\/resolve$/);
  if (resolveComplaintMatch && (method === 'PATCH' || method === 'POST')) {
    const auth = requireAdmin(req, store);
    if (auth.error) return auth.error;
    const c = store.complaints.find((x) => x.id === Number(resolveComplaintMatch[1]));
    if (!c) return fail('Complaint not found', 404);
    const body = await parseBody(req);
    c.status = ['in_review', 'resolved', 'closed'].includes(body.status) ? body.status : 'resolved';
    c.admin_response = typeof body.admin_response === 'string' ? body.admin_response.slice(0, 2000) : 'Resolved by admin';
    c.resolved_by = auth.user.id;
    c.resolved_at = nowIso();
    return ok(c, 'Complaint updated');
  }
  if (path === '/complaints') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    if (method === 'GET') {
      return ok(auth.user.role === 'admin' ? store.complaints : store.complaints.filter((c) => c.user_id === auth.user.id));
    }
    const body = await parseBody(req);
    const subject = String(body.subject || '').trim().slice(0, 160);
    const description = String(body.description || '').trim().slice(0, 2000);
    if (!subject || !description) return fail('Subject and description are required.', 422);
    const item = {
      id: store.nextId++,
      user_id: auth.user.id,
      market_id: Number(body.market_id) || 1,
      trader_id: body.trader_id ? Number(body.trader_id) : null,
      reservation_id: body.reservation_id ? Number(body.reservation_id) : null,
      category: ['trader_conduct', 'product_quality', 'payment_dispute', 'cleanliness', 'security', 'water_sanitation', 'stall_allocation', 'other'].includes(body.category)
        ? body.category
        : 'other',
      subject,
      description,
      status: 'open',
      priority: 1,
      created_at: nowIso(),
    };
    store.complaints.unshift(item);
    return ok(item, 'Complaint submitted', 201);
  }
  if (path === '/reports' && method === 'GET') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    if (!Array.isArray(store.reports)) store.reports = [];
    return ok(auth.user.role === 'admin' ? store.reports : store.reports.filter((r) => r.user_id === auth.user.id));
  }
  if (path === '/reports/activity' && method === 'POST') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    if (!['trader', 'admin'].includes(auth.user.role)) return fail('Forbidden: trader or admin access required.', 403);
    if (!Array.isArray(store.reports)) store.reports = [];
    const body = await parseBody(req);
    const rType = ['revenue', 'activity', 'audit'].includes(String(body.type)) ? String(body.type) : 'activity';
    const rFormat = body.format === 'xlsx' ? 'xlsx' : 'pdf';
    const typeLabel: Record<string, string> = {
      revenue: 'Financial Revenue Report',
      activity: 'Market Activity Report',
      audit: 'Security Audit Report',
    };
    const report = {
      id: store.nextId++,
      user_id: auth.user.id,
      title: String(body.title || `${typeLabel[rType]} (${String(body.end_date || nowIso().slice(0, 10)).slice(0, 10)})`).slice(0, 120),
      type: rType,
      format: rFormat,
      start_date: String(body.start_date || nowIso(-86400 * 30 * 1000).slice(0, 10)).slice(0, 10),
      end_date: String(body.end_date || nowIso().slice(0, 10)).slice(0, 10),
      created_at: nowIso(),
    };
    store.reports.unshift(report);
    return ok(report, 'Report generated successfully', 201);
  }
  const reportDownloadMatch = path.match(/^\/reports\/(\d+)\/download$/);
  if (reportDownloadMatch && method === 'GET') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    const report = (store.reports || []).find((r) => r.id === Number(reportDownloadMatch[1]));
    if (!report) return fail('Report not found', 404);
    if (auth.user.role !== 'admin' && report.user_id !== auth.user.id) return fail('Forbidden', 403);
    const safeFormat = report.format === 'xlsx' ? 'xlsx' : 'pdf';
    const safeFilename = String(report.title || 'report').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'report';
    const csvRows = [
      ['Title', 'Type', 'Format', 'Start Date', 'End Date', 'Generated At'].join(','),
      [report.title, report.type, safeFormat, report.start_date, report.end_date, report.created_at]
        .map(safeCsvCell)
        .join(','),
    ].join('\n');
    return new NextResponse(csvRows, {
      status: 200,
      headers: {
        'Content-Type': safeFormat === 'xlsx' ? 'text/csv; charset=utf-8' : 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${safeFilename}.${safeFormat}"`,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }
  const reportDeleteMatch = path.match(/^\/reports\/(\d+)$/);
  if (reportDeleteMatch && method === 'DELETE') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    const report = (store.reports || []).find((r) => r.id === Number(reportDeleteMatch[1]));
    if (!report) return fail('Report not found', 404);
    if (auth.user.role !== 'admin' && report.user_id !== auth.user.id) return fail('Forbidden', 403);
    store.reports = (store.reports || []).filter((r) => r.id !== report.id);
    return ok(null, 'Report deleted');
  }

  if (path === '/trader/me' && method === 'GET') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    const trader = store.traders.find((t) => t.user_id === auth.user.id);
    if (!trader) return fail('Trader profile not found', 404);
    const market = store.markets.find((m) => m.id === trader.market_id) ?? trader.market ?? null;
    const stall = store.stalls.find((s) => s.id === trader.stall_id) ?? trader.stall ?? null;
    const user = store.users.find((u) => u.id === trader.user_id) ?? trader.user ?? null;
    return ok({ ...trader, market, stall, user });
  }
  if (path === '/trader/setup' || path === '/trader/update') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    const authUser = auth.user;
    if (path === '/trader/setup' && authUser.role !== 'resident' && authUser.role !== 'trader') {
      return fail('Forbidden: only resident or trader accounts can set up a stall.', 403);
    }
    const body = await parseBody(req);
    const trader = store.traders.find((t) => t.user_id === authUser.id);
    if (!trader) return fail('Trader profile not found', 404);
    const market = store.markets.find((m) => m.id === Number(body.market_id ?? trader.market_id)) ?? trader.market ?? null;
    const isManaged = path === '/trader/update' && trader.stall_type === 'managed';

    // Strict allowlist — never allow modifying verification_status, average_rating, user_id, or id
    if (typeof body.business_name === 'string' && body.business_name.trim()) trader.business_name = body.business_name.trim().slice(0, 120);
    if (typeof body.business_name_sw === 'string') trader.business_name_sw = body.business_name_sw.trim().slice(0, 120);
    if (typeof body.description === 'string') trader.description = body.description.trim().slice(0, 1000);
    if (typeof body.mpesa_number === 'string') trader.mpesa_number = body.mpesa_number.trim().slice(0, 20);
    if (typeof body.opening_time === 'string') trader.opening_time = body.opening_time.trim().slice(0, 5);
    if (typeof body.closing_time === 'string') trader.closing_time = body.closing_time.trim().slice(0, 5);
    if (body.is_open !== undefined) trader.is_open = Boolean(body.is_open);
    if (body.avatar_url !== undefined) {
      const u = safeHttpUrl(body.avatar_url);
      if (body.avatar_url && !u) return fail('Invalid avatar URL.', 422);
      trader.avatar_url = u;
    }
    if (body.banner_url !== undefined) {
      const u = safeHttpUrl(body.banner_url);
      if (body.banner_url && !u) return fail('Invalid banner URL.', 422);
      trader.banner_url = u;
    }
    if (body.permit_image_url !== undefined) {
      const u = safeHttpUrl(body.permit_image_url);
      if (body.permit_image_url && !u) return fail('Invalid permit URL.', 422);
      trader.permit_image_url = u;
    }

    if (isManaged) {
      // Managed traders cannot overwrite their own coordinates; lock them to the allocated market center
      if (market && market.latitude !== undefined && market.longitude !== undefined) {
        trader.latitude = Number(market.latitude);
        trader.longitude = Number(market.longitude);
      }
    } else if (body.latitude !== undefined && body.latitude !== '' && body.longitude !== undefined && body.longitude !== '') {
      const coords = isValidLatLng(body.latitude, body.longitude);
      if (!coords) return fail('Coordinates must be valid latitude (-90 to 90) and longitude (-180 to 180).', 422);
      trader.latitude = coords.lat;
      trader.longitude = coords.lng;
    }

    if (path === '/trader/setup' && authUser.role === 'resident') {
      authUser.role = 'trader';
    }

    const resolvedMarket = store.markets.find((m) => m.id === trader.market_id) ?? market ?? null;
    const stall = store.stalls.find((s) => s.id === trader.stall_id) ?? trader.stall ?? null;
    const user = store.users.find((u) => u.id === trader.user_id) ?? trader.user ?? null;
    store.products.forEach((p) => {
      if (p.trader_id === trader.id) {
        p.trader = { ...trader, market: resolvedMarket, stall };
      }
    });
    return ok({ ...trader, market: resolvedMarket, stall, user }, 'Trader profile updated');
  }
  if ((path === '/trader/stats' || path === '/trader/analytics/stats') && method === 'GET') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    if (auth.user.role !== 'trader' && auth.user.role !== 'admin') return fail('Forbidden: trader access only.', 403);
    const traderIds = getUserTraderIds(store, auth.user.id);
    const myTrader = store.traders.find((t) => t.user_id === auth.user.id);
    const myRes = auth.user.role === 'admin' ? store.reservations : store.reservations.filter((r) => traderIds.has(r.trader_id));
    const myProds = auth.user.role === 'admin' ? store.products : store.products.filter((p) => traderIds.has(p.trader_id));
    return ok({
      total_revenue: 18450,
      pending_reservations: myRes.filter((r) => r.status === 'pending').length,
      completed_reservations: myRes.filter((r) => r.status === 'completed').length + 14,
      low_stock_items: myProds.filter((p) => p.stock_status === 'low').length,
      out_of_stock_items: myProds.filter((p) => p.stock_status === 'out_of_stock').length,
      profile_views: myTrader?.profile_views ?? 0,
      growth: '+12.4%',
    });
  }
  if (path.startsWith('/trader/analytics')) {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    if (auth.user.role !== 'trader' && auth.user.role !== 'admin') return fail('Forbidden: trader access only.', 403);
    if (path.includes('trends')) {
      const trends = buildTrends(7);
      return ok({
        trends,
        summary: {
          peak_revenue: Math.max(...trends.map((t) => t.total)),
          average_daily: Math.round(trends.reduce((s, t) => s + t.total, 0) / trends.length),
          total_period: trends.reduce((s, t) => s + t.total, 0),
          forecasted_growth: 11.8,
        },
      });
    }
    const traderIds = getUserTraderIds(store, auth.user.id);
    const myProds = auth.user.role === 'admin' ? store.products : store.products.filter((p) => traderIds.has(p.trader_id));
    if (path.includes('products')) return ok(myProds.slice(0, 5));
    return ok({ trends: buildTrends(7), top_products: myProds.slice(0, 5) });
  }
  const traderReadyMatch = path.match(/^\/trader\/reservations\/(\d+)\/ready$/);
  if (traderReadyMatch && method === 'POST') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    if (auth.user.role !== 'trader' && auth.user.role !== 'admin') return fail('Forbidden: trader access only.', 403);
    const r = store.reservations.find((item) => item.id === Number(traderReadyMatch[1]));
    if (!r) return fail('Reservation not found', 404);
    const traderIds = getUserTraderIds(store, auth.user.id);
    if (auth.user.role !== 'admin' && !traderIds.has(r.trader_id)) return fail('Forbidden', 403);
    r.status = 'ready';
    r.ready_at = nowIso();
    return ok(r, 'Order marked ready');
  }
  if (path === '/trader/reservations/recent' || path === '/trader/reservations') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    if (auth.user.role !== 'trader' && auth.user.role !== 'admin') return fail('Forbidden: trader access only.', 403);
    const traderIds = getUserTraderIds(store, auth.user.id);
    return ok(auth.user.role === 'admin' ? store.reservations : store.reservations.filter((r) => traderIds.has(r.trader_id)));
  }
  if (path === '/trader/reviews' || path.startsWith('/trader/reviews/')) {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    const traderIds = getUserTraderIds(store, auth.user.id);
    return ok(auth.user.role === 'admin' ? store.reviews : store.reviews.filter((r) => traderIds.has(r.trader_id)));
  }
  if (path === '/trader/complaints') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    const traderIds = getUserTraderIds(store, auth.user.id);
    return ok(auth.user.role === 'admin' ? store.complaints : store.complaints.filter((c) => traderIds.has(c.trader_id)));
  }
  if (path.startsWith('/trader/wallet')) {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    if (auth.user.role !== 'trader' && auth.user.role !== 'admin') return fail('Forbidden: trader access only.', 403);
    if (path.includes('transactions')) return ok(store.walletTransactions);
    return ok({ balance: 14200, currency: 'KES', transactions: store.walletTransactions });
  }
  if (path === '/fees' || path.startsWith('/fees/')) {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    const traderIds = getUserTraderIds(store, auth.user.id);
    return ok(auth.user.role === 'admin' ? store.marketFees : store.marketFees.filter((f) => traderIds.has(f.trader_id)));
  }
  if (path === '/trader/stalls/available' && method === 'GET') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    return ok(store.stalls.filter((s) => s.status === 'available'));
  }
  if (path === '/trader/stall-application') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    const myTrader = store.traders.find((t) => t.user_id === auth.user.id);
    if (method === 'GET') {
      const traderIds = getUserTraderIds(store, auth.user.id);
      return ok(auth.user.role === 'admin' ? store.applications : store.applications.filter((a) => traderIds.has(a.trader_id)));
    }
    if (!myTrader) return fail('Trader profile not found', 404);
    const body = await parseBody(req);
    const item = {
      id: store.nextId++,
      trader_id: myTrader.id,
      market_id: Number(body.market_id) || myTrader.market_id || 1,
      preferred_stall_id: body.preferred_stall_id ? Number(body.preferred_stall_id) : null,
      preferred_zone: typeof body.preferred_zone === 'string' ? body.preferred_zone.slice(0, 10) : null,
      motivation: String(body.motivation || '').slice(0, 1000),
      status: 'pending',
      created_at: nowIso(),
    };
    store.applications.unshift(item);
    return ok(item, 'Application submitted', 201);
  }
  if (path === '/trader/settings' || path === '/trader/mpesa-integration') {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    if (auth.user.role !== 'trader' && auth.user.role !== 'admin') return fail('Forbidden: trader access only.', 403);
    if (method === 'GET') return ok({ is_open: true, opening_time: '06:00', closing_time: '18:30', mpesa_number: '0722334455' });
    const body = await parseBody(req);
    const safeSettings = {
      ...(body.is_open !== undefined ? { is_open: Boolean(body.is_open) } : {}),
      ...(typeof body.opening_time === 'string' ? { opening_time: body.opening_time.slice(0, 5) } : {}),
      ...(typeof body.closing_time === 'string' ? { closing_time: body.closing_time.slice(0, 5) } : {}),
      ...(typeof body.mpesa_number === 'string' ? { mpesa_number: body.mpesa_number.slice(0, 20) } : {}),
    };
    return ok(safeSettings, 'Settings saved');
  }

  if (path === '/products') {
    if (method === 'GET') return ok(store.products);
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    if (auth.user.role !== 'trader' && auth.user.role !== 'admin') return fail('Forbidden: trader access required.', 403);
    const myTrader = store.traders.find((t) => t.user_id === auth.user.id) ?? (auth.user.role === 'admin' ? store.traders[0] : null);
    if (!myTrader) return fail('Trader profile not found', 404);
    const body = await parseBody(req);
    const cat = store.categories.find((c) => c.id === Number(body.category_id)) ?? store.categories[0];
    const stockQty = Math.min(100000, Math.max(0, Math.floor(Number(body.stock_quantity ?? 10))));
    const price = Math.max(1, Number(body.price || 100));
    const item = {
      id: store.nextId++,
      trader_id: myTrader.id,
      category_id: cat.id,
      name: String(body.name || 'New Product').slice(0, 120),
      name_sw: typeof body.name_sw === 'string' ? body.name_sw.slice(0, 120) : null,
      description: String(body.description || '').slice(0, 1000),
      price,
      active_price: price,
      unit: String(body.unit || 'piece').slice(0, 40),
      stock_quantity: stockQty,
      stock_status: stockQty === 0 ? 'out_of_stock' : stockQty <= 5 ? 'low' : 'available',
      image_url: safeHttpUrl(body.image_url),
      is_active: true,
      is_boosted: false,
      total_reservations: 0,
      category: cat,
      trader: myTrader,
    };
    store.products.unshift(item);
    return ok(item, 'Product created', 201);
  }
  const prodMatch = path.match(/^\/products\/(\d+)$/);
  if (prodMatch) {
    const idx = store.products.findIndex((p) => p.id === Number(prodMatch[1]));
    if (idx === -1) return fail('Product not found', 404);
    if (method === 'GET') return ok(store.products[idx]);
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    const traderIds = getUserTraderIds(store, auth.user.id);
    if (auth.user.role !== 'admin' && !traderIds.has(store.products[idx].trader_id)) {
      return fail('Forbidden: you do not own this product.', 403);
    }
    if (method === 'PUT' || method === 'PATCH') {
      const body = await parseBody(req);
      const current = store.products[idx];
      const updated = { ...current };
      if (typeof body.name === 'string' && body.name.trim()) updated.name = body.name.trim().slice(0, 120);
      if (typeof body.name_sw === 'string') updated.name_sw = body.name_sw.trim().slice(0, 120);
      if (typeof body.description === 'string') updated.description = body.description.trim().slice(0, 1000);
      if (typeof body.unit === 'string' && body.unit.trim()) updated.unit = body.unit.trim().slice(0, 40);
      if (body.category_id !== undefined) updated.category_id = Number(body.category_id);
      if (body.price !== undefined && Number.isFinite(Number(body.price)) && Number(body.price) >= 0) {
        updated.price = Number(body.price);
        updated.active_price = Number(body.price);
      }
      if (body.stock_quantity !== undefined && Number.isFinite(Number(body.stock_quantity))) {
        const q = Math.min(100000, Math.max(0, Math.floor(Number(body.stock_quantity))));
        updated.stock_quantity = q;
        updated.stock_status = q === 0 ? 'out_of_stock' : q <= 5 ? 'low' : 'available';
      }
      if (body.is_active !== undefined) updated.is_active = Boolean(body.is_active);
      if (body.image_url !== undefined) updated.image_url = safeHttpUrl(body.image_url);
      store.products[idx] = updated;
      return ok(updated, 'Product updated');
    }
    if (method === 'DELETE') {
      store.products.splice(idx, 1);
      return ok(null, 'Product deleted');
    }
  }

  // ── Delivery Rider Routes (strict role check + privacy stripping) ────────
  if (path.startsWith('/delivery/')) {
    runDeliveryHousekeeping(store);
    const authUser = getAuthUser(req, store);
    if (!authUser) return fail('Unauthenticated', 401);
    if (authUser.role !== 'delivery') return fail('Forbidden: rider access only.', 403);

    let profile = store.riderProfiles.find((p) => p.user_id === authUser.id);
    if (!profile) {
      profile = {
        id: store.nextId++,
        user_id: authUser.id,
        vehicle_type: 'foot',
        license_plate: null,
        license_number: null,
        id_document_url: null,
        id_front_url: null,
        id_back_url: null,
        face_verification_url: null,
        license_image_url: null,
        referee_name: null,
        referee_phone: null,
        insurance_number: null,
        insurance_expiry: null,
        has_helmet: false,
        has_reflector: false,
        verification_status: 'not_submitted',
        is_available: false,
        is_suspended: false,
        suspended_reason: null,
        earnings_balance: 0,
        completed_deliveries_count: 0,
        latitude: -1.2874,
        longitude: 36.8358,
        kyc_submitted_at: null,
      };
      store.riderProfiles.push(profile);
    }

    if (path === '/delivery/profile' && method === 'GET') {
      return ok(profile);
    }

    if (path === '/delivery/stats' && method === 'GET') {
      const activeOrders = store.reservations.filter(
        (r) => r.delivery_rider_id === authUser.id && ['assigned', 'picked_up', 'in_transit'].includes(r.delivery_status)
      );
      const completedCount = store.reservations.filter(
        (r) => r.delivery_rider_id === authUser.id && r.delivery_status === 'delivered'
      ).length;
      const myTx = store.deliveryTransactions.filter((t) => t.user_id === authUser.id);
      const todayEarnings = myTx.reduce((s, t) => s + Number(t.amount || 0), 0);
      return ok({
        profile,
        completed_deliveries: Math.max(completedCount, profile.completed_deliveries_count),
        active_deliveries: activeOrders.length,
        load_limit: getRiderLoadLimit(profile, store.deliverySettings),
        range_km: getRiderRangeKm(profile, store.deliverySettings),
        is_new_rider: isNewRider(profile, store.deliverySettings),
        new_rider_value_limit: getSettingNum(store.deliverySettings, 'new_rider_value_limit', 1000),
        recent_transactions: myTx.slice(0, 20),
        active_orders: activeOrders,
        suggested_stops: suggestStopOrder(activeOrders, profile.latitude, profile.longitude),
        today_earnings: todayEarnings,
        total_earnings: profile.earnings_balance,
      });
    }

    if ((path === '/delivery/orders' || path === '/delivery/pending-shipments') && method === 'GET') {
      const jobs = store.reservations
        .filter(
          (r) =>
            r.delivery_option &&
            ['na_rider', 'sasa'].includes(r.delivery_mode) &&
            r.status === 'ready' &&
            r.delivery_status === 'pending_assignment' &&
            !r.delivery_rider_id
        )
        .map((r) => serializeForJobBoard(r, store.markets, store.products));
      return ok(jobs, 'Available delivery jobs retrieved.');
    }

    if (path === '/delivery/heading-to' && method === 'POST') {
      const body = await parseBody(req);
      const curLat = Number(body.current_lat);
      const curLng = Number(body.current_lng);
      const destLat = Number(body.dest_lat);
      const destLng = Number(body.dest_lng);
      if (!Number.isFinite(curLat) || !Number.isFinite(curLng) || !Number.isFinite(destLat) || !Number.isFinite(destLng)) {
        return fail('Valid current and destination coordinates are required.', 422);
      }
      const detourLimit = getSettingNum(store.deliverySettings, 'heading_detour_km', 1.0);
      const directDist = haversineKm(curLat, curLng, destLat, destLng);

      const matches = store.reservations
        .filter(
          (r) =>
            r.delivery_option &&
            r.delivery_mode === 'na_rider' &&
            r.status === 'ready' &&
            r.delivery_status === 'pending_assignment' &&
            !r.delivery_rider_id
        )
        .map((r) => {
          const market = store.markets.find((m) => m.id === (r.trader?.market_id ?? 1)) ?? r.trader?.market;
          const mLat = Number(market?.latitude || 0);
          const mLng = Number(market?.longitude || 0);
          const cLat = Number(r.delivery_latitude || 0);
          const cLng = Number(r.delivery_longitude || 0);
          if (!mLat || !cLat) return null;
          const via = haversineKm(curLat, curLng, mLat, mLng) + haversineKm(mLat, mLng, cLat, cLng) + haversineKm(cLat, cLng, destLat, destLng);
          const detour_km = Math.round(Math.max(0, via - directDist) * 100) / 100;
          return { ...serializeForJobBoard(r, store.markets, store.products), detour_km };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null && item.detour_km <= detourLimit)
        .sort((a, b) => a.detour_km - b.detour_km);

      return ok({ detour_limit_km: detourLimit, jobs: matches });
    }

    if (path === '/delivery/orders/accept-batch' && method === 'POST') {
      const body = await parseBody(req);
      const ids: number[] = Array.isArray(body.order_ids) ? body.order_ids.map(Number) : [];
      if (ids.length === 0) return fail('Select at least one job.', 422);

      const active = store.reservations.filter(
        (r) => r.delivery_rider_id === authUser.id && ['assigned', 'picked_up', 'in_transit'].includes(r.delivery_status)
      );
      const targetOrders = ids.map((id) => store.reservations.find((r) => r.id === id));
      if (targetOrders.some((o) => !o)) return fail('One or more selected jobs were not found.', 404);

      // Atomic pre-validation before mutating any order
      const simulatedActive = [...active];
      for (const order of targetOrders) {
        const check = canRiderAcceptJob(profile, order, simulatedActive, store.deliverySettings);
        if (!check.ok) return fail(check.reason, 422);
        simulatedActive.push(order);
      }

      const tsNow = nowIso();
      for (const order of targetOrders) {
        order.delivery_rider_id = authUser.id;
        order.delivery_status = 'assigned';
        order.assigned_at = tsNow;
      }
      return ok(targetOrders, `${targetOrders.length} job(s) accepted.`);
    }

    const acceptMatch = path.match(/^\/delivery\/orders\/(\d+)\/accept$/);
    if (acceptMatch && method === 'POST') {
      const order = store.reservations.find((r) => r.id === Number(acceptMatch[1]));
      if (!order) return fail('Order not found', 404);
      const active = store.reservations.filter(
        (r) => r.delivery_rider_id === authUser.id && ['assigned', 'picked_up', 'in_transit'].includes(r.delivery_status)
      );
      const check = canRiderAcceptJob(profile, order, active, store.deliverySettings);
      if (!check.ok) return fail(check.reason, 422);

      order.delivery_rider_id = authUser.id;
      order.delivery_status = 'assigned';
      order.assigned_at = nowIso();
      return ok(order, 'Job accepted successfully.');
    }

    const pickupMatch = path.match(/^\/delivery\/orders\/(\d+)\/pickup$/);
    if (pickupMatch && method === 'POST') {
      const order = store.reservations.find((r) => r.id === Number(pickupMatch[1]));
      if (!order) return fail('Order not found', 404);
      if (order.delivery_rider_id !== authUser.id) return fail('Not assigned to you.', 403);
      if (order.delivery_status !== 'assigned') return fail('Order must be assigned before collecting.', 422);
      order.delivery_status = 'picked_up';
      order.collected_at = nowIso();
      return ok(order, 'Order marked as collected.');
    }

    const arriveMatch = path.match(/^\/delivery\/orders\/(\d+)\/notify-arrival$/);
    if (arriveMatch && method === 'POST') {
      const order = store.reservations.find((r) => r.id === Number(arriveMatch[1]));
      if (!order) return fail('Order not found', 404);
      if (order.delivery_rider_id !== authUser.id) return fail('Not assigned to you.', 403);
      return ok(null, 'Arrival alert sent to customer (demo SMS simulated).');
    }

    const completeMatch = path.match(/^\/delivery\/orders\/(\d+)\/complete$/);
    if (completeMatch && method === 'POST') {
      const body = await parseBody(req);
      const order = store.reservations.find((r) => r.id === Number(completeMatch[1]));
      if (!order) return fail('Order not found', 404);
      if (order.delivery_rider_id !== authUser.id) return fail('Not assigned to you.', 403);
      const entered = String(body.pickup_code || '').trim().toUpperCase();
      const expected = String(order.delivery_code || order.reservation_code || '').toUpperCase();
      if (!entered || entered !== expected) {
        return fail('Incorrect delivery code. Please check with the customer.', 422);
      }
      const payout = Math.round(Number(order.delivery_fee || 0) * 100) / 100;
      order.delivery_status = 'delivered';
      order.status = 'completed';
      order.rider_fee = payout;
      order.system_delivery_fee = 0;
      order.picked_up_at = nowIso();
      profile.earnings_balance = Math.round((profile.earnings_balance + payout) * 100) / 100;
      profile.completed_deliveries_count = Number(profile.completed_deliveries_count || 0) + 1;
      store.deliveryTransactions.unshift({
        id: store.nextId++,
        user_id: authUser.id,
        reservation_id: order.id,
        amount: payout,
        platform_commission: 0,
        type: 'credit',
        created_at: nowIso(),
        reservation: { reservation_code: order.reservation_code, product: order.product },
      });
      return ok(order, `Delivery complete! KSh ${payout} credited (100% fee).`);
    }

    if (path === '/delivery/toggle-availability' && method === 'POST') {
      if (profile.is_suspended && !profile.is_available) return fail('Suspended riders cannot go online.', 403);
      profile.is_available = !profile.is_available;
      return ok(profile, profile.is_available ? 'You are now online.' : 'You are now offline.');
    }

    if (path === '/delivery/update-location' && method === 'POST') {
      const body = await parseBody(req);
      profile.latitude = Number(body.latitude);
      profile.longitude = Number(body.longitude);
      return ok(profile, 'Location updated.');
    }

    if (path === '/delivery/kyc' && method === 'POST') {
      const body = await parseBody(req);
      const vType = ['foot', 'bicycle', 'boda'].includes(String(body.vehicle_type)) ? body.vehicle_type : 'foot';
      if (!body.referee_name || !body.referee_phone) {
        return fail('Local referee name and phone are required.', 422);
      }
      if (vType === 'boda') {
        if (!body.license_number || !body.license_plate || !body.insurance_number || !body.insurance_expiry) {
          return fail('Boda riders must provide licence plate, licence number, insurance number, and expiry.', 422);
        }
        if (!body.has_helmet || !body.has_reflector) {
          return fail('Boda riders must confirm helmet and reflector safety gear.', 422);
        }
      }
      Object.assign(profile, {
        vehicle_type: vType,
        id_front_url: body.id_front_url ?? profile.id_front_url,
        id_back_url: body.id_back_url ?? profile.id_back_url,
        face_verification_url: body.face_verification_url ?? profile.face_verification_url,
        license_image_url: body.license_image_url ?? profile.license_image_url,
        license_plate: body.license_plate ?? null,
        license_number: body.license_number ?? null,
        insurance_number: body.insurance_number ?? null,
        insurance_expiry: body.insurance_expiry ?? null,
        has_helmet: Boolean(body.has_helmet),
        has_reflector: Boolean(body.has_reflector),
        referee_name: String(body.referee_name),
        referee_phone: String(body.referee_phone),
        verification_status: 'pending',
        kyc_submitted_at: nowIso(),
      });
      return ok(profile, 'KYC submitted for admin review.');
    }

    if (path.startsWith('/delivery/wallet')) {
      return ok({ balance: profile.earnings_balance, currency: 'KES', transactions: store.deliveryTransactions.filter((t) => t.user_id === authUser.id) });
    }
    return ok({ success: true }, 'Delivery updated');
  }

  // ── Admin-only guard for /admin/delivery-settings & /admin/delivery-riders ──
  if (path.startsWith('/admin/delivery-settings') || path.startsWith('/admin/delivery-riders')) {
    const authUser = getAuthUser(req, store);
    if (!authUser) return fail('Unauthenticated', 401);
    if (authUser.role !== 'admin') return fail('Forbidden: admin access only.', 403);

    if (path === '/admin/delivery-settings' && method === 'GET') {
      runDeliveryHousekeeping(store);
      return ok({
        bands: [...store.deliveryFeeBands].sort((a, b) => a.min_km - b.min_km),
        settings: store.deliverySettings,
        drop_points: store.deliveryDropPoints.map((d) => ({ ...d, market: store.markets.find((m) => m.id === d.market_id) ?? null })),
        markets: store.markets.map((m) => ({
          id: m.id,
          name: m.name,
          estate: m.estate,
          location: m.location,
          latitude: m.latitude,
          longitude: m.longitude,
          is_active: m.is_active,
        })),
        riders: store.riderProfiles.map((p) => ({
          ...p,
          user: store.users.find((u) => u.id === p.user_id) ?? null,
        })),
        audit_logs: store.deliveryFeeAuditLogs.slice(0, 100),
        fee_version: getFeeVersion(store.deliverySettings),
      });
    }

    if (path === '/admin/delivery-settings/bands' && method === 'PUT') {
      const body = await parseBody(req);
      const res = validateBands(body.bands);
      if (!res.ok) return fail(res.error, 422);

      const oldBands = JSON.stringify(store.deliveryFeeBands);
      store.deliveryFeeBands = res.bands.map((b, idx) => ({ ...b, id: idx + 1 }));
      const nextVer = getFeeVersion(store.deliverySettings) + 1;
      const verItem = store.deliverySettings.find((s) => s.key === 'fee_version');
      if (verItem) {
        verItem.value = String(nextVer);
        verItem.updated_by = authUser.id;
        verItem.updated_at = nowIso();
      } else {
        store.deliverySettings.push({ key: 'fee_version', value: String(nextVer), label: 'Current Delivery Fee Version', updated_by: authUser.id, updated_at: nowIso() });
      }
      recordDeliveryAudit(store, authUser, 'band', null, 'fee_bands', oldBands, JSON.stringify(store.deliveryFeeBands));
      return ok({ bands: store.deliveryFeeBands, fee_version: nextVer }, 'Delivery fee bands updated.');
    }

    if (path === '/admin/delivery-settings' && method === 'PUT') {
      const body = await parseBody(req);
      const input = body.settings && typeof body.settings === 'object' ? body.settings : body;
      const allowed = [
        'foot_range_km',
        'bicycle_range_km',
        'boda_range_km',
        'foot_load_limit',
        'bicycle_load_limit',
        'boda_load_limit',
        'heading_detour_km',
        'collect_timeout_minutes',
        'ready_wait_alert_minutes',
        'new_rider_value_limit',
        'new_rider_min_completed',
      ];
      for (const key of allowed) {
        if (!(key in input)) continue;
        const raw = input[key];
        if (raw === null || raw === '' || !Number.isFinite(Number(raw)) || Number(raw) < 0) {
          return fail(`Setting '${key}' must be a non-negative number.`, 422);
        }
        const newVal = String(raw);
        const existing = store.deliverySettings.find((s) => s.key === key);
        const oldVal = existing?.value ?? null;
        if (oldVal !== newVal) {
          if (existing) {
            existing.value = newVal;
            existing.updated_by = authUser.id;
            existing.updated_at = nowIso();
          } else {
            store.deliverySettings.push({ key, value: newVal, label: key, updated_by: authUser.id, updated_at: nowIso() });
          }
          recordDeliveryAudit(store, authUser, 'setting', null, key, oldVal, newVal);
        }
      }
      return ok(store.deliverySettings, 'Delivery settings saved.');
    }

    if (path === '/admin/delivery-settings/drop-points' && method === 'POST') {
      const body = await parseBody(req);
      if (!body.name || !body.market_id) return fail('Drop point name and market are required.', 422);
      const dp: DeliveryDropPoint = {
        id: store.nextId++,
        market_id: Number(body.market_id),
        name: String(body.name),
        area: String(body.area || ''),
        landmark: String(body.landmark || ''),
        latitude: Number(body.latitude || 0),
        longitude: Number(body.longitude || 0),
        is_active: body.is_active !== false,
      };
      store.deliveryDropPoints.push(dp);
      recordDeliveryAudit(store, authUser, 'drop_point', dp.id, 'created', null, JSON.stringify(dp));
      return ok({ ...dp, market: store.markets.find((m) => m.id === dp.market_id) ?? null }, 'Drop point created.', 201);
    }

    const dpMatch = path.match(/^\/admin\/delivery-settings\/drop-points\/(\d+)$/);
    if (dpMatch) {
      const idx = store.deliveryDropPoints.findIndex((d) => d.id === Number(dpMatch[1]));
      if (idx === -1) return fail('Drop point not found', 404);
      if (method === 'DELETE') {
        const [removed] = store.deliveryDropPoints.splice(idx, 1);
        recordDeliveryAudit(store, authUser, 'drop_point', removed.id, 'deleted', JSON.stringify(removed), null);
        return ok(null, 'Drop point deleted.');
      }
      if (method === 'PUT' || method === 'PATCH') {
        const body = await parseBody(req);
        const old = JSON.stringify(store.deliveryDropPoints[idx]);
        Object.assign(store.deliveryDropPoints[idx], {
          ...(body.name !== undefined ? { name: String(body.name) } : {}),
          ...(body.area !== undefined ? { area: String(body.area) } : {}),
          ...(body.landmark !== undefined ? { landmark: String(body.landmark) } : {}),
          ...(body.latitude !== undefined ? { latitude: Number(body.latitude) } : {}),
          ...(body.longitude !== undefined ? { longitude: Number(body.longitude) } : {}),
          ...(body.is_active !== undefined ? { is_active: Boolean(body.is_active) } : {}),
        });
        recordDeliveryAudit(store, authUser, 'drop_point', store.deliveryDropPoints[idx].id, 'updated', old, JSON.stringify(store.deliveryDropPoints[idx]));
        return ok(store.deliveryDropPoints[idx], 'Drop point updated.');
      }
    }

    const mktCoordMatch = path.match(/^\/admin\/delivery-settings\/markets\/(\d+)$/);
    if (mktCoordMatch && method === 'PUT') {
      const mkt = store.markets.find((m) => m.id === Number(mktCoordMatch[1]));
      if (!mkt) return fail('Market not found', 404);
      const body = await parseBody(req);
      const lat = Number(body.latitude);
      const lng = Number(body.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return fail('Valid coordinates required.', 422);
      const old = `${mkt.latitude},${mkt.longitude}`;
      mkt.latitude = lat;
      mkt.longitude = lng;
      recordDeliveryAudit(store, authUser, 'market', mkt.id, 'coordinates', old, `${lat},${lng}`);
      return ok(mkt, 'Market coordinates updated.');
    }

    if (path === '/admin/delivery-settings/audit-logs' && method === 'GET') {
      return ok(store.deliveryFeeAuditLogs.slice(0, 200));
    }

    if (path === '/admin/delivery-riders' && method === 'GET') {
      return ok(
        store.riderProfiles.map((p) => {
          const u = store.users.find((usr) => usr.id === p.user_id);
          return { ...p, name: u?.name, phone: u?.phone, email: u?.email, user: u ?? null };
        })
      );
    }

    const riderActionMatch = path.match(/^\/admin\/delivery-riders\/(\d+)\/(verify|reject|suspend|unsuspend)$/);
    if (riderActionMatch && method === 'PATCH') {
      const profile = store.riderProfiles.find((p) => p.id === Number(riderActionMatch[1]));
      if (!profile) return fail('Rider profile not found', 404);
      const action = riderActionMatch[2];
      const body = await parseBody(req);
      if (action === 'verify') {
        const old = profile.verification_status;
        profile.verification_status = 'verified';
        recordDeliveryAudit(store, authUser, 'rider', profile.id, 'verification_status', old, 'verified');
        return ok(profile, 'Rider approved.');
      }
      if (action === 'reject') {
        const old = profile.verification_status;
        profile.verification_status = 'rejected';
        recordDeliveryAudit(store, authUser, 'rider', profile.id, 'verification_status', old, 'rejected');
        return ok(profile, 'Rider rejected.');
      }
      if (action === 'suspend') {
        profile.is_suspended = true;
        profile.is_available = false;
        profile.suspended_reason = String(body.reason || 'Suspended by admin');
        recordDeliveryAudit(store, authUser, 'rider', profile.id, 'is_suspended', 'false', `true (${profile.suspended_reason})`);
        return ok(profile, 'Rider suspended.');
      }
      if (action === 'unsuspend') {
        profile.is_suspended = false;
        profile.suspended_reason = null;
        recordDeliveryAudit(store, authUser, 'rider', profile.id, 'is_suspended', 'true', 'false');
        return ok(profile, 'Rider reinstated.');
      }
    }
  }

  // ── Admin-only guard for all remaining /admin/* routes ──────────────────
  if (path.startsWith('/admin/')) {
    const adminAuth = requireAdmin(req, store);
    if (adminAuth.error) return adminAuth.error;
  }

  if (path === '/admin/stats' && method === 'GET') {
    return ok({
      total_markets: store.markets.length,
      total_stalls: store.stalls.length,
      occupied_stalls: store.stalls.filter((s) => s.status === 'occupied').length,
      total_traders: store.traders.length,
      verified_traders: store.traders.filter((t) => t.verification_status === 'verified').length,
      pending_traders: store.traders.filter((t) => t.verification_status === 'pending').length,
      total_users: store.users.length,
      total_reservations: store.reservations.length,
      open_complaints: store.complaints.filter((c) => c.status === 'open').length,
      total_revenue: 148500,
      monthly_fees_collected: 42000,
      occupancy_rate: 71,
    });
  }
  if (path === '/admin/menu-counts' && method === 'GET') {
    return ok({
      applications: store.applications.filter((a) => a.status === 'pending').length,
      complaints: store.complaints.filter((c) => c.status === 'open').length,
      traders: store.traders.filter((t) => t.verification_status === 'pending').length,
    });
  }
  if (path === '/admin/trends' && method === 'GET') return ok(buildTrends(7));
  if (path === '/admin/activity' && method === 'GET') return ok(store.auditLogs);
  if (path === '/admin/traffic-stats' && method === 'GET') {
    return ok({
      active_now: 14,
      today_visits: 328,
      weekly_visits: 2140,
      top_pages: [
        { path: '/', visits: 142 },
        { path: '/resident', visits: 98 },
        { path: '/resident/search', visits: 64 },
      ],
    });
  }
  if (path === '/admin/map-data' && method === 'GET') return ok({ markets: store.markets, stalls: store.stalls, traders: store.traders });
  if (path === '/admin/stalls') {
    if (method === 'GET') {
      const marketFilter = sp.get('market_id');
      const filtered = marketFilter
        ? store.stalls.filter((s) => String(s.market_id) === String(marketFilter))
        : store.stalls;
      const enriched = filtered.map((s) => {
        const trader = store.traders.find((t) => t.stall_id === s.id) ?? null;
        return {
          ...s,
          current_trader: trader
            ? {
                id: trader.id,
                business_name: trader.business_name,
                stall_type: trader.stall_type,
                verification_status: trader.verification_status,
                user: store.users.find((u) => u.id === trader.user_id) ?? null,
              }
            : null,
        };
      });
      return ok(enriched);
    }
    const body = await parseBody(req);
    const item = { id: store.nextId++, status: 'available', block: 'A', zone: 'A', monthly_fee: 1500, daily_fee: 70, weekly_fee: 400, ...body };
    if (item.market_id !== undefined) item.market_id = Number(item.market_id);
    store.stalls.push(item);
    return ok(item, 'Stall created', 201);
  }
  const adminMarketIdMatch = path.match(/^\/admin\/markets\/(\d+)$/);
  if (adminMarketIdMatch && (method === 'PUT' || method === 'PATCH' || method === 'POST' || method === 'DELETE')) {
    const marketId = Number(adminMarketIdMatch[1]);
    const idx = store.markets.findIndex((m) => m.id === marketId);
    if (idx === -1) return fail('Market not found', 404);
    if (method === 'DELETE') {
      store.markets.splice(idx, 1);
      return ok(null, 'Market deleted');
    }
    const body = await parseBody(req);
    const market = store.markets[idx];
    const prevLat = Number(market.latitude);
    const prevLng = Number(market.longitude);

    const parsedLat = body.latitude !== undefined && body.latitude !== null && body.latitude !== '' ? Number(body.latitude) : undefined;
    const parsedLng = body.longitude !== undefined && body.longitude !== null && body.longitude !== '' ? Number(body.longitude) : undefined;

    if (body.name !== undefined) market.name = body.name;
    if (body.county !== undefined) market.county = body.county;
    if (body.location !== undefined) market.location = body.location;
    if (body.estate !== undefined) market.estate = body.estate;
    if (body.default_monthly_fee !== undefined) market.default_monthly_fee = Number(body.default_monthly_fee);
    if (body.center_id !== undefined && body.center_id !== '') market.center_id = Number(body.center_id);
    if (body.is_active !== undefined) market.is_active = body.is_active === true || body.is_active === 'true' || body.is_active === '1';
    if (parsedLat !== undefined && Number.isFinite(parsedLat)) market.latitude = parsedLat;
    if (parsedLng !== undefined && Number.isFinite(parsedLng)) market.longitude = parsedLng;

    const coordsChanged =
      parsedLat !== undefined && Number.isFinite(parsedLat) &&
      parsedLng !== undefined && Number.isFinite(parsedLng) &&
      (parsedLat !== prevLat || parsedLng !== prevLng);

    if (coordsChanged) {
      store.traders.forEach((t) => {
        if (t.market_id === market.id && t.stall_type === 'managed') {
          t.latitude = parsedLat!;
          t.longitude = parsedLng!;
          t.market = market;
          store.products.forEach((p) => {
            if (p.trader_id === t.id) {
              p.trader = { ...t, market, stall: store.stalls.find((s) => s.id === t.stall_id) ?? t.stall ?? null };
            }
          });
        }
      });
    }

    return ok(market, 'Market updated');
  }
  if (path === '/admin/markets') {
    if (method === 'GET') {
      const enrichedMarkets = store.markets.map((m) => {
        const marketStalls = store.stalls.filter((s) => s.market_id === m.id);
        return {
          ...m,
          stalls_count: marketStalls.length,
          occupied_stalls_count: marketStalls.filter((s) => s.status === 'occupied').length,
        };
      });
      return ok(enrichedMarkets);
    }
    const body = await parseBody(req);
    const parsedLat = body.latitude !== undefined && body.latitude !== null && body.latitude !== '' ? Number(body.latitude) : null;
    const parsedLng = body.longitude !== undefined && body.longitude !== null && body.longitude !== '' ? Number(body.longitude) : null;
    const item = {
      id: store.nextId++,
      is_active: body.is_active === undefined ? true : (body.is_active === true || body.is_active === 'true' || body.is_active === '1'),
      stalls_count: 0,
      occupied_stalls_count: 0,
      traders_count: 0,
      ...body,
      latitude: parsedLat !== null && Number.isFinite(parsedLat) ? parsedLat : null,
      longitude: parsedLng !== null && Number.isFinite(parsedLng) ? parsedLng : null,
      default_monthly_fee: Number(body.default_monthly_fee || 0),
    };
    store.markets.push(item);
    return ok(item, 'Market created', 201);
  }
  const adminVerifyMatch = path.match(/^\/admin\/traders\/(\d+)\/verify$/);
  if (adminVerifyMatch && method === 'POST') {
    const body = await parseBody(req);
    const trader = store.traders.find((t) => t.id === Number(adminVerifyMatch[1]));
    if (!trader) return fail('Trader not found', 404);
    if (body.status) trader.verification_status = body.status;
    if (body.status === 'rejected') trader.rejection_reason = body.reason || null;
    if (body.status === 'verified') {
      trader.rejection_reason = null;
      trader.is_open = true;
    }
    return ok(trader, `Trader status updated to ${trader.verification_status}`);
  }
  if (path === '/admin/traders' || path.startsWith('/admin/traders')) {
    const statusFilter = sp.get('verification_status');
    const marketFilter = sp.get('market_id');
    const searchFilter = (sp.get('search') || '').trim().toLowerCase();

    const enriched = store.traders
      .map((t) => {
        const market = store.markets.find((m) => m.id === t.market_id) ?? t.market ?? null;
        const stall = store.stalls.find((s) => s.id === t.stall_id) ?? t.stall ?? null;
        const user = store.users.find((u) => u.id === t.user_id) ?? t.user ?? null;
        const tLat = Number(t.latitude ?? 0);
        const tLng = Number(t.longitude ?? 0);
        const mLat = Number(market?.latitude ?? 0);
        const mLng = Number(market?.longitude ?? 0);
        const hasTrader = Number.isFinite(tLat) && Number.isFinite(tLng) && tLat !== 0 && tLng !== 0;
        const hasMarket = Number.isFinite(mLat) && Number.isFinite(mLng) && mLat !== 0 && mLng !== 0;
        let location_source: 'custom' | 'market' | 'none' = 'none';
        if (hasTrader && (!hasMarket || Math.abs(tLat - mLat) > 0.00015 || Math.abs(tLng - mLng) > 0.00015)) {
          location_source = 'custom';
        } else if (hasTrader || hasMarket) {
          location_source = 'market';
        }
        return { ...t, market, stall, user, location_source };
      })
      .filter((t) => {
        if (statusFilter && t.verification_status !== statusFilter) return false;
        if (marketFilter && String(t.market_id) !== String(marketFilter)) return false;
        if (searchFilter) {
          const hay = [t.business_name, t.user?.name, t.user?.phone, t.market?.name, t.stall?.stall_number]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(searchFilter)) return false;
        }
        return true;
      });
    return ok(enriched);
  }
  if (path === '/admin/users' || path.startsWith('/admin/users')) return ok(paginate(store.users, req));
  if (path === '/admin/allocations') return ok(store.allocations);
  if (path === '/admin/applications' || path.startsWith('/admin/applications')) return ok(store.applications);
  if (path === '/admin/fees/stats' && method === 'GET') {
    const totalTarget = store.marketFees.reduce((s, f) => s + Number(f.amount || 0), 0);
    const totalCollected = store.marketFees.filter((f) => f.status === 'paid').reduce((s, f) => s + Number(f.amount || 0), 0);
    const unpaidTraders = new Set(store.marketFees.filter((f) => f.status === 'unpaid').map((f) => f.trader_id));
    return ok({
      total_target: totalTarget,
      total_collected: totalCollected,
      collection_rate: totalTarget > 0 ? Math.round((totalCollected / totalTarget) * 100) : 0,
      delinquent_count: unpaidTraders.size,
      wallet_float: store.walletTransactions
        .filter((tx) => tx.type === 'credit')
        .reduce((s, tx) => s + Number(tx.amount || 0), 0),
    });
  }
  if (path === '/admin/fees/transactions' && method === 'GET') {
    const items = store.walletTransactions.map((tx, idx) => ({
      id: tx.id,
      type: tx.type,
      amount: Number(tx.amount || 0),
      description: tx.description,
      status: tx.status || 'completed',
      wallet: {
        trader: {
          business_name: store.traders[idx % store.traders.length]?.business_name || 'System Level',
        },
      },
      created_at: tx.created_at,
    }));
    return ok(paginate(items, req));
  }
  if (path === '/admin/fees/delinquents' && method === 'GET') {
    const debtByTrader = new Map<number, { trader: any; debt: number; unpaid_count: number }>();
    for (const fee of store.marketFees) {
      if (fee.status !== 'unpaid') continue;
      const trader = fee.trader || store.traders.find((t) => t.id === fee.trader_id);
      if (!trader) continue;
      const existing = debtByTrader.get(trader.id);
      if (existing) {
        existing.debt += Number(fee.amount || 0);
        existing.unpaid_count += 1;
      } else {
        debtByTrader.set(trader.id, {
          trader,
          debt: Number(fee.amount || 0),
          unpaid_count: 1,
        });
      }
    }
    return ok(Array.from(debtByTrader.values()).map(({ trader, debt, unpaid_count }) => ({
      ...trader,
      debt,
      unpaid_count,
    })));
  }
  if (path === '/admin/fees/update-rate' && method === 'POST') {
    const body = await parseBody(req);
    const market = store.markets.find((m) => m.id === Number(body.target_id));
    if (market) {
      if (body.monthly_fee !== undefined) market.default_monthly_fee = Number(body.monthly_fee);
      if (body.daily_fee !== undefined) market.default_daily_fee = Number(body.daily_fee);
      if (body.weekly_fee !== undefined) market.default_weekly_fee = Number(body.weekly_fee);
      if (body.is_fee_enabled !== undefined) market.is_fee_enabled = Boolean(body.is_fee_enabled);
    }
    return ok(market || {}, 'Market fee rates updated');
  }
  if (path === '/admin/fees/update-global-rate' && method === 'POST') {
    const body = await parseBody(req);
    store.markets.forEach((m) => {
      if (body.monthly_fee !== undefined) m.default_monthly_fee = Number(body.monthly_fee);
      if (body.daily_fee !== undefined) m.default_daily_fee = Number(body.daily_fee);
      if (body.weekly_fee !== undefined) m.default_weekly_fee = Number(body.weekly_fee);
      if (body.is_fee_enabled !== undefined) m.is_fee_enabled = Boolean(body.is_fee_enabled);
    });
    return ok(null, 'Global fee rates updated');
  }
  if (path === '/admin/stalls/bulk-update-fees' && method === 'POST') {
    return ok({ updated: store.stalls.length }, 'Fiscal audit propagated across all stalls.');
  }
  if (path === '/admin/fees' || path.startsWith('/admin/fees')) return ok(store.marketFees);
  if (path === '/admin/payments' && method === 'GET') {
    const url = new URL(req.url);
    const type = url.searchParams.get('type') === 'reservations' ? 'reservations' : 'fees';
    const page = Math.max(1, Number(url.searchParams.get('page') || 1));
    const perPage = Math.max(1, Number(url.searchParams.get('per_page') || 15));

    const allItems = type === 'fees'
      ? store.marketFees.map((f) => ({
          id: f.id,
          ref: `FEE-${f.id}`,
          mpesa_id: f.status === 'paid' ? `QJK${8000 + f.id}FEE` : null,
          trader_name: f.trader?.business_name || store.traders.find((t) => t.id === f.trader_id)?.business_name || 'Trader',
          stall: store.stalls.find((s) => s.id === f.trader?.stall_id)?.stall_number || 'A1',
          period: f.period,
          amount: Number(f.amount || 0),
          paid_at: f.paid_at || null,
          status: f.status === 'paid' ? 'completed' : 'pending',
        }))
      : store.reservations.map((r) => {
          const matchedPayment = store.payments.find((p) => p.reservation_id === r.id);
          return {
            id: r.id,
            ref: `RES-${r.id}`,
            code: r.reservation_code,
            resident: r.resident?.name || store.users.find((u) => u.id === r.resident_id)?.name || 'Resident',
            trader: r.trader?.business_name || store.traders.find((t) => t.id === r.trader_id)?.business_name || 'Trader',
            product: r.product?.name || store.products.find((p) => p.id === r.product_id)?.name || 'Order Item',
            amount: Number(r.total_amount || 0),
            paid_at: matchedPayment?.paid_at || (r.status !== 'pending' ? r.created_at : null),
            status: matchedPayment?.status || (r.status === 'completed' || r.status === 'ready' || r.status === 'paid' ? 'completed' : r.status === 'cancelled' ? 'failed' : 'pending'),
            mpesa_id: matchedPayment?.mpesa_transaction_id || (r.status !== 'pending' ? `QJK${8100 + r.id}RES` : null),
          };
        });

    const total = allItems.length;
    const lastPage = Math.max(1, Math.ceil(total / perPage));
    const slice = allItems.slice((page - 1) * perPage, page * perPage);
    const totalVolume = allItems
      .filter((i) => i.status === 'completed')
      .reduce((s, i) => s + Number(i.amount || 0), 0);
    const pendingCount = allItems.filter((i) => i.status === 'pending').length;

    return ok({
      data: slice,
      summary: {
        total_volume: totalVolume,
        pending_count: pendingCount,
      },
      meta: {
        current_page: page,
        last_page: lastPage,
        per_page: perPage,
        total,
      },
    });
  }
  if (path.startsWith('/admin/payments')) return ok(store.payments);
  if (path === '/admin/reviews/stats' && method === 'GET') {
    const total = store.reviews.length;
    const avg = total > 0
      ? Math.round((store.reviews.reduce((s, r) => s + Number(r.rating || 0), 0) / total) * 10) / 10
      : 0;
    const flagged = store.reviews.filter((r) => r.is_visible === false).length;
    return ok({ avg_rating: avg, flagged, total });
  }
  const reviewToggleMatch = path.match(/^\/admin\/reviews\/(\d+)\/toggle-visibility$/);
  if (reviewToggleMatch && method === 'POST') {
    const review = store.reviews.find((r) => r.id === Number(reviewToggleMatch[1]));
    if (!review) return fail('Review not found', 404);
    review.is_visible = review.is_visible === false ? true : false;
    return ok(review, review.is_visible ? 'Review restored' : 'Review hidden');
  }
  const reviewDeleteMatch = path.match(/^\/admin\/reviews\/(\d+)$/);
  if (reviewDeleteMatch && method === 'DELETE') {
    store.reviews = store.reviews.filter((r) => r.id !== Number(reviewDeleteMatch[1]));
    return ok(null, 'Review deleted');
  }
  if (path === '/admin/reviews' || path.startsWith('/admin/reviews')) {
    return ok(store.reviews.map((r) => ({
      id: r.id,
      resident: typeof r.resident === 'string' ? r.resident : (r.resident?.name || store.users.find((u) => u.id === r.resident_id)?.name || 'Unknown Resident'),
      trader: typeof r.trader === 'string' ? r.trader : (r.trader?.business_name || store.traders.find((t) => t.id === r.trader_id)?.business_name || 'Unknown Trader'),
      rating: Number(r.rating || 0),
      comment: r.comment || '',
      is_visible: r.is_visible !== false,
      created_at: r.created_at,
      verified: Boolean(r.reservation_id ?? true),
    })));
  }
  if (path === '/admin/reservations/stats' && method === 'GET') {
    const activeStatuses = new Set(['pending', 'paid', 'ready']);
    const revOrders = store.reservations.filter((r) => ['paid', 'ready', 'completed'].includes(r.status));
    const productRev = revOrders.reduce((s, r) => s + Number(r.unit_price || 0) * Number(r.quantity || 1), 0);
    const deliveryRev = revOrders.reduce((s, r) => s + Number(r.delivery_fee || 0), 0);
    const serviceRev = revOrders.reduce((s, r) => s + Number(r.service_fee || 0), 0);
    const activeRev = store.reservations
      .filter((r) => activeStatuses.has(r.status))
      .reduce((s, r) => s + Number(r.total_amount || 0), 0);
    const totalRev = store.reservations
      .filter((r) => r.status !== 'cancelled' && r.status !== 'expired')
      .reduce((s, r) => s + Number(r.total_amount || 0), 0);
    const pickupReady = store.reservations.filter((r) => r.status === 'ready').length;
    const cancelledCount = store.reservations.filter((r) => r.status === 'cancelled' || r.status === 'expired').length;
    const integrity = store.reservations.length > 0
      ? Math.round(((store.reservations.length - cancelledCount) / store.reservations.length) * 100)
      : 100;
    return ok({
      active_rev: activeRev,
      product_rev: productRev,
      delivery_rev: deliveryRev,
      service_rev: serviceRev,
      total_rev: totalRev,
      pickup_ready: pickupReady,
      integrity,
    });
  }
  if (path === '/admin/reservations/propagate-report' && method === 'POST') {
    const totalRev = store.reservations
      .filter((r) => r.status !== 'cancelled' && r.status !== 'expired')
      .reduce((s, r) => s + Number(r.total_amount || 0), 0);
    return ok(
      {
        summary: {
          orders_count: store.reservations.length,
          total_revenue: totalRev,
          propagated_at: nowIso(),
        },
      },
      `Revenue report propagated for ${store.reservations.length} orders (KES ${totalRev.toLocaleString()}).`
    );
  }
  if (path === '/admin/reservations' || path.startsWith('/admin/reservations')) {
    const url = new URL(req.url);
    const statusFilter = url.searchParams.get('status');
    const filtered = statusFilter && statusFilter !== 'all'
      ? store.reservations.filter((r) => r.status === statusFilter)
      : store.reservations;
    return ok(filtered.map((r) => {
      const resident = r.resident || store.users.find((u) => u.id === r.resident_id);
      const trader = r.trader || store.traders.find((t) => t.id === r.trader_id);
      const product = r.product || store.products.find((p) => p.id === r.product_id);
      const qty = Number(r.quantity || 1);
      const unitPrice = Number(r.unit_price ?? product?.price ?? 0);
      return {
        id: r.id,
        reservation_code: r.reservation_code,
        resident: resident ? { id: resident.id, name: resident.name } : null,
        trader: trader ? { id: trader.id, business_name: trader.business_name } : null,
        product: product ? { id: product.id, name: product.name } : null,
        quantity: qty,
        status: r.status,
        total_amount: Number(r.total_amount || 0),
        product_subtotal: unitPrice * qty,
        delivery_fee: Number(r.delivery_fee || 0),
        service_fee: Number(r.service_fee || 0),
        pickup_deadline: r.pickup_deadline || null,
        created_at: r.created_at,
      };
    }));
  }
  if (path === '/admin/regions') return ok(store.regions);
  if (path === '/admin/counties') return ok(store.counties);
  if (path === '/admin/centers') return ok(store.centers);
  if (path === '/admin/audit-logs') return ok(store.auditLogs);
  if (path === '/admin/search-aliases') return ok(store.searchAliases);
  if (path === '/admin/settings' || path.startsWith('/admin/settings')) return ok(store.settings);
  if (path === '/admin/analytics') {
    return ok({ trends: buildTrends(14), revenue_total: 148500, growth: 14.2, top_markets: store.markets });
  }
  if (path === '/admin/maintenance/status') {
    return NextResponse.json({
      maintenance_mode: store.maintenanceMode,
      app_version: '1.0.0-preview',
      database: 'in-memory (mocked)',
      cache: 'in-memory',
      storage: 'local',
    });
  }
  if (path.startsWith('/admin/maintenance/')) {
    if (path.includes('toggle')) store.maintenanceMode = !store.maintenanceMode;
    return ok({ maintenance_mode: store.maintenanceMode }, 'Maintenance action completed');
  }

  // ── Public Monetization Plans & Sponsored Ads ──────────────────────────────
  if (path === '/promotions/plans' && method === 'GET') {
    const typeFilter = sp.get('type');
    const active = store.monetizationPlans
      .filter((pl) => pl.is_active && (!typeFilter || pl.type === typeFilter))
      .sort((a, b) => a.sort_order - b.sort_order || a.price_kes - b.price_kes);
    return ok(active);
  }

  if (path === '/promotions/ads' && method === 'GET') {
    refreshExpiredCampaigns(store.monetizationCampaigns);
    const catParam = sp.get('category_id');
    const limitParam = Number(sp.get('limit') || 6);
    const limit = Number.isFinite(limitParam) ? Math.max(1, Math.min(20, limitParam)) : 6;
    const ads = store.monetizationCampaigns
      .filter((c) => (c.plan_type === 'product_ad' || c.plan_type === 'category_spotlight') && isCampaignLive(c))
      .filter((c) => !catParam || String(c.category_id) === String(catParam))
      .slice(0, limit)
      .map((c) => {
        const product = c.product_id ? store.products.find((p) => p.id === c.product_id) ?? null : null;
        const trader = store.traders.find((t) => t.id === c.trader_id) ?? null;
        const market = trader ? store.markets.find((m) => m.id === trader.market_id) ?? null : null;
        return {
          ...c,
          product,
          trader: trader ? { id: trader.id, business_name: trader.business_name, market_id: trader.market_id, avatar_url: trader.avatar_url, average_rating: trader.average_rating, market } : null,
        };
      })
      .filter((c) => c.product);
    return ok(ads);
  }

  const adImpressionMatch = path.match(/^\/promotions\/ads\/(\d+)\/impression$/);
  if (adImpressionMatch && method === 'POST') {
    const c = store.monetizationCampaigns.find((x) => x.id === Number(adImpressionMatch[1]));
    if (!c) return fail('Ad not found', 404);
    if (c.status === 'active') c.impressions += 1;
    return ok({ impressions: c.impressions });
  }

  const adClickMatch = path.match(/^\/promotions\/ads\/(\d+)\/click$/);
  if (adClickMatch && method === 'POST') {
    const c = store.monetizationCampaigns.find((x) => x.id === Number(adClickMatch[1]));
    if (!c) return fail('Ad not found', 404);
    if (c.status === 'active') c.clicks += 1;
    return ok({ clicks: c.clicks });
  }

  // ── Trader Promotions Hub ──────────────────────────────────────────────────
  if (path.startsWith('/trader/promotions')) {
    const auth = requireAuth(req, store);
    if (auth.error) return auth.error;
    if (auth.user.role !== 'trader' && auth.user.role !== 'admin') {
      return fail('Forbidden: trader access required.', 403);
    }
    refreshExpiredCampaigns(store.monetizationCampaigns);
    const trader = store.traders.find((t) => t.user_id === auth.user.id) ?? (auth.user.role === 'admin' ? store.traders[0] : null);

    if (path === '/trader/promotions' && method === 'GET') {
      if (!trader) {
        return ok({ campaigns: [], wallet_balance: 0, storefront_priority_until: null, verified_badge_until: null, products: [] });
      }
      const campaigns = store.monetizationCampaigns
        .filter((c) => c.trader_id === trader.id)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .map((c) => ({
          ...c,
          product: c.product_id ? store.products.find((p) => p.id === c.product_id) ?? null : null,
        }));
      const activeStorefront = store.monetizationCampaigns
        .filter((c) => c.trader_id === trader.id && c.plan_type === 'storefront_priority' && isCampaignLive(c))
        .sort((a, b) => new Date(b.ends_at).getTime() - new Date(a.ends_at).getTime())[0];
      const activeBadge = store.monetizationCampaigns
        .filter((c) => c.trader_id === trader.id && c.plan_type === 'verified_badge' && isCampaignLive(c))
        .sort((a, b) => new Date(b.ends_at).getTime() - new Date(a.ends_at).getTime())[0];
      const traderWallet = store.walletTransactions
        .filter((tx) => tx.user_id === auth.user.id || tx.trader_id === trader.id)
        .reduce((bal, tx) => (tx.type === 'credit' ? bal + Number(tx.amount || 0) : bal - Number(tx.amount || 0)), 1850);
      const myProducts = store.products.filter((p) => p.trader_id === trader.id);

      return ok({
        campaigns,
        wallet_balance: Math.max(0, Math.round(traderWallet * 100) / 100),
        storefront_priority_until: activeStorefront?.ends_at ?? null,
        verified_badge_until: activeBadge?.ends_at ?? null,
        products: myProducts,
      });
    }

    if (path === '/trader/promotions/purchase' && method === 'POST') {
      if (!trader) return fail('Complete your stall profile before purchasing promotions.', 422);
      const body = await parseBody(req);
      const planId = Number(body.plan_id);
      const plan = store.monetizationPlans.find((pl) => pl.id === planId && pl.is_active);
      if (!plan) return fail('Selected promotion plan is not available.', 422);

      // Ignore any client-supplied amount, price, status, or duration — server owns pricing.
      const paymentMethod: 'mpesa' | 'wallet' = body.payment_method === 'wallet' ? 'wallet' : 'mpesa';
      const tagline = typeof body.tagline === 'string' ? body.tagline.trim().slice(0, 140) : null;

      let product: any = null;
      if (plan.type === 'product_ad' || plan.type === 'category_spotlight') {
        const pid = Number(body.product_id);
        product = store.products.find((p) => p.id === pid);
        if (!product) return fail('Select a valid product to promote.', 422);
        if (auth.user.role !== 'admin' && product.trader_id !== trader.id) {
          return fail('Forbidden: you can only promote products from your own stall.', 403);
        }
      }

      if (paymentMethod === 'wallet') {
        const currentBal = store.walletTransactions
          .filter((tx) => tx.user_id === auth.user.id || tx.trader_id === trader.id)
          .reduce((bal, tx) => (tx.type === 'credit' ? bal + Number(tx.amount || 0) : bal - Number(tx.amount || 0)), 1850);
        if (currentBal < plan.price_kes) {
          return fail(`Insufficient wallet balance (KES ${currentBal.toFixed(0)} available). Choose M-Pesa instead.`, 422);
        }
        store.walletTransactions.unshift({
          id: store.nextId++,
          user_id: auth.user.id,
          trader_id: trader.id,
          type: 'debit',
          amount: plan.price_kes,
          description: `Promotion: ${plan.name}${product ? ` (${product.name})` : ''}`,
          status: 'completed',
          created_at: nowIso(),
        });
      }

      const nowMs = Date.now();
      const endsAt = new Date(nowMs + plan.duration_hours * 3600 * 1000).toISOString();
      const ref = paymentMethod === 'wallet'
        ? `WAL-AD-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
        : `MP-${nowMs.toString().slice(-8)}`;

      const campaign: MonetizationCampaign = {
        id: store.nextId++,
        trader_id: trader.id,
        user_id: auth.user.id,
        product_id: product?.id ?? null,
        category_id: product?.category_id ?? (body.category_id ? Number(body.category_id) : null),
        plan_id: plan.id,
        plan_type: plan.type,
        plan_name: plan.name,
        title: product ? product.name : trader.business_name,
        tagline: tagline || (plan.type === 'product_ad' ? 'Promoted neighbourhood pick — reserve now.' : plan.description),
        cta_label: product ? 'Reserve now' : null,
        amount_paid_kes: plan.price_kes,
        payment_method: paymentMethod,
        payment_ref: ref,
        status: 'active',
        starts_at: new Date(nowMs).toISOString(),
        ends_at: endsAt,
        impressions: 0,
        clicks: 0,
        conversions: 0,
        quota_total: plan.quota_units ?? null,
        quota_used: plan.type === 'sms_blast' ? Math.min(plan.quota_units ?? 100, 100) : 0,
        created_at: new Date(nowMs).toISOString(),
        updated_at: new Date(nowMs).toISOString(),
      };
      store.monetizationCampaigns.unshift(campaign);

      if (product && (plan.type === 'product_ad' || plan.type === 'category_spotlight')) {
        product.is_boosted = true;
        product.boosted_until = endsAt;
      }

      store.payments.unshift({
        id: store.nextId++,
        user_id: auth.user.id,
        trader_id: trader.id,
        type: 'product_boost',
        amount: plan.price_kes,
        mpesa_receipt_number: ref,
        phone_number: body.phone || auth.user.phone || '',
        status: 'completed',
        paid_at: nowIso(),
        created_at: nowIso(),
      });

      return ok({
        campaign,
        checkout_request_id: ref,
        amount_charged_kes: plan.price_kes,
      }, paymentMethod === 'wallet'
        ? `${plan.name} activated using your wallet balance.`
        : `M-Pesa prompt sent for KES ${plan.price_kes}. Your ${plan.name} is now live!`, 201);
    }
  }

  // ── Admin Monetization Hub ─────────────────────────────────────────────────
  if (path.startsWith('/admin/monetization')) {
    const auth = requireAdmin(req, store);
    if (auth.error) return auth.error;
    refreshExpiredCampaigns(store.monetizationCampaigns);

    if (path === '/admin/monetization' && method === 'GET') {
      const campaigns = store.monetizationCampaigns
        .map((c) => {
          const trader = store.traders.find((t) => t.id === c.trader_id);
          const product = c.product_id ? store.products.find((p) => p.id === c.product_id) : null;
          return {
            ...c,
            trader_name: trader?.business_name ?? `Trader #${c.trader_id}`,
            product_name: product?.name ?? null,
          };
        })
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      const byType: Record<string, number> = {
        product_ad: 0,
        storefront_priority: 0,
        verified_badge: 0,
        sms_blast: 0,
        category_spotlight: 0,
      };
      let totalPromoRev = 0;
      for (const c of store.monetizationCampaigns) {
        if (c.status !== 'pending_payment') {
          const amt = Number(c.amount_paid_kes || 0);
          totalPromoRev += amt;
          byType[c.plan_type] = (byType[c.plan_type] || 0) + amt;
        }
      }
      const serviceFeeRevenue = store.reservations
        .filter((r) => ['paid', 'ready', 'completed'].includes(r.status))
        .reduce((s, r) => s + Number(r.service_fee || 0), 0);

      return ok({
        plans: [...store.monetizationPlans].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id),
        campaigns,
        audit_logs: [...store.monetizationAuditLogs].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
        summary: {
          total_revenue_kes: Math.round((totalPromoRev + serviceFeeRevenue) * 100) / 100,
          promotions_revenue_kes: Math.round(totalPromoRev * 100) / 100,
          service_fee_revenue_kes: Math.round(serviceFeeRevenue * 100) / 100,
          active_campaigns: campaigns.filter((c) => c.status === 'active').length,
          total_impressions: campaigns.reduce((s, c) => s + Number(c.impressions || 0), 0),
          total_clicks: campaigns.reduce((s, c) => s + Number(c.clicks || 0), 0),
          revenue_by_type: byType,
        },
      });
    }

    if (path === '/admin/monetization/plans' && method === 'POST') {
      const body = await parseBody(req);
      const parsed = validatePlanInput(body);
      if (!parsed.ok) return fail(parsed.error, 422);
      const nextSort = store.monetizationPlans.reduce((m, p) => Math.max(m, p.sort_order), 0) + 1;
      const plan: MonetizationPlan = {
        id: store.nextId++,
        slug: parsed.value.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Math.random().toString(36).slice(2, 6),
        ...parsed.value,
        is_active: body.is_active !== false,
        is_popular: Boolean(body.is_popular),
        sort_order: nextSort,
        updated_at: nowIso(),
      };
      store.monetizationPlans.push(plan);
      store.monetizationAuditLogs.unshift({
        id: store.nextId++,
        admin_id: auth.user.id,
        admin_name: auth.user.name || 'Admin',
        action: 'plan_created',
        target_type: 'plan',
        target_id: plan.id,
        target_label: plan.name,
        old_value: null,
        new_value: `KES ${plan.price_kes} / ${plan.duration_hours}h`,
        created_at: nowIso(),
      });
      return ok(plan, 'Pricing plan created', 201);
    }

    const planIdMatch = path.match(/^\/admin\/monetization\/plans\/(\d+)$/);
    if (planIdMatch && method === 'PUT') {
      const plan = store.monetizationPlans.find((pl) => pl.id === Number(planIdMatch[1]));
      if (!plan) return fail('Plan not found.', 404);
      const body = await parseBody(req);
      const parsed = validatePlanInput({
        name: body.name ?? plan.name,
        type: body.type ?? plan.type,
        price_kes: body.price_kes ?? plan.price_kes,
        duration_hours: body.duration_hours ?? plan.duration_hours,
        quota_units: body.quota_units !== undefined ? body.quota_units : plan.quota_units,
        description: body.description ?? plan.description,
      });
      if (!parsed.ok) return fail(parsed.error, 422);
      const oldVal = `KES ${plan.price_kes} / ${plan.duration_hours}h (${plan.is_active ? 'active' : 'hidden'})`;
      Object.assign(plan, parsed.value);
      if (body.is_active !== undefined) plan.is_active = Boolean(body.is_active);
      if (body.is_popular !== undefined) plan.is_popular = Boolean(body.is_popular);
      plan.updated_at = nowIso();
      const newVal = `KES ${plan.price_kes} / ${plan.duration_hours}h (${plan.is_active ? 'active' : 'hidden'})`;
      store.monetizationAuditLogs.unshift({
        id: store.nextId++,
        admin_id: auth.user.id,
        admin_name: auth.user.name || 'Admin',
        action: 'plan_updated',
        target_type: 'plan',
        target_id: plan.id,
        target_label: plan.name,
        old_value: oldVal,
        new_value: newVal,
        created_at: nowIso(),
      });
      return ok(plan, 'Pricing plan updated');
    }

    if (planIdMatch && method === 'DELETE') {
      const idx = store.monetizationPlans.findIndex((pl) => pl.id === Number(planIdMatch[1]));
      if (idx === -1) return fail('Plan not found.', 404);
      const [removed] = store.monetizationPlans.splice(idx, 1);
      store.monetizationAuditLogs.unshift({
        id: store.nextId++,
        admin_id: auth.user.id,
        admin_name: auth.user.name || 'Admin',
        action: 'plan_deleted',
        target_type: 'plan',
        target_id: removed.id,
        target_label: removed.name,
        old_value: `KES ${removed.price_kes} / ${removed.duration_hours}h`,
        new_value: 'Deleted',
        created_at: nowIso(),
      });
      return ok(null, 'Pricing plan deleted');
    }

    const campStatusMatch = path.match(/^\/admin\/monetization\/campaigns\/(\d+)\/status$/);
    if (campStatusMatch && method === 'PATCH') {
      const camp = store.monetizationCampaigns.find((c) => c.id === Number(campStatusMatch[1]));
      if (!camp) return fail('Campaign not found.', 404);
      const body = await parseBody(req);
      const allowed = ['active', 'paused', 'cancelled', 'expired'];
      if (!allowed.includes(String(body.status))) return fail('Invalid campaign status.', 422);
      const oldStatus = camp.status;
      camp.status = body.status;
      camp.updated_at = nowIso();
      store.monetizationAuditLogs.unshift({
        id: store.nextId++,
        admin_id: auth.user.id,
        admin_name: auth.user.name || 'Admin',
        action: 'campaign_status_changed',
        target_type: 'campaign',
        target_id: camp.id,
        target_label: camp.title,
        old_value: oldStatus,
        new_value: camp.status,
        created_at: nowIso(),
      });
      return ok(camp, 'Campaign status updated');
    }
  }

  if (path === '/ai/suggest-description' && method === 'GET') {
    const name = (sp.get('name') || '').trim().slice(0, 120);
    const category = (sp.get('category') || '').trim().slice(0, 120);
    if (!name) return fail('Product name is required.', 422);
    const catLower = category.toLowerCase();
    const matchingProd = store.products.find((p) => p.name.toLowerCase().includes(name.toLowerCase()));
    const unit = sp.get('unit') || matchingProd?.unit || 'pack';
    const isProduce = /veg|mboga|fruit|matunda|herb|spice|viungo|dairy|milk|egg|fish|meat/.test(catLower) ||
      /tomato|nyanya|sukuma|kale|onion|vitunguu|avocado|mango|banana|ndizi|milk|egg|dhania|coriander|spinach|cabbage|carrot/.test(name.toLowerCase());
    const suggestion = isProduce
      ? `Farm-fresh ${name}${category ? ` from our ${category.toLowerCase()} selection` : ''}, hand-picked daily for top quality and natural flavour. Sold per ${unit} at a fair neighbourhood price—ideal for quick home cooking. Karibu ujipatie mali safi leo!`
      : `Quality ${name}${category ? ` (${category})` : ''} stocked fresh for our neighbourhood customers. Reliable value per ${unit}, ready for quick stall pickup or Niletee delivery. Karibu ujionee ubora wake!`;
    return ok({ suggestion, product_name: name, category: category || null });
  }

  if (path === '/ai/trends' && method === 'GET') {
    const topProducts = [...store.products]
      .sort((a, b) => Number(b.total_reservations || 0) - Number(a.total_reservations || 0))
      .slice(0, 5)
      .map((p) => p.name);
    return ok({
      trends: topProducts,
      top_products: [...store.products]
        .sort((a, b) => Number(b.total_reservations || 0) - Number(a.total_reservations || 0))
        .slice(0, 5)
        .map((p) => ({
          id: p.id,
          name: p.name,
          price: p.active_price ?? p.price,
          unit: p.unit,
          total_reservations: p.total_reservations ?? 0,
        })),
    });
  }

  if (method === 'GET') {
    const looksLikeList = /s$/.test(path) && !path.endsWith('status') && !path.endsWith('analytics');
    return ok(looksLikeList ? [] : {});
  }
  return ok({}, 'Processed in preview mode');
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
export const OPTIONS = handle;
