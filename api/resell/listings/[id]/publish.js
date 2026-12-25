import { getSupabaseConfig, parseBody, sendJson, setCors, verifyFirebaseUser } from '../../../_shared.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    setCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'PATCH') {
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
  const body = await parseBody(req);
  const isPublished = Boolean(body?.isPublished);

  const r = await fetch(
    `${sb.url}/rest/v1/resell_listings?id=eq.${encodeURIComponent(id)}&user_uid=eq.${encodeURIComponent(user.uid)}`,
    {
      method: 'PATCH',
      headers: { ...sb.headers, Prefer: 'return=representation' },
      body: JSON.stringify({ is_published: isPublished }),
    },
  );
  const rows = await r.json().catch(() => []);
  const row = rows[0];
  if (!r.ok || !row) {
    sendJson(res, 404, { error: 'Reseller listing not found or not owned by your account.' });
    return;
  }
  sendJson(res, 200, {
    listing: {
      id: row.id,
      productId: row.product_id,
      productName: row.product_name,
      productImage: row.product_image,
      category: row.category,
      basePrice: Number(row.base_price),
      resellPrice: Number(row.resell_price),
      profitPerUnit: Number(row.profit_per_unit),
      soldCount: Number(row.sold_count),
      totalEarned: Number(row.total_earned),
      note: row.note ?? '',
      sellerName: row.seller_name ?? 'Kartx Reseller',
      resellCode: row.resell_code ?? '',
      isPublished: row.is_published !== false,
      isOwner: true,
      createdAt: row.created_at,
    },
  });
}
