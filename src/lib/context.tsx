import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { auth, authFetch } from './firebase.ts';
import { trackStoreEvent } from './activity.ts';
import { supabase } from './supabase.ts';
import {
  TARGET_CATALOG_SIZE,
  generateExtraCatalogProducts,
} from '../db/catalog-generator.ts';
import { SAMPLE_CATEGORIES, SAMPLE_PRODUCTS } from '../db/seed-data.ts';
import type {
  AppNotification,
  CartItem,
  Category,
  CurrencyCode,
  Product,
  UserProfile,
  WishlistItem,
} from '../types.ts';

interface AppContextValue {
  path: string;
  searchParams: URLSearchParams;
  navigate: (to: string) => void;
  firebaseUser: User | null;
  authReady: boolean;
  profile: UserProfile | null;
  setProfile: (u: UserProfile | null) => void;
  refreshProfile: () => Promise<void>;
  categories: Category[];
  allProducts: Product[];
  totalProductsCount: number;
  productsLoading: boolean;
  refreshProducts: () => Promise<void>;
  cartItems: CartItem[];
  cartTotal: number;
  cartCount: number;
  cartLoading: boolean;
  refreshCart: (force?: boolean) => Promise<void>;
  clearCart: () => void;
  addToCart: (product: Product, qty?: number) => Promise<boolean>;
  updateCartQty: (productId: number, qty: number) => Promise<void>;
  removeCartItem: (productId: number) => Promise<void>;
  wishlist: WishlistItem[];
  toggleWishlist: (productId: number) => Promise<void>;
  compareIds: number[];
  toggleCompare: (productId: number) => void;
  clearCompare: () => void;
  recentlyViewed: number[];
  recordViewed: (productId: number) => void;
  notifications: AppNotification[];
  unreadCount: number;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: number) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  currency: CurrencyCode;
  toggleCurrency: () => void;
  darkMode: boolean;
  toggleDarkMode: () => void;
  razorpayConfigured: boolean;
  giftWrapFee: number;
  showToast: (msg: string, tone?: 'info' | 'success' | 'error') => void;
  appliedCoupon: { code: string; discountAmount: number } | null;
  setAppliedCoupon: (c: { code: string; discountAmount: number } | null) => void;
  guestMode: boolean;
  continueAsGuest: () => void;
  exitGuestMode: () => void;
  adminToken: string | null;
  setAdminToken: (token: string | null) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

function safeGetStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage access/quota errors (e.g. restricted iframes)
  }
}

function safeRemoveStorage(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage access errors
  }
}

function readJsonArray(key: string): number[] {
  try {
    const raw = safeGetStorage(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'number') : [];
  } catch {
    return [];
  }
}

const CART_STORAGE_KEY = 'kartx-cart';
const WISHLIST_STORAGE_KEY = 'kartx-wishlist';

function readLocalCart(): CartItem[] {
  try {
    const raw = safeGetStorage(CART_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CartItem =>
        Boolean(item) &&
        typeof item.productId === 'number' &&
        typeof item.quantity === 'number' &&
        item.quantity > 0 &&
        typeof item.price === 'number',
    );
  } catch {
    return [];
  }
}

function writeLocalCart(items: CartItem[]): void {
  safeSetStorage(CART_STORAGE_KEY, JSON.stringify(items));
}

function computeCartTotals(items: CartItem[]): { totalAmount: number; totalCount: number } {
  let totalAmount = 0;
  let totalCount = 0;
  for (const item of items) {
    totalAmount += item.price * item.quantity;
    totalCount += item.quantity;
  }
  return { totalAmount, totalCount };
}

function readLocalWishlist(): WishlistItem[] {
  try {
    const raw = safeGetStorage(WISHLIST_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is WishlistItem =>
        Boolean(item) && typeof item.productId === 'number' && typeof item.name === 'string',
    );
  } catch {
    return [];
  }
}

function writeLocalWishlist(items: WishlistItem[]): void {
  safeSetStorage(WISHLIST_STORAGE_KEY, JSON.stringify(items));
}

const INITIAL_CATEGORIES: Category[] = SAMPLE_CATEGORIES.map((c, idx) => ({
  id: idx + 1,
  name: c.name,
  slug: c.slug,
  imageUrl: c.imageUrl,
  description: c.description,
}));

const INITIAL_SEEDED_PRODUCTS: Product[] = SAMPLE_PRODUCTS.map((p, idx) => ({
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
  createdAt: '2026-12-01T00:00:00.000Z',
}));

const INITIAL_EXTRA_PRODUCTS: Product[] = generateExtraCatalogProducts(
  INITIAL_SEEDED_PRODUCTS.length,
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
  createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : '2026-12-01T00:00:00.000Z',
}));

const INITIAL_PRODUCTS: Product[] = [...INITIAL_SEEDED_PRODUCTS, ...INITIAL_EXTRA_PRODUCTS];

function mergeCatalogProducts(liveRows: Product[]): Product[] {
  if (!Array.isArray(liveRows) || liveRows.length === 0) return INITIAL_PRODUCTS;
  const byId = new Map<number, Product>();
  const bySlug = new Map<string, Product>();
  for (const base of INITIAL_PRODUCTS) {
    byId.set(base.id, base);
    if (base.slug) bySlug.set(base.slug, base);
  }
  const extraLive: Product[] = [];
  for (const item of liveRows) {
    if (byId.has(item.id)) {
      byId.set(item.id, item);
    } else if (item.slug && bySlug.has(item.slug)) {
      const existing = bySlug.get(item.slug)!;
      byId.set(existing.id, { ...item, id: existing.id });
    } else {
      extraLive.push(item);
    }
  }
  return [...extraLive, ...Array.from(byId.values())];
}

const RAW_APP_BASE = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
const APP_BASE = RAW_APP_BASE === '.' ? '' : RAW_APP_BASE;

function stripAppBase(pathname: string): string {
  if (!APP_BASE) return pathname || '/';
  if (pathname === APP_BASE || pathname === `${APP_BASE}/`) return '/';
  if (pathname.startsWith(`${APP_BASE}/`)) return pathname.slice(APP_BASE.length) || '/';
  return pathname || '/';
}

function withAppBase(target: string): string {
  if (!APP_BASE) return target;
  if (target.startsWith(`${APP_BASE}/`) || target === APP_BASE) return target;
  return `${APP_BASE}${target.startsWith('/') ? target : `/${target}`}`;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [locationStr, setLocationStr] = useState(() => {
    try {
      return stripAppBase(window.location.pathname) + window.location.search;
    } catch {
      return '/';
    }
  });
  let path = '/';
  let searchParams = new URLSearchParams();
  try {
    const safeOrigin =
      window.location.origin && window.location.origin !== 'null'
        ? window.location.origin
        : 'https://kartx.local';
    const url = new URL(locationStr.startsWith('/') ? locationStr : `/${locationStr}`, safeOrigin);
    path = url.pathname || '/';
    searchParams = url.searchParams;
  } catch {
    path = '/';
    searchParams = new URLSearchParams();
  }

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [allProducts, setAllProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [totalProductsCount, setTotalProductsCount] = useState<number>(INITIAL_PRODUCTS.length);
  const [productsLoading, setProductsLoading] = useState(false);
  const [cartItems, setCartItems] = useState<CartItem[]>(() => readLocalCart());
  const [cartTotal, setCartTotal] = useState(() => computeCartTotals(readLocalCart()).totalAmount);
  const [cartCount, setCartCount] = useState(() => computeCartTotals(readLocalCart()).totalCount);
  const [cartLoading, setCartLoading] = useState(false);
  const [wishlist, setWishlist] = useState<WishlistItem[]>(() => readLocalWishlist());
  const cartItemsRef = useRef<CartItem[]>(cartItems);
  const wishlistRef = useRef<WishlistItem[]>(wishlist);
  const cartVersionRef = useRef(0);
  cartItemsRef.current = cartItems;
  wishlistRef.current = wishlist;
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const [compareIds, setCompareIds] = useState<number[]>(() => readJsonArray('kartx-compare'));
  const [recentlyViewed, setRecentlyViewed] = useState<number[]>(() =>
    readJsonArray('kartx-recent'),
  );
  const [currency, setCurrency] = useState<CurrencyCode>(() =>
    safeGetStorage('kartx-currency') === 'USD' ? 'USD' : 'INR',
  );
  const [darkMode, setDarkMode] = useState<boolean>(
    () => safeGetStorage('kartx-theme') === 'dark',
  );

  const [razorpayConfigured, setRazorpayConfigured] = useState(false);
  const [giftWrapFee, setGiftWrapFee] = useState(99);
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
  } | null>(null);
  const [guestMode, setGuestMode] = useState<boolean>(
    () => safeGetStorage('kartx-guest') === 'true',
  );
  // In-memory only (never persisted to localStorage or sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const continueAsGuest = useCallback(() => {
    setGuestMode(true);
    safeSetStorage('kartx-guest', 'true');
    if (stripAppBase(window.location.pathname) === '/login') {
      window.history.pushState({}, '', withAppBase('/about'));
      setLocationStr('/about');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const exitGuestMode = useCallback(() => {
    setGuestMode(false);
    safeRemoveStorage('kartx-guest');
  }, []);

  const [toast, setToast] = useState<{ msg: string; tone: 'info' | 'success' | 'error' } | null>(
    null,
  );

  const showToast = useCallback((msg: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setToast({ msg, tone });
    window.setTimeout(() => {
      setToast((cur) => (cur?.msg === msg ? null : cur));
    }, 3400);
  }, []);

  const navigate = useCallback((to: string) => {
    const cleanTarget = stripAppBase(to.split('?')[0]) + (to.includes('?') ? `?${to.split('?').slice(1).join('?')}` : '');
    const browserTarget = withAppBase(cleanTarget);
    if (window.location.pathname + window.location.search !== browserTarget) {
      window.history.pushState({}, '', browserTarget);
    }
    setLocationStr(cleanTarget);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPop = () =>
      setLocationStr(stripAppBase(window.location.pathname) + window.location.search);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      safeSetStorage('kartx-theme', 'dark');
    } else {
      root.classList.remove('dark');
      safeSetStorage('kartx-theme', 'light');
    }
  }, [darkMode]);

  const toggleDarkMode = useCallback(() => setDarkMode((d) => !d), []);
  const toggleCurrency = useCallback(() => {
    setCurrency((c) => {
      const next = c === 'INR' ? 'USD' : 'INR';
      safeSetStorage('kartx-currency', next);
      return next;
    });
  }, []);

  const refreshProducts = useCallback(async () => {
    try {
      // Load directly from Supabase when configured (Netlify + Supabase deployment)
      if (supabase) {
        const [{ data: sbProds, error: pErr }, { data: sbCats, error: cErr }] = await Promise.all([
          supabase.from('products').select('*').order('id', { ascending: false }),
          supabase.from('categories').select('*').order('id', { ascending: true }),
        ]);
        if (!pErr && !cErr && sbProds && sbCats && sbProds.length > 0) {
          const mappedLive: Product[] = sbProds.map((row: Record<string, unknown>, idx: number) => {
            const rawId = Number(row['id']);
            const safeId = Number.isFinite(rawId) && rawId > 0 ? rawId : 900000 + idx;
            return {
              id: safeId,
              slug: String(row['slug'] ?? ''),
              name: String(row['name'] ?? ''),
              description: String(row['description'] ?? ''),
              price: Number(row['price'] ?? 0),
              originalPrice:
                row['mrp'] != null
                  ? Number(row['mrp'])
                  : row['original_price'] != null
                    ? Number(row['original_price'])
                    : null,
              imageUrl: String(row['image_url'] ?? ''),
              stock: Number(row['stock'] ?? 0),
              category: String(row['category'] ?? 'Electronics'),
              specs: String(row['specs'] ?? ''),
              rating: Number(row['rating'] ?? 4.5),
              reviewCount: Number(row['review_count'] ?? 0),
              isFeatured: Boolean(row['is_featured']),
              createdAt: String(row['created_at'] ?? new Date().toISOString()),
            };
          });
          const merged = mergeCatalogProducts(mappedLive);
          setAllProducts(merged);
          setTotalProductsCount(merged.length);
          setCategories(
            sbCats.map((row: Record<string, unknown>, idx: number) => {
              const rawCatId = Number(row['id']);
              return {
                id: Number.isFinite(rawCatId) && rawCatId > 0 ? rawCatId : idx + 1,
                name: String(row['name'] ?? ''),
                slug: String(row['slug'] ?? ''),
                imageUrl: String(row['image_url'] ?? ''),
                description: String(row['description'] ?? ''),
              };
            }),
          );
          return;
        }
      }

      const [pRes, cRes] = await Promise.all([
        fetch('/api/products?limit=500'),
        fetch('/api/categories'),
      ]);
      if (pRes.ok) {
        const pData = await pRes.json();
        if (Array.isArray(pData.products) && pData.products.length > 0) {
          const merged = mergeCatalogProducts(pData.products as Product[]);
          setAllProducts(merged);
          setTotalProductsCount(
            typeof pData.catalogTotal === 'number'
              ? Math.max(merged.length, pData.catalogTotal)
              : merged.length,
          );
        }
      }
      if (cRes.ok) {
        const cData = await cRes.json();
        if (Array.isArray(cData.categories) && cData.categories.length > 0) {
          setCategories(cData.categories);
        }
      }
    } catch {
      // Keep instant 480-item catalog visible on network errors
    } finally {
      setProductsLoading(false);
    }
  }, []);

  // Sync live catalog silently on initial load (never blocks or clears UI)
  useEffect(() => {
    void refreshProducts();
  }, [refreshProducts]);

  useEffect(() => {
    fetch('/api/config/payments')
      .then((r) => r.json())
      .then((d) => {
        if (typeof d.razorpayConfigured === 'boolean') setRazorpayConfigured(d.razorpayConfigured);
        if (typeof d.giftWrapFee === 'number') setGiftWrapFee(d.giftWrapFee);
      })
      .catch(() => {});
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const res = await authFetch('/api/auth/profile');
      if (res.ok) {
        const data = await res.json();
        setProfile(data.user ?? null);
      }
    } catch {
      // Ignore transient failure
    }
  }, []);

  const applyCartState = useCallback((items: CartItem[], totalAmount?: number, totalCount?: number) => {
    const computed = computeCartTotals(items);
    cartItemsRef.current = items;
    setCartItems(items);
    setCartTotal(typeof totalAmount === 'number' ? totalAmount : computed.totalAmount);
    setCartCount(typeof totalCount === 'number' ? totalCount : computed.totalCount);
    writeLocalCart(items);
  }, []);

  const refreshCart = useCallback(async (force = false) => {
    if (!auth.currentUser) {
      return;
    }
    const reqVersion = cartVersionRef.current;
    try {
      const res = await authFetch('/api/cart');
      if (res.ok && (force || reqVersion === cartVersionRef.current)) {
        const data = await res.json();
        if (data?.synced === false || !Array.isArray(data?.items)) return;
        const serverItems: CartItem[] = data.items;
        if (serverItems.length > 0 || cartItemsRef.current.length === 0) {
          applyCartState(serverItems, data.totalAmount, data.totalCount);
        }
      }
    } catch {
      // Keep current cart state intact on transient network failure
    } finally {
      setCartLoading(false);
    }
  }, [applyCartState]);

  const clearCart = useCallback(() => {
    cartVersionRef.current += 1;
    applyCartState([], 0, 0);
  }, [applyCartState]);

  const refreshWishlist = useCallback(async () => {
    if (!auth.currentUser) {
      return;
    }
    try {
      const res = await authFetch('/api/wishlist');
      if (res.ok) {
        const data = await res.json();
        if (data?.synced === false || !Array.isArray(data?.items)) return;
        const serverItems: WishlistItem[] = data.items;
        if (serverItems.length > 0 || wishlistRef.current.length === 0) {
          wishlistRef.current = serverItems;
          setWishlist(serverItems);
          writeLocalWishlist(serverItems);
        }
      }
    } catch {
      // Keep local wishlist intact
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!auth.currentUser) {
      setNotifications([]);
      return;
    }
    try {
      const res = await authFetch('/api/notifications');
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications ?? []);
      }
    } catch {
      // Ignore
    }
  }, []);

  // Auth listener + real-time notification SSE stream (Bearer auth via fetch)
  useEffect(() => {
    let abortCtrl: AbortController | null = null;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (abortCtrl) {
        abortCtrl.abort();
        abortCtrl = null;
      }

      if (!user) {
        setProfile(null);
        setNotifications([]);
        setAppliedCoupon(null);
        return;
      }

      try {
        const syncRes = await authFetch('/api/auth/sync', {
          method: 'POST',
          body: JSON.stringify({
            email: user.email ?? undefined,
            phone: user.phoneNumber ?? undefined,
            displayName: user.displayName ?? undefined,
            avatarUrl: user.photoURL ?? undefined,
          }),
        });
        if (syncRes.ok) {
          const data = await syncRes.json();
          setProfile(data.user ?? null);
        }
      } catch {
        // Non-blocking
      }

      // Idempotently sync any local guest cart items to the user's server cart once signed in
      const pendingLocalCart = cartItemsRef.current;
      if (pendingLocalCart.length > 0) {
        await Promise.allSettled(
          pendingLocalCart.map((item) =>
            authFetch(`/api/cart/${item.productId}`, {
              method: 'PUT',
              body: JSON.stringify({ quantity: item.quantity }),
            }),
          ),
        );
      }

      await Promise.all([
        refreshProducts(),
        refreshCart(),
        refreshWishlist(),
        refreshNotifications(),
      ]);

      // Subscribe to real-time notifications stream using Bearer token
      abortCtrl = new AbortController();
      try {
        const token = await user.getIdToken();
        const streamRes = await fetch('/api/stream/notifications', {
          headers: { Authorization: `Bearer ${token}` },
          signal: abortCtrl.signal,
        });
        if (streamRes.ok && streamRes.body) {
          const reader = streamRes.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          (async () => {
            try {
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const parts = buffer.split('\n\n');
                buffer = parts.pop() ?? '';
                for (const block of parts) {
                  if (block.includes('event: notification')) {
                    const dataLine = block.split('\n').find((l) => l.startsWith('data: '));
                    if (dataLine) {
                      const note = JSON.parse(dataLine.slice(6)) as AppNotification;
                      setNotifications((prev) =>
                        prev.some((p) => p.id === note.id) ? prev : [note, ...prev],
                      );
                      showToast(note.title, 'info');
                    }
                  }
                }
              }
            } catch {
              // Stream aborted/closed
            }
          })();
        }
      } catch {
        // Ignore stream setup errors
      }
    });

    return () => {
      unsubscribe();
      abortCtrl?.abort();
    };
  }, [applyCartState, refreshProducts, refreshCart, refreshWishlist, refreshNotifications, showToast]);

  const addToCart = useCallback(
    async (product: Product, qty = 1): Promise<boolean> => {
      if (product.stock <= 0) {
        showToast(`${product.name} is currently out of stock.`, 'error');
        return false;
      }
      const addQty = Math.max(1, Math.floor(qty));
      const existingList = cartItemsRef.current;
      const idx = existingList.findIndex((i) => i.productId === product.id);
      if (idx >= 0 && existingList[idx].quantity >= product.stock) {
        showToast(`Maximum available stock (${product.stock}) is already in your bag.`, 'info');
        return false;
      }

      // Instant optimistic update from in-memory ref — works even if localStorage is blocked
      const nextQty =
        idx >= 0
          ? Math.min(product.stock, existingList[idx].quantity + addQty)
          : Math.min(product.stock, addQty);

      const nextItems: CartItem[] =
        idx >= 0
          ? existingList.map((item, i) =>
              i === idx
                ? {
                    ...item,
                    quantity: nextQty,
                    price: product.price,
                    stock: product.stock,
                    imageUrl: product.imageUrl,
                    name: product.name,
                  }
                : item,
            )
          : [
              ...existingList,
              {
                id: Date.now(),
                productId: product.id,
                slug: product.slug,
                quantity: nextQty,
                name: product.name,
                price: product.price,
                originalPrice: product.originalPrice ?? null,
                imageUrl: product.imageUrl,
                stock: product.stock,
                category: product.category,
              },
            ];

      const reqVersion = ++cartVersionRef.current;
      applyCartState(nextItems);
      showToast(`Added ${product.name} to bag`, 'success');
      trackStoreEvent('cart_add', `Added "${product.name}" (qty ${nextQty}) to bag`, product.id);

      // Idempotent background sync when signed in (never blocks UI or overwrites newer clicks)
      if (auth.currentUser) {
        void (async () => {
          try {
            const res = await authFetch(`/api/cart/${product.id}`, {
              method: 'PUT',
              body: JSON.stringify({ quantity: nextQty }),
            });
            const data = await res.json();
            if (reqVersion !== cartVersionRef.current) return;
            if (res.ok && data?.synced !== false && Array.isArray(data?.items)) {
              const serverHasItem = data.items.some(
                (item: CartItem) => Number(item.productId) === Number(product.id),
              );
              const validPrices = data.items.every(
                (item: CartItem) => typeof item.price === 'number' && item.price > 0,
              );
              if (
                serverHasItem &&
                validPrices &&
                data.items.length >= cartItemsRef.current.length
              ) {
                applyCartState(data.items, data.totalAmount, data.totalCount);
              }
            } else if (res.status === 409) {
              showToast(data.error ?? 'Insufficient stock.', 'error');
              void refreshCart();
            }
          } catch {
            // Keep optimistic cart intact
          }
        })();
      }
      return true;
    },
    [applyCartState, refreshCart, showToast],
  );

  const updateCartQty = useCallback(
    async (productId: number, qty: number) => {
      const existingList = cartItemsRef.current;
      const target = existingList.find((i) => i.productId === productId);
      if (!target) return;

      const clamped = qty <= 0 ? 0 : Math.min(target.stock || 50, qty);
      const nextItems =
        clamped <= 0
          ? existingList.filter((i) => i.productId !== productId)
          : existingList.map((i) => (i.productId === productId ? { ...i, quantity: clamped } : i));

      if (clamped <= 0) {
        showToast('Removed item from bag', 'info');
      }
      const reqVersion = ++cartVersionRef.current;
      applyCartState(nextItems);

      if (auth.currentUser) {
        void (async () => {
          try {
            const res = await authFetch(`/api/cart/${productId}`, {
              method: 'PUT',
              body: JSON.stringify({ quantity: clamped }),
            });
            const data = await res.json();
            if (reqVersion !== cartVersionRef.current) return;
            if (res.ok && data?.synced !== false && Array.isArray(data?.items)) {
              const serverStillConsistent =
                clamped <= 0 ||
                data.items.some((item: CartItem) => Number(item.productId) === Number(productId));
              const validPrices = data.items.every(
                (item: CartItem) => typeof item.price === 'number' && item.price > 0,
              );
              if (serverStillConsistent && validPrices) {
                applyCartState(data.items, data.totalAmount, data.totalCount);
              }
            }
          } catch {
            // Keep optimistic update
          }
        })();
      }
    },
    [applyCartState, showToast],
  );

  const removeCartItem = useCallback(
    async (productId: number) => {
      const nextItems = cartItemsRef.current.filter((i) => i.productId !== productId);
      const reqVersion = ++cartVersionRef.current;
      applyCartState(nextItems);
      showToast('Removed item from bag', 'info');

      if (auth.currentUser) {
        void (async () => {
          try {
            const res = await authFetch(`/api/cart/${productId}`, { method: 'DELETE' });
            const data = await res.json();
            if (reqVersion !== cartVersionRef.current) return;
            if (res.ok && data?.synced !== false && Array.isArray(data?.items)) {
              const validPrices = data.items.every(
                (item: CartItem) => typeof item.price === 'number' && item.price > 0,
              );
              if (validPrices) {
                applyCartState(data.items, data.totalAmount, data.totalCount);
              }
            }
          } catch {
            // Keep optimistic update
          }
        })();
      }
    },
    [applyCartState, showToast],
  );

  const toggleWishlist = useCallback(
    async (productId: number) => {
      const current = wishlistRef.current;
      const exists = current.some((w) => w.productId === productId);
      let next: WishlistItem[];
      if (exists) {
        next = current.filter((w) => w.productId !== productId);
        wishlistRef.current = next;
        setWishlist(next);
        writeLocalWishlist(next);
        showToast('Removed from wishlist', 'info');
      } else {
        const prod = allProducts.find((p) => p.id === productId);
        const optimisticItem: WishlistItem = {
          id: Date.now(),
          productId,
          savedPrice: prod?.price ?? 0,
          createdAt: new Date().toISOString(),
          name: prod?.name ?? 'Saved item',
          price: prod?.price ?? 0,
          originalPrice: prod?.originalPrice ?? null,
          imageUrl: prod?.imageUrl ?? '',
          stock: prod?.stock ?? 0,
          category: prod?.category ?? '',
          rating: prod?.rating ?? 0,
        };
        next = [optimisticItem, ...current];
        wishlistRef.current = next;
        setWishlist(next);
        writeLocalWishlist(next);
        showToast('Saved to wishlist', 'success');
        trackStoreEvent('wishlist_toggle', `Saved "${prod?.name ?? `Product #${productId}`}" to wishlist`, productId);
      }

      if (auth.currentUser) {
        void (async () => {
          try {
            const res = await authFetch('/api/wishlist/toggle', {
              method: 'POST',
              body: JSON.stringify({ productId }),
            });
            const data = await res.json();
            if (res.ok && data?.synced !== false && Array.isArray(data?.items)) {
              const serverConsistent =
                exists ||
                data.items.some((item: WishlistItem) => Number(item.productId) === Number(productId));
              if (serverConsistent) {
                wishlistRef.current = data.items;
                setWishlist(data.items);
                writeLocalWishlist(data.items);
              }
            }
          } catch {
            // Keep optimistic wishlist intact
          }
        })();
      }
    },
    [allProducts, showToast],
  );

  const toggleCompare = useCallback(
    (productId: number) => {
      setCompareIds((prev) => {
        let next: number[];
        if (prev.includes(productId)) {
          next = prev.filter((id) => id !== productId);
        } else if (prev.length >= 3) {
          showToast('You can compare up to 3 products side by side.', 'info');
          return prev;
        } else {
          next = [...prev, productId];
          showToast('Added to compare list', 'info');
        }
        safeSetStorage('kartx-compare', JSON.stringify(next));
        return next;
      });
    },
    [showToast],
  );

  const clearCompare = useCallback(() => {
    setCompareIds([]);
    safeSetStorage('kartx-compare', '[]');
  }, []);

  const recordViewed = useCallback((productId: number) => {
    setRecentlyViewed((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, 6);
      safeSetStorage('kartx-recent', JSON.stringify(next));
      return next;
    });
  }, []);

  const markNotificationRead = useCallback(async (id: number) => {
    await authFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    await authFetch('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <AppContext.Provider
      value={{
        path,
        searchParams,
        navigate,
        firebaseUser,
        authReady,
        profile,
        setProfile,
        refreshProfile,
        categories,
        allProducts,
        totalProductsCount,
        productsLoading,
        refreshProducts,
        cartItems,
        cartTotal,
        cartCount,
        cartLoading,
        refreshCart,
        clearCart,
        addToCart,
        updateCartQty,
        removeCartItem,
        wishlist,
        toggleWishlist,
        compareIds,
        toggleCompare,
        clearCompare,
        recentlyViewed,
        recordViewed,
        notifications,
        unreadCount,
        refreshNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        currency,
        toggleCurrency,
        darkMode,
        toggleDarkMode,
        razorpayConfigured,
        giftWrapFee,
        showToast,
        appliedCoupon,
        setAppliedCoupon,
        guestMode,
        continueAsGuest,
        exitGuestMode,
        adminToken,
        setAdminToken,
      }}
    >
      {children}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.msg}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, x: 56, scale: 0.95 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 56, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className="fixed top-20 right-4 sm:right-6 z-50 flex items-start gap-3 px-4 py-3.5 rounded-xl bg-white dark:bg-[#1E293B] text-[#1F2937] dark:text-[#F1F5F9] border border-[#E5E7EB] dark:border-[#334155] shadow-xl max-w-sm"
          >
            <span
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                toast.tone === 'error'
                  ? 'bg-red-50 text-[#DC2626] dark:bg-red-950/50 dark:text-red-400'
                  : toast.tone === 'success'
                    ? 'bg-emerald-50 text-[#16A34A] dark:bg-emerald-950/50 dark:text-emerald-400'
                    : 'bg-sky-50 text-[#0EA5E9] dark:bg-sky-950/50 dark:text-sky-400'
              }`}
            >
              {toast.tone === 'error' ? (
                <AlertCircle className="w-4 h-4" />
              ) : toast.tone === 'success' ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <Info className="w-4 h-4" />
              )}
            </span>
            <p className="text-sm font-medium leading-snug flex-1 pt-0.5">{toast.msg}</p>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="p-1 rounded-md text-[#6B7280] hover:text-[#1F2937] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </AppContext.Provider>
  );
}
