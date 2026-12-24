// Netlify Function: Password-Protected Admin API (uses SUPABASE_SERVICE_ROLE_KEY server-side only)
import crypto from 'node:crypto';

const ALL_TABLES = [
  'users',
  'products',
  'categories',
  'orders',
  'order_tracking',
  'cart',
  'wishlist',
  'reviews',
  'addresses',
  'coupons',
  'notifications',
  'help_tickets',
  'call_recordings',
  'message_logs',
  'tracking_sessions',
  'admin_alerts',
];

function timingSafeMatch(input, secret) {
  if (!input || !secret) return false;
  const a = Buffer.from(String(input), 'utf8');
  const b = Buffer.from(String(secret), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function handler(event) {
  const adminPassword = process.env.ADMIN_PASSWORD;
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!adminPassword || !supabaseUrl || !serviceKey) {
    return { statusCode: 500, body: JSON.stringify({ error: 'Admin env vars not configured.' }) };
  }

  const provided = event.headers['x-admin-password'] || event.headers['X-Admin-Password'] || '';
  if (!timingSafeMatch(provided, adminPassword)) {
    return { statusCode: 401, body: JSON.stringify({ error: 'Invalid admin password.' }) };
  }

  const sbHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  };

  if (event.httpMethod === 'GET') {
    const results = await Promise.all(
      ALL_TABLES.map(async (t) => {
        const res = await fetch(`${supabaseUrl}/rest/v1/${t}?select=*&limit=250`, {
          headers: sbHeaders,
        });
        return [t, res.ok ? await res.json() : []];
      }),
    );
    return { statusCode: 200, body: JSON.stringify(Object.fromEntries(results)) };
  }

  if (event.httpMethod === 'POST') {
    const body = JSON.parse(event.body || '{}');

    if (body.action === 'verify_password') {
      return { statusCode: 200, body: JSON.stringify({ ok: true }) };
    }
    if (body.action === 'insert_tracking') {
      const res = await fetch(`${supabaseUrl}/rest/v1/order_tracking`, {
        method: 'POST',
        headers: { ...sbHeaders, Prefer: 'return=representation' },
        body: JSON.stringify({
          order_id: body.order_id,
          status: body.status,
          location_lat: body.location_lat,
          location_lng: body.location_lng,
          note: body.note || `Updated to ${body.status}`,
        }),
      });
      return { statusCode: res.ok ? 201 : 400, body: await res.text() };
    }
    if (body.action === 'update_order_status') {
      const res = await fetch(
        `${supabaseUrl}/rest/v1/orders?id=eq.${encodeURIComponent(String(body.order_id))}`,
        {
          method: 'PATCH',
          headers: { ...sbHeaders, Prefer: 'return=representation' },
          body: JSON.stringify({ delivery_status: body.status }),
        },
      );
      return { statusCode: res.ok ? 200 : 400, body: await res.text() };
    }
    if (body.action === 'create_product') {
      const res = await fetch(`${supabaseUrl}/rest/v1/products`, {
        method: 'POST',
        headers: { ...sbHeaders, Prefer: 'return=representation' },
        body: JSON.stringify(body.product),
      });
      return { statusCode: res.ok ? 201 : 400, body: await res.text() };
    }
    if (body.action === 'update_product') {
      const res = await fetch(
        `${supabaseUrl}/rest/v1/products?id=eq.${encodeURIComponent(String(body.id))}`,
        {
          method: 'PATCH',
          headers: { ...sbHeaders, Prefer: 'return=representation' },
          body: JSON.stringify(body.patch),
        },
      );
      return { statusCode: res.ok ? 200 : 400, body: await res.text() };
    }
    if (body.action === 'delete_product') {
      const res = await fetch(
        `${supabaseUrl}/rest/v1/products?id=eq.${encodeURIComponent(String(body.id))}`,
        { method: 'DELETE', headers: sbHeaders },
      );
      return { statusCode: res.ok ? 200 : 400, body: JSON.stringify({ deleted: res.ok }) };
    }
    if (body.action === 'delete_review') {
      const res = await fetch(
        `${supabaseUrl}/rest/v1/reviews?id=eq.${encodeURIComponent(String(body.id))}`,
        { method: 'DELETE', headers: sbHeaders },
      );
      return { statusCode: res.ok ? 200 : 400, body: JSON.stringify({ deleted: res.ok }) };
    }
    if (body.action === 'mark_alert_read') {
      const res = await fetch(
        `${supabaseUrl}/rest/v1/admin_alerts?id=eq.${encodeURIComponent(String(body.id))}`,
        {
          method: 'PATCH',
          headers: sbHeaders,
          body: JSON.stringify({ read: true }),
        },
      );
      return { statusCode: res.ok ? 200 : 400, body: JSON.stringify({ ok: res.ok }) };
    }
    if (body.action === 'mark_all_alerts_read') {
      const res = await fetch(`${supabaseUrl}/rest/v1/admin_alerts?read=eq.false`, {
        method: 'PATCH',
        headers: sbHeaders,
        body: JSON.stringify({ read: true }),
      });
      return { statusCode: res.ok ? 200 : 400, body: JSON.stringify({ ok: res.ok }) };
    }
  }

  return { statusCode: 405, body: JSON.stringify({ error: 'Method not allowed' }) };
}
