import { getSupabaseConfig, parseBody, sendJson, setCors, verifyFirebaseUser } from './_shared.js';
import { fetchExternalProductMeta, sanitizeExternalHttpUrl } from './_url-meta.js';

function logResellAlert(sb, type, message, referenceId = '') {
  if (!sb) return;
  fetch(`${sb.url}/rest/v1/admin_alerts`, {
    method: 'POST',
    headers: sb.headers,
    body: JSON.stringify({
      type: String(type || 'resell_activity').slice(0, 48),
      reference_id: String(referenceId || '').slice(0, 64),
      message: String(message || '').slice(0, 260),
      read: false,
    }),
  }).catch(() => {});
}

function getSubRoute(req) {
  const fromQuery = String(req.query?.__route || '').trim();
  if (fromQuery) return fromQuery.replace(/^\/+|\/+$/g, '');
  const u = new URL(req.url || '/', 'http://localhost');
  const qRoute = (u.searchParams.get('__route') || '').trim();
  if (qRoute) return qRoute.replace(/^\/+|\/+$/g, '');
  const pathname = String(u.pathname || '').replace(/^\/+|\/+$/g, '');
  return pathname.replace(/^api\/resell\/?/i, '').replace(/^\/+|\/+$/g, '');
}

const ALLOWED_BANNERS = new Set(['navy', 'orange', 'emerald', 'violet', 'slate']);

function sanitizeImage(rawImg) {
  const value = String(rawImg || '').trim();
  if (!value) return '';
  if (/^https?:\/\/\S+$/i.test(value) && value.length <= 1000) return value;
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(value) && value.length <= 1_500_000) {
    return value;
  }
  return '';
}

function slugifyHandle(raw, fallback) {
  const base = String(raw || fallback || 'seller')
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return base.length >= 2 ? base : `shop-${Math.random().toString(36).slice(2, 6)}`;
}

function mapShop(row, stats = {}) {
  return {
    handle: row.handle || slugifyHandle(row.shop_name),
    shopName: row.shop_name || 'Kartx Seller Shop',
    tagline: row.tagline || '',
    city: row.city || '',
    whatsapp: row.whatsapp || '',
    logoUrl: row.logo_url || '',
    bannerColor: ALLOWED_BANNERS.has(row.banner_color) ? row.banner_color : 'navy',
    productCount: Number(stats.productCount ?? row.product_count ?? 0),
    totalOrders: Number(stats.totalOrders ?? row.total_orders ?? 0),
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString(),
  };
}

function mapRow(row, viewerUid, shopMap = null) {
  const shop = shopMap ? shopMap.get(row.user_uid) : null;
  const shopName = shop?.shopName || row.shop_name || row.seller_name || 'Kartx Reseller';
  const sellerHandle = shop?.handle || row.seller_handle || '';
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
    description: row.description ?? '',
    stock: Number(row.stock ?? 50),
    sellerName: shopName,
    sellerHandle,
    shopName,
    shopCity: shop?.city || '',
    shopWhatsapp: shop?.whatsapp || '',
    shopLogo: shop?.logoUrl || '',
    shopBanner: shop?.bannerColor || 'navy',
    resellCode: row.resell_code ?? '',
    isPublished: row.is_published !== false,
    isCustom: Boolean(row.is_custom),
    isExternal: Boolean(row.is_external || row.source_url),
    sourceUrl: row.source_url ? (sanitizeExternalHttpUrl(row.source_url)?.toString() || '') : '',
    sourceDomain: row.source_domain ?? '',
    isOwner: Boolean(viewerUid && row.user_uid === viewerUid),
    createdAt: row.created_at ?? new Date().toISOString(),
  };
}

async function fetchShopsMap(sb) {
  const map = new Map();
  if (!sb) return map;
  try {
    const r = await fetch(`${sb.url}/rest/v1/resell_shops?select=*`, { headers: sb.headers });
    if (!r.ok) return map;
    const rows = await r.json().catch(() => []);
    for (const row of Array.isArray(rows) ? rows : []) {
      if (row?.user_uid) map.set(row.user_uid, mapShop(row));
    }
  } catch {
    // table may not exist yet before SQL migration
  }
  return map;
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

  // GET /api/resell/shops (public directory of all seller shop accounts)
  if (route === 'shops' && req.method === 'GET') {
    if (!sb) {
      sendJson(res, 200, { shops: [] });
      return;
    }
    try {
      const [shopRes, listRes] = await Promise.all([
        fetch(`${sb.url}/rest/v1/resell_shops?order=updated_at.desc&limit=200`, { headers: sb.headers }),
        fetch(`${sb.url}/rest/v1/resell_listings?is_published=eq.true&select=user_uid,seller_name,sold_count`, {
          headers: sb.headers,
        }),
      ]);
      const shopRows = shopRes.ok ? await shopRes.json().catch(() => []) : [];
      const listRows = listRes.ok ? await listRes.json().catch(() => []) : [];
      const stats = new Map();
      const fallbackNames = new Map();
      for (const l of Array.isArray(listRows) ? listRows : []) {
        const cur = stats.get(l.user_uid) || { productCount: 0, totalOrders: 0 };
        cur.productCount += 1;
        cur.totalOrders += Number(l.sold_count || 0);
        stats.set(l.user_uid, cur);
        if (!fallbackNames.has(l.user_uid) && l.seller_name) fallbackNames.set(l.user_uid, l.seller_name);
      }
      const shops = (Array.isArray(shopRows) ? shopRows : []).map((row) =>
        mapShop(row, stats.get(row.user_uid) || {}),
      );
      sendJson(res, 200, { shops });
    } catch {
      sendJson(res, 200, { shops: [] });
    }
    return;
  }

  // GET /api/resell/shops/:handle (public storefront view)
  const shopHandleMatch = route.match(/^shops\/([^/]+)$/);
  if (shopHandleMatch && req.method === 'GET') {
    const handle = decodeURIComponent(shopHandleMatch[1]).toLowerCase().replace(/^@+/, '');
    if (!sb) {
      sendJson(res, 404, { error: 'Shop not found.' });
      return;
    }
    try {
      const shopRes = await fetch(
        `${sb.url}/rest/v1/resell_shops?handle=eq.${encodeURIComponent(handle)}&limit=1`,
        { headers: sb.headers },
      );
      const shopRows = shopRes.ok ? await shopRes.json().catch(() => []) : [];
      const shopRow = shopRows[0];
      if (!shopRow) {
        sendJson(res, 404, { error: 'Seller shop not found.' });
        return;
      }
      const listRes = await fetch(
        `${sb.url}/rest/v1/resell_listings?user_uid=eq.${encodeURIComponent(shopRow.user_uid)}&is_published=eq.true&order=created_at.desc`,
        { headers: sb.headers },
      );
      const listRows = listRes.ok ? await listRes.json().catch(() => []) : [];
      const totalOrders = (Array.isArray(listRows) ? listRows : []).reduce(
        (acc, r) => acc + Number(r.sold_count || 0),
        0,
      );
      const shop = mapShop(shopRow, { productCount: listRows.length, totalOrders });
      const shopMap = new Map([[shopRow.user_uid, shop]]);
      sendJson(res, 200, {
        shop,
        listings: (Array.isArray(listRows) ? listRows : []).map((row) => mapRow(row, null, shopMap)),
      });
    } catch {
      sendJson(res, 500, { error: 'Unable to load seller shop.' });
    }
    return;
  }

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
    const shopFilter = (u.searchParams.get('shop') || '').trim().toLowerCase().replace(/^@+/, '');
    try {
      const [r, shopMap] = await Promise.all([
        fetch(
          `${sb.url}/rest/v1/resell_listings?is_published=eq.true&order=created_at.desc&limit=200`,
          { headers: sb.headers },
        ),
        fetchShopsMap(sb),
      ]);
      if (!r.ok) {
        sendJson(res, 200, { listings: [] });
        return;
      }
      const rows = await r.json().catch(() => []);
      const mapped = (Array.isArray(rows) ? rows : []).map((row) => mapRow(row, viewerUid, shopMap));
      const filtered = mapped.filter((item) => {
        if (shopFilter && item.sellerHandle.toLowerCase() !== shopFilter) return false;
        if (category && category !== 'all' && String(item.category || '').toLowerCase() !== category) {
          return false;
        }
        if (!search) return true;
        return (
          String(item.productName || '').toLowerCase().includes(search) ||
          String(item.category || '').toLowerCase().includes(search) ||
          String(item.sellerName || '').toLowerCase().includes(search) ||
          String(item.sellerHandle || '').toLowerCase().includes(search) ||
          String(item.resellCode || '').toLowerCase().includes(search) ||
          String(item.sourceDomain || '').toLowerCase().includes(search) ||
          String(item.note || '').toLowerCase().includes(search)
        );
      });
      sendJson(res, 200, { listings: filtered });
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

  // All remaining routes require Firebase Auth
  const user = await verifyFirebaseUser(req);
  if (!user || user.error) {
    sendJson(res, 401, { error: 'Please sign in to manage your seller shop and listings.' });
    return;
  }

  // POST /api/resell/import-url (SSRF-safe internet product metadata importer — works even without Supabase!)
  if (route === 'import-url' && req.method === 'POST') {
    const body = await parseBody(req);
    const rawUrl = String(body?.url || '').trim();
    if (!rawUrl) {
      sendJson(res, 400, { error: 'Please paste a product URL to fetch.' });
      return;
    }
    try {
      const meta = await fetchExternalProductMeta(rawUrl);
      sendJson(res, 200, { meta });
    } catch (err) {
      sendJson(res, 400, {
        error: err instanceof Error ? err.message : 'Unable to fetch details from that URL.',
      });
    }
    return;
  }

  if (!sb) {
    sendJson(res, 503, { error: 'Supabase is not configured on Vercel.' });
    return;
  }

  // GET /api/resell/shop (current signed-in seller's shop account)
  if (route === 'shop' && req.method === 'GET') {
    try {
      const r = await fetch(
        `${sb.url}/rest/v1/resell_shops?user_uid=eq.${encodeURIComponent(user.uid)}&limit=1`,
        { headers: sb.headers },
      );
      if (!r.ok) {
        sendJson(res, 200, { shop: null, needsMigration: true });
        return;
      }
      const rows = await r.json().catch(() => []);
      sendJson(res, 200, { shop: rows[0] ? mapShop(rows[0]) : null });
    } catch {
      sendJson(res, 200, { shop: null });
    }
    return;
  }

  // PUT /api/resell/shop (create or update current signed-in seller's shop account)
  if (route === 'shop' && (req.method === 'PUT' || req.method === 'POST')) {
    const body = await parseBody(req);
    const shopName = String(body?.shopName || '').trim().slice(0, 60);
    if (shopName.length < 2) {
      sendJson(res, 400, { error: 'Shop name must be at least 2 characters.' });
      return;
    }
    const handle = slugifyHandle(body?.handle, shopName);
    const tagline = String(body?.tagline || '').trim().slice(0, 140);
    const city = String(body?.city || '').trim().slice(0, 50);
    const whatsapp = String(body?.whatsapp || '').replace(/[^\d+]/g, '').slice(0, 16);
    const logoUrl = sanitizeImage(body?.logoUrl);
    const bannerColor = ALLOWED_BANNERS.has(String(body?.bannerColor)) ? String(body.bannerColor) : 'navy';

    try {
      // Check handle conflict with another user
      const checkRes = await fetch(
        `${sb.url}/rest/v1/resell_shops?handle=eq.${encodeURIComponent(handle)}&select=user_uid`,
        { headers: sb.headers },
      );
      if (!checkRes.ok) {
        const text = await checkRes.text().catch(() => '');
        sendJson(res, 502, {
          error:
            text.includes('42501') || checkRes.status === 401 || checkRes.status === 403
              ? 'Supabase permission denied (42501). Run the GRANT statements in /supabase/kartx-complete-upgrade.sql and verify SUPABASE_SERVICE_ROLE_KEY in Vercel is your service_role / secret key.'
              : `Run updated /supabase/kartx-complete-upgrade.sql in Supabase SQL Editor first. (${text.slice(0, 140)})`,
        });
        return;
      }
      const existingByHandle = await checkRes.json().catch(() => []);
      if (existingByHandle.some((r) => r.user_uid !== user.uid)) {
        sendJson(res, 409, { error: `Handle @${handle} is already taken. Try another shop handle.` });
        return;
      }

      const payload = {
        user_uid: user.uid,
        handle,
        shop_name: shopName,
        tagline,
        city,
        whatsapp,
        logo_url: logoUrl,
        banner_color: bannerColor,
        updated_at: new Date().toISOString(),
      };
      const saveRes = await fetch(`${sb.url}/rest/v1/resell_shops?on_conflict=user_uid`, {
        method: 'POST',
        headers: {
          ...sb.headers,
          Prefer: 'resolution=merge-duplicates,return=representation',
        },
        body: JSON.stringify(payload),
      });
      if (!saveRes.ok) {
        const text = await saveRes.text().catch(() => '');
        sendJson(res, 502, {
          error:
            text.includes('42501') || saveRes.status === 401 || saveRes.status === 403
              ? 'Supabase permission denied (42501). Run the GRANT statements in /supabase/kartx-complete-upgrade.sql and verify SUPABASE_SERVICE_ROLE_KEY in Vercel is your service_role / secret key.'
              : `Could not save shop profile. Run updated /supabase/kartx-complete-upgrade.sql first. (${text.slice(0, 140)})`,
        });
        return;
      }
      const savedRows = await saveRes.json().catch(() => []);
      // Keep seller's existing listings synced with updated shop name & handle
      await fetch(`${sb.url}/rest/v1/resell_listings?user_uid=eq.${encodeURIComponent(user.uid)}`, {
        method: 'PATCH',
        headers: sb.headers,
        body: JSON.stringify({ seller_name: shopName, shop_name: shopName, seller_handle: handle }),
      }).catch(() => {});
      logResellAlert(
        sb,
        'resell_shop_created',
        `Seller shop saved: ${shopName} (@${handle}) by ${user.email || user.uid.slice(0, 8)}`,
        handle,
      );
      sendJson(res, 200, { shop: mapShop(savedRows[0] || payload) });
    } catch (err) {
      sendJson(res, 500, { error: err instanceof Error ? err.message : 'Unable to save shop account.' });
    }
    return;
  }

  // GET /api/resell/listings
  if (route === 'listings' && req.method === 'GET') {
    try {
      const [r, shopMap] = await Promise.all([
        fetch(
          `${sb.url}/rest/v1/resell_listings?user_uid=eq.${encodeURIComponent(user.uid)}&order=created_at.desc`,
          { headers: sb.headers },
        ),
        fetchShopsMap(sb),
      ]);
      if (!r.ok) {
        sendJson(res, 200, { listings: [] });
        return;
      }
      const rows = await r.json().catch(() => []);
      sendJson(res, 200, {
        listings: (Array.isArray(rows) ? rows : []).map((row) => mapRow(row, user.uid, shopMap)),
      });
    } catch {
      sendJson(res, 200, { listings: [] });
    }
    return;
  }

  // POST /api/resell/listings (supports catalog, custom, and internet URL resell)
  if (route === 'listings' && req.method === 'POST') {
    const body = await parseBody(req);
    const mode = body?.mode === 'internet' ? 'internet' : body?.mode === 'custom' ? 'custom' : body?.productId ? 'catalog' : 'custom';
    const isExternal = mode === 'internet';
    const isCustom = mode === 'custom' || isExternal || !body?.productId;
    const rawProductId = body?.productId;
    const resellPrice = Math.round(Number(body?.resellPrice) || 0);
    const productName = String(body?.productName || '').trim().slice(0, 160);
    if (resellPrice <= 0 || (isCustom && productName.length < 2)) {
      sendJson(res, 400, { error: 'Please enter a valid product name and selling price.' });
      return;
    }
    const safeImage =
      sanitizeImage(body?.productImage) ||
      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80';
    const safeSourceUrl = isExternal ? (sanitizeExternalHttpUrl(body?.sourceUrl)?.toString() || '') : '';
    const sourceDomain = isExternal && safeSourceUrl
      ? new URL(safeSourceUrl).hostname.toLowerCase().replace(/^www\./, '').slice(0, 80)
      : '';
    const productId = isCustom
      ? `${isExternal ? 'web' : 'custom'}-${Date.now().toString(36)}`
      : String(rawProductId);
    const basePrice = Math.max(1, Math.round(Number(body?.basePrice) || Math.round(resellPrice * 0.8)));
    const finalSellPrice = Math.max(basePrice, resellPrice);
    const profitPerUnit = finalSellPrice - basePrice;
    const sellerName =
      String(body?.shopName || body?.sellerName || '').trim().slice(0, 60) ||
      (user.email ? user.email.split('@')[0] : '') ||
      'Kartx Reseller';
    const sellerHandle = body?.sellerHandle ? slugifyHandle(body.sellerHandle, sellerName) : '';
    const note = String(body?.note || '').trim().slice(0, 240);
    const description = String(body?.description || '').trim().slice(0, 500);
    const stock = Math.max(1, Math.min(500, Math.round(Number(body?.stock) || 50)));
    const isPublished = body?.isPublished !== undefined ? Boolean(body.isPublished) : true;
    const resellCode = `RS-${Date.now().toString(36).slice(-3)}${Math.random().toString(36).slice(2, 5)}`.toUpperCase();

    const basePayload = {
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
    const extendedPayload = {
      ...basePayload,
      seller_handle: sellerHandle,
      shop_name: sellerName,
      description,
      stock,
      is_custom: mode === 'custom',
      is_external: isExternal,
      source_url: safeSourceUrl,
      source_domain: sourceDomain,
    };

    try {
      let r = await fetch(`${sb.url}/rest/v1/resell_listings`, {
        method: 'POST',
        headers: { ...sb.headers, Prefer: 'return=representation' },
        body: JSON.stringify(extendedPayload),
      });
      let text = '';
      if (!r.ok) {
        text = await r.text().catch(() => '');
      }
      // Fallback to base columns only when newer columns aren't migrated yet
      if (!r.ok && r.status === 400 && (text.includes('PGRST204') || text.includes('42703'))) {
        r = await fetch(`${sb.url}/rest/v1/resell_listings`, {
          method: 'POST',
          headers: { ...sb.headers, Prefer: 'return=representation' },
          body: JSON.stringify(basePayload),
        });
        if (!r.ok) {
          text = await r.text().catch(() => '');
        }
      }
      if (!r.ok) {
        if (text.includes('42501') || r.status === 401 || r.status === 403) {
          sendJson(res, 502, {
            error:
              'Supabase permission denied (42501). Run the GRANT statements in /supabase/kartx-complete-upgrade.sql and verify Vercel SUPABASE_SERVICE_ROLE_KEY uses your service_role / secret key (not anon key).',
          });
          return;
        }
        sendJson(res, 502, {
          error: `Run /supabase/kartx-complete-upgrade.sql in Supabase SQL Editor first. (${text.slice(0, 140)})`,
        });
        return;
      }
      const rows = await r.json().catch(() => []);
      const row = rows[0] || { ...extendedPayload, id: Date.now(), sold_count: 0, total_earned: 0 };
      logResellAlert(
        sb,
        'resell_listing_published',
        `New resell product published by ${sellerName}: ${productName} at ₹${finalSellPrice}`,
        String(row.id ?? resellCode),
      );
      sendJson(res, 201, { listing: mapRow(row, user.uid) });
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
