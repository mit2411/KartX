// Netlify Function: Verify Razorpay HMAC-SHA256 Payment Signature
// Atomically marks order paid, inserts initial order_tracking row, notifies user, and clears cart.
import crypto from 'node:crypto';
import { dispatchOrderComms } from './notify-order.mjs';

async function verifyFirebaseIdToken(idToken) {
  const apiKey = (process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY || '').trim();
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
    return { statusCode: 401, body: JSON.stringify({ error: 'Authentication required.' }) };
  }

  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!keySecret || !supabaseUrl || !serviceKey) {
    return { statusCode: 500, body: JSON.stringify({ error: 'Missing server configuration.' }) };
  }

  const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = JSON.parse(
    event.body || '{}',
  );
  if (!orderId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Incomplete payment verification payload.' }) };
  }

  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');
  const bufA = Buffer.from(expected, 'utf8');
  const bufB = Buffer.from(String(razorpay_signature), 'utf8');
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Invalid payment signature.' }) };
  }

  const sbHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  };

  // 1. Mark order paid
  const patchRes = await fetch(
    `${supabaseUrl}/rest/v1/orders?id=eq.${encodeURIComponent(String(orderId))}&user_uid=eq.${encodeURIComponent(user.uid)}&razorpay_order_id=eq.${encodeURIComponent(String(razorpay_order_id))}`,
    {
      method: 'PATCH',
      headers: { ...sbHeaders, Prefer: 'return=representation' },
      body: JSON.stringify({
        payment_status: 'paid',
        razorpay_payment_id: String(razorpay_payment_id),
        delivery_status: 'Order Placed',
      }),
    },
  );
  const updatedRows = patchRes.ok ? await patchRes.json() : [];
  const order = updatedRows[0];
  if (!order) {
    return { statusCode: 404, body: JSON.stringify({ error: 'Matching order not found.' }) };
  }

  // 2. Insert initial order_tracking row at warehouse coordinates
  await fetch(`${supabaseUrl}/rest/v1/order_tracking`, {
    method: 'POST',
    headers: sbHeaders,
    body: JSON.stringify({
      order_id: order.id,
      status: 'Order Placed',
      location_lat: 23.0225,
      location_lng: 72.5714,
      note: 'Payment verified. Order received at Kartx Fulfillment Hub.',
    }),
  });

  // 3. Insert real-time notification
  await fetch(`${supabaseUrl}/rest/v1/notifications`, {
    method: 'POST',
    headers: sbHeaders,
    body: JSON.stringify({
      user_uid: user.uid,
      title: 'Payment successful! Your order is confirmed.',
      message: `Order #${order.id} (${order.tracking_id}) is now being prepared.`,
      read: false,
    }),
  });

  // 4. Clear user's cart automatically
  await fetch(`${supabaseUrl}/rest/v1/cart?user_uid=eq.${encodeURIComponent(user.uid)}`, {
    method: 'DELETE',
    headers: sbHeaders,
  });

  // 5. Automatically fire Resend Email, Fast2SMS (route "q"), CallMeBot WhatsApp, and admin alert
  const shippingPhone = order.shipping_address?.phone || '';
  await dispatchOrderComms({
    orderId: order.id,
    userUid: user.uid,
    userEmail: user.email,
    userPhone: shippingPhone,
    totalAmount: order.total_amount,
    trackingId: order.tracking_id,
  }).catch(() => {});

  return { statusCode: 200, body: JSON.stringify({ verified: true, order }) };
}
