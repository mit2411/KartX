import crypto from 'node:crypto';
import {
  cleanEnvValue,
  getSupabaseConfig,
  isValidSupabaseUrl,
  sealSupabaseSession,
} from './_shared.js';

const TOKEN_TTL_MS = 4 * 60 * 60 * 1000;
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function extractPasswordsFromDbUrl(rawUrl) {
  const results = new Set();
  const cleaned = cleanEnvValue(rawUrl);
  if (!cleaned) return [];

  const addCandidate = (value) => {
    const trimmed = String(value || '').trim();
    if (!trimmed) return;
    results.add(trimmed);
    try {
      const decoded = decodeURIComponent(trimmed).trim();
      if (decoded) results.add(decoded);
    } catch {
      // keep raw value
    }
  };

  try {
    const parsed = new URL(cleaned);
    if (parsed.password) addCandidate(parsed.password);
  } catch {
    // continue to regex extraction below
  }

  // Always run raw extraction so unencoded `#` or `@` inside passwords aren't truncated
  const m = cleaned.match(/^[a-zA-Z0-9+.-]+:\/\/[^:/@\s]+:(.+)@[^/@?\s]+(?:[/?]|$)/);
  if (m && m[1]) addCandidate(m[1]);

  return Array.from(results);
}

export function getAdminPasswordCandidates() {
  const candidates = new Set();
  const directKeys = [
    'ADMIN_PASSWORD',
    'SQL_PASSWORD',
    'SQL_ADMIN_PASSWORD',
    'POSTGRES_PASSWORD',
    'PGPASSWORD',
    'DB_PASSWORD',
    'SUPABASE_DB_PASSWORD',
    'SUPABASE_POSTGRES_PASSWORD',
  ];
  for (const key of directKeys) {
    const val = cleanEnvValue(process.env[key]);
    if (val) candidates.add(val);
  }
  const urlKeys = [
    'DATABASE_URL',
    'POSTGRES_URL',
    'POSTGRES_PRISMA_URL',
    'POSTGRES_URL_NON_POOLING',
    'DIRECT_URL',
    'SUPABASE_DB_URL',
  ];
  for (const key of urlKeys) {
    const raw = process.env[key];
    if (raw) {
      for (const pw of extractPasswordsFromDbUrl(raw)) {
        if (pw) candidates.add(pw);
      }
    }
  }
  return Array.from(candidates);
}

export function getPostgresConnectionCandidates() {
  const urlKeys = [
    'POSTGRES_URL_NON_POOLING',
    'DIRECT_URL',
    'DATABASE_URL',
    'POSTGRES_URL',
    'POSTGRES_PRISMA_URL',
    'SUPABASE_DB_URL',
  ];
  for (const key of urlKeys) {
    const raw = cleanEnvValue(process.env[key]);
    if (raw) return raw;
  }
  return '';
}

export async function verifyDirectPostgresPassword(password, customConnectionString = '') {
  const candidate = String(password || '');
  if (!candidate) return false;
  const rawConn = cleanEnvValue(customConnectionString) || getPostgresConnectionCandidates();
  let host = cleanEnvValue(process.env.POSTGRES_HOST) || cleanEnvValue(process.env.SQL_HOST);
  let port = Number(process.env.POSTGRES_PORT || process.env.SQL_PORT || 5432);
  let user = cleanEnvValue(process.env.POSTGRES_USER) || cleanEnvValue(process.env.SQL_USER) || 'postgres';
  let database = cleanEnvValue(process.env.POSTGRES_DATABASE) || cleanEnvValue(process.env.SQL_DB_NAME) || 'postgres';

  if (rawConn) {
    try {
      const u = new URL(rawConn);
      if (u.hostname) host = u.hostname;
      if (u.port) port = Number(u.port) || 5432;
      if (u.username) user = decodeURIComponent(u.username);
      if (u.pathname && u.pathname.length > 1) {
        database = decodeURIComponent(u.pathname.slice(1));
      }
    } catch {
      // fallback to env host
    }
  } else {
    const sbUrl =
      cleanEnvValue(process.env.SUPABASE_URL) ||
      cleanEnvValue(process.env.VITE_SUPABASE_URL) ||
      cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL);
    if (isValidSupabaseUrl(sbUrl)) {
      const ref = new URL(sbUrl).hostname.split('.')[0];
      if (ref) {
        host = `db.${ref}.supabase.co`;
        port = 5432;
        user = 'postgres';
        database = 'postgres';
      }
    }
  }

  if (!host) return false;
  try {
    const { Pool } = await import('pg');
    const isSupabaseHost = host.includes('supabase.co') || host.includes('supabase.com') || host.includes('pooler.supabase');
    const pool = new Pool({
      host,
      port,
      user,
      password: candidate,
      database,
      max: 1,
      connectionTimeoutMillis: 3000,
      ...(isSupabaseHost ? { ssl: { rejectUnauthorized: false } } : {}),
    });
    try {
      await pool.query('SELECT 1');
      return true;
    } finally {
      await pool.end().catch(() => {});
    }
  } catch {
    return false;
  }
}

function getSigningSecret() {
  const fromEnv =
    cleanEnvValue(process.env.ADMIN_SESSION_SECRET) ||
    cleanEnvValue(process.env.ADMIN_PASSWORD) ||
    cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY) ||
    getAdminPasswordCandidates()[0];
  return fromEnv ? crypto.createHash('sha256').update(`kartx-admin:${fromEnv}`).digest('hex') : EPHEMERAL_SECRET;
}

export function timingSafeEqualsStr(a, b) {
  const bufA = Buffer.from(String(a ?? ''), 'utf8');
  const bufB = Buffer.from(String(b ?? ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function issueAdminToken(supabaseOverride = null) {
  const exp = Date.now() + TOKEN_TTL_MS;
  const nonce = crypto.randomBytes(12).toString('hex');
  if (supabaseOverride?.url && supabaseOverride?.key && isValidSupabaseUrl(supabaseOverride.url)) {
    const sealed = sealSupabaseSession({
      url: String(supabaseOverride.url).replace(/\/+$/, ''),
      key: String(supabaseOverride.key).trim(),
    });
    const payload = `${exp}.${nonce}.${sealed}`;
    const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
    return `${payload}.${sig}`;
  }
  const payload = `${exp}.${nonce}`;
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function isValidAdminToken(req) {
  const raw = String(req?.headers?.['x-admin-token'] || '');
  if (!raw || !raw.includes('.')) return false;
  const parts = raw.split('.');
  if (parts.length !== 3 && parts.length !== 4) return false;
  const expStr = parts[0];
  const nonce = parts[1];
  const sig = parts[parts.length - 1];
  const payload = parts.length === 4 ? `${expStr}.${nonce}.${parts[2]}` : `${expStr}.${nonce}`;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Date.now() || !nonce || !sig) return false;
  const expected = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
  return timingSafeEqualsStr(sig, expected);
}

export async function supabaseRest(tablePath, init = {}, req = null) {
  const sb = getSupabaseConfig(req);
  if (!sb) {
    return {
      ok: false,
      status: 503,
      data: null,
      error:
        'Supabase is not configured yet. Connect your Supabase URL & Service Role Key or add them in Vercel Environment Variables.',
    };
  }
  const headers = {
    ...sb.headers,
    ...(init.headers || {}),
  };
  try {
    const res = await fetch(`${sb.url}/rest/v1/${tablePath}`, {
      ...init,
      headers,
    });
    const text = await res.text();
    let parsed = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = text || null;
    }
    if (!res.ok) {
      const message =
        (parsed && typeof parsed === 'object' && (parsed.message || parsed.error || parsed.hint || parsed.details)) ||
        `Supabase request failed (HTTP ${res.status}).`;
      return { ok: false, status: res.status, data: null, error: String(message) };
    }
    return { ok: true, status: res.status, data: parsed, error: null };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      data: null,
      error: err instanceof Error ? err.message : 'Unable to reach Supabase.',
    };
  }
}

export async function fetchSupabaseTable(table, query = 'select=*&limit=500', req = null) {
  const res = await supabaseRest(`${table}?${query}`, {}, req);
  if (!res.ok || !Array.isArray(res.data)) {
    return { rows: [], ok: res.ok, error: res.error };
  }
  return { rows: res.data, ok: true, error: null };
}

export function sanitizeIdSegment(raw) {
  const clean = String(raw ?? '').trim();
  if (!clean || clean.length > 128) return '';
  if (!/^[a-zA-Z0-9_-]+$/.test(clean)) return '';
  return clean;
}

export function safeExternalImageUrl(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return 'svg:laptop-stand';
  if (s.startsWith('svg:') || s.startsWith('/assets/') || s.startsWith('/src/assets/')) return s;
  if (/^https:\/\//i.test(s) || /^http:\/\//i.test(s)) return s.slice(0, 1000);
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(s) && s.length < 400_000) return s;
  return 'svg:laptop-stand';
}
