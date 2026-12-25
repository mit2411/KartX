import dns from 'node:dns';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

try {
  dns.setDefaultResultOrder('ipv4first');
} catch {
  // Ignore on runtimes that do not support changing DNS order
}

declare global {
  var _postgresPool: Pool | undefined;
  var _postgresUnavailable: boolean | undefined;
  var _postgresWarned: boolean | undefined;
}

export const isDbConfigured = Boolean(
  process.env['DATABASE_URL']?.trim() ||
    (process.env['SQL_HOST']?.trim() && process.env['SQL_DB_NAME']?.trim()),
);

export function isDbAvailable(): boolean {
  return isDbConfigured && !global._postgresUnavailable;
}

export function isDbConnectionError(err: unknown): boolean {
  let cur: unknown = err;
  for (let depth = 0; depth < 6 && cur; depth++) {
    if (typeof cur === 'object') {
      const e = cur as { code?: unknown; message?: unknown; cause?: unknown; errors?: unknown[] };
      const code = typeof e.code === 'string' ? e.code : '';
      const msg = typeof e.message === 'string' ? e.message : '';
      if (
        code === 'ECONNREFUSED' ||
        code === 'ENOTFOUND' ||
        code === 'ETIMEDOUT' ||
        code === 'EHOSTUNREACH' ||
        code === 'ENETUNREACH' ||
        code === 'EADDRNOTAVAIL' ||
        code === 'ECONNRESET' ||
        code === 'ECONNABORTED' ||
        code === 'EPIPE' ||
        code === 'EAI_AGAIN' ||
        code === '08001' ||
        code === '08006' ||
        code === '28P01' ||
        code === '3D000' ||
        code === 'SELF_SIGNED_CERT_IN_CHAIN' ||
        msg.includes('ECONNREFUSED') ||
        msg.includes('ENETUNREACH') ||
        msg.includes('EHOSTUNREACH') ||
        msg.includes('EADDRNOTAVAIL') ||
        msg.includes('ENOTFOUND') ||
        msg.includes('ETIMEDOUT') ||
        msg.includes('Connection terminated') ||
        msg.includes('Connection closed') ||
        msg.includes('timeout expired') ||
        msg.includes('self-signed certificate') ||
        msg.includes('SSL/TLS')
      ) {
        return true;
      }
      if (Array.isArray(e.errors) && e.errors.some((sub) => isDbConnectionError(sub))) {
        return true;
      }
      cur = e.cause;
    } else {
      break;
    }
  }
  return false;
}

export function markDbUnavailable(_err?: unknown): void {
  global._postgresUnavailable = true;
  if (!global._postgresWarned) {
    global._postgresWarned = true;
    console.log(
      '[Kartx] PostgreSQL unavailable — using built-in in-memory catalog store (9 categories, 45 products).',
    );
  }
}

export const createPool = () => {
  if (!global._postgresPool) {
    const connectionString = process.env['DATABASE_URL']?.trim();
    const isSupabaseUrl =
      Boolean(connectionString) &&
      (connectionString!.includes('supabase.co') || connectionString!.includes('supabase.com')) &&
      !connectionString!.includes('sslmode=disable');

    global._postgresPool = new Pool(
      connectionString
        ? {
            connectionString,
            max: 10,
            connectionTimeoutMillis: 4000,
            ...(isSupabaseUrl ? { ssl: { rejectUnauthorized: false } } : {}),
          }
        : {
            host: process.env['SQL_HOST'],
            user: process.env['SQL_USER'],
            password: process.env['SQL_PASSWORD'],
            database: process.env['SQL_DB_NAME'],
            max: 10,
            connectionTimeoutMillis: 4000,
          },
    );

    global._postgresPool.on('error', (err) => {
      if (isDbConnectionError(err)) {
        markDbUnavailable(err);
      } else {
        console.error('Unexpected error on idle SQL pool client:', err);
      }
    });
  }
  return global._postgresPool;
};

let dbInstance: ReturnType<typeof drizzle<typeof schema>>;
if (isDbConfigured) {
  dbInstance = drizzle(createPool(), { schema });
} else {
  console.warn(
    '[AI Studio] PostgreSQL is not configured (SQL_HOST/SQL_DB_NAME or DATABASE_URL unset) — using in-memory catalog store.',
  );
  const noOp = {
    findMany: async () => [],
    findFirst: async () => null,
    findUnique: async () => null,
    create: async (d: { data?: unknown }) => d?.data ?? {},
    update: async (d: { data?: unknown }) => d?.data ?? {},
    delete: async () => ({}),
  };
  dbInstance = new Proxy({} as ReturnType<typeof drizzle<typeof schema>>, {
    get: (_target, prop) =>
      prop === 'query'
        ? new Proxy({}, { get: () => noOp })
        : async () => [],
  });
}

export const db = dbInstance;
