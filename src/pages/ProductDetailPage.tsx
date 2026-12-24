import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeftRight,
  Bell,
  Check,
  ChevronDown,
  Heart,
  Minus,
  Pencil,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Star,
  Trash2,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { ProductCard } from '../components/ProductCard.tsx';
import { ProductMedia } from '../components/ProductMedia.tsx';
import { useApp } from '../lib/context.tsx';
import { authFetch } from '../lib/firebase.ts';
import { formatMoney, formatShortDate } from '../lib/format.ts';
import { supabase } from '../lib/supabase.ts';
import type { Product, ProductQuestion, Review } from '../types.ts';

export function ProductDetailPage({ productId }: { productId: number }) {
  const {
    allProducts,
    currency,
    wishlist,
    compareIds,
    firebaseUser,
    navigate,
    addToCart,
    toggleWishlist,
    toggleCompare,
    recordViewed,
    showToast,
  } = useApp();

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
  const specs = product.specs ? product.specs.split('·').map((s) => s.trim()) : [];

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
              <p className="mt-1 text-xs text-[#6B7280] dark:text-[#94A3B8]">
                Inclusive of all taxes · Free delivery on orders above ₹999
              </p>
            </div>

            {product.stock > 0 ? (
              <div className="pt-4 border-t border-[#E5E7EB] dark:border-[#334155] space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">Quantity</span>
                  <div className="inline-flex items-center border border-[#E5E7EB] dark:border-[#334155] rounded-[10px] bg-[#F9FAFB] dark:bg-[#0F172A]">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="p-2.5 hover:text-[#F97316] cursor-pointer transition-colors"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="px-4 text-sm font-bold tabular-nums">{quantity}</span>
                    <button
                      type="button"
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
                      className="kartx-btn-accent px-4 py-2 text-sm font-semibold whitespace-nowrap"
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

            {/* Delivery Info Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
              <div className="p-3 rounded-xl bg-[#F9FAFB] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] flex items-start gap-2.5">
                <Truck className="w-4 h-4 text-[#1E3A8A] dark:text-[#0EA5E9] shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-semibold text-[#1F2937] dark:text-slate-100">Live Tracking</p>
                  <p className="text-[#6B7280] dark:text-[#94A3B8]">OpenStreetMap route updates</p>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F9FAFB] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-semibold text-[#1F2937] dark:text-slate-100">1-Year Warranty</p>
                  <p className="text-[#6B7280] dark:text-[#94A3B8]">Verified Razorpay checkout</p>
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
                            <button type="button" onClick={() => setEditingReviewId(null)} className="text-gray-400 hover:text-gray-700 cursor-pointer">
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
