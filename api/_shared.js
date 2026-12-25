import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

export const STORE_UPI_ID = 'mitpatel24112007@okhdfcbank';
export const STORE_UPI_NAME = 'Kartx';
export const GIFT_WRAP_FEE = 99;
export const FREE_DELIVERY_THRESHOLD = 200;
export const DELIVERY_FEE_UNDER_THRESHOLD = 99;
export const PLATFORM_FEE = 9;
export const GST_RATE = 0.18;
export const MIN_GST = 15;
export const MAX_GST = 50;

const require = createRequire(import.meta.url);

function loadFirebaseConfig() {
  try {
    return require('../firebase-applet-config.json');
  } catch {
    try {
      const cfgPath = path.join(process.cwd(), 'firebase-applet-config.json');
      return JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    } catch {
      return {};
    }
  }
}

export const firebaseConfig = loadFirebaseConfig();

export function cleanEnvValue(raw) {
  const trimmed = String(raw || '').trim().replace(/^['"]|['"]$/g, '').trim();
  const lower = trimmed.toLowerCase();
  if (
    !trimmed ||
    lower === 'none' ||
    lower === 'n/a' ||
    lower === 'unset' ||
    lower === 'no key selected'
  ) {
    return '';
  }
  return trimmed;
}

export function getRazorpayCredentials() {
  const keyId =
    cleanEnvValue(process.env.RAZORPAY_KEY_ID) ||
    cleanEnvValue(process.env.VITE_RAZORPAY_KEY_ID) ||
    cleanEnvValue(process.env.RZP_KEY_ID);
  const keySecret =
    cleanEnvValue(process.env.RAZORPAY_KEY_SECRET) ||
    cleanEnvValue(process.env.RAZORPAY_SECRET) ||
    cleanEnvValue(process.env.RZP_KEY_SECRET);
  if (keyId && keySecret) return { keyId, keySecret };
  return null;
}

export function getSupabaseConfig() {
  const url =
    cleanEnvValue(process.env.VITE_SUPABASE_URL) ||
    cleanEnvValue(process.env.SUPABASE_URL);
  const serviceKey = cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!url || !serviceKey) return null;
  return {
    url: url.replace(/\/+$/, ''),
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
    },
  };
}

export function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Admin-Token');
}

export function sendJson(res, status, data) {
  setCors(res);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

export async function parseBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body || '{}');
    } catch {
      return {};
    }
  }
  try {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    }
    const raw = Buffer.concat(chunks).toString('utf8');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export async function verifyFirebaseUser(req) {
  const apiKey =
    cleanEnvValue(process.env.FIREBASE_API_KEY) ||
    cleanEnvValue(process.env.VITE_FIREBASE_API_KEY) ||
    cleanEnvValue(firebaseConfig?.apiKey);
  if (!apiKey) {
    return { error: 'Server missing Firebase Web API key.' };
  }

  const authHeader = String(req.headers?.authorization || req.headers?.Authorization || '').trim();
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const idToken = match ? match[1].trim() : '';
  if (!idToken) return null;

  try {
    const r = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!r.ok) return null;
    const data = await r.json();
    const user = data?.users?.[0];
    if (!user?.localId) return null;
    return { uid: user.localId, email: user.email || '' };
  } catch {
    return null;
  }
}

export function buildUpiUri({ upiId, payeeName, amount, orderRef, note }) {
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

export async function resolveOrderItemsAndTotals(userUid, body, sb) {
  let items = [];
  if (sb) {
    try {
      const cartRes = await fetch(
        `${sb.url}/rest/v1/cart?user_uid=eq.${encodeURIComponent(userUid)}&select=quantity,products(id,name,price,category,image_url)`,
        { headers: sb.headers },
      );
      if (cartRes.ok) {
        const cartRows = await cartRes.json().catch(() => []);
        if (Array.isArray(cartRows) && cartRows.length > 0) {
          items = cartRows
            .filter((row) => row?.products)
            .map((row) => ({
              productId: Number(row.products.id) || 0,
              name: String(row.products.name || 'Item'),
              price: Number(row.products.price) || 0,
              quantity: Math.max(1, Number(row.quantity) || 1),
              category: String(row.products.category || 'General'),
              imageUrl: String(row.products.image_url || ''),
            }))
            .filter((i) => i.price > 0);
        }
      }
    } catch {
      // fall through to submitted cart items
    }
  }

  if (items.length === 0 && Array.isArray(body?.items) && body.items.length > 0) {
    items = body.items
      .map((row) => ({
        productId: Number(row?.productId) || 0,
        name: String(row?.name || 'Item').slice(0, 120),
        price: Math.max(1, Number(row?.price) || 0),
        quantity: Math.max(1, Math.min(50, Number(row?.quantity) || 1)),
        category: String(row?.category || 'General').slice(0, 60),
        imageUrl: String(row?.imageUrl || ''),
      }))
      .filter((i) => i.price > 0);
  }

  if (items.length === 0) return null;

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const giftWrapFee = body?.giftWrap ? GIFT_WRAP_FEE : 0;
  const discountAmount = Math.max(0, Math.min(subtotal, Math.round(Number(body?.discountAmount) || 0)));
  const loyaltyPointsUsed = Math.max(
    0,
    Math.min(
      Math.floor(subtotal * 0.25),
      subtotal - discountAmount,
      Math.round(Number(body?.loyaltyPointsToRedeem) || 0),
    ),
  );
  const taxableSubtotal = Math.max(0, subtotal - discountAmount - loyaltyPointsUsed);
  const deliveryFee = subtotal > 0 && subtotal < FREE_DELIVERY_THRESHOLD ? DELIVERY_FEE_UNDER_THRESHOLD : 0;
  const platformFee = subtotal > 0 ? PLATFORM_FEE : 0;
  const gstAmount =
    subtotal > 0
      ? Math.min(MAX_GST, Math.max(MIN_GST, Math.round((taxableSubtotal + platformFee) * GST_RATE)))
      : 0;
  const totalAmount = Math.max(1, taxableSubtotal + giftWrapFee + deliveryFee + platformFee + gstAmount);

  return {
    items,
    subtotal,
    giftWrapFee,
    discountAmount,
    loyaltyPointsUsed,
    deliveryFee,
    platformFee,
    gstAmount,
    totalAmount,
  };
}

export function createOrderSnapshot({ userUid, body, totals, refId, paymentMode }) {
  const trackingId = `KRT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  return {
    id: Date.now() % 1000000,
    userUid,
    items: totals.items,
    subtotalAmount: totals.subtotal,
    discountAmount: totals.discountAmount,
    giftWrapFee: totals.giftWrapFee,
    deliveryFee: totals.deliveryFee,
    platformFee: totals.platformFee,
    gstAmount: totals.gstAmount,
    loyaltyPointsUsed: totals.loyaltyPointsUsed,
    loyaltyPointsEarned: Math.max(10, Math.floor(totals.totalAmount / 100) * 2),
    couponCode: body?.couponCode || null,
    giftWrap: Boolean(body?.giftWrap),
    giftMessage: body?.giftMessage || null,
    deliverySlot: body?.deliverySlot || null,
    totalAmount: totals.totalAmount,
    shippingAddress: body?.shippingAddress || {},
    paymentStatus: 'pending',
    razorpayOrderId: refId,
    razorpayPaymentId: null,
    razorpaySignature: null,
    deliveryStatus: 'Order Placed',
    trackingId,
    warehouseLat: 23.0225,
    warehouseLng: 72.5714,
    deliveryLat: body?.shippingAddress?.lat ?? 23.0396,
    deliveryLng: body?.shippingAddress?.lng ?? 72.566,
    paymentMode,
    createdAt: new Date().toISOString(),
  };
}

export function createHmacHex(orderId, paymentId, secret) {
  return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

export function verifyHmacHex(orderId, paymentId, providedSignature, secret) {
  const expected = createHmacHex(orderId, paymentId, secret);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(providedSignature || ''), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
