import crypto from 'node:crypto';
import {
  fetchSupabaseTable,
  getAdminPasswordCandidates,
  isValidAdminToken,
  issueAdminToken,
  safeExternalImageUrl,
  sanitizeIdSegment,
  supabaseRest,
  timingSafeEqualsStr,
  verifyDirectPostgresPassword,
} from './_admin.js';
import { SAMPLE_CATEGORIES, getFullCatalogProducts } from './_catalog.js';
import {
  cleanEnvValue,
  getSupabaseConfig,
  isValidSupabaseUrl,
  parseBody,
  sendJson,
  setCors,
} from './_shared.js';

const DELIVERY_STEPS = [
  'Order Placed',
  'Confirmed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

function getSubRoute(req) {
  const fromQuery = String(req.query?.__route || '').trim();
  if (fromQuery) return fromQuery.replace(/^\/+|\/+$/g, '');
  const u = new URL(req.url || '/', 'http://localhost');
  const qRoute = (u.searchParams.get('__route') || '').trim();
  if (qRoute) return qRoute.replace(/^\/+|\/+$/g, '');
  const pathname = String(u.pathname || '').replace(/^\/+|\/+$/g, '');
  return pathname.replace(/^api\/admin\/?/i, '').replace(/^\/+|\/+$/g, '');
}

function requireAuth(req, res) {
  if (!isValidAdminToken(req)) {
    sendJson(res, 401, {
      error: 'Database portal is locked. Enter your database password to continue.',
    });
    return false;
  }
  return true;
}

function mapProduct(p, idx = 0) {
  return {
    id: p.id ?? idx + 1,
    slug: p.slug ?? '',
    name: p.name ?? 'Product',
    description: p.description ?? '',
    price: Number(p.price ?? 0),
    originalPrice: p.original_price != null ? Number(p.original_price) : null,
    imageUrl: p.image_url ?? '',
    stock: Number(p.stock ?? 0),
    category: p.category ?? 'General',
    specs: p.specs ?? '',
    rating: Number(p.rating ?? 0),
    reviewCount: Number(p.review_count ?? 0),
    isFeatured: Boolean(p.is_featured),
    createdAt: p.created_at ?? new Date().toISOString(),
  };
}

function mapResell(r, idx = 0) {
  return {
    id: r.id ?? idx + 1,
    userUid: r.user_uid ?? '',
    sellerName: r.seller_name ?? 'Kartx Seller',
    productId: r.product_id ?? null,
    resellCode: r.resell_code ?? '',
    productName: r.product_name ?? 'Listing',
    category: r.category ?? 'General',
    imageUrl: r.image_url ?? '',
    description: r.description ?? '',
    isCustom: Boolean(r.is_custom),
    basePrice: Number(r.base_price ?? 0),
    resellPrice: Number(r.resell_price ?? 0),
    profitPerUnit: Number(r.profit_per_unit ?? 0),
    note: r.note ?? '',
    soldCount: Number(r.sold_count ?? 0),
    totalEarned: Number(r.total_earned ?? 0),
    isPublished: r.is_published !== false,
    createdAt: r.created_at ?? new Date().toISOString(),
  };
}

async function handleStatus(req, res) {
  const candidates = getAdminPasswordCandidates();
  const sb = getSupabaseConfig(req);
  let supabaseHost = '';
  if (sb?.url) {
    try {
      supabaseHost = new URL(sb.url).hostname;
    } catch {
      supabaseHost = '';
    }
  }
  sendJson(res, 200, {
    envConfigured: candidates.length > 0 || Boolean(sb),
    hasCustomPassword: false,
    claimed: false,
    unlocked: isValidAdminToken(req),
    supabaseConnected: Boolean(sb),
    supabaseHost,
  });
}

async function handleLock(_req, res) {
  sendJson(res, 200, { locked: true });
}

async function handleUnlock(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }
  const body = await parseBody(req);
  const entered = String(body?.password ?? '');
  const trimmed = entered.trim();
  if (!trimmed) {
    sendJson(res, 400, { error: 'Password is required.' });
    return;
  }
  const candidates = getAdminPasswordCandidates();
  const envMatched = candidates.some(
    (secret) => timingSafeEqualsStr(entered, secret) || timingSafeEqualsStr(trimmed, secret),
  );
  const pgMatched = envMatched ? true : await verifyDirectPostgresPassword(trimmed);

  if (!envMatched && !pgMatched) {
    if (candidates.length === 0) {
      sendJson(res, 409, {
        error:
          'No database password is configured in environment variables yet. Set POSTGRES_PASSWORD or ADMIN_PASSWORD in Vercel Settings.',
      });
      return;
    }
    sendJson(res, 401, { error: 'Incorrect Supabase database or admin password.' });
    return;
  }
  sendJson(res, 200, { adminToken: issueAdminToken() });
}

async function handleConnectSupabase(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }
  const body = await parseBody(req);
  const supabaseUrl = cleanEnvValue(body?.supabaseUrl).replace(/\/+$/, '');
  const serviceKey = cleanEnvValue(body?.serviceKey);
  const dbPassword = String(body?.dbPassword ?? '').trim();

  if (!isValidSupabaseUrl(supabaseUrl)) {
    sendJson(res, 400, {
      error: 'Enter a valid Supabase Project URL (for example: https://yourproject.supabase.co).',
    });
    return;
  }
  if (!serviceKey || serviceKey.length < 24) {
    sendJson(res, 400, {
      error: 'Enter your Supabase service_role (or secret) key to inspect database tables.',
    });
    return;
  }

  // Verify live REST connection to Supabase
  try {
    const ping = await fetch(`${supabaseUrl}/rest/v1/`, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    });
    if (!ping.ok) {
      sendJson(res, 401, {
        error: `Supabase rejected the Service Role Key (HTTP ${ping.status}). Check your Project Settings → API.`,
      });
      return;
    }
  } catch {
    sendJson(res, 502, { error: 'Unable to reach Supabase server. Check the URL and internet connection.' });
    return;
  }

  // If a Postgres DB password was supplied, verify it cleanly against direct Supabase DB host when possible
  if (dbPassword) {
    const ref = new URL(supabaseUrl).hostname.split('.')[0];
    const conn = `postgresql://postgres:${encodeURIComponent(dbPassword)}@db.${ref}.supabase.co:5432/postgres`;
    const candidates = getAdminPasswordCandidates();
    const matchesEnv = candidates.some((s) => timingSafeEqualsStr(dbPassword, s));
    if (!matchesEnv) {
      const pgOk = await verifyDirectPostgresPassword(dbPassword, conn);
      // Do not block if Vercel serverless network blocks direct 5432 without pooler; service_role already proved ownership!
      void pgOk;
    }
  }

  sendJson(res, 200, {
    adminToken: issueAdminToken({ url: supabaseUrl, key: serviceKey }),
    supabaseHost: new URL(supabaseUrl).hostname,
  });
}

async function handleSeedCatalog(req, res) {
  if (!requireAuth(req, res)) return;
  const sb = getSupabaseConfig(req);
  if (!sb) {
    sendJson(res, 503, { error: 'Supabase is not connected.' });
    return;
  }

  const catPayload = SAMPLE_CATEGORIES.map((c) => ({
    name: c.name,
    slug: c.slug,
    image_url: c.imageUrl,
  }));
  const catRes = await supabaseRest(
    'categories?on_conflict=slug',
    {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(catPayload),
    },
    req,
  );
  if (!catRes.ok) {
    sendJson(res, catRes.status || 500, {
      error: `Failed to sync categories into Supabase: ${catRes.error}`,
    });
    return;
  }

  const allProducts = getFullCatalogProducts();
  let inserted = 0;
  for (let i = 0; i < allProducts.length; i += 80) {
    const chunk = allProducts.slice(i, i + 80).map((p) => ({
      name: p.name,
      slug: p.slug,
      description: p.description,
      price: p.price,
      original_price: p.originalPrice ?? p.price,
      image_url: p.imageUrl,
      stock: p.stock,
      category: p.category,
      specs: p.specs ?? '',
      rating: p.rating ?? 4.5,
      review_count: p.reviewCount ?? 0,
      is_featured: Boolean(p.isFeatured),
    }));
    const pRes = await supabaseRest(
      'products?on_conflict=slug',
      {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(chunk),
      },
      req,
    );
    if (!pRes.ok) {
      // Fallback insert without optional columns in case older schema only has core columns
      const minimalChunk = allProducts.slice(i, i + 80).map((p) => ({
        name: p.name,
        description: p.description,
        price: p.price,
        image_url: p.imageUrl,
        stock: p.stock,
        category: p.category,
        rating: p.rating ?? 4.5,
      }));
      const retry = await supabaseRest(
        'products',
        {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify(minimalChunk),
        },
        req,
      );
      if (!retry.ok) {
        sendJson(res, retry.status || 500, {
          error: `Synced ${inserted} items, then failed: ${retry.error}`,
        });
        return;
      }
    }
    inserted += chunk.length;
  }

  sendJson(res, 200, {
    ok: true,
    syncedCategories: catPayload.length,
    syncedProducts: inserted,
  });
}

async function handlePasswordChange(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }
  if (!requireAuth(req, res)) return;
  sendJson(res, 400, {
    error:
      'On Vercel, the database portal password matches your Supabase Database Password or ADMIN_PASSWORD in Vercel Settings → Environment Variables.',
  });
}

async function handleAnalytics(req, res) {
  if (!requireAuth(req, res)) return;
  const sb = getSupabaseConfig(req);
  if (!sb) {
    sendJson(res, 503, {
      error:
        'Supabase is not connected to this deployment. Click "Connect Live Supabase" or add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel Environment Variables.',
    });
    return;
  }

  let supabaseHost = '';
  try {
    supabaseHost = new URL(sb.url).hostname;
  } catch {
    supabaseHost = '';
  }

  const [
    resUsers,
    resCategories,
    resProducts,
    resCart,
    resOrders,
    resTracking,
    resWishlist,
    resReviews,
    resAddresses,
    resCoupons,
    resNotifications,
    resTickets,
    resCalls,
    resLogs,
    resSessions,
    resAlerts,
    resQuestions,
    resResell,
    resResellShops,
    resBranches,
  ] = await Promise.all([
    fetchSupabaseTable('users', 'select=*&order=created_at.desc&limit=500', req),
    fetchSupabaseTable('categories', 'select=*&limit=200', req),
    fetchSupabaseTable('products', 'select=*&order=created_at.desc&limit=500', req),
    fetchSupabaseTable('cart', 'select=*&limit=500', req),
    fetchSupabaseTable('orders', 'select=*&order=created_at.desc&limit=500', req),
    fetchSupabaseTable('order_tracking', 'select=*&order=timestamp.desc&limit=500', req),
    fetchSupabaseTable('wishlist', 'select=*&limit=500', req),
    fetchSupabaseTable('reviews', 'select=*&order=created_at.desc&limit=500', req),
    fetchSupabaseTable('addresses', 'select=*&order=created_at.desc&limit=500', req),
    fetchSupabaseTable('coupons', 'select=*&limit=100', req),
    fetchSupabaseTable('notifications', 'select=*&order=created_at.desc&limit=500', req),
    fetchSupabaseTable('help_tickets', 'select=*&order=created_at.desc&limit=200', req),
    fetchSupabaseTable('call_recordings', 'select=*&order=created_at.desc&limit=200', req),
    fetchSupabaseTable('message_logs', 'select=*&order=sent_at.desc&limit=200', req),
    fetchSupabaseTable('tracking_sessions', 'select=*&order=updated_at.desc&limit=200', req),
    fetchSupabaseTable('admin_alerts', 'select=*&order=created_at.desc&limit=200', req),
    fetchSupabaseTable('product_questions', 'select=*&order=created_at.desc&limit=200', req),
    fetchSupabaseTable('resell_listings', 'select=*&order=created_at.desc&limit=300', req),
    fetchSupabaseTable('resell_shops', 'select=*&order=updated_at.desc&limit=300', req),
    fetchSupabaseTable('store_branches', 'select=*&order=code.asc&limit=100', req),
  ]);

  const rawUsers = resUsers.rows;
  const rawCategories = resCategories.rows;
  const rawProducts = resProducts.rows;
  const rawCart = resCart.rows;
  const rawOrders = resOrders.rows;
  const rawTracking = resTracking.rows;
  const rawWishlist = resWishlist.rows;
  const rawReviews = resReviews.rows;
  const rawAddresses = resAddresses.rows;
  const rawCoupons = resCoupons.rows;
  const rawNotifications = resNotifications.rows;
  const rawTickets = resTickets.rows;
  const rawCalls = resCalls.rows;
  const rawLogs = resLogs.rows;
  const rawSessions = resSessions.rows;
  const rawAlerts = resAlerts.rows;
  const rawQuestions = resQuestions.rows;
  const rawResell = resResell.rows;
  const rawResellShops = resResellShops.rows;
  const rawBranches = resBranches.rows;

  const tableStats = [
    { name: 'users', label: 'Users', tab: 'users', count: rawUsers.length, ok: resUsers.ok, error: resUsers.error },
    { name: 'products', label: 'Products', tab: 'products', count: rawProducts.length, ok: resProducts.ok, error: resProducts.error },
    { name: 'categories', label: 'Categories', tab: 'categories', count: rawCategories.length, ok: resCategories.ok, error: resCategories.error },
    { name: 'orders', label: 'Orders', tab: 'orders', count: rawOrders.length, ok: resOrders.ok, error: resOrders.error },
    { name: 'order_tracking', label: 'Order Tracking', tab: 'order_tracking', count: rawTracking.length, ok: resTracking.ok, error: resTracking.error },
    { name: 'cart', label: 'Carts', tab: 'cart', count: rawCart.length, ok: resCart.ok, error: resCart.error },
    { name: 'wishlist', label: 'Wishlists', tab: 'wishlist', count: rawWishlist.length, ok: resWishlist.ok, error: resWishlist.error },
    { name: 'reviews', label: 'Reviews', tab: 'reviews', count: rawReviews.length, ok: resReviews.ok, error: resReviews.error },
    { name: 'addresses', label: 'Addresses', tab: 'addresses', count: rawAddresses.length, ok: resAddresses.ok, error: resAddresses.error },
    { name: 'coupons', label: 'Coupons', tab: 'coupons', count: rawCoupons.length, ok: resCoupons.ok, error: resCoupons.error },
    { name: 'notifications', label: 'Notifications', tab: 'notifications', count: rawNotifications.length, ok: resNotifications.ok, error: resNotifications.error },
    { name: 'resell_shops', label: 'Seller Shops', tab: 'resell_listings', count: rawResellShops.length, ok: resResellShops.ok, error: resResellShops.error },
    { name: 'resell_listings', label: 'Resell Listings', tab: 'resell_listings', count: rawResell.length, ok: resResell.ok, error: resResell.error },
    { name: 'store_branches', label: 'Store Branches', tab: 'store_branches', count: rawBranches.length, ok: resBranches.ok, error: resBranches.error },
    { name: 'help_tickets', label: 'Help Tickets', tab: 'help_tickets', count: rawTickets.length, ok: resTickets.ok, error: resTickets.error },
    { name: 'call_recordings', label: 'Call Recordings', tab: 'call_recordings', count: rawCalls.length, ok: resCalls.ok, error: resCalls.error },
    { name: 'product_questions', label: 'Product Q&A', tab: 'qa', count: rawQuestions.length, ok: resQuestions.ok, error: resQuestions.error },
    { name: 'message_logs', label: 'Message Logs', tab: 'message_logs', count: rawLogs.length, ok: resLogs.ok, error: resLogs.error },
    { name: 'tracking_sessions', label: 'Tracking Sessions', tab: 'tracking_sessions', count: rawSessions.length, ok: resSessions.ok, error: resSessions.error },
    { name: 'admin_alerts', label: 'Admin Alerts', tab: 'admin_alerts', count: rawAlerts.length, ok: resAlerts.ok, error: resAlerts.error },
  ];

  const users = rawUsers.map((u, idx) => ({
    id: idx + 1,
    uid: u.uid,
    email: u.email ?? '',
    phone: u.phone ?? null,
    displayName: u.display_name ?? null,
    address: u.address ?? null,
    role: u.role ?? 'customer',
    loyaltyPoints: Number(u.loyalty_points ?? 0),
    referralCode: u.referral_code ?? null,
    referralCount: Number(u.referral_count ?? 0),
    createdAt: u.created_at ?? new Date().toISOString(),
  }));

  const categories = rawCategories.map((c, idx) => ({
    id: c.id ?? idx + 1,
    name: c.name ?? 'Category',
    slug: c.slug ?? '',
    imageUrl: c.image_url ?? '',
    description: c.description ?? '',
  }));

  const products = rawProducts.map(mapProduct);

  const orders = rawOrders.map((o, idx) => ({
    id: o.id ?? idx + 1,
    userUid: o.user_uid ?? '',
    items: Array.isArray(o.items) ? o.items : [],
    subtotalAmount: Number(o.subtotal_amount ?? o.total_amount ?? 0),
    discountAmount: Number(o.discount_amount ?? 0),
    giftWrapFee: Number(o.gift_wrap_fee ?? 0),
    deliveryFee: Number(o.delivery_fee ?? 0),
    platformFee: Number(o.platform_fee ?? 0),
    gstAmount: Number(o.gst_amount ?? 0),
    loyaltyPointsUsed: Number(o.loyalty_points_used ?? 0),
    loyaltyPointsEarned: Number(o.loyalty_points_earned ?? 0),
    couponCode: o.coupon_code ?? null,
    giftWrap: Boolean(o.gift_wrap),
    giftMessage: o.gift_message ?? null,
    deliverySlot: o.delivery_slot ?? null,
    totalAmount: Number(o.total_amount ?? 0),
    shippingAddress: o.shipping_address ?? {
      fullName: '',
      phone: '',
      street: '',
      city: '',
      state: '',
      pincode: '',
    },
    paymentStatus: o.payment_status ?? 'pending',
    razorpayOrderId: o.razorpay_order_id ?? null,
    razorpayPaymentId: o.razorpay_payment_id ?? null,
    razorpaySignature: o.razorpay_signature ?? null,
    deliveryStatus: o.delivery_status ?? 'Order Placed',
    trackingId: o.tracking_id ?? null,
    warehouseLat: Number(o.warehouse_lat ?? 23.0225),
    warehouseLng: Number(o.warehouse_lng ?? 72.5714),
    deliveryLat: o.delivery_lat != null ? Number(o.delivery_lat) : null,
    deliveryLng: o.delivery_lng != null ? Number(o.delivery_lng) : null,
    paymentMode: o.payment_mode ?? 'razorpay',
    createdAt: o.created_at ?? new Date().toISOString(),
  }));

  const paidOrders = orders.filter((o) => o.paymentStatus === 'paid');
  const totalRevenue = paidOrders.reduce((s, o) => s + o.totalAmount, 0);

  const statusMap = new Map();
  const dailyMap = new Map();
  for (const o of orders) {
    statusMap.set(o.deliveryStatus, (statusMap.get(o.deliveryStatus) ?? 0) + 1);
    const dayKey = new Date(o.createdAt).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
    });
    const d = dailyMap.get(dayKey) ?? { date: dayKey, orders: 0, revenue: 0 };
    d.orders += 1;
    if (o.paymentStatus === 'paid') d.revenue += o.totalAmount;
    dailyMap.set(dayKey, d);
  }

  const catMap = new Map();
  const prodMap = new Map();
  for (const o of paidOrders) {
    for (const item of o.items) {
      const qty = Number(item.quantity ?? 1);
      const rev = Number(item.price ?? 0) * qty;
      const cat = item.category || 'General';
      catMap.set(cat, (catMap.get(cat) ?? 0) + rev);
      const name = item.name || 'Item';
      const cur = prodMap.get(name) ?? { name, revenue: 0, units: 0 };
      cur.revenue += rev;
      cur.units += qty;
      prodMap.set(name, cur);
    }
  }

  const resellListings = rawResell.map(mapResell);
  const storeBranches = rawBranches.map((b, idx) => ({
    id: b.id ?? idx + 1,
    code: b.code ?? '',
    name: b.name ?? '',
    city: b.city ?? '',
    state: b.state ?? '',
    pincode: b.pincode ?? '',
    address: b.address ?? '',
    phone: b.phone ?? '',
    email: b.email ?? '',
    hours: b.hours ?? '',
    type: b.type ?? 'Fulfillment Hub',
    sameDayCutoff: b.same_day_cutoff ?? '',
    lat: Number(b.lat ?? 0),
    lng: Number(b.lng ?? 0),
  }));

  sendJson(res, 200, {
    generatedAt: new Date().toISOString(),
    source: 'supabase',
    supabaseHost,
    tableStats,
    summary: {
      totalRevenue,
      totalOrders: orders.length,
      paidOrders: paidOrders.length,
      totalUsers: users.length,
      totalProducts: products.length,
      lowStockCount: products.filter((p) => p.stock <= 10).length,
      unreadAlerts: rawAlerts.filter((a) => !a.read).length,
    },
    topProducts: Array.from(prodMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6),
    categoryBreakdown: Array.from(catMap.entries()).map(([category, revenue]) => ({
      category,
      revenue,
    })),
    dailyOrders: Array.from(dailyMap.values()).reverse().slice(-14),
    statusBreakdown: Array.from(statusMap.entries()).map(([status, count]) => ({
      status,
      count,
    })),
    orders,
    orderTracking: rawTracking.map((t, idx) => ({
      id: t.id ?? idx + 1,
      orderId: t.order_id,
      status: t.status ?? '',
      locationLat: Number(t.location_lat ?? 0),
      locationLng: Number(t.location_lng ?? 0),
      note: t.note ?? '',
      timestamp: t.timestamp ?? new Date().toISOString(),
    })),
    cart: rawCart.map((c, idx) => ({
      id: c.id ?? idx + 1,
      userUid: c.user_uid ?? '',
      productId: c.product_id,
      quantity: Number(c.quantity ?? 1),
    })),
    wishlist: rawWishlist.map((w, idx) => ({
      id: w.id ?? idx + 1,
      userUid: w.user_uid ?? '',
      productId: w.product_id,
      savedPrice: Number(w.saved_price ?? 0),
    })),
    reviews: rawReviews.map((r, idx) => ({
      id: r.id ?? idx + 1,
      productId: r.product_id,
      userUid: r.user_uid ?? '',
      userName: r.user_name ?? 'Customer',
      rating: Number(r.rating ?? 5),
      comment: r.comment ?? '',
      createdAt: r.created_at ?? new Date().toISOString(),
    })),
    addresses: rawAddresses.map((a, idx) => ({
      id: a.id ?? idx + 1,
      userUid: a.user_uid ?? '',
      label: a.label ?? 'Home',
      name: a.full_name ?? '',
      phone: a.phone ?? '',
      street: a.line1 ?? '',
      city: a.city ?? '',
      state: a.state ?? '',
      pin: a.pincode ?? '',
      isDefault: Boolean(a.is_default),
      createdAt: a.created_at ?? new Date().toISOString(),
    })),
    categories,
    coupons: rawCoupons.map((c, idx) => ({
      id: c.id ?? idx + 1,
      code: c.code ?? '',
      discountPercent: Number(c.discount_percent ?? 0),
      maxDiscount: Number(c.max_discount ?? 0),
      minOrder: Number(c.min_order ?? 0),
      expiresAt: c.expires_at ?? new Date().toISOString(),
      active: c.active !== false,
    })),
    notifications: rawNotifications.map((n, idx) => ({
      id: n.id ?? idx + 1,
      userUid: n.user_uid ?? '',
      title: n.title ?? '',
      message: n.message ?? '',
      type: n.type ?? 'info',
      read: Boolean(n.read),
      createdAt: n.created_at ?? new Date().toISOString(),
    })),
    helpTickets: rawTickets.map((t, idx) => ({
      id: t.id ?? idx + 1,
      userUid: t.user_uid ?? '',
      subject: t.subject ?? '',
      message: t.message ?? '',
      status: t.status ?? 'open',
      createdAt: t.created_at ?? new Date().toISOString(),
    })),
    callRecordings: rawCalls.map((c, idx) => ({
      id: c.id ?? idx + 1,
      userUid: c.user_uid ?? '',
      ticketId: c.ticket_id ?? null,
      recordingUrl: c.recording_url ?? '',
      duration: Number(c.duration ?? 0),
      mimeType: c.mime_type ?? 'audio/webm',
      transcriptKeywords: c.transcript_keywords ?? null,
      createdAt: c.created_at ?? new Date().toISOString(),
    })),
    messageLogs: rawLogs.map((m, idx) => ({
      id: m.id ?? idx + 1,
      userUid: m.user_uid ?? null,
      channel: m.channel ?? 'system',
      recipient: m.recipient ?? '',
      content: m.content ?? '',
      status: m.status ?? 'sent',
      sentAt: m.sent_at ?? new Date().toISOString(),
    })),
    trackingSessions: rawSessions.map((s, idx) => ({
      id: s.id ?? idx + 1,
      orderId: s.order_id,
      courierLat: Number(s.courier_lat ?? 0),
      courierLng: Number(s.courier_lng ?? 0),
      etaMinutes: Number(s.eta_minutes ?? 0),
      updatedAt: s.updated_at ?? new Date().toISOString(),
    })),
    adminAlerts: rawAlerts.map((a, idx) => ({
      id: a.id ?? idx + 1,
      type: a.type ?? 'info',
      referenceId: a.reference_id ?? 0,
      message: a.message ?? '',
      read: Boolean(a.read),
      createdAt: a.created_at ?? new Date().toISOString(),
    })),
    products,
    users,
    questions: rawQuestions.map((q, idx) => ({
      id: q.id ?? idx + 1,
      productId: q.product_id,
      userUid: q.user_uid ?? '',
      userName: q.user_name ?? 'Customer',
      question: q.question ?? '',
      answer: q.answer ?? null,
      createdAt: q.created_at ?? new Date().toISOString(),
    })),
    resellListings,
    resellShops: rawResellShops.map((s) => ({
      userUid: s.user_uid || '',
      handle: s.handle || '',
      shopName: s.shop_name || 'Seller Shop',
      tagline: s.tagline || '',
      city: s.city || '',
      whatsapp: s.whatsapp || '',
      bannerColor: s.banner_color || 'navy',
      updatedAt: s.updated_at || s.created_at || new Date().toISOString(),
    })),
    storeBranches,
  });
}

async function handleCreateProduct(req, res) {
  if (!requireAuth(req, res)) return;
  const body = await parseBody(req);
  const name = String(body?.name ?? '').trim();
  const description = String(body?.description ?? '').trim();
  const price = Math.round(Number(body?.price));
  const originalPrice = Math.round(Number(body?.originalPrice ?? price)) || price;
  const stock = Math.max(0, Math.round(Number(body?.stock ?? 0)));
  const category = String(body?.category ?? 'Electronics').trim() || 'Electronics';
  const specs = String(body?.specs ?? '').trim();
  const imageUrl = safeExternalImageUrl(body?.imageUrl);

  if (name.length < 2) {
    sendJson(res, 400, { error: 'Product name must be at least 2 characters.' });
    return;
  }
  if (!Number.isFinite(price) || price <= 0) {
    sendJson(res, 400, { error: 'Enter a valid product price greater than 0.' });
    return;
  }
  const slug = `${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)}-${crypto.randomBytes(2).toString('hex')}`;

  const result = await supabaseRest('products', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      name: name.slice(0, 160),
      slug,
      description: description || `${name} available on Kartx.`,
      price,
      original_price: Math.max(price, originalPrice),
      stock,
      category: category.slice(0, 60),
      specs: specs.slice(0, 500),
      image_url: imageUrl,
      is_featured: Boolean(body?.isFeatured),
    }),
  }, req);
  if (!result.ok) {
    sendJson(res, result.status || 500, { error: result.error || 'Could not create product.' });
    return;
  }
  const row = Array.isArray(result.data) ? result.data[0] : result.data;
  sendJson(res, 201, { product: mapProduct(row || {}) });
}

async function handleUpdateProduct(req, res, rawId) {
  if (!requireAuth(req, res)) return;
  const id = sanitizeIdSegment(rawId);
  if (!id) {
    sendJson(res, 400, { error: 'Invalid product ID.' });
    return;
  }
  const body = await parseBody(req);
  const patch = {};
  if (body?.name !== undefined) {
    const name = String(body.name).trim();
    if (name.length < 2) {
      sendJson(res, 400, { error: 'Product name must be at least 2 characters.' });
      return;
    }
    patch.name = name.slice(0, 160);
  }
  if (body?.price !== undefined) {
    const price = Math.round(Number(body.price));
    if (!Number.isFinite(price) || price <= 0) {
      sendJson(res, 400, { error: 'Price must be greater than 0.' });
      return;
    }
    patch.price = price;
  }
  if (body?.originalPrice !== undefined) {
    const mrp = Math.round(Number(body.originalPrice));
    if (Number.isFinite(mrp) && mrp > 0) patch.original_price = mrp;
  }
  if (body?.stock !== undefined) {
    const stock = Math.max(0, Math.round(Number(body.stock)));
    if (Number.isFinite(stock)) patch.stock = stock;
  }
  if (body?.category !== undefined) patch.category = String(body.category).trim().slice(0, 60);
  if (body?.description !== undefined) patch.description = String(body.description).trim();
  if (body?.specs !== undefined) patch.specs = String(body.specs).trim().slice(0, 500);
  if (body?.imageUrl !== undefined) patch.image_url = safeExternalImageUrl(body.imageUrl);
  if (body?.isFeatured !== undefined) patch.is_featured = Boolean(body.isFeatured);

  if (Object.keys(patch).length === 0) {
    sendJson(res, 400, { error: 'No fields provided to update.' });
    return;
  }

  const result = await supabaseRest(`products?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(patch),
  }, req);
  if (!result.ok) {
    sendJson(res, result.status || 500, { error: result.error || 'Could not update product.' });
    return;
  }
  const rows = Array.isArray(result.data) ? result.data : [];
  if (rows.length === 0) {
    sendJson(res, 404, { error: 'Product not found.' });
    return;
  }
  sendJson(res, 200, { product: mapProduct(rows[0]) });
}

async function handleDeleteProduct(req, res, rawId) {
  if (!requireAuth(req, res)) return;
  const id = sanitizeIdSegment(rawId);
  if (!id) {
    sendJson(res, 400, { error: 'Invalid product ID.' });
    return;
  }
  const result = await supabaseRest(`products?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=representation' },
  }, req);
  if (!result.ok) {
    sendJson(res, result.status || 500, { error: result.error || 'Could not delete product.' });
    return;
  }
  sendJson(res, 200, { deleted: true, id });
}

async function handleOrderStatus(req, res, rawId) {
  if (!requireAuth(req, res)) return;
  const id = sanitizeIdSegment(rawId);
  if (!id) {
    sendJson(res, 400, { error: 'Invalid order ID.' });
    return;
  }
  const body = await parseBody(req);
  const status = String(body?.status ?? '').trim();
  if (!DELIVERY_STEPS.includes(status)) {
    sendJson(res, 400, { error: 'Invalid delivery status.' });
    return;
  }
  const lat = Number.isFinite(Number(body?.lat)) ? Math.max(-90, Math.min(90, Number(body.lat))) : 23.0255;
  const lng = Number.isFinite(Number(body?.lng)) ? Math.max(-180, Math.min(180, Number(body.lng))) : 72.5701;
  const note = String(body?.note ?? `Status updated to ${status} by Kartx operations.`).trim().slice(0, 240);

  const orderUpdate = await supabaseRest(`orders?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ delivery_status: status }),
  }, req);
  if (!orderUpdate.ok) {
    sendJson(res, orderUpdate.status || 500, {
      error: orderUpdate.error || 'Could not update order status.',
    });
    return;
  }
  if (!Array.isArray(orderUpdate.data) || orderUpdate.data.length === 0) {
    sendJson(res, 404, { error: 'Order not found.' });
    return;
  }

  const trackRes = await supabaseRest('order_tracking', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      order_id: id,
      status,
      location_lat: lat,
      location_lng: lng,
      note,
    }),
  }, req);

  const eventRow = Array.isArray(trackRes.data) ? trackRes.data[0] : null;
  sendJson(res, 200, {
    event: eventRow
      ? {
          id: eventRow.id,
          orderId: eventRow.order_id,
          status: eventRow.status,
          locationLat: Number(eventRow.location_lat ?? lat),
          locationLng: Number(eventRow.location_lng ?? lng),
          note: eventRow.note ?? note,
          timestamp: eventRow.timestamp ?? new Date().toISOString(),
        }
      : { orderId: id, status, locationLat: lat, locationLng: lng, note, timestamp: new Date().toISOString() },
  });
}

async function handleAnswerQuestion(req, res, rawId) {
  if (!requireAuth(req, res)) return;
  const id = sanitizeIdSegment(rawId);
  if (!id) {
    sendJson(res, 400, { error: 'Invalid question ID.' });
    return;
  }
  const body = await parseBody(req);
  const answer = String(body?.answer ?? '').trim().slice(0, 600);
  if (answer.length < 2) {
    sendJson(res, 400, { error: 'Answer cannot be empty.' });
    return;
  }
  const result = await supabaseRest(`product_questions?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ answer }),
  }, req);
  if (!result.ok) {
    sendJson(res, result.status || 500, { error: result.error || 'Could not save answer.' });
    return;
  }
  const row = Array.isArray(result.data) ? result.data[0] : null;
  if (!row) {
    sendJson(res, 404, { error: 'Question not found.' });
    return;
  }
  sendJson(res, 200, {
    question: {
      id: row.id,
      productId: row.product_id,
      userUid: row.user_uid,
      userName: row.user_name,
      question: row.question,
      answer: row.answer,
      createdAt: row.created_at,
    },
  });
}

async function handleDeleteReview(req, res, rawId) {
  if (!requireAuth(req, res)) return;
  const id = sanitizeIdSegment(rawId);
  if (!id) {
    sendJson(res, 400, { error: 'Invalid review ID.' });
    return;
  }
  const result = await supabaseRest(`reviews?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=representation' },
  }, req);
  if (!result.ok) {
    sendJson(res, result.status || 500, { error: result.error || 'Could not delete review.' });
    return;
  }
  sendJson(res, 200, { deleted: true, id });
}

async function handleMarkAlertRead(req, res, rawId) {
  if (!requireAuth(req, res)) return;
  const id = sanitizeIdSegment(rawId);
  if (!id) {
    sendJson(res, 400, { error: 'Invalid alert ID.' });
    return;
  }
  const result = await supabaseRest(`admin_alerts?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ read: true }),
  }, req);
  if (!result.ok) {
    sendJson(res, result.status || 500, { error: result.error || 'Could not mark alert read.' });
    return;
  }
  const row = Array.isArray(result.data) ? result.data[0] : null;
  sendJson(res, 200, { alert: row });
}

async function handleMarkAllAlertsRead(req, res) {
  if (!requireAuth(req, res)) return;
  const result = await supabaseRest('admin_alerts?read=eq.false', {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ read: true }),
  }, req);
  if (!result.ok) {
    sendJson(res, result.status || 500, { error: result.error || 'Could not mark alerts read.' });
    return;
  }
  sendJson(res, 200, { ok: true });
}

async function handleResellPublish(req, res, rawId) {
  if (!requireAuth(req, res)) return;
  const id = sanitizeIdSegment(rawId);
  if (!id) {
    sendJson(res, 400, { error: 'Invalid listing ID.' });
    return;
  }
  const body = await parseBody(req);
  const isPublished = Boolean(body?.isPublished);
  const result = await supabaseRest(`resell_listings?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ is_published: isPublished }),
  }, req);
  if (!result.ok) {
    sendJson(res, result.status || 500, { error: result.error || 'Could not update listing status.' });
    return;
  }
  const row = Array.isArray(result.data) ? result.data[0] : null;
  if (!row) {
    sendJson(res, 404, { error: 'Resell listing not found.' });
    return;
  }
  sendJson(res, 200, { listing: mapResell(row) });
}

async function handleDeleteResell(req, res, rawId) {
  if (!requireAuth(req, res)) return;
  const id = sanitizeIdSegment(rawId);
  if (!id) {
    sendJson(res, 400, { error: 'Invalid listing ID.' });
    return;
  }
  const result = await supabaseRest(`resell_listings?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=representation' },
  }, req);
  if (!result.ok) {
    sendJson(res, result.status || 500, { error: result.error || 'Could not delete resell listing.' });
    return;
  }
  sendJson(res, 200, { deleted: true, id });
}

async function handleSitePageUpsert(req, res, rawSlug) {
  if (!requireAuth(req, res)) return;
  const slug = String(rawSlug ?? '').trim().toLowerCase();
  if (!/^[a-z0-9-]+$/.test(slug)) {
    sendJson(res, 400, { error: 'Invalid page slug.' });
    return;
  }
  const body = await parseBody(req);
  const title = String(body?.title ?? '').trim();
  const contentHtml = String(body?.contentHtml ?? '').trim();
  if (title.length < 2 || contentHtml.length < 10) {
    sendJson(res, 400, { error: 'Title and HTML content are required.' });
    return;
  }
  const result = await supabaseRest('site_pages?on_conflict=slug', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify({
      slug,
      title: title.slice(0, 160),
      content_html: contentHtml.slice(0, 80000),
      updated_at: new Date().toISOString(),
    }),
  }, req);
  if (!result.ok) {
    sendJson(res, result.status || 500, { error: result.error || 'Could not save policy page.' });
    return;
  }
  const row = Array.isArray(result.data) ? result.data[0] : {};
  sendJson(res, 200, {
    page: {
      id: row?.id ?? 0,
      slug: row?.slug ?? slug,
      title: row?.title ?? title,
      contentHtml: row?.content_html ?? contentHtml,
      updatedAt: row?.updated_at ?? new Date().toISOString(),
    },
  });
}

export default async function handler(req, res) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const origin = String(req.headers.origin || '').trim();
  res.__corsOrigin =
    origin && host && (origin === `https://${host}` || origin === `http://${host}`) ? origin : null;

  if (req.method === 'OPTIONS') {
    setCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }

  const route = getSubRoute(req);
  const method = String(req.method || 'GET').toUpperCase();

  if (route === 'status') return handleStatus(req, res);
  if (route === 'unlock' || route === 'claim') return handleUnlock(req, res);
  if (route === 'connect-supabase') return handleConnectSupabase(req, res);
  if (route === 'seed-catalog' && method === 'POST') return handleSeedCatalog(req, res);
  if (route === 'lock') return handleLock(req, res);
  if (route === 'password') return handlePasswordChange(req, res);
  if (route === 'analytics' && method === 'GET') return handleAnalytics(req, res);

  if (route === 'products' && method === 'POST') return handleCreateProduct(req, res);
  const prodMatch = route.match(/^products\/([^/]+)$/);
  if (prodMatch) {
    if (method === 'PATCH' || method === 'PUT') return handleUpdateProduct(req, res, prodMatch[1]);
    if (method === 'DELETE') return handleDeleteProduct(req, res, prodMatch[1]);
  }

  const orderStatusMatch = route.match(/^orders\/([^/]+)\/status$/);
  if (orderStatusMatch && (method === 'PATCH' || method === 'POST' || method === 'PUT')) {
    return handleOrderStatus(req, res, orderStatusMatch[1]);
  }

  const qMatch = route.match(/^questions\/([^/]+)\/answer$/);
  if (qMatch && (method === 'PATCH' || method === 'POST' || method === 'PUT')) {
    return handleAnswerQuestion(req, res, qMatch[1]);
  }

  const revMatch = route.match(/^reviews\/([^/]+)$/);
  if (revMatch && method === 'DELETE') return handleDeleteReview(req, res, revMatch[1]);

  if (route === 'alerts/read-all' && method === 'POST') return handleMarkAllAlertsRead(req, res);
  const alertMatch = route.match(/^alerts\/([^/]+)\/read$/);
  if (alertMatch && (method === 'PATCH' || method === 'POST')) {
    return handleMarkAlertRead(req, res, alertMatch[1]);
  }

  const resellPubMatch = route.match(/^resell\/([^/]+)\/publish$/);
  if (resellPubMatch && (method === 'PATCH' || method === 'PUT')) {
    return handleResellPublish(req, res, resellPubMatch[1]);
  }
  const resellDelMatch = route.match(/^resell\/([^/]+)$/);
  if (resellDelMatch && method === 'DELETE') {
    return handleDeleteResell(req, res, resellDelMatch[1]);
  }

  const sitePageMatch = route.match(/^site-pages\/([^/]+)$/);
  if (sitePageMatch && (method === 'PUT' || method === 'PATCH' || method === 'POST')) {
    return handleSitePageUpsert(req, res, sitePageMatch[1]);
  }

  sendJson(res, 404, { error: `Unknown admin route: ${method} ${route || '/'}` });
}
