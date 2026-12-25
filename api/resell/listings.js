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
    const isCustom = body?.mode === 'custom' || !body?.productId;
    const rawProductId = body?.productId;
    const resellPrice = Math.round(Number(body?.resellPrice) || 0);
    const productName = String(body?.productName || '').trim().slice(0, 160);
    if (resellPrice <= 0 || (isCustom && productName.length < 2)) {
      sendJson(res, 400, { error: 'Please enter a valid product name and selling price.' });
      return;
    }

    const rawImg = String(body?.productImage || '').trim();
    const safeImage =
      (/^https?:\/\/\S+$/i.test(rawImg) && rawImg.length <= 1000) ||
      (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(rawImg) && rawImg.length <= 1500000)
        ? rawImg
        : 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80';

    const productId = isCustom
      ? `custom-${Date.now().toString(36)}`
      : String(rawProductId);
    const basePrice = Math.max(1, Math.round(Number(body?.basePrice) || Math.round(resellPrice * 0.8)));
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
      product_id: productId,
      product_name: productName || 'Product',
      product_image: safeImage,
      category: String(body?.category || 'Accessories').slice(0, 60),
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
