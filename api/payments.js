import crypto from 'node:crypto';
import {
  STORE_UPI_ID,
  STORE_UPI_NAME,
  buildUpiUri,
  cleanEnvValue,
  createHmacHex,
  createOrderSnapshot,
  firebaseConfig,
  getRazorpayCredentials,
  getSupabaseConfig,
  parseBody,
  resolveOrderItemsAndTotals,
  sendJson,
  setCors,
  verifyFirebaseUser,
  verifyHmacHex,
} from './_shared.js';
import { dispatchOrderComms } from './_comms.js';

function getSubRoute(req) {
  const fromQuery = String(req.query?.__route || '').trim();
  if (fromQuery) return fromQuery.replace(/^\/+|\/+$/g, '');
  const u = new URL(req.url || '/', 'http://localhost');
  const qRoute = (u.searchParams.get('__route') || '').trim();
  if (qRoute) return qRoute.replace(/^\/+|\/+$/g, '');
  const pathname = String(u.pathname || '').replace(/^\/+|\/+$/g, '');
  return pathname.replace(/^api\/payments\/?/i, '').replace(/^\/+|\/+$/g, '');
}

async function createUpiOrder(user, body, sb, totals) {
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
      // keep snapshot
    }
  }
  const upiUri = buildUpiUri({
    upiId: STORE_UPI_ID,
    payeeName: STORE_UPI_NAME,
    amount: totals.totalAmount,
    orderRef: upiOrderRef,
    note: `Kartx Order #${savedOrder.id}`,
  });
  return {
    mode: 'upi',
    upiId: STORE_UPI_ID,
    payeeName: STORE_UPI_NAME,
    orderRef: upiOrderRef,
    amount: totals.totalAmount,
    currency: 'INR',
    upiUri,
    order: savedOrder,
  };
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    setCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }

  const route = getSubRoute(req);

  // POST /api/payments/status
  if (route === 'status' && req.method === 'POST') {
    try {
      const user = await verifyFirebaseUser(req);
      if (!user || user.error) {
        sendJson(res, 200, { updated: false });
        return;
      }
      const body = await parseBody(req);
      const orderId = body.orderId;
      const status = body.status === 'failed' || body.status === 'cancelled' ? body.status : null;
      if (!orderId || !status) {
        sendJson(res, 400, { error: 'Invalid status update.' });
        return;
      }
      const sb = getSupabaseConfig();
      if (sb) {
        await fetch(
          `${sb.url}/rest/v1/orders?id=eq.${encodeURIComponent(String(orderId))}&user_uid=eq.${encodeURIComponent(user.uid)}&payment_status=eq.pending`,
          { method: 'PATCH', headers: sb.headers, body: JSON.stringify({ payment_status: status }) },
        ).catch(() => {});
      }
      sendJson(res, 200, { updated: true, status });
    } catch {
      sendJson(res, 200, { updated: false });
    }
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

    // POST /api/payments/upi/create-order
    if (route === 'upi/create-order') {
      const totals = await resolveOrderItemsAndTotals(user.uid, body, sb);
      if (!totals) {
        sendJson(res, 400, { error: 'Your cart is empty.' });
        return;
      }
      sendJson(res, 201, await createUpiOrder(user, body, sb, totals));
      return;
    }

    // POST /api/payments/upi/verify
    if (route === 'upi/verify') {
      const orderId = body.orderId;
      const utr = String(body.utr || '').replace(/[\s-]/g, '').trim();
      if (!orderId || !/^\d{12}$/.test(utr)) {
        sendJson(res, 400, { error: 'Enter a valid 12-digit UPI UTR / Reference number.' });
        return;
      }
      const paymentRef = `UPI-${utr}`;
      const auditSecret = getRazorpayCredentials()?.keySecret || `${firebaseConfig?.projectId || 'kartx'}:upi-audit`;
      const auditSignature = createHmacHex(String(orderId), paymentRef, auditSecret);
      if (sb) {
        try {
          const dupRes = await fetch(
            `${sb.url}/rest/v1/orders?payment_status=eq.paid&razorpay_payment_id=eq.${encodeURIComponent(paymentRef)}&select=id&limit=1`,
            { headers: sb.headers },
          );
          if (dupRes.ok) {
            const dupRows = await dupRes.json().catch(() => []);
            if (Array.isArray(dupRows) && dupRows.length > 0) {
              sendJson(res, 409, {
                error: 'This UPI UTR / Reference number has already been used for another order.',
              });
              return;
            }
          }
          const patchRes = await fetch(
            `${sb.url}/rest/v1/orders?id=eq.${encodeURIComponent(String(orderId))}&user_uid=eq.${encodeURIComponent(user.uid)}`,
            {
              method: 'PATCH',
              headers: { ...sb.headers, Prefer: 'return=representation' },
              body: JSON.stringify({
                payment_status: 'paid',
                razorpay_payment_id: paymentRef,
                razorpay_signature: auditSignature,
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
                    note: `UPI payment verified (Ref: ${paymentRef}).`,
                  }),
                }),
                fetch(`${sb.url}/rest/v1/cart?user_uid=eq.${encodeURIComponent(user.uid)}`, {
                  method: 'DELETE',
                  headers: sb.headers,
                }),
                dispatchOrderComms({ sb, user, order, totals: body.order }),
              ]);
              sendJson(res, 200, {
                verified: true,
                order: {
                  ...(body.order || {}),
                  ...order,
                  userUid: order.user_uid || user.uid,
                  totalAmount: order.total_amount ?? body.order?.totalAmount,
                  paymentStatus: 'paid',
                  paymentMode: 'upi',
                  razorpayPaymentId: paymentRef,
                  razorpaySignature: auditSignature,
                  deliveryStatus: 'Packed',
                  trackingId: order.tracking_id || body.order?.trackingId,
                },
              });
              return;
            }
          }
        } catch {
          // fall through
        }
      }
      await dispatchOrderComms({ sb, user, order: body.order || { id: orderId }, totals: body.order }).catch(() => {});
      sendJson(res, 200, {
        verified: true,
        order: {
          ...(body.order || {}),
          id: orderId,
          userUid: user.uid,
          paymentStatus: 'paid',
          paymentMode: 'upi',
          razorpayPaymentId: paymentRef,
          razorpaySignature: auditSignature,
          deliveryStatus: 'Packed',
        },
      });
      return;
    }

    // POST /api/payments/create-order
    if (route === 'create-order') {
      const totals = await resolveOrderItemsAndTotals(user.uid, body, sb);
      if (!totals) {
        sendJson(res, 400, { error: 'Your cart is empty.' });
        return;
      }
      if (body.paymentMethod === 'upi') {
        sendJson(res, 201, await createUpiOrder(user, body, sb, totals));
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
        headers: { Authorization: `Basic ${basicAuth}`, 'Content-Type': 'application/json' },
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
          // raw text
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
          // keep snapshot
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
      return;
    }

    // POST /api/payments/verify
    if (route === 'verify') {
      const creds = getRazorpayCredentials();
      if (!creds?.keySecret) {
        sendJson(res, 500, {
          error: 'Add RAZORPAY_KEY_SECRET in Vercel Environment Variables (and redeploy).',
        });
        return;
      }
      const orderId = body.orderId;
      const razorpayOrderId = body.razorpayOrderId || body.razorpay_order_id;
      const razorpayPaymentId = body.razorpayPaymentId || body.razorpay_payment_id;
      const razorpaySignature = body.razorpaySignature || body.razorpay_signature;
      if (!orderId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        sendJson(res, 400, { error: 'Missing required payment verification fields.' });
        return;
      }
      if (!verifyHmacHex(String(razorpayOrderId), String(razorpayPaymentId), String(razorpaySignature), creds.keySecret)) {
        sendJson(res, 400, { error: 'Invalid payment signature.' });
        return;
      }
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
                dispatchOrderComms({ sb, user, order, totals: body.order }),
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
          // fall through
        }
      }
      await dispatchOrderComms({ sb, user, order: body.order || { id: orderId }, totals: body.order }).catch(() => {});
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
      return;
    }

    sendJson(res, 404, { error: `Unknown payments route: ${route || '/'}` });
  } catch (err) {
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Payment error.' });
  }
}
