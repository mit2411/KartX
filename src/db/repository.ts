import crypto from 'node:crypto';
import { and, asc, desc, eq, ilike, lte, or, sql, gte } from 'drizzle-orm';
import { isDbAvailable, isDbConnectionError, markDbUnavailable, db } from './index.ts';
import { memoryStore } from './memory-store.ts';
import {
  addresses,
  adminAlerts,
  appSettings,
  callRecordings,
  cartItems,
  categories,
  contactMessages,
  coupons,
  helpTickets,
  messageLogs,
  notifications,
  orders,
  orderTracking,
  productQuestions,
  products,
  pushSubscriptions,
  reviews,
  sitePages,
  stockAlerts,
  trackingSessions,
  users,
  wishlist,
  type OrderItemSnapshot,
  type ShippingAddress,
} from './schema.ts';
import { DEFAULT_SITE_PAGES } from '../lib/sitePages.ts';
import { STORE_BRANCHES } from '../lib/branches.ts';
import {
  SAMPLE_CATEGORIES,
  SAMPLE_COUPONS,
  SAMPLE_PRODUCTS,
  WAREHOUSE_COORDS,
} from './seed-data.ts';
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

let seedPromise: Promise<void> | null = null;

function generateReferralCode(nameOrUid: string): string {
  const prefix = nameOrUid
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4)
    .padEnd(4, 'K');
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `KRT-${prefix}-${suffix}`;
}

export function generateTrackingId(): string {
  const part = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `KRT-${part}`;
}

let runtimeSchemaPromise: Promise<void> | null = null;


export async function ensureRuntimeSchema(): Promise<void> {
  if (!isDbAvailable()) return memoryStore.ensureRuntimeSchema();
  if (!runtimeSchemaPromise) {
    runtimeSchemaPromise = (async () => {
      try {
        await db.execute(sql`SELECT 1`);
      } catch (err) {
        markDbUnavailable(err);
        return;
      }
      try {
        await db.execute(sql`
          ALTER TABLE IF EXISTS call_recordings
          ADD COLUMN IF NOT EXISTS transcript_keywords text DEFAULT ''
        `);
        await db.execute(sql`
          CREATE TABLE IF NOT EXISTS app_settings (
            key text PRIMARY KEY,
            value text NOT NULL,
            updated_at timestamp DEFAULT now() NOT NULL
          )
        `);
      } catch (err) {
        if (isDbConnectionError(err)) {
          markDbUnavailable(err);
          return;
        }
        runtimeSchemaPromise = null;
      }
    })();
  }
  return runtimeSchemaPromise;
}


export async function ensureCatalogSeeded(): Promise<void> {
  if (!isDbAvailable()) return memoryStore.ensureCatalogSeeded();
  await ensureRuntimeSchema();
  if (!isDbAvailable()) return memoryStore.ensureCatalogSeeded();
  if (!seedPromise) {
    seedPromise = (async () => {
      try {
        await db
          .insert(categories)
          .values(SAMPLE_CATEGORIES)
          .onConflictDoNothing({ target: categories.slug });

        await db
          .insert(products)
          .values(SAMPLE_PRODUCTS)
          .onConflictDoNothing({ target: products.slug });

        await db
          .insert(coupons)
          .values(SAMPLE_COUPONS)
          .onConflictDoNothing({ target: coupons.code });

        await db
          .insert(sitePages)
          .values(
            DEFAULT_SITE_PAGES.map((p) => ({
              slug: p.slug,
              title: p.title,
              contentHtml: p.contentHtml,
            })),
          )
          .onConflictDoNothing({ target: sitePages.slug });
      } catch (error) {
        markDbUnavailable(error);
      }
    })();
  }
  await seedPromise;
}


export async function createNotification(params: {
  userUid: string;
  title: string;
  message: string;
  type?: string;
  link?: string | null;
}) {
  if (!isDbAvailable()) return memoryStore.createNotification(params);
  try {
    const [note] = await db
      .insert(notifications)
      .values({
        userUid: params.userUid,
        title: params.title,
        message: params.message,
        type: params.type ?? 'info',
        link: params.link ?? null,
      })
      .returning();
    emitToUser(params.userUid, 'notification', note);
    return note;
  } catch (error) {
    console.error('Notification insert failed:', error);
    return null;
  }
}


export async function upsertUserProfile(params: {
  uid: string;
  email: string;
  phone?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  address?: string | null;
  referredByCode?: string | null;
}) {
  if (!isDbAvailable()) return memoryStore.upsertUserProfile(params);
  try {
    const cleanEmail = params.email.trim();
    const cleanPhone = params.phone?.trim() || null;
    const cleanName = params.displayName?.trim() || null;
    const cleanAvatar = params.avatarUrl?.trim() || null;
    const cleanAddress = params.address?.trim() || null;
    const isAdminEmail = ADMIN_EMAILS.has(cleanEmail.toLowerCase());

    const existingRows = await db
      .select()
      .from(users)
      .where(eq(users.uid, params.uid))
      .limit(1);

    if (existingRows.length > 0) {
      const current = existingRows[0];
      const nextReferralCode =
        current.referralCode || generateReferralCode(cleanName || cleanEmail || params.uid);
      const nextRole = isAdminEmail ? 'admin' : current.role;

      const [updated] = await db
        .update(users)
        .set({
          email: cleanEmail || current.email,
          phone: cleanPhone ?? current.phone,
          displayName: cleanName ?? current.displayName,
          avatarUrl: cleanAvatar ?? current.avatarUrl,
          address: cleanAddress ?? current.address,
          referralCode: nextReferralCode,
          role: nextRole,
        })
        .where(eq(users.uid, params.uid))
        .returning();
      return updated;
    }

    // New user registration — persist ALL fields + apply optional referral code
    let validReferrer: typeof users.$inferSelect | null = null;
    const normalizedRef = params.referredByCode?.trim().toUpperCase();
    if (normalizedRef) {
      const refRows = await db
        .select()
        .from(users)
        .where(eq(users.referralCode, normalizedRef))
        .limit(1);
      if (refRows.length > 0 && refRows[0].uid !== params.uid) {
        validReferrer = refRows[0];
      }
    }

    const referralCode = generateReferralCode(cleanName || cleanEmail || params.uid);
    const startingPoints = validReferrer ? 200 : 100;

    const [created] = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: cleanEmail,
        phone: cleanPhone,
        displayName: cleanName || (cleanEmail ? cleanEmail.split('@')[0] : 'Kartx Member'),
        avatarUrl: cleanAvatar,
        address: cleanAddress,
        role: isAdminEmail ? 'admin' : 'customer',
        loyaltyPoints: startingPoints,
        referralCode,
        referredBy: validReferrer ? normalizedRef : null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: cleanEmail || sql`${users.email}`,
          phone: cleanPhone ?? sql`${users.phone}`,
          displayName: cleanName ?? sql`${users.displayName}`,
          avatarUrl: cleanAvatar ?? sql`${users.avatarUrl}`,
          address: cleanAddress ?? sql`${users.address}`,
        },
      })
      .returning();

    if (validReferrer) {
      await db
        .update(users)
        .set({
          loyaltyPoints: sql`${users.loyaltyPoints} + 150`,
          referralCount: sql`${users.referralCount} + 1`,
        })
        .where(eq(users.uid, validReferrer.uid));

      await createNotification({
        userUid: validReferrer.uid,
        title: 'Referral bonus credited',
        message: `${created.displayName ?? 'A friend'} joined Kartx with your referral code. You earned 150 loyalty points.`,
        type: 'reward',
        link: '/profile',
      });
    }

    await createNotification({
      userUid: created.uid,
      title: 'Welcome to Kartx',
      message: validReferrer
        ? 'Your account is ready with 200 welcome loyalty points (includes referral bonus).'
        : 'Your account is ready with 100 welcome loyalty points. Shop smart, live better.',
      type: 'welcome',
      link: '/coupons',
    });

    return created;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}


export async function getUserByUid(uid: string) {
  if (!isDbAvailable()) return memoryStore.getUserByUid(uid);
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Failed to fetch user:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}


export async function updateUserProfile(
  uid: string,
  fields: {
    displayName?: string;
    phone?: string | null;
    avatarUrl?: string | null;
    address?: string | null;
  },
) {
  if (!isDbAvailable()) return memoryStore.updateUserProfile(uid, fields);
  try {
    const [updated] = await db
      .update(users)
      .set({
        ...(fields.displayName !== undefined ? { displayName: fields.displayName.trim() } : {}),
        ...(fields.phone !== undefined ? { phone: fields.phone?.trim() || null } : {}),
        ...(fields.avatarUrl !== undefined ? { avatarUrl: fields.avatarUrl?.trim() || null } : {}),
        ...(fields.address !== undefined ? { address: fields.address?.trim() || null } : {}),
      })
      .where(eq(users.uid, uid))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('Failed to update user profile:', error);
    throw new Error('Unable to update profile.', { cause: error });
  }
}

// Categories

export async function listCategories() {
  if (!isDbAvailable()) return memoryStore.listCategories();
  await ensureCatalogSeeded();
  if (!isDbAvailable()) return memoryStore.listCategories();
  try {
    return await db.select().from(categories).orderBy(categories.id);
  } catch (error) {
    console.error('Failed to list categories:', error);
    throw new Error('Unable to load categories.', { cause: error });
  }
}

// Products

export async function listProducts(filters?: {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  sort?: string;
  inStockOnly?: boolean;
}) {
  if (!isDbAvailable()) return memoryStore.listProducts(filters);
  await ensureCatalogSeeded();
  if (!isDbAvailable()) return memoryStore.listProducts(filters);
  try {
    const conditions = [];
    if (filters?.category && filters.category !== 'All') {
      const cat = filters.category.trim();
      conditions.push(
        or(
          ilike(products.category, cat),
          ilike(products.category, cat.replace(/-/g, ' ')),
          ilike(products.category, cat.replace(/-/g, ' & ')),
        ),
      );
    }
    if (filters?.search && filters.search.trim().length > 0) {
      const pattern = `%${filters.search.trim()}%`;
      conditions.push(
        or(
          ilike(products.name, pattern),
          ilike(products.description, pattern),
          ilike(products.category, pattern),
          ilike(products.specs, pattern),
        ),
      );
    }
    if (typeof filters?.minPrice === 'number' && filters.minPrice > 0) {
      conditions.push(gte(products.price, filters.minPrice));
    }
    if (typeof filters?.maxPrice === 'number' && filters.maxPrice > 0) {
      conditions.push(lte(products.price, filters.maxPrice));
    }
    if (typeof filters?.minRating === 'number' && filters.minRating > 0) {
      conditions.push(gte(products.rating, filters.minRating));
    }
    if (filters?.inStockOnly) {
      conditions.push(sql`${products.stock} > 0`);
    }

    const orderByClause =
      filters?.sort === 'price_asc'
        ? asc(products.price)
        : filters?.sort === 'price_desc'
          ? desc(products.price)
          : filters?.sort === 'rating'
            ? desc(products.rating)
            : filters?.sort === 'newest'
              ? desc(products.createdAt)
              : desc(products.isFeatured);

    const query = db.select().from(products);
    if (conditions.length > 0) {
      return await query.where(and(...conditions)).orderBy(orderByClause, products.id);
    }
    return await query.orderBy(orderByClause, products.id);
  } catch (error) {
    console.error('Failed to list products:', error);
    throw new Error('Unable to load products right now.', { cause: error });
  }
}

export async function listProductsPaged(filters?: {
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
  if (!isDbAvailable()) return memoryStore.listProductsPaged(filters);
  await ensureCatalogSeeded();
  if (!isDbAvailable()) return memoryStore.listProductsPaged(filters);
  const matched = await listProducts(filters);
  const totalCount = matched.length;
  const limit = Math.min(500, Math.max(1, Math.floor(filters?.limit ?? 24)));
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const page = Math.min(totalPages, Math.max(1, Math.floor(filters?.page ?? 1)));
  const start = (page - 1) * limit;
  return {
    products: matched.slice(start, start + limit),
    totalCount,
    catalogTotal: totalCount,
    page,
    limit,
    totalPages,
  };
}


export async function getProductById(id: number) {
  if (!isDbAvailable()) return memoryStore.getProductById(id);
  await ensureCatalogSeeded();
  if (!isDbAvailable()) return memoryStore.getProductById(id);
  try {
    const rows = await db.select().from(products).where(eq(products.id, id)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Failed to fetch product:', error);
    throw new Error('Unable to load product details right now.', { cause: error });
  }
}

// Cart

export async function getCartForUser(userUid: string) {
  if (!isDbAvailable()) return memoryStore.getCartForUser(userUid);
  try {
    return await db
      .select({
        id: cartItems.id,
        productId: cartItems.productId,
        quantity: cartItems.quantity,
        name: products.name,
        slug: products.slug,
        price: products.price,
        originalPrice: products.originalPrice,
        imageUrl: products.imageUrl,
        stock: products.stock,
        category: products.category,
      })
      .from(cartItems)
      .innerJoin(products, eq(cartItems.productId, products.id))
      .where(eq(cartItems.userUid, userUid))
      .orderBy(cartItems.id);
  } catch (error) {
    console.error('Failed to fetch cart:', error);
    throw new Error('Unable to load your cart right now.', { cause: error });
  }
}


export async function setCartItemQuantity(params: {
  userUid: string;
  productId: number;
  quantity: number;
  mode: 'set' | 'increment';
}) {
  if (!isDbAvailable()) return memoryStore.setCartItemQuantity(params);
  try {
    const [product] = await db
      .select()
      .from(products)
      .where(eq(products.id, params.productId))
      .limit(1);
    if (!product) throw new Error('PRODUCT_NOT_FOUND');

    if (params.mode === 'set' && params.quantity <= 0) {
      await db
        .delete(cartItems)
        .where(
          and(eq(cartItems.userUid, params.userUid), eq(cartItems.productId, params.productId)),
        );
      return await getCartForUser(params.userUid);
    }

    const existing = await db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.userUid, params.userUid), eq(cartItems.productId, params.productId)))
      .limit(1);

    const desiredQty =
      params.mode === 'increment'
        ? (existing[0]?.quantity ?? 0) + params.quantity
        : params.quantity;

    if (product.stock <= 0) throw new Error('OUT_OF_STOCK');
    if (desiredQty > product.stock) throw new Error(`INSUFFICIENT_STOCK:${product.stock}`);

    if (existing.length > 0) {
      await db
        .update(cartItems)
        .set({ quantity: desiredQty, updatedAt: new Date() })
        .where(eq(cartItems.id, existing[0].id));
    } else {
      await db.insert(cartItems).values({
        userUid: params.userUid,
        productId: params.productId,
        quantity: desiredQty,
      });
    }
    return await getCartForUser(params.userUid);
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'PRODUCT_NOT_FOUND' ||
        error.message === 'OUT_OF_STOCK' ||
        error.message.startsWith('INSUFFICIENT_STOCK:'))
    ) {
      throw error;
    }
    console.error('Failed to update cart item:', error);
    throw new Error('Unable to update cart right now.', { cause: error });
  }
}


export async function removeCartItem(userUid: string, productId: number) {
  if (!isDbAvailable()) return memoryStore.removeCartItem(userUid, productId);
  try {
    await db
      .delete(cartItems)
      .where(and(eq(cartItems.userUid, userUid), eq(cartItems.productId, productId)));
    return await getCartForUser(userUid);
  } catch (error) {
    console.error('Failed to remove cart item:', error);
    throw new Error('Unable to remove item from cart.', { cause: error });
  }
}

// Wishlist

export async function getWishlistForUser(userUid: string) {
  if (!isDbAvailable()) return memoryStore.getWishlistForUser(userUid);
  try {
    return await db
      .select({
        id: wishlist.id,
        productId: wishlist.productId,
        savedPrice: wishlist.savedPrice,
        createdAt: wishlist.createdAt,
        name: products.name,
        price: products.price,
        originalPrice: products.originalPrice,
        imageUrl: products.imageUrl,
        stock: products.stock,
        category: products.category,
        rating: products.rating,
      })
      .from(wishlist)
      .innerJoin(products, eq(wishlist.productId, products.id))
      .where(eq(wishlist.userUid, userUid))
      .orderBy(desc(wishlist.createdAt));
  } catch (error) {
    console.error('Failed to fetch wishlist:', error);
    throw new Error('Unable to load wishlist.', { cause: error });
  }
}


export async function toggleWishlistItem(userUid: string, productId: number) {
  if (!isDbAvailable()) return memoryStore.toggleWishlistItem(userUid, productId);
  try {
    const [product] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
    if (!product) throw new Error('PRODUCT_NOT_FOUND');

    const existing = await db
      .select()
      .from(wishlist)
      .where(and(eq(wishlist.userUid, userUid), eq(wishlist.productId, productId)))
      .limit(1);

    if (existing.length > 0) {
      await db.delete(wishlist).where(eq(wishlist.id, existing[0].id));
      return { saved: false, items: await getWishlistForUser(userUid) };
    }

    await db.insert(wishlist).values({
      userUid,
      productId,
      savedPrice: product.price,
    });
    return { saved: true, items: await getWishlistForUser(userUid) };
  } catch (error) {
    if (error instanceof Error && error.message === 'PRODUCT_NOT_FOUND') throw error;
    console.error('Failed to toggle wishlist:', error);
    throw new Error('Unable to update wishlist.', { cause: error });
  }
}

// Addresses

export async function listAddressesForUser(userUid: string) {
  if (!isDbAvailable()) return memoryStore.listAddressesForUser(userUid);
  try {
    return await db
      .select()
      .from(addresses)
      .where(eq(addresses.userUid, userUid))
      .orderBy(desc(addresses.isDefault), desc(addresses.createdAt));
  } catch (error) {
    console.error('Failed to list addresses:', error);
    throw new Error('Unable to load saved addresses.', { cause: error });
  }
}


export async function createAddress(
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
  if (!isDbAvailable()) return memoryStore.createAddress(userUid, data);
  try {
    if (data.isDefault) {
      await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userUid, userUid));
    }
    const [created] = await db
      .insert(addresses)
      .values({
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
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Failed to create address:', error);
    throw new Error('Unable to save address.', { cause: error });
  }
}


export async function updateAddress(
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
  if (!isDbAvailable()) return memoryStore.updateAddress(userUid, id, data);
  try {
    if (data.isDefault) {
      await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userUid, userUid));
    }
    const [updated] = await db
      .update(addresses)
      .set(data)
      .where(and(eq(addresses.id, id), eq(addresses.userUid, userUid)))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('Failed to update address:', error);
    throw new Error('Unable to update address.', { cause: error });
  }
}


export async function deleteAddress(userUid: string, id: number) {
  if (!isDbAvailable()) return memoryStore.deleteAddress(userUid, id);
  try {
    await db.delete(addresses).where(and(eq(addresses.id, id), eq(addresses.userUid, userUid)));
  } catch (error) {
    console.error('Failed to delete address:', error);
    throw new Error('Unable to delete address.', { cause: error });
  }
}

// Coupons

export async function listActiveCoupons() {
  if (!isDbAvailable()) return memoryStore.listActiveCoupons();
  await ensureCatalogSeeded();
  if (!isDbAvailable()) return memoryStore.listActiveCoupons();
  try {
    return await db
      .select()
      .from(coupons)
      .where(eq(coupons.active, true))
      .orderBy(desc(coupons.discountPercent));
  } catch (error) {
    console.error('Failed to list coupons:', error);
    throw new Error('Unable to load offers.', { cause: error });
  }
}


export async function validateCouponCode(code: string, subtotal: number) {
  if (!isDbAvailable()) return memoryStore.validateCouponCode(code, subtotal);
  await ensureCatalogSeeded();
  if (!isDbAvailable()) return memoryStore.validateCouponCode(code, subtotal);
  try {
    const cleanCode = code.trim().toUpperCase();
    const [coupon] = await db.select().from(coupons).where(eq(coupons.code, cleanCode)).limit(1);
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
    return {
      valid: true as const,
      coupon,
      discountAmount,
    };
  } catch (error) {
    console.error('Coupon validation failed:', error);
    return { valid: false as const, error: 'Unable to validate coupon.' };
  }
}

// Reviews

export async function listReviewsForProduct(productId: number) {
  if (!isDbAvailable()) return memoryStore.listReviewsForProduct(productId);
  try {
    return await db
      .select()
      .from(reviews)
      .where(eq(reviews.productId, productId))
      .orderBy(desc(reviews.createdAt));
  } catch (error) {
    console.error('Failed to fetch reviews:', error);
    throw new Error('Unable to load reviews.', { cause: error });
  }
}

export async function listReviewsForUser(userUid: string) {
  if (!isDbAvailable()) return memoryStore.listReviewsForUser(userUid);
  try {
    return await db
      .select({
        id: reviews.id,
        productId: reviews.productId,
        userUid: reviews.userUid,
        userName: reviews.userName,
        rating: reviews.rating,
        comment: reviews.comment,
        createdAt: reviews.createdAt,
        updatedAt: reviews.updatedAt,
        productName: products.name,
        productImageUrl: products.imageUrl,
      })
      .from(reviews)
      .leftJoin(products, eq(reviews.productId, products.id))
      .where(eq(reviews.userUid, userUid))
      .orderBy(desc(reviews.createdAt));
  } catch (error) {
    console.error('Failed to fetch user reviews:', error);
    return [];
  }
}


export async function listRecentReviews() {
  if (!isDbAvailable()) return memoryStore.listRecentReviews();
  try {
    return await db
      .select({
        id: reviews.id,
        productId: reviews.productId,
        userName: reviews.userName,
        rating: reviews.rating,
        comment: reviews.comment,
        createdAt: reviews.createdAt,
        productName: products.name,
      })
      .from(reviews)
      .innerJoin(products, eq(reviews.productId, products.id))
      .orderBy(desc(reviews.createdAt))
      .limit(30);
  } catch (error) {
    console.error('Failed to fetch recent reviews:', error);
    throw new Error('Unable to load reviews.', { cause: error });
  }
}

async function recomputeProductRating(productId: number) {
  const all = await db
    .select({ rating: reviews.rating })
    .from(reviews)
    .where(eq(reviews.productId, productId));
  const avg = all.reduce((s, r) => s + r.rating, 0) / Math.max(1, all.length);
  const nextRating = all.length > 0 ? Number(avg.toFixed(1)) : 4.5;
  await db
    .update(products)
    .set({
      rating: nextRating,
      reviewCount: all.length,
    })
    .where(eq(products.id, productId));
  return { rating: nextRating, reviewCount: all.length };
}


export async function logMessage(entry: {
  userUid?: string | null;
  channel: string;
  recipient: string;
  content: string;
  status: string;
}) {
  if (!isDbAvailable()) return memoryStore.logMessage(entry);
  try {
    const [saved] = await db
      .insert(messageLogs)
      .values({
        userUid: entry.userUid ?? null,
        channel: entry.channel,
        recipient: entry.recipient,
        content: entry.content,
        status: entry.status,
      })
      .returning();
    return saved;
  } catch (error) {
    console.error('Failed to log message:', error);
    return null;
  }
}


export async function recordCommsResults(userUid: string | null, results: CommsResult[]) {
  if (!isDbAvailable()) return memoryStore.recordCommsResults(userUid, results);
  await Promise.all(
    results.map((r) =>
      logMessage({
        userUid,
        channel: r.channel,
        recipient: r.recipient,
        content: r.content,
        status: r.status,
      }),
    ),
  );
}


export async function createAdminAlert(params: {
  type: 'review' | 'order' | 'ticket' | 'call';
  referenceId: number;
  message: string;
}) {
  if (!isDbAvailable()) return memoryStore.createAdminAlert(params);
  try {
    const [alert] = await db.insert(adminAlerts).values(params).returning();
    emitAdminAlert('admin_alert', alert);
    return alert;
  } catch (error) {
    console.error('Admin alert creation failed:', error);
    return null;
  }
}


export async function markAdminAlertRead(alertId: number) {
  if (!isDbAvailable()) return memoryStore.markAdminAlertRead(alertId);
  const [updated] = await db
    .update(adminAlerts)
    .set({ read: true })
    .where(eq(adminAlerts.id, alertId))
    .returning();
  return updated ?? null;
}


export async function markAllAdminAlertsRead() {
  if (!isDbAvailable()) return memoryStore.markAllAdminAlertsRead();
  await db.update(adminAlerts).set({ read: true }).where(eq(adminAlerts.read, false));
}


export async function notifyOrderConfirmed(order: {
  id: number;
  userUid: string;
  totalAmount: number;
  trackingId: string | null;
  items: OrderItemSnapshot[];
  shippingAddress: ShippingAddress;
}) {
  if (!isDbAvailable()) return memoryStore.notifyOrderConfirmed(order);
  const [user] = await db.select().from(users).where(eq(users.uid, order.userUid)).limit(1);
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
  // Admin copies
  if (admin.email) {
    tasks.push(sendEmailResend({ to: admin.email, subject: `[Admin Copy] Order #${order.id} - Kartx`, text: emailBody }));
  }
  if (admin.phone) tasks.push(sendSmsAuto({ to: admin.phone, message: `[Admin] ${smsText}` }));
  if (admin.whatsapp) tasks.push(sendWhatsAppAuto({ to: admin.whatsapp, message: `[Admin] ${smsText}` }));

  const results = await Promise.all(tasks);
  await recordCommsResults(order.userUid, results);

  await createAdminAlert({
    type: 'order',
    referenceId: order.id,
    message: `New paid order #${order.id} · ₹${order.totalAmount} (${itemSummary.slice(0, 60)})`,
  });

  return results;
}


export async function addReview(params: {
  productId: number;
  userUid: string;
  userName: string;
  userAvatar?: string | null;
  rating: number;
  comment: string;
}) {
  if (!isDbAvailable()) return memoryStore.addReview(params);
  try {
    // Prevent duplicate review spam: one review per user per product
    const existing = await db
      .select({ id: reviews.id })
      .from(reviews)
      .where(and(eq(reviews.productId, params.productId), eq(reviews.userUid, params.userUid)))
      .limit(1);
    if (existing.length > 0) {
      throw new Error('DUPLICATE_REVIEW');
    }

    const [created] = await db
      .insert(reviews)
      .values({
        productId: params.productId,
        userUid: params.userUid,
        userName: params.userName,
        userAvatar: params.userAvatar ?? null,
        rating: params.rating,
        comment: params.comment,
      })
      .returning();

    const stats = await recomputeProductRating(params.productId);
    const [prod] = await db
      .select({ name: products.name })
      .from(products)
      .where(eq(products.id, params.productId))
      .limit(1);

    const payload = { review: created, stats };
    emitReviewEvent(params.productId, 'review_insert', payload);
    emitAdminAlert('admin_review', created);

    // Automatic Admin Alert + Email/SMS/WhatsApp notification
    const alertMsg = `${params.userName} gave ${params.rating}★ on ${prod?.name ?? `Product #${params.productId}`}`;
    await createAdminAlert({
      type: 'review',
      referenceId: created.id,
      message: alertMsg,
    });

    const admin = getAdminContacts();
    const reviewBody = `${alertMsg}\n\n"${params.comment}"`;
    const commsTasks: Promise<CommsResult>[] = [];
    if (admin.email) {
      commsTasks.push(sendEmailResend({ to: admin.email, subject: `[Kartx Review] ${alertMsg}`, text: reviewBody }));
    }
    if (admin.phone) commsTasks.push(sendSmsAuto({ to: admin.phone, message: `Kartx Review: ${alertMsg}` }));
    if (admin.whatsapp) commsTasks.push(sendWhatsAppAuto({ to: admin.whatsapp, message: `Kartx Review: ${alertMsg} — "${params.comment}"` }));
    if (commsTasks.length > 0) {
      recordCommsResults(params.userUid, await Promise.all(commsTasks)).catch(() => {});
    }

    return { review: created, stats };
  } catch (error) {
    if (error instanceof Error && error.message === 'DUPLICATE_REVIEW') throw error;
    console.error('Failed to add review:', error);
    throw new Error('Unable to submit review.', { cause: error });
  }
}


export async function updateReview(params: {
  reviewId: number;
  userUid: string;
  rating: number;
  comment: string;
}) {
  if (!isDbAvailable()) return memoryStore.updateReview(params);
  try {
    const [updated] = await db
      .update(reviews)
      .set({
        rating: params.rating,
        comment: params.comment,
        updatedAt: new Date(),
      })
      .where(and(eq(reviews.id, params.reviewId), eq(reviews.userUid, params.userUid)))
      .returning();
    if (!updated) return null;
    const stats = await recomputeProductRating(updated.productId);
    const payload = { review: updated, stats };
    emitReviewEvent(updated.productId, 'review_update', payload);
    return payload;
  } catch (error) {
    console.error('Failed to update review:', error);
    throw new Error('Unable to update review.', { cause: error });
  }
}


export async function deleteReview(reviewId: number, userUid: string, isAdmin = false) {
  if (!isDbAvailable()) return memoryStore.deleteReview(reviewId, userUid, isAdmin);
  try {
    const whereClause = isAdmin
      ? eq(reviews.id, reviewId)
      : and(eq(reviews.id, reviewId), eq(reviews.userUid, userUid));
    const [deleted] = await db.delete(reviews).where(whereClause).returning();
    if (!deleted) return null;
    const stats = await recomputeProductRating(deleted.productId);
    const payload = { reviewId: deleted.id, productId: deleted.productId, stats };
    emitReviewEvent(deleted.productId, 'review_delete', payload);
    return payload;
  } catch (error) {
    console.error('Failed to delete review:', error);
    throw new Error('Unable to delete review.', { cause: error });
  }
}

// Product Q&A

export async function listQuestionsForProduct(productId: number) {
  if (!isDbAvailable()) return memoryStore.listQuestionsForProduct(productId);
  try {
    return await db
      .select()
      .from(productQuestions)
      .where(eq(productQuestions.productId, productId))
      .orderBy(desc(productQuestions.createdAt));
  } catch (error) {
    console.error('Failed to fetch product Q&A:', error);
    throw new Error('Unable to load questions.', { cause: error });
  }
}


export async function askProductQuestion(params: {
  productId: number;
  userUid: string;
  userName: string;
  question: string;
}) {
  if (!isDbAvailable()) return memoryStore.askProductQuestion(params);
  try {
    const [created] = await db.insert(productQuestions).values(params).returning();
    return created;
  } catch (error) {
    console.error('Failed to post question:', error);
    throw new Error('Unable to post question.', { cause: error });
  }
}


export async function answerProductQuestion(questionId: number, answer: string) {
  if (!isDbAvailable()) return memoryStore.answerProductQuestion(questionId, answer);
  try {
    const [updated] = await db
      .update(productQuestions)
      .set({ answer: answer.trim() })
      .where(eq(productQuestions.id, questionId))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('Failed to answer question:', error);
    throw new Error('Unable to save answer.', { cause: error });
  }
}

// Stock Alerts

export async function subscribeStockAlert(userUid: string, productId: number, email: string) {
  if (!isDbAvailable()) return memoryStore.subscribeStockAlert(userUid, productId, email);
  try {
    const [created] = await db
      .insert(stockAlerts)
      .values({ userUid, productId, email: email.trim(), notified: false })
      .onConflictDoUpdate({
        target: [stockAlerts.userUid, stockAlerts.productId],
        set: { email: email.trim(), notified: false },
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Failed to create stock alert:', error);
    throw new Error('Unable to subscribe for stock alert.', { cause: error });
  }
}

// Notifications

export async function listNotificationsForUser(userUid: string) {
  if (!isDbAvailable()) return memoryStore.listNotificationsForUser(userUid);
  try {
    return await db
      .select()
      .from(notifications)
      .where(eq(notifications.userUid, userUid))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
  } catch (error) {
    console.error('Failed to list notifications:', error);
    throw new Error('Unable to load notifications.', { cause: error });
  }
}


export async function markNotificationRead(userUid: string, id: number) {
  if (!isDbAvailable()) return memoryStore.markNotificationRead(userUid, id);
  try {
    const [updated] = await db
      .update(notifications)
      .set({ read: true })
      .where(and(eq(notifications.id, id), eq(notifications.userUid, userUid)))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('Failed to mark notification read:', error);
    throw new Error('Unable to update notification.', { cause: error });
  }
}


export async function markAllNotificationsRead(userUid: string) {
  if (!isDbAvailable()) return memoryStore.markAllNotificationsRead(userUid);
  try {
    await db
      .update(notifications)
      .set({ read: true })
      .where(eq(notifications.userUid, userUid));
  } catch (error) {
    console.error('Failed to mark all notifications read:', error);
    throw new Error('Unable to update notifications.', { cause: error });
  }
}

// Orders & Tracking

export async function createPendingOrder(params: {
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
  if (!isDbAvailable()) return memoryStore.createPendingOrder(params);
  try {
    const trackingId = generateTrackingId();
    const loyaltyPointsEarned = Math.max(10, Math.floor(params.totalAmount / 100) * 2);
    const deliveryLat = params.shippingAddress.lat ?? 23.0396;
    const deliveryLng = params.shippingAddress.lng ?? 72.566;

    const [created] = await db
      .insert(orders)
      .values({
        userUid: params.userUid,
        items: params.items,
        subtotalAmount: params.subtotalAmount,
        discountAmount: params.discountAmount,
        giftWrapFee: params.giftWrapFee,
        loyaltyPointsUsed: params.loyaltyPointsUsed,
        loyaltyPointsEarned,
        couponCode: params.couponCode,
        giftWrap: params.giftWrap,
        giftMessage: params.giftMessage,
        deliverySlot: params.deliverySlot,
        totalAmount: params.totalAmount,
        shippingAddress: params.shippingAddress,
        paymentStatus: 'pending',
        razorpayOrderId: params.razorpayOrderId,
        deliveryStatus: 'Order Placed',
        trackingId,
        warehouseLat: WAREHOUSE_COORDS.lat,
        warehouseLng: WAREHOUSE_COORDS.lng,
        deliveryLat,
        deliveryLng,
        paymentMode: params.paymentMode,
      })
      .returning();

    await db.insert(orderTracking).values({
      orderId: created.id,
      status: 'Order Placed',
      locationLat: WAREHOUSE_COORDS.lat,
      locationLng: WAREHOUSE_COORDS.lng,
      note: 'Order registered at Kartx Fulfillment Hub, Ahmedabad.',
    });

    return {
      ...created,
      deliveryFee: params.deliveryFee,
      platformFee: params.platformFee,
      gstAmount: params.gstAmount,
    };
  } catch (error) {
    console.error('Failed to create order:', error);
    throw new Error('Unable to create order.', { cause: error });
  }
}


export async function getOrderForUserById(userUid: string, orderId: number) {
  if (!isDbAvailable()) return memoryStore.getOrderForUserById(userUid, orderId);
  try {
    const [order] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userUid, userUid)))
      .limit(1);
    return order ?? null;
  } catch (error) {
    console.error('Failed to fetch order:', error);
    throw new Error('Unable to load order.', { cause: error });
  }
}


export async function isPaymentRefUsed(paymentRef: string): Promise<boolean> {
  if (!isDbAvailable()) return memoryStore.isPaymentRefUsed(paymentRef);
  try {
    const [existing] = await db
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.paymentStatus, 'paid'), eq(orders.razorpayPaymentId, paymentRef.trim())))
      .limit(1);
    return Boolean(existing);
  } catch (error) {
    if (isDbConnectionError(error)) {
      markDbUnavailable(error);
      return memoryStore.isPaymentRefUsed(paymentRef);
    }
    return false;
  }
}


export async function listOrdersForUser(userUid: string) {
  if (!isDbAvailable()) return memoryStore.listOrdersForUser(userUid);
  try {
    return await db
      .select()
      .from(orders)
      .where(eq(orders.userUid, userUid))
      .orderBy(desc(orders.createdAt));
  } catch (error) {
    console.error('Failed to list orders:', error);
    throw new Error('Unable to load orders.', { cause: error });
  }
}


export async function markOrderPaidAtomic(params: {
  userUid: string;
  orderId: number;
  razorpayPaymentId: string;
  razorpaySignature: string;
}) {
  if (!isDbAvailable()) return memoryStore.markOrderPaidAtomic(params);
  try {
    const result = await db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(orders)
        .where(and(eq(orders.id, params.orderId), eq(orders.userUid, params.userUid)))
        .limit(1);
      if (!order) throw new Error('ORDER_NOT_FOUND');
      if (order.paymentStatus === 'paid') return order;

      for (const item of order.items) {
        await tx
          .update(products)
          .set({
            stock: sql`GREATEST(0, ${products.stock} - ${item.quantity})`,
          })
          .where(eq(products.id, item.productId));
      }

      // Deduct redeemed points and credit earned points
      const netPointsDelta = order.loyaltyPointsEarned - order.loyaltyPointsUsed;
      await tx
        .update(users)
        .set({
          loyaltyPoints: sql`GREATEST(0, ${users.loyaltyPoints} + ${netPointsDelta})`,
        })
        .where(eq(users.uid, params.userUid));

      const [updated] = await tx
        .update(orders)
        .set({
          paymentStatus: 'paid',
          razorpayPaymentId: params.razorpayPaymentId,
          razorpaySignature: params.razorpaySignature,
          deliveryStatus: 'Packed',
        })
        .where(and(eq(orders.id, params.orderId), eq(orders.userUid, params.userUid)))
        .returning();

      await tx.insert(orderTracking).values({
        orderId: updated.id,
        status: 'Packed',
        locationLat: updated.warehouseLat,
        locationLng: updated.warehouseLng,
        note: 'Payment verified. Package sealed and queued for courier dispatch.',
      });

      await tx.delete(cartItems).where(eq(cartItems.userUid, params.userUid));
      return updated;
    });

    await createNotification({
      userUid: params.userUid,
      title: `Order #${result.id} confirmed`,
      message: `Payment verified! Tracking ID ${result.trackingId}. You earned ${result.loyaltyPointsEarned} loyalty points.`,
      type: 'order',
      link: `/track/${result.trackingId}`,
    });

    return result;
  } catch (error) {
    if (error instanceof Error && error.message === 'ORDER_NOT_FOUND') throw error;
    console.error('Failed to finalize paid order:', error);
    throw new Error('Unable to finalize order payment.', { cause: error });
  }
}


export async function updatePendingOrderStatus(params: {
  userUid: string;
  orderId: number;
  status: 'failed' | 'cancelled';
}) {
  if (!isDbAvailable()) return memoryStore.updatePendingOrderStatus(params);
  try {
    const [updated] = await db
      .update(orders)
      .set({ paymentStatus: params.status })
      .where(
        and(
          eq(orders.id, params.orderId),
          eq(orders.userUid, params.userUid),
          eq(orders.paymentStatus, 'pending'),
        ),
      )
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('Failed to update order status:', error);
    throw new Error('Unable to update order status.', { cause: error });
  }
}


export async function getTrackingByTrackingId(trackingId: string, userUid: string, isAdmin: boolean) {
  if (!isDbAvailable()) return memoryStore.getTrackingByTrackingId(trackingId, userUid, isAdmin);
  try {
    const clean = trackingId.trim().toUpperCase();
    const [order] = await db.select().from(orders).where(eq(orders.trackingId, clean)).limit(1);
    if (!order) return null;
    if (!isAdmin && order.userUid !== userUid) {
      throw new Error('FORBIDDEN');
    }
    const events = await db
      .select()
      .from(orderTracking)
      .where(eq(orderTracking.orderId, order.id))
      .orderBy(asc(orderTracking.timestamp), asc(orderTracking.id));
    return { order, events };
  } catch (error) {
    if (error instanceof Error && error.message === 'FORBIDDEN') throw error;
    console.error('Failed to load tracking:', error);
    throw new Error('Unable to load tracking details.', { cause: error });
  }
}


export async function appendTrackingEvent(params: {
  orderId: number;
  status: string;
  lat: number;
  lng: number;
  note: string;
  etaMinutes?: number;
}) {
  if (!isDbAvailable()) return memoryStore.appendTrackingEvent(params);
  try {
    const [order] = await db.select().from(orders).where(eq(orders.id, params.orderId)).limit(1);
    if (!order) return null;

    const [event] = await db
      .insert(orderTracking)
      .values({
        orderId: order.id,
        status: params.status,
        locationLat: params.lat,
        locationLng: params.lng,
        note: params.note,
      })
      .returning();

    // Upsert live tracking_sessions row
    const existingSession = await db
      .select({ id: trackingSessions.id })
      .from(trackingSessions)
      .where(eq(trackingSessions.orderId, order.id))
      .limit(1);
    const eta = params.etaMinutes ?? (params.status === 'Delivered' ? 0 : 15);
    if (existingSession.length > 0) {
      await db
        .update(trackingSessions)
        .set({ courierLat: params.lat, courierLng: params.lng, etaMinutes: eta, updatedAt: new Date() })
        .where(eq(trackingSessions.orderId, order.id));
    } else {
      await db.insert(trackingSessions).values({
        orderId: order.id,
        courierLat: params.lat,
        courierLng: params.lng,
        etaMinutes: eta,
      });
    }

    const statusChanged = order.deliveryStatus !== params.status;
    await db
      .update(orders)
      .set({ deliveryStatus: params.status })
      .where(eq(orders.id, order.id));

    if (order.trackingId) {
      emitToOrder(order.trackingId, 'tracking_update', {
        status: params.status,
        etaMinutes: eta,
        event,
      });
    }

    if (statusChanged) {
      await createNotification({
        userUid: order.userUid,
        title: `Order #${order.id}: ${params.status}`,
        message: params.note,
        type: 'tracking',
        link: order.trackingId ? `/track/${order.trackingId}` : '/orders',
      });
      if (params.status === 'Out for Delivery' || params.status === 'Delivered') {
        const [u] = await db.select().from(users).where(eq(users.uid, order.userUid)).limit(1);
        const msg = `Kartx Order #${order.id} is now ${params.status}! ${params.note}`;
        const tasks: Promise<CommsResult>[] = [];
        if (u?.email) tasks.push(sendEmailResend({ to: u.email, subject: `Kartx Order #${order.id} — ${params.status}`, text: msg }));
        if (order.shippingAddress?.phone) tasks.push(sendSmsAuto({ to: order.shippingAddress.phone, message: msg }));
        if (tasks.length > 0) {
          recordCommsResults(order.userUid, await Promise.all(tasks)).catch(() => {});
        }
      }
    }

    return event;
  } catch (error) {
    console.error('Failed to append tracking event:', error);
    throw new Error('Unable to record tracking update.', { cause: error });
  }
}

// Help Center Tickets + Call Recordings + Push Subscriptions

export async function createHelpTicket(params: {
  userUid: string;
  subject: string;
  message: string;
  userEmail?: string;
}) {
  if (!isDbAvailable()) return memoryStore.createHelpTicket(params);
  const [ticket] = await db
    .insert(helpTickets)
    .values({
      userUid: params.userUid,
      subject: params.subject,
      message: params.message,
      status: 'open',
    })
    .returning();

  emitAdminAlert('admin_ticket', ticket);
  await createAdminAlert({
    type: 'ticket',
    referenceId: ticket.id,
    message: `New Help Ticket #${ticket.id}: ${params.subject}`,
  });

  const admin = getAdminContacts();
  const tasks: Promise<CommsResult>[] = [];
  if (params.userEmail) {
    tasks.push(
      sendEmailResend({
        to: params.userEmail,
        subject: `Kartx Support Ticket #${ticket.id} Received`,
        text: `Hi, we received your ticket "${params.subject}". Our support team will reply shortly.`,
      }),
    );
  }
  if (admin.email) {
    tasks.push(
      sendEmailResend({
        to: admin.email,
        subject: `[Kartx Ticket #${ticket.id}] ${params.subject}`,
        text: params.message,
      }),
    );
  }
  if (admin.phone) {
    tasks.push(
      sendSmsAuto({
        to: admin.phone,
        message: `Kartx Ticket #${ticket.id}: ${params.subject}`,
      }),
    );
  }
  if (admin.whatsapp) {
    tasks.push(
      sendWhatsAppAuto({
        to: admin.whatsapp,
        message: `Kartx Ticket #${ticket.id}: ${params.subject} — ${params.message.slice(0, 140)}`,
      }),
    );
  }
  if (tasks.length > 0) {
    recordCommsResults(params.userUid, await Promise.all(tasks)).catch(() => {});
  }
  return ticket;
}


export async function listHelpTicketsForUser(userUid: string) {
  if (!isDbAvailable()) return memoryStore.listHelpTicketsForUser(userUid);
  return db
    .select()
    .from(helpTickets)
    .where(eq(helpTickets.userUid, userUid))
    .orderBy(desc(helpTickets.createdAt));
}


export async function getStoredAdminPasswordHash(): Promise<{ salt: string; hashHex: string } | null> {
  if (!isDbAvailable()) return memoryStore.getStoredAdminPasswordHash();
  await ensureRuntimeSchema();
  if (!isDbAvailable()) return memoryStore.getStoredAdminPasswordHash();
  const [row] = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.key, 'admin_password_hash'))
    .limit(1);
  if (!row || !row.value.includes(':')) return null;
  const [salt, hashHex] = row.value.split(':');
  if (!salt || !hashHex) return null;
  return { salt, hashHex };
}


export async function setStoredAdminPasswordHash(salt: string, hashHex: string): Promise<void> {
  if (!isDbAvailable()) return memoryStore.setStoredAdminPasswordHash(salt, hashHex);
  await ensureRuntimeSchema();
  if (!isDbAvailable()) return memoryStore.setStoredAdminPasswordHash(salt, hashHex);
  const value = `${salt}:${hashHex}`;
  await db
    .insert(appSettings)
    .values({ key: 'admin_password_hash', value, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { value, updatedAt: new Date() },
    });
}


export async function saveCallRecording(params: {
  userUid: string;
  ticketId?: number | null;
  duration: number;
  mimeType: string;
  audioData?: string | null;
  transcriptKeywords?: string;
  recordingUrlOverride?: string | null;
}) {
  if (!isDbAvailable()) return memoryStore.saveCallRecording(params);
  await ensureRuntimeSchema();
  if (!isDbAvailable()) return memoryStore.saveCallRecording(params);
  const [created] = await db
    .insert(callRecordings)
    .values({
      userUid: params.userUid,
      ticketId: params.ticketId ?? null,
      recordingUrl: params.recordingUrlOverride || '/api/help/recordings/pending',
      duration: params.duration,
      mimeType: params.mimeType,
      transcriptKeywords: (params.transcriptKeywords ?? '').slice(0, 300),
      audioData: params.audioData ?? null,
    })
    .returning();

  const finalUrl = params.recordingUrlOverride || `/api/help/recordings/${created.id}/audio`;
  const [updated] = await db
    .update(callRecordings)
    .set({ recordingUrl: finalUrl })
    .where(eq(callRecordings.id, created.id))
    .returning({
      id: callRecordings.id,
      userUid: callRecordings.userUid,
      ticketId: callRecordings.ticketId,
      recordingUrl: callRecordings.recordingUrl,
      duration: callRecordings.duration,
      mimeType: callRecordings.mimeType,
      transcriptKeywords: callRecordings.transcriptKeywords,
      createdAt: callRecordings.createdAt,
    });
  return updated;
}


export async function completeSupportCall(params: {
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
  if (!isDbAvailable()) return memoryStore.completeSupportCall(params);
  await ensureRuntimeSchema();
  if (!isDbAvailable()) return memoryStore.completeSupportCall(params);
  const cleanIssue = params.detectedIssue.trim().slice(0, 120) || 'General Support';
  const cleanKeywords = params.transcriptKeywords.trim().slice(0, 300) || cleanIssue;
  const ticketBody = [
    params.summaryText.trim(),
    params.chatTranscript?.trim() ? `\n--- Call Assistant Transcript ---\n${params.chatTranscript.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n')
    .slice(0, 2000);

  // 1. Auto-create help ticket linked to the call
  const [ticket] = await db
    .insert(helpTickets)
    .values({
      userUid: params.userUid,
      subject: cleanIssue,
      message: ticketBody,
      status: 'auto-created from call',
    })
    .returning();

  // 2. Save call recording linked to the ticket
  const recording = await saveCallRecording({
    userUid: params.userUid,
    ticketId: ticket.id,
    duration: Math.max(0, Math.round(params.duration)),
    mimeType: params.mimeType || 'audio/webm',
    audioData: params.audioData ?? null,
    transcriptKeywords: cleanKeywords,
    recordingUrlOverride: params.recordingUrlOverride ?? null,
  });

  // 3. Create real-time admin alert for dashboard bell
  const callerLabel = params.userName || params.userEmail || params.userUid;
  const alertMessage = `New support call from ${callerLabel}, issue: ${cleanIssue}, duration: ${Math.max(0, Math.round(params.duration))}s`;
  const alert = await createAdminAlert({
    type: 'call',
    referenceId: recording.id,
    message: alertMessage,
  });
  emitAdminAlert('admin_ticket', ticket);
  emitAdminAlert('admin_call', { ticket, recording, alert });

  // 4. Optional Email / SMS / WhatsApp summary to admin (never blocks or fails the call)
  try {
    const admin = getAdminContacts();
    const tasks: Promise<CommsResult>[] = [];
    if (admin.email) {
      tasks.push(
        sendEmailResend({
          to: admin.email,
          subject: `[Kartx Call #${recording.id}] ${cleanIssue}`,
          text: `${alertMessage}\nTicket #${ticket.id} (${ticket.status})\nSummary: ${params.summaryText}`,
        }),
      );
    }
    if (admin.whatsapp) {
      tasks.push(
        sendWhatsAppAuto({
          to: admin.whatsapp,
          message: `Kartx Call Alert: ${alertMessage}. Ticket #${ticket.id}.`,
        }),
      );
    }
    if (admin.phone) {
      tasks.push(
        sendSmsAuto({
          to: admin.phone,
          message: `Kartx: ${alertMessage}. Ticket #${ticket.id}.`,
        }),
      );
    }
    if (tasks.length > 0) {
      const results = await Promise.all(tasks);
      recordCommsResults(params.userUid, results).catch(() => {});
    }
  } catch {
    // Non-blocking when comms env vars are not configured
  }

  return { ticket, recording, alert, summary: params.summaryText };
}


export async function listCallRecordingsForUser(userUid: string) {
  if (!isDbAvailable()) return memoryStore.listCallRecordingsForUser(userUid);
  await ensureRuntimeSchema();
  if (!isDbAvailable()) return memoryStore.listCallRecordingsForUser(userUid);
  return db
    .select({
      id: callRecordings.id,
      userUid: callRecordings.userUid,
      ticketId: callRecordings.ticketId,
      recordingUrl: callRecordings.recordingUrl,
      duration: callRecordings.duration,
      mimeType: callRecordings.mimeType,
      transcriptKeywords: callRecordings.transcriptKeywords,
      createdAt: callRecordings.createdAt,
    })
    .from(callRecordings)
    .where(eq(callRecordings.userUid, userUid))
    .orderBy(desc(callRecordings.createdAt));
}


export async function getCallRecordingById(id: number) {
  if (!isDbAvailable()) return memoryStore.getCallRecordingById(id);
  await ensureRuntimeSchema();
  if (!isDbAvailable()) return memoryStore.getCallRecordingById(id);
  const [row] = await db.select().from(callRecordings).where(eq(callRecordings.id, id)).limit(1);
  return row ?? null;
}


export async function savePushSubscription(params: {
  userUid: string;
  endpoint: string;
  keys: Record<string, string>;
}) {
  if (!isDbAvailable()) return memoryStore.savePushSubscription(params);
  const [saved] = await db.insert(pushSubscriptions).values(params).returning();
  return saved;
}


export async function cleanupOldNotifications() {
  if (!isDbAvailable()) return memoryStore.cleanupOldNotifications();
  try {
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    await db.delete(notifications).where(lte(notifications.createdAt, cutoff));
  } catch {
    // Non-blocking
  }
}


export async function saveContactMessage(params: {
  name: string;
  email: string;
  subject: string;
  message: string;
}) {
  if (!isDbAvailable()) return memoryStore.saveContactMessage(params);
  try {
    const [created] = await db.insert(contactMessages).values(params).returning();
    return created;
  } catch (error) {
    console.error('Failed to save contact message:', error);
    throw new Error('Unable to send your message.', { cause: error });
  }
}

// Admin operations

export async function getAdminAnalytics() {
  if (!isDbAvailable()) return memoryStore.getAdminAnalytics();
  try {
    const [
      allOrders,
      allProducts,
      allCategories,
      allAddresses,
      allUsers,
      allQuestions,
      allTracking,
      allCartRows,
      allWishlistRows,
      allReviews,
      allCoupons,
      allNotifications,
      allTickets,
      allRecordings,
      allMessageLogs,
      allTrackingSessions,
      allAdminAlerts,
    ] = await Promise.all([
      db.select().from(orders).orderBy(desc(orders.createdAt)),
      db.select().from(products).orderBy(desc(products.id)),
      db.select().from(categories).orderBy(asc(categories.id)),
      db.select().from(addresses).orderBy(desc(addresses.createdAt)).limit(200),
      db.select().from(users).orderBy(desc(users.createdAt)),
      db.select().from(productQuestions).orderBy(desc(productQuestions.createdAt)).limit(50),
      db.select().from(orderTracking).orderBy(desc(orderTracking.timestamp)).limit(200),
      db.select().from(cartItems).orderBy(desc(cartItems.id)).limit(200),
      db.select().from(wishlist).orderBy(desc(wishlist.id)).limit(200),
      db.select().from(reviews).orderBy(desc(reviews.createdAt)).limit(200),
      db.select().from(coupons).orderBy(desc(coupons.id)),
      db.select().from(notifications).orderBy(desc(notifications.createdAt)).limit(200),
      db.select().from(helpTickets).orderBy(desc(helpTickets.createdAt)).limit(200),
      db
        .select({
          id: callRecordings.id,
          userUid: callRecordings.userUid,
          ticketId: callRecordings.ticketId,
          recordingUrl: callRecordings.recordingUrl,
          duration: callRecordings.duration,
          mimeType: callRecordings.mimeType,
          transcriptKeywords: callRecordings.transcriptKeywords,
          createdAt: callRecordings.createdAt,
        })
        .from(callRecordings)
        .orderBy(desc(callRecordings.createdAt))
        .limit(200),
      db.select().from(messageLogs).orderBy(desc(messageLogs.sentAt)).limit(200),
      db.select().from(trackingSessions).orderBy(desc(trackingSessions.updatedAt)).limit(200),
      db.select().from(adminAlerts).orderBy(desc(adminAlerts.createdAt)).limit(200),
    ]);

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
      if (order.paymentStatus === 'paid') {
        d.revenue += order.totalAmount;
      }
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
        totalUsers: allUsers.length,
        totalProducts: allProducts.length,
        lowStockCount: allProducts.filter((p) => p.stock <= 10).length,
        unreadAlerts: allAdminAlerts.filter((a) => !a.read).length,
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
      orderTracking: allTracking,
      cart: allCartRows,
      wishlist: allWishlistRows,
      reviews: allReviews,
      coupons: allCoupons,
      notifications: allNotifications,
      helpTickets: allTickets,
      callRecordings: allRecordings,
      messageLogs: allMessageLogs,
      trackingSessions: allTrackingSessions,
      adminAlerts: allAdminAlerts,
      products: allProducts,
      categories: allCategories,
      addresses: allAddresses,
      users: allUsers.map((u) => ({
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
      questions: allQuestions,
      resellListings: await memoryStore.listAllResellListings(),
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
      source: 'postgres',
    };
  } catch (error) {
    console.error('Failed to compute admin analytics:', error);
    throw new Error('Unable to load admin dashboard.', { cause: error });
  }
}


export async function adminCreateProduct(data: {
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
  if (!isDbAvailable()) return memoryStore.adminCreateProduct(data);
  try {
    const slug = `${data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${crypto
      .randomBytes(2)
      .toString('hex')}`;
    const [created] = await db
      .insert(products)
      .values({
        slug,
        name: data.name,
        description: data.description,
        price: data.price,
        originalPrice: data.originalPrice ?? data.price,
        imageUrl: data.imageUrl || 'svg:laptop-stand',
        stock: data.stock,
        category: data.category,
        specs: data.specs ?? '',
        isFeatured: Boolean(data.isFeatured),
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Admin create product failed:', error);
    throw new Error('Unable to create product.', { cause: error });
  }
}


export async function adminUpdateProduct(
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
  if (!isDbAvailable()) return memoryStore.adminUpdateProduct(id, data);
  try {
    const [existing] = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (!existing) return null;

    const [updated] = await db
      .update(products)
      .set({
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.price !== undefined
          ? {
              price: data.price,
              originalPrice:
                data.originalPrice !== undefined
                  ? data.originalPrice
                  : data.price < existing.price
                    ? existing.price
                    : existing.originalPrice,
            }
          : data.originalPrice !== undefined
            ? { originalPrice: data.originalPrice }
            : {}),
        ...(data.imageUrl !== undefined ? { imageUrl: data.imageUrl } : {}),
        ...(data.stock !== undefined ? { stock: data.stock } : {}),
        ...(data.category !== undefined ? { category: data.category } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.specs !== undefined ? { specs: data.specs } : {}),
      })
      .where(eq(products.id, id))
      .returning();

    // Price Drop Alerts for wishlisted users
    if (data.price !== undefined && data.price < existing.price) {
      const watchers = await db
        .select({ userUid: wishlist.userUid })
        .from(wishlist)
        .where(eq(wishlist.productId, id));
      for (const watcher of watchers) {
        await createNotification({
          userUid: watcher.userUid,
          title: `Price drop: ${updated.name}`,
          message: `Now ₹${data.price.toLocaleString('en-IN')} (down from ₹${existing.price.toLocaleString('en-IN')}).`,
          type: 'price_drop',
          link: `/product/${id}`,
        });
      }
    }

    // Back-in-Stock Alerts
    if (existing.stock === 0 && data.stock !== undefined && data.stock > 0) {
      const subscribers = await db
        .select()
        .from(stockAlerts)
        .where(and(eq(stockAlerts.productId, id), eq(stockAlerts.notified, false)));
      for (const sub of subscribers) {
        await createNotification({
          userUid: sub.userUid,
          title: `Back in stock: ${updated.name}`,
          message: `${updated.stock} units are now available. Order before it sells out again.`,
          type: 'stock',
          link: `/product/${id}`,
        });
        await db.update(stockAlerts).set({ notified: true }).where(eq(stockAlerts.id, sub.id));
      }
    }

    return updated;
  } catch (error) {
    console.error('Admin update product failed:', error);
    throw new Error('Unable to update product.', { cause: error });
  }
}


export async function adminDeleteProduct(id: number) {
  if (!isDbAvailable()) return memoryStore.adminDeleteProduct(id);
  try {
    await db.delete(products).where(eq(products.id, id));
  } catch (error) {
    console.error('Admin delete product failed:', error);
    throw new Error('Unable to delete product.', { cause: error });
  }
}


export async function listSitePages() {
  if (!isDbAvailable()) return memoryStore.listSitePages();
  await ensureCatalogSeeded();
  if (!isDbAvailable()) return memoryStore.listSitePages();
  return db.select().from(sitePages).orderBy(asc(sitePages.id));
}


export async function getSitePageBySlug(slug: string) {
  if (!isDbAvailable()) return memoryStore.getSitePageBySlug(slug);
  await ensureCatalogSeeded();
  if (!isDbAvailable()) return memoryStore.getSitePageBySlug(slug);
  const [page] = await db.select().from(sitePages).where(eq(sitePages.slug, slug)).limit(1);
  return page ?? null;
}


export async function upsertSitePage(data: {
  slug: string;
  title: string;
  contentHtml: string;
}) {
  if (!isDbAvailable()) return memoryStore.upsertSitePage(data);
  await ensureCatalogSeeded();
  if (!isDbAvailable()) return memoryStore.upsertSitePage(data);
  const now = new Date();
  const [existing] = await db
    .select()
    .from(sitePages)
    .where(eq(sitePages.slug, data.slug))
    .limit(1);
  if (existing) {
    const [updated] = await db
      .update(sitePages)
      .set({
        title: data.title,
        contentHtml: data.contentHtml,
        updatedAt: now,
      })
      .where(eq(sitePages.slug, data.slug))
      .returning();
    return updated;
  }
  const [created] = await db
    .insert(sitePages)
    .values({
      slug: data.slug,
      title: data.title,
      contentHtml: data.contentHtml,
      updatedAt: now,
    })
    .returning();
  return created;
}

// Reseller Hub Shops & Listings
export async function getResellShopByUid(userUid: string) {
  return memoryStore.getResellShopByUid(userUid);
}

export async function getResellShopByHandle(handle: string) {
  return memoryStore.getResellShopByHandle(handle);
}

export async function listResellShops() {
  return memoryStore.listResellShops();
}

export async function upsertResellShop(params: {
  userUid: string;
  handle?: string;
  shopName: string;
  tagline?: string;
  city?: string;
  whatsapp?: string;
  logoUrl?: string;
  bannerColor?: string;
}) {
  return memoryStore.upsertResellShop(params);
}

export async function listResellListings(userUid: string) {
  return memoryStore.listResellListings(userUid);
}

export async function listPublishedResellListings(options?: {
  search?: string;
  category?: string;
  shopHandle?: string;
}) {
  return memoryStore.listPublishedResellListings(options);
}

export async function getResellListingByCode(code: string) {
  return memoryStore.getResellListingByCode(code);
}

export async function createOrUpdateResellListing(params: {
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
  return memoryStore.createOrUpdateResellListing(params);
}

export async function setResellListingPublished(userUid: string, id: number, isPublished: boolean) {
  return memoryStore.setResellListingPublished(userUid, id, isPublished);
}

export async function recordResellSale(userUid: string, id: number, quantity = 1) {
  return memoryStore.recordResellSale(userUid, id, quantity);
}

export async function recordResellPurchaseById(id: number, quantity = 1) {
  return memoryStore.recordResellPurchaseById(id, quantity);
}

export async function deleteResellListing(userUid: string, id: number) {
  return memoryStore.deleteResellListing(userUid, id);
}

export async function adminSetResellPublished(id: number, isPublished: boolean) {
  return memoryStore.adminSetResellPublished(id, isPublished);
}

export async function adminDeleteResellListing(id: number) {
  return memoryStore.adminDeleteResellListing(id);
}

