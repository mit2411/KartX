import {
  SAMPLE_CATEGORIES,
  attachProductGst,
  getFullCatalogProducts,
} from './_catalog.js';
import { getProductGstInfo, getSupabaseConfig, sendJson, setCors } from './_shared.js';

function mapSupabaseProductRow(row, fallbackIdx = 0) {
  const price = Math.max(1, Math.round(Number(row.price) || 0));
  const rawOriginal =
    row.original_price ?? row.originalPrice ?? Math.round(price * 1.25);
  return {
    id: Number(row.id) || 100000 + fallbackIdx,
    slug: String(row.slug || `product-${row.id || fallbackIdx}`),
    name: String(row.name || 'Kartx Item'),
    description: String(row.description || ''),
    price,
    originalPrice: rawOriginal ? Number(rawOriginal) : null,
    imageUrl: String(row.image_url || row.imageUrl || 'svg:laptop-stand'),
    stock: Number.isFinite(Number(row.stock)) ? Number(row.stock) : 15,
    category: String(row.category || 'Electronics'),
    specs: String(row.specs || ''),
    rating: Number(row.rating) || 4.5,
    reviewCount: Number(row.review_count ?? row.reviewCount) || 0,
    isFeatured: Boolean(row.is_featured ?? row.isFeatured),
    createdAt: row.created_at || row.createdAt || new Date().toISOString(),
  };
}

async function loadMergedCatalog() {
  const baseCatalog = getFullCatalogProducts();
  const sb = getSupabaseConfig();
  if (!sb) return baseCatalog;

  try {
    const res = await fetch(`${sb.url}/rest/v1/products?select=*&order=id.desc&limit=500`, {
      headers: sb.headers,
    });
    if (!res.ok) return baseCatalog;
    const rows = await res.json().catch(() => []);
    if (!Array.isArray(rows) || rows.length === 0) return baseCatalog;

    const byId = new Map();
    const bySlug = new Map();
    for (const p of baseCatalog) {
      byId.set(Number(p.id), p);
      if (p.slug) bySlug.set(p.slug, p);
    }

    const extraRows = [];
    rows.forEach((r, idx) => {
      const mapped = mapSupabaseProductRow(r, idx);
      if (byId.has(mapped.id)) {
        byId.set(mapped.id, { ...byId.get(mapped.id), ...mapped });
      } else if (mapped.slug && bySlug.has(mapped.slug)) {
        const existing = bySlug.get(mapped.slug);
        byId.set(existing.id, { ...existing, ...mapped, id: existing.id });
      } else {
        extraRows.push(mapped);
      }
    });

    return [...extraRows, ...Array.from(byId.values())];
  } catch {
    return baseCatalog;
  }
}

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const routeParam = String(req.query?.__route || '').replace(/^\/+|\/+$/g, '');

  if (routeParam === 'categories') {
    const sb = getSupabaseConfig();
    if (sb) {
      try {
        const r = await fetch(`${sb.url}/rest/v1/categories?select=*&order=id.asc`, {
          headers: sb.headers,
        });
        if (r.ok) {
          const rows = await r.json().catch(() => []);
          if (Array.isArray(rows) && rows.length >= SAMPLE_CATEGORIES.length) {
            sendJson(res, 200, {
              categories: rows.map((c, idx) => ({
                id: Number(c.id) || idx + 1,
                name: String(c.name || ''),
                slug: String(c.slug || ''),
                imageUrl: String(c.image_url || c.imageUrl || ''),
                description: String(c.description || ''),
              })),
            });
            return;
          }
        }
      } catch {
        // fallback below
      }
    }
    sendJson(res, 200, { categories: SAMPLE_CATEGORIES });
    return;
  }

  const catalog = await loadMergedCatalog();

  if (routeParam && /^\d+$/.test(routeParam)) {
    const productId = Number(routeParam);
    const found = catalog.find((p) => Number(p.id) === productId);
    if (!found) {
      sendJson(res, 404, { error: 'Product not found.' });
      return;
    }
    sendJson(res, 200, { product: attachProductGst(found) });
    return;
  }

  const search = String(req.query?.search || '').trim().toLowerCase();
  const category = String(req.query?.category || '').trim().toLowerCase();
  const brand = String(req.query?.brand || '').trim().toLowerCase();
  const sort = String(req.query?.sort || 'featured').trim().toLowerCase();
  const minPrice = req.query?.minPrice !== undefined ? Number(req.query.minPrice) : undefined;
  const maxPrice = req.query?.maxPrice !== undefined ? Number(req.query.maxPrice) : undefined;
  const minRating = req.query?.minRating !== undefined ? Number(req.query.minRating) : undefined;
  const gstRateFilter = req.query?.gstRate !== undefined ? Number(req.query.gstRate) : undefined;
  const maxGstFilter = req.query?.maxGst !== undefined ? Number(req.query.maxGst) : undefined;
  const inStockOnly = String(req.query?.inStock || '') === 'true';

  const pageRaw = Number(req.query?.page) || 1;
  const limitRaw = Number(req.query?.limit) || 60;
  const page = Math.max(1, Math.floor(pageRaw));
  const limit = Math.max(1, Math.min(500, Math.floor(limitRaw)));

  const filtered = catalog.filter((p) => {
    const pCat = String(p.category || '').toLowerCase();
    if (category && category !== 'all') {
      if (pCat !== category && !pCat.includes(category)) return false;
    }
    if (brand) {
      if (!String(p.name || '').toLowerCase().includes(brand)) return false;
    }
    if (Number.isFinite(minPrice) && p.price < minPrice) return false;
    if (Number.isFinite(maxPrice) && p.price > maxPrice) return false;
    if (Number.isFinite(minRating) && p.rating < minRating) return false;
    if (inStockOnly && p.stock <= 0) return false;

    if (Number.isFinite(gstRateFilter) || Number.isFinite(maxGstFilter)) {
      const gst = getProductGstInfo(p.category, p.price, p.name);
      if (Number.isFinite(gstRateFilter) && gst.rate !== gstRateFilter) return false;
      if (Number.isFinite(maxGstFilter) && gst.rate > maxGstFilter) return false;
    }

    if (search) {
      const hay = `${p.name} ${p.description} ${p.category} ${p.specs}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  if (sort === 'price_asc') {
    sorted.sort((a, b) => a.price - b.price || a.id - b.id);
  } else if (sort === 'price_desc') {
    sorted.sort((a, b) => b.price - a.price || a.id - b.id);
  } else if (sort === 'rating') {
    sorted.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
  } else if (sort === 'newest') {
    sorted.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || b.id - a.id,
    );
  } else {
    sorted.sort((a, b) => (b.isFeatured ? 1 : 0) - (a.isFeatured ? 1 : 0) || a.id - b.id);
  }

  const totalCount = sorted.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * limit;
  const slice = sorted.slice(start, start + limit).map(attachProductGst);

  sendJson(res, 200, {
    products: slice,
    totalCount,
    totalPages,
    page: safePage,
    limit,
  });
}
