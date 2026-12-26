// Netlify Function: Create Razorpay or UPI QR Order (INR -> paise)
// Verifies Firebase ID token before computing server-side cart total and creating order.
import crypto from 'node:crypto';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

const STORE_UPI_ID = 'mitpatel24112007@okhdfcbank';
const STORE_UPI_NAME = 'Kartx';

function cleanEnvValue(raw) {
  const trimmed = String(raw || '').trim().replace(/^['"]|['"]$/g, '').trim();
  const lower = trimmed.toLowerCase();
  if (!trimmed || lower === 'none' || lower === 'n/a' || lower === 'unset' || lower === 'no key selected') {
    return '';
  }
  return trimmed;
}

function buildUpiUri({ upiId, payeeName, amount, orderRef, note }) {
  const qs = new URLSearchParams({
    pa: upiId,
    pn: payeeName,
    am: Number(amount).toFixed(2),
    cu: 'INR',
    tr: orderRef,
    tn: note,
  });
  return `upi://pay?${qs.toString().replace(/\+/g, '%20')}`;
}

function getProductGstRate(category, unitPrice, productName = '') {
  const cat = String(category || '').trim().toLowerCase();
  const name = String(productName || '').trim().toLowerCase();
  const price = Math.max(0, Number(unitPrice) || 0);
  if (cat.includes('book')) return 0;
  if (cat.includes('grocery') || cat.includes('gourmet')) return 5;
  if (cat.includes('fashion')) return price <= 1000 ? 5 : 12;
  if (cat.includes('toy') || cat.includes('game') || cat.includes('sport') || cat.includes('fitness')) return 12;
  if (cat.includes('home') || cat.includes('kitchen') || cat.includes('wellness')) {
    return price > 1500 || /(cooker|kettle|coffee|fryer|lamp|diffuser|electric|clock)/.test(name) ? 18 : 12;
  }
  if (cat.includes('beauty') || cat.includes('personal care')) {
    return price >= 2000 || /(perfum|parfum|mist|fragrance|eau de)/.test(name) ? 28 : 18;
  }
  return 18;
}

function calcItemsGst(items, subtotal, taxableSubtotal, platformFee) {
  const platformGst = Math.round(platformFee * 0.18);
  if (!Array.isArray(items) || items.length === 0 || subtotal <= 0) {
    return Math.round(taxableSubtotal * 0.18) + platformGst;
  }
  const ratio = taxableSubtotal / subtotal;
  return (
    items.reduce((sum, item) => {
      const lineSub = Math.round((Number(item.price) || 0) * (Number(item.quantity) || 1));
      const itemTaxable = Math.max(0, Math.round(lineSub * ratio));
      const rate = getProductGstRate(item.category, item.price, item.name);
      return sum + Math.round((itemTaxable * rate) / 100);
    }, 0) + platformGst
  );
}

async function verifyFirebaseIdToken(idToken) {
  const apiKey =
    cleanEnvValue(process.env.FIREBASE_API_KEY) ||
    cleanEnvValue(process.env.VITE_FIREBASE_API_KEY) ||
    cleanEnvValue(firebaseConfig?.apiKey);
  if (!apiKey) {
    return { error: 'SERVER_MISSING_FIREBASE_API_KEY' };
  }
  if (!idToken) return null;
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    },
  );
  if (!res.ok) return null;
  const data = await res.json();
  const user = data.users?.[0];
  return user?.localId ? { uid: user.localId, email: user.email || '' } : null;
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  const authHeader = (event.headers.authorization || event.headers.Authorization || '').trim();
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const idToken = match ? match[1].trim() : '';
  const user = await verifyFirebaseIdToken(idToken);
  if (user && user.error === 'SERVER_MISSING_FIREBASE_API_KEY') {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'Server missing VITE_FIREBASE_API_KEY environment variable.' }),
    };
  }
  if (!user) {
    return { statusCode: 401, body: JSON.stringify({ error: 'Valid Firebase ID token required.' }) };
  }

  let body = {};
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    body = {};
  }

  const isUpiMode =
    String(event.path || '').includes('/upi/') || body.paymentMethod === 'upi';

  const keyId =
    cleanEnvValue(process.env.RAZORPAY_KEY_ID) || cleanEnvValue(process.env.VITE_RAZORPAY_KEY_ID);
  const keySecret = cleanEnvValue(process.env.RAZORPAY_KEY_SECRET);
  const supabaseUrl = cleanEnvValue(process.env.VITE_SUPABASE_URL);
  const serviceKey = cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY);

  const hasSupabase = Boolean(supabaseUrl && serviceKey);
  const sbHeaders = hasSupabase
    ? {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
      }
    : null;

  // UPI QR Scanner mode works with or without Razorpay / Supabase service keys
  if (isUpiMode) {
    let items = [];
    if (hasSupabase) {
      const cartRes = await fetch(
        `${supabaseUrl}/rest/v1/cart?user_uid=eq.${encodeURIComponent(user.uid)}&select=quantity,products(id,name,price,category,image_url)`,
        { headers: sbHeaders },
      );
      const cartRows = cartRes.ok ? await cartRes.json() : [];
      if (Array.isArray(cartRows) && cartRows.length > 0) {
        items = cartRows.map((row) => ({
          productId: row.products.id,
          name: row.products.name,
          price: Number(row.products.price),
          quantity: Number(row.quantity),
          category: row.products.category,
          imageUrl: row.products.image_url,
        }));
      }
    }

    if (items.length === 0 && Array.isArray(body.items) && body.items.length > 0) {
      items = body.items
        .map((row) => ({
          productId: Number(row.productId) || 0,
          name: String(row.name || 'Item').slice(0, 120),
          price: Math.max(1, Number(row.price) || 0),
          quantity: Math.max(1, Math.min(50, Number(row.quantity) || 1)),
          category: String(row.category || 'General').slice(0, 60),
          imageUrl: String(row.imageUrl || ''),
        }))
        .filter((i) => i.price > 0);
    }

    if (items.length === 0) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Your cart is empty.' }) };
    }

    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const giftWrapFee = body.giftWrap ? 99 : 0;
    const discountAmount = Math.max(0, Math.min(subtotal, Math.round(Number(body.discountAmount) || 0)));
    const loyaltyPointsUsed = Math.max(
      0,
      Math.min(
        Math.floor(subtotal * 0.25),
        subtotal - discountAmount,
        Math.round(Number(body.loyaltyPointsToRedeem) || 0),
      ),
    );
    const taxableSubtotal = Math.max(0, subtotal - discountAmount - loyaltyPointsUsed);
    const deliveryFee = subtotal > 0 && subtotal < 200 ? 99 : 0;
    const platformFee = subtotal > 0 ? 9 : 0;
    const gstAmount = subtotal > 0 ? calcItemsGst(items, subtotal, taxableSubtotal, platformFee) : 0;
    const amountInr = Math.max(1, taxableSubtotal + giftWrapFee + deliveryFee + platformFee + gstAmount);
    const upiOrderRef = `KRTUPI${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const trackingId = `KRT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    let savedOrder = {
      id: Date.now() % 1000000,
      userUid: user.uid,
      items,
      subtotalAmount: subtotal,
      discountAmount,
      giftWrapFee,
      deliveryFee,
      platformFee,
      gstAmount,
      loyaltyPointsUsed,
      loyaltyPointsEarned: Math.max(10, Math.floor(amountInr / 100) * 2),
      couponCode: body.couponCode || null,
      giftWrap: Boolean(body.giftWrap),
      giftMessage: body.giftMessage || null,
      deliverySlot: body.deliverySlot || null,
      totalAmount: amountInr,
      shippingAddress: body.shippingAddress || {},
      paymentStatus: 'pending',
      razorpayOrderId: upiOrderRef,
      razorpayPaymentId: null,
      razorpaySignature: null,
      deliveryStatus: 'Order Placed',
      trackingId,
      warehouseLat: 23.0225,
      warehouseLng: 72.5714,
      deliveryLat: body.shippingAddress?.lat ?? 23.0396,
      deliveryLng: body.shippingAddress?.lng ?? 72.566,
      paymentMode: 'upi',
      createdAt: new Date().toISOString(),
    };

    if (hasSupabase) {
      const insertRes = await fetch(`${supabaseUrl}/rest/v1/orders`, {
        method: 'POST',
        headers: { ...sbHeaders, Prefer: 'return=representation' },
        body: JSON.stringify({
          user_uid: user.uid,
          items,
          total_amount: amountInr,
          payment_status: 'pending',
          delivery_status: 'Order Placed',
          razorpay_order_id: upiOrderRef,
          tracking_id: trackingId,
          shipping_address: body.shippingAddress || {},
          payment_mode: 'upi',
        }),
      });
      if (insertRes.ok) {
        const rows = await insertRes.json().catch(() => []);
        if (rows[0]?.id) {
          savedOrder = { ...savedOrder, id: rows[0].id, trackingId: rows[0].tracking_id || trackingId };
        }
      }
    }

    const upiUri = buildUpiUri({
      upiId: STORE_UPI_ID,
      payeeName: STORE_UPI_NAME,
      amount: amountInr,
      orderRef: upiOrderRef,
      note: `Kartx Order #${savedOrder.id}`,
    });

    return {
      statusCode: 201,
      body: JSON.stringify({
        mode: 'upi',
        upiId: STORE_UPI_ID,
        payeeName: STORE_UPI_NAME,
        orderRef: upiOrderRef,
        amount: amountInr,
        currency: 'INR',
        upiUri,
        order: savedOrder,
      }),
    };
  }

  // Razorpay mode — only Razorpay keys are required (Supabase persistence is optional)
  const missing = [];
  if (!keyId) missing.push('RAZORPAY_KEY_ID');
  if (!keySecret) missing.push('RAZORPAY_KEY_SECRET');
  if (missing.length > 0) {
    return {
      statusCode: 500,
      body: JSON.stringify({
        error: `Add ${missing.join(' and ')} in Netlify Environment Variables (and redeploy), or use UPI QR Scanner (${STORE_UPI_ID}) for instant checkout.`,
        missingEnv: missing,
        fallbackSuggested: 'upi',
      }),
    };
  }

  let items = [];
  if (hasSupabase) {
    const cartRes = await fetch(
      `${supabaseUrl}/rest/v1/cart?user_uid=eq.${encodeURIComponent(user.uid)}&select=quantity,products(id,name,price,category,image_url)`,
      { headers: sbHeaders },
    );
    const cartRows = cartRes.ok ? await cartRes.json().catch(() => []) : [];
    if (Array.isArray(cartRows) && cartRows.length > 0) {
      items = cartRows.map((row) => ({
        productId: row.products.id,
        name: row.products.name,
        price: Number(row.products.price),
        quantity: Number(row.quantity),
        category: row.products.category,
        imageUrl: row.products.image_url,
      }));
    }
  }

  if (items.length === 0 && Array.isArray(body.items) && body.items.length > 0) {
    items = body.items
      .map((row) => ({
        productId: Number(row.productId) || 0,
        name: String(row.name || 'Item').slice(0, 120),
        price: Math.max(1, Number(row.price) || 0),
        quantity: Math.max(1, Math.min(50, Number(row.quantity) || 1)),
        category: String(row.category || 'General').slice(0, 60),
        imageUrl: String(row.imageUrl || ''),
      }))
      .filter((i) => i.price > 0);
  }

  if (items.length === 0) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Your cart is empty.' }) };
  }

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const giftWrapFee = body.giftWrap ? 99 : 0;
  const discountAmount = Math.max(0, Math.min(subtotal, Math.round(Number(body.discountAmount) || 0)));
  const loyaltyPointsUsed = Math.max(
    0,
    Math.min(
      Math.floor(subtotal * 0.25),
      subtotal - discountAmount,
      Math.round(Number(body.loyaltyPointsToRedeem) || 0),
    ),
  );
  const taxableSubtotal = Math.max(0, subtotal - discountAmount - loyaltyPointsUsed);
  const deliveryFee = subtotal > 0 && subtotal < 200 ? 99 : 0;
  const platformFee = subtotal > 0 ? 9 : 0;
  const gstAmount = subtotal > 0 ? calcItemsGst(items, subtotal, taxableSubtotal, platformFee) : 0;
  const amountInr = Math.max(1, taxableSubtotal + giftWrapFee + deliveryFee + platformFee + gstAmount);
  const amountPaise = Math.round(amountInr * 100);

  const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basicAuth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt: `kartly_${Date.now()}`,
      notes: { user_uid: user.uid },
    }),
  });
  if (!rzpRes.ok) {
    const errText = await rzpRes.text();
    let detail = errText;
    try {
      const parsed = JSON.parse(errText);
      detail = parsed?.error?.description || errText;
    } catch {
      // keep raw text
    }
    return { statusCode: 502, body: JSON.stringify({ error: `Razorpay error: ${detail}` }) };
  }
  const rzpOrder = await rzpRes.json();

  const trackingId = `KRT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  let savedOrder = {
    id: Date.now() % 1000000,
    userUid: user.uid,
    items,
    subtotalAmount: subtotal,
    discountAmount,
    giftWrapFee,
    deliveryFee,
    platformFee,
    gstAmount,
    loyaltyPointsUsed,
    loyaltyPointsEarned: Math.max(10, Math.floor(amountInr / 100) * 2),
    couponCode: body.couponCode || null,
    giftWrap: Boolean(body.giftWrap),
    giftMessage: body.giftMessage || null,
    deliverySlot: body.deliverySlot || null,
    totalAmount: amountInr,
    shippingAddress: body.shippingAddress || {},
    paymentStatus: 'pending',
    razorpayOrderId: rzpOrder.id,
    razorpayPaymentId: null,
    razorpaySignature: null,
    deliveryStatus: 'Order Placed',
    trackingId,
    warehouseLat: 23.0225,
    warehouseLng: 72.5714,
    deliveryLat: body.shippingAddress?.lat ?? 23.0396,
    deliveryLng: body.shippingAddress?.lng ?? 72.566,
    paymentMode: 'razorpay',
    createdAt: new Date().toISOString(),
  };

  if (hasSupabase) {
    const insertRes = await fetch(`${supabaseUrl}/rest/v1/orders`, {
      method: 'POST',
      headers: { ...sbHeaders, Prefer: 'return=representation' },
      body: JSON.stringify({
        user_uid: user.uid,
        items,
        total_amount: amountInr,
        payment_status: 'pending',
        delivery_status: 'Order Placed',
        razorpay_order_id: rzpOrder.id,
        tracking_id: trackingId,
        shipping_address: body.shippingAddress || {},
        payment_mode: 'razorpay',
      }),
    });
    if (insertRes.ok) {
      const rows = await insertRes.json().catch(() => []);
      if (rows[0]?.id) {
        savedOrder = {
          ...savedOrder,
          id: rows[0].id,
          trackingId: rows[0].tracking_id || trackingId,
        };
      }
    }
  }

  return {
    statusCode: 200,
    body: JSON.stringify({
      mode: 'razorpay',
      order: savedOrder,
      razorpayOrderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency || 'INR',
      razorpayOrder: {
        id: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency || 'INR',
      },
      keyId: cleanEnvValue(process.env.VITE_RAZORPAY_KEY_ID) || keyId,
    }),
  };
}
