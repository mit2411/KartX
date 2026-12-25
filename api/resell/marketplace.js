import { getSupabaseConfig, sendJson, setCors, verifyFirebaseUser } from '../_shared.js';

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

  const sb = getSupabaseConfig();
  if (!sb) {
    sendJson(res, 200, { listings: [] });
    return;
  }

  const user = await verifyFirebaseUser(req).catch(() => null);
  const viewerUid = user && !user.error ? user.uid : null;

  const urlObj = new URL(req.url || '/', 'http://localhost');
  const search = (urlObj.searchParams.get('search') || '').trim().toLowerCase();
  const category = (urlObj.searchParams.get('category') || '').trim().toLowerCase();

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
}
