import {
  getRazorpayCredentials,
  getSupabaseConfig,
  parseBody,
  sendJson,
  setCors,
  verifyFirebaseUser,
  verifyHmacHex,
} from '../_shared.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    setCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  try {
    const user = await verifyFirebaseUser(req);
    if (user?.error) {
      sendJson(res, 500, { error: user.error });
      return;
    }
    if (!user) {
      sendJson(res, 401, { error: 'Please sign in again to continue.' });
      return;
    }

    const body = await parseBody(req);
    const creds = getRazorpayCredentials();
    if (!creds?.keySecret) {
      sendJson(res, 500, {
        error: 'Add RAZORPAY_KEY_SECRET in Vercel Environment Variables (and redeploy).',
      });
      return;
    }

    const orderId = Number(body.orderId);
    const razorpayOrderId = body.razorpayOrderId || body.razorpay_order_id;
    const razorpayPaymentId = body.razorpayPaymentId || body.razorpay_payment_id;
    const razorpaySignature = body.razorpaySignature || body.razorpay_signature;

    if (!orderId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      sendJson(res, 400, { error: 'Missing required payment verification fields.' });
      return;
    }

    const valid = verifyHmacHex(
      String(razorpayOrderId),
      String(razorpayPaymentId),
      String(razorpaySignature),
      creds.keySecret,
    );
    if (!valid) {
      sendJson(res, 400, { error: 'Invalid payment signature.' });
      return;
    }

    const sb = getSupabaseConfig();
    if (sb) {
      try {
        const patchRes = await fetch(
          `${sb.url}/rest/v1/orders?id=eq.${encodeURIComponent(String(orderId))}&user_uid=eq.${encodeURIComponent(user.uid)}&razorpay_order_id=eq.${encodeURIComponent(String(razorpayOrderId))}`,
          {
            method: 'PATCH',
            headers: { ...sb.headers, Prefer: 'return=representation' },
            body: JSON.stringify({
              payment_status: 'paid',
              razorpay_payment_id: String(razorpayPaymentId),
              razorpay_signature: String(razorpaySignature),
              delivery_status: 'Packed',
            }),
          },
        );
        if (patchRes.ok) {
          const rows = await patchRes.json().catch(() => []);
          const order = rows?.[0];
          if (order) {
            await Promise.allSettled([
              fetch(`${sb.url}/rest/v1/order_tracking`, {
                method: 'POST',
                headers: sb.headers,
                body: JSON.stringify({
                  order_id: order.id,
                  status: 'Packed',
                  location_lat: 23.0225,
                  location_lng: 72.5714,
                  note: 'Payment verified via Razorpay HMAC-SHA256.',
                }),
              }),
              fetch(`${sb.url}/rest/v1/cart?user_uid=eq.${encodeURIComponent(user.uid)}`, {
                method: 'DELETE',
                headers: sb.headers,
              }),
            ]);

            sendJson(res, 200, {
              verified: true,
              order: {
                ...(body.order || {}),
                ...order,
                userUid: order.user_uid || user.uid,
                totalAmount: order.total_amount ?? body.order?.totalAmount,
                paymentStatus: 'paid',
                paymentMode: 'razorpay',
                razorpayOrderId: String(razorpayOrderId),
                razorpayPaymentId: String(razorpayPaymentId),
                razorpaySignature: String(razorpaySignature),
                deliveryStatus: 'Packed',
                trackingId: order.tracking_id || body.order?.trackingId,
              },
            });
            return;
          }
        }
      } catch {
        // fall through to verified order snapshot
      }
    }

    sendJson(res, 200, {
      verified: true,
      order: {
        ...(body.order || {}),
        id: orderId,
        userUid: user.uid,
        paymentStatus: 'paid',
        paymentMode: 'razorpay',
        razorpayOrderId: String(razorpayOrderId),
        razorpayPaymentId: String(razorpayPaymentId),
        razorpaySignature: String(razorpaySignature),
        deliveryStatus: 'Packed',
      },
    });
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Unable to verify payment.',
    });
  }
}
