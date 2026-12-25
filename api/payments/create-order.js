import crypto from 'node:crypto';
import {
  STORE_UPI_ID,
  STORE_UPI_NAME,
  buildUpiUri,
  cleanEnvValue,
  createOrderSnapshot,
  getRazorpayCredentials,
  getSupabaseConfig,
  parseBody,
  resolveOrderItemsAndTotals,
  sendJson,
  setCors,
  verifyFirebaseUser,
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
    const sb = getSupabaseConfig();
    const totals = await resolveOrderItemsAndTotals(user.uid, body, sb);
    if (!totals) {
      sendJson(res, 400, { error: 'Your cart is empty.' });
      return;
    }

    if (body.paymentMethod === 'upi') {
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
      return;
    }

    const creds = getRazorpayCredentials();
    if (!creds) {
      const missing = [];
      if (!cleanEnvValue(process.env.RAZORPAY_KEY_ID) && !cleanEnvValue(process.env.VITE_RAZORPAY_KEY_ID) && !cleanEnvValue(process.env.RZP_KEY_ID)) {
        missing.push('RAZORPAY_KEY_ID');
      }
      if (!cleanEnvValue(process.env.RAZORPAY_KEY_SECRET) && !cleanEnvValue(process.env.RAZORPAY_SECRET) && !cleanEnvValue(process.env.RZP_KEY_SECRET)) {
        missing.push('RAZORPAY_KEY_SECRET');
      }
      sendJson(res, 500, {
        error: `Add ${missing.join(' and ')} in Vercel Environment Variables (and redeploy), or use UPI QR Scanner (${STORE_UPI_ID}).`,
        missingEnv: missing,
        fallbackSuggested: 'upi',
      });
      return;
    }

    const amountPaise = Math.round(totals.totalAmount * 100);
    const basicAuth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: `krt_${crypto.randomBytes(6).toString('hex')}`,
        notes: { user_uid: user.uid },
      }),
    });

    if (!rzpRes.ok) {
      const errText = await rzpRes.text();
      let detail = errText;
      try {
        const parsed = JSON.parse(errText);
        detail = parsed?.error?.description || parsed?.error?.reason || errText;
      } catch {
        // keep raw text
      }
      sendJson(res, 502, { error: `Razorpay error: ${detail}` });
      return;
    }

    const rzpOrder = await rzpRes.json();
    let savedOrder = createOrderSnapshot({
      userUid: user.uid,
      body,
      totals,
      refId: rzpOrder.id,
      paymentMode: 'razorpay',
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
            razorpay_order_id: rzpOrder.id,
            tracking_id: savedOrder.trackingId,
            shipping_address: body.shippingAddress || {},
            payment_mode: 'razorpay',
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

    sendJson(res, 201, {
      mode: 'razorpay',
      keyId: creds.keyId,
      order: savedOrder,
      razorpayOrder: {
        id: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency || 'INR',
      },
    });
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Could not create payment order.',
    });
  }
}
