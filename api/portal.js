import { getFullCatalogProducts } from './_catalog.js';
import { getSupabaseConfig, sendJson, setCors, verifyFirebaseUser } from './_shared.js';

async function fetchUserRows(sb, table, query) {
  if (!sb) return [];
  try {
    const res = await fetch(`${sb.url}/rest/v1/${table}?${query}`, { headers: sb.headers });
    if (!res.ok) return [];
    const data = await res.json().catch(() => []);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  const verified = await verifyFirebaseUser(req);
  if (!verified || verified.error) {
    sendJson(res, 401, {
      error: 'Please sign in with your Firebase email and password to view your data portal.',
    });
    return;
  }

  const uid = verified.uid;
  const encUid = encodeURIComponent(uid);
  const sb = getSupabaseConfig();

  const [
    userRows,
    orderRows,
    cartRows,
    wishlistRows,
    addressRows,
    reviewRows,
    ticketRows,
    callRows,
    notificationRows,
    resellRows,
    resellShopRows,
    supaProducts,
  ] = await Promise.all([
    fetchUserRows(sb, 'users', `uid=eq.${encUid}&limit=1`),
    fetchUserRows(sb, 'orders', `user_uid=eq.${encUid}&order=created_at.desc&limit=100`),
    fetchUserRows(sb, 'cart', `user_uid=eq.${encUid}&limit=100`),
    fetchUserRows(sb, 'wishlist', `user_uid=eq.${encUid}&limit=100`),
    fetchUserRows(sb, 'addresses', `user_uid=eq.${encUid}&order=created_at.desc&limit=50`),
    fetchUserRows(sb, 'reviews', `user_uid=eq.${encUid}&order=created_at.desc&limit=100`),
    fetchUserRows(sb, 'help_tickets', `user_uid=eq.${encUid}&order=created_at.desc&limit=100`),
    fetchUserRows(sb, 'call_recordings', `user_uid=eq.${encUid}&order=created_at.desc&limit=100`),
    fetchUserRows(sb, 'notifications', `user_uid=eq.${encUid}&order=created_at.desc&limit=100`),
    fetchUserRows(sb, 'resell_listings', `user_uid=eq.${encUid}&order=created_at.desc&limit=100`),
    fetchUserRows(sb, 'resell_shops', `user_uid=eq.${encUid}&limit=1`),
    fetchUserRows(sb, 'products', 'select=*&limit=500'),
  ]);

  const productMap = new Map();
  for (const p of getFullCatalogProducts()) {
    productMap.set(Number(p.id), p);
  }
  for (const p of supaProducts) {
    const id = Number(p.id);
    if (Number.isFinite(id)) {
      productMap.set(id, {
        id,
        name: p.name ?? 'Product',
        price: Number(p.price ?? 0),
        originalPrice: p.original_price != null ? Number(p.original_price) : null,
        imageUrl: p.image_url ?? 'svg:laptop-stand',
        stock: Number(p.stock ?? 15),
        category: p.category ?? 'General',
      });
    }
  }

  const uRow = userRows[0] || null;
  const user = {
    id: Number(uRow?.id) || 1,
    uid,
    email: uRow?.email || verified.email || '',
    phone: uRow?.phone || null,
    displayName: uRow?.display_name || verified.displayName || null,
    avatarUrl: uRow?.avatar_url || verified.photoUrl || null,
    address: uRow?.address || null,
    role: uRow?.role || 'customer',
    loyaltyPoints: Number(uRow?.loyalty_points ?? 100),
    referralCode: uRow?.referral_code || `KRT-${uid.slice(0, 6).toUpperCase()}`,
    referralCount: Number(uRow?.referral_count ?? 0),
    createdAt: uRow?.created_at || new Date().toISOString(),
  };

  const orders = orderRows.map((o, idx) => ({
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
  }));

  const cart = cartRows.map((c, idx) => {
    const prod = productMap.get(Number(c.product_id));
    return {
      id: c.id ?? idx + 1,
      productId: Number(c.product_id) || idx + 1,
      quantity: Math.max(1, Number(c.quantity) || 1),
      name: prod?.name || 'Saved Product',
      price: Number(prod?.price ?? 0),
      imageUrl: prod?.imageUrl || 'svg:laptop-stand',
      stock: Number(prod?.stock ?? 10),
      category: prod?.category || 'General',
    };
  });

  const wishlist = wishlistRows.map((w, idx) => {
    const prod = productMap.get(Number(w.product_id));
    return {
      id: w.id ?? idx + 1,
      productId: Number(w.product_id) || idx + 1,
      savedPrice: Number(w.saved_price ?? prod?.price ?? 0),
      createdAt: w.created_at || new Date().toISOString(),
      name: prod?.name || 'Wishlisted Item',
      price: Number(prod?.price ?? w.saved_price ?? 0),
      originalPrice: prod?.originalPrice ?? null,
      imageUrl: prod?.imageUrl || 'svg:laptop-stand',
      stock: Number(prod?.stock ?? 10),
      category: prod?.category || 'General',
    };
  });

  const addresses = addressRows.map((a, idx) => ({
    id: a.id ?? idx + 1,
    userUid: a.user_uid || uid,
    label: a.label || 'Home',
    fullName: a.full_name || user.displayName || 'Customer',
    phone: a.phone || user.phone || '',
    line1: a.line1 || '',
    city: a.city || '',
    state: a.state || '',
    pincode: a.pincode || '',
    lat: Number(a.lat ?? 23.0396),
    lng: Number(a.lng ?? 72.566),
    isDefault: Boolean(a.is_default),
    createdAt: a.created_at || new Date().toISOString(),
  }));

  const reviews = reviewRows.map((r, idx) => ({
    id: r.id ?? idx + 1,
    productId: Number(r.product_id) || 0,
    userUid: r.user_uid || uid,
    userName: r.user_name || user.displayName || 'Customer',
    userAvatar: r.user_avatar ?? user.avatarUrl ?? null,
    rating: Number(r.rating ?? 5),
    comment: r.comment || '',
    createdAt: r.created_at || new Date().toISOString(),
    updatedAt: r.updated_at || r.created_at || new Date().toISOString(),
  }));

  const tickets = ticketRows.map((t, idx) => ({
    id: t.id ?? idx + 1,
    userUid: t.user_uid || uid,
    orderId: t.order_id ?? null,
    subject: t.subject || 'Support Request',
    message: t.message || '',
    status: t.status || 'open',
    createdAt: t.created_at || new Date().toISOString(),
  }));

  const calls = callRows.map((c, idx) => ({
    id: c.id ?? idx + 1,
    userUid: c.user_uid || uid,
    ticketId: c.ticket_id ?? null,
    recordingUrl: c.recording_url || '',
    duration: Number(c.duration ?? 0),
    mimeType: c.mime_type || 'audio/webm',
    transcriptKeywords: c.transcript_keywords ?? null,
    createdAt: c.created_at || new Date().toISOString(),
  }));

  const notifications = notificationRows.map((n, idx) => ({
    id: n.id ?? idx + 1,
    userUid: n.user_uid || uid,
    title: n.title || 'Update',
    message: n.message || '',
    type: n.type || 'info',
    read: Boolean(n.read),
    createdAt: n.created_at || new Date().toISOString(),
  }));

  const resellListings = resellRows.map((r, idx) => ({
    id: r.id ?? idx + 1,
    userUid: r.user_uid || uid,
    sellerName: r.seller_name || user.displayName || 'Kartx Reseller',
    resellCode: r.resell_code || '',
    productId: r.product_id ?? null,
    productName: r.product_name || 'Product',
    productImage: r.product_image || r.image_url || '',
    category: r.category || 'General',
    basePrice: Number(r.base_price ?? 0),
    resellPrice: Number(r.resell_price ?? 0),
    profitPerUnit: Number(r.profit_per_unit ?? 0),
    soldCount: Number(r.sold_count ?? 0),
    totalProfit: Number(r.total_earned ?? 0),
    totalEarned: Number(r.total_earned ?? 0),
    note: r.note || '',
    isPublished: r.is_published !== false,
    createdAt: r.created_at || new Date().toISOString(),
  }));

  const totalSpent = orders
    .filter((o) => o.paymentStatus === 'paid')
    .reduce((s, o) => s + (Number(o.totalAmount) || 0), 0);
  const totalResellProfit = resellListings.reduce(
    (s, l) => s + (Number(l.totalProfit) || 0),
    0,
  );

  sendJson(res, 200, {
    user,
    firebaseMeta: {
      uid,
      email: verified.email || user.email || '',
      displayName: verified.displayName || user.displayName || '',
      photoUrl: verified.photoUrl || user.avatarUrl || '',
      emailVerified: Boolean(verified.emailVerified),
      provider: verified.providerUserInfo?.[0]?.providerId || 'password',
    },
    stats: {
      ordersCount: orders.length,
      paidOrdersCount: orders.filter((o) => o.paymentStatus === 'paid').length,
      totalSpent,
      cartItemsCount: cart.reduce((s, i) => s + i.quantity, 0),
      wishlistCount: wishlist.length,
      addressesCount: addresses.length,
      reviewsCount: reviews.length,
      ticketsCount: tickets.length,
      callsCount: calls.length,
      unreadNotifications: notifications.filter((n) => !n.read).length,
      resellCount: resellListings.length,
      totalResellProfit,
      loyaltyPoints: user.loyaltyPoints,
    },
    orders,
    cart,
    wishlist,
    addresses,
    reviews,
    tickets,
    calls,
    notifications,
    resellListings,
    resellShop: resellShopRows[0]
      ? {
          handle: resellShopRows[0].handle || '',
          shopName: resellShopRows[0].shop_name || 'Seller Shop',
          tagline: resellShopRows[0].tagline || '',
          city: resellShopRows[0].city || '',
          whatsapp: resellShopRows[0].whatsapp || '',
          bannerColor: resellShopRows[0].banner_color || 'navy',
        }
      : null,
  });
}
