import crypto from 'node:crypto';
import {
  STORE_UPI_ID,
  STORE_UPI_NAME,
  buildUpiUri,
  createOrderSnapshot,
  getSupabaseConfig,
  parseBody,
  resolveOrderItemsAndTotals,
  sendJson,
  setCors,
  verifyFirebaseUser,
} from '../../_shared.js';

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
    const sb = getSupabaseConfig();
    const totals = await resolveOrderItemsAndTotals(user.uid, body, sb);
    if (!totals) {
      sendJson(res, 400, { error: 'Your cart is empty.' });
      return;
    }

    const upiOrderRef = `KRTUPI${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    let savedOrder = createOrderSnapshot({
      userUid: user.uid,
      body,
      totals,
      refId: upiOrderRef,
      paymentMode: 'upi',
    });

    if (sb) {
      try {
        const insertRes = await fetch(`${sb.url}/rest/v1/orders`, {
          method: 'POST',
          headers: { ...sb.headers, Prefer: 'return=representation' },
          body: JSON.stringify({
            user_uid: user.uid,
            items: totals.items,
            total_amount: totals.totalAmount,
            payment_status: 'pending',
            delivery_status: 'Order Placed',
            razorpay_order_id: upiOrderRef,
            tracking_id: savedOrder.trackingId,
            shipping_address: body.shippingAddress || {},
            payment_mode: 'upi',
          }),
        });
        if (insertRes.ok) {
          const rows = await insertRes.json().catch(() => []);
          if (rows?.[0]?.id) {
            savedOrder = {
              ...savedOrder,
              id: rows[0].id,
              trackingId: rows[0].tracking_id || savedOrder.trackingId,
            };
          }
        }
      } catch {
        // keep local order snapshot
      }
    }

    const upiUri = buildUpiUri({
      upiId: STORE_UPI_ID,
      payeeName: STORE_UPI_NAME,
      amount: totals.totalAmount,
      orderRef: upiOrderRef,
      note: `Kartx Order #${savedOrder.id}`,
    });

    sendJson(res, 201, {
      mode: 'upi',
      upiId: STORE_UPI_ID,
      payeeName: STORE_UPI_NAME,
      orderRef: upiOrderRef,
      amount: totals.totalAmount,
      currency: 'INR',
      upiUri,
      order: savedOrder,
    });
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Could not create UPI payment QR.',
    });
  }
}
