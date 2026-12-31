import { NextRequest, NextResponse } from 'next/server';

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
      is_open: true,
      is_currently_open: true,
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
      resident_id: 1,
      trader_id: 2,
      product_id: 5,
      quantity: 4,
      unit_price: 40,
      service_fee: 10,
      total_amount: 170,
      status: 'ready',
      delivery_option: true,
      delivery_status: 'assigned',
      delivery_mtaa: 'Kilimani',
      delivery_address: 'Ring Road Apartments, Gate B',
      delivery_fee: 100,
      rider_fee: 80,
      created_at: nowIso(-3600 * 8 * 1000),
      product: products[4],
      resident: users[0],
      trader: traders[1],
    },
    {
      id: 3,
      reservation_code: 'SM-10402',
      resident_id: 1,
      trader_id: 4,
      product_id: 12,
      quantity: 1,
      unit_price: 450,
      service_fee: 15,
      total_amount: 465,
      status: 'completed',
      delivery_option: false,
      picked_up_at: nowIso(-86400 * 1000),
      created_at: nowIso(-86400 * 2 * 1000),
      product: products[11],
      resident: users[0],
      trader: traders[3],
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
    maintenanceMode: false,
    nextId: 100,
  };
}

const g = globalThis as unknown as { __sokoMockStore?: MockStore };
function getStore(): MockStore {
  if (!g.__sokoMockStore) {
    g.__sokoMockStore = createInitialStore();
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
    return store.users.find((u) => u.id === id) ?? store.users[0];
  }
  return store.users[0];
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
  if (path === '/push-subscriptions' && method === 'POST') {
    return NextResponse.json({ status: 'success', message: 'Subscription saved.' });
  }
  if (path === '/push-subscriptions' && method === 'DELETE') {
    return NextResponse.json({ status: 'success', message: 'Subscription deleted.' });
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
    const role: Role = ['resident', 'trader', 'admin', 'delivery'].includes(body.role) ? body.role : 'resident';
    const user = {
      id,
      name: body.name || 'New Soko User',
      phone: body.phone || `07${String(id).padStart(8, '0').slice(0, 8)}`,
      email: body.email || null,
      email_verified: true,
      phone_verified: true,
      role,
      preferred_language: body.preferred_language || 'en',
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
    return NextResponse.redirect(new URL('/login', req.url));
  }
  if (path === '/auth/complete-profile' && method === 'POST') {
    const user = getAuthUser(req, store) ?? store.users[0];
    const body = await parseBody(req);
    Object.assign(user, body);
    return ok(user, 'Profile updated');
  }

  if (path === '/categories' && method === 'GET') return ok(store.categories);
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
    return ok({
      popular_products: store.products,
      boosted_products: store.products.filter((p) => p.is_boosted),
      top_traders: [...store.traders].sort((a, b) => b.average_rating - a.average_rating),
    });
  }

  if (path === '/search' && method === 'GET') {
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
    const results = [
      ...prods.map((p) => ({ ...p, search_type: 'product' })),
      ...traders.map((t) => ({ ...t, search_type: 'trader' })),
    ];
    return ok({ results, products: prods, traders, total: results.length });
  }

  if ((path === '/map/discover' || path === '/map/nearby') && method === 'GET') {
    return ok({ markets: store.markets, traders: store.traders, stalls: store.stalls });
  }

  if (path === '/traders/featured' && method === 'GET') return ok(store.traders);
  if ((path === '/traders/nearby' || path === '/traders/search') && method === 'GET') {
    const q = (sp.get('q') || '').toLowerCase();
    return ok(q ? store.traders.filter((t) => t.business_name.toLowerCase().includes(q)) : store.traders);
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
    const user = getAuthUser(req, store) ?? store.users[0];
    if (method === 'GET') return ok(user);
    const body = await parseBody(req);
    Object.assign(user, body);
    return ok(user, 'Profile updated');
  }
  if (path === '/profile/default-delivery' && method === 'POST') {
    const user = getAuthUser(req, store) ?? store.users[0];
    const body = await parseBody(req);
    if (body.default_delivery_mtaa !== undefined) user.default_delivery_mtaa = String(body.default_delivery_mtaa);
    if (body.default_delivery_address !== undefined) user.default_delivery_address = String(body.default_delivery_address);
    if (body.default_delivery_latitude !== undefined && body.default_delivery_latitude !== '') {
      const lat = Number(body.default_delivery_latitude);
      if (Number.isFinite(lat)) user.default_delivery_latitude = lat;
    }
    if (body.default_delivery_longitude !== undefined && body.default_delivery_longitude !== '') {
      const lng = Number(body.default_delivery_longitude);
      if (Number.isFinite(lng)) user.default_delivery_longitude = lng;
    }
    return ok(user, 'Default delivery address updated');
  }

  const computeDeliveryFee = (pickupLat: number, pickupLng: number, destLat: number, destLng: number): number => {
    let dist = 3.0;
    if (pickupLat && pickupLng && destLat && destLng) {
      const R = 6371;
      const dLat = ((destLat - pickupLat) * Math.PI) / 180;
      const dLng = ((destLng - pickupLng) * Math.PI) / 180;
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos((pickupLat * Math.PI) / 180) *
          Math.cos((destLat * Math.PI) / 180) *
          Math.sin(dLng / 2) *
          Math.sin(dLng / 2);
      dist = Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 100) / 100;
    }
    const safeDist = Math.min(Math.max(0, dist), 15.0);
    const rawFee = Math.round((50 + safeDist * 20) * 100) / 100;
    return Math.max(20, Math.min(rawFee, 300));
  };

  if (path === '/reservations/bulk' && method === 'POST') {
    const body = await parseBody(req);
    const user = getAuthUser(req, store) ?? store.users[0];
    const items = Array.isArray(body.items) ? body.items : [];
    const totalSubtotal = items.reduce((sum: number, item: any) => {
      const p = store.products.find((prod) => prod.id === Number(item.product_id)) ?? store.products[0];
      return sum + Number(p.active_price ?? p.price) * Math.max(1, Number(item.quantity || 1));
    }, 0);
    const applyServiceFee = totalSubtotal > 200;
    const created = items.map((item: any, idx: number) => {
      const product = store.products.find((p) => p.id === Number(item.product_id)) ?? store.products[0];
      const qty = Math.max(1, Number(item.quantity || 1));
      const unitPrice = Number(product.active_price ?? product.price);
      const serviceFee = idx === 0 && applyServiceFee ? 10 : 0;
      let deliveryFee = 0;
      if (body.delivery_option && idx === 0) {
        const trader = store.traders.find((t) => t.id === product.trader_id) ?? product.trader;
        const tLat = Number(trader?.latitude ?? 0);
        const tLng = Number(trader?.longitude ?? 0);
        const mLat = Number(trader?.market?.latitude ?? 0);
        const mLng = Number(trader?.market?.longitude ?? 0);
        const hasTraderPin = Number.isFinite(tLat) && Number.isFinite(tLng) && tLat !== 0 && tLng !== 0;
        const pLat = hasTraderPin ? tLat : mLat;
        const pLng = hasTraderPin ? tLng : mLng;
        deliveryFee = computeDeliveryFee(pLat, pLng, Number(body.delivery_latitude || 0), Number(body.delivery_longitude || 0));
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
        total_amount: unitPrice * qty + serviceFee + deliveryFee,
        status: 'pending',
        delivery_option: Boolean(body.delivery_option),
        delivery_status: body.delivery_option ? 'pending_assignment' : null,
        delivery_mtaa: body.delivery_mtaa ?? user.default_delivery_mtaa ?? null,
        delivery_address: body.delivery_address ?? user.default_delivery_address ?? null,
        notes: body.notes ?? '',
        pickup_deadline: nowIso(3600 * 24 * 1000),
        created_at: nowIso(),
        product,
        resident: user,
        trader: product.trader,
      };
      store.reservations.unshift(reservation);
      return reservation;
    });
    return ok(created, 'Bulk reservations created', 201);
  }

  if (path === '/reservations') {
    if (method === 'GET') {
      const statusFilter = sp.get('status');
      return ok(statusFilter ? store.reservations.filter((r) => r.status === statusFilter) : store.reservations);
    }
    if (method === 'POST') {
      const body = await parseBody(req);
      const user = getAuthUser(req, store) ?? store.users[0];
      const product = store.products.find((p) => p.id === Number(body.product_id)) ?? store.products[0];
      const qty = Math.max(1, Number(body.quantity || 1));
      const unitPrice = Number(product.active_price ?? product.price);
      const subtotal = unitPrice * qty;
      const serviceFee = subtotal > 200 ? 10 : 0;
      let deliveryFee = 0;
      if (body.delivery_option) {
        const trader = store.traders.find((t) => t.id === product.trader_id) ?? product.trader;
        const tLat = Number(trader?.latitude ?? 0);
        const tLng = Number(trader?.longitude ?? 0);
        const mLat = Number(trader?.market?.latitude ?? 0);
        const mLng = Number(trader?.market?.longitude ?? 0);
        const hasTraderPin = Number.isFinite(tLat) && Number.isFinite(tLng) && tLat !== 0 && tLng !== 0;
        const pLat = hasTraderPin ? tLat : mLat;
        const pLng = hasTraderPin ? tLng : mLng;
        deliveryFee = computeDeliveryFee(pLat, pLng, Number(body.delivery_latitude || 0), Number(body.delivery_longitude || 0));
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
        delivery_mtaa: body.delivery_mtaa ?? user.default_delivery_mtaa ?? null,
        delivery_address: body.delivery_address ?? user.default_delivery_address ?? null,
        notes: body.notes ?? '',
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
    const r = store.reservations.find((x) => x.id === Number(resReceiptMatch[1])) ?? store.reservations[0];
    const receiptText = `Soko Mtaa E-Receipt\nCode: ${r.reservation_code}\nItem: ${r.product?.name ?? 'Produce'} x${r.quantity}\nTotal: KES ${r.total_amount}\nStatus: ${r.status}\n`;
    return new NextResponse(receiptText, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="Receipt_${r.reservation_code}.txt"`,
      },
    });
  }

  const resMatch = path.match(/^\/reservations\/(\d+)(\/(cancel|complete|pay|status))?$/);
  if (resMatch) {
    const rId = Number(resMatch[1]);
    const sub = resMatch[3];
    const res = store.reservations.find((x) => x.id === rId);
    if (!res) return fail('Reservation not found', 404);
    if (method === 'GET') return ok(res);
    if (sub === 'cancel') { res.status = 'cancelled'; return ok(res, 'Reservation cancelled'); }
    if (sub === 'complete') { res.status = 'completed'; return ok(res, 'Reservation completed'); }
    if (sub === 'pay') { res.status = 'paid'; return ok(res, 'Reservation paid'); }
    const body = await parseBody(req);
    if (body.status) res.status = body.status;
    return ok(res, 'Reservation updated');
  }

  if (path === '/resident/dashboard/stats' && method === 'GET') {
    return ok({
      active_reservations: store.reservations.filter((r) => ['pending', 'paid', 'ready'].includes(r.status)).length,
      total_reservations: store.reservations.length,
      unread_notifications: store.notifications.filter((n) => !n.is_read).length,
      points: 185,
    });
  }
  if (path === '/resident/menu-counts' && method === 'GET') {
    return ok({
      reservations: store.reservations.filter((r) => r.status === 'pending').length,
      notifications: store.notifications.filter((n) => !n.is_read).length,
      watchlist: store.watchlist.length,
    });
  }
  if (path === '/resident/reviews' && method === 'GET') return ok(store.reviews);
  if (path === '/resident/payments' && method === 'GET') return ok(store.payments);
  if (path === '/resident/complaints') {
    if (method === 'GET') return ok(store.complaints);
    const body = await parseBody(req);
    const item = { id: store.nextId++, user_id: 1, market_id: 1, status: 'open', priority: 1, created_at: nowIso(), ...body };
    store.complaints.unshift(item);
    return ok(item, 'Complaint submitted', 201);
  }
  if (path.startsWith('/resident/wallet')) {
    if (path.includes('transactions')) return ok(store.walletTransactions);
    if (method === 'POST') return ok({ balance: 1735, status: 'completed' }, 'Wallet updated');
    return ok({ balance: 1735, currency: 'KES', transactions: store.walletTransactions });
  }

  if (path === '/watchlist') {
    if (method === 'GET') return ok(store.products.filter((p) => store.watchlist.includes(p.id)));
    const body = await parseBody(req);
    const pid = Number(body.product_id);
    if (pid && !store.watchlist.includes(pid)) store.watchlist.push(pid);
    return ok({ product_id: pid }, 'Added to watchlist');
  }
  const watchMatch = path.match(/^\/watchlist\/(\d+)$/);
  if (watchMatch && method === 'DELETE') {
    store.watchlist = store.watchlist.filter((id) => id !== Number(watchMatch[1]));
    return ok(null, 'Removed from watchlist');
  }

  if (path.startsWith('/payments/mpesa/')) {
    if (path.endsWith('/stkpush') && method === 'POST') {
      const body = await parseBody(req);
      if (Array.isArray(body.target_ids)) {
        for (const id of body.target_ids) {
          const r = store.reservations.find((x) => x.id === Number(id));
          if (r) r.status = 'paid';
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

  if (path === '/notifications') return ok(store.notifications);
  if (path === '/notifications/read-all' && method === 'POST') {
    store.notifications.forEach((n) => { n.is_read = true; });
    return ok(null, 'All notifications marked as read');
  }
  const notifReadMatch = path.match(/^\/notifications\/(\d+)\/read$/);
  if (notifReadMatch) {
    const n = store.notifications.find((x) => x.id === Number(notifReadMatch[1]));
    if (n) n.is_read = true;
    return ok(n, 'Marked as read');
  }

  if (path === '/notices') {
    if (method === 'GET') return ok(store.notices);
    const body = await parseBody(req);
    const item = { id: store.nextId++, market_id: 1, type: 'general', audience: 'all', is_pinned: false, created_at: nowIso(), ...body };
    store.notices.unshift(item);
    return ok(item, 'Notice created', 201);
  }
  if (path === '/complaints') {
    if (method === 'GET') return ok(store.complaints);
    const body = await parseBody(req);
    const item = { id: store.nextId++, user_id: 1, market_id: 1, status: 'open', priority: 1, created_at: nowIso(), ...body };
    store.complaints.unshift(item);
    return ok(item, 'Complaint submitted', 201);
  }
  if (path === '/reports' && method === 'GET') {
    if (!Array.isArray(store.reports)) store.reports = [];
    return ok(store.reports);
  }
  if (path === '/reports/activity' && method === 'POST') {
    if (!Array.isArray(store.reports)) store.reports = [];
    const body = await parseBody(req);
    const typeLabel: Record<string, string> = {
      revenue: 'Financial Revenue Report',
      activity: 'Market Activity Report',
      audit: 'Security Audit Report',
    };
    const rType = String(body.type || 'activity');
    const report = {
      id: store.nextId++,
      title: body.title || `${typeLabel[rType] || 'System Report'} (${body.end_date || nowIso().slice(0, 10)})`,
      type: rType,
      format: body.format === 'xlsx' ? 'xlsx' : 'pdf',
      start_date: body.start_date || nowIso(-86400 * 30 * 1000).slice(0, 10),
      end_date: body.end_date || nowIso().slice(0, 10),
      created_at: nowIso(),
    };
    store.reports.unshift(report);
    return ok(report, 'Report generated successfully', 201);
  }
  const reportDownloadMatch = path.match(/^\/reports\/(\d+)\/download$/);
  if (reportDownloadMatch && method === 'GET') {
    const report = (store.reports || []).find((r) => r.id === Number(reportDownloadMatch[1]));
    if (!report) return fail('Report not found', 404);
    const csvRows = [
      ['Title', 'Type', 'Format', 'Start Date', 'End Date', 'Generated At'].join(','),
      [report.title, report.type, report.format, report.start_date, report.end_date, report.created_at]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(','),
    ].join('\n');
    return new NextResponse(csvRows, {
      status: 200,
      headers: {
        'Content-Type': report.format === 'xlsx' ? 'text/csv; charset=utf-8' : 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${String(report.title).replace(/\s+/g, '_')}.${report.format}"`,
      },
    });
  }
  const reportDeleteMatch = path.match(/^\/reports\/(\d+)$/);
  if (reportDeleteMatch && method === 'DELETE') {
    store.reports = (store.reports || []).filter((r) => r.id !== Number(reportDeleteMatch[1]));
    return ok(null, 'Report deleted');
  }

  if (path === '/trader/me' && method === 'GET') {
    const authUser = getAuthUser(req, store);
    const trader = (authUser ? store.traders.find((t) => t.user_id === authUser.id) : null) ?? store.traders[0];
    const market = store.markets.find((m) => m.id === trader.market_id) ?? trader.market ?? null;
    const stall = store.stalls.find((s) => s.id === trader.stall_id) ?? trader.stall ?? null;
    const user = store.users.find((u) => u.id === trader.user_id) ?? trader.user ?? null;
    return ok({ ...trader, market, stall, user });
  }
  if (path === '/trader/setup' || path === '/trader/update') {
    const body = await parseBody(req);
    const authUser = getAuthUser(req, store);
    const trader = (authUser ? store.traders.find((t) => t.user_id === authUser.id) : null) ?? store.traders[0];
    const market = store.markets.find((m) => m.id === Number(body.market_id ?? trader.market_id)) ?? trader.market ?? null;
    const isManaged = path === '/trader/update' && trader.stall_type === 'managed';
    const updates = { ...body };

    if (isManaged) {
      // Managed traders cannot overwrite their own coordinates; lock them to the allocated market center
      delete updates.latitude;
      delete updates.longitude;
      if (market && market.latitude !== undefined && market.longitude !== undefined) {
        trader.latitude = Number(market.latitude);
        trader.longitude = Number(market.longitude);
      }
    } else {
      if (updates.latitude !== undefined && updates.latitude !== null && updates.latitude !== '') {
        const lat = Number(updates.latitude);
        if (Number.isFinite(lat)) updates.latitude = lat;
        else delete updates.latitude;
      } else if (updates.latitude === '' || updates.latitude === null) {
        delete updates.latitude;
      }
      if (updates.longitude !== undefined && updates.longitude !== null && updates.longitude !== '') {
        const lng = Number(updates.longitude);
        if (Number.isFinite(lng)) updates.longitude = lng;
        else delete updates.longitude;
      } else if (updates.longitude === '' || updates.longitude === null) {
        delete updates.longitude;
      }
    }

    Object.assign(trader, updates);
    const resolvedMarket = store.markets.find((m) => m.id === trader.market_id) ?? market ?? null;
    const stall = store.stalls.find((s) => s.id === trader.stall_id) ?? trader.stall ?? null;
    const user = store.users.find((u) => u.id === trader.user_id) ?? trader.user ?? null;
    // Keep nested product.trader references in sync so delivery fee calculations use updated coordinates immediately
    store.products.forEach((p) => {
      if (p.trader_id === trader.id) {
        p.trader = { ...trader, market: resolvedMarket, stall };
      }
    });
    return ok({ ...trader, market: resolvedMarket, stall, user }, 'Trader profile updated');
  }
  if ((path === '/trader/stats' || path === '/trader/analytics/stats') && method === 'GET') {
    return ok({
      total_revenue: 18450,
      pending_reservations: store.reservations.filter((r) => r.status === 'pending').length,
      completed_reservations: store.reservations.filter((r) => r.status === 'completed').length + 14,
      low_stock_items: store.products.filter((p) => p.stock_status === 'low').length,
      out_of_stock_items: store.products.filter((p) => p.stock_status === 'out_of_stock').length,
      profile_views: store.traders[0].profile_views,
      growth: '+12.4%',
    });
  }
  if (path.startsWith('/trader/analytics')) {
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
    if (path.includes('products')) return ok(store.products.slice(0, 5));
    return ok({ trends: buildTrends(7), top_products: store.products.slice(0, 5) });
  }
  if (path === '/trader/reservations/recent' || path === '/trader/reservations') return ok(store.reservations);
  if (path === '/trader/reviews' || path.startsWith('/trader/reviews/')) return ok(store.reviews);
  if (path === '/trader/complaints') return ok(store.complaints);
  if (path.startsWith('/trader/wallet')) {
    if (path.includes('transactions')) return ok(store.walletTransactions);
    return ok({ balance: 14200, currency: 'KES', transactions: store.walletTransactions });
  }
  if (path === '/fees' || path.startsWith('/fees/')) return ok(store.marketFees);
  if (path === '/trader/stalls/available' && method === 'GET') return ok(store.stalls.filter((s) => s.status === 'available'));
  if (path === '/trader/stall-application') {
    if (method === 'GET') return ok(store.applications);
    const body = await parseBody(req);
    const item = { id: store.nextId++, trader_id: 1, market_id: 1, status: 'pending', created_at: nowIso(), ...body };
    store.applications.unshift(item);
    return ok(item, 'Application submitted', 201);
  }
  if (path === '/trader/settings' || path === '/trader/mpesa-integration') {
    if (method === 'GET') return ok({ is_open: true, opening_time: '06:00', closing_time: '18:30', mpesa_number: '0722334455' });
    return ok(await parseBody(req), 'Settings saved');
  }

  if (path === '/products') {
    if (method === 'GET') return ok(store.products);
    const body = await parseBody(req);
    const cat = store.categories.find((c) => c.id === Number(body.category_id)) ?? store.categories[0];
    const stockQty = Number(body.stock_quantity ?? 10);
    const item = {
      id: store.nextId++,
      trader_id: 1,
      category_id: cat.id,
      name: body.name || 'New Product',
      name_sw: body.name_sw || null,
      description: body.description || '',
      price: Number(body.price || 100),
      active_price: Number(body.price || 100),
      unit: body.unit || 'piece',
      stock_quantity: stockQty,
      stock_status: stockQty === 0 ? 'out_of_stock' : stockQty <= 5 ? 'low' : 'available',
      image_url: null,
      is_active: true,
      is_boosted: false,
      total_reservations: 0,
      category: cat,
      trader: store.traders[0],
    };
    store.products.unshift(item);
    return ok(item, 'Product created', 201);
  }
  const prodMatch = path.match(/^\/products\/(\d+)$/);
  if (prodMatch) {
    const idx = store.products.findIndex((p) => p.id === Number(prodMatch[1]));
    if (idx === -1) return fail('Product not found', 404);
    if (method === 'GET') return ok(store.products[idx]);
    if (method === 'PUT' || method === 'PATCH') {
      const body = await parseBody(req);
      const updated = { ...store.products[idx], ...body };
      if (body.price !== undefined) updated.active_price = Number(body.price);
      if (body.stock_quantity !== undefined) {
        const q = Number(body.stock_quantity);
        updated.stock_status = q === 0 ? 'out_of_stock' : q <= 5 ? 'low' : 'available';
      }
      store.products[idx] = updated;
      return ok(updated, 'Product updated');
    }
    if (method === 'DELETE') {
      store.products.splice(idx, 1);
      return ok(null, 'Product deleted');
    }
  }

  if (path === '/delivery/stats' && method === 'GET') {
    return ok({ total_deliveries: 24, pending_deliveries: 2, completed_today: 3, total_earnings: 2640, rating: 4.9 });
  }
  if (path === '/delivery/profile') return ok({ id: 1, user_id: 4, is_available: true, vehicle_type: 'boda', rating: 4.9, total_deliveries: 24 });
  if (path === '/delivery/orders' || path === '/delivery/pending-shipments') return ok(store.reservations.filter((r) => r.delivery_option));
  if (path.startsWith('/delivery/wallet')) return ok({ balance: 2640, currency: 'KES', transactions: store.walletTransactions });
  if (path.startsWith('/delivery/')) return ok({ success: true }, 'Delivery updated');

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
  if (path === '/admin/delivery-riders' || path.startsWith('/admin/delivery-riders')) {
    return ok([{ id: 1, name: 'Brian Kiprop', phone: '0733445566', status: 'verified', is_available: true, total_deliveries: 24 }]);
  }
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
