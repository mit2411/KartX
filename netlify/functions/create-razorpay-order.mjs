// Netlify Function: Create Razorpay Order (INR -> paise)
// Verifies Firebase ID token before computing server-side cart total and creating order.
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

function cleanEnvValue(raw) {
  const trimmed = String(raw || '').trim().replace(/^['"]|['"]$/g, '').trim();
  const lower = trimmed.toLowerCase();
  if (!trimmed || lower === 'none' || lower === 'n/a' || lower === 'unset' || lower === 'no key selected') {
    return '';
  }
  return trimmed;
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

  const keyId = cleanEnvValue(process.env.RAZORPAY_KEY_ID) || cleanEnvValue(process.env.VITE_RAZORPAY_KEY_ID);
  const keySecret = cleanEnvValue(process.env.RAZORPAY_KEY_SECRET);
  const supabaseUrl = cleanEnvValue(process.env.VITE_SUPABASE_URL);
  const serviceKey = cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!keyId || !keySecret || !supabaseUrl || !serviceKey) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'Server payment or database credentials are not configured.' }),
    };
  }

  const body = JSON.parse(event.body || '{}');
  const sbHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  };

  // Compute authoritative total from user's cart rows inside Supabase
  const cartRes = await fetch(
    `${supabaseUrl}/rest/v1/cart?user_uid=eq.${encodeURIComponent(user.uid)}&select=quantity,products(id,name,price,category,image_url)`,
    { headers: sbHeaders },
  );
  const cartRows = cartRes.ok ? await cartRes.json() : [];
  if (!Array.isArray(cartRows) || cartRows.length === 0) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Your cart is empty.' }) };
  }

  const items = cartRows.map((row) => ({
    productId: row.products.id,
    name: row.products.name,
    price: Number(row.products.price),
    quantity: Number(row.quantity),
    category: row.products.category,
    imageUrl: row.products.image_url,
  }));
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const giftWrapFee = body.giftWrap ? 99 : 0;
  const amountInr = Math.max(1, subtotal + giftWrapFee);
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

  // Save pending order record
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
      tracking_id: `KRT-${Math.random().toString(36).slice(2, 10).toUpperCase()}`,
    }),
  });
  const [savedOrder] = await insertRes.json();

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
