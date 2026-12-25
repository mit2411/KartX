import { getSupabaseConfig, parseBody, sendJson, setCors, verifyFirebaseUser } from '../_shared.js';

function mapRow(row, viewerUid) {
  return {
    id: row.id,
    productId: row.product_id,
    productName: row.product_name ?? 'Product',
    productImage: row.product_image ?? '',
    category: row.category ?? 'General',
    basePrice: Number(row.base_price ?? 0),
    resellPrice: Number(row.resell_price ?? 0),
    profitPerUnit: Number(row.profit_per_unit ?? 0),
    soldCount: Number(row.sold_count ?? 0),
    totalEarned: Number(row.total_earned ?? 0),
    note: row.note ?? '',
    sellerName: row.seller_name ?? 'Kartx Reseller',
    resellCode: row.resell_code ?? '',
    isPublished: row.is_published !== false,
    isOwner: row.user_uid === viewerUid,
    createdAt: row.created_at ?? new Date().toISOString(),
  };
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    setCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }

  const user = await verifyFirebaseUser(req);
  if (!user || user.error) {
    sendJson(res, 401, { error: 'Please sign in to manage reseller listings.' });
    return;
  }

  const sb = getSupabaseConfig();
  if (!sb) {
    sendJson(res, 503, { error: 'Supabase is not configured on Vercel.' });
    return;
  }

  if (req.method === 'GET') {
    try {
      const r = await fetch(
        `${sb.url}/rest/v1/resell_listings?user_uid=eq.${encodeURIComponent(user.uid)}&order=created_at.desc`,
        { headers: sb.headers },
      );
      if (!r.ok) {
        sendJson(res, 200, { listings: [] });
        return;
      }
      const rows = await r.json().catch(() => []);
      sendJson(res, 200, { listings: (Array.isArray(rows) ? rows : []).map((row) => mapRow(row, user.uid)) });
    } catch {
      sendJson(res, 200, { listings: [] });
    }
    return;
  }

  if (req.method === 'POST') {
    const body = await parseBody(req);
    const productId = body?.productId;
    const resellPrice = Math.round(Number(body?.resellPrice) || 0);
    if (!productId || resellPrice <= 0) {
      sendJson(res, 400, { error: 'Valid productId and resellPrice are required.' });
      return;
    }

    const basePrice = Math.max(1, Math.round(Number(body?.basePrice) || resellPrice));
    const finalSellPrice = Math.max(basePrice, resellPrice);
    const profitPerUnit = finalSellPrice - basePrice;
    const sellerName =
      String(body?.sellerName || '').trim().slice(0, 60) ||
      (user.email ? user.email.split('@')[0] : '') ||
      'Kartx Reseller';
    const note = String(body?.note || '').trim().slice(0, 240);
    const isPublished = body?.isPublished !== undefined ? Boolean(body.isPublished) : true;
    const resellCode = `RS-${Date.now().toString(36).slice(-3)}${Math.random().toString(36).slice(2, 5)}`.toUpperCase();

    const payload = {
      user_uid: user.uid,
      seller_name: sellerName,
      resell_code: resellCode,
      is_published: isPublished,
      product_id: String(productId),
      product_name: String(body?.productName || 'Product').slice(0, 160),
      product_image: String(body?.productImage || ''),
      category: String(body?.category || 'General').slice(0, 60),
      base_price: basePrice,
      resell_price: finalSellPrice,
      profit_per_unit: profitPerUnit,
      note,
    };

    try {
      const r = await fetch(`${sb.url}/rest/v1/resell_listings`, {
        method: 'POST',
        headers: { ...sb.headers, Prefer: 'return=representation' },
        body: JSON.stringify(payload),
      });
      if (!r.ok) {
        const text = await r.text().catch(() => '');
        sendJson(res, 502, {
          error: `Run /supabase/kartx-complete-upgrade.sql in Supabase SQL Editor first. (${text.slice(0, 120)})`,
        });
        return;
      }
      const rows = await r.json().catch(() => []);
      if (rows[0]) {
        sendJson(res, 201, { listing: mapRow(rows[0], user.uid) });
        return;
      }
      sendJson(res, 201, { listing: mapRow({ ...payload, id: Date.now(), sold_count: 0, total_earned: 0 }, user.uid) });
    } catch (err) {
      sendJson(res, 500, { error: err instanceof Error ? err.message : 'Unable to save reseller listing.' });
    }
    return;
  }

  sendJson(res, 405, { error: 'Method not allowed.' });
}
