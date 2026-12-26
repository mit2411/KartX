import crypto from 'node:crypto';
import type { OrderItemSnapshot, ShippingAddress } from './schema.ts';
import {
  SAMPLE_CATEGORIES,
  SAMPLE_COUPONS,
  SAMPLE_PRODUCTS,
  WAREHOUSE_COORDS,
} from './seed-data.ts';
import { generateExtraCatalogProducts, TARGET_CATALOG_SIZE } from './catalog-generator.ts';
import { DEFAULT_SITE_PAGES } from '../lib/sitePages.ts';
import { STORE_BRANCHES } from '../lib/branches.ts';
import {
  emitAdminAlert,
  emitReviewEvent,
  emitToOrder,
  emitToUser,
} from '../lib/realtime.ts';
import {
  getAdminContacts,
  sendEmailResend,
  sendSmsAuto,
  sendWhatsAppAuto,
  type CommsResult,
} from '../lib/comms.ts';

const ADMIN_EMAILS = new Set(['mitpatel24112007@gmail.com']);

interface MemUser {
  id: number;
  uid: string;
  email: string;
  phone: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  address: string | null;
  role: string;
  loyaltyPoints: number;
  referralCode: string | null;
  referredBy: string | null;
  referralCount: number;
  createdAt: Date;
}

interface MemCategory {
  id: number;
  name: string;
  slug: string;
  imageUrl: string;
  description: string;
}

interface MemProduct {
  id: number;
  slug: string;
  name: string;
  description: string;
  price: number;
  originalPrice: number | null;
  imageUrl: string;
  stock: number;
  category: string;
  specs: string;
  rating: number;
  reviewCount: number;
  isFeatured: boolean;
  createdAt: Date;
}

interface MemCartItem {
  id: number;
  userUid: string;
  productId: number;
  quantity: number;
  updatedAt: Date;
}

interface MemOrder {
  id: number;
  userUid: string;
  items: OrderItemSnapshot[];
  subtotalAmount: number;
  discountAmount: number;
  giftWrapFee: number;
  deliveryFee?: number;
  platformFee?: number;
  gstAmount?: number;
  loyaltyPointsUsed: number;
  loyaltyPointsEarned: number;
  couponCode: string | null;
  giftWrap: boolean;
  giftMessage: string | null;
  deliverySlot: string | null;
  totalAmount: number;
  shippingAddress: ShippingAddress;
  paymentStatus: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  razorpaySignature: string | null;
  deliveryStatus: string;
  trackingId: string | null;
  warehouseLat: number;
  warehouseLng: number;
  deliveryLat: number | null;
  deliveryLng: number | null;
  paymentMode: string;
  createdAt: Date;
}

interface MemOrderTracking {
  id: number;
  orderId: number;
  status: string;
  locationLat: number;
  locationLng: number;
  note: string;
  timestamp: Date;
}

interface MemWishlistItem {
  id: number;
  userUid: string;
  productId: number;
  savedPrice: number;
  createdAt: Date;
}

interface MemReview {
  id: number;
  productId: number;
  userUid: string;
  userName: string;
  userAvatar: string | null;
  rating: number;
  comment: string;
  createdAt: Date;
  updatedAt: Date;
}

interface MemQuestion {
  id: number;
  productId: number;
  userUid: string;
  userName: string;
  question: string;
  answer: string | null;
  createdAt: Date;
}

interface MemAddress {
  id: number;
  userUid: string;
  label: string;
  fullName: string;
  line1: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  lat: number | null;
  lng: number | null;
  isDefault: boolean;
  createdAt: Date;
}

interface MemCoupon {
  id: number;
  code: string;
  description: string;
  discountPercent: number;
  maxDiscount: number;
  minOrder: number;
  expiresAt: Date;
  active: boolean;
}

interface MemNotification {
  id: number;
  userUid: string;
  title: string;
  message: string;
  type: string;
  link: string | null;
  read: boolean;
  createdAt: Date;
}

interface MemStockAlert {
  id: number;
  userUid: string;
  productId: number;
  email: string;
  notified: boolean;
  createdAt: Date;
}

interface MemContactMessage {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: Date;
}

interface MemHelpTicket {
  id: number;
  userUid: string;
  subject: string;
  message: string;
  status: string;
  createdAt: Date;
}

interface MemCallRecording {
  id: number;
  userUid: string;
  ticketId: number | null;
  recordingUrl: string;
  duration: number;
  mimeType: string;
  transcriptKeywords: string | null;
  audioData: string | null;
  createdAt: Date;
}

interface MemMessageLog {
  id: number;
  userUid: string | null;
  channel: string;
  recipient: string;
  content: string;
  status: string;
  sentAt: Date;
}

interface MemTrackingSession {
  id: number;
  orderId: number;
  courierLat: number;
  courierLng: number;
  etaMinutes: number;
  updatedAt: Date;
}

interface MemPushSubscription {
  id: number;
  userUid: string;
  endpoint: string;
  keys: Record<string, string>;
  createdAt: Date;
}

interface MemAdminAlert {
  id: number;
  type: string;
  referenceId: number;
  message: string;
  read: boolean;
  createdAt: Date;
}

interface MemSitePage {
  id: number;
  slug: string;
  title: string;
  contentHtml: string;
  updatedAt: Date;
}

export interface MemResellShop {
  userUid: string;
  handle: string;
  shopName: string;
  tagline: string;
  city: string;
  whatsapp: string;
  logoUrl: string;
  bannerColor: string;
  createdAt: Date;
  updatedAt: Date;
}

interface MemResellListing {
  id: number;
  userUid: string;
  sellerName: string;
  sellerHandle: string;
  shopName: string;
  resellCode: string;
  isPublished: boolean;
  productId: number;
  productName: string;
  productImage: string;
  category: string;
  basePrice: number;
  resellPrice: number;
  profitPerUnit: number;
  soldCount: number;
  totalEarned: number;
  note: string;
  description?: string;
  stock?: number;
  isCustom?: boolean;
  isExternal?: boolean;
  sourceUrl?: string;
  sourceDomain?: string;
  createdAt: Date;
}

// In-memory store — used automatically when PostgreSQL env vars are not configured.
const nowBase = Date.now();
const ORIGINAL_MEM_PRODUCTS: MemProduct[] = SAMPLE_PRODUCTS.map((p, idx) => ({
  id: idx + 1,
  slug: p.slug,
  name: p.name,
  description: p.description,
  price: p.price,
  originalPrice: p.originalPrice ?? null,
  imageUrl: p.imageUrl,
  stock: p.stock,
  category: p.category,
  specs: p.specs,
  rating: p.rating,
  reviewCount: p.reviewCount,
  isFeatured: p.isFeatured,
  createdAt: new Date(nowBase - (SAMPLE_PRODUCTS.length - idx) * 60_000),
}));
const EXTRA_MEM_PRODUCTS: MemProduct[] = generateExtraCatalogProducts(
  ORIGINAL_MEM_PRODUCTS.length,
  TARGET_CATALOG_SIZE,
).map((p) => ({
  id: p.id,
  slug: p.slug,
  name: p.name,
  description: p.description,
  price: p.price,
  originalPrice: p.originalPrice ?? null,
  imageUrl: p.imageUrl,
  stock: p.stock,
  category: p.category,
  specs: p.specs,
  rating: p.rating,
  reviewCount: p.reviewCount,
  isFeatured: p.isFeatured,
  createdAt: p.createdAt,
}));
const INITIAL_ALL_MEM_PRODUCTS: MemProduct[] = [...ORIGINAL_MEM_PRODUCTS, ...EXTRA_MEM_PRODUCTS];

const state = {
  users: [] as MemUser[],
  categories: SAMPLE_CATEGORIES.map((c, idx) => ({
    id: idx + 1,
    name: c.name,
    slug: c.slug,
    imageUrl: c.imageUrl,
    description: c.description,
  })) as MemCategory[],
  products: INITIAL_ALL_MEM_PRODUCTS as MemProduct[],
  resellShops: [] as MemResellShop[],
  resellListings: [] as MemResellListing[],
  cartItems: [] as MemCartItem[],
  orders: [] as MemOrder[],
  orderTracking: [] as MemOrderTracking[],
  wishlist: [] as MemWishlistItem[],
  reviews: [] as MemReview[],
  productQuestions: [] as MemQuestion[],
  addresses: [] as MemAddress[],
  coupons: SAMPLE_COUPONS.map((c, idx) => ({
    id: idx + 1,
    code: c.code,
    description: c.description,
    discountPercent: c.discountPercent,
    maxDiscount: c.maxDiscount,
    minOrder: c.minOrder,
    expiresAt: c.expiresAt,
    active: c.active,
  })) as MemCoupon[],
  notifications: [] as MemNotification[],
  stockAlerts: [] as MemStockAlert[],
  contactMessages: [] as MemContactMessage[],
  helpTickets: [] as MemHelpTicket[],
  callRecordings: [] as MemCallRecording[],
  messageLogs: [] as MemMessageLog[],
  trackingSessions: [] as MemTrackingSession[],
  pushSubscriptions: [] as MemPushSubscription[],
  adminAlerts: [] as MemAdminAlert[],
  sitePages: DEFAULT_SITE_PAGES.map((p, idx) => ({
    id: idx + 1,
    slug: p.slug,
    title: p.title,
    contentHtml: p.contentHtml,
    updatedAt: new Date(),
  })) as MemSitePage[],
  appSettings: new Map<string, string>(),
  seq: {
    user: 1,
    product: INITIAL_ALL_MEM_PRODUCTS.length + 1,
    resell: 1,
    cart: 1,
    order: 1,
    tracking: 1,
    wishlist: 1,
    review: 1,
    question: 1,
    address: 1,
    notification: 1,
    stockAlert: 1,
    contact: 1,
    ticket: 1,
    recording: 1,
    messageLog: 1,
    trackingSession: 1,
    pushSub: 1,
    adminAlert: 1,
    sitePage: DEFAULT_SITE_PAGES.length + 1,
  },
};

function generateReferralCode(nameOrUid: string): string {
  const prefix = nameOrUid
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4)
    .padEnd(4, 'K');
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `KRT-${prefix}-${suffix}`;
}

function generateTrackingId(): string {
  return `KRT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function recomputeProductRating(productId: number) {
  const all = state.reviews.filter((r) => r.productId === productId);
  const avg = all.reduce((s, r) => s + r.rating, 0) / Math.max(1, all.length);
  const nextRating = all.length > 0 ? Number(avg.toFixed(1)) : 4.5;
  const prod = state.products.find((p) => p.id === productId);
  if (prod) {
    prod.rating = nextRating;
    prod.reviewCount = all.length;
  }
  return { rating: nextRating, reviewCount: all.length };
}

function stripRecordingAudio(r: MemCallRecording) {
  return {
    id: r.id,
    userUid: r.userUid,
    ticketId: r.ticketId,
    recordingUrl: r.recordingUrl,
    duration: r.duration,
    mimeType: r.mimeType,
    transcriptKeywords: r.transcriptKeywords,
    createdAt: r.createdAt,
  };
}

export const memoryStore = {
  async ensureRuntimeSchema() {},
  async ensureCatalogSeeded() {},

  async createNotification(params: {
    userUid: string;
    title: string;
    message: string;
    type?: string;
    link?: string | null;
  }) {
    const note: MemNotification = {
      id: state.seq.notification++,
      userUid: params.userUid,
      title: params.title,
      message: params.message,
      type: params.type ?? 'info',
      link: params.link ?? null,
      read: false,
      createdAt: new Date(),
    };
    state.notifications.push(note);
    emitToUser(params.userUid, 'notification', note);
    return note;
  },

  async upsertUserProfile(params: {
    uid: string;
    email: string;
    phone?: string | null;
    displayName?: string | null;
    avatarUrl?: string | null;
    address?: string | null;
    referredByCode?: string | null;
  }) {
    const cleanEmail = params.email.trim();
    const cleanPhone = params.phone?.trim() || null;
    const cleanName = params.displayName?.trim() || null;
    const cleanAvatar = params.avatarUrl?.trim() || null;
    const cleanAddress = params.address?.trim() || null;
    const isAdminEmail = ADMIN_EMAILS.has(cleanEmail.toLowerCase());

    const current = state.users.find((u) => u.uid === params.uid);
    if (current) {
      current.email = cleanEmail || current.email;
      current.phone = cleanPhone ?? current.phone;
      current.displayName = cleanName ?? current.displayName;
      current.avatarUrl = cleanAvatar ?? current.avatarUrl;
      current.address = cleanAddress ?? current.address;
      current.referralCode =
        current.referralCode || generateReferralCode(cleanName || cleanEmail || params.uid);
      current.role = isAdminEmail ? 'admin' : current.role;
      return { ...current };
    }

    const normalizedRef = params.referredByCode?.trim().toUpperCase();
    const validReferrer = normalizedRef
      ? state.users.find((u) => u.referralCode === normalizedRef && u.uid !== params.uid) ?? null
      : null;

    const created: MemUser = {
      id: state.seq.user++,
      uid: params.uid,
      email: cleanEmail,
      phone: cleanPhone,
      displayName: cleanName || (cleanEmail ? cleanEmail.split('@')[0] : 'Kartx Member'),
      avatarUrl: cleanAvatar,
      address: cleanAddress,
      role: isAdminEmail ? 'admin' : 'customer',
      loyaltyPoints: validReferrer ? 200 : 100,
      referralCode: generateReferralCode(cleanName || cleanEmail || params.uid),
      referredBy: validReferrer ? normalizedRef ?? null : null,
      referralCount: 0,
      createdAt: new Date(),
    };
    state.users.push(created);

    if (validReferrer) {
      validReferrer.loyaltyPoints += 150;
      validReferrer.referralCount += 1;
      await memoryStore.createNotification({
        userUid: validReferrer.uid,
        title: 'Referral bonus credited',
        message: `${created.displayName ?? 'A friend'} joined Kartx with your referral code. You earned 150 loyalty points.`,
        type: 'reward',
        link: '/profile',
      });
    }

    await memoryStore.createNotification({
      userUid: created.uid,
      title: 'Welcome to Kartx',
      message: validReferrer
        ? 'Your account is ready with 200 welcome loyalty points (includes referral bonus).'
        : 'Your account is ready with 100 welcome loyalty points. Shop smart, live better.',
      type: 'welcome',
      link: '/coupons',
    });

    return { ...created };
  },

  async getUserByUid(uid: string) {
    const found = state.users.find((u) => u.uid === uid);
    return found ? { ...found } : null;
  },

  async updateUserProfile(
    uid: string,
    fields: {
      displayName?: string;
      phone?: string | null;
      avatarUrl?: string | null;
      address?: string | null;
    },
  ) {
    const current = state.users.find((u) => u.uid === uid);
    if (!current) return null;
    if (fields.displayName !== undefined) current.displayName = fields.displayName.trim();
    if (fields.phone !== undefined) current.phone = fields.phone?.trim() || null;
    if (fields.avatarUrl !== undefined) current.avatarUrl = fields.avatarUrl?.trim() || null;
    if (fields.address !== undefined) current.address = fields.address?.trim() || null;
    return { ...current };
  },

  async listCategories() {
    return [...state.categories].sort((a, b) => a.id - b.id);
  },

  async listProducts(filters?: {
    search?: string;
    category?: string;
    minPrice?: number;
    maxPrice?: number;
    minRating?: number;
    sort?: string;
    inStockOnly?: boolean;
  }) {
    let rows = [...state.products];
    if (filters?.category && filters.category !== 'All') {
      const cat = filters.category.trim().toLowerCase();
      const catSpace = cat.replace(/-/g, ' ');
      const catAmp = cat.replace(/-/g, ' & ');
      rows = rows.filter((p) => {
        const pc = p.category.toLowerCase();
        return pc === cat || pc === catSpace || pc === catAmp || pc.includes(catSpace);
      });
    }
    if (filters?.search && filters.search.trim().length > 0) {
      const q = filters.search.trim().toLowerCase();
      const tokens = q.split(/\s+/).filter(Boolean);
      rows = rows.filter((p) => {
        const hay = `${p.name} ${p.category} ${p.specs} ${p.description}`.toLowerCase();
        return tokens.every((tok) => hay.includes(tok));
      });
    }
    if (typeof filters?.minPrice === 'number' && filters.minPrice > 0) {
      rows = rows.filter((p) => p.price >= filters.minPrice!);
    }
    if (typeof filters?.maxPrice === 'number' && filters.maxPrice > 0) {
      rows = rows.filter((p) => p.price <= filters.maxPrice!);
    }
    if (typeof filters?.minRating === 'number' && filters.minRating > 0) {
      rows = rows.filter((p) => p.rating >= filters.minRating!);
    }
    if (filters?.inStockOnly) {
      rows = rows.filter((p) => p.stock > 0);
    }

    rows.sort((a, b) => {
      if (filters?.sort === 'price_asc') return a.price - b.price || a.id - b.id;
      if (filters?.sort === 'price_desc') return b.price - a.price || a.id - b.id;
      if (filters?.sort === 'rating') return b.rating - a.rating || b.reviewCount - a.reviewCount || a.id - b.id;
      if (filters?.sort === 'newest')
        return b.createdAt.getTime() - a.createdAt.getTime() || a.id - b.id;
      return Number(b.isFeatured) - Number(a.isFeatured) || a.id - b.id;
    });
    return rows;
  },

  async listProductsPaged(filters?: {
    search?: string;
    category?: string;
    minPrice?: number;
    maxPrice?: number;
    minRating?: number;
    sort?: string;
    inStockOnly?: boolean;
    page?: number;
    limit?: number;
  }) {
    const matched = await memoryStore.listProducts(filters);
    const totalCount = matched.length;
    const limit = Math.min(500, Math.max(1, Math.floor(filters?.limit ?? 24)));
    const totalPages = Math.max(1, Math.ceil(totalCount / limit));
    const page = Math.min(totalPages, Math.max(1, Math.floor(filters?.page ?? 1)));
    const start = (page - 1) * limit;
    return {
      products: matched.slice(start, start + limit),
      totalCount,
      catalogTotal: state.products.length,
      page,
      limit,
      totalPages,
    };
  },

  async getProductById(id: number) {
    const found = state.products.find((p) => p.id === id);
    return found ? { ...found } : null;
  },

  async getResellShopByUid(userUid: string) {
    const found = state.resellShops.find((s) => s.userUid === userUid);
    if (!found) return null;
    const listings = state.resellListings.filter((r) => r.userUid === userUid);
    return {
      ...found,
      productCount: listings.filter((r) => r.isPublished !== false).length,
      totalListings: listings.length,
      totalOrders: listings.reduce((acc, r) => acc + r.soldCount, 0),
    };
  },

  async getResellShopByHandle(rawHandle: string) {
    const clean = rawHandle.trim().toLowerCase().replace(/^@+/, '');
    if (!clean) return null;
    const found = state.resellShops.find((s) => s.handle.toLowerCase() === clean);
    if (!found) return null;
    const listings = state.resellListings.filter(
      (r) => r.userUid === found.userUid && r.isPublished !== false,
    );
    return {
      ...found,
      productCount: listings.length,
      totalOrders: listings.reduce((acc, r) => acc + r.soldCount, 0),
    };
  },

  async listResellShops() {
    return state.resellShops
      .map((shop) => {
        const published = state.resellListings.filter(
          (r) => r.userUid === shop.userUid && r.isPublished !== false,
        );
        return {
          ...shop,
          productCount: published.length,
          totalOrders: published.reduce((acc, r) => acc + r.soldCount, 0),
        };
      })
      .sort((a, b) => b.productCount - a.productCount || b.updatedAt.getTime() - a.updatedAt.getTime());
  },

  async upsertResellShop(params: {
    userUid: string;
    handle?: string;
    shopName: string;
    tagline?: string;
    city?: string;
    whatsapp?: string;
    logoUrl?: string;
    bannerColor?: string;
  }) {
    const cleanName = params.shopName.trim().slice(0, 60);
    if (cleanName.length < 2) throw new Error('Shop name must be at least 2 characters.');
    const rawHandle = (params.handle || cleanName)
      .toLowerCase()
      .replace(/^@+/, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);
    const baseHandle = rawHandle.length >= 2 ? rawHandle : `shop-${params.userUid.slice(0, 6).toLowerCase()}`;

    const existing = state.resellShops.find((s) => s.userUid === params.userUid);
    const takenByOther = (candidate: string) =>
      state.resellShops.some((s) => s.handle.toLowerCase() === candidate.toLowerCase() && s.userUid !== params.userUid);

    let finalHandle = baseHandle;
    if (takenByOther(finalHandle)) {
      if (params.handle && params.handle.trim()) {
        throw new Error('HANDLE_TAKEN');
      }
      let n = 2;
      while (takenByOther(`${baseHandle}-${n}`)) n++;
      finalHandle = `${baseHandle}-${n}`.slice(0, 36);
    }

    const allowedBanners = new Set(['navy', 'orange', 'emerald', 'violet', 'slate']);
    const bannerColor = allowedBanners.has(String(params.bannerColor || '')) ? String(params.bannerColor) : 'navy';
    const cleanWhatsapp = String(params.whatsapp || '').replace(/[^\d+]/g, '').slice(0, 16);
    const now = new Date();

    if (existing) {
      existing.handle = finalHandle;
      existing.shopName = cleanName;
      existing.tagline = String(params.tagline ?? existing.tagline).trim().slice(0, 140);
      existing.city = String(params.city ?? existing.city).trim().slice(0, 50);
      existing.whatsapp = params.whatsapp !== undefined ? cleanWhatsapp : existing.whatsapp;
      existing.logoUrl = params.logoUrl !== undefined ? params.logoUrl : existing.logoUrl;
      existing.bannerColor = bannerColor;
      existing.updatedAt = now;
      for (const item of state.resellListings) {
        if (item.userUid === params.userUid) {
          item.sellerHandle = existing.handle;
          item.shopName = existing.shopName;
          item.sellerName = existing.shopName;
        }
      }
      const listings = state.resellListings.filter((r) => r.userUid === params.userUid);
      return {
        ...existing,
        productCount: listings.filter((r) => r.isPublished !== false).length,
        totalListings: listings.length,
        totalOrders: listings.reduce((acc, r) => acc + r.soldCount, 0),
      };
    }

    const created: MemResellShop = {
      userUid: params.userUid,
      handle: finalHandle,
      shopName: cleanName,
      tagline: String(params.tagline ?? '').trim().slice(0, 140),
      city: String(params.city ?? '').trim().slice(0, 50),
      whatsapp: cleanWhatsapp,
      logoUrl: String(params.logoUrl ?? ''),
      bannerColor,
      createdAt: now,
      updatedAt: now,
    };
    state.resellShops.push(created);
    for (const item of state.resellListings) {
      if (item.userUid === params.userUid) {
        item.sellerHandle = created.handle;
        item.shopName = created.shopName;
        item.sellerName = created.shopName;
      }
    }
    return {
      ...created,
      productCount: state.resellListings.filter((r) => r.userUid === params.userUid && r.isPublished !== false).length,
      totalListings: state.resellListings.filter((r) => r.userUid === params.userUid).length,
      totalOrders: 0,
    };
  },

  async listResellListings(userUid: string) {
    const shop = state.resellShops.find((s) => s.userUid === userUid);
    return state.resellListings
      .filter((r) => r.userUid === userUid)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((r) => ({
        ...r,
        sellerHandle: shop?.handle || r.sellerHandle,
        shopName: shop?.shopName || r.shopName || r.sellerName,
        shopCity: shop?.city || '',
        shopWhatsapp: shop?.whatsapp || '',
        shopLogo: shop?.logoUrl || '',
        shopBanner: shop?.bannerColor || 'navy',
      }));
  },

  async listPublishedResellListings(options?: { search?: string; category?: string; shopHandle?: string }) {
    const q = (options?.search ?? '').trim().toLowerCase();
    const cat = (options?.category ?? '').trim().toLowerCase();
    const handleFilter = (options?.shopHandle ?? '').trim().toLowerCase().replace(/^@+/, '');
    return state.resellListings
      .filter((r) => r.isPublished !== false)
      .map((r) => {
        const shop = state.resellShops.find((s) => s.userUid === r.userUid);
        return {
          ...r,
          sellerHandle: shop?.handle || r.sellerHandle,
          shopName: shop?.shopName || r.shopName || r.sellerName,
          shopCity: shop?.city || '',
          shopWhatsapp: shop?.whatsapp || '',
          shopLogo: shop?.logoUrl || '',
          shopBanner: shop?.bannerColor || 'navy',
        };
      })
      .filter((r) => {
        if (handleFilter && r.sellerHandle.toLowerCase() !== handleFilter) return false;
        if (cat && cat !== 'all' && r.category.toLowerCase() !== cat) return false;
        if (!q) return true;
        return (
          r.productName.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q) ||
          r.sellerName.toLowerCase().includes(q) ||
          r.shopName.toLowerCase().includes(q) ||
          r.sellerHandle.toLowerCase().includes(q) ||
          r.resellCode.toLowerCase().includes(q) ||
          (r.sourceDomain ?? '').toLowerCase().includes(q) ||
          r.note.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  },

  async getResellListingByCode(code: string) {
    const clean = code.trim().toUpperCase();
    if (!clean) return null;
    const found = state.resellListings.find((r) => r.resellCode.toUpperCase() === clean);
    if (!found) return null;
    const shop = state.resellShops.find((s) => s.userUid === found.userUid);
    return {
      ...found,
      sellerHandle: shop?.handle || found.sellerHandle,
      shopName: shop?.shopName || found.shopName || found.sellerName,
      shopCity: shop?.city || '',
      shopWhatsapp: shop?.whatsapp || '',
      shopLogo: shop?.logoUrl || '',
      shopBanner: shop?.bannerColor || 'navy',
    };
  },

  async createOrUpdateResellListing(params: {
    userUid: string;
    sellerName?: string;
    sellerHandle?: string;
    shopName?: string;
    productId?: number;
    resellPrice: number;
    note?: string;
    isPublished?: boolean;
    isExternal?: boolean;
    sourceUrl?: string;
    sourceDomain?: string;
    customProduct?: {
      name: string;
      category: string;
      basePrice: number;
      imageUrl?: string;
      description?: string;
      stock?: number;
    };
  }) {
    // Auto-ensure every seller has their own shop account on first publish
    let shop = state.resellShops.find((s) => s.userUid === params.userUid);
    const desiredName = (params.shopName || params.sellerName || '').trim().slice(0, 60) || 'Kartx Seller Shop';
    if (!shop) {
      const slugBase = (params.sellerHandle || desiredName)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 28) || 'seller';
      let uniqueHandle = slugBase;
      let idx = 2;
      while (state.resellShops.some((s) => s.handle.toLowerCase() === uniqueHandle.toLowerCase())) {
        uniqueHandle = `${slugBase}-${idx++}`;
      }
      shop = {
        userUid: params.userUid,
        handle: uniqueHandle,
        shopName: desiredName,
        tagline: 'Verified seller storefront on Kartx Reseller Hub.',
        city: '',
        whatsapp: '',
        logoUrl: '',
        bannerColor: 'navy',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      state.resellShops.push(shop);
    }

    const cleanSellerName = shop.shopName;
    const isPublished = params.isPublished !== undefined ? Boolean(params.isPublished) : true;
    const isExternal = Boolean(params.isExternal);
    let product = params.productId ? state.products.find((p) => p.id === params.productId) : undefined;
    let isCustom = false;
    let effectiveBasePrice = product?.price ?? 0;

    if (params.customProduct && !product) {
      const customName = params.customProduct.name.trim().slice(0, 140);
      const customCat = params.customProduct.category.trim().slice(0, 60) || 'Accessories';
      effectiveBasePrice = Math.max(1, Math.round(params.customProduct.basePrice));
      const sellPrice = Math.max(effectiveBasePrice, Math.round(params.resellPrice));
      const safeImage =
        (params.customProduct.imageUrl ?? '').trim() ||
        'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80';
      const newProductId = state.seq.product++;
      const slugBase = customName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60) || 'seller-item';
      const srcLabel = params.sourceDomain ? ` · Sourced from ${params.sourceDomain}` : '';
      const newProduct: MemProduct = {
        id: newProductId,
        slug: `${slugBase}-${newProductId}`,
        name: customName,
        description:
          (params.customProduct.description ?? params.note ?? '').trim().slice(0, 500) ||
          `Listed by ${cleanSellerName} (@${shop.handle})${srcLabel} on Kartx Reseller Marketplace.`,
        price: sellPrice,
        originalPrice: Math.round(sellPrice * 1.2),
        imageUrl: safeImage,
        stock: Math.max(1, Math.min(500, Math.round(params.customProduct.stock ?? 50))),
        category: customCat,
        specs: `Shop: ${cleanSellerName} (@${shop.handle})${srcLabel} · Verified Kartx Checkout`,
        rating: 4.7,
        reviewCount: 0,
        isFeatured: false,
        createdAt: new Date(),
      };
      state.products.unshift(newProduct);
      product = newProduct;
      isCustom = true;
    }

    if (!product) throw new Error('PRODUCT_NOT_FOUND');

    const basePrice = isCustom ? effectiveBasePrice : product.price;
    const cleanPrice = Math.max(basePrice, Math.round(params.resellPrice));
    const profitPerUnit = cleanPrice - basePrice;

    const existing = !isCustom
      ? state.resellListings.find(
          (r) => r.userUid === params.userUid && r.productId === product!.id,
        )
      : undefined;
    if (existing) {
      existing.resellPrice = cleanPrice;
      existing.profitPerUnit = profitPerUnit;
      existing.sellerName = cleanSellerName;
      existing.sellerHandle = shop.handle;
      existing.shopName = shop.shopName;
      existing.isPublished = isPublished;
      existing.note = (params.note ?? existing.note).slice(0, 240);
      return {
        ...existing,
        shopCity: shop.city,
        shopWhatsapp: shop.whatsapp,
        shopLogo: shop.logoUrl,
        shopBanner: shop.bannerColor,
      };
    }

    const codeSuffix = `${Date.now().toString(36).slice(-3)}${Math.random().toString(36).slice(2, 5)}`.toUpperCase();
    const created: MemResellListing = {
      id: state.seq.resell++,
      userUid: params.userUid,
      sellerName: cleanSellerName,
      sellerHandle: shop.handle,
      shopName: shop.shopName,
      resellCode: `RS-${codeSuffix}`,
      isPublished,
      productId: product.id,
      productName: product.name,
      productImage: product.imageUrl,
      category: product.category,
      basePrice,
      resellPrice: cleanPrice,
      profitPerUnit,
      soldCount: 0,
      totalEarned: 0,
      note: (params.note ?? '').slice(0, 240),
      description: params.customProduct?.description?.slice(0, 500) || '',
      stock: params.customProduct?.stock ?? 50,
      isCustom: isCustom && !isExternal,
      isExternal,
      sourceUrl: params.sourceUrl?.slice(0, 1000) || '',
      sourceDomain: params.sourceDomain?.slice(0, 80) || '',
      createdAt: new Date(),
    };
    state.resellListings.push(created);
    return {
      ...created,
      shopCity: shop.city,
      shopWhatsapp: shop.whatsapp,
      shopLogo: shop.logoUrl,
      shopBanner: shop.bannerColor,
    };
  },

  async setResellListingPublished(userUid: string, id: number, isPublished: boolean) {
    const existing = state.resellListings.find((r) => r.id === id && r.userUid === userUid);
    if (!existing) return null;
    existing.isPublished = Boolean(isPublished);
    const shop = state.resellShops.find((s) => s.userUid === userUid);
    return {
      ...existing,
      shopCity: shop?.city || '',
      shopWhatsapp: shop?.whatsapp || '',
      shopLogo: shop?.logoUrl || '',
      shopBanner: shop?.bannerColor || 'navy',
    };
  },

  async recordResellSale(userUid: string, id: number, quantity = 1) {
    const existing = state.resellListings.find((r) => r.id === id && r.userUid === userUid);
    if (!existing) return null;
    const qty = Math.max(1, Math.min(50, Math.floor(quantity)));
    existing.soldCount += qty;
    existing.totalEarned += existing.profitPerUnit * qty;
    const shop = state.resellShops.find((s) => s.userUid === userUid);
    return {
      ...existing,
      shopCity: shop?.city || '',
      shopWhatsapp: shop?.whatsapp || '',
      shopLogo: shop?.logoUrl || '',
      shopBanner: shop?.bannerColor || 'navy',
    };
  },

  async recordResellPurchaseById(id: number, quantity = 1) {
    const existing = state.resellListings.find((r) => r.id === id && r.isPublished !== false);
    if (!existing) return null;
    const qty = Math.max(1, Math.min(50, Math.floor(quantity)));
    existing.soldCount += qty;
    existing.totalEarned += existing.profitPerUnit * qty;
    const shop = state.resellShops.find((s) => s.userUid === existing.userUid);
    return {
      ...existing,
      shopCity: shop?.city || '',
      shopWhatsapp: shop?.whatsapp || '',
      shopLogo: shop?.logoUrl || '',
      shopBanner: shop?.bannerColor || 'navy',
    };
  },

  async deleteResellListing(userUid: string, id: number) {
    const before = state.resellListings.length;
    state.resellListings = state.resellListings.filter(
      (r) => !(r.id === id && r.userUid === userUid),
    );
    return state.resellListings.length < before;
  },

  async listAllResellListings() {
    return [...state.resellListings]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((r) => ({ ...r }));
  },

  async adminSetResellPublished(id: number, isPublished: boolean) {
    const existing = state.resellListings.find((r) => r.id === id);
    if (!existing) return null;
    existing.isPublished = Boolean(isPublished);
    return { ...existing };
  },

  async adminDeleteResellListing(id: number) {
    const before = state.resellListings.length;
    state.resellListings = state.resellListings.filter((r) => r.id !== id);
    return state.resellListings.length < before;
  },

  async getCartForUser(userUid: string) {
    return state.cartItems
      .filter((c) => c.userUid === userUid)
      .sort((a, b) => a.id - b.id)
      .map((c) => {
        const p = state.products.find((prod) => prod.id === c.productId);
        if (!p) return null;
        return {
          id: c.id,
          productId: c.productId,
          quantity: c.quantity,
          name: p.name,
          slug: p.slug,
          price: p.price,
          originalPrice: p.originalPrice,
          imageUrl: p.imageUrl,
          stock: p.stock,
          category: p.category,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);
  },

  async setCartItemQuantity(params: {
    userUid: string;
    productId: number;
    quantity: number;
    mode: 'set' | 'increment';
  }) {
    const product = state.products.find((p) => p.id === params.productId);
    if (!product) throw new Error('PRODUCT_NOT_FOUND');

    if (params.mode === 'set' && params.quantity <= 0) {
      state.cartItems = state.cartItems.filter(
        (c) => !(c.userUid === params.userUid && c.productId === params.productId),
      );
      return memoryStore.getCartForUser(params.userUid);
    }

    const existing = state.cartItems.find(
      (c) => c.userUid === params.userUid && c.productId === params.productId,
    );
    const desiredQty =
      params.mode === 'increment' ? (existing?.quantity ?? 0) + params.quantity : params.quantity;

    if (product.stock <= 0) throw new Error('OUT_OF_STOCK');
    if (desiredQty > product.stock) throw new Error(`INSUFFICIENT_STOCK:${product.stock}`);

    if (existing) {
      existing.quantity = desiredQty;
      existing.updatedAt = new Date();
    } else {
      state.cartItems.push({
        id: state.seq.cart++,
        userUid: params.userUid,
        productId: params.productId,
        quantity: desiredQty,
        updatedAt: new Date(),
      });
    }
    return memoryStore.getCartForUser(params.userUid);
  },

  async removeCartItem(userUid: string, productId: number) {
    state.cartItems = state.cartItems.filter(
      (c) => !(c.userUid === userUid && c.productId === productId),
    );
    return memoryStore.getCartForUser(userUid);
  },

  async getWishlistForUser(userUid: string) {
    return state.wishlist
      .filter((w) => w.userUid === userUid)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((w) => {
        const p = state.products.find((prod) => prod.id === w.productId);
        if (!p) return null;
        return {
          id: w.id,
          productId: w.productId,
          savedPrice: w.savedPrice,
          createdAt: w.createdAt,
          name: p.name,
          price: p.price,
          originalPrice: p.originalPrice,
          imageUrl: p.imageUrl,
          stock: p.stock,
          category: p.category,
          rating: p.rating,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);
  },

  async toggleWishlistItem(userUid: string, productId: number) {
    const product = state.products.find((p) => p.id === productId);
    if (!product) throw new Error('PRODUCT_NOT_FOUND');

    const idx = state.wishlist.findIndex(
      (w) => w.userUid === userUid && w.productId === productId,
    );
    if (idx >= 0) {
      state.wishlist.splice(idx, 1);
      return { saved: false, items: await memoryStore.getWishlistForUser(userUid) };
    }
    state.wishlist.push({
      id: state.seq.wishlist++,
      userUid,
      productId,
      savedPrice: product.price,
      createdAt: new Date(),
    });
    return { saved: true, items: await memoryStore.getWishlistForUser(userUid) };
  },

  async listAddressesForUser(userUid: string) {
    return state.addresses
      .filter((a) => a.userUid === userUid)
      .sort(
        (a, b) =>
          Number(b.isDefault) - Number(a.isDefault) || b.createdAt.getTime() - a.createdAt.getTime(),
      );
  },

  async createAddress(
    userUid: string,
    data: {
      label: string;
      fullName: string;
      line1: string;
      city: string;
      state: string;
      pincode: string;
      phone: string;
      lat?: number | null;
      lng?: number | null;
      isDefault?: boolean;
    },
  ) {
    if (data.isDefault) {
      state.addresses.forEach((a) => {
        if (a.userUid === userUid) a.isDefault = false;
      });
    }
    const created: MemAddress = {
      id: state.seq.address++,
      userUid,
      label: data.label,
      fullName: data.fullName,
      line1: data.line1,
      city: data.city,
      state: data.state,
      pincode: data.pincode,
      phone: data.phone,
      lat: data.lat ?? null,
      lng: data.lng ?? null,
      isDefault: Boolean(data.isDefault),
      createdAt: new Date(),
    };
    state.addresses.push(created);
    return { ...created };
  },

  async updateAddress(
    userUid: string,
    id: number,
    data: {
      label?: string;
      fullName?: string;
      line1?: string;
      city?: string;
      state?: string;
      pincode?: string;
      phone?: string;
      lat?: number | null;
      lng?: number | null;
      isDefault?: boolean;
    },
  ) {
    const existing = state.addresses.find((a) => a.id === id && a.userUid === userUid);
    if (!existing) return null;
    if (data.isDefault) {
      state.addresses.forEach((a) => {
        if (a.userUid === userUid) a.isDefault = false;
      });
    }
    Object.assign(existing, data);
    return { ...existing };
  },

  async deleteAddress(userUid: string, id: number) {
    state.addresses = state.addresses.filter((a) => !(a.id === id && a.userUid === userUid));
  },

  async listActiveCoupons() {
    return state.coupons
      .filter((c) => c.active)
      .sort((a, b) => b.discountPercent - a.discountPercent);
  },

  async validateCouponCode(code: string, subtotal: number) {
    const cleanCode = code.trim().toUpperCase();
    const coupon = state.coupons.find((c) => c.code === cleanCode);
    if (!coupon || !coupon.active) {
      return { valid: false as const, error: 'Coupon code not found or inactive.' };
    }
    if (new Date(coupon.expiresAt).getTime() < Date.now()) {
      return { valid: false as const, error: 'This coupon has expired.' };
    }
    if (subtotal < coupon.minOrder) {
      return {
        valid: false as const,
        error: `Minimum order value of ₹${coupon.minOrder.toLocaleString('en-IN')} required for ${coupon.code}.`,
      };
    }
    const rawDiscount = Math.round((subtotal * coupon.discountPercent) / 100);
    const discountAmount = Math.min(rawDiscount, coupon.maxDiscount);
    return { valid: true as const, coupon, discountAmount };
  },

  async listReviewsForProduct(productId: number) {
    return state.reviews
      .filter((r) => r.productId === productId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  },

  async listReviewsForUser(userUid: string) {
    return state.reviews
      .filter((r) => r.userUid === userUid)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((r) => {
        const prod = state.products.find((p) => p.id === r.productId);
        return {
          ...r,
          productName: prod?.name ?? `Product #${r.productId}`,
          productImageUrl: prod?.imageUrl ?? null,
        };
      });
  },

  async listRecentReviews() {
    return state.reviews
      .slice()
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 30)
      .map((r) => {
        const prod = state.products.find((p) => p.id === r.productId);
        return {
          id: r.id,
          productId: r.productId,
          userName: r.userName,
          rating: r.rating,
          comment: r.comment,
          createdAt: r.createdAt,
          productName: prod?.name ?? `Product #${r.productId}`,
        };
      });
  },

  async logMessage(entry: {
    userUid?: string | null;
    channel: string;
    recipient: string;
    content: string;
    status: string;
  }) {
    const saved: MemMessageLog = {
      id: state.seq.messageLog++,
      userUid: entry.userUid ?? null,
      channel: entry.channel,
      recipient: entry.recipient,
      content: entry.content,
      status: entry.status,
      sentAt: new Date(),
    };
    state.messageLogs.push(saved);
    return saved;
  },

  async recordCommsResults(userUid: string | null, results: CommsResult[]) {
    await Promise.all(
      results.map((r) =>
        memoryStore.logMessage({
          userUid,
          channel: r.channel,
          recipient: r.recipient,
          content: r.content,
          status: r.status,
        }),
      ),
    );
  },

  async createAdminAlert(params: {
    type: 'review' | 'order' | 'ticket' | 'call';
    referenceId: number;
    message: string;
  }) {
    const alert: MemAdminAlert = {
      id: state.seq.adminAlert++,
      type: params.type,
      referenceId: params.referenceId,
      message: params.message,
      read: false,
      createdAt: new Date(),
    };
    state.adminAlerts.push(alert);
    emitAdminAlert('admin_alert', alert);
    return alert;
  },

  async markAdminAlertRead(alertId: number) {
    const found = state.adminAlerts.find((a) => a.id === alertId);
    if (!found) return null;
    found.read = true;
    return { ...found };
  },

  async markAllAdminAlertsRead() {
    state.adminAlerts.forEach((a) => {
      a.read = true;
    });
  },

  async notifyOrderConfirmed(order: {
    id: number;
    userUid: string;
    totalAmount: number;
    trackingId: string | null;
    items: OrderItemSnapshot[];
    shippingAddress: ShippingAddress;
  }) {
    const user = state.users.find((u) => u.uid === order.userUid);
    const appUrl = process.env['APP_URL'] || '';
    const trackLink = order.trackingId ? `${appUrl}/track/${order.trackingId}` : `${appUrl}/orders`;
    const invoiceLink = `${appUrl}/order-confirmation/${order.id}`;
    const itemSummary = order.items.map((i) => `${i.name} x${i.quantity}`).join(', ');
    const smsText = `Kartx: Order #${order.id} confirmed! Amount ₹${order.totalAmount}. Track: ${trackLink}`;
    const emailBody = `Your Kartx order #${order.id} is confirmed!\nItems: ${itemSummary}\nTotal: ₹${order.totalAmount}\nTrack: ${trackLink}\nInvoice: ${invoiceLink}`;

    const admin = getAdminContacts();
    const tasks: Promise<CommsResult>[] = [];
    if (user?.email) {
      tasks.push(sendEmailResend({ to: user.email, subject: `Order Confirmed - Kartx #${order.id}`, text: emailBody }));
    }
    const customerPhone = order.shippingAddress.phone || user?.phone || '';
    if (customerPhone) {
      tasks.push(sendSmsAuto({ to: customerPhone, message: smsText }));
      tasks.push(sendWhatsAppAuto({ to: customerPhone, message: smsText }));
    }
    if (admin.email) {
      tasks.push(sendEmailResend({ to: admin.email, subject: `[Admin Copy] Order #${order.id} - Kartx`, text: emailBody }));
    }
    if (admin.phone) tasks.push(sendSmsAuto({ to: admin.phone, message: `[Admin] ${smsText}` }));
    if (admin.whatsapp) tasks.push(sendWhatsAppAuto({ to: admin.whatsapp, message: `[Admin] ${smsText}` }));

    const results = await Promise.all(tasks);
    await memoryStore.recordCommsResults(order.userUid, results);

    await memoryStore.createAdminAlert({
      type: 'order',
      referenceId: order.id,
      message: `New paid order #${order.id} · ₹${order.totalAmount} (${itemSummary.slice(0, 60)})`,
    });

    return results;
  },

  async addReview(params: {
    productId: number;
    userUid: string;
    userName: string;
    userAvatar?: string | null;
    rating: number;
    comment: string;
  }) {
    if (
      state.reviews.some(
        (r) => r.productId === params.productId && r.userUid === params.userUid,
      )
    ) {
      throw new Error('DUPLICATE_REVIEW');
    }
    const now = new Date();
    const created: MemReview = {
      id: state.seq.review++,
      productId: params.productId,
      userUid: params.userUid,
      userName: params.userName,
      userAvatar: params.userAvatar ?? null,
      rating: params.rating,
      comment: params.comment,
      createdAt: now,
      updatedAt: now,
    };
    state.reviews.push(created);
    const stats = recomputeProductRating(params.productId);
    const prod = state.products.find((p) => p.id === params.productId);
    const payload = { review: created, stats };
    emitReviewEvent(params.productId, 'review_insert', payload);
    emitAdminAlert('admin_review', created);
    await memoryStore.createAdminAlert({
      type: 'review',
      referenceId: created.id,
      message: `${params.userName} gave ${params.rating}★ on ${prod?.name ?? `Product #${params.productId}`}`,
    });
    return payload;
  },

  async updateReview(params: {
    reviewId: number;
    userUid: string;
    rating: number;
    comment: string;
  }) {
    const found = state.reviews.find(
      (r) => r.id === params.reviewId && r.userUid === params.userUid,
    );
    if (!found) return null;
    found.rating = params.rating;
    found.comment = params.comment;
    found.updatedAt = new Date();
    const stats = recomputeProductRating(found.productId);
    const payload = { review: { ...found }, stats };
    emitReviewEvent(found.productId, 'review_update', payload);
    return payload;
  },

  async deleteReview(reviewId: number, userUid: string, isAdmin = false) {
    const idx = state.reviews.findIndex(
      (r) => r.id === reviewId && (isAdmin || r.userUid === userUid),
    );
    if (idx < 0) return null;
    const [deleted] = state.reviews.splice(idx, 1);
    const stats = recomputeProductRating(deleted.productId);
    const payload = { reviewId: deleted.id, productId: deleted.productId, stats };
    emitReviewEvent(deleted.productId, 'review_delete', payload);
    return payload;
  },

  async listQuestionsForProduct(productId: number) {
    return state.productQuestions
      .filter((q) => q.productId === productId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  },

  async askProductQuestion(params: {
    productId: number;
    userUid: string;
    userName: string;
    question: string;
  }) {
    const created: MemQuestion = {
      id: state.seq.question++,
      productId: params.productId,
      userUid: params.userUid,
      userName: params.userName,
      question: params.question,
      answer: null,
      createdAt: new Date(),
    };
    state.productQuestions.push(created);
    return created;
  },

  async answerProductQuestion(questionId: number, answer: string) {
    const found = state.productQuestions.find((q) => q.id === questionId);
    if (!found) return null;
    found.answer = answer.trim();
    return { ...found };
  },

  async subscribeStockAlert(userUid: string, productId: number, email: string) {
    const existing = state.stockAlerts.find(
      (a) => a.userUid === userUid && a.productId === productId,
    );
    if (existing) {
      existing.email = email.trim();
      existing.notified = false;
      return { ...existing };
    }
    const created: MemStockAlert = {
      id: state.seq.stockAlert++,
      userUid,
      productId,
      email: email.trim(),
      notified: false,
      createdAt: new Date(),
    };
    state.stockAlerts.push(created);
    return { ...created };
  },

  async listNotificationsForUser(userUid: string) {
    return state.notifications
      .filter((n) => n.userUid === userUid)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 50);
  },

  async markNotificationRead(userUid: string, id: number) {
    const found = state.notifications.find((n) => n.id === id && n.userUid === userUid);
    if (!found) return null;
    found.read = true;
    return { ...found };
  },

  async markAllNotificationsRead(userUid: string) {
    state.notifications.forEach((n) => {
      if (n.userUid === userUid) n.read = true;
    });
  },

  async createPendingOrder(params: {
    userUid: string;
    items: OrderItemSnapshot[];
    subtotalAmount: number;
    discountAmount: number;
    giftWrapFee: number;
    deliveryFee?: number;
    platformFee?: number;
    gstAmount?: number;
    loyaltyPointsUsed: number;
    couponCode: string | null;
    giftWrap: boolean;
    giftMessage: string | null;
    deliverySlot: string | null;
    totalAmount: number;
    shippingAddress: ShippingAddress;
    razorpayOrderId: string;
    paymentMode: 'razorpay' | 'demo' | 'upi';
  }) {
    const created: MemOrder = {
      id: state.seq.order++,
      userUid: params.userUid,
      items: params.items,
      subtotalAmount: params.subtotalAmount,
      discountAmount: params.discountAmount,
      giftWrapFee: params.giftWrapFee,
      deliveryFee: params.deliveryFee,
      platformFee: params.platformFee,
      gstAmount: params.gstAmount,
      loyaltyPointsUsed: params.loyaltyPointsUsed,
      loyaltyPointsEarned: Math.max(10, Math.floor(params.totalAmount / 100) * 2),
      couponCode: params.couponCode,
      giftWrap: params.giftWrap,
      giftMessage: params.giftMessage,
      deliverySlot: params.deliverySlot,
      totalAmount: params.totalAmount,
      shippingAddress: params.shippingAddress,
      paymentStatus: 'pending',
      razorpayOrderId: params.razorpayOrderId,
      razorpayPaymentId: null,
      razorpaySignature: null,
      deliveryStatus: 'Order Placed',
      trackingId: generateTrackingId(),
      warehouseLat: WAREHOUSE_COORDS.lat,
      warehouseLng: WAREHOUSE_COORDS.lng,
      deliveryLat: params.shippingAddress.lat ?? 23.0396,
      deliveryLng: params.shippingAddress.lng ?? 72.566,
      paymentMode: params.paymentMode,
      createdAt: new Date(),
    };
    state.orders.push(created);

    state.orderTracking.push({
      id: state.seq.tracking++,
      orderId: created.id,
      status: 'Order Placed',
      locationLat: WAREHOUSE_COORDS.lat,
      locationLng: WAREHOUSE_COORDS.lng,
      note: 'Order registered at Kartx Fulfillment Hub, Ahmedabad.',
      timestamp: new Date(),
    });

    return { ...created };
  },

  async getOrderForUserById(userUid: string, orderId: number) {
    const found = state.orders.find((o) => o.id === orderId && o.userUid === userUid);
    return found ? { ...found } : null;
  },

  async isPaymentRefUsed(paymentRef: string): Promise<boolean> {
    const normalized = paymentRef.trim().toLowerCase();
    return state.orders.some(
      (o) =>
        o.paymentStatus === 'paid' &&
        (o.razorpayPaymentId ?? '').trim().toLowerCase() === normalized,
    );
  },

  async listOrdersForUser(userUid: string) {
    return state.orders
      .filter((o) => o.userUid === userUid)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  },

  async markOrderPaidAtomic(params: {
    userUid: string;
    orderId: number;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) {
    const order = state.orders.find(
      (o) => o.id === params.orderId && o.userUid === params.userUid,
    );
    if (!order) throw new Error('ORDER_NOT_FOUND');
    if (order.paymentStatus === 'paid') return { ...order };

    for (const item of order.items) {
      const prod = state.products.find((p) => p.id === item.productId);
      if (prod) prod.stock = Math.max(0, prod.stock - item.quantity);
    }

    const user = state.users.find((u) => u.uid === params.userUid);
    if (user) {
      user.loyaltyPoints = Math.max(
        0,
        user.loyaltyPoints + order.loyaltyPointsEarned - order.loyaltyPointsUsed,
      );
    }

    order.paymentStatus = 'paid';
    order.razorpayPaymentId = params.razorpayPaymentId;
    order.razorpaySignature = params.razorpaySignature;
    order.deliveryStatus = 'Packed';

    state.orderTracking.push({
      id: state.seq.tracking++,
      orderId: order.id,
      status: 'Packed',
      locationLat: order.warehouseLat,
      locationLng: order.warehouseLng,
      note: 'Payment verified. Package sealed and queued for courier dispatch.',
      timestamp: new Date(),
    });

    state.cartItems = state.cartItems.filter((c) => c.userUid !== params.userUid);

    await memoryStore.createNotification({
      userUid: params.userUid,
      title: `Order #${order.id} confirmed`,
      message: `Payment verified! Tracking ID ${order.trackingId}. You earned ${order.loyaltyPointsEarned} loyalty points.`,
      type: 'order',
      link: `/track/${order.trackingId}`,
    });

    return { ...order };
  },

  async updatePendingOrderStatus(params: {
    userUid: string;
    orderId: number;
    status: 'failed' | 'cancelled';
  }) {
    const order = state.orders.find(
      (o) =>
        o.id === params.orderId &&
        o.userUid === params.userUid &&
        o.paymentStatus === 'pending',
    );
    if (!order) return null;
    order.paymentStatus = params.status;
    return { ...order };
  },

  async getTrackingByTrackingId(trackingId: string, userUid: string, isAdmin: boolean) {
    const clean = trackingId.trim().toUpperCase();
    const order = state.orders.find((o) => o.trackingId === clean);
    if (!order) return null;
    if (!isAdmin && order.userUid !== userUid) throw new Error('FORBIDDEN');
    const events = state.orderTracking
      .filter((e) => e.orderId === order.id)
      .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime() || a.id - b.id);
    return { order: { ...order }, events };
  },

  async appendTrackingEvent(params: {
    orderId: number;
    status: string;
    lat: number;
    lng: number;
    note: string;
    etaMinutes?: number;
  }) {
    const order = state.orders.find((o) => o.id === params.orderId);
    if (!order) return null;

    const event: MemOrderTracking = {
      id: state.seq.tracking++,
      orderId: order.id,
      status: params.status,
      locationLat: params.lat,
      locationLng: params.lng,
      note: params.note,
      timestamp: new Date(),
    };
    state.orderTracking.push(event);

    const eta = params.etaMinutes ?? (params.status === 'Delivered' ? 0 : 15);
    const session = state.trackingSessions.find((s) => s.orderId === order.id);
    if (session) {
      session.courierLat = params.lat;
      session.courierLng = params.lng;
      session.etaMinutes = eta;
      session.updatedAt = new Date();
    } else {
      state.trackingSessions.push({
        id: state.seq.trackingSession++,
        orderId: order.id,
        courierLat: params.lat,
        courierLng: params.lng,
        etaMinutes: eta,
        updatedAt: new Date(),
      });
    }

    const statusChanged = order.deliveryStatus !== params.status;
    order.deliveryStatus = params.status;

    if (order.trackingId) {
      emitToOrder(order.trackingId, 'tracking_update', {
        status: params.status,
        etaMinutes: eta,
        event,
      });
    }

    if (statusChanged) {
      await memoryStore.createNotification({
        userUid: order.userUid,
        title: `Order #${order.id}: ${params.status}`,
        message: params.note,
        type: 'tracking',
        link: order.trackingId ? `/track/${order.trackingId}` : '/orders',
      });
    }
    return event;
  },

  async createHelpTicket(params: {
    userUid: string;
    subject: string;
    message: string;
    userEmail?: string;
  }) {
    const ticket: MemHelpTicket = {
      id: state.seq.ticket++,
      userUid: params.userUid,
      subject: params.subject,
      message: params.message,
      status: 'open',
      createdAt: new Date(),
    };
    state.helpTickets.push(ticket);
    emitAdminAlert('admin_ticket', ticket);
    await memoryStore.createAdminAlert({
      type: 'ticket',
      referenceId: ticket.id,
      message: `New Help Ticket #${ticket.id}: ${params.subject}`,
    });
    return ticket;
  },

  async listHelpTicketsForUser(userUid: string) {
    return state.helpTickets
      .filter((t) => t.userUid === userUid)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  },

  async getStoredAdminPasswordHash(): Promise<{ salt: string; hashHex: string } | null> {
    const raw = state.appSettings.get('admin_password_hash');
    if (!raw || !raw.includes(':')) return null;
    const [salt, hashHex] = raw.split(':');
    if (!salt || !hashHex) return null;
    return { salt, hashHex };
  },

  async setStoredAdminPasswordHash(salt: string, hashHex: string): Promise<void> {
    state.appSettings.set('admin_password_hash', `${salt}:${hashHex}`);
  },

  async saveCallRecording(params: {
    userUid: string;
    ticketId?: number | null;
    duration: number;
    mimeType: string;
    audioData?: string | null;
    transcriptKeywords?: string;
    recordingUrlOverride?: string | null;
  }) {
    const id = state.seq.recording++;
    const rec: MemCallRecording = {
      id,
      userUid: params.userUid,
      ticketId: params.ticketId ?? null,
      recordingUrl: params.recordingUrlOverride || `/api/help/recordings/${id}/audio`,
      duration: params.duration,
      mimeType: params.mimeType,
      transcriptKeywords: (params.transcriptKeywords ?? '').slice(0, 300),
      audioData: params.audioData ?? null,
      createdAt: new Date(),
    };
    state.callRecordings.push(rec);
    return stripRecordingAudio(rec);
  },

  async completeSupportCall(params: {
    userUid: string;
    userName?: string;
    userEmail?: string;
    detectedIssue: string;
    transcriptKeywords: string;
    summaryText: string;
    chatTranscript?: string;
    duration: number;
    mimeType: string;
    audioData?: string | null;
    recordingUrlOverride?: string | null;
  }) {
    const cleanIssue = params.detectedIssue.trim().slice(0, 120) || 'General Support';
    const cleanKeywords = params.transcriptKeywords.trim().slice(0, 300) || cleanIssue;
    const ticketBody = [
      params.summaryText.trim(),
      params.chatTranscript?.trim()
        ? `\n--- Call Assistant Transcript ---\n${params.chatTranscript.trim()}`
        : '',
    ]
      .filter(Boolean)
      .join('\n')
      .slice(0, 2000);

    const ticket: MemHelpTicket = {
      id: state.seq.ticket++,
      userUid: params.userUid,
      subject: cleanIssue,
      message: ticketBody,
      status: 'auto-created from call',
      createdAt: new Date(),
    };
    state.helpTickets.push(ticket);

    const recording = await memoryStore.saveCallRecording({
      userUid: params.userUid,
      ticketId: ticket.id,
      duration: Math.max(0, Math.round(params.duration)),
      mimeType: params.mimeType || 'audio/webm',
      audioData: params.audioData ?? null,
      transcriptKeywords: cleanKeywords,
      recordingUrlOverride: params.recordingUrlOverride ?? null,
    });

    const callerLabel = params.userName || params.userEmail || params.userUid;
    const alert = await memoryStore.createAdminAlert({
      type: 'call',
      referenceId: recording.id,
      message: `New support call from ${callerLabel}, issue: ${cleanIssue}, duration: ${Math.max(0, Math.round(params.duration))}s`,
    });
    emitAdminAlert('admin_ticket', ticket);
    emitAdminAlert('admin_call', { ticket, recording, alert });
    return { ticket, recording, alert, summary: params.summaryText };
  },

  async listCallRecordingsForUser(userUid: string) {
    return state.callRecordings
      .filter((r) => r.userUid === userUid)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map(stripRecordingAudio);
  },

  async getCallRecordingById(id: number) {
    return state.callRecordings.find((r) => r.id === id) ?? null;
  },

  async savePushSubscription(params: {
    userUid: string;
    endpoint: string;
    keys: Record<string, string>;
  }) {
    const saved: MemPushSubscription = {
      id: state.seq.pushSub++,
      userUid: params.userUid,
      endpoint: params.endpoint,
      keys: params.keys,
      createdAt: new Date(),
    };
    state.pushSubscriptions.push(saved);
    return saved;
  },

  async cleanupOldNotifications() {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    state.notifications = state.notifications.filter((n) => n.createdAt.getTime() > cutoff);
  },

  async saveContactMessage(params: {
    name: string;
    email: string;
    subject: string;
    message: string;
  }) {
    const created: MemContactMessage = {
      id: state.seq.contact++,
      name: params.name,
      email: params.email,
      subject: params.subject,
      message: params.message,
      createdAt: new Date(),
    };
    state.contactMessages.push(created);
    return created;
  },

  async getAdminAnalytics() {
    const allOrders = [...state.orders].sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );
    const allProducts = [...state.products].sort((a, b) => b.id - a.id);
    const allCategories = [...state.categories].sort((a, b) => a.id - b.id);
    const paidOrders = allOrders.filter((o) => o.paymentStatus === 'paid');
    const totalRevenue = paidOrders.reduce((sum, o) => sum + o.totalAmount, 0);

    const productSales = new Map<string, { name: string; revenue: number; units: number }>();
    const categorySales = new Map<string, { category: string; revenue: number }>();
    const dailyMap = new Map<string, { date: string; orders: number; revenue: number }>();

    for (const order of allOrders) {
      const dayKey = new Date(order.createdAt).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
      });
      const d = dailyMap.get(dayKey) ?? { date: dayKey, orders: 0, revenue: 0 };
      d.orders += 1;
      if (order.paymentStatus === 'paid') d.revenue += order.totalAmount;
      dailyMap.set(dayKey, d);
    }

    for (const order of paidOrders) {
      for (const item of order.items) {
        const cur = productSales.get(item.name) ?? { name: item.name, revenue: 0, units: 0 };
        cur.revenue += item.price * item.quantity;
        cur.units += item.quantity;
        productSales.set(item.name, cur);

        const cat = categorySales.get(item.category) ?? { category: item.category, revenue: 0 };
        cat.revenue += item.price * item.quantity;
        categorySales.set(item.category, cat);
      }
    }

    const statusCounts = new Map<string, number>();
    for (const order of allOrders) {
      statusCounts.set(order.deliveryStatus, (statusCounts.get(order.deliveryStatus) ?? 0) + 1);
    }

    return {
      summary: {
        totalRevenue,
        totalOrders: allOrders.length,
        paidOrders: paidOrders.length,
        totalUsers: state.users.length,
        totalProducts: allProducts.length,
        lowStockCount: allProducts.filter((p) => p.stock <= 10).length,
        unreadAlerts: state.adminAlerts.filter((a) => !a.read).length,
      },
      topProducts: Array.from(productSales.values())
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 6),
      categoryBreakdown: Array.from(categorySales.values()),
      dailyOrders: Array.from(dailyMap.values()).reverse().slice(-14),
      statusBreakdown: Array.from(statusCounts.entries()).map(([status, count]) => ({
        status,
        count,
      })),
      orders: allOrders,
      orderTracking: [...state.orderTracking]
        .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
        .slice(0, 200),
      cart: [...state.cartItems].sort((a, b) => b.id - a.id).slice(0, 200),
      wishlist: [...state.wishlist].sort((a, b) => b.id - a.id).slice(0, 200),
      reviews: [...state.reviews]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, 200),
      coupons: [...state.coupons].sort((a, b) => b.id - a.id),
      notifications: [...state.notifications]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, 200),
      helpTickets: [...state.helpTickets]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, 200),
      callRecordings: [...state.callRecordings]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, 200)
        .map(stripRecordingAudio),
      messageLogs: [...state.messageLogs]
        .sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime())
        .slice(0, 200),
      trackingSessions: [...state.trackingSessions]
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
        .slice(0, 200),
      adminAlerts: [...state.adminAlerts]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, 200),
      products: allProducts,
      categories: allCategories,
      addresses: [...state.addresses]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, 200),
      users: state.users.map((u) => ({
        id: u.id,
        uid: u.uid,
        email: u.email,
        phone: u.phone,
        displayName: u.displayName,
        address: u.address,
        role: u.role,
        loyaltyPoints: u.loyaltyPoints,
        referralCode: u.referralCode,
        referralCount: u.referralCount,
        createdAt: u.createdAt,
      })),
      questions: [...state.productQuestions]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, 50),
      resellListings: [...state.resellListings]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map((r) => ({ ...r })),
      storeBranches: STORE_BRANCHES.map((b) => ({
        id: b.id,
        code: b.code,
        name: b.name,
        city: b.city,
        state: b.state,
        pincode: b.pincode,
        address: b.address,
        phone: b.phone,
        email: b.email,
        hours: b.hours,
        type: b.type,
        sameDayCutoff: b.sameDayCutoff,
        lat: b.lat,
        lng: b.lng,
      })),
      generatedAt: new Date().toISOString(),
      source: 'memory',
    };
  },

  async adminCreateProduct(data: {
    name: string;
    description: string;
    price: number;
    originalPrice?: number | null;
    imageUrl: string;
    stock: number;
    category: string;
    specs?: string;
    isFeatured?: boolean;
  }) {
    const slug = `${data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')}-${crypto.randomBytes(2).toString('hex')}`;
    const created: MemProduct = {
      id: state.seq.product++,
      slug,
      name: data.name,
      description: data.description,
      price: data.price,
      originalPrice: data.originalPrice ?? data.price,
      imageUrl: data.imageUrl || 'svg:laptop-stand',
      stock: data.stock,
      category: data.category,
      specs: data.specs ?? '',
      rating: 4.5,
      reviewCount: 0,
      isFeatured: Boolean(data.isFeatured),
      createdAt: new Date(),
    };
    state.products.push(created);
    return { ...created };
  },

  async adminUpdateProduct(
    id: number,
    data: {
      name?: string;
      price?: number;
      originalPrice?: number | null;
      imageUrl?: string;
      stock?: number;
      category?: string;
      description?: string;
      specs?: string;
    },
  ) {
    const existing = state.products.find((p) => p.id === id);
    if (!existing) return null;

    const prevPrice = existing.price;
    const prevStock = existing.stock;

    if (data.name !== undefined) existing.name = data.name;
    if (data.price !== undefined) {
      existing.originalPrice =
        data.originalPrice !== undefined
          ? data.originalPrice
          : data.price < prevPrice
            ? prevPrice
            : existing.originalPrice;
      existing.price = data.price;
    } else if (data.originalPrice !== undefined) {
      existing.originalPrice = data.originalPrice;
    }
    if (data.imageUrl !== undefined) existing.imageUrl = data.imageUrl;
    if (data.stock !== undefined) existing.stock = data.stock;
    if (data.category !== undefined) existing.category = data.category;
    if (data.description !== undefined) existing.description = data.description;
    if (data.specs !== undefined) existing.specs = data.specs;

    if (data.price !== undefined && data.price < prevPrice) {
      const watchers = state.wishlist.filter((w) => w.productId === id);
      for (const watcher of watchers) {
        await memoryStore.createNotification({
          userUid: watcher.userUid,
          title: `Price drop: ${existing.name}`,
          message: `Now ₹${data.price.toLocaleString('en-IN')} (down from ₹${prevPrice.toLocaleString('en-IN')}).`,
          type: 'price_drop',
          link: `/product/${id}`,
        });
      }
    }

    if (prevStock === 0 && data.stock !== undefined && data.stock > 0) {
      const subscribers = state.stockAlerts.filter((a) => a.productId === id && !a.notified);
      for (const sub of subscribers) {
        await memoryStore.createNotification({
          userUid: sub.userUid,
          title: `Back in stock: ${existing.name}`,
          message: `${existing.stock} units are now available. Order before it sells out again.`,
          type: 'stock',
          link: `/product/${id}`,
        });
        sub.notified = true;
      }
    }

    return { ...existing };
  },

  async adminDeleteProduct(id: number) {
    state.products = state.products.filter((p) => p.id !== id);
  },

  async listSitePages() {
    return [...state.sitePages].sort((a, b) => a.id - b.id);
  },

  async getSitePageBySlug(slug: string) {
    return state.sitePages.find((p) => p.slug === slug) ?? null;
  },

  async upsertSitePage(data: { slug: string; title: string; contentHtml: string }) {
    const existing = state.sitePages.find((p) => p.slug === data.slug);
    if (existing) {
      existing.title = data.title;
      existing.contentHtml = data.contentHtml;
      existing.updatedAt = new Date();
      return { ...existing };
    }
    const created: MemSitePage = {
      id: state.seq.sitePage++,
      slug: data.slug,
      title: data.title,
      contentHtml: data.contentHtml,
      updatedAt: new Date(),
    };
    state.sitePages.push(created);
    return { ...created };
  },
};
