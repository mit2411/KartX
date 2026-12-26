import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BadgePercent,
  Bookmark,
  CheckCircle2,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { AnimatedMoney } from '../components/MotionPrimitives.tsx';
import { ProductMedia } from '../components/ProductMedia.tsx';
import { useApp } from '../lib/context.tsx';
import { formatMoney } from '../lib/format.ts';
import {
  FREE_DELIVERY_THRESHOLD,
  calculateOrderPricing,
  getCouponRecommendation,
  getProductGstInfo,
} from '../lib/pricing.ts';

export function CartPage() {
  const {
    cartItems,
    cartTotal,
    cartLoading,
    firebaseUser,
    wishlist,
    currency,
    appliedCoupon,
    setAppliedCoupon,
    updateCartQty,
    removeCartItem,
    toggleWishlist,
    navigate,
    showToast,
  } = useApp();

  const [couponInput, setCouponInput] = useState(appliedCoupon?.code ?? '');
  const [couponError, setCouponError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  const applyCouponByCode = async (rawCode: string) => {
    const code = rawCode.trim().toUpperCase();
    if (!code) return;
    setCouponError(null);
    setApplying(true);
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, subtotal: cartTotal }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setCouponError(data.error ?? 'Invalid coupon.');
        setAppliedCoupon(null);
        return;
      }
      setCouponInput(data.coupon.code);
      setAppliedCoupon({ code: data.coupon.code, discountAmount: data.discountAmount });
      showToast(`Applied ${data.coupon.code} — saved ${formatMoney(data.discountAmount, currency)}`, 'success');
    } finally {
      setApplying(false);
    }
  };

  const handleApplyCoupon = async (e: FormEvent) => {
    e.preventDefault();
    await applyCouponByCode(couponInput);
  };

  const handleSaveForLater = async (productId: number, name: string) => {
    const alreadySaved = wishlist.some((w) => w.productId === productId);
    if (!alreadySaved) {
      await toggleWishlist(productId);
    }
    await removeCartItem(productId);
    showToast(`Moved "${name}" to Wishlist`, 'info');
  };

  if (cartLoading && cartItems.length === 0) {
    return (
      <div className="max-w-[1200px] mx-auto px-4 py-12 animate-pulse space-y-4">
        <div className="h-8 w-44 bg-gray-200 dark:bg-slate-800 rounded" />
        <div className="h-28 bg-gray-200 dark:bg-slate-800 rounded-xl" />
      </div>
    );
  }

  if (cartItems.length === 0) {
    return (
      <div className="max-w-[720px] mx-auto px-4 py-20 text-center">
        <ShoppingBag className="w-8 h-8 text-gray-400 mx-auto" />
        <h1 className="mt-4 font-display text-2xl font-bold">Your bag is empty</h1>
        <p className="mt-2 text-sm text-gray-500">Browse Kartx to add products to your bag.</p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer"
        >
          Explore Store
        </button>
      </div>
    );
  }

  const rawDiscount = appliedCoupon ? Math.min(appliedCoupon.discountAmount, cartTotal) : 0;
  const pricing = calculateOrderPricing({
    subtotal: cartTotal,
    discountAmount: rawDiscount,
    items: cartItems.map((i) => ({
      productId: i.productId,
      name: i.name,
      category: i.category,
      price: i.price,
      quantity: i.quantity,
    })),
  });
  const deliveryProgress = Math.min(
    100,
    Math.round((cartTotal / FREE_DELIVERY_THRESHOLD) * 100),
  );
  const couponRec = getCouponRecommendation(cartTotal);
  const shouldSuggestBest =
    couponRec.best && appliedCoupon?.code !== couponRec.best.code;

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <Breadcrumbs items={[{ label: 'Bag' }]} onNavigate={navigate} />
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1F2937] dark:text-[#F1F5F9]">Your Bag</h1>
        <span className="text-xs font-medium text-[#6B7280] dark:text-[#94A3B8]">
          {cartItems.reduce((sum, i) => sum + i.quantity, 0)} item(s) · FREE delivery at {formatMoney(FREE_DELIVERY_THRESHOLD, currency)}+
        </span>
      </div>

      {/* Free Delivery Progress Bar */}
      <div
        className={`mt-5 p-4 rounded-xl border transition-colors ${
          pricing.freeDeliveryUnlocked
            ? 'bg-emerald-50 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900/50'
            : 'bg-blue-50 dark:bg-blue-950/25 border-blue-200 dark:border-blue-900/50'
        }`}
      >
        <div className="flex items-center justify-between gap-3 text-xs sm:text-sm font-semibold">
          <div className="flex items-center gap-2">
            {pricing.freeDeliveryUnlocked ? (
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
            ) : (
              <Truck className="w-4 h-4 text-[#1E3A8A] dark:text-[#0EA5E9] shrink-0" />
            )}
            <span className={pricing.freeDeliveryUnlocked ? 'text-emerald-800 dark:text-emerald-200' : 'text-[#1E3A8A] dark:text-blue-200'}>
              {pricing.freeDeliveryUnlocked
                ? `FREE Delivery unlocked — you saved ${formatMoney(99, currency)}!`
                : `Add ${formatMoney(pricing.amountNeededForFreeDelivery, currency)} more to unlock FREE delivery (save ${formatMoney(99, currency)})`}
            </span>
          </div>
          <span className="font-mono text-xs tabular-nums opacity-80">{deliveryProgress}%</span>
        </div>
        <div className="mt-2.5 h-2 rounded-full bg-white/80 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              pricing.freeDeliveryUnlocked ? 'bg-[#16A34A]' : 'bg-[#1E3A8A] dark:bg-[#0EA5E9]'
            }`}
            style={{ width: `${deliveryProgress}%` }}
          />
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-4">
          {cartItems.map((item) => {
            const gstInfo = getProductGstInfo(item.category, item.price, item.name);
            return (
            <div key={item.productId} className="kartx-card p-4 sm:p-5 flex flex-col sm:flex-row gap-5">
              <button
                type="button"
                onClick={() => navigate(`/product/${item.productId}`)}
                className="w-full sm:w-32 aspect-[4/3] rounded-xl overflow-hidden bg-[#EFF1F3] shrink-0 cursor-pointer"
              >
                <ProductMedia imageUrl={item.imageUrl} alt={item.name} />
              </button>
              <div className="flex-1 flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs text-gray-500">{item.category}</p>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        GST {gstInfo.rate}% · HSN {gstInfo.hsn}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/product/${item.productId}`)}
                      className="mt-0.5 text-left font-display text-base font-semibold hover:text-[#1E3A8A] cursor-pointer"
                    >
                      {item.name}
                    </button>
                    <p className="mt-1 text-xs text-gray-500 tabular-nums">
                      {formatMoney(item.price, currency)} each · {item.stock} available
                    </p>
                  </div>
                  <p className="font-mono text-base font-medium tabular-nums shrink-0">
                    {formatMoney(item.price * item.quantity, currency)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center border border-gray-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      onClick={() => updateCartQty(item.productId, item.quantity - 1)}
                      className="p-2 hover:text-[#F97316] cursor-pointer transition-colors"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-3.5 text-sm font-medium tabular-nums">{item.quantity}</span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      disabled={item.quantity >= item.stock}
                      onClick={() => updateCartQty(item.productId, item.quantity + 1)}
                      className="p-2 hover:text-[#F97316] disabled:opacity-40 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => handleSaveForLater(item.productId, item.name)}
                      className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] whitespace-nowrap cursor-pointer"
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      <span>Save for Later</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeCartItem(item.productId)}
                      className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-red-600 whitespace-nowrap cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
            );
          })}
        </div>

        <aside className="lg:col-span-4 kartx-card p-6 space-y-5 lg:sticky lg:top-28">
          <h2 className="font-display text-lg font-extrabold tracking-tight text-[#1F2937] dark:text-[#F1F5F9]">Order Summary</h2>

          {/* Smart Coupon Engine */}
          <div className="space-y-2">
            <form onSubmit={handleApplyCoupon} className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="KARTX10"
                  className="kartx-input w-full pl-8 pr-3 py-2 text-xs font-mono uppercase"
                />
              </div>
              <button
                type="submit"
                disabled={applying || !couponInput.trim()}
                className="kartx-btn-accent px-4 py-2 text-xs font-bold"
              >
                Apply
              </button>
            </form>
            {couponError && <p className="text-xs text-[#DC2626] font-medium">{couponError}</p>}
            {appliedCoupon && (
              <div className="flex items-center justify-between text-xs text-[#16A34A] font-semibold">
                <span>Applied {appliedCoupon.code} (-{formatMoney(pricing.discountAmount, currency)})</span>
                <button
                  type="button"
                  aria-label="Remove coupon"
                  onClick={() => {
                    setAppliedCoupon(null);
                    setCouponInput('');
                  }}
                  className="text-[#6B7280] hover:text-[#DC2626] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {shouldSuggestBest && couponRec.best && (
              <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 flex items-center justify-between gap-2">
                <div className="text-[11px] text-amber-900 dark:text-amber-200 leading-snug">
                  <p className="font-bold flex items-center gap-1">
                    <BadgePercent className="w-3.5 h-3.5 text-[#F97316]" />
                    <span>Best Coupon: {couponRec.best.code}</span>
                  </p>
                  <p>Save {formatMoney(couponRec.best.estimatedSavings, currency)} ({couponRec.best.description})</p>
                </div>
                <button
                  type="button"
                  disabled={applying}
                  onClick={() => applyCouponByCode(couponRec.best!.code)}
                  className="px-2.5 py-1.5 rounded-md text-[11px] font-bold bg-[#F97316] text-white hover:bg-orange-600 shrink-0 cursor-pointer disabled:opacity-60"
                >
                  Apply
                </button>
              </div>
            )}
            {!couponRec.best && couponRec.nextUnlock && (
              <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                Add <strong className="text-[#1F2937] dark:text-slate-200">{formatMoney(couponRec.nextUnlock.amountNeeded, currency)}</strong> more to unlock{' '}
                <strong className="font-mono text-[#1E3A8A] dark:text-[#0EA5E9]">{couponRec.nextUnlock.code}</strong> ({couponRec.nextUnlock.percent}% off).
              </p>
            )}
            {couponRec.best && couponRec.nextUnlock && (
              <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                Add <strong className="text-[#1F2937] dark:text-slate-200">{formatMoney(couponRec.nextUnlock.amountNeeded, currency)}</strong> more to upgrade to{' '}
                <strong className="font-mono text-[#1E3A8A] dark:text-[#0EA5E9]">{couponRec.nextUnlock.code}</strong> ({couponRec.nextUnlock.percent}% off).
              </p>
            )}
            <button
              type="button"
              onClick={() => navigate('/coupons')}
              className="text-xs font-semibold text-[#1E3A8A] dark:text-[#0EA5E9] hover:underline cursor-pointer"
            >
              Browse available coupons
            </button>
          </div>

          <div className="space-y-2.5 text-sm pt-3 border-t border-[#E5E7EB] dark:border-[#334155]">
            <div className="flex justify-between text-[#6B7280] dark:text-[#94A3B8]">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatMoney(pricing.subtotal, currency)}</span>
            </div>
            {pricing.discountAmount > 0 && (
              <div className="flex justify-between text-[#16A34A] font-semibold">
                <span>Coupon Savings</span>
                <span className="font-mono tabular-nums">-{formatMoney(pricing.discountAmount, currency)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#6B7280] dark:text-[#94A3B8]">
              <span>Delivery Fee</span>
              {pricing.freeDeliveryUnlocked ? (
                <span className="text-[#16A34A] font-semibold">
                  FREE <span className="line-through text-[11px] text-[#6B7280] font-normal">{formatMoney(99, currency)}</span>
                </span>
              ) : (
                <span className="font-mono tabular-nums text-[#1F2937] dark:text-slate-200">
                  +{formatMoney(pricing.deliveryFee, currency)}
                </span>
              )}
            </div>
            <div className="flex justify-between text-[#6B7280] dark:text-[#94A3B8]">
              <span>Platform Fee</span>
              <span className="font-mono tabular-nums">+{formatMoney(pricing.platformFee, currency)}</span>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[#6B7280] dark:text-[#94A3B8]">
                <span>Total GST ({pricing.effectiveGstRate}% avg)</span>
                <span className="font-mono tabular-nums">+{formatMoney(pricing.gstAmount, currency)}</span>
              </div>
              {pricing.slabSummaries.length > 0 && (
                <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 px-2.5 py-2 space-y-0.5 text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                  {pricing.slabSummaries.map((slab) => (
                    <div key={slab.rate} className="flex justify-between">
                      <span>{slab.rate}% Slab</span>
                      <span className="font-mono tabular-nums">{formatMoney(slab.gstAmount, currency)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between opacity-80">
                    <span>CGST + SGST Split</span>
                    <span className="font-mono tabular-nums">
                      {formatMoney(pricing.cgstAmount, currency)} + {formatMoney(pricing.sgstAmount, currency)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {pricing.totalSavings > 0 && (
            <div className="px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-xs font-semibold text-[#16A34A]">
              You save {formatMoney(pricing.totalSavings, currency)} on this order!
            </div>
          )}

          <div className="pt-4 border-t border-[#E5E7EB] dark:border-[#334155] flex items-center justify-between">
            <div>
              <span className="font-display font-bold text-[#1F2937] dark:text-[#F1F5F9]">Total Payable</span>
              <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">Incl. delivery, platform fee &amp; GST</p>
            </div>
            <span className="font-display text-2xl font-extrabold text-[#1E3A8A] dark:text-[#0EA5E9] tabular-nums">
              <AnimatedMoney amountInr={pricing.totalAmount} currency={currency} />
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!firebaseUser) {
                showToast('Sign in to complete checkout. Your bag items are saved.', 'info');
                navigate('/login');
                return;
              }
              navigate('/checkout');
            }}
            className="kartx-btn-primary w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 text-sm font-bold"
          >
            <span>{firebaseUser ? 'Proceed to Checkout' : 'Sign In to Checkout'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </aside>
      </div>
    </div>
  );
}
