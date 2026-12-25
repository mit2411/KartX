import { getSupabaseConfig, sendJson, setCors, verifyFirebaseUser } from '../../_shared.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    setCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'DELETE') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  const user = await verifyFirebaseUser(req);
  if (!user || user.error) {
    sendJson(res, 401, { error: 'Authentication required.' });
    return;
  }

  const sb = getSupabaseConfig();
  if (!sb) {
    sendJson(res, 503, { error: 'Supabase is not configured.' });
    return;
  }

  const id = String(req.query?.id || '').trim();
  await fetch(
    `${sb.url}/rest/v1/resell_listings?id=eq.${encodeURIComponent(id)}&user_uid=eq.${encodeURIComponent(user.uid)}`,
    { method: 'DELETE', headers: sb.headers },
  );
  sendJson(res, 200, { ok: true });
}
