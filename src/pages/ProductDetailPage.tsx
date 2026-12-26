import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeftRight,
  BadgePercent,
  Bell,
  Check,
  ChevronDown,
  Coins,
  Copy,
  CreditCard,
  Heart,
  Layers,
  MapPin,
  Minus,
  Package,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Share2,
  ShieldCheck,
  ShoppingCart,
  Star,
  Tag,
  Trash2,
  TrendingUp,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { ProductCard } from '../components/ProductCard.tsx';
import { ProductMedia } from '../components/ProductMedia.tsx';
import { findNearestBranch, type StoreBranch } from '../lib/branches.ts';
import { useApp } from '../lib/context.tsx';
import { authFetch } from '../lib/firebase.ts';
import { formatMoney, formatShortDate } from '../lib/format.ts';
import { calculateOrderPricing, getCouponRecommendation, getProductGstInfo } from '../lib/pricing.ts';
import { supabase } from '../lib/supabase.ts';
import type { Product, ProductQuestion, Review } from '../types.ts';

const PRICE_WATCH_STORAGE_KEY = 'kartx-price-watches';

interface PriceWatchEntry {
  productId: number;
  name: string;
  currentPrice: number;
  targetPrice: number;
  createdAt: string;
}

function readPriceWatches(): PriceWatchEntry[] {
  try {
    const raw = window.localStorage.getItem(PRICE_WATCH_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writePriceWatches(entries: PriceWatchEntry[]) {
  try {
    window.localStorage.setItem(PRICE_WATCH_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // ignore storage quota errors
  }
}

export function ProductDetailPage({ productId }: { productId: number }) {
  const {
    allProducts,
    currency,
    wishlist,
    compareIds,
    firebaseUser,
    searchParams,
    navigate,
    addToCart,
    toggleWishlist,
    toggleCompare,
    recordViewed,
    showToast,
  } = useApp();

  const resellOfferPrice = Number(searchParams.get('resell') || 0) || null;

  const cachedProduct = useMemo(
    () => allProducts.find((p) => p.id === productId) ?? null,
    [allProducts, productId],
  );
  const [product, setProduct] = useState<Product | null>(cachedProduct);
  const [loading, setLoading] = useState(!cachedProduct);
  const [quantity, setQuantity] = useState(1);
  const [addedFlash, setAddedFlash] = useState(false);
  const [openAccordion, setOpenAccordion] = useState<'description' | 'specs' | 'reviews' | null>('description');

  const [reviews, setReviews] = useState<Review[]>([]);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [editingReviewId, setEditingReviewId] = useState<number | null>(null);
  const [editRating, setEditRating] = useState(5);
  const [editComment, setEditComment] = useState('');
  const [liveCountBadge, setLiveCountBadge] = useState(false);

  const [questions, setQuestions] = useState<ProductQuestion[]>([]);
  const [questionText, setQuestionText] = useState('');
  const [qaBusy, setQaBusy] = useState(false);

  const [alertEmail, setAlertEmail] = useState(firebaseUser?.email ?? '');
  const [alertSaved, setAlertSaved] = useState(false);

  const [pincodeInput, setPincodeInput] = useState('');
  const [deliveryBranch, setDeliveryBranch] = useState<StoreBranch | null>(null);
  const [pincodeChecked, setPincodeChecked] = useState(false);

  const [priceWatches, setPriceWatches] = useState<PriceWatchEntry[]>(() => readPriceWatches());
  const [targetPriceInput, setTargetPriceInput] = useState('');
  const [linkCopied, setLinkCopied] = useState(false);
  const [emiMonths, setEmiMonths] = useState<3 | 6 | 9 | 12>(6);
  const [comboDisabledIds, setComboDisabledIds] = useState<number[]>([]);
  const [comboBusy, setComboBusy] = useState(false);

  const activeWatch = useMemo(
    () => priceWatches.find((w) => w.productId === productId) ?? null,
    [priceWatches, productId],
  );

  const handleSavePriceWatch = (overrideTarget?: number) => {
    if (!product) return;
    const target = Math.round(overrideTarget ?? Number(targetPriceInput));
    if (!Number.isFinite(target) || target <= 0 || target >= product.price) {
      showToast(`Enter a target below ${formatMoney(product.price, currency)}`, 'error');
      return;
    }
    const next: PriceWatchEntry[] = [
      {
        productId: product.id,
        name: product.name,
        currentPrice: product.price,
        targetPrice: target,
        createdAt: new Date().toISOString(),
      },
      ...priceWatches.filter((w) => w.productId !== product.id),
    ];
    setPriceWatches(next);
    writePriceWatches(next);
    setTargetPriceInput(String(target));
    showToast(`Price drop alert set at ${formatMoney(target, currency)}`, 'success');
  };

  const handleRemovePriceWatch = () => {
    const next = priceWatches.filter((w) => w.productId !== productId);
    setPriceWatches(next);
    writePriceWatches(next);
    showToast('Price drop alert removed', 'info');
  };

  const handleCopyShareLink = async () => {
    const shareUrl = `${window.location.origin}/product/${productId}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setLinkCopied(true);
      showToast('Product link copied!', 'success');
      window.setTimeout(() => setLinkCopied(false), 1800);
    } catch {
      showToast('Unable to copy link in this browser.', 'error');
    }
  };

  const handleCheckPincode = () => {
    const clean = pincodeInput.trim();
    if (!/^\d{6}$/.test(clean)) {
      showToast('Enter a valid 6-digit Indian pincode.', 'error');
      return;
    }
    setDeliveryBranch(findNearestBranch(clean));
    setPincodeChecked(true);
  };

  useEffect(() => {
    setAlertEmail(firebaseUser?.email ?? '');
  }, [firebaseUser]);

  useEffect(() => {
    const instant = cachedProduct;
    if (instant) {
      setProduct(instant);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setQuantity(1);
    setAlertSaved(false);
    setEditingReviewId(null);
    recordViewed(productId);

    Promise.all([
      fetch(`/api/products/${productId}`).then((r) => r.json()),
      fetch(`/api/products/${productId}/reviews`).then((r) => r.json()),
      fetch(`/api/products/${productId}/questions`).then((r) => r.json()),
    ])
      .then(([pData, rData, qData]) => {
        if (pData?.product) setProduct(pData.product);
        setReviews(rData.reviews ?? []);
        setQuestions(qData.questions ?? []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, recordViewed]);

  // Real-time SSE live reviews sync (INSERT / UPDATE / DELETE) without page refresh
  useEffect(() => {
    if (!productId) return;
    const es = new EventSource(`/api/stream/reviews/${productId}`);

    const applyStats = (data: { stats?: { rating?: number; reviewCount?: number } }) => {
      if (typeof data.stats?.rating === 'number' && typeof data.stats?.reviewCount === 'number') {
        setProduct((prev) =>
          prev
            ? { ...prev, rating: data.stats!.rating!, reviewCount: data.stats!.reviewCount! }
            : prev,
        );
      }
    };

    const applyReviewInsert = (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data) as {
          review?: Review;
          stats?: { rating?: number; reviewCount?: number };
        };
        if (!data.review) return;
        const incoming = data.review;
        setReviews((prev) => {
          if (prev.some((r) => r.id === incoming.id)) return prev;
          return [incoming, ...prev];
        });
        applyStats(data);
        if (incoming.userUid && incoming.userUid !== firebaseUser?.uid) {
          showToast('New review added!', 'success');
          setLiveCountBadge(true);
          window.setTimeout(() => setLiveCountBadge(false), 3500);
        }
      } catch {
        // Ignore malformed SSE event
      }
    };

    const applyReviewUpdate = (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data) as {
          review?: Review;
          stats?: { rating?: number; reviewCount?: number };
        };
        if (!data.review) return;
        const updated = data.review;
        setReviews((prev) => prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)));
        applyStats(data);
      } catch {
        // Ignore malformed SSE event
      }
    };

    const applyReviewDelete = (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data) as {
          reviewId?: number;
          stats?: { rating?: number; reviewCount?: number };
        };
        if (!data.reviewId) return;
        setReviews((prev) => prev.filter((r) => r.id !== data.reviewId));
        applyStats(data);
      } catch {
        // Ignore malformed SSE event
      }
    };

    es.addEventListener('review_insert', applyReviewInsert as EventListener);
    es.addEventListener('review_update', applyReviewUpdate as EventListener);
    es.addEventListener('review_delete', applyReviewDelete as EventListener);

    // Optional Supabase Realtime WebSocket subscription (active when VITE_SUPABASE_URL is set)
    const sbChannel = supabase
      ? supabase
          .channel(`reviews-product-${productId}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'reviews',
              filter: `product_id=eq.${productId}`,
            },
            (payload) => {
              if (payload.eventType === 'INSERT' && payload.new) {
                const row = payload.new as Record<string, unknown>;
                const mapped: Review = {
                  id: Number(row['id']),
                  productId: Number(row['product_id']),
                  userUid: String(row['user_uid'] ?? ''),
                  userName: String(row['user_name'] ?? 'Verified Shopper'),
                  userAvatar: (row['user_avatar'] as string | null) ?? null,
                  rating: Number(row['rating'] ?? 5),
                  comment: String(row['comment'] ?? ''),
                  createdAt: String(row['created_at'] ?? new Date().toISOString()),
                  updatedAt: String(row['updated_at'] ?? row['created_at'] ?? new Date().toISOString()),
                };
                setReviews((prev) => (prev.some((r) => r.id === mapped.id) ? prev : [mapped, ...prev]));
                if (mapped.userUid && mapped.userUid !== firebaseUser?.uid) {
                  showToast('New review added!', 'success');
                  setLiveCountBadge(true);
                  window.setTimeout(() => setLiveCountBadge(false), 3500);
                }
              } else if (payload.eventType === 'UPDATE' && payload.new) {
                const row = payload.new as Record<string, unknown>;
                const id = Number(row['id']);
                setReviews((prev) =>
                  prev.map((r) =>
                    r.id === id
                      ? {
                          ...r,
                          rating: Number(row['rating'] ?? r.rating),
                          comment: String(row['comment'] ?? r.comment),
                          updatedAt: String(row['updated_at'] ?? r.updatedAt ?? r.createdAt),
                        }
                      : r,
                  ),
                );
              } else if (payload.eventType === 'DELETE' && payload.old) {
                const id = Number((payload.old as Record<string, unknown>)['id']);
                setReviews((prev) => prev.filter((r) => r.id !== id));
              }
            },
          )
          .subscribe()
      : null;

    return () => {
      es.close();
      if (sbChannel && supabase) {
        void supabase.removeChannel(sbChannel);
      }
    };
  }, [productId, firebaseUser?.uid, showToast]);

  const myExistingReview = useMemo(
    () => (firebaseUser ? reviews.find((r) => r.userUid === firebaseUser.uid) ?? null : null),
    [reviews, firebaseUser],
  );

  const liveAvgRating = useMemo(() => {
    if (reviews.length > 0) {
      const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
      return Number((sum / reviews.length).toFixed(1));
    }
    return product?.rating ?? 0;
  }, [reviews, product?.rating]);

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      navigate('/login');
      return;
    }
    setReviewBusy(true);
    try {
      const res = await authFetch(`/api/products/${productId}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'Unable to post review.', 'error');
        return;
      }
      setReviews((prev) => (prev.some((r) => r.id === data.review.id) ? prev : [data.review, ...prev]));
      setComment('');
      showToast('Review submitted!', 'success');
    } finally {
      setReviewBusy(false);
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingReviewId) return;
    setReviewBusy(true);
    try {
      const res = await authFetch(`/api/reviews/${editingReviewId}`, {
        method: 'PATCH',
        body: JSON.stringify({ rating: editRating, comment: editComment }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'Unable to update review.', 'error');
        return;
      }
      setReviews((prev) => prev.map((r) => (r.id === editingReviewId ? { ...r, ...data.review } : r)));
      setEditingReviewId(null);
      showToast('Review updated!', 'success');
    } finally {
      setReviewBusy(false);
    }
  };

  const handleDeleteReview = async (reviewId: number) => {
    const res = await authFetch(`/api/reviews/${reviewId}`, { method: 'DELETE' });
    if (res.ok) {
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      if (editingReviewId === reviewId) setEditingReviewId(null);
      showToast('Review deleted.', 'info');
    } else {
      const data = await res.json().catch(() => ({}));
      showToast(data.error ?? 'Unable to delete review.', 'error');
    }
  };

  const handleQuestionSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      navigate('/login');
      return;
    }
    setQaBusy(true);
    try {
      const res = await authFetch(`/api/products/${productId}/questions`, {
        method: 'POST',
        body: JSON.stringify({ question: questionText }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'Unable to post question.', 'error');
        return;
      }
      setQuestions((prev) => [data.question, ...prev]);
      setQuestionText('');
      showToast('Question posted! Our team will respond shortly.', 'success');
    } finally {
      setQaBusy(false);
    }
  };

  const handleStockAlert = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      navigate('/login');
      return;
    }
    const res = await authFetch(`/api/products/${productId}/stock-alert`, {
      method: 'POST',
      body: JSON.stringify({ email: alertEmail }),
    });
    if (res.ok) {
      setAlertSaved(true);
      showToast('You will be notified when this item is back in stock.', 'success');
    } else {
      showToast('Enter a valid email address.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 animate-pulse space-y-8">
        <div className="h-4 w-48 bg-gray-200 dark:bg-slate-800 rounded" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7 aspect-[4/3] bg-gray-200 dark:bg-slate-800 rounded-2xl" />
          <div className="lg:col-span-5 space-y-4">
            <div className="h-6 w-28 bg-gray-200 dark:bg-slate-800 rounded" />
            <div className="h-10 w-64 bg-gray-200 dark:bg-slate-800 rounded" />
            <div className="h-24 w-full bg-gray-200 dark:bg-slate-800 rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-[720px] mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold">Product not found</h1>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="mt-5 px-5 py-2.5 text-sm font-medium text-white bg-[#1E3A8A] rounded-lg cursor-pointer"
        >
          Back to Shop
        </button>
      </div>
    );
  }

  const wishSet = new Set(wishlist.map((w) => w.productId));
  const isWishlisted = wishSet.has(product.id);
  const isCompared = compareIds.includes(product.id);
  const related = allProducts
    .filter((p) => p.category === product.category && p.id !== product.id)
    .slice(0, 3);
  const comboPeers = useMemo(() => {
    const picked: Product[] = [];
    const seenCats = new Set<string>([product.category]);
    for (const p of allProducts) {
      if (p.id === product.id || p.stock <= 0) continue;
      if (!seenCats.has(p.category) && p.rating >= 4.2) {
        picked.push(p);
        seenCats.add(p.category);
        if (picked.length === 2) break;
      }
    }
    if (picked.length < 2) {
      for (const p of allProducts) {
        if (p.id !== product.id && p.stock > 0 && !picked.some((x) => x.id === p.id)) {
          picked.push(p);
          if (picked.length === 2) break;
        }
      }
    }
    return picked;
  }, [allProducts, product.id, product.category]);
  const comboItems = [product, ...comboPeers.filter((p) => !comboDisabledIds.includes(p.id))];
  const comboSubtotal = comboItems.reduce((sum, item) => sum + item.price, 0);
  const comboMrp = comboItems.reduce((sum, item) => sum + (item.originalPrice ?? item.price), 0);
  const specs = product.specs ? product.specs.split('·').map((s) => s.trim()) : [];
  const gstInfo = getProductGstInfo(product.category, product.price, product.name);
  const estGstPerUnit = Math.round((product.price * gstInfo.rate) / 100);
  const cgstUnit = Math.floor(estGstPerUnit / 2);
  const sgstUnit = estGstPerUnit - cgstUnit;
  const kartxCoins = Math.max(5, Math.floor(product.price / 100) * 2);

  const ratingHistogram = useMemo(() => {
    const counts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    if (reviews.length > 0) {
      for (const r of reviews) {
        const star = Math.min(5, Math.max(1, Math.round(r.rating)));
        counts[star] += 1;
      }
      return { counts, total: reviews.length };
    }
    const baseTotal = Math.max(10, product.reviewCount || 40);
    const highShare = Math.min(0.74, Math.max(0.45, product.rating / 6.2));
    counts[5] = Math.round(baseTotal * highShare);
    counts[4] = Math.round(baseTotal * 0.2);
    counts[3] = Math.round(baseTotal * 0.08);
    counts[2] = Math.round(baseTotal * 0.04);
    counts[1] = Math.max(1, baseTotal - (counts[5] + counts[4] + counts[3] + counts[2]));
    return { counts, total: counts[5] + counts[4] + counts[3] + counts[2] + counts[1] };
  }, [reviews, product.reviewCount, product.rating]);

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-16">
      <div>
        <Breadcrumbs
          items={[
            { label: 'Shop', path: '/shop' },
            { label: product.category },
            { label: product.name },
          ]}
          onNavigate={navigate}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Hover-Zoom Product Gallery */}
          <div className="lg:col-span-7 lg:sticky lg:top-28">
            <div className="group kartx-card p-3 sm:p-4 overflow-hidden">
              <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-gradient-to-br from-slate-100 to-slate-200/70 dark:from-slate-800 dark:to-slate-900">
                <ProductMedia
                  imageUrl={product.imageUrl}
                  alt={product.name}
                  className="transition-transform duration-500 ease-out group-hover:scale-110"
                />
                {product.originalPrice && product.originalPrice > product.price && (
                  <span className="absolute top-3 left-3 px-3 py-1 rounded-[6px] bg-gradient-to-r from-[#F97316] to-red-600 text-white text-xs font-bold tabular-nums shadow-md">
                    {Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)}% OFF
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Sticky Purchase Card */}
          <div className="lg:col-span-5 lg:sticky lg:top-28 kartx-card p-6 sm:p-7 space-y-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold uppercase tracking-wider text-[#0EA5E9]">
                  {product.category}
                </span>
                <span className="text-[#E5E7EB] dark:text-[#334155]">·</span>
                <span className="inline-flex items-center gap-1 tabular-nums font-semibold text-[#1F2937] dark:text-slate-200">
                  <Star className="w-3.5 h-3.5 fill-[#F97316] text-[#F97316]" />
                  {liveAvgRating.toFixed(1)}
                  <span className="text-[#6B7280] dark:text-[#94A3B8] font-normal">
                    ({reviews.length || product.reviewCount})
                  </span>
                </span>
                <span className="text-[#E5E7EB] dark:text-[#334155]">·</span>
                <span className={`inline-flex items-center gap-1.5 font-semibold ${product.stock > 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                  <span className={`w-2 h-2 rounded-full ${product.stock > 0 ? 'bg-[#16A34A]' : 'bg-[#DC2626]'}`} />
                  {product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}
                </span>
              </div>

              <h1 className="mt-2.5 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1F2937] dark:text-[#F1F5F9] text-balance leading-tight">
                {product.name}
              </h1>

              <div className="mt-4 flex flex-wrap items-baseline gap-3 tabular-nums">
                <span className="font-display text-3xl font-extrabold text-[#1E3A8A] dark:text-[#0EA5E9]">
                  {formatMoney(product.price, currency)}
                </span>
                {product.originalPrice && product.originalPrice > product.price && (
                  <>
                    <span className="text-base text-[#6B7280] dark:text-[#94A3B8] line-through">
                      {formatMoney(product.originalPrice, currency)}
                    </span>
                    <span className="text-sm font-bold text-[#16A34A]">
                      Save {formatMoney(product.originalPrice - product.price, currency)}
                    </span>
                  </>
                )}
              </div>
              {resellOfferPrice && resellOfferPrice >= product.price && (
                <div className="mt-2.5 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-xs font-medium text-amber-900 dark:text-amber-200">
                  Shared Reseller Quote: <strong>{formatMoney(resellOfferPrice, currency)}</strong> · Base Kartx price shown above.
                </div>
              )}
              <p className="mt-1 text-xs text-[#6B7280] dark:text-[#94A3B8]">
                FREE delivery on orders ₹200+ (₹99 below ₹200) · ₹9 platform fee · {gstInfo.label} (HSN {gstInfo.hsn})
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-[#1E3A8A] dark:text-blue-300 font-bold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Kartx Assured</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 font-semibold">
                  <Coins className="w-3.5 h-3.5 text-[#F97316]" />
                  <span>Earn +{kartxCoins} Coins</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                  <Receipt className="w-3.5 h-3.5" />
                  <span>GST {gstInfo.rate}% · HSN {gstInfo.hsn}</span>
                </span>
              </div>

              {/* Bank Offers & Interactive No-Cost EMI Calculator */}
              <div className="mt-4 p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/25 border border-blue-200/80 dark:border-blue-900/50 space-y-2.5">
                <p className="text-xs font-bold text-[#1E3A8A] dark:text-blue-200 flex items-center gap-1.5">
                  <BadgePercent className="w-4 h-4 text-[#F97316]" />
                  <span>Available Bank &amp; UPI Offers</span>
                </p>
                <ul className="space-y-1 text-[11px] text-[#1F2937] dark:text-slate-300">
                  <li>• <strong>10% Instant Off</strong> on UPI orders above ₹1,000 via {currency} checkout</li>
                  <li>• <strong>5% Cashback</strong> on Kartx Axis Bank Credit Card + Extra Coins</li>
                  <li>• Use <strong className="font-mono">WELCOME20</strong> at checkout on ₹2,000+ orders</li>
                </ul>
                {product.price >= 500 && (
                  <div className="pt-2 border-t border-blue-200/60 dark:border-blue-900/40 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#1E3A8A] dark:text-blue-200 inline-flex items-center gap-1.5">
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>No-Cost EMI Plan</span>
                      </span>
                      <span className="font-mono font-bold text-[#1E3A8A] dark:text-[#0EA5E9] tabular-nums">
                        {formatMoney(Math.round(product.price / emiMonths), currency)}/mo
                      </span>
                    </div>
                    <div className="flex gap-1.5">
                      {([3, 6, 9, 12] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setEmiMonths(m)}
                          className={`flex-1 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                            emiMonths === m
                              ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                              : 'bg-white dark:bg-slate-900 text-gray-600 dark:text-slate-300 border-gray-200 dark:border-slate-700'
                          }`}
                        >
                          {m}M
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {product.stock > 0 ? (
              <div className="pt-4 border-t border-[#E5E7EB] dark:border-[#334155] space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">Quantity</span>
                  <div className="inline-flex items-center border border-[#E5E7EB] dark:border-[#334155] rounded-[10px] bg-[#F9FAFB] dark:bg-[#0F172A]">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="p-2.5 hover:text-[#F97316] cursor-pointer transition-colors"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="px-4 text-sm font-bold tabular-nums">{quantity}</span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))}
                      className="p-2.5 hover:text-[#F97316] cursor-pointer transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await addToCart(product, quantity);
                      if (ok) {
                        setAddedFlash(true);
                        window.setTimeout(() => setAddedFlash(false), 1200);
                      }
                    }}
                    className="kartx-btn-primary w-full py-3.5 px-4 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {addedFlash ? <Check className="w-4 h-4" /> : <ShoppingCart className="w-4 h-4" />}
                    <span>{addedFlash ? 'Added to Bag!' : 'Add to Bag'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await addToCart(product, quantity);
                      if (ok) {
                        navigate(firebaseUser ? '/checkout' : '/cart');
                      }
                    }}
                    className="kartx-btn-accent w-full py-3.5 px-4 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Zap className="w-4 h-4" />
                    <span>Buy Now</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="pt-4 border-t border-[#E5E7EB] dark:border-[#334155] space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#F97316]">
                  <Bell className="w-4 h-4" />
                  <span>Back-in-Stock Alert</span>
                </div>
                {alertSaved ? (
                  <p className="text-sm text-[#16A34A] font-medium">
                    Alert registered! You will receive a notification as soon as stock returns.
                  </p>
                ) : (
                  <form onSubmit={handleStockAlert} className="flex gap-2">
                    <input
                      type="email"
                      required
                      value={alertEmail}
                      onChange={(e) => setAlertEmail(e.target.value)}
                      placeholder="your@email.com"
                      className="kartx-input flex-1 px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="kartx-btn-accent px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Notify Me
                    </button>
                  </form>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <motion.button
                whileTap={{ scale: 0.95 }}
                type="button"
                onClick={() => toggleWishlist(product.id)}
                className={`py-2.5 px-3 text-xs font-semibold rounded-[10px] border inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  isWishlisted
                    ? 'border-[#F97316] text-[#F97316] bg-orange-50 dark:bg-orange-950/30'
                    : 'border-[#E5E7EB] dark:border-[#334155] hover:border-[#F97316] hover:text-[#F97316]'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-current' : ''}`} />
                <span>{isWishlisted ? 'Wishlisted' : 'Save for Later'}</span>
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.95 }}
                type="button"
                onClick={() => toggleCompare(product.id)}
                className={`py-2.5 px-3 text-xs font-semibold rounded-[10px] border inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  isCompared
                    ? 'border-[#1E3A8A] text-[#1E3A8A] bg-blue-50 dark:bg-blue-950/30 dark:text-[#0EA5E9]'
                    : 'border-[#E5E7EB] dark:border-[#334155] hover:border-[#1E3A8A] hover:text-[#1E3A8A]'
                }`}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>{isCompared ? 'In Compare' : 'Compare'}</span>
              </motion.button>
            </div>

            {/* Quick Share Actions */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="py-2 px-3 text-xs font-semibold rounded-[10px] border border-[#E5E7EB] dark:border-[#334155] hover:border-[#1E3A8A] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {linkCopied ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{linkCopied ? 'Link Copied' : 'Copy Link'}</span>
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Check out ${product.name} for ${formatMoney(product.price, currency)} on Kartx: ${window.location.origin}/product/${product.id}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2 px-3 text-xs font-semibold rounded-[10px] border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/25 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share WhatsApp</span>
              </a>
            </div>

            {/* Live Bulk Bundle & Coupon Estimator */}
            {product.stock > 1 && (
              <div className="p-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold text-[#1F2937] dark:text-slate-100">
                  <span className="inline-flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-[#0EA5E9]" />
                    <span>Bundle &amp; GST Price Estimator</span>
                  </span>
                  <span className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                    Real checkout totals
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[2, 5, 10]
                    .filter((tier) => tier <= product.stock)
                    .map((tier) => {
                      const tierSubtotal = product.price * tier;
                      const rec = getCouponRecommendation(tierSubtotal);
                      const tierPricing = calculateOrderPricing({
                        subtotal: tierSubtotal,
                        discountAmount: rec.best?.estimatedSavings ?? 0,
                        items: [
                          {
                            productId: product.id,
                            name: product.name,
                            category: product.category,
                            price: product.price,
                            quantity: tier,
                          },
                        ],
                      });
                      const active = quantity === tier;
                      return (
                        <button
                          key={tier}
                          type="button"
                          onClick={() => setQuantity(tier)}
                          className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-[#1E3A8A] bg-blue-50 dark:bg-blue-950/40'
                              : 'border-[#E5E7EB] dark:border-[#334155] bg-white dark:bg-slate-900 hover:border-[#1E3A8A]'
                          }`}
                        >
                          <p className="text-xs font-bold text-[#1F2937] dark:text-white">Buy {tier}</p>
                          <p className="text-[11px] font-mono font-semibold text-[#1E3A8A] dark:text-[#0EA5E9] tabular-nums">
                            {formatMoney(tierPricing.totalAmount, currency)}
                          </p>
                          <p className="text-[10px] text-[#16A34A] font-medium truncate">
                            {rec.best ? `${rec.best.code} (-${rec.best.percent}%)` : tierPricing.freeDeliveryUnlocked ? 'FREE Delivery' : 'Incl. GST'}
                          </p>
                        </button>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Price Drop Alert Watchlist */}
            <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-200">
                  <Tag className="w-3.5 h-3.5 text-[#F97316]" />
                  <span>Price Drop Watchlist</span>
                </div>
                {activeWatch && (
                  <button
                    type="button"
                    onClick={handleRemovePriceWatch}
                    className="text-[11px] font-semibold text-[#DC2626] hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
              {activeWatch ? (
                <p className="text-xs text-amber-900/90 dark:text-amber-200/90">
                  Alert active: Target <strong>{formatMoney(activeWatch.targetPrice, currency)}</strong>{' '}
                  (currently {formatMoney(product.price, currency)}). Saved on this device.
                </p>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {[10, 20].map((pct) => {
                      const suggested = Math.max(1, Math.floor(product.price * (1 - pct / 100)));
                      return (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => handleSavePriceWatch(suggested)}
                          className="px-2 py-1 rounded-md text-[11px] font-semibold bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 hover:bg-amber-100 cursor-pointer"
                        >
                          -{pct}% ({formatMoney(suggested, currency)})
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={1}
                      max={product.price - 1}
                      value={targetPriceInput}
                      onChange={(e) => setTargetPriceInput(e.target.value)}
                      placeholder={`Target price (< ${product.price})`}
                      className="kartx-input flex-1 px-3 py-1.5 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => handleSavePriceWatch()}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#F97316] text-white hover:bg-orange-600 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Watch
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Pincode Delivery Checker (Amazon-style) */}
            <div className="p-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#1F2937] dark:text-slate-100">
                <MapPin className="w-3.5 h-3.5 text-[#F97316]" />
                <span>Check Delivery &amp; Nearest Branch</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={pincodeInput}
                  onChange={(e) => setPincodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  onKeyDown={(e) => e.key === 'Enter' && handleCheckPincode()}
                  placeholder="Enter 6-digit pincode"
                  className="kartx-input flex-1 px-3 py-1.5 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={handleCheckPincode}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#1E3A8A] text-white hover:bg-[#1E40AF] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Check
                </button>
              </div>
              {pincodeChecked && deliveryBranch && (
                <div className="text-[11px] space-y-1 text-emerald-700 dark:text-emerald-300">
                  <p className="font-semibold">
                    ✓ Deliverable in 1–2 days via {deliveryBranch.city} Hub ({deliveryBranch.code})
                  </p>
                  <p className="text-[#6B7280] dark:text-[#94A3B8]">
                    Same-day pickup cutoff: {deliveryBranch.sameDayCutoff} · UPI &amp; Razorpay available
                  </p>
                </div>
              )}
            </div>

            {/* Resell & Earn Quick Box (Unique Feature) */}
            <div className="p-3.5 rounded-xl bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/20 border border-emerald-200 dark:border-emerald-900/50 flex items-center justify-between gap-3">
              <div className="text-xs">
                <p className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-[#16A34A]" />
                  <span>Resell &amp; Earn</span>
                </p>
                <p className="text-emerald-800/80 dark:text-emerald-300/80 mt-0.5">
                  Est. profit +{formatMoney(Math.round(product.price * 0.25), currency)}/unit at 25% margin
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/resell?product=${product.id}`)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#16A34A] text-white hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start Reselling
              </button>
            </div>

            {/* GST & Tax Transparency Card */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-[#E5E7EB] dark:border-[#334155] space-y-2 text-xs">
              <div className="flex items-center justify-between font-bold text-[#1F2937] dark:text-slate-100">
                <span className="inline-flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-[#0EA5E9]" />
                  <span>GST &amp; Tax Transparency</span>
                </span>
                <span className="font-mono text-[#1E3A8A] dark:text-[#0EA5E9]">HSN {gstInfo.hsn}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                <p>GST Slab: <strong className="text-[#1F2937] dark:text-white">{gstInfo.rate}%</strong></p>
                <p>Est. Tax/Unit: <strong className="font-mono text-[#1F2937] dark:text-white">{formatMoney(estGstPerUnit, currency)}</strong></p>
                <p>CGST ({gstInfo.rate / 2}%): <strong className="font-mono">{formatMoney(cgstUnit, currency)}</strong></p>
                <p>SGST ({gstInfo.rate / 2}%): <strong className="font-mono">{formatMoney(sgstUnit, currency)}</strong></p>
              </div>
            </div>

            {/* Seller Assurance Strip (Flipkart-style) */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div className="p-3 rounded-xl bg-[#F9FAFB] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] flex items-start gap-2.5">
                <RotateCcw className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-semibold text-[#1F2937] dark:text-slate-100">7-Day Replacement</p>
                  <p className="text-[#6B7280] dark:text-[#94A3B8]">Easy return &amp; pickup</p>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F9FAFB] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] flex items-start gap-2.5">
                <Package className="w-4 h-4 text-[#0EA5E9] shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-semibold text-[#1F2937] dark:text-slate-100">Open-Box Delivery</p>
                  <p className="text-[#6B7280] dark:text-[#94A3B8]">Verify seal on doorstep</p>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F9FAFB] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] flex items-start gap-2.5">
                <Truck className="w-4 h-4 text-[#1E3A8A] dark:text-[#0EA5E9] shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-semibold text-[#1F2937] dark:text-slate-100">Live Tracking</p>
                  <p className="text-[#6B7280] dark:text-[#94A3B8]">OpenStreetMap courier GPS</p>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F9FAFB] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-semibold text-[#1F2937] dark:text-slate-100">1-Year Warranty</p>
                  <p className="text-[#6B7280] dark:text-[#94A3B8]">GST Tax Invoice included</p>
                </div>
              </div>
            </div>

            {/* Interactive Accordion: Description / Specs / Reviews */}
            <div className="border-t border-[#E5E7EB] dark:border-[#334155] divide-y divide-[#E5E7EB] dark:divide-[#334155]">
              {[
                {
                  key: 'description' as const,
                  title: 'Description',
                  body: (
                    <p className="text-sm leading-relaxed text-[#6B7280] dark:text-slate-300">
                      {product.description}
                    </p>
                  ),
                },
                ...(specs.length > 0
                  ? [
                      {
                        key: 'specs' as const,
                        title: 'Specifications',
                        body: (
                          <ul className="grid grid-cols-1 gap-1.5 text-sm text-[#6B7280] dark:text-slate-300">
                            {specs.map((s) => (
                              <li key={s} className="flex items-start gap-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#F97316] mt-2 shrink-0" />
                                <span>{s}</span>
                              </li>
                            ))}
                          </ul>
                        ),
                      },
                    ]
                  : []),
                {
                  key: 'reviews' as const,
                  title: `Reviews Summary (${reviews.length})`,
                  body: (
                    <p className="text-sm text-[#6B7280] dark:text-slate-300">
                      Average rating <strong className="text-[#1F2937] dark:text-white">{liveAvgRating.toFixed(1)} / 5</strong> based on {reviews.length || product.reviewCount} verified customer reviews. Scroll below to read all reviews or share yours.
                    </p>
                  ),
                },
              ].map((sec) => {
                const open = openAccordion === sec.key;
                return (
                  <div key={sec.key} className="py-3">
                    <button
                      type="button"
                      onClick={() => setOpenAccordion(open ? null : sec.key)}
                      className="w-full flex items-center justify-between text-sm font-bold text-[#1F2937] dark:text-slate-100 cursor-pointer"
                    >
                      <span>{sec.title}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#6B7280] transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {open && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2, ease: 'easeOut' }}
                          className="overflow-hidden"
                        >
                          <div className="pt-2.5">{sec.body}</div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Frequently Bought Together Combo */}
      {comboPeers.length > 0 && (
        <section className="kartx-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-[#1F2937] dark:text-white">
                Frequently Bought Together
              </h2>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Bundle top-rated items to unlock free delivery &amp; higher coupon savings
              </p>
            </div>
            <span className="px-2.5 py-1 rounded bg-emerald-50 dark:bg-emerald-950/40 text-[#16A34A] text-xs font-bold">
              {comboItems.length} item(s) selected
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[product, ...comboPeers].map((item, idx) => {
                const isMain = idx === 0;
                const checked = isMain || !comboDisabledIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    className={`p-3 rounded-xl border transition-colors ${
                      checked
                        ? 'border-[#1E3A8A]/40 bg-blue-50/40 dark:bg-blue-950/20'
                        : 'border-gray-200 dark:border-slate-700 opacity-60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                        {isMain ? 'This Item' : item.category}
                      </span>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isMain}
                        onChange={() => {
                          setComboDisabledIds((prev) =>
                            prev.includes(item.id)
                              ? prev.filter((id) => id !== item.id)
                              : [...prev, item.id],
                          );
                        }}
                        className="accent-[#1E3A8A] cursor-pointer"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/product/${item.id}`)}
                      className="w-full aspect-[4/3] rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 block cursor-pointer"
                    >
                      <ProductMedia imageUrl={item.imageUrl} alt={item.name} />
                    </button>
                    <p className="mt-2 text-xs font-bold line-clamp-1">{item.name}</p>
                    <p className="text-xs font-mono font-bold text-[#1E3A8A] dark:text-[#0EA5E9] mt-0.5">
                      {formatMoney(item.price, currency)}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="lg:col-span-4 p-4 rounded-xl bg-gray-50 dark:bg-slate-800/70 border border-gray-200 dark:border-slate-700 space-y-3">
              <div className="space-y-1 text-xs">
                <div className="flex justify-between text-gray-500">
                  <span>Combo Total ({comboItems.length} items)</span>
                  <span className="font-mono font-bold text-base text-[#1F2937] dark:text-white">
                    {formatMoney(comboSubtotal, currency)}
                  </span>
                </div>
                {comboMrp > comboSubtotal && (
                  <p className="text-[#16A34A] font-semibold">
                    Total MRP Savings: {formatMoney(comboMrp - comboSubtotal, currency)}
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={comboBusy || comboItems.length === 0}
                onClick={async () => {
                  setComboBusy(true);
                  try {
                    for (const item of comboItems) {
                      await addToCart(item, 1);
                    }
                    showToast(`Added ${comboItems.length} combo items to Bag!`, 'success');
                  } finally {
                    setComboBusy(false);
                  }
                }}
                className="kartx-btn-accent w-full py-2.5 px-4 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShoppingCart className="w-4 h-4" />
                <span>{comboBusy ? 'Adding Combo...' : `Add ${comboItems.length} Items to Bag`}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Reviews & Product Q&A */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 border-t border-gray-200 dark:border-slate-800 pt-12">
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-bold">
              Customer Reviews ({reviews.length})
            </h2>
            {liveCountBadge && (
              <motion.span
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="text-xs font-semibold text-[#16A34A]"
              >
                New review synced live
              </motion.span>
            )}
          </div>

          {/* 5★–1★ Rating Distribution Histogram */}
          <div className="p-4 rounded-2xl bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-800 flex flex-col sm:flex-row gap-5 items-center">
            <div className="text-center sm:pr-5 sm:border-r border-gray-200 dark:border-slate-800 shrink-0">
              <p className="font-display text-3xl font-extrabold text-[#1F2937] dark:text-white tabular-nums">
                {liveAvgRating.toFixed(1)}★
              </p>
              <p className="text-xs text-gray-500 mt-0.5">
                {ratingHistogram.total.toLocaleString('en-IN')} Ratings
              </p>
            </div>
            <div className="flex-1 w-full space-y-1.5">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = ratingHistogram.counts[star] ?? 0;
                const pct = Math.round((count / Math.max(1, ratingHistogram.total)) * 100);
                return (
                  <div key={star} className="flex items-center gap-2 text-xs">
                    <span className="w-7 font-semibold tabular-nums">{star}★</span>
                    <div className="flex-1 h-2 rounded-full bg-gray-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          star >= 4 ? 'bg-[#16A34A]' : star === 3 ? 'bg-amber-500' : 'bg-rose-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-9 text-right text-[11px] font-mono text-gray-500 tabular-nums">
                      {pct}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {myExistingReview && editingReviewId !== myExistingReview.id ? (
            <div className="bg-blue-50/60 dark:bg-blue-950/25 border border-[#1E3A8A]/25 rounded-2xl p-4 flex items-center justify-between gap-4 text-sm">
              <p className="text-[#1F2937] dark:text-slate-200">
                You already reviewed this product ({myExistingReview.rating}★).
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingReviewId(myExistingReview.id);
                  setEditRating(myExistingReview.rating);
                  setEditComment(myExistingReview.comment);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E3A8A] dark:text-blue-400 hover:underline cursor-pointer shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Review</span>
              </button>
            </div>
          ) : !myExistingReview ? (
            <form onSubmit={handleReviewSubmit} className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">Your Rating:</span>
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="cursor-pointer transition-transform hover:scale-110"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        star <= rating ? 'fill-[#F97316] text-[#F97316]' : 'text-gray-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <textarea
                required
                minLength={5}
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share what you liked about this product..."
                className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg"
              />
              <button
                type="submit"
                disabled={reviewBusy}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg hover:bg-[#1E40AF] cursor-pointer"
              >
                {reviewBusy ? 'Posting...' : 'Submit Review'}
              </button>
            </form>
          ) : null}

          <div className="space-y-4">
            {reviews.length === 0 ? (
              <p className="text-sm text-gray-500">Be the first to review this product.</p>
            ) : (
              <AnimatePresence initial={false}>
                {reviews.map((r) => {
                  const isOwn = Boolean(firebaseUser && r.userUid === firebaseUser.uid);
                  const isEditing = editingReviewId === r.id;
                  return (
                    <motion.div
                      key={r.id}
                      layout
                      initial={{ opacity: 0, y: -12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                      className="pb-4 border-b border-gray-200 dark:border-slate-800"
                    >
                      {isEditing ? (
                        <form onSubmit={handleSaveEdit} className="space-y-3 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl p-4">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <button key={star} type="button" onClick={() => setEditRating(star)} className="cursor-pointer">
                                  <Star className={`w-4 h-4 ${star <= editRating ? 'fill-[#F97316] text-[#F97316]' : 'text-gray-300'}`} />
                                </button>
                              ))}
                            </div>
                            <button type="button" aria-label="Close review editor" onClick={() => setEditingReviewId(null)} className="text-gray-400 hover:text-gray-700 cursor-pointer">
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                          <textarea
                            required
                            minLength={5}
                            rows={2}
                            value={editComment}
                            onChange={(e) => setEditComment(e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg"
                          />
                          <div className="flex gap-2">
                            <button type="submit" disabled={reviewBusy} className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer">
                              {reviewBusy ? 'Saving...' : 'Save Changes'}
                            </button>
                            <button type="button" onClick={() => setEditingReviewId(null)} className="px-3.5 py-1.5 text-xs font-medium border border-gray-300 dark:border-slate-700 rounded-lg cursor-pointer">
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="flex items-center justify-between gap-2 text-xs text-gray-500">
                            <div className="flex items-center gap-2">
                              <strong className="text-sm text-[#1F2937] dark:text-white">{r.userName}</strong>
                              {isOwn && <span className="text-[11px] font-medium text-[#1E3A8A] dark:text-blue-400">(You)</span>}
                            </div>
                            <div className="flex items-center gap-2">
                              <span>{formatShortDate(r.updatedAt ?? r.createdAt)}</span>
                              {isOwn && (
                                <>
                                  <button
                                    type="button"
                                    aria-label="Edit review"
                                    onClick={() => {
                                      setEditingReviewId(r.id);
                                      setEditRating(r.rating);
                                      setEditComment(r.comment);
                                    }}
                                    className="text-gray-400 hover:text-[#1E3A8A] cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Delete review"
                                    onClick={() => handleDeleteReview(r.id)}
                                    className="text-gray-400 hover:text-red-600 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                          <div className="flex gap-0.5 my-1 text-[#F97316]">
                            {Array.from({ length: r.rating }).map((_, i) => (
                              <motion.span
                                key={i}
                                initial={{ scale: 0.4, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ delay: i * 0.05, type: 'spring', stiffness: 400, damping: 18 }}
                              >
                                <Star className="w-3.5 h-3.5 fill-current" />
                              </motion.span>
                            ))}
                          </div>
                          <p className="text-sm text-gray-700 dark:text-slate-300">{r.comment}</p>
                        </>
                      )}
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            )}
          </div>
        </section>

        <section className="space-y-6">
          <h2 className="font-display text-2xl font-bold">Product Q&amp;A ({questions.length})</h2>
          <form onSubmit={handleQuestionSubmit} className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <textarea
              required
              minLength={5}
              rows={2}
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="Ask about compatibility, warranty, or dimensions..."
              className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg"
            />
            <button
              type="submit"
              disabled={qaBusy}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg hover:bg-[#1E40AF] cursor-pointer"
            >
              {qaBusy ? 'Posting...' : 'Ask Question'}
            </button>
          </form>

          <div className="space-y-4">
            {questions.length === 0 ? (
              <p className="text-sm text-gray-500">No questions yet. Ask anything above.</p>
            ) : (
              questions.map((q) => (
                <div key={q.id} className="pb-4 border-b border-gray-200 dark:border-slate-800 space-y-1.5">
                  <p className="text-sm font-medium text-[#1F2937] dark:text-white">
                    Q: {q.question}
                  </p>
                  <p className="text-xs text-gray-500">
                    Asked by {q.userName} · {formatShortDate(q.createdAt)}
                  </p>
                  {q.answer ? (
                    <p className="text-sm text-[#16A34A] pt-1">A: {q.answer}</p>
                  ) : (
                    <p className="text-xs text-gray-400 pt-1">Awaiting response from Kartx team.</p>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="border-t border-gray-200 dark:border-slate-800 pt-12">
          <h2 className="font-display text-2xl font-bold mb-6">Related Products</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {related.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                currency={currency}
                isWishlisted={wishSet.has(p.id)}
                isCompared={compareIds.includes(p.id)}
                onOpen={(id) => navigate(`/product/${id}`)}
                onAddToCart={(item) => addToCart(item, 1)}
                onToggleWishlist={toggleWishlist}
                onToggleCompare={toggleCompare}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
