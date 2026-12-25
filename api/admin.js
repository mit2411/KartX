import {
  fetchSupabaseTable,
  getAdminPasswordCandidates,
  isValidAdminToken,
  issueAdminToken,
  timingSafeEqualsStr,
} from './_admin.js';
import { getSupabaseConfig, parseBody, sendJson, setCors } from './_shared.js';

function getSubRoute(req) {
  const fromQuery = String(req.query?.__route || '').trim();
  if (fromQuery) return fromQuery.replace(/^\/+|\/+$/g, '');
  const u = new URL(req.url || '/', 'http://localhost');
  const qRoute = (u.searchParams.get('__route') || '').trim();
  if (qRoute) return qRoute.replace(/^\/+|\/+$/g, '');
  const pathname = String(u.pathname || '').replace(/^\/+|\/+$/g, '');
  return pathname.replace(/^api\/admin\/?/i, '').replace(/^\/+|\/+$/g, '');
}

async function handleStatus(req, res) {
  const candidates = getAdminPasswordCandidates();
  sendJson(res, 200, {
    envConfigured: candidates.length > 0,
    hasCustomPassword: false,
    claimed: false,
    unlocked: isValidAdminToken(req),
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
  if (candidates.length === 0) {
    sendJson(res, 409, {
      error:
        'Add ADMIN_PASSWORD (or DATABASE_URL / SQL_PASSWORD) in Vercel Project Settings -> Environment Variables and redeploy.',
    });
    return;
  }
  const ok = candidates.some(
    (secret) => timingSafeEqualsStr(entered, secret) || timingSafeEqualsStr(trimmed, secret),
  );
  if (!ok) {
    sendJson(res, 401, { error: 'Incorrect database or admin password.' });
    return;
  }
  sendJson(res, 200, { adminToken: issueAdminToken() });
}

async function handleAnalytics(req, res) {
  if (!isValidAdminToken(req)) {
    sendJson(res, 401, { error: 'Database portal is locked. Enter the database password to continue.' });
    return;
  }
  const sb = getSupabaseConfig();
  if (!sb) {
    sendJson(res, 503, {
      error: 'Supabase is not configured on Vercel. Add VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Environment Variables.',
    });
    return;
  }

  const [
    rawUsers,
    rawCategories,
    rawProducts,
    rawCart,
    rawOrders,
    rawTracking,
    rawWishlist,
    rawReviews,
    rawAddresses,
    rawCoupons,
    rawNotifications,
    rawTickets,
    rawCalls,
    rawLogs,
    rawSessions,
    rawAlerts,
    rawQuestions,
  ] = await Promise.all([
    fetchSupabaseTable('users', 'select=*&order=created_at.desc&limit=500'),
    fetchSupabaseTable('categories', 'select=*&limit=200'),
    fetchSupabaseTable('products', 'select=*&order=created_at.desc&limit=500'),
    fetchSupabaseTable('cart', 'select=*&limit=500'),
    fetchSupabaseTable('orders', 'select=*&order=created_at.desc&limit=500'),
    fetchSupabaseTable('order_tracking', 'select=*&order=timestamp.desc&limit=500'),
    fetchSupabaseTable('wishlist', 'select=*&limit=500'),
    fetchSupabaseTable('reviews', 'select=*&order=created_at.desc&limit=500'),
    fetchSupabaseTable('addresses', 'select=*&order=created_at.desc&limit=500'),
    fetchSupabaseTable('coupons', 'select=*&limit=100'),
    fetchSupabaseTable('notifications', 'select=*&order=created_at.desc&limit=500'),
    fetchSupabaseTable('help_tickets', 'select=*&order=created_at.desc&limit=200'),
    fetchSupabaseTable('call_recordings', 'select=*&order=created_at.desc&limit=200'),
    fetchSupabaseTable('message_logs', 'select=*&order=sent_at.desc&limit=200'),
    fetchSupabaseTable('tracking_sessions', 'select=*&order=updated_at.desc&limit=200'),
    fetchSupabaseTable('admin_alerts', 'select=*&order=created_at.desc&limit=200'),
    fetchSupabaseTable('product_questions', 'select=*&order=created_at.desc&limit=200'),
  ]);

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

  const products = rawProducts.map((p, idx) => ({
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
  }));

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
  for (const o of orders) {
    statusMap.set(o.deliveryStatus, (statusMap.get(o.deliveryStatus) ?? 0) + 1);
  }
  const catMap = new Map();
  for (const o of paidOrders) {
    for (const item of o.items) {
      const cat = item.category || 'General';
      catMap.set(cat, (catMap.get(cat) ?? 0) + Number(item.price ?? 0) * Number(item.quantity ?? 1));
    }
  }
  const prodMap = new Map();
  for (const o of paidOrders) {
    for (const item of o.items) {
      const name = item.name || 'Item';
      const cur = prodMap.get(name) ?? { name, revenue: 0, units: 0 };
      cur.revenue += Number(item.price ?? 0) * Number(item.quantity ?? 1);
      cur.units += Number(item.quantity ?? 1);
      prodMap.set(name, cur);
    }
  }

  sendJson(res, 200, {
    summary: {
      totalRevenue,
      totalOrders: orders.length,
      paidOrders: paidOrders.length,
      totalUsers: users.length,
      totalProducts: products.length,
      lowStockCount: products.filter((p) => p.stock < 10).length,
      unreadAlerts: rawAlerts.filter((a) => !a.read).length,
    },
    topProducts: Array.from(prodMap.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 6),
    categoryBreakdown: Array.from(catMap.entries()).map(([category, revenue]) => ({ category, revenue })),
    dailyOrders: [],
    statusBreakdown: Array.from(statusMap.entries()).map(([status, count]) => ({ status, count })),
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
  });
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    setCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }

  const route = getSubRoute(req);
  if (route === 'status') return handleStatus(req, res);
  if (route === 'unlock' || route === 'claim') return handleUnlock(req, res);
  if (route === 'lock') return handleLock(req, res);
  if (route === 'analytics') return handleAnalytics(req, res);

  sendJson(res, 404, { error: `Unknown admin route: ${route || '/'}` });
}
