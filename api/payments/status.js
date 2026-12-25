import {
  getSupabaseConfig,
  parseBody,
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
    if (!user || user.error) {
      sendJson(res, 200, { updated: false });
      return;
    }
    const body = await parseBody(req);
    const orderId = Number(body.orderId);
    const status = body.status === 'failed' || body.status === 'cancelled' ? body.status : null;
    if (!orderId || !status) {
      sendJson(res, 400, { error: 'Invalid status update.' });
      return;
    }

    const sb = getSupabaseConfig();
    if (sb) {
      await fetch(
        `${sb.url}/rest/v1/orders?id=eq.${encodeURIComponent(String(orderId))}&user_uid=eq.${encodeURIComponent(user.uid)}&payment_status=eq.pending`,
        {
          method: 'PATCH',
          headers: sb.headers,
          body: JSON.stringify({ payment_status: status }),
        },
      ).catch(() => {});
    }

    sendJson(res, 200, { updated: true, status });
  } catch {
    sendJson(res, 200, { updated: false });
  }
}
