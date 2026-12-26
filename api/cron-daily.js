import { isValidAdminToken, timingSafeEqualsStr } from './_admin.js';
import { buildDailyNotification, getActiveFestivalSale } from './_festivals.js';
import { getSupabaseConfig, sendJson, setCors } from './_shared.js';

async function sbFetch(sb, path, init = {}) {
  try {
    const r = await fetch(`${sb.url}/rest/v1/${path}`, {
      ...init,
      headers: { ...sb.headers, ...(init.headers || {}) },
    });
    const text = await r.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    return { ok: r.ok, status: r.status, data, text };
  } catch (err) {
    return { ok: false, status: 502, data: null, text: err instanceof Error ? err.message : 'Network error' };
  }
}

function isAuthorizedCron(req) {
  // 1) Allow valid store admin token from /admin button
  if (isValidAdminToken(req)) return true;

  // 2) Allow Vercel Cron with Bearer CRON_SECRET
  const cronSecret = String(process.env.CRON_SECRET || '').trim();
  const authHeader = String(req?.headers?.authorization || '').trim();
  if (cronSecret && authHeader.startsWith('Bearer ')) {
    const provided = authHeader.slice(7).trim();
    if (provided && timingSafeEqualsStr(provided, cronSecret)) return true;
  }

  return false;
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    setCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  if (!isAuthorizedCron(req)) {
    sendJson(res, 401, { error: 'Unauthorized. Provide a valid CRON_SECRET or admin token.' });
    return;
  }

  const now = new Date();
  const activeSale = getActiveFestivalSale(now);
  const sb = getSupabaseConfig(req);
  if (!sb) {
    sendJson(res, 200, {
      ok: true,
      mode: 'unconfigured',
      activeSale,
      sentCount: 0,
      skippedCount: 0,
      totalUsers: 0,
      message: 'Supabase not configured yet; active festival status returned.',
    });
    return;
  }

  // Start of current UTC day to prevent duplicate daily spam
  const todayStartIso = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0)).toISOString();

  const [usersRes, cartRes, recentNotifsRes] = await Promise.all([
    sbFetch(sb, 'users?select=uid,display_name,email&limit=1000'),
    sbFetch(sb, 'cart?select=user_uid,quantity&limit=2000'),
    sbFetch(
      sb,
      `notifications?created_at=gte.${encodeURIComponent(todayStartIso)}&type=in.(promo,daily_auto)&select=user_uid&limit=2000`,
    ),
  ]);

  const users = usersRes.ok && Array.isArray(usersRes.data) ? usersRes.data : [];
  const cartRows = cartRes.ok && Array.isArray(cartRes.data) ? cartRes.data : [];
  const recentRows = recentNotifsRes.ok && Array.isArray(recentNotifsRes.data) ? recentNotifsRes.data : [];

  const cartCounts = new Map();
  for (const c of cartRows) {
    const uid = String(c?.user_uid || '');
    if (!uid) continue;
    cartCounts.set(uid, (cartCounts.get(uid) || 0) + Math.max(1, Number(c?.quantity) || 1));
  }

  const alreadySentToday = new Set(recentRows.map((n) => String(n?.user_uid || '')).filter(Boolean));
  const force = String(req.query?.force || '').toLowerCase() === 'true';

  const toInsert = [];
  let skippedCount = 0;

  for (const u of users) {
    const uid = String(u?.uid || '').trim();
    if (!uid) continue;
    if (!force && alreadySentToday.has(uid)) {
      skippedCount += 1;
      continue;
    }
    const notif = buildDailyNotification(now, {
      cartCount: cartCounts.get(uid) || 0,
      name: u?.display_name || '',
    });
    toInsert.push({
      user_uid: uid,
      title: notif.title.slice(0, 140),
      message: notif.message.slice(0, 480),
      type: 'daily_auto',
      read: false,
    });
  }

  let sentCount = 0;
  // Batch insert in chunks of 100
  for (let i = 0; i < toInsert.length; i += 100) {
    const chunk = toInsert.slice(i, i + 100);
    const ins = await sbFetch(sb, 'notifications', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify(chunk),
    });
    if (ins.ok) {
      sentCount += chunk.length;
    } else {
      // Fallback to 'promo' type if a custom check constraint restricts type
      const fallbackChunk = chunk.map((row) => ({ ...row, type: 'promo' }));
      const retry = await sbFetch(sb, 'notifications', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify(fallbackChunk),
      });
      if (retry.ok) sentCount += chunk.length;
    }
  }

  // Record owner alert summary
  await sbFetch(sb, 'admin_alerts', {
    method: 'POST',
    body: JSON.stringify({
      type: 'daily_notifications',
      reference_id: activeSale ? activeSale.code : 'DAILY',
      message: activeSale
        ? `Daily Auto Notifications sent to ${sentCount} user(s) · Active Sale: ${activeSale.name} (${activeSale.code})`
        : `Daily Auto Notifications sent to ${sentCount} user(s) · Skipped ${skippedCount} already notified today.`,
      read: false,
    }),
  });

  sendJson(res, 200, {
    ok: true,
    activeSale,
    sentCount,
    skippedCount,
    totalUsers: users.length,
    ranAt: now.toISOString(),
  });
}
