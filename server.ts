import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { GoogleGenAI } from '@google/genai';
import Razorpay from 'razorpay';
import { z } from 'zod';
import {
  addReview,
  adminCreateProduct,
  adminDeleteProduct,
  adminDeleteResellListing,
  adminSetResellPublished,
  adminUpdateProduct,
  answerProductQuestion,
  appendTrackingEvent,
  askProductQuestion,
  cleanupOldNotifications,
  completeSupportCall,
  createAddress,
  createAdminAlert,
  createHelpTicket,
  createNotification,
  createPendingOrder,
  deleteAddress,
  deleteReview,
  ensureCatalogSeeded,
  getAdminAnalytics,
  getCallRecordingById,
  getCartForUser,
  getOrderForUserById,
  getProductById,
  getSitePageBySlug,
  getStoredAdminPasswordHash,
  getTrackingByTrackingId,
  getUserByUid,
  getWishlistForUser,
  isPaymentRefUsed,
  listActiveCoupons,
  listAddressesForUser,
  listCallRecordingsForUser,
  listCategories,
  listHelpTicketsForUser,
  listNotificationsForUser,
  listOrdersForUser,
  createOrUpdateResellListing,
  deleteResellListing,
  getResellListingByCode,
  getResellShopByHandle,
  getResellShopByUid,
  listProducts,
  listProductsPaged,
  listPublishedResellListings,
  listResellListings,
  listResellShops,
  recordResellPurchaseById,
  recordResellSale,
  setResellListingPublished,
  upsertResellShop,
  listQuestionsForProduct,
  listRecentReviews,
  listReviewsForProduct,
  listReviewsForUser,
  listSitePages,
  markAdminAlertRead,
  markAllAdminAlertsRead,
  markAllNotificationsRead,
  markNotificationRead,
  markOrderPaidAtomic,
  notifyOrderConfirmed,
  removeCartItem,
  saveCallRecording,
  saveContactMessage,
  savePushSubscription,
  setCartItemQuantity,
  setStoredAdminPasswordHash,
  subscribeStockAlert,
  toggleWishlistItem,
  updateAddress,
  updatePendingOrderStatus,
  updateReview,
  updateUserProfile,
  upsertSitePage,
  upsertUserProfile,
  validateCouponCode,
} from './src/db/repository.ts';
import { DELIVERY_STEPS } from './src/db/seed-data.ts';
import { STORE_BRANCHES, findNearestBranch } from './src/lib/branches.ts';
import { getActiveFestivalSale, getUpcomingFestivals } from './src/lib/festivals.ts';
import {
  DEFAULT_GIFT_WRAP_FEE,
  DELIVERY_FEE_UNDER_THRESHOLD,
  FREE_DELIVERY_THRESHOLD,
  GST_RATE,
  PLATFORM_FEE,
  calculateOrderPricing,
} from './src/lib/pricing.ts';
import { buildSmartCatalogReply } from './src/lib/smart-chat.ts';
import {
  subscribeAdminAlertStream,
  subscribeOrderStream,
  subscribeProductReviewStream,
  subscribeUserStream,
} from './src/lib/realtime.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env['PORT'] || 3000);
const isProduction = process.env['NODE_ENV'] === 'production';

// Ephemeral HMAC key used only when Razorpay env secrets are not yet configured.
const demoHmacSecret = crypto.randomBytes(32).toString('hex');

const GIFT_WRAP_FEE = DEFAULT_GIFT_WRAP_FEE;
const STORE_UPI_ID = 'mitpatel24112007@okhdfcbank';
const STORE_UPI_NAME = 'Kartx';

function buildUpiUri(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  orderRef: string;
  note: string;
}): string {
  const qs = new URLSearchParams({
    pa: params.upiId,
    pn: params.payeeName,
    am: params.amount.toFixed(2),
    cu: 'INR',
    tr: params.orderRef,
    tn: params.note,
  });
  return `upi://pay?${qs.toString().replace(/\+/g, '%20')}`;
}

function cleanEnvSecret(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim().replace(/^['"]|['"]$/g, '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'none' || lower === 'n/a' || lower === 'unset' || lower === 'no key selected') {
    return '';
  }
  return trimmed;
}

let cachedGeminiKey = '';
let cachedGeminiAi: GoogleGenAI | null = null;
let cachedAudioAi: GoogleGenAI | null = null;

function getGeminiClients(apiKey: string): { ai: GoogleGenAI; audioAi: GoogleGenAI } {
  if (!cachedGeminiAi || !cachedAudioAi || cachedGeminiKey !== apiKey) {
    cachedGeminiKey = apiKey;
    cachedGeminiAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
    // Audio transcription and TTS require v1beta (SDK 3.0+ defaults to v1).
    cachedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
  }
  return { ai: cachedGeminiAi, audioAi: cachedAudioAi };
}

function getRazorpayCredentials() {
  const keyId =
    cleanEnvSecret(process.env['RAZORPAY_KEY_ID']) ||
    cleanEnvSecret(process.env['VITE_RAZORPAY_KEY_ID']);
  const keySecret = cleanEnvSecret(process.env['RAZORPAY_KEY_SECRET']);
  if (keyId && keySecret) return { keyId, keySecret };
  return null;
}

function createHmacSignature(orderId: string, paymentId: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

function verifyHmacSignature(
  orderId: string,
  paymentId: string,
  providedSignature: string,
  secret: string,
): boolean {
  const expected = createHmacSignature(orderId, paymentId, secret);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(providedSignature, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function parsePositiveId(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const num = Number(raw);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

// In-memory admin passcode claim & short-lived session tokens (never persisted client-side)
let claimedAdminHash: { salt: string; hashHex: string } | null = null;
const adminSessions = new Map<string, number>(); // token -> expiresAtMs
const ADMIN_SESSION_TTL_MS = 4 * 60 * 60 * 1000;

function extractPasswordsFromDbUrl(rawUrl: string): string[] {
  const results = new Set<string>();
  const cleaned = cleanEnvSecret(rawUrl);
  if (!cleaned) return [];

  const addCandidate = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    results.add(trimmed);
    try {
      const decoded = decodeURIComponent(trimmed).trim();
      if (decoded) results.add(decoded);
    } catch {
      // keep raw value when not valid percent-encoding
    }
  };

  try {
    const parsed = new URL(cleaned);
    if (parsed.password) addCandidate(parsed.password);
  } catch {
    // continue to regex extraction below
  }

  // Always run raw extraction as well so unencoded `#` or `@` inside passwords
  // aren't silently truncated into URL hash/host segments.
  const m = cleaned.match(/^[a-zA-Z0-9+.-]+:\/\/[^:/@\s]+:(.+)@[^/@?\s]+(?:[/?]|$)/);
  if (m && m[1]) addCandidate(m[1]);

  return Array.from(results);
}

function getEnvAdminPassword(): string | null {
  const pw = cleanEnvSecret(process.env['ADMIN_PASSWORD']);
  return pw || null;
}

function getEnvDatabasePasswords(): string[] {
  const out = new Set<string>();
  const directKeys = [
    'SQL_PASSWORD',
    'SQL_ADMIN_PASSWORD',
    'POSTGRES_PASSWORD',
    'PGPASSWORD',
    'DB_PASSWORD',
    'SUPABASE_DB_PASSWORD',
    'SUPABASE_POSTGRES_PASSWORD',
  ];
  for (const key of directKeys) {
    const val = cleanEnvSecret(process.env[key]);
    if (val) out.add(val);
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
        const clean = pw.trim();
        if (clean) out.add(clean);
      }
    }
  }
  return Array.from(out);
}

function getEnvDatabasePassword(): string | null {
  return getEnvDatabasePasswords()[0] ?? null;
}

function hasEnvSupabaseConfig(): boolean {
  const url =
    cleanEnvSecret(process.env['SUPABASE_URL']) ||
    cleanEnvSecret(process.env['VITE_SUPABASE_URL']) ||
    cleanEnvSecret(process.env['NEXT_PUBLIC_SUPABASE_URL']);
  const key =
    cleanEnvSecret(process.env['SUPABASE_SERVICE_ROLE_KEY']) ||
    cleanEnvSecret(process.env['SUPABASE_SECRET_KEY']);
  return Boolean(url && key);
}

function hasCustomSupabaseToken(req: Request): boolean {
  const raw = req.headers['x-admin-token'];
  if (typeof raw !== 'string') return false;
  return raw.trim().split('.').length === 4;
}

async function verifyDirectPostgresPassword(password: string): Promise<boolean> {
  if (!password) return false;
  const connKeys = [
    'POSTGRES_URL_NON_POOLING',
    'DIRECT_URL',
    'DATABASE_URL',
    'POSTGRES_URL',
    'POSTGRES_PRISMA_URL',
    'SUPABASE_DB_URL',
  ];
  let rawConn = '';
  for (const k of connKeys) {
    const v = cleanEnvSecret(process.env[k]);
    if (v) {
      rawConn = v;
      break;
    }
  }
  let host = cleanEnvSecret(process.env['POSTGRES_HOST']) || cleanEnvSecret(process.env['SQL_HOST']);
  let port = Number(process.env['POSTGRES_PORT'] || process.env['SQL_PORT'] || 5432);
  let user = cleanEnvSecret(process.env['POSTGRES_USER']) || cleanEnvSecret(process.env['SQL_USER']) || 'postgres';
  let database =
    cleanEnvSecret(process.env['POSTGRES_DATABASE']) ||
    cleanEnvSecret(process.env['SQL_DB_NAME']) ||
    'postgres';

  if (rawConn) {
    try {
      const u = new URL(rawConn);
      if (u.hostname) host = u.hostname;
      if (u.port) port = Number(u.port) || 5432;
      if (u.username) user = decodeURIComponent(u.username);
      if (u.pathname && u.pathname.length > 1) database = decodeURIComponent(u.pathname.slice(1));
    } catch {
      // keep env fallbacks
    }
  } else {
    const sbUrl =
      cleanEnvSecret(process.env['SUPABASE_URL']) ||
      cleanEnvSecret(process.env['VITE_SUPABASE_URL']) ||
      cleanEnvSecret(process.env['NEXT_PUBLIC_SUPABASE_URL']);
    if (sbUrl) {
      try {
        const ref = new URL(sbUrl).hostname.split('.')[0];
        if (ref) {
          host = `db.${ref}.supabase.co`;
          port = 5432;
          user = 'postgres';
          database = 'postgres';
        }
      } catch {
        // ignore invalid url
      }
    }
  }

  if (!host) return false;
  try {
    const { Pool } = await import('pg');
    const isSupabaseHost =
      host.includes('supabase.co') || host.includes('supabase.com') || host.includes('pooler.supabase');
    const pool = new Pool({
      host,
      port,
      user,
      password,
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

function hashPasscode(passcode: string, saltHex?: string): { salt: string; hashHex: string } {
  const salt = saltHex ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return { salt, hashHex: derived };
}

function timingSafeEqualsStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function issueAdminToken(): string {
  const token = crypto.randomBytes(32).toString('hex');
  adminSessions.set(token, Date.now() + ADMIN_SESSION_TTL_MS);
  return token;
}

function isValidAdminToken(req: Request): boolean {
  const raw = req.headers['x-admin-token'];
  if (typeof raw !== 'string' || raw.length < 32) return false;
  const exp = adminSessions.get(raw);
  if (!exp || exp < Date.now()) {
    adminSessions.delete(raw);
    return false;
  }
  return true;
}

const requireAdminAccess = async (req: AuthRequest, res: Response, next: NextFunction) => {
  if (isValidAdminToken(req)) {
    next();
    return;
  }
  if (hasCustomSupabaseToken(req)) {
    try {
      const sbAdmin = (await import('./api/_admin.js')) as {
        isValidAdminToken: (r: Request) => boolean;
      };
      if (sbAdmin.isValidAdminToken(req)) {
        next();
        return;
      }
    } catch {
      // fall through to 401
    }
  }
  res.status(401).json({ error: 'Database portal is locked. Enter the database password to continue.' });
};

// Safe avatar validator: allows https/http URLs or compressed JPEG/PNG/WebP base64 data URLs
const avatarUrlSchema = z
  .string()
  .trim()
  .max(400_000, 'Profile photo is too large (max ~300 KB after compression).')
  .refine(
    (val) => {
      if (!val) return true;
      if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(val)) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'Provide a valid image URL or uploaded photo (JPG, PNG, WebP).' },
  )
  .optional()
  .nullable();

// Validation schemas
const syncProfileSchema = z.object({
  displayName: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().max(24).optional().nullable(),
  email: z.string().trim().email().max(160).optional().nullable(),
  avatarUrl: avatarUrlSchema,
  address: z.string().trim().max(400).optional().nullable(),
  referredByCode: z.string().trim().max(40).optional().nullable(),
});

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().max(24).optional().nullable(),
  avatarUrl: avatarUrlSchema,
  address: z.string().trim().max(400).optional().nullable(),
});

const cartAddSchema = z.object({
  productId: z.number().int().positive(),
  quantity: z.number().int().min(1).max(50).default(1),
});

const cartSetSchema = z.object({
  quantity: z.number().int().min(0).max(50),
});

const addressSchema = z.object({
  label: z.string().trim().min(1).max(40).default('Home'),
  fullName: z.string().trim().min(2).max(120),
  line1: z.string().trim().min(5).max(240),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit PIN code'),
  phone: z.string().trim().regex(/^[+\d][\d\s-]{8,18}$/, 'Enter a valid phone number'),
  lat: z.number().min(-90).max(90).optional().nullable(),
  lng: z.number().min(-180).max(180).optional().nullable(),
  isDefault: z.boolean().optional(),
});

const shippingAddressSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().regex(/^[+\d][\d\s-]{8,18}$/),
  street: z.string().trim().min(5).max(240),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pincode: z.string().trim().regex(/^\d{6}$/),
  gstin: z.string().trim().max(15).optional().nullable(),
  lat: z.number().min(-90).max(90).optional().nullable(),
  lng: z.number().min(-180).max(180).optional().nullable(),
});

const createOrderSchema = z.object({
  shippingAddress: shippingAddressSchema,
  couponCode: z.string().trim().max(40).optional().nullable(),
  giftWrap: z.boolean().optional().default(false),
  giftMessage: z.string().trim().max(240).optional().nullable(),
  deliverySlot: z.string().trim().max(80).optional().nullable(),
  loyaltyPointsToRedeem: z.number().int().min(0).max(5000).optional().default(0),
});

const verifyPaymentSchema = z.object({
  orderId: z.number().int().positive(),
  razorpayOrderId: z.string().trim().min(1).max(120),
  razorpayPaymentId: z.string().trim().min(1).max(120),
  razorpaySignature: z.string().trim().min(1).max(256),
});

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(5).max(1000),
});

const questionSchema = z.object({
  question: z.string().trim().min(5).max(500),
});

const stockAlertSchema = z.object({
  email: z.string().trim().email().max(160),
});

const contactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(10).max(2000),
});

const trackingStepSchema = z.object({
  status: z.enum(DELIVERY_STEPS),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  note: z.string().trim().min(1).max(300),
});

const adminProductCreateSchema = z.object({
  name: z.string().trim().min(2).max(140),
  description: z.string().trim().min(10).max(1500),
  price: z.number().int().min(1).max(1000000),
  originalPrice: z.number().int().min(1).max(1000000).optional().nullable(),
  imageUrl: z.string().trim().max(500).default('svg:laptop-stand'),
  stock: z.number().int().min(0).max(100000),
  category: z.string().trim().min(2).max(60),
  specs: z.string().trim().max(400).optional(),
  isFeatured: z.boolean().optional(),
});

const adminProductUpdateSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  price: z.number().int().min(1).max(1000000).optional(),
  originalPrice: z.number().int().min(1).max(1000000).optional().nullable(),
  imageUrl: z.string().trim().min(1).max(500).optional(),
  stock: z.number().int().min(0).max(100000).optional(),
  category: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().min(5).max(1500).optional(),
  specs: z.string().trim().max(400).optional(),
});

const adminUnlockAttempts = new Map<string, { count: number; lockedUntil: number }>();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '6mb' }));

// Rate limiting on auth, payment, and contact endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 80,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication requests. Please wait a few minutes.' },
});

const paymentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many payment attempts. Please try again shortly.' },
});

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many messages submitted. Please wait before sending another.' },
});

// Public config
app.get('/api/config/payments', (_req: Request, res: Response) => {
  res.json({
    razorpayConfigured: Boolean(getRazorpayCredentials()),
    upiConfigured: true,
    upiId: STORE_UPI_ID,
    currency: 'INR',
    giftWrapFee: GIFT_WRAP_FEE,
    freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD,
    deliveryFeeBelowThreshold: DELIVERY_FEE_UNDER_THRESHOLD,
    platformFee: PLATFORM_FEE,
    gstRate: GST_RATE,
    gstMode: 'realistic_per_product',
    gstSlabs: [0, 5, 12, 18, 28],
  });
});

// Categories & Products
app.get('/api/categories', async (_req: Request, res: Response) => {
  try {
    const rows = await listCategories();
    res.json({ categories: rows });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load categories.' });
  }
});

app.get('/api/products', async (req: Request, res: Response) => {
  try {
    const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
    const category = typeof req.query['category'] === 'string' ? req.query['category'] : undefined;
    const sort = typeof req.query['sort'] === 'string' ? req.query['sort'] : undefined;
    const minPrice = req.query['minPrice'] ? Number(req.query['minPrice']) : undefined;
    const maxPrice = req.query['maxPrice'] ? Number(req.query['maxPrice']) : undefined;
    const minRating = req.query['minRating'] ? Number(req.query['minRating']) : undefined;
    const inStockOnly = req.query['inStock'] === 'true';
    const pageRaw = req.query['page'] ? Number(req.query['page']) : 1;
    const limitRaw = req.query['limit'] ? Number(req.query['limit']) : 60;

    const result = await listProductsPaged({
      search,
      category,
      sort,
      minPrice: Number.isFinite(minPrice) ? minPrice : undefined,
      maxPrice: Number.isFinite(maxPrice) ? maxPrice : undefined,
      minRating: Number.isFinite(minRating) ? minRating : undefined,
      inStockOnly,
      page: Number.isFinite(pageRaw) ? pageRaw : 1,
      limit: Number.isFinite(limitRaw) ? limitRaw : 60,
    });
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load products.' });
  }
});

app.get('/api/products/:id', async (req: Request, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  try {
    const product = await getProductById(id);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ product });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load product.' });
  }
});

// Reviews & Q&A
app.get('/api/reviews', async (_req: Request, res: Response) => {
  try {
    const rows = await listRecentReviews();
    res.json({ reviews: rows });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load reviews.' });
  }
});

app.get('/api/products/:id/reviews', async (req: Request, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  try {
    const rows = await listReviewsForProduct(id);
    res.json({ reviews: rows });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load reviews.' });
  }
});

app.get('/api/stream/reviews/:productId', (req: Request, res: Response) => {
  const id = parsePositiveId(req.params['productId']);
  if (!id) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write('event: connected\ndata: {"ok":true}\n\n');
  const unsubscribe = subscribeProductReviewStream(id, res);
  const keepAlive = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => {
    clearInterval(keepAlive);
    unsubscribe();
  });
});

app.post('/api/products/:id/reviews', contactLimiter, requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  const parsed = reviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid review.' });
    return;
  }
  try {
    const decoded = req.user!;
    const dbUser = await upsertUserProfile({
      uid: decoded.uid,
      email: decoded.email ?? '',
      phone: decoded.phone_number ?? null,
      displayName: decoded.name ?? null,
      avatarUrl: decoded.picture ?? null,
    });
    const result = await addReview({
      productId: id,
      userUid: decoded.uid,
      userName: dbUser.displayName || decoded.email?.split('@')[0] || 'Kartx Shopper',
      userAvatar: dbUser.avatarUrl ?? decoded.picture ?? null,
      rating: parsed.data.rating,
      comment: parsed.data.comment,
    });
    res.status(201).json(result);
  } catch (error) {
    if (error instanceof Error && error.message === 'DUPLICATE_REVIEW') {
      res.status(409).json({ error: 'You already reviewed this product. You can edit or delete your review below.' });
      return;
    }
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to post review.' });
  }
});

app.patch('/api/reviews/:id', contactLimiter, requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid review ID.' });
    return;
  }
  const parsed = reviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid review.' });
    return;
  }
  try {
    const result = await updateReview({
      reviewId: id,
      userUid: req.user!.uid,
      rating: parsed.data.rating,
      comment: parsed.data.comment,
    });
    if (!result) {
      res.status(404).json({ error: 'Review not found or not owned by you.' });
      return;
    }
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to update review.' });
  }
});

app.delete('/api/reviews/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid review ID.' });
    return;
  }
  try {
    const dbUser = await getUserByUid(req.user!.uid);
    const result = await deleteReview(id, req.user!.uid, dbUser?.role === 'admin');
    if (!result) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to delete review.' });
  }
});

app.get('/api/products/:id/questions', async (req: Request, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  try {
    const rows = await listQuestionsForProduct(id);
    res.json({ questions: rows });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load Q&A.' });
  }
});

app.post('/api/products/:id/questions', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  const parsed = questionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid question.' });
    return;
  }
  try {
    const decoded = req.user!;
    const dbUser = await upsertUserProfile({
      uid: decoded.uid,
      email: decoded.email ?? '',
      phone: decoded.phone_number ?? null,
      displayName: decoded.name ?? null,
    });
    const question = await askProductQuestion({
      productId: id,
      userUid: decoded.uid,
      userName: dbUser.displayName || decoded.email?.split('@')[0] || 'Kartly Shopper',
      question: parsed.data.question,
    });
    res.status(201).json({ question });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to ask question.' });
  }
});

app.post('/api/products/:id/stock-alert', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  const parsed = stockAlertSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  try {
    const decoded = req.user!;
    await upsertUserProfile({ uid: decoded.uid, email: decoded.email ?? parsed.data.email });
    const alert = await subscribeStockAlert(decoded.uid, id, parsed.data.email);
    res.status(201).json({ alert });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to subscribe.' });
  }
});

// Auto-active Indian festival calendar & store events
const AUTO_DEV_COUPONS = [
  { code: 'NEWYEAR25', discountPercent: 25, maxDiscount: 1500, minOrder: 799, description: 'New Year & Year-End Sale · 25% off above ₹799', active: true },
  { code: 'UTTARAYAN15', discountPercent: 15, maxDiscount: 900, minOrder: 499, description: 'Uttarayan Sale · 15% off above ₹499', active: true },
  { code: 'REPUBLIC20', discountPercent: 20, maxDiscount: 1200, minOrder: 799, description: 'Republic Day Sale · 20% off above ₹799', active: true },
  { code: 'HOLI20', discountPercent: 20, maxDiscount: 1200, minOrder: 699, description: 'Holi Color Fest Sale · 20% off above ₹699', active: true },
  { code: 'SUMMER15', discountPercent: 15, maxDiscount: 1000, minOrder: 599, description: 'Summer Cool Deals · 15% off above ₹599', active: true },
  { code: 'INDEPENDENCE20', discountPercent: 20, maxDiscount: 1500, minOrder: 799, description: 'Independence Day Sale · 20% off above ₹799', active: true },
  { code: 'RAKHI15', discountPercent: 15, maxDiscount: 900, minOrder: 499, description: 'Raksha Bandhan Sale · 15% off above ₹499', active: true },
  { code: 'NAVRATRI20', discountPercent: 20, maxDiscount: 1400, minOrder: 699, description: 'Navratri Grand Sale · 20% off above ₹699', active: true },
  { code: 'DIWALI25', discountPercent: 25, maxDiscount: 2000, minOrder: 799, description: 'Diwali Dhamaka Sale · 25% off above ₹799', active: true },
  { code: 'XMAS25', discountPercent: 25, maxDiscount: 1500, minOrder: 799, description: 'Christmas Joy Sale · 25% off above ₹799', active: true },
  { code: 'WEEKEND10', discountPercent: 10, maxDiscount: 600, minOrder: 399, description: 'Weekend Flash Sale · 10% off above ₹399', active: true },
  { code: 'SPIN5', discountPercent: 5, maxDiscount: 400, minOrder: 199, description: 'Lucky Spin Reward · 5% off above ₹199', active: true },
  { code: 'SPIN15', discountPercent: 15, maxDiscount: 750, minOrder: 499, description: 'Lucky Spin Jackpot · 15% off above ₹499', active: true },
];

app.get('/api/festivals', (_req: Request, res: Response) => {
  const now = new Date();
  res.json({
    activeSale: getActiveFestivalSale(now),
    upcomingFestivals: getUpcomingFestivals(now, 5),
    serverTime: now.toISOString(),
  });
});

app.post('/api/events', async (req: Request, res: Response) => {
  const schema = z.object({
    eventType: z.string().trim().min(1).max(40).optional(),
    summary: z.string().trim().min(1).max(220),
    referenceId: z.string().trim().max(60).optional(),
  });
  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid event payload.' });
    return;
  }
  const cleanType = (parsed.data.eventType || 'activity').replace(/[^a-z0-9_:-]/gi, '_').slice(0, 32);
  const cleanSummary = parsed.data.summary.replace(/<[^>]*>/g, '').slice(0, 220);
  const refNum = Number(parsed.data.referenceId);
  await createAdminAlert({
    type: 'order',
    referenceId: Number.isFinite(refNum) && refNum > 0 ? Math.floor(refNum) : 0,
    message: `[${cleanType}] ${cleanSummary}`,
  }).catch(() => null);
  res.status(201).json({ ok: true });
});

// Coupons (merges DB coupons + active festival & spin codes)
app.get('/api/coupons', async (_req: Request, res: Response) => {
  try {
    const activeSale = getActiveFestivalSale(new Date());
    const dbRows = await listActiveCoupons();
    const map = new Map<string, Record<string, unknown>>();
    if (activeSale) {
      map.set(activeSale.code, {
        code: activeSale.code,
        discountPercent: activeSale.discountPercent,
        maxDiscount: activeSale.maxDiscount,
        minOrder: activeSale.minOrder,
        description: `${activeSale.name} (LIVE NOW) · ${activeSale.discountPercent}% off above ₹${activeSale.minOrder}`,
        active: true,
      });
    }
    for (const row of dbRows) {
      map.set(String(row.code).toUpperCase(), row as unknown as Record<string, unknown>);
    }
    for (const row of AUTO_DEV_COUPONS) {
      if (!map.has(row.code)) map.set(row.code, row);
    }
    res.json({ coupons: Array.from(map.values()) });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load coupons.' });
  }
});

app.post('/api/coupons/validate', async (req: Request, res: Response) => {
  const schema = z.object({
    code: z.string().trim().min(1).max(40),
    subtotal: z.number().min(0),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ valid: false, error: 'Enter a valid coupon code.' });
    return;
  }
  const result = await validateCouponCode(parsed.data.code, parsed.data.subtotal);
  if (result.valid) {
    res.json(result);
    return;
  }
  const autoMatch = AUTO_DEV_COUPONS.find((c) => c.code === parsed.data.code.trim().toUpperCase());
  if (!autoMatch) {
    res.status(400).json(result);
    return;
  }
  if (parsed.data.subtotal < autoMatch.minOrder) {
    res.status(400).json({
      valid: false,
      error: `Minimum order value of ₹${autoMatch.minOrder.toLocaleString('en-IN')} required for ${autoMatch.code}.`,
    });
    return;
  }
  const discountAmount = Math.min(
    autoMatch.maxDiscount,
    Math.round((parsed.data.subtotal * autoMatch.discountPercent) / 100),
  );
  res.json({ valid: true, coupon: autoMatch, discountAmount });
});

// Contact form
app.post('/api/contact', contactLimiter, async (req: Request, res: Response) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Please fill all fields.' });
    return;
  }
  try {
    const saved = await saveContactMessage(parsed.data);
    res.status(201).json({ message: saved });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to send message.' });
  }
});

// Auth profile sync (persists ALL signup/login fields to PostgreSQL)
app.post('/api/auth/sync', authLimiter, requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = syncProfileSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile details.' });
    return;
  }
  try {
    const decoded = req.user!;
    const user = await upsertUserProfile({
      uid: decoded.uid,
      email: parsed.data.email ?? decoded.email ?? '',
      phone: parsed.data.phone ?? decoded.phone_number ?? null,
      displayName: parsed.data.displayName ?? decoded.name ?? null,
      avatarUrl: parsed.data.avatarUrl ?? decoded.picture ?? null,
      address: parsed.data.address ?? null,
      referredByCode: parsed.data.referredByCode ?? null,
    });
    res.json({ user });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to sync profile.' });
  }
});

app.get('/api/auth/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const decoded = req.user!;
    const user = await upsertUserProfile({
      uid: decoded.uid,
      email: decoded.email ?? '',
      phone: decoded.phone_number ?? null,
      displayName: decoded.name ?? null,
      avatarUrl: decoded.picture ?? null,
    });
    res.json({ user });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load profile.' });
  }
});

app.patch('/api/auth/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile fields.' });
    return;
  }
  try {
    const decoded = req.user!;
    await upsertUserProfile({
      uid: decoded.uid,
      email: decoded.email ?? '',
      phone: decoded.phone_number ?? null,
      displayName: decoded.name ?? null,
    });
    const updated = await updateUserProfile(decoded.uid, parsed.data);
    res.json({ user: updated });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to update profile.' });
  }
});

app.get('/api/account/portal', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const decoded = req.user!;
    const user = await upsertUserProfile({
      uid: decoded.uid,
      email: decoded.email ?? '',
      phone: decoded.phone_number ?? null,
      displayName: decoded.name ?? null,
      avatarUrl: decoded.picture ?? null,
    });
    const [
      ordersList,
      cartList,
      wishlistRows,
      addressesList,
      reviewsList,
      ticketsList,
      callsList,
      notificationsList,
      resellList,
      resellShopRow,
    ] = await Promise.all([
      listOrdersForUser(decoded.uid),
      getCartForUser(decoded.uid),
      getWishlistForUser(decoded.uid),
      listAddressesForUser(decoded.uid),
      listReviewsForUser(decoded.uid),
      listHelpTicketsForUser(decoded.uid),
      listCallRecordingsForUser(decoded.uid),
      listNotificationsForUser(decoded.uid),
      listResellListings(decoded.uid),
      getResellShopByUid(decoded.uid),
    ]);

    const totalSpent = ordersList
      .filter((o) => o.paymentStatus === 'paid')
      .reduce((s, o) => s + (Number(o.totalAmount) || 0), 0);
    const totalResellProfit = resellList.reduce(
      (s, l) => s + (Number(l.totalEarned) || 0),
      0,
    );

    res.json({
      user,
      resellShop: resellShopRow
        ? {
            handle: resellShopRow.handle,
            shopName: resellShopRow.shopName,
            tagline: resellShopRow.tagline,
            city: resellShopRow.city,
            whatsapp: resellShopRow.whatsapp,
            bannerColor: resellShopRow.bannerColor,
          }
        : null,
      firebaseMeta: {
        uid: decoded.uid,
        email: decoded.email ?? user?.email ?? '',
        displayName: decoded.name ?? user?.displayName ?? '',
        photoUrl: decoded.picture ?? user?.avatarUrl ?? '',
        emailVerified: Boolean(decoded.email_verified),
        provider: decoded.firebase?.sign_in_provider ?? 'password',
      },
      stats: {
        ordersCount: ordersList.length,
        paidOrdersCount: ordersList.filter((o) => o.paymentStatus === 'paid').length,
        totalSpent,
        cartItemsCount: cartList.reduce((s, i) => s + i.quantity, 0),
        wishlistCount: wishlistRows.length,
        addressesCount: addressesList.length,
        reviewsCount: reviewsList.length,
        ticketsCount: ticketsList.length,
        callsCount: callsList.length,
        unreadNotifications: notificationsList.filter((n) => !n.read).length,
        resellCount: resellList.length,
        totalResellProfit,
        loyaltyPoints: user?.loyaltyPoints ?? 0,
      },
      orders: ordersList,
      cart: cartList,
      wishlist: wishlistRows,
      addresses: addressesList,
      reviews: reviewsList,
      tickets: ticketsList,
      calls: callsList,
      notifications: notificationsList,
      resellListings: resellList.map((row) => toPublicResellListing(row, decoded.uid)),
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load Firebase user portal.' });
  }
});

// Cart
app.get('/api/cart', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const decoded = req.user!;
    await upsertUserProfile({ uid: decoded.uid, email: decoded.email ?? '' });
    const items = await getCartForUser(decoded.uid);
    const totalAmount = items.reduce((s, i) => s + i.price * i.quantity, 0);
    const totalCount = items.reduce((s, i) => s + i.quantity, 0);
    res.json({ items, totalAmount, totalCount });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load cart.' });
  }
});

app.post('/api/cart', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = cartAddSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid cart item.' });
    return;
  }
  try {
    const decoded = req.user!;
    await upsertUserProfile({ uid: decoded.uid, email: decoded.email ?? '' });
    const items = await setCartItemQuantity({
      userUid: decoded.uid,
      productId: parsed.data.productId,
      quantity: parsed.data.quantity,
      mode: 'increment',
    });
    res.json({
      items,
      totalAmount: items.reduce((s, i) => s + i.price * i.quantity, 0),
      totalCount: items.reduce((s, i) => s + i.quantity, 0),
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'PRODUCT_NOT_FOUND') {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      if (error.message === 'OUT_OF_STOCK') {
        res.status(409).json({ error: 'This item is currently out of stock.' });
        return;
      }
      if (error.message.startsWith('INSUFFICIENT_STOCK:')) {
        res.status(409).json({ error: `Only ${error.message.split(':')[1]} units available.` });
        return;
      }
    }
    res.status(500).json({ error: 'Unable to update cart.' });
  }
});

app.put('/api/cart/:productId', requireAuth, async (req: AuthRequest, res: Response) => {
  const productId = parsePositiveId(req.params['productId']);
  if (!productId) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  const parsed = cartSetSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid quantity.' });
    return;
  }
  try {
    const items = await setCartItemQuantity({
      userUid: req.user!.uid,
      productId,
      quantity: parsed.data.quantity,
      mode: 'set',
    });
    res.json({
      items,
      totalAmount: items.reduce((s, i) => s + i.price * i.quantity, 0),
      totalCount: items.reduce((s, i) => s + i.quantity, 0),
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('INSUFFICIENT_STOCK:')) {
      res.status(409).json({ error: `Only ${error.message.split(':')[1]} units available.` });
      return;
    }
    res.status(500).json({ error: 'Unable to update quantity.' });
  }
});

app.delete('/api/cart/:productId', requireAuth, async (req: AuthRequest, res: Response) => {
  const productId = parsePositiveId(req.params['productId']);
  if (!productId) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  try {
    const items = await removeCartItem(req.user!.uid, productId);
    res.json({
      items,
      totalAmount: items.reduce((s, i) => s + i.price * i.quantity, 0),
      totalCount: items.reduce((s, i) => s + i.quantity, 0),
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to remove item.' });
  }
});

// Wishlist
app.get('/api/wishlist', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const items = await getWishlistForUser(req.user!.uid);
    res.json({ items });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load wishlist.' });
  }
});

app.post('/api/wishlist/toggle', requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({ productId: z.number().int().positive() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  try {
    const decoded = req.user!;
    await upsertUserProfile({ uid: decoded.uid, email: decoded.email ?? '' });
    const result = await toggleWishlistItem(decoded.uid, parsed.data.productId);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to update wishlist.' });
  }
});

// Saved Addresses
app.get('/api/addresses', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await listAddressesForUser(req.user!.uid);
    res.json({ addresses: rows });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load addresses.' });
  }
});

app.post('/api/addresses', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = addressSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid address fields.' });
    return;
  }
  try {
    const decoded = req.user!;
    await upsertUserProfile({ uid: decoded.uid, email: decoded.email ?? '' });
    const created = await createAddress(decoded.uid, parsed.data);
    res.status(201).json({ address: created });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to save address.' });
  }
});

app.put('/api/addresses/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid address ID.' });
    return;
  }
  const parsed = addressSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid address.' });
    return;
  }
  try {
    const updated = await updateAddress(req.user!.uid, id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Address not found.' });
      return;
    }
    res.json({ address: updated });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to update address.' });
  }
});

app.delete('/api/addresses/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid address ID.' });
    return;
  }
  try {
    await deleteAddress(req.user!.uid, id);
    res.json({ deleted: true });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to delete address.' });
  }
});

// Notifications + Real-time SSE stream
app.get('/api/notifications', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    void cleanupOldNotifications();
    const rows = await listNotificationsForUser(req.user!.uid);
    res.json({ notifications: rows });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load notifications.' });
  }
});

app.post('/api/push/subscribe', requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    endpoint: z.string().trim().min(8).max(1000),
    p256dh: z.string().trim().min(4).max(500).optional(),
    auth: z.string().trim().min(2).max(300).optional(),
    userAgent: z.string().trim().max(300).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid push subscription payload.' });
    return;
  }
  try {
    const sub = await savePushSubscription({
      userUid: req.user!.uid,
      endpoint: parsed.data.endpoint,
      keys: {
        ...(parsed.data.p256dh ? { p256dh: parsed.data.p256dh } : {}),
        ...(parsed.data.auth ? { auth: parsed.data.auth } : {}),
        ...(parsed.data.userAgent || req.headers['user-agent']
          ? { userAgent: String(parsed.data.userAgent ?? req.headers['user-agent']).slice(0, 200) }
          : {}),
      },
    });
    res.status(201).json({ subscription: sub });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to save push subscription.' });
  }
});

// Help Center tickets & auto-recorded call audio
app.get('/api/help/tickets', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const [tickets, recordings] = await Promise.all([
      listHelpTicketsForUser(req.user!.uid),
      listCallRecordingsForUser(req.user!.uid),
    ]);
    res.json({ tickets, recordings });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load help tickets.' });
  }
});

app.post('/api/help/tickets', contactLimiter, requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    subject: z.string().trim().min(2).max(140),
    message: z.string().trim().min(5).max(2000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid support ticket.' });
    return;
  }
  try {
    const ticket = await createHelpTicket({
      userUid: req.user!.uid,
      userEmail: req.user!.email ?? undefined,
      subject: parsed.data.subject,
      message: parsed.data.message,
    });
    res.status(201).json({ ticket });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to submit support ticket.' });
  }
});

app.post('/api/help/recordings', contactLimiter, requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    mimeType: z
      .string()
      .trim()
      .refine((v) => /^audio\/(webm|ogg|mp4|mpeg|wav)(;.*)?$/i.test(v), 'Unsupported audio format.'),
    audioBase64: z.string().min(16).max(4_500_000),
    durationSeconds: z.number().finite().min(0).max(3600),
    ticketId: z.number().int().positive().optional().nullable(),
    transcriptKeywords: z.string().trim().max(300).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid call recording payload.' });
    return;
  }
  try {
    const cleanBase64 = parsed.data.audioBase64.replace(/^data:[^;]+;base64,/, '');
    const buf = Buffer.from(cleanBase64, 'base64');
    if (buf.length === 0 || buf.length > 3_200_000) {
      res.status(400).json({ error: 'Recording must be under 3 MB.' });
      return;
    }
    const recording = await saveCallRecording({
      userUid: req.user!.uid,
      ticketId: parsed.data.ticketId ?? null,
      mimeType: parsed.data.mimeType.split(';')[0]!.toLowerCase(),
      audioData: cleanBase64,
      duration: Math.round(parsed.data.durationSeconds),
      transcriptKeywords: parsed.data.transcriptKeywords ?? '',
    });
    res.status(201).json({ recording });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to save call recording.' });
  }
});

// End-to-end auto support call completion: creates ticket + saves recording + admin alert + optional comms
app.post('/api/help/calls/complete', contactLimiter, requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    mimeType: z
      .string()
      .trim()
      .refine((v) => /^audio\/(webm|ogg|mp4|mpeg|wav)(;.*)?$/i.test(v), 'Unsupported audio format.')
      .optional()
      .default('audio/webm'),
    audioBase64: z.string().max(4_500_000).optional().nullable(),
    recordingUrlOverride: z
      .string()
      .trim()
      .max(600)
      .refine((u) => {
        try {
          const parsedUrl = new URL(u);
          return parsedUrl.protocol === 'https:';
        } catch {
          return false;
        }
      }, 'Recording URL must use HTTPS.')
      .optional()
      .nullable(),
    durationSeconds: z.number().finite().min(0).max(3600),
    detectedIssue: z.string().trim().min(1).max(120).default('General Support'),
    transcriptKeywords: z.string().trim().max(300).default('General Support'),
    summaryText: z.string().trim().min(2).max(500),
    chatTranscript: z.string().trim().max(1800).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid support call payload.' });
    return;
  }
  try {
    let cleanBase64: string | null = null;
    if (parsed.data.audioBase64 && parsed.data.audioBase64.length > 16) {
      const stripped = parsed.data.audioBase64.replace(/^data:[^;]+;base64,/, '');
      const buf = Buffer.from(stripped, 'base64');
      if (buf.length > 3_200_000) {
        res.status(400).json({ error: 'Recording must be under 3 MB.' });
        return;
      }
      if (buf.length > 0) cleanBase64 = stripped;
    }

    const dbUser = await getUserByUid(req.user!.uid);
    const result = await completeSupportCall({
      userUid: req.user!.uid,
      userName: dbUser?.displayName ?? req.user!.email ?? undefined,
      userEmail: req.user!.email ?? dbUser?.email ?? undefined,
      detectedIssue: parsed.data.detectedIssue,
      transcriptKeywords: parsed.data.transcriptKeywords,
      summaryText: parsed.data.summaryText,
      chatTranscript: parsed.data.chatTranscript,
      duration: Math.round(parsed.data.durationSeconds),
      mimeType: parsed.data.mimeType.split(';')[0]!.toLowerCase(),
      audioData: cleanBase64,
      recordingUrlOverride: parsed.data.recordingUrlOverride ?? null,
    });
    res.status(201).json(result);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to finalize support call.' });
  }
});

app.get('/api/help/recordings/:id/audio', async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid recording ID.' });
    return;
  }
  const sendAudio = async (allowAny: boolean, requesterUid?: string) => {
    try {
      const rec = await getCallRecordingById(id);
      if (!rec || !rec.audioData) {
        res.status(404).json({ error: 'Recording not found.' });
        return;
      }
      if (!allowAny && rec.userUid !== requesterUid) {
        const dbUser = requesterUid ? await getUserByUid(requesterUid) : null;
        if (!dbUser || dbUser.role !== 'admin') {
          res.status(403).json({ error: 'Forbidden.' });
          return;
        }
      }
      const audioBuffer = Buffer.from(rec.audioData, 'base64');
      res.setHeader('Content-Type', rec.mimeType || 'audio/webm');
      res.setHeader('Content-Length', String(audioBuffer.length));
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(audioBuffer);
    } catch {
      res.status(500).json({ error: 'Unable to load audio recording.' });
    }
  };
  if (isValidAdminToken(req)) {
    await sendAudio(true);
    return;
  }
  requireAuth(req, res, async () => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    await sendAudio(false, req.user.uid);
  });
});

app.post('/api/notify/order', paymentLimiter, requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({ orderId: z.number().int().positive() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid orderId is required.' });
    return;
  }
  try {
    const order = await getOrderForUserById(req.user!.uid, parsed.data.orderId);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const results = await notifyOrderConfirmed(order);
    res.json({ ok: true, results });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to send notifications.' });
  }
});

app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid notification ID.' });
    return;
  }
  try {
    const updated = await markNotificationRead(req.user!.uid, id);
    res.json({ notification: updated });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to update notification.' });
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await markAllNotificationsRead(req.user!.uid);
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to update notifications.' });
  }
});

app.get('/api/stream/notifications', requireAuth, (req: AuthRequest, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(': connected\n\n');

  const cleanup = subscribeUserStream(req.user!.uid, res);
  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    cleanup();
  });
});

// Orders & Reorder
app.get('/api/orders', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await listOrdersForUser(req.user!.uid);
    res.json({ orders: rows });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load orders.' });
  }
});

app.get('/api/orders/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid order ID.' });
    return;
  }
  try {
    const order = await getOrderForUserById(req.user!.uid, id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json({ order });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load order.' });
  }
});

app.post('/api/orders/:id/reorder', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid order ID.' });
    return;
  }
  try {
    const order = await getOrderForUserById(req.user!.uid, id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const skipped: string[] = [];
    for (const item of order.items) {
      try {
        await setCartItemQuantity({
          userUid: req.user!.uid,
          productId: item.productId,
          quantity: item.quantity,
          mode: 'increment',
        });
      } catch {
        skipped.push(item.name);
      }
    }
    const items = await getCartForUser(req.user!.uid);
    res.json({
      items,
      totalAmount: items.reduce((s, i) => s + i.price * i.quantity, 0),
      totalCount: items.reduce((s, i) => s + i.quantity, 0),
      skipped,
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to reorder items.' });
  }
});

// Live Order Tracking + SSE Stream
app.get('/api/tracking/:trackingId', requireAuth, async (req: AuthRequest, res: Response) => {
  const trackingId = req.params['trackingId'];
  if (!trackingId) {
    res.status(400).json({ error: 'Tracking ID required.' });
    return;
  }
  try {
    const dbUser = await getUserByUid(req.user!.uid);
    const data = await getTrackingByTrackingId(trackingId, req.user!.uid, dbUser?.role === 'admin');
    if (!data) {
      res.status(404).json({ error: 'No order found for this tracking ID.' });
      return;
    }
    res.json(data);
  } catch (error) {
    if (error instanceof Error && error.message === 'FORBIDDEN') {
      res.status(403).json({ error: 'You do not have access to this shipment.' });
      return;
    }
    res.status(500).json({ error: 'Unable to load tracking data.' });
  }
});

app.post('/api/tracking/:trackingId/step', requireAuth, async (req: AuthRequest, res: Response) => {
  const trackingId = req.params['trackingId'];
  if (!trackingId) {
    res.status(400).json({ error: 'Tracking ID required.' });
    return;
  }
  const parsed = trackingStepSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid tracking update payload.' });
    return;
  }
  try {
    const dbUser = await getUserByUid(req.user!.uid);
    const data = await getTrackingByTrackingId(trackingId, req.user!.uid, dbUser?.role === 'admin');
    if (!data) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const rawEta = typeof req.body?.etaMinutes === 'number' && Number.isFinite(req.body.etaMinutes)
      ? Math.max(0, Math.round(req.body.etaMinutes))
      : undefined;
    const event = await appendTrackingEvent({
      orderId: data.order.id,
      status: parsed.data.status,
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      note: parsed.data.note,
      etaMinutes: rawEta,
    });
    res.status(201).json({ event, status: parsed.data.status });
  } catch (error) {
    if (error instanceof Error && error.message === 'FORBIDDEN') {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    res.status(500).json({ error: 'Unable to update tracking.' });
  }
});

app.get('/api/stream/tracking/:trackingId', requireAuth, async (req: AuthRequest, res: Response) => {
  const trackingId = req.params['trackingId'];
  if (!trackingId) {
    res.status(400).json({ error: 'Tracking ID required.' });
    return;
  }
  try {
    const dbUser = await getUserByUid(req.user!.uid);
    const data = await getTrackingByTrackingId(trackingId, req.user!.uid, dbUser?.role === 'admin');
    if (!data) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
  } catch {
    res.status(403).json({ error: 'Forbidden.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(': connected\n\n');

  const cleanup = subscribeOrderStream(trackingId, res);
  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    cleanup();
  });
});

// Razorpay Payments (server-side total calculation + HMAC-SHA256 verification)
app.post('/api/payments/create-order', paymentLimiter, requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid checkout details.' });
    return;
  }
  try {
    const decoded = req.user!;
    const dbUser = await upsertUserProfile({
      uid: decoded.uid,
      email: decoded.email ?? '',
      phone: parsed.data.shippingAddress.phone || decoded.phone_number || null,
      displayName: decoded.name ?? parsed.data.shippingAddress.fullName,
    });

    const cartRows = await getCartForUser(decoded.uid);
    if (cartRows.length === 0) {
      res.status(400).json({ error: 'Your cart is empty.' });
      return;
    }
    for (const item of cartRows) {
      if (item.stock < item.quantity) {
        res.status(409).json({
          error: `${item.name} only has ${item.stock} unit(s) available.`,
        });
        return;
      }
    }

    const subtotalAmount = cartRows.reduce((s, i) => s + i.price * i.quantity, 0);
    let discountAmount = 0;
    let appliedCouponCode: string | null = null;

    if (parsed.data.couponCode) {
      const couponRes = await validateCouponCode(parsed.data.couponCode, subtotalAmount);
      if (couponRes.valid) {
        discountAmount = couponRes.discountAmount;
        appliedCouponCode = couponRes.coupon.code;
      }
    }

    const giftWrap = Boolean(parsed.data.giftWrap);
    const giftWrapFee = giftWrap ? GIFT_WRAP_FEE : 0;

    // Loyalty points redemption: 1 point = ₹1, capped at 25% of subtotal & user's balance
    const maxRedeemable = Math.min(
      dbUser.loyaltyPoints,
      Math.floor(subtotalAmount * 0.25),
      parsed.data.loyaltyPointsToRedeem ?? 0,
    );
    const loyaltyPointsUsed = Math.max(0, maxRedeemable);
    const itemSnapshots = cartRows.map((i) => ({
      productId: i.productId,
      name: i.name,
      price: i.price,
      quantity: i.quantity,
      imageUrl: i.imageUrl,
      category: i.category,
    }));
    const pricing = calculateOrderPricing({
      subtotal: subtotalAmount,
      discountAmount,
      loyaltyPointsUsed,
      giftWrapFee,
      items: itemSnapshots,
    });
    const totalAmount = pricing.totalAmount;
    const amountPaise = Math.round(totalAmount * 100);

    const creds = getRazorpayCredentials();
    if (creds) {
      const razorpay = new Razorpay({ key_id: creds.keyId, key_secret: creds.keySecret });
      let rzpOrder: { id: string; amount: string | number; currency: string };
      try {
        rzpOrder = await razorpay.orders.create({
          amount: amountPaise,
          currency: 'INR',
          receipt: `krt_${crypto.randomBytes(6).toString('hex')}`,
          notes: { user_uid: decoded.uid },
        });
      } catch (rzpErr: unknown) {
        const errObj = rzpErr as {
          statusCode?: number;
          error?: { description?: string; code?: string; reason?: string };
          message?: string;
        };
        const detail =
          errObj?.error?.description ||
          errObj?.error?.reason ||
          errObj?.message ||
          'Razorpay API rejected the order request.';
        console.error('Razorpay orders.create failed:', errObj?.statusCode ?? '', detail);
        res.status(502).json({
          error: `Razorpay error: ${detail}`,
        });
        return;
      }
      const order = await createPendingOrder({
        userUid: decoded.uid,
        items: itemSnapshots,
        subtotalAmount,
        discountAmount,
        giftWrapFee,
        deliveryFee: pricing.deliveryFee,
        platformFee: pricing.platformFee,
        gstAmount: pricing.gstAmount,
        loyaltyPointsUsed,
        couponCode: appliedCouponCode,
        giftWrap,
        giftMessage: giftWrap ? parsed.data.giftMessage?.trim() || null : null,
        deliverySlot: parsed.data.deliverySlot ?? null,
        totalAmount,
        shippingAddress: parsed.data.shippingAddress,
        razorpayOrderId: rzpOrder.id,
        paymentMode: 'razorpay',
      });
      res.status(201).json({
        mode: 'razorpay',
        keyId: creds.keyId,
        order,
        pricing,
        razorpayOrder: { id: rzpOrder.id, amount: rzpOrder.amount, currency: rzpOrder.currency },
      });
      return;
    }

    const demoOrderId = `order_demo_${crypto.randomBytes(8).toString('hex')}`;
    const order = await createPendingOrder({
      userUid: decoded.uid,
      items: itemSnapshots,
      subtotalAmount,
      discountAmount,
      giftWrapFee,
      deliveryFee: pricing.deliveryFee,
      platformFee: pricing.platformFee,
      gstAmount: pricing.gstAmount,
      loyaltyPointsUsed,
      couponCode: appliedCouponCode,
      giftWrap,
      giftMessage: giftWrap ? parsed.data.giftMessage?.trim() || null : null,
      deliverySlot: parsed.data.deliverySlot ?? null,
      totalAmount,
      shippingAddress: parsed.data.shippingAddress,
      razorpayOrderId: demoOrderId,
      paymentMode: 'demo',
    });

    res.status(201).json({
      mode: 'demo',
      keyId: null,
      order,
      razorpayOrder: { id: demoOrderId, amount: amountPaise, currency: 'INR' },
    });
  } catch (error) {
    console.error('Create order failed:', error);
    res.status(500).json({ error: 'Unable to initiate payment right now.' });
  }
});

app.post('/api/payments/demo-sign', paymentLimiter, requireAuth, async (req: AuthRequest, res: Response) => {
  if (getRazorpayCredentials()) {
    res.status(403).json({ error: 'Demo mode is disabled when Razorpay keys are configured.' });
    return;
  }
  const schema = z.object({ orderId: z.number().int().positive() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid order ID.' });
    return;
  }
  try {
    const order = await getOrderForUserById(req.user!.uid, parsed.data.orderId);
    if (!order || order.paymentMode !== 'demo' || order.paymentStatus !== 'pending' || !order.razorpayOrderId) {
      res.status(404).json({ error: 'Pending demo order not found.' });
      return;
    }
    const razorpayPaymentId = `pay_demo_${crypto.randomBytes(8).toString('hex')}`;
    const razorpaySignature = createHmacSignature(order.razorpayOrderId, razorpayPaymentId, demoHmacSecret);
    res.json({ razorpayOrderId: order.razorpayOrderId, razorpayPaymentId, razorpaySignature });
  } catch {
    res.status(500).json({ error: 'Unable to sign demo payment.' });
  }
});

app.post('/api/payments/verify', paymentLimiter, requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = verifyPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Missing required payment verification fields.' });
    return;
  }
  try {
    const order = await getOrderForUserById(req.user!.uid, parsed.data.orderId);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.razorpayOrderId !== parsed.data.razorpayOrderId) {
      await updatePendingOrderStatus({ userUid: req.user!.uid, orderId: order.id, status: 'failed' });
      res.status(400).json({ error: 'Payment reference mismatch.' });
      return;
    }
    const secret =
      order.paymentMode === 'razorpay' ? getRazorpayCredentials()?.keySecret : demoHmacSecret;
    if (!secret) {
      res.status(500).json({ error: 'Payment verification credentials missing.' });
      return;
    }
    const valid = verifyHmacSignature(
      parsed.data.razorpayOrderId,
      parsed.data.razorpayPaymentId,
      parsed.data.razorpaySignature,
      secret,
    );
    if (!valid) {
      await updatePendingOrderStatus({ userUid: req.user!.uid, orderId: order.id, status: 'failed' });
      res.status(400).json({ error: 'Invalid payment signature.' });
      return;
    }
    const paidOrder = await markOrderPaidAtomic({
      userUid: req.user!.uid,
      orderId: order.id,
      razorpayPaymentId: parsed.data.razorpayPaymentId,
      razorpaySignature: parsed.data.razorpaySignature,
    });
    if (paidOrder) {
      // Automatically trigger Email + SMS + WhatsApp + Admin Alert and log in message_logs
      notifyOrderConfirmed(paidOrder).catch((err) =>
        console.error('Auto order notification failed:', err),
      );
    }
    res.json({ verified: true, order: paidOrder });
  } catch (error) {
    console.error('Payment verification error:', error);
    res.status(500).json({ error: 'Unable to verify payment.' });
  }
});

// Direct UPI QR Scanner Payments (mitpatel24112007@okhdfcbank) + 12-digit UTR Verification
const verifyUpiSchema = z.object({
  orderId: z.number().int().positive(),
  utr: z
    .string()
    .transform((v) => v.replace(/[\s-]/g, '').trim())
    .refine((v) => /^\d{12}$/.test(v), 'Enter a valid 12-digit UPI UTR / Reference number.'),
});

app.post('/api/payments/upi/create-order', paymentLimiter, requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid checkout details.' });
    return;
  }
  try {
    const decoded = req.user!;
    const dbUser = await upsertUserProfile({
      uid: decoded.uid,
      email: decoded.email ?? '',
      phone: parsed.data.shippingAddress.phone || decoded.phone_number || null,
      displayName: decoded.name ?? parsed.data.shippingAddress.fullName,
    });

    const cartRows = await getCartForUser(decoded.uid);
    if (cartRows.length === 0) {
      res.status(400).json({ error: 'Your cart is empty.' });
      return;
    }
    for (const item of cartRows) {
      if (item.stock < item.quantity) {
        res.status(409).json({
          error: `${item.name} only has ${item.stock} unit(s) available.`,
        });
        return;
      }
    }

    const subtotalAmount = cartRows.reduce((s, i) => s + i.price * i.quantity, 0);
    let discountAmount = 0;
    let appliedCouponCode: string | null = null;
    if (parsed.data.couponCode) {
      const couponRes = await validateCouponCode(parsed.data.couponCode, subtotalAmount);
      if (couponRes.valid) {
        discountAmount = couponRes.discountAmount;
        appliedCouponCode = couponRes.coupon.code;
      }
    }

    const giftWrap = Boolean(parsed.data.giftWrap);
    const giftWrapFee = giftWrap ? GIFT_WRAP_FEE : 0;
    const maxRedeemable = Math.min(
      dbUser.loyaltyPoints,
      Math.floor(subtotalAmount * 0.25),
      parsed.data.loyaltyPointsToRedeem ?? 0,
    );
    const loyaltyPointsUsed = Math.max(0, maxRedeemable);
    const itemSnapshots = cartRows.map((i) => ({
      productId: i.productId,
      name: i.name,
      price: i.price,
      quantity: i.quantity,
      imageUrl: i.imageUrl,
      category: i.category,
    }));
    const pricing = calculateOrderPricing({
      subtotal: subtotalAmount,
      discountAmount,
      loyaltyPointsUsed,
      giftWrapFee,
      items: itemSnapshots,
    });
    const totalAmount = pricing.totalAmount;

    const upiOrderRef = `KRTUPI${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const order = await createPendingOrder({
      userUid: decoded.uid,
      items: itemSnapshots,
      subtotalAmount,
      discountAmount,
      giftWrapFee,
      deliveryFee: pricing.deliveryFee,
      platformFee: pricing.platformFee,
      gstAmount: pricing.gstAmount,
      loyaltyPointsUsed,
      couponCode: appliedCouponCode,
      giftWrap,
      giftMessage: giftWrap ? parsed.data.giftMessage?.trim() || null : null,
      deliverySlot: parsed.data.deliverySlot ?? null,
      totalAmount,
      shippingAddress: parsed.data.shippingAddress,
      razorpayOrderId: upiOrderRef,
      paymentMode: 'upi',
    });

    const upiUri = buildUpiUri({
      upiId: STORE_UPI_ID,
      payeeName: STORE_UPI_NAME,
      amount: totalAmount,
      orderRef: upiOrderRef,
      note: `Kartx Order #${order.id}`,
    });

    res.status(201).json({
      mode: 'upi',
      upiId: STORE_UPI_ID,
      payeeName: STORE_UPI_NAME,
      orderRef: upiOrderRef,
      amount: totalAmount,
      currency: 'INR',
      upiUri,
      pricing,
      order,
    });
  } catch (error) {
    console.error('UPI create order failed:', error);
    res.status(500).json({ error: 'Unable to create UPI payment request.' });
  }
});

app.post('/api/payments/upi/verify', paymentLimiter, requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = verifyUpiSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message ?? 'Enter a valid 12-digit UPI UTR / Reference number.',
    });
    return;
  }
  try {
    const order = await getOrderForUserById(req.user!.uid, parsed.data.orderId);
    if (!order || order.paymentMode !== 'upi') {
      res.status(404).json({ error: 'Pending UPI order not found.' });
      return;
    }
    if (order.paymentStatus === 'paid') {
      res.json({ verified: true, order });
      return;
    }
    const paymentRef = `UPI-${parsed.data.utr}`;
    const alreadyUsed = await isPaymentRefUsed(paymentRef);
    if (alreadyUsed) {
      res.status(409).json({
        error: 'This UPI UTR / Reference number has already been used for another order.',
      });
      return;
    }

    const auditSecret = getRazorpayCredentials()?.keySecret || demoHmacSecret;
    const auditSignature = createHmacSignature(
      order.razorpayOrderId || `upi_${order.id}`,
      paymentRef,
      auditSecret,
    );

    const paidOrder = await markOrderPaidAtomic({
      userUid: req.user!.uid,
      orderId: order.id,
      razorpayPaymentId: paymentRef,
      razorpaySignature: auditSignature,
    });
    if (paidOrder) {
      notifyOrderConfirmed(paidOrder).catch((err) =>
        console.error('Auto order notification failed:', err),
      );
    }
    res.json({ verified: true, order: paidOrder });
  } catch (error) {
    console.error('UPI verification error:', error);
    res.status(500).json({ error: 'Unable to verify UPI payment.' });
  }
});

app.post('/api/payments/status', paymentLimiter, requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    orderId: z.number().int().positive(),
    status: z.enum(['failed', 'cancelled']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status update.' });
    return;
  }
  try {
    const updated = await updatePendingOrderStatus({
      userUid: req.user!.uid,
      orderId: parsed.data.orderId,
      status: parsed.data.status,
    });
    if (!updated) {
      res.status(404).json({ error: 'Pending order not found.' });
      return;
    }
    res.json({ order: updated });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to update status.' });
  }
});

// Delegate live Supabase database console routes to unified api/admin handler whenever Supabase is connected
app.use('/api/admin', async (req: Request, res: Response, next: NextFunction) => {
  const subRoute = req.path.replace(/^\/+|\/+$/g, '');
  if (subRoute === 'connect-supabase' || hasCustomSupabaseToken(req) || hasEnvSupabaseConfig()) {
    try {
      const mod = (await import('./api/admin.js')) as {
        default: (rq: Request, rs: Response) => Promise<void>;
      };
      await mod.default(req, res);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to reach Supabase admin handler.',
      });
    }
    return;
  }
  next();
});

// Admin password status, one-time claim (only when no env or stored password exists), unlock, change, and lock
app.get('/api/admin/status', async (req: Request, res: Response) => {
  const envConfigured = Boolean(getEnvAdminPassword() || getEnvDatabasePassword());
  const sbConnected = hasEnvSupabaseConfig();
  let sbHost = '';
  if (sbConnected) {
    try {
      const u =
        cleanEnvSecret(process.env['SUPABASE_URL']) ||
        cleanEnvSecret(process.env['VITE_SUPABASE_URL']) ||
        cleanEnvSecret(process.env['NEXT_PUBLIC_SUPABASE_URL']);
      if (u) sbHost = new URL(u).hostname;
    } catch {
      sbHost = '';
    }
  }
  try {
    const stored = await getStoredAdminPasswordHash();
    res.json({
      envConfigured,
      hasCustomPassword: Boolean(stored || claimedAdminHash),
      claimed: Boolean(stored || claimedAdminHash),
      unlocked: isValidAdminToken(req),
      supabaseConnected: sbConnected,
      supabaseHost: sbHost,
    });
  } catch {
    res.json({
      envConfigured,
      hasCustomPassword: Boolean(claimedAdminHash),
      claimed: Boolean(claimedAdminHash),
      unlocked: isValidAdminToken(req),
      supabaseConnected: sbConnected,
      supabaseHost: sbHost,
    });
  }
});

app.post('/api/admin/seed-catalog', requireAdminAccess, async (_req: AuthRequest, res: Response) => {
  try {
    await ensureCatalogSeeded();
    const all = await listProducts();
    res.json({
      seeded: true,
      count: all.length,
      source: 'local',
      message: `${all.length} catalog products verified in local store.`,
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to seed catalog.' });
  }
});

app.post('/api/admin/claim', authLimiter, async (req: Request, res: Response) => {
  try {
    const stored = await getStoredAdminPasswordHash();
    if (getEnvAdminPassword() || getEnvDatabasePassword() || stored || claimedAdminHash) {
      res.status(409).json({ error: 'Database password is already set.' });
      return;
    }
    const parsed = z.object({ password: z.string().min(6, 'Password must be at least 6 characters.').max(128) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Choose a password of at least 6 characters.' });
      return;
    }
    const hashed = hashPasscode(parsed.data.password);
    claimedAdminHash = hashed;
    await setStoredAdminPasswordHash(hashed.salt, hashed.hashHex);
    const adminToken = issueAdminToken();
    res.status(201).json({ adminToken });
  } catch {
    res.status(500).json({ error: 'Unable to save database password.' });
  }
});

app.post('/api/admin/unlock', authLimiter, async (req: Request, res: Response) => {
  const clientKey = req.ip || 'global';
  const now = Date.now();
  const state = adminUnlockAttempts.get(clientKey) ?? { count: 0, lockedUntil: 0 };
  if (state.lockedUntil > now) {
    const retryAfterSec = Math.ceil((state.lockedUntil - now) / 1000);
    res.status(429).json({
      error: `Too many wrong attempts. Locked for ${retryAfterSec}s.`,
      retryAfterSec,
    });
    return;
  }

  const parsed = z.object({ password: z.string().min(1).max(128) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Password is required.' });
    return;
  }

  const envPw = getEnvAdminPassword();
  const dbPws = getEnvDatabasePasswords();
  const stored = await getStoredAdminPasswordHash().catch(() => null);
  const activeHash = stored ?? claimedAdminHash;

  const candidateInput = parsed.data.password;
  const trimmedInput = candidateInput.trim();
  const matchesSecret = (secret: string) =>
    timingSafeEqualsStr(candidateInput, secret) ||
    (trimmedInput.length > 0 && timingSafeEqualsStr(trimmedInput, secret));

  let ok = false;
  if (envPw && matchesSecret(envPw)) {
    ok = true;
  } else if (dbPws.some((pw) => matchesSecret(pw))) {
    ok = true;
  } else if (activeHash) {
    const attempt = hashPasscode(candidateInput, activeHash.salt);
    const attemptTrim = trimmedInput ? hashPasscode(trimmedInput, activeHash.salt) : null;
    ok =
      timingSafeEqualsStr(attempt.hashHex, activeHash.hashHex) ||
      Boolean(attemptTrim && timingSafeEqualsStr(attemptTrim.hashHex, activeHash.hashHex));
  } else {
    ok = await verifyDirectPostgresPassword(trimmedInput);
  }

  if (!ok && !envPw && dbPws.length === 0 && !activeHash) {
    res.status(409).json({ error: 'Database password has not been set yet.', needsSetup: true });
    return;
  }

  if (!ok) {
    const pgDirect = await verifyDirectPostgresPassword(trimmedInput);
    if (pgDirect) ok = true;
  }

  if (!ok) {
    const nextCount = state.count + 1;
    if (nextCount >= 5) {
      adminUnlockAttempts.set(clientKey, { count: 0, lockedUntil: now + 30_000 });
      res.status(429).json({
        error: 'Incorrect password (5/5). Locked for 30 seconds.',
        retryAfterSec: 30,
        attemptsLeft: 0,
      });
      return;
    }
    adminUnlockAttempts.set(clientKey, { count: nextCount, lockedUntil: 0 });
    res.status(401).json({
      error: `Incorrect password. ${5 - nextCount} attempt(s) left before 30s lock.`,
      attemptsLeft: 5 - nextCount,
    });
    return;
  }
  adminUnlockAttempts.delete(clientKey);
  const adminToken = issueAdminToken();
  res.json({ adminToken });
});

app.post('/api/admin/password', authLimiter, requireAdminAccess, async (req: AuthRequest, res: Response) => {
  const parsed = z
    .object({
      currentPassword: z.string().max(128).optional(),
      newPassword: z.string().min(6, 'New password must be at least 6 characters.').max(128),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid password.' });
    return;
  }
  try {
    const envPw = getEnvAdminPassword();
    const stored = await getStoredAdminPasswordHash();
    const activeHash = stored ?? claimedAdminHash;

    if (activeHash || envPw) {
      const cur = parsed.data.currentPassword ?? '';
      let matches = false;
      if (envPw && cur && timingSafeEqualsStr(cur, envPw)) matches = true;
      if (!matches && activeHash && cur) {
        const attempt = hashPasscode(cur, activeHash.salt);
        matches = timingSafeEqualsStr(attempt.hashHex, activeHash.hashHex);
      }
      if (!matches && !isValidAdminToken(req)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
      if (!matches && cur.length > 0) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
    }

    const hashed = hashPasscode(parsed.data.newPassword);
    claimedAdminHash = hashed;
    await setStoredAdminPasswordHash(hashed.salt, hashed.hashHex);
    res.json({
      ok: true,
      envOverrideActive: Boolean(envPw),
      message: 'Database password updated and encrypted.',
    });
  } catch {
    res.status(500).json({ error: 'Unable to update database password.' });
  }
});

app.post('/api/admin/lock', (req: Request, res: Response) => {
  const raw = req.headers['x-admin-token'];
  if (typeof raw === 'string') adminSessions.delete(raw);
  res.json({ locked: true });
});

// Admin Dashboard APIs (protected strictly by server-verified X-Admin-Token issued after database password login)
app.get('/api/admin/analytics', requireAdminAccess, async (_req: AuthRequest, res: Response) => {
  try {
    const data = await getAdminAnalytics();
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load analytics.' });
  }
});

app.post('/api/admin/products', requireAdminAccess, async (req: AuthRequest, res: Response) => {
  const parsed = adminProductCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid product fields.' });
    return;
  }
  try {
    const product = await adminCreateProduct(parsed.data);
    res.status(201).json({ product });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to create product.' });
  }
});

app.patch('/api/admin/products/:id', requireAdminAccess, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  const parsed = adminProductUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid fields.' });
    return;
  }
  try {
    const updated = await adminUpdateProduct(id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ product: updated });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to update product.' });
  }
});

app.delete('/api/admin/products/:id', requireAdminAccess, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  try {
    await adminDeleteProduct(id);
    res.json({ deleted: true });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to delete product.' });
  }
});

app.patch('/api/admin/orders/:id/status', requireAdminAccess, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid order ID.' });
    return;
  }
  const schema = z.object({
    status: z.enum(DELIVERY_STEPS),
    lat: z.number().finite().min(-90).max(90).optional(),
    lng: z.number().finite().min(-180).max(180).optional(),
    note: z.string().trim().min(2).max(240).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid delivery status.' });
    return;
  }
  try {
    const event = await appendTrackingEvent({
      orderId: id,
      status: parsed.data.status,
      lat: parsed.data.lat ?? 23.0255,
      lng: parsed.data.lng ?? 72.5701,
      note: parsed.data.note ?? `Status updated to ${parsed.data.status} by Kartx operations.`,
    });
    if (!event) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json({ event });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to update status.' });
  }
});

app.patch('/api/admin/questions/:id/answer', requireAdminAccess, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid question ID.' });
    return;
  }
  const schema = z.object({ answer: z.string().trim().min(2).max(600) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Answer cannot be empty.' });
    return;
  }
  try {
    const updated = await answerProductQuestion(id, parsed.data.answer);
    if (!updated) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    res.json({ question: updated });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to answer question.' });
  }
});

app.delete('/api/admin/reviews/:id', requireAdminAccess, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid review ID.' });
    return;
  }
  try {
    const deleted = await deleteReview(id, req.user?.uid ?? 'admin', true);
    if (!deleted) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    res.json({ deleted: true, id });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to delete review.' });
  }
});

app.get('/api/stream/admin/alerts', requireAdminAccess, (req: AuthRequest, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(': connected\n\n');

  const cleanup = subscribeAdminAlertStream(res);
  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    cleanup();
  });
});

app.patch('/api/admin/alerts/:id/read', requireAdminAccess, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid alert ID.' });
    return;
  }
  try {
    const updated = await markAdminAlertRead(id);
    res.json({ alert: updated });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to mark alert read.' });
  }
});

app.post('/api/admin/alerts/read-all', requireAdminAccess, async (_req: AuthRequest, res: Response) => {
  try {
    await markAllAdminAlertsRead();
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to mark alerts read.' });
  }
});

app.post('/api/cron-daily', async (req: AuthRequest, res: Response) => {
  const cronSecret = String(process.env['CRON_SECRET'] || '').trim();
  const authHeader = String(req.headers.authorization || '').trim();
  const hasCronBearer =
    Boolean(cronSecret) &&
    authHeader.startsWith('Bearer ') &&
    authHeader.slice(7).trim() === cronSecret;

  const proceed = async () => {
    const now = new Date();
    const activeSale = getActiveFestivalSale(now);
    const analytics = await getAdminAnalytics().catch(() => null);
    const users = analytics && Array.isArray(analytics.users) ? analytics.users : [];
    const title = activeSale
      ? `${activeSale.name} is LIVE — ${activeSale.discountPercent}% OFF`
      : "Today's Flash Picks · Under ₹200";
    const message = activeSale
      ? `${activeSale.tagline} Apply code ${activeSale.code} at checkout (max ₹${activeSale.maxDiscount} off).`
      : 'Spin your free Daily Lucky Wheel on Kartx & save with code KARTX10 today!';
    let sentCount = 0;
    for (const u of users) {
      if (!u?.uid) continue;
      await createNotification({ userUid: String(u.uid), title, message, type: 'promo' }).catch(() => null);
      sentCount += 1;
    }
    await createAdminAlert({
      type: 'order',
      referenceId: 0,
      message: `[daily_notifications] Sent daily offer notification to ${sentCount} user(s)${activeSale ? ` · ${activeSale.code}` : ''}`,
    }).catch(() => null);
    res.json({
      ok: true,
      activeSale,
      sentCount,
      skippedCount: 0,
      totalUsers: users.length,
      ranAt: now.toISOString(),
    });
  };

  if (hasCronBearer) {
    await proceed();
    return;
  }
  await requireAdminAccess(req, res, () => {
    void proceed();
  });
});

app.patch('/api/admin/resell/:id/publish', requireAdminAccess, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid resell listing ID.' });
    return;
  }
  const schema = z.object({ isPublished: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'isPublished boolean is required.' });
    return;
  }
  try {
    const updated = await adminSetResellPublished(id, parsed.data.isPublished);
    if (!updated) {
      res.status(404).json({ error: 'Resell listing not found.' });
      return;
    }
    res.json({ listing: updated });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to update resell listing.' });
  }
});

app.delete('/api/admin/resell/:id', requireAdminAccess, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid resell listing ID.' });
    return;
  }
  try {
    const deleted = await adminDeleteResellListing(id);
    if (!deleted) {
      res.status(404).json({ error: 'Resell listing not found.' });
      return;
    }
    res.json({ deleted: true, id });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to delete resell listing.' });
  }
});

// Legal & Policy Site Pages (public read, admin write)
app.get('/api/site-pages', async (_req: Request, res: Response) => {
  try {
    const pages = await listSitePages();
    res.json({ pages });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load site pages.' });
  }
});

app.get('/api/site-pages/:slug', async (req: Request, res: Response) => {
  const slug = String(req.params['slug'] ?? '').trim().toLowerCase();
  if (!/^[a-z0-9-]+$/.test(slug)) {
    res.status(400).json({ error: 'Invalid page slug.' });
    return;
  }
  try {
    const page = await getSitePageBySlug(slug);
    if (!page) {
      res.status(404).json({ error: 'Policy page not found.' });
      return;
    }
    res.json({ page });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load policy page.' });
  }
});

app.put('/api/admin/site-pages/:slug', requireAdminAccess, async (req: AuthRequest, res: Response) => {
  const slug = String(req.params['slug'] ?? '').trim().toLowerCase();
  if (!/^[a-z0-9-]+$/.test(slug)) {
    res.status(400).json({ error: 'Invalid page slug.' });
    return;
  }
  const schema = z.object({
    title: z.string().trim().min(2).max(160),
    contentHtml: z.string().trim().min(10).max(80000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid page content.' });
    return;
  }
  try {
    const page = await upsertSitePage({
      slug,
      title: parsed.data.title,
      contentHtml: parsed.data.contentHtml,
    });
    res.json({ page });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to save policy page.' });
  }
});

// Store Branches / Fulfillment Hubs
app.get('/api/branches', (req: Request, res: Response) => {
  const q = typeof req.query['q'] === 'string' ? req.query['q'].trim().toLowerCase() : '';
  const pincode = typeof req.query['pincode'] === 'string' ? req.query['pincode'].trim() : '';
  const branches = q
    ? STORE_BRANCHES.filter(
        (b) =>
          b.name.toLowerCase().includes(q) ||
          b.city.toLowerCase().includes(q) ||
          b.state.toLowerCase().includes(q) ||
          b.pincode.includes(q) ||
          b.services.some((s) => s.toLowerCase().includes(q)),
      )
    : STORE_BRANCHES;
  res.json({
    branches,
    nearest: pincode ? findNearestBranch(pincode) : null,
  });
});

// Reseller Hub API (multi-account seller shops + internet product import + published marketplace)
function toPublicResellListing(
  row: Awaited<ReturnType<typeof listPublishedResellListings>>[number],
  viewerUid: string | null,
) {
  const ext = row as {
    isCustom?: boolean;
    isExternal?: boolean;
    sourceUrl?: string;
    sourceDomain?: string;
    sellerHandle?: string;
    shopName?: string;
    shopCity?: string;
    shopWhatsapp?: string;
    shopLogo?: string;
    shopBanner?: string;
    description?: string;
    stock?: number;
  };
  return {
    id: row.id,
    productId: row.productId,
    productName: row.productName,
    productImage: row.productImage,
    category: row.category,
    basePrice: row.basePrice,
    resellPrice: row.resellPrice,
    profitPerUnit: row.profitPerUnit,
    soldCount: row.soldCount,
    totalEarned: viewerUid && row.userUid === viewerUid ? row.totalEarned : 0,
    note: row.note,
    description: ext.description ?? '',
    stock: ext.stock ?? 50,
    sellerName: ext.shopName || row.sellerName || 'Kartx Reseller',
    sellerHandle: ext.sellerHandle ?? '',
    shopName: ext.shopName || row.sellerName || 'Kartx Reseller',
    shopCity: ext.shopCity ?? '',
    shopWhatsapp: ext.shopWhatsapp ?? '',
    shopLogo: ext.shopLogo ?? '',
    shopBanner: ext.shopBanner ?? 'navy',
    resellCode: row.resellCode,
    isPublished: row.isPublished !== false,
    isCustom: Boolean(ext.isCustom),
    isExternal: Boolean(ext.isExternal || ext.sourceUrl),
    sourceUrl: ext.sourceUrl ?? '',
    sourceDomain: ext.sourceDomain ?? '',
    isOwner: Boolean(viewerUid && row.userUid === viewerUid),
    createdAt: row.createdAt,
  };
}

function toPublicShop(shop: NonNullable<Awaited<ReturnType<typeof getResellShopByUid>>>) {
  return {
    handle: shop.handle,
    shopName: shop.shopName,
    tagline: shop.tagline,
    city: shop.city,
    whatsapp: shop.whatsapp,
    logoUrl: shop.logoUrl,
    bannerColor: shop.bannerColor,
    productCount: shop.productCount,
    totalOrders: shop.totalOrders,
    createdAt: shop.createdAt,
    updatedAt: shop.updatedAt,
  };
}

// Public directory of all seller shop accounts
app.get('/api/resell/shops', async (_req: Request, res: Response) => {
  try {
    const shops = await listResellShops();
    res.json({ shops: shops.map((s) => toPublicShop({ ...s, totalListings: s.productCount })) });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load seller shops.' });
  }
});

// Public seller storefront by @handle
app.get('/api/resell/shops/:handle', async (req: Request, res: Response) => {
  const handle = String(req.params['handle'] ?? '').trim().toLowerCase().replace(/^@+/, '');
  if (!handle) {
    res.status(400).json({ error: 'Invalid shop handle.' });
    return;
  }
  try {
    const shop = await getResellShopByHandle(handle);
    if (!shop) {
      res.status(404).json({ error: 'Seller shop not found.' });
      return;
    }
    const listings = await listPublishedResellListings({ shopHandle: shop.handle });
    res.json({
      shop: toPublicShop({ ...shop, totalListings: shop.productCount }),
      listings: listings.map((row) => toPublicResellListing(row, null)),
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load seller shop.' });
  }
});

// Current authenticated seller's shop account
app.get('/api/resell/shop', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const shop = await getResellShopByUid(req.user!.uid);
    res.json({ shop: shop ? toPublicShop(shop) : null });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load your shop account.' });
  }
});

app.put('/api/resell/shop', requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    shopName: z.string().trim().min(2, 'Shop name must be at least 2 characters.').max(60),
    handle: z.string().trim().max(36).optional(),
    tagline: z.string().trim().max(140).optional(),
    city: z.string().trim().max(50).optional(),
    whatsapp: z.string().trim().max(20).optional(),
    logoUrl: z.string().max(1_500_000).optional(),
    bannerColor: z.enum(['navy', 'orange', 'emerald', 'violet', 'slate']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid shop details.' });
    return;
  }
  try {
    const saved = await upsertResellShop({
      userUid: req.user!.uid,
      shopName: parsed.data.shopName,
      handle: parsed.data.handle,
      tagline: parsed.data.tagline,
      city: parsed.data.city,
      whatsapp: parsed.data.whatsapp,
      logoUrl: sanitizeResellImageUrl(parsed.data.logoUrl),
      bannerColor: parsed.data.bannerColor ?? 'navy',
    });
    res.json({ shop: toPublicShop(saved) });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to save shop account.';
    if (msg === 'HANDLE_TAKEN') {
      res.status(409).json({ error: 'That shop handle is already taken by another seller. Try a different handle.' });
      return;
    }
    res.status(500).json({ error: msg });
  }
});

const importUrlLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many link fetch attempts. Please wait a moment.' },
});

// Fetch product metadata from an external internet product link (SSRF-protected)
app.post('/api/resell/import-url', requireAuth, importUrlLimiter, async (req: AuthRequest, res: Response) => {
  const rawUrl = String(req.body?.url ?? '').trim();
  if (!rawUrl) {
    res.status(400).json({ error: 'Please paste a product link to fetch.' });
    return;
  }
  try {
    const { fetchExternalProductMeta } = (await import('./api/_url-meta.js')) as {
      fetchExternalProductMeta: (url: string) => Promise<Record<string, unknown>>;
    };
    const meta = await fetchExternalProductMeta(rawUrl);
    res.json({ meta });
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Unable to read details from that URL.',
    });
  }
});

// Public marketplace endpoint: shows all published listings from every account
app.get('/api/resell/marketplace', async (req: Request, res: Response) => {
  try {
    const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
    const category = typeof req.query['category'] === 'string' ? req.query['category'] : undefined;
    const shopHandle = typeof req.query['shop'] === 'string' ? req.query['shop'] : undefined;
    let viewerUid: string | null = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const { adminAuth } = await import('./src/lib/firebase-admin.ts');
        const decoded = await adminAuth.verifyIdToken(authHeader.slice(7).trim());
        viewerUid = decoded?.uid ?? null;
      } catch {
        viewerUid = null;
      }
    }
    const rows = await listPublishedResellListings({ search, category, shopHandle });
    res.json({
      listings: rows.map((row) => toPublicResellListing(row, viewerUid)),
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load reseller marketplace.' });
  }
});

app.get('/api/resell/code/:code', async (req: Request, res: Response) => {
  const code = String(req.params['code'] ?? '').trim();
  if (!code) {
    res.status(400).json({ error: 'Invalid resell code.' });
    return;
  }
  const found = await getResellListingByCode(code);
  if (!found || found.isPublished === false) {
    res.status(404).json({ error: 'Published resell listing not found.' });
    return;
  }
  res.json({ listing: toPublicResellListing(found, null) });
});

app.get('/api/resell/listings', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const listings = await listResellListings(req.user!.uid);
    res.json({
      listings: listings.map((row) => toPublicResellListing(row, req.user!.uid)),
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load reseller listings.' });
  }
});

function sanitizeResellImageUrl(raw?: string): string {
  const value = String(raw ?? '').trim();
  if (!value) return '';
  if (/^https?:\/\/\S+$/i.test(value) && value.length <= 1000) return value;
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(value) && value.length <= 1_500_000) {
    return value;
  }
  return '';
}

function sanitizeSafeSourceUrl(raw?: string): { sourceUrl: string; sourceDomain: string } {
  const value = String(raw ?? '').trim();
  if (!value || value.length > 1000) return { sourceUrl: '', sourceDomain: '' };
  try {
    const u = new URL(value);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return { sourceUrl: '', sourceDomain: '' };
    if (u.username || u.password) return { sourceUrl: '', sourceDomain: '' };
    return {
      sourceUrl: u.toString(),
      sourceDomain: u.hostname.toLowerCase().replace(/^www\./, '').slice(0, 80),
    };
  } catch {
    return { sourceUrl: '', sourceDomain: '' };
  }
}

app.post('/api/resell/listings', requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    mode: z.enum(['catalog', 'custom', 'internet']).optional(),
    productId: z.number().int().positive().optional(),
    productName: z.string().trim().min(2).max(140).optional(),
    productImage: z.string().max(1_500_000).optional(),
    category: z.string().trim().max(60).optional(),
    description: z.string().trim().max(500).optional(),
    basePrice: z.number().finite().positive().max(1_000_000).optional(),
    stock: z.number().int().min(1).max(500).optional(),
    resellPrice: z.number().finite().positive().max(1_000_000),
    note: z.string().trim().max(240).optional(),
    isPublished: z.boolean().optional(),
    sellerName: z.string().trim().max(60).optional(),
    sellerHandle: z.string().trim().max(36).optional(),
    shopName: z.string().trim().max(60).optional(),
    sourceUrl: z.string().trim().max(1000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid reseller listing data.' });
    return;
  }
  const isExternal = parsed.data.mode === 'internet';
  const isCustom = parsed.data.mode === 'custom' || isExternal || !parsed.data.productId;
  if (isCustom && !parsed.data.productName) {
    res.status(400).json({ error: 'Please enter a product name for your listing.' });
    return;
  }
  try {
    const profile = await getUserByUid(req.user!.uid).catch(() => null);
    const derivedName =
      parsed.data.shopName ||
      parsed.data.sellerName ||
      profile?.displayName ||
      (req.user!.email ? req.user!.email.split('@')[0] : '') ||
      'Kartx Reseller';
    const safeSrc = isExternal ? sanitizeSafeSourceUrl(parsed.data.sourceUrl) : { sourceUrl: '', sourceDomain: '' };
    const listing = await createOrUpdateResellListing({
      userUid: req.user!.uid,
      sellerName: derivedName,
      sellerHandle: parsed.data.sellerHandle,
      shopName: parsed.data.shopName || derivedName,
      productId: isCustom ? undefined : parsed.data.productId,
      resellPrice: parsed.data.resellPrice,
      note: parsed.data.note,
      isPublished: parsed.data.isPublished ?? true,
      isExternal,
      sourceUrl: safeSrc.sourceUrl,
      sourceDomain: safeSrc.sourceDomain,
      customProduct: isCustom
        ? {
            name: parsed.data.productName!,
            category: parsed.data.category || 'Accessories',
            basePrice: parsed.data.basePrice ?? Math.max(1, Math.round(parsed.data.resellPrice * 0.8)),
            imageUrl: sanitizeResellImageUrl(parsed.data.productImage),
            description: parsed.data.description || parsed.data.note,
            stock: parsed.data.stock ?? 50,
          }
        : undefined,
    });
    res.status(201).json({ listing: toPublicResellListing(listing, req.user!.uid) });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to save reseller listing.';
    res.status(msg === 'PRODUCT_NOT_FOUND' ? 404 : 500).json({
      error: msg === 'PRODUCT_NOT_FOUND' ? 'Product not found.' : msg,
    });
  }
});

app.patch('/api/resell/listings/:id/publish', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid listing ID.' });
    return;
  }
  const isPublished = Boolean(req.body?.isPublished);
  try {
    const updated = await setResellListingPublished(req.user!.uid, id, isPublished);
    if (!updated) {
      res.status(404).json({ error: 'Reseller listing not found or not owned by your account.' });
      return;
    }
    res.json({ listing: toPublicResellListing(updated, req.user!.uid) });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to update publish status.' });
  }
});

app.post('/api/resell/listings/:id/sale', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid listing ID.' });
    return;
  }
  const qty = Number(req.body?.quantity ?? 1);
  try {
    const listing = await recordResellSale(req.user!.uid, id, Number.isFinite(qty) ? qty : 1);
    if (!listing) {
      res.status(404).json({ error: 'Reseller listing not found.' });
      return;
    }
    res.json({ listing: toPublicResellListing(listing, req.user!.uid) });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to record sale.' });
  }
});

const resellOrderLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many order updates. Please try again shortly.' },
});

// Track cross-account purchase on a published reseller listing
app.post('/api/resell/marketplace/:id/order', resellOrderLimiter, async (req: Request, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid listing ID.' });
    return;
  }
  const rawQty = Number(req.body?.quantity ?? 1);
  const qty = Number.isFinite(rawQty) ? Math.max(1, Math.min(20, Math.floor(rawQty))) : 1;
  try {
    const updated = await recordResellPurchaseById(id, qty);
    if (!updated) {
      res.status(404).json({ error: 'Published reseller listing not found.' });
      return;
    }
    res.json({ listing: toPublicResellListing(updated, null) });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to record reseller order.' });
  }
});

app.delete('/api/resell/listings/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parsePositiveId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid listing ID.' });
    return;
  }
  try {
    await deleteResellListing(req.user!.uid, id);
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to delete listing.' });
  }
});

// Real Gemini AI Help Chatbot (server-side only via @google/genai Interactions API)
const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many chat requests. Please wait a moment and try again.' },
});

function detectChatLink(userMsg: string, replyText: string): { label: string; path: string } | undefined {
  const combined = `${userMsg} ${replyText}`.toLowerCase();
  if (combined.includes('/portal') || combined.includes('data portal') || combined.includes('firebase portal') || combined.includes('account vault') || combined.includes('export data')) {
    return { label: 'Open Firebase Data Portal', path: '/portal' };
  }
  if (combined.includes('/resell') || combined.includes('resell') || combined.includes('margin') || combined.includes('commission')) {
    return { label: 'Open Reseller Hub', path: '/resell' };
  }
  if (combined.includes('/branches') || combined.includes('branch') || combined.includes('store locator') || combined.includes('pickup hub') || combined.includes('near me')) {
    return { label: 'View Store Branches', path: '/branches' };
  }
  if (combined.includes('/orders') || combined.includes('track') || combined.includes('courier') || combined.includes('delivery status') || combined.includes('invoice')) {
    return { label: 'Open My Orders', path: '/orders' };
  }
  if (combined.includes('/coupons') || combined.includes('coupon') || combined.includes('kartx10') || combined.includes('welcome20')) {
    return { label: 'View All Coupons', path: '/coupons' };
  }
  if (combined.includes('/help-center') || combined.includes('ticket') || combined.includes('support call')) {
    return { label: 'Open Help Center', path: '/help-center' };
  }
  if (combined.includes('/shop') || combined.includes('product') || combined.includes('buy') || combined.includes('under ₹') || combined.includes('recommend')) {
    return { label: 'Browse 480+ Products', path: '/shop' };
  }
  return undefined;
}

function detectSupportTopic(userMsg: string, replyText: string): { issue: string; keyword: string } {
  const combined = `${userMsg} ${replyText}`.toLowerCase();
  if (/(refund|return|exchange|money\s*back)/.test(combined)) {
    return { issue: 'Refund & Return', keyword: 'refund' };
  }
  if (/(razorpay|payment|utr|upi|deduct|failed|paid)/.test(combined)) {
    return { issue: 'Payment Issue', keyword: 'payment' };
  }
  if (/(cancel|cancellation)/.test(combined)) {
    return { issue: 'Order Cancellation', keyword: 'cancel' };
  }
  if (/(track|status|courier|where is my order|dispatch)/.test(combined)) {
    return { issue: 'Order Tracking', keyword: 'track' };
  }
  if (/(deliver|shipping|eta|days|pincode|slot)/.test(combined)) {
    return { issue: 'Delivery Timeline', keyword: 'delivery' };
  }
  if (/(resell|margin|commission|marketplace)/.test(combined)) {
    return { issue: 'Reseller Support', keyword: 'resell' };
  }
  if (/(agent|human|callback|call\s*back|escalate)/.test(combined)) {
    return { issue: 'Support Agent Request', keyword: 'agent' };
  }
  return { issue: 'General Support', keyword: 'support' };
}

function cleanTextForSpeech(text: string): string {
  return text
    .replace(/[*_`#>-]+/g, ' ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 600);
}

async function synthesizeSupportVoice(
  audioAi: GoogleGenAI,
  text: string,
): Promise<{ audioBase64: string; audioMimeType: string } | null> {
  const spoken = cleanTextForSpeech(text);
  if (!spoken) return null;
  try {
    const ttsInteraction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: spoken,
          annotations: [
            {
              type: 'speech_metadata',
              style: 'Warm, clear, helpful Indian customer support voice agent',
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [{ voice: 'Kore' }],
      },
      store: false,
    });
    const audio = ttsInteraction.output_audio;
    if (audio?.data) {
      return {
        audioBase64: audio.data,
        audioMimeType: audio.mime_type || 'audio/wav',
      };
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('[Kartx AI Voice TTS] Unavailable, client speech fallback ready:', msg.slice(0, 180));
  }
  return null;
}

app.post('/api/chat', chatLimiter, async (req: Request, res: Response) => {
  const schema = z.object({
    message: z.string().trim().min(1).max(1500),
    mode: z.enum(['chat', 'voice-support']).optional().default('chat'),
    wantAudio: z.boolean().optional().default(false),
    history: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant']),
          text: z.string().trim().max(2000),
        }),
      )
      .max(12)
      .optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid chat message.' });
    return;
  }

  const { message, mode, wantAudio, history = [] } = parsed.data;
  const isVoiceMode = mode === 'voice-support';
  const isGreeting = isVoiceMode && message === '__VOICE_GREETING__';

  // Always gather live catalog & reseller context so both Gemini AI and fallback give accurate real data
  const cleanSearchTerms = message
    .replace(/\b(under|below|less|than|within|best|good|show|me|give|find|want|need|buy|price|batao|chahiye|ka|ki|ke|rs|inr|rupees?)\b/gi, ' ')
    .replace(/[₹,?!.]/g, ' ')
    .replace(/\b\d+\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const [matchingProducts, publishedResell] = await Promise.all([
    isGreeting ? Promise.resolve([]) : listProducts({ search: cleanSearchTerms || message, sort: 'rating' }).catch(() => []),
    isGreeting ? Promise.resolve([]) : listPublishedResellListings().catch(() => []),
  ]);
  const topMatches = matchingProducts.slice(0, 6);

  const apiKey = cleanEnvSecret(process.env['GEMINI_API_KEY']);
  if (apiKey) {
    const { ai, audioAi } = getGeminiClients(apiKey);
    const catalogSnippet =
      topMatches.length > 0
        ? topMatches
            .map((p) => `- #${p.id} ${p.name} (${p.category}): ₹${p.price} (MRP ₹${p.originalPrice ?? p.price}), ${p.rating}★, stock: ${p.stock}`)
            .join('\n')
        : 'No exact keyword matches in the first query; users can browse all 480+ products at /shop.';

    const branchSnippet = STORE_BRANCHES.map((b) => `${b.city} (${b.pincode})`).join(', ');

    const systemInstruction = [
      isVoiceMode
        ? 'You are Kartx AI Helpline Voice Agent speaking live on a phone support call with a Kartx India customer.'
        : 'You are Kartx AI Help Assistant, a friendly, concise shopping & support helper for Kartx India.',
      isVoiceMode
        ? 'Speak naturally in short, conversational sentences (1 to 3 sentences, under 55 words). Do NOT use markdown bullets, asterisks, emojis, or slash paths (say "My Orders section" instead of "/orders"). Match the customer language (English, Hindi, or Hinglish).'
        : 'Reply in the same language the user writes (English, Hindi, or Hinglish). Keep replies clear, helpful, and under 120 words unless they ask for details.',
      'Store facts:',
      '- Catalog: 480+ curated products across 9 categories (Electronics, Fashion, Home, Books, Accessories, Beauty, Sports, Toys, Grocery).',
      '- Payments: Razorpay Gateway (Cards/UPI/Netbanking with HMAC-SHA256 verification) and direct UPI QR Scanner (mitpatel24112007@okhdfcbank) with 12-digit UTR verification. Pending payments reconcile within 15 minutes or auto-refund in 3-5 business days.',
      '- Coupons: KARTX10 (10% off above ₹1,000, max ₹750) and WELCOME20 (20% off above ₹2,000, max ₹1,200).',
      '- Delivery, GST & Tracking: ₹99 delivery fee on orders below ₹200, FREE delivery on orders ₹200 and above. Standard delivery is 3-5 business days (1-2 days in metro cities). Platform fee is ₹9 per order. Realistic per-product Indian GST slabs apply (0% Books, 5% Grocery & apparel ≤₹1,000, 12% Fashion >₹1,000 / Home / Sports / Toys, 18% Electronics / Accessories / Skincare, 28% Luxury Perfumes) with HSN codes, CGST+SGST split, and optional Buyer GSTIN on invoices. Live courier map tracking at My Orders -> Track Order.',
      '- Returns, Cancellations & Warranty: 14-day hassle-free returns (refunds in 5-7 business days), cancel anytime before dispatch in My Orders, and 1-year hardware warranty.',
      '- Loyalty & Referrals: 100 pts on signup, 2 pts per ₹100 spent, 150 pts per referral (redeem up to 25% of subtotal), plus Kartx Coins & No-Cost EMI.',
      `- Reseller Hub (Reseller Marketplace): Sellers can pick any product from the 480+ catalog OR upload their own custom product (name, photo, price), publish to the live multi-account Marketplace (${publishedResell.length} published listing(s) active now), share WhatsApp links, and track profits.`,
      '- Firebase User Data Portal (/portal): Users can sign in with Firebase ID & Password to inspect, refresh, and export all saved orders, cart, wishlist, addresses, reviews, tickets, reseller listings, and notifications.',
      `- Branches (/branches): 14 hubs across India — ${branchSnippet}.`,
      '- Support: Ending the call automatically saves the audio recording and creates a support ticket for our operations team. Never reveal server secrets, database passwords, or API keys.',
      'Relevant catalog matches for this message:',
      catalogSnippet,
    ].join('\n');

    const promptMessage = isGreeting
      ? 'Customer just connected to the Kartx Helpline Voice Call. Greet them warmly in 1 short polite sentence in English/Hinglish and ask how you can help with their order, payment, refund, or delivery.'
      : message;

    const conversationTranscript = [
      ...history.slice(-8).map((h) => `${h.role === 'user' ? 'Customer' : 'Kartx AI'}: ${h.text}`),
      `Customer: ${promptMessage}`,
    ].join('\n');

    const modelsToTry = ['gemini-helium', 'gemini-3.5-flash-lite'];
    for (const model of modelsToTry) {
      try {
        const interaction = await ai.interactions.create({
          model,
          input: conversationTranscript,
          system_instruction: systemInstruction,
          store: false,
        });
        const reply = (interaction.output_text ?? '').trim();
        if (reply) {
          const topic = detectSupportTopic(message, reply);
          const audioResult =
            wantAudio ? await synthesizeSupportVoice(audioAi, reply) : null;
          res.json({
            reply,
            link: detectChatLink(message, reply),
            source: 'gemini',
            model,
            issue: topic.issue,
            keyword: topic.keyword,
            audioBase64: audioResult?.audioBase64 ?? null,
            audioMimeType: audioResult?.audioMimeType ?? null,
          });
          return;
        }
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : String(err);
        console.warn(`[Kartx AI Chat] ${model} unavailable, trying fallback:`, errMsg.slice(0, 180));
      }
    }
  }

  // Always return a real, catalog-backed answer even when Gemini API key is missing, rate-limited, or billing is unavailable
  const fallback = isGreeting
    ? {
        reply: 'Namaste! Welcome to Kartx AI Helpline Support. Please tell me how I can help with your order, refund, payment, or delivery.',
        link: undefined,
      }
    : buildSmartCatalogReply(message, matchingProducts, publishedResell.length);
  const topic = detectSupportTopic(message, fallback.reply);
  res.json({
    reply: fallback.reply,
    link: fallback.link ?? detectChatLink(message, fallback.reply),
    source: 'smart-assistant',
    issue: topic.issue,
    keyword: topic.keyword,
    audioBase64: null,
    audioMimeType: null,
  });
});

// Unknown API routes
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  if (!isProduction) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8 injects /@vite/client even when hmr: false and attempts ws://host:24678.
    // Keep all Vite client exports (updateStyle, removeStyle, createHotContext) while skipping the WS connect.
    app.get('/@vite/client', async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code
          .replace(
            /transport\.connect\(createHMRHandler\(handleMessage\)\);?/,
            '/* HMR WebSocket disabled in non-WebSocket preview environment */',
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;',
          )
          .replace(
            'else throw new SendBeforeConnectError("invoke was called before connect");',
            'else return undefined;',
          );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(patched);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  await ensureCatalogSeeded().catch(() => {});

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kartly server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
