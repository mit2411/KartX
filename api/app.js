import { getFullCatalogProducts } from './_catalog.js';
import { AUTO_VALID_COUPONS, getActiveFestivalSale, getUpcomingFestivals } from './_festivals.js';
import { getSupabaseConfig, parseBody, sendJson, setCors, verifyFirebaseUser } from './_shared.js';

const eventRateBuckets = new Map();

function checkEventRateLimit(req) {
  const ip = String(req?.headers?.['x-forwarded-for'] || req?.socket?.remoteAddress || 'anon')
    .split(',')[0]
    .trim();
  const now = Date.now();
  const windowMs = 60 * 1000;
  const maxEvents = 40;
  const cur = eventRateBuckets.get(ip);
  if (!cur || now > cur.resetAt) {
    eventRateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (cur.count >= maxEvents) return false;
  cur.count += 1;
  return true;
}

function stripUnsafeText(raw, maxLen = 220) {
  return String(raw || '')
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function logActivity(sb, type, message, referenceId = '') {
  if (!sb) return;
  const cleanType = String(type || 'user_activity')
    .toLowerCase()
    .replace(/[^a-z0-9_:-]/g, '_')
    .slice(0, 48);
  const cleanMessage = stripUnsafeText(message, 260);
  if (!cleanMessage) return;
  fetch(`${sb.url}/rest/v1/admin_alerts`, {
    method: 'POST',
    headers: sb.headers,
    body: JSON.stringify({
      type: cleanType || 'user_activity',
      reference_id: stripUnsafeText(referenceId, 64),
      message: cleanMessage,
      read: false,
    }),
  }).catch(() => {});
}

function getSubRoute(req) {
  const fromQuery = String(req.query?.__route || '').trim();
  if (fromQuery) return fromQuery.replace(/^\/+|\/+$/g, '');
  const u = new URL(req.url || '/', 'http://localhost');
  const qRoute = (u.searchParams.get('__route') || '').trim();
  if (qRoute) return qRoute.replace(/^\/+|\/+$/g, '');
  const pathname = String(u.pathname || '').replace(/^\/+|\/+$/g, '');
  return pathname.replace(/^api\/app\/?/i, '').replace(/^api\/?/i, '').replace(/^\/+|\/+$/g, '');
}

async function sbFetch(sb, path, init = {}) {
  if (!sb) return { ok: false, status: 503, data: null, error: 'Supabase not configured.' };
  try {
    const r = await fetch(`${sb.url}/rest/v1/${path}`, {
      ...init,
      headers: { ...sb.headers, ...(init.headers || {}) },
    });
    const text = await r.text();
    let parsed = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = text || null;
    }
    if (!r.ok) {
      const msg =
        (parsed && typeof parsed === 'object' && (parsed.message || parsed.error || parsed.hint)) ||
        `Supabase HTTP ${r.status}`;
      return { ok: false, status: r.status, data: null, error: String(msg), raw: text };
    }
    return { ok: true, status: r.status, data: parsed, error: null, raw: text };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      data: null,
      error: err instanceof Error ? err.message : 'Supabase network error.',
    };
  }
}

function buildProductMap(supaProducts = []) {
  const map = new Map();
  for (const p of getFullCatalogProducts()) {
    map.set(Number(p.id), p);
  }
  for (const p of Array.isArray(supaProducts) ? supaProducts : []) {
    const id = Number(p.id);
    if (Number.isFinite(id)) {
      map.set(id, {
        id,
        name: p.name ?? 'Product',
        price: Number(p.price ?? 0),
        originalPrice: p.original_price != null ? Number(p.original_price) : null,
        imageUrl: p.image_url ?? 'svg:laptop-stand',
        stock: Number(p.stock ?? 20),
        category: p.category ?? 'General',
        rating: Number(p.rating ?? 4.5),
      });
    }
  }
  return map;
}

function mapUserRow(uRow, verified) {
  const uid = verified?.uid || uRow?.uid || '';
  return {
    id: uRow?.id ?? 1,
    uid,
    email: uRow?.email || verified?.email || '',
    phone: uRow?.phone || null,
    displayName: uRow?.display_name || verified?.displayName || null,
    avatarUrl: uRow?.avatar_url || verified?.photoUrl || null,
    address: uRow?.address || null,
    role: uRow?.role || 'customer',
    loyaltyPoints: Number(uRow?.loyalty_points ?? 100),
    referralCode: uRow?.referral_code || `KRT-${String(uid).slice(0, 6).toUpperCase()}`,
    referralCount: Number(uRow?.referral_count ?? 0),
    createdAt: uRow?.created_at || new Date().toISOString(),
  };
}

async function getCartResponse(sb, userUid) {
  const [cartRes, prodRes] = await Promise.all([
    sbFetch(sb, `cart?user_uid=eq.${encodeURIComponent(userUid)}&select=*&limit=200`),
    sbFetch(sb, 'products?select=id,name,price,original_price,image_url,stock,category,rating&limit=500'),
  ]);
  const prodMap = buildProductMap(prodRes.ok ? prodRes.data : []);
  if (!cartRes.ok) {
    return { synced: false, error: cartRes.error || 'Could not load cart from database.' };
  }
  const rows = Array.isArray(cartRes.data) ? cartRes.data : [];
  const items = rows.map((row, idx) => {
    const prod = prodMap.get(Number(row.product_id));
    return {
      id: row.id ?? idx + 1,
      productId: Number(row.product_id) || idx + 1,
      quantity: Math.max(1, Number(row.quantity) || 1),
      name: prod?.name || 'Product',
      price: Number(prod?.price ?? 0),
      originalPrice: prod?.originalPrice ?? null,
      imageUrl: prod?.imageUrl || 'svg:laptop-stand',
      stock: Number(prod?.stock ?? 20),
      category: prod?.category || 'General',
    };
  });
  const totalAmount = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const totalCount = items.reduce((s, i) => s + i.quantity, 0);
  return { synced: true, items, totalAmount, totalCount };
}

async function getWishlistResponse(sb, userUid) {
  const [wishRes, prodRes] = await Promise.all([
    sbFetch(sb, `wishlist?user_uid=eq.${encodeURIComponent(userUid)}&order=created_at.desc&limit=200`),
    sbFetch(sb, 'products?select=id,name,price,original_price,image_url,stock,category,rating&limit=500'),
  ]);
  if (!wishRes.ok) {
    return { synced: false, error: wishRes.error || 'Could not load wishlist from database.' };
  }
  const prodMap = buildProductMap(prodRes.ok ? prodRes.data : []);
  const rows = Array.isArray(wishRes.data) ? wishRes.data : [];
  const items = rows.map((w, idx) => {
    const prod = prodMap.get(Number(w.product_id));
    return {
      id: w.id ?? idx + 1,
      productId: Number(w.product_id) || idx + 1,
      savedPrice: Number(w.saved_price ?? prod?.price ?? 0),
      createdAt: w.created_at || new Date().toISOString(),
      name: prod?.name || 'Saved item',
      price: Number(prod?.price ?? w.saved_price ?? 0),
      originalPrice: prod?.originalPrice ?? null,
      imageUrl: prod?.imageUrl || 'svg:laptop-stand',
      stock: Number(prod?.stock ?? 15),
      category: prod?.category || 'General',
      rating: Number(prod?.rating ?? 4.5),
    };
  });
  return { synced: true, items };
}

function mapOrderRow(o, idx, uid) {
  return {
    id: o.id ?? idx + 1,
    userUid: o.user_uid || uid,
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
    shippingAddress: o.shipping_address || {},
    paymentStatus: o.payment_status || 'pending',
    razorpayOrderId: o.razorpay_order_id ?? null,
    razorpayPaymentId: o.razorpay_payment_id ?? null,
    razorpaySignature: o.razorpay_signature ?? null,
    deliveryStatus: o.delivery_status || 'Order Placed',
    trackingId: o.tracking_id ?? null,
    warehouseLat: Number(o.warehouse_lat ?? 23.0225),
    warehouseLng: Number(o.warehouse_lng ?? 72.5714),
    deliveryLat: o.delivery_lat != null ? Number(o.delivery_lat) : null,
    deliveryLng: o.delivery_lng != null ? Number(o.delivery_lng) : null,
    paymentMode: o.payment_mode || 'razorpay',
    createdAt: o.created_at || new Date().toISOString(),
  };
}

function sanitizeImage(rawImg) {
  const val = String(rawImg || '').trim();
  if (!val) return null;
  if (/^https?:\/\/\S+$/i.test(val) && val.length <= 1000) return val;
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(val) && val.length <= 400_000) return val;
  return null;
}

const DEFAULT_COUPONS = [
  { code: 'KARTX10', discountPercent: 10, maxDiscount: 750, minOrder: 1000, description: '10% off on orders above ₹1,000', active: true },
  { code: 'WELCOME20', discountPercent: 20, maxDiscount: 1200, minOrder: 2000, description: '20% welcome discount above ₹2,000', active: true },
];

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    setCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }

  const route = getSubRoute(req);
  const method = req.method || 'GET';
  const sb = getSupabaseConfig();

  // ---------------- PUBLIC ROUTES ----------------

  // GET /api/festivals (auto-detected live Indian festival sale + upcoming calendar)
  if (route === 'festivals' && method === 'GET') {
    const now = new Date();
    sendJson(res, 200, {
      activeSale: getActiveFestivalSale(now),
      upcomingFestivals: getUpcomingFestivals(now, 5),
      serverTime: now.toISOString(),
    });
    return;
  }

  // POST /api/events (lightweight real-time store activity logger -> admin_alerts)
  if (route === 'events' && method === 'POST') {
    if (!checkEventRateLimit(req)) {
      sendJson(res, 429, { error: 'Too many events, slow down.' });
      return;
    }
    const body = await parseBody(req);
    const eventType = stripUnsafeText(body?.eventType || 'store_activity', 40)
      .toLowerCase()
      .replace(/[^a-z0-9_:-]/g, '_');
    const summary = stripUnsafeText(body?.summary || '', 220);
    const referenceId = stripUnsafeText(body?.referenceId || '', 60);
    if (!summary) {
      sendJson(res, 400, { error: 'Event summary required.' });
      return;
    }
    const maybeUser = await verifyFirebaseUser(req).catch(() => null);
    const actor =
      maybeUser && !maybeUser.error
        ? maybeUser.displayName || maybeUser.email || maybeUser.uid.slice(0, 8)
        : 'Visitor';
    logActivity(sb, eventType || 'store_activity', `[${actor}] ${summary}`, referenceId);
    sendJson(res, 201, { ok: true });
    return;
  }

  // GET /api/coupons (merges Supabase coupons + automatic festival & spin coupons)
  if (route === 'coupons' && method === 'GET') {
    const activeSale = getActiveFestivalSale(new Date());
    let dbCoupons = [];
    if (sb) {
      const r = await sbFetch(sb, 'coupons?active=eq.true&select=*&limit=50');
      const rows = r.ok && Array.isArray(r.data) ? r.data : [];
      dbCoupons = rows.map((c) => ({
        id: c.id,
        code: String(c.code || '').toUpperCase(),
        discountPercent: Number(c.discount_percent ?? 10),
        maxDiscount: Number(c.max_discount ?? 500),
        minOrder: Number(c.min_order ?? 0),
        description: c.description || '',
        active: c.active !== false,
      }));
    }
    const mergedMap = new Map();
    if (activeSale) {
      mergedMap.set(activeSale.code, {
        code: activeSale.code,
        discountPercent: activeSale.discountPercent,
        maxDiscount: activeSale.maxDiscount,
        minOrder: activeSale.minOrder,
        description: `${activeSale.name} (LIVE NOW) · ${activeSale.discountPercent}% off above ₹${activeSale.minOrder}`,
        active: true,
      });
    }
    for (const c of [...dbCoupons, ...DEFAULT_COUPONS, ...AUTO_VALID_COUPONS]) {
      const code = String(c.code || '').toUpperCase();
      if (code && !mergedMap.has(code)) mergedMap.set(code, { ...c, code });
    }
    sendJson(res, 200, { coupons: Array.from(mergedMap.values()) });
    return;
  }

  // POST /api/coupons/validate
  if (route === 'coupons/validate' && method === 'POST') {
    const body = await parseBody(req);
    const code = String(body?.code || '').trim().toUpperCase();
    const subtotal = Math.max(0, Number(body?.subtotal ?? body?.amount ?? 0));
    if (!code) {
      sendJson(res, 400, { error: 'Enter a coupon code.' });
      return;
    }
    let coupon = null;
    if (sb) {
      const r = await sbFetch(sb, `coupons?code=eq.${encodeURIComponent(code)}&active=eq.true&limit=1`);
      if (r.ok && r.data?.[0]) {
        const c = r.data[0];
        coupon = {
          code: c.code,
          discountPercent: Number(c.discount_percent ?? 10),
          maxDiscount: Number(c.max_discount ?? 500),
          minOrder: Number(c.min_order ?? 0),
          description: c.description || '',
        };
      }
    }
    if (!coupon) {
      coupon =
        DEFAULT_COUPONS.find((c) => c.code === code) ||
        AUTO_VALID_COUPONS.find((c) => c.code === code) ||
        null;
    }
    if (!coupon) {
      sendJson(res, 404, { error: `Coupon "${code}" not found or expired.` });
      return;
    }
    if (subtotal < coupon.minOrder) {
      sendJson(res, 400, { error: `Minimum order ₹${coupon.minOrder} required for ${coupon.code}.` });
      return;
    }
    const discountAmount = Math.min(
      coupon.maxDiscount,
      Math.round((subtotal * coupon.discountPercent) / 100),
    );
    logActivity(sb, 'coupon_applied', `Coupon ${coupon.code} applied on ₹${subtotal} cart (save ₹${discountAmount})`, coupon.code);
    sendJson(res, 200, { coupon, discountAmount });
    return;
  }

  // GET /api/reviews (recent public reviews)
  if (route === 'reviews' && method === 'GET') {
    if (!sb) {
      sendJson(res, 200, { reviews: [] });
      return;
    }
    const r = await sbFetch(sb, 'reviews?order=created_at.desc&limit=50');
    const rows = r.ok && Array.isArray(r.data) ? r.data : [];
    sendJson(res, 200, {
      reviews: rows.map((rv, idx) => ({
        id: rv.id ?? idx + 1,
        productId: Number(rv.product_id) || 0,
        userUid: rv.user_uid || '',
        userName: rv.user_name || 'Customer',
        userAvatar: rv.user_avatar || null,
        rating: Number(rv.rating ?? 5),
        comment: rv.comment || '',
        createdAt: rv.created_at || new Date().toISOString(),
      })),
    });
    return;
  }

  // POST /api/contact
  if (route === 'contact' && method === 'POST') {
    const body = await parseBody(req);
    const name = String(body?.name || '').trim().slice(0, 100);
    const email = String(body?.email || '').trim().slice(0, 140);
    const subject = String(body?.subject || 'General Inquiry').trim().slice(0, 160);
    const message = String(body?.message || '').trim().slice(0, 2000);
    if (!message || !email) {
      sendJson(res, 400, { error: 'Email and message are required.' });
      return;
    }
    if (sb) {
      await sbFetch(sb, 'contact_messages', {
        method: 'POST',
        body: JSON.stringify({ name, email, subject, message }),
      });
      logActivity(sb, 'contact_submitted', `Contact message from ${name || email}: ${subject}`, email);
    }
    sendJson(res, 201, { ok: true, message: 'Message received! Our team will respond shortly.' });
    return;
  }

  // GET /api/site-pages/:slug
  const sitePageMatch = route.match(/^site-pages\/([^/]+)$/);
  if (sitePageMatch && method === 'GET') {
    const slug = decodeURIComponent(sitePageMatch[1]).toLowerCase();
    if (!sb) {
      sendJson(res, 404, { error: 'Page not customized yet.' });
      return;
    }
    const r = await sbFetch(sb, `site_pages?slug=eq.${encodeURIComponent(slug)}&limit=1`);
    if (!r.ok || !r.data?.[0]) {
      sendJson(res, 404, { error: 'Page not customized yet.' });
      return;
    }
    const p = r.data[0];
    sendJson(res, 200, {
      page: { slug: p.slug, title: p.title, contentHtml: p.content_html || '', updatedAt: p.updated_at },
    });
    return;
  }

  // ---------------- AUTHENTICATED USER ROUTES ----------------
  const user = await verifyFirebaseUser(req);
  if (!user || user.error) {
    sendJson(res, 401, { error: 'Please sign in to continue.' });
    return;
  }
  const encUid = encodeURIComponent(user.uid);

  // POST /api/auth/sync — ensures every signed-in Firebase user exists in Supabase public.users
  if (route === 'auth/sync' && method === 'POST') {
    const body = await parseBody(req);
    const email = String(body?.email || user.email || '').trim().slice(0, 160);
    const displayName = String(body?.displayName || user.displayName || '').trim().slice(0, 80) || null;
    const phone = String(body?.phone || '').trim().slice(0, 24) || null;
    const avatarUrl = sanitizeImage(body?.avatarUrl || user.photoUrl);
    if (!sb) {
      sendJson(res, 200, { user: mapUserRow({ uid: user.uid, email, display_name: displayName, phone, avatar_url: avatarUrl }, user) });
      return;
    }
    const existing = await sbFetch(sb, `users?uid=eq.${encUid}&limit=1`);
    if (existing.ok && existing.data?.[0]) {
      const cur = existing.data[0];
      const patch = {};
      if (email && !cur.email) patch.email = email;
      if (displayName && !cur.display_name) patch.display_name = displayName;
      if (phone && !cur.phone) patch.phone = phone;
      if (avatarUrl && !cur.avatar_url) patch.avatar_url = avatarUrl;
      if (Object.keys(patch).length > 0) {
        const upd = await sbFetch(sb, `users?uid=eq.${encUid}`, {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify(patch),
        });
        sendJson(res, 200, { user: mapUserRow(upd.ok && upd.data?.[0] ? upd.data[0] : cur, user) });
        return;
      }
      sendJson(res, 200, { user: mapUserRow(cur, user) });
      return;
    }
    const payload = {
      uid: user.uid,
      email,
      display_name: displayName || (email ? email.split('@')[0] : 'Customer'),
      phone,
      avatar_url: avatarUrl,
      role: 'customer',
      loyalty_points: 100,
      referral_code: `KRT-${user.uid.slice(0, 6).toUpperCase()}`,
    };
    const created = await sbFetch(sb, 'users?on_conflict=uid', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify(payload),
    });
    logActivity(
      sb,
      'user_login',
      `New customer signed in: ${payload.display_name} (${email || user.uid.slice(0, 8)})`,
      user.uid,
    );
    sendJson(res, 200, {
      user: mapUserRow(created.ok && created.data?.[0] ? created.data[0] : payload, user),
    });
    return;
  }

  // GET / PUT / PATCH /api/auth/profile
  if (route === 'auth/profile' && (method === 'GET' || method === 'PUT' || method === 'PATCH')) {
    if (!sb) {
      sendJson(res, 200, { user: mapUserRow(null, user) });
      return;
    }
    if (method === 'GET') {
      const r = await sbFetch(sb, `users?uid=eq.${encUid}&limit=1`);
      sendJson(res, 200, { user: mapUserRow(r.ok ? r.data?.[0] : null, user) });
      return;
    }
    const body = await parseBody(req);
    const patch = {};
    if (body?.displayName !== undefined) patch.display_name = String(body.displayName).trim().slice(0, 80);
    if (body?.phone !== undefined) patch.phone = String(body.phone).trim().slice(0, 24) || null;
    if (body?.address !== undefined) patch.address = String(body.address).trim().slice(0, 300) || null;
    if (body?.avatarUrl !== undefined) patch.avatar_url = sanitizeImage(body.avatarUrl);
    const upd = await sbFetch(sb, `users?uid=eq.${encUid}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(patch),
    });
    sendJson(res, upd.ok ? 200 : 502, upd.ok
      ? { user: mapUserRow(upd.data?.[0] || patch, user) }
      : { error: upd.error || 'Could not update profile.' });
    return;
  }

  // GET /api/cart
  if (route === 'cart' && method === 'GET') {
    if (!sb) {
      sendJson(res, 200, { synced: false });
      return;
    }
    sendJson(res, 200, await getCartResponse(sb, user.uid));
    return;
  }

  // PUT / POST / DELETE /api/cart/:productId
  const cartItemMatch = route.match(/^cart\/([^/]+)$/);
  if (cartItemMatch && (method === 'PUT' || method === 'POST' || method === 'DELETE')) {
    const productId = String(decodeURIComponent(cartItemMatch[1])).trim();
    if (!sb) {
      sendJson(res, 200, { synced: false });
      return;
    }
    const body = method === 'DELETE' ? {} : await parseBody(req);
    const qty = method === 'DELETE' ? 0 : Math.max(0, Math.min(50, Math.floor(Number(body?.quantity) || 0)));
    let writeRes;
    if (qty <= 0) {
      writeRes = await sbFetch(sb, `cart?user_uid=eq.${encUid}&product_id=eq.${encodeURIComponent(productId)}`, {
        method: 'DELETE',
      });
    } else {
      const existing = await sbFetch(
        sb,
        `cart?user_uid=eq.${encUid}&product_id=eq.${encodeURIComponent(productId)}&limit=1`,
      );
      if (existing.ok && existing.data?.[0]) {
        writeRes = await sbFetch(sb, `cart?user_uid=eq.${encUid}&product_id=eq.${encodeURIComponent(productId)}`, {
          method: 'PATCH',
          body: JSON.stringify({ quantity: qty, updated_at: new Date().toISOString() }),
        });
      } else {
        writeRes = await sbFetch(sb, 'cart', {
          method: 'POST',
          body: JSON.stringify({
            user_uid: user.uid,
            product_id: Number(productId) || productId,
            quantity: qty,
          }),
        });
      }
      if (writeRes.ok) {
        logActivity(
          sb,
          'cart_add',
          `${user.displayName || user.email || 'Customer'} updated cart: Product #${productId} (qty ${qty})`,
          productId,
        );
      }
    }
    if (!writeRes?.ok) {
      sendJson(res, 200, { synced: false, error: writeRes?.error || 'Database cart sync skipped.' });
      return;
    }
    sendJson(res, 200, await getCartResponse(sb, user.uid));
    return;
  }

  // GET /api/wishlist
  if (route === 'wishlist' && method === 'GET') {
    if (!sb) {
      sendJson(res, 200, { synced: false });
      return;
    }
    sendJson(res, 200, await getWishlistResponse(sb, user.uid));
    return;
  }

  // POST /api/wishlist/toggle
  if (route === 'wishlist/toggle' && method === 'POST') {
    const body = await parseBody(req);
    const productId = body?.productId;
    if (!productId || !sb) {
      sendJson(res, 200, { synced: false });
      return;
    }
    const encPid = encodeURIComponent(String(productId));
    const existing = await sbFetch(sb, `wishlist?user_uid=eq.${encUid}&product_id=eq.${encPid}&limit=1`);
    let writeRes;
    if (existing.ok && existing.data?.[0]) {
      writeRes = await sbFetch(sb, `wishlist?user_uid=eq.${encUid}&product_id=eq.${encPid}`, { method: 'DELETE' });
    } else {
      writeRes = await sbFetch(sb, 'wishlist', {
        method: 'POST',
        body: JSON.stringify({
          user_uid: user.uid,
          product_id: Number(productId) || productId,
        }),
      });
      if (writeRes.ok) {
        logActivity(
          sb,
          'wishlist_toggle',
          `${user.displayName || user.email || 'Customer'} saved Product #${productId} to wishlist`,
          String(productId),
        );
      }
    }
    if (!writeRes?.ok) {
      sendJson(res, 200, { synced: false, error: writeRes?.error || 'Database wishlist sync skipped.' });
      return;
    }
    sendJson(res, 200, await getWishlistResponse(sb, user.uid));
    return;
  }

  // GET /api/notifications
  if (route === 'notifications' && method === 'GET') {
    if (!sb) {
      sendJson(res, 200, { notifications: [] });
      return;
    }
    const r = await sbFetch(sb, `notifications?user_uid=eq.${encUid}&order=created_at.desc&limit=50`);
    const rows = r.ok && Array.isArray(r.data) ? r.data : [];
    sendJson(res, 200, {
      notifications: rows.map((n, idx) => ({
        id: n.id ?? idx + 1,
        userUid: n.user_uid || user.uid,
        title: n.title || 'Update',
        message: n.message || '',
        type: n.type || 'info',
        read: Boolean(n.read),
        createdAt: n.created_at || new Date().toISOString(),
      })),
    });
    return;
  }

  // POST /api/notifications/read-all
  if (route === 'notifications/read-all' && method === 'POST') {
    if (sb) {
      await sbFetch(sb, `notifications?user_uid=eq.${encUid}`, {
        method: 'PATCH',
        body: JSON.stringify({ read: true }),
      });
    }
    sendJson(res, 200, { ok: true });
    return;
  }

  // PATCH /api/notifications/:id/read
  const notifReadMatch = route.match(/^notifications\/([^/]+)\/read$/);
  if (notifReadMatch && method === 'PATCH') {
    const id = encodeURIComponent(decodeURIComponent(notifReadMatch[1]));
    if (sb) {
      await sbFetch(sb, `notifications?id=eq.${id}&user_uid=eq.${encUid}`, {
        method: 'PATCH',
        body: JSON.stringify({ read: true }),
      });
    }
    sendJson(res, 200, { ok: true });
    return;
  }

  // GET / POST /api/addresses
  if (route === 'addresses' && method === 'GET') {
    if (!sb) {
      sendJson(res, 200, { addresses: [] });
      return;
    }
    const r = await sbFetch(sb, `addresses?user_uid=eq.${encUid}&order=created_at.desc&limit=50`);
    const rows = r.ok && Array.isArray(r.data) ? r.data : [];
    sendJson(res, 200, {
      addresses: rows.map((a, idx) => ({
        id: a.id ?? idx + 1,
        userUid: a.user_uid || user.uid,
        label: a.label || 'Home',
        fullName: a.full_name || '',
        phone: a.phone || '',
        line1: a.line1 || '',
        city: a.city || '',
        state: a.state || '',
        pincode: a.pincode || '',
        lat: Number(a.lat ?? 23.0338),
        lng: Number(a.lng ?? 72.585),
        isDefault: Boolean(a.is_default),
        createdAt: a.created_at || new Date().toISOString(),
      })),
    });
    return;
  }

  if (route === 'addresses' && method === 'POST') {
    if (!sb) {
      sendJson(res, 503, { error: 'Database not configured.' });
      return;
    }
    const body = await parseBody(req);
    const payload = {
      user_uid: user.uid,
      label: String(body?.label || 'Home').slice(0, 40),
      full_name: String(body?.fullName || user.displayName || '').slice(0, 100),
      phone: String(body?.phone || '').slice(0, 24),
      line1: String(body?.line1 || '').slice(0, 240),
      city: String(body?.city || '').slice(0, 80),
      state: String(body?.state || '').slice(0, 80),
      pincode: String(body?.pincode || '').slice(0, 12),
      lat: Number(body?.lat ?? 23.0338),
      lng: Number(body?.lng ?? 72.585),
      is_default: Boolean(body?.isDefault),
    };
    if (!payload.line1 || !payload.city) {
      sendJson(res, 400, { error: 'Address line and city are required.' });
      return;
    }
    const created = await sbFetch(sb, 'addresses', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(payload),
    });
    if (!created.ok) {
      sendJson(res, 502, { error: created.error || 'Could not save address.' });
      return;
    }
    const a = created.data?.[0] || payload;
    logActivity(
      sb,
      'address_saved',
      `${user.displayName || user.email || 'Customer'} saved delivery address in ${payload.city}`,
      String(a.id ?? ''),
    );
    sendJson(res, 201, {
      address: {
        id: a.id,
        userUid: a.user_uid,
        label: a.label,
        fullName: a.full_name,
        phone: a.phone,
        line1: a.line1,
        city: a.city,
        state: a.state,
        pincode: a.pincode,
        lat: Number(a.lat ?? 23.0338),
        lng: Number(a.lng ?? 72.585),
        isDefault: Boolean(a.is_default),
        createdAt: a.created_at || new Date().toISOString(),
      },
    });
    return;
  }

  // DELETE /api/addresses/:id
  const addrDelMatch = route.match(/^addresses\/([^/]+)$/);
  if (addrDelMatch && method === 'DELETE') {
    if (sb) {
      const id = encodeURIComponent(decodeURIComponent(addrDelMatch[1]));
      await sbFetch(sb, `addresses?id=eq.${id}&user_uid=eq.${encUid}`, { method: 'DELETE' });
    }
    sendJson(res, 200, { ok: true });
    return;
  }

  // GET /api/orders
  if (route === 'orders' && method === 'GET') {
    if (!sb) {
      sendJson(res, 200, { orders: [] });
      return;
    }
    const r = await sbFetch(sb, `orders?user_uid=eq.${encUid}&order=created_at.desc&limit=100`);
    const rows = r.ok && Array.isArray(r.data) ? r.data : [];
    sendJson(res, 200, { orders: rows.map((o, idx) => mapOrderRow(o, idx, user.uid)) });
    return;
  }

  // GET /api/orders/:id
  const orderMatch = route.match(/^orders\/([^/]+)$/);
  if (orderMatch && method === 'GET') {
    if (!sb) {
      sendJson(res, 404, { error: 'Order not found.' });
      return;
    }
    const id = encodeURIComponent(decodeURIComponent(orderMatch[1]));
    const r = await sbFetch(sb, `orders?id=eq.${id}&user_uid=eq.${encUid}&limit=1`);
    if (!r.ok || !r.data?.[0]) {
      sendJson(res, 404, { error: 'Order not found.' });
      return;
    }
    sendJson(res, 200, { order: mapOrderRow(r.data[0], 0, user.uid) });
    return;
  }

  // GET / POST /api/help/tickets
  if (route === 'help/tickets' && method === 'GET') {
    if (!sb) {
      sendJson(res, 200, { tickets: [], recordings: [] });
      return;
    }
    const [tRes, cRes] = await Promise.all([
      sbFetch(sb, `help_tickets?user_uid=eq.${encUid}&order=created_at.desc&limit=100`),
      sbFetch(sb, `call_recordings?user_uid=eq.${encUid}&order=created_at.desc&limit=100`),
    ]);
    sendJson(res, 200, {
      tickets: (tRes.ok && Array.isArray(tRes.data) ? tRes.data : []).map((t, idx) => ({
        id: t.id ?? idx + 1,
        userUid: t.user_uid || user.uid,
        subject: t.subject || 'Support Request',
        message: t.message || '',
        status: t.status || 'open',
        createdAt: t.created_at || new Date().toISOString(),
      })),
      recordings: (cRes.ok && Array.isArray(cRes.data) ? cRes.data : []).map((c, idx) => ({
        id: c.id ?? idx + 1,
        userUid: c.user_uid || user.uid,
        ticketId: c.ticket_id ?? null,
        recordingUrl: c.recording_url || '',
        duration: Number(c.duration ?? 0),
        mimeType: c.mime_type || 'audio/webm',
        transcriptKeywords: c.transcript_keywords ?? null,
        createdAt: c.created_at || new Date().toISOString(),
      })),
    });
    return;
  }

  if (route === 'help/tickets' && method === 'POST') {
    if (!sb) {
      sendJson(res, 503, { error: 'Database not configured.' });
      return;
    }
    const body = await parseBody(req);
    const subject = String(body?.subject || '').trim().slice(0, 140);
    const message = String(body?.message || '').trim().slice(0, 2000);
    if (!subject || !message) {
      sendJson(res, 400, { error: 'Subject and message are required.' });
      return;
    }
    const created = await sbFetch(sb, 'help_tickets', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ user_uid: user.uid, subject, message, status: 'open' }),
    });
    if (!created.ok) {
      sendJson(res, 502, { error: created.error || 'Could not create ticket.' });
      return;
    }
    const t = created.data?.[0] || { subject, message, status: 'open' };
    await sbFetch(sb, 'admin_alerts', {
      method: 'POST',
      body: JSON.stringify({
        type: 'help_ticket',
        reference_id: String(t.id ?? ''),
        message: `New Help Ticket: ${subject}`,
        read: false,
      }),
    });
    sendJson(res, 201, {
      ticket: {
        id: t.id,
        userUid: t.user_uid || user.uid,
        subject: t.subject,
        message: t.message,
        status: t.status || 'open',
        createdAt: t.created_at || new Date().toISOString(),
      },
    });
    return;
  }

  sendJson(res, 404, { error: `Unknown API route: ${route || '/'}` });
}
