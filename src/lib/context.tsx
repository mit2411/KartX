import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { auth, authFetch } from './firebase.ts';
import { supabase } from './supabase.ts';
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
  productsLoading: boolean;
  refreshProducts: () => Promise<void>;
  cartItems: CartItem[];
  cartTotal: number;
  cartCount: number;
  cartLoading: boolean;
  refreshCart: () => Promise<void>;
  addToCart: (product: Product, qty?: number) => Promise<void>;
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

function readJsonArray(key: string): number[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'number') : [];
  } catch {
    return [];
  }
}

const INITIAL_CATEGORIES: Category[] = SAMPLE_CATEGORIES.map((c, idx) => ({
  id: idx + 1,
  name: c.name,
  slug: c.slug,
  imageUrl: c.imageUrl,
  description: c.description,
}));

const INITIAL_PRODUCTS: Product[] = SAMPLE_PRODUCTS.map((p, idx) => ({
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

export function AppProvider({ children }: { children: ReactNode }) {
  const [locationStr, setLocationStr] = useState(
    () => window.location.pathname + window.location.search,
  );
  const url = new URL(locationStr, window.location.origin);
  const path = url.pathname;
  const searchParams = url.searchParams;

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [allProducts, setAllProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [productsLoading, setProductsLoading] = useState(false);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [cartTotal, setCartTotal] = useState(0);
  const [cartCount, setCartCount] = useState(0);
  const [cartLoading, setCartLoading] = useState(false);
  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const [compareIds, setCompareIds] = useState<number[]>(() => readJsonArray('kartx-compare'));
  const [recentlyViewed, setRecentlyViewed] = useState<number[]>(() =>
    readJsonArray('kartx-recent'),
  );
  const [currency, setCurrency] = useState<CurrencyCode>(() =>
    localStorage.getItem('kartx-currency') === 'USD' ? 'USD' : 'INR',
  );
  const [darkMode, setDarkMode] = useState<boolean>(
    () => localStorage.getItem('kartx-theme') === 'dark',
  );

  const [razorpayConfigured, setRazorpayConfigured] = useState(false);
  const [giftWrapFee, setGiftWrapFee] = useState(99);
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
  } | null>(null);
  const [guestMode, setGuestMode] = useState<boolean>(
    () => localStorage.getItem('kartx-guest') === 'true',
  );
  // In-memory only (never persisted to localStorage or sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const continueAsGuest = useCallback(() => {
    setGuestMode(true);
    localStorage.setItem('kartx-guest', 'true');
    if (window.location.pathname === '/login') {
      window.history.pushState({}, '', '/about');
      setLocationStr('/about');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const exitGuestMode = useCallback(() => {
    setGuestMode(false);
    localStorage.removeItem('kartx-guest');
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
    if (window.location.pathname + window.location.search !== to) {
      window.history.pushState({}, '', to);
    }
    setLocationStr(to);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPop = () => setLocationStr(window.location.pathname + window.location.search);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('kartx-theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('kartx-theme', 'light');
    }
  }, [darkMode]);

  const toggleDarkMode = useCallback(() => setDarkMode((d) => !d), []);
  const toggleCurrency = useCallback(() => {
    setCurrency((c) => {
      const next = c === 'INR' ? 'USD' : 'INR';
      localStorage.setItem('kartx-currency', next);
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
          setAllProducts(
            sbProds.map((row: Record<string, unknown>) => ({
              id: Number(row['id']),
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
            })),
          );
          setCategories(
            sbCats.map((row: Record<string, unknown>) => ({
              id: Number(row['id']),
              name: String(row['name'] ?? ''),
              slug: String(row['slug'] ?? ''),
              imageUrl: String(row['image_url'] ?? ''),
              description: String(row['description'] ?? ''),
            })),
          );
          return;
        }
      }

      const [pRes, cRes] = await Promise.all([
        fetch('/api/products'),
        fetch('/api/categories'),
      ]);
      if (pRes.ok) {
        const pData = await pRes.json();
        if (Array.isArray(pData.products) && pData.products.length > 0) {
          setAllProducts(pData.products);
        }
      }
      if (cRes.ok) {
        const cData = await cRes.json();
        if (Array.isArray(cData.categories) && cData.categories.length > 0) {
          setCategories(cData.categories);
        }
      }
    } catch {
      // Keep instant catalog visible on network errors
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

  const refreshCart = useCallback(async () => {
    if (!auth.currentUser) {
      setCartItems([]);
      setCartTotal(0);
      setCartCount(0);
      return;
    }
    setCartLoading(true);
    try {
      const res = await authFetch('/api/cart');
      if (res.ok) {
        const data = await res.json();
        setCartItems(data.items ?? []);
        setCartTotal(data.totalAmount ?? 0);
        setCartCount(data.totalCount ?? 0);
      }
    } finally {
      setCartLoading(false);
    }
  }, []);

  const refreshWishlist = useCallback(async () => {
    if (!auth.currentUser) {
      setWishlist([]);
      return;
    }
    try {
      const res = await authFetch('/api/wishlist');
      if (res.ok) {
        const data = await res.json();
        setWishlist(data.items ?? []);
      }
    } catch {
      // Ignore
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
        setCartItems([]);
        setCartTotal(0);
        setCartCount(0);
        setWishlist([]);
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
  }, [refreshProducts, refreshCart, refreshWishlist, refreshNotifications, showToast]);

  const addToCart = useCallback(
    async (product: Product, qty = 1) => {
      if (product.stock <= 0) {
        navigate(`/product/${product.id}`);
        return;
      }
      if (!auth.currentUser) {
        showToast('Please sign in to add items and place your order.', 'info');
        navigate('/login');
        return;
      }
      const res = await authFetch('/api/cart', {
        method: 'POST',
        body: JSON.stringify({ productId: product.id, quantity: qty }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'Could not add item.', 'error');
        return;
      }
      setCartItems(data.items ?? []);
      setCartTotal(data.totalAmount ?? 0);
      setCartCount(data.totalCount ?? 0);
      showToast(`Added ${product.name} to bag`, 'success');
    },
    [navigate, showToast],
  );

  const updateCartQty = useCallback(
    async (productId: number, qty: number) => {
      const res = await authFetch(`/api/cart/${productId}`, {
        method: 'PUT',
        body: JSON.stringify({ quantity: qty }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'Could not update quantity.', 'error');
        return;
      }
      setCartItems(data.items ?? []);
      setCartTotal(data.totalAmount ?? 0);
      setCartCount(data.totalCount ?? 0);
    },
    [showToast],
  );

  const removeCartItem = useCallback(
    async (productId: number) => {
      const res = await authFetch(`/api/cart/${productId}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        setCartItems(data.items ?? []);
        setCartTotal(data.totalAmount ?? 0);
        setCartCount(data.totalCount ?? 0);
        showToast('Removed item from bag', 'info');
      }
    },
    [showToast],
  );

  const toggleWishlist = useCallback(
    async (productId: number) => {
      if (!auth.currentUser) {
        showToast('Sign in to save items to your wishlist.', 'info');
        navigate('/login');
        return;
      }
      const res = await authFetch('/api/wishlist/toggle', {
        method: 'POST',
        body: JSON.stringify({ productId }),
      });
      const data = await res.json();
      if (res.ok) {
        setWishlist(data.items ?? []);
        showToast(data.saved ? 'Saved to wishlist (price drop alerts on)' : 'Removed from wishlist', 'success');
      }
    },
    [navigate, showToast],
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
        localStorage.setItem('kartx-compare', JSON.stringify(next));
        return next;
      });
    },
    [showToast],
  );

  const clearCompare = useCallback(() => {
    setCompareIds([]);
    localStorage.setItem('kartx-compare', '[]');
  }, []);

  const recordViewed = useCallback((productId: number) => {
    setRecentlyViewed((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, 6);
      localStorage.setItem('kartx-recent', JSON.stringify(next));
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
        productsLoading,
        refreshProducts,
        cartItems,
        cartTotal,
        cartCount,
        cartLoading,
        refreshCart,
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
            className={`fixed top-20 right-4 sm:right-6 z-50 flex items-start gap-3 px-4 py-3.5 rounded-xl bg-white dark:bg-[#1E293B] text-[#1F2937] dark:text-[#F1F5F9] border border-[#E5E7EB] dark:border-[#334155] border-l-4 shadow-xl max-w-sm ${
              toast.tone === 'error'
                ? 'border-l-[#DC2626]'
                : toast.tone === 'success'
                  ? 'border-l-[#16A34A]'
                  : 'border-l-[#0EA5E9]'
            }`}
          >
            {toast.tone === 'error' ? (
              <AlertCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
            ) : toast.tone === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0 mt-0.5" />
            ) : (
              <Info className="w-5 h-5 text-[#0EA5E9] shrink-0 mt-0.5" />
            )}
            <p className="text-sm font-medium leading-snug flex-1">{toast.msg}</p>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="p-0.5 text-[#6B7280] hover:text-[#1F2937] dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </AppContext.Provider>
  );
}
