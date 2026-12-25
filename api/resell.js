import { getSupabaseConfig, parseBody, sendJson, setCors, verifyFirebaseUser } from './_shared.js';

function getSubRoute(req) {
  const fromQuery = String(req.query?.__route || '').trim();
  if (fromQuery) return fromQuery.replace(/^\/+|\/+$/g, '');
  const u = new URL(req.url || '/', 'http://localhost');
  const qRoute = (u.searchParams.get('__route') || '').trim();
  if (qRoute) return qRoute.replace(/^\/+|\/+$/g, '');
  const pathname = String(u.pathname || '').replace(/^\/+|\/+$/g, '');
  return pathname.replace(/^api\/resell\/?/i, '').replace(/^\/+|\/+$/g, '');
}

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
    totalEarned: viewerUid && row.user_uid === viewerUid ? Number(row.total_earned ?? 0) : 0,
    note: row.note ?? '',
    sellerName: row.seller_name ?? 'Kartx Reseller',
    resellCode: row.resell_code ?? '',
    isPublished: row.is_published !== false,
    isOwner: Boolean(viewerUid && row.user_uid === viewerUid),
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

  const route = getSubRoute(req);
  const sb = getSupabaseConfig();

  // GET /api/resell/marketplace
  if (route === 'marketplace' && req.method === 'GET') {
    if (!sb) {
      sendJson(res, 200, { listings: [] });
      return;
    }
    const user = await verifyFirebaseUser(req).catch(() => null);
    const viewerUid = user && !user.error ? user.uid : null;
    const u = new URL(req.url || '/', 'http://localhost');
    const search = (u.searchParams.get('search') || '').trim().toLowerCase();
    const category = (u.searchParams.get('category') || '').trim().toLowerCase();
    try {
      const r = await fetch(
        `${sb.url}/rest/v1/resell_listings?is_published=eq.true&order=created_at.desc&limit=200`,
        { headers: sb.headers },
      );
      if (!r.ok) {
        sendJson(res, 200, { listings: [] });
        return;
      }
      const rows = await r.json().catch(() => []);
      const filtered = (Array.isArray(rows) ? rows : []).filter((row) => {
        if (category && category !== 'all' && String(row.category || '').toLowerCase() !== category) {
          return false;
        }
        if (!search) return true;
        return (
          String(row.product_name || '').toLowerCase().includes(search) ||
          String(row.category || '').toLowerCase().includes(search) ||
          String(row.seller_name || '').toLowerCase().includes(search) ||
          String(row.resell_code || '').toLowerCase().includes(search) ||
          String(row.note || '').toLowerCase().includes(search)
        );
      });
      sendJson(res, 200, { listings: filtered.map((row) => mapRow(row, viewerUid)) });
    } catch {
      sendJson(res, 200, { listings: [] });
    }
    return;
  }

  // POST /api/resell/marketplace/:id/order
  const marketOrderMatch = route.match(/^marketplace\/([^/]+)\/order$/);
  if (marketOrderMatch && req.method === 'POST') {
    if (!sb) {
      sendJson(res, 200, { ok: true });
      return;
    }
    const id = decodeURIComponent(marketOrderMatch[1]);
    const body = await parseBody(req);
    const qty = Math.max(1, Math.min(20, Math.floor(Number(body?.quantity) || 1)));
    const curRes = await fetch(
      `${sb.url}/rest/v1/resell_listings?id=eq.${encodeURIComponent(id)}&is_published=eq.true`,
      { headers: sb.headers },
    );
    const curRows = await curRes.json().catch(() => []);
    const cur = curRows[0];
    if (!cur) {
      sendJson(res, 404, { error: 'Published reseller listing not found.' });
      return;
    }
    const nextSold = Number(cur.sold_count || 0) + qty;
    const nextEarned = Number(cur.total_earned || 0) + Number(cur.profit_per_unit || 0) * qty;
    const updRes = await fetch(`${sb.url}/rest/v1/resell_listings?id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { ...sb.headers, Prefer: 'return=representation' },
      body: JSON.stringify({ sold_count: nextSold, total_earned: nextEarned }),
    });
    const updRows = await updRes.json().catch(() => []);
    const row = updRows[0] || { ...cur, sold_count: nextSold, total_earned: nextEarned };
    sendJson(res, 200, { listing: mapRow(row, null) });
    return;
  }

  // All remaining routes require Firebase Auth + Supabase
  const user = await verifyFirebaseUser(req);
  if (!user || user.error) {
    sendJson(res, 401, { error: 'Please sign in to manage reseller listings.' });
    return;
  }
  if (!sb) {
    sendJson(res, 503, { error: 'Supabase is not configured on Vercel.' });
    return;
  }

  // GET /api/resell/listings
  if (route === 'listings' && req.method === 'GET') {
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

  // POST /api/resell/listings (supports both catalog & custom seller products)
  if (route === 'listings' && req.method === 'POST') {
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
    const productId = isCustom ? `custom-${Date.now().toString(36)}` : String(rawProductId);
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
      sendJson(res, 201, {
        listing: mapRow({ ...payload, id: Date.now(), sold_count: 0, total_earned: 0 }, user.uid),
      });
    } catch (err) {
      sendJson(res, 500, { error: err instanceof Error ? err.message : 'Unable to save reseller listing.' });
    }
    return;
  }

  // PATCH /api/resell/listings/:id/publish
  const publishMatch = route.match(/^listings\/([^/]+)\/publish$/);
  if (publishMatch && req.method === 'PATCH') {
    const id = decodeURIComponent(publishMatch[1]);
    const body = await parseBody(req);
    const r = await fetch(
      `${sb.url}/rest/v1/resell_listings?id=eq.${encodeURIComponent(id)}&user_uid=eq.${encodeURIComponent(user.uid)}`,
      {
        method: 'PATCH',
        headers: { ...sb.headers, Prefer: 'return=representation' },
        body: JSON.stringify({ is_published: Boolean(body?.isPublished) }),
      },
    );
    const rows = await r.json().catch(() => []);
    if (!r.ok || !rows[0]) {
      sendJson(res, 404, { error: 'Reseller listing not found or not owned by your account.' });
      return;
    }
    sendJson(res, 200, { listing: mapRow(rows[0], user.uid) });
    return;
  }

  // POST /api/resell/listings/:id/sale
  const saleMatch = route.match(/^listings\/([^/]+)\/sale$/);
  if (saleMatch && req.method === 'POST') {
    const id = decodeURIComponent(saleMatch[1]);
    const body = await parseBody(req);
    const qty = Math.max(1, Math.min(50, Math.floor(Number(body?.quantity) || 1)));
    const curRes = await fetch(
      `${sb.url}/rest/v1/resell_listings?id=eq.${encodeURIComponent(id)}&user_uid=eq.${encodeURIComponent(user.uid)}`,
      { headers: sb.headers },
    );
    const curRows = await curRes.json().catch(() => []);
    const cur = curRows[0];
    if (!cur) {
      sendJson(res, 404, { error: 'Reseller listing not found.' });
      return;
    }
    const nextSold = Number(cur.sold_count || 0) + qty;
    const nextEarned = Number(cur.total_earned || 0) + Number(cur.profit_per_unit || 0) * qty;
    const updRes = await fetch(
      `${sb.url}/rest/v1/resell_listings?id=eq.${encodeURIComponent(id)}&user_uid=eq.${encodeURIComponent(user.uid)}`,
      {
        method: 'PATCH',
        headers: { ...sb.headers, Prefer: 'return=representation' },
        body: JSON.stringify({ sold_count: nextSold, total_earned: nextEarned }),
      },
    );
    const updRows = await updRes.json().catch(() => []);
    const row = updRows[0] || { ...cur, sold_count: nextSold, total_earned: nextEarned };
    sendJson(res, 200, { listing: mapRow(row, user.uid) });
    return;
  }

  // DELETE /api/resell/listings/:id
  const deleteMatch = route.match(/^listings\/([^/]+)$/);
  if (deleteMatch && req.method === 'DELETE') {
    const id = decodeURIComponent(deleteMatch[1]);
    await fetch(
      `${sb.url}/rest/v1/resell_listings?id=eq.${encodeURIComponent(id)}&user_uid=eq.${encodeURIComponent(user.uid)}`,
      { method: 'DELETE', headers: sb.headers },
    );
    sendJson(res, 200, { ok: true });
    return;
  }

  sendJson(res, 404, { error: `Unknown resell route: ${route || '/'}` });
}
