import { useState, type FormEvent } from 'react';
import { ArrowRight, Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { AnimatedMoney } from '../components/MotionPrimitives.tsx';
import { ProductMedia } from '../components/ProductMedia.tsx';
import { useApp } from '../lib/context.tsx';
import { formatMoney } from '../lib/format.ts';

export function CartPage() {
  const {
    cartItems,
    cartTotal,
    cartLoading,
    firebaseUser,
    currency,
    appliedCoupon,
    setAppliedCoupon,
    updateCartQty,
    removeCartItem,
    navigate,
    showToast,
  } = useApp();

  const [couponInput, setCouponInput] = useState(appliedCoupon?.code ?? '');
  const [couponError, setCouponError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  const handleApplyCoupon = async (e: FormEvent) => {
    e.preventDefault();
    setCouponError(null);
    setApplying(true);
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: couponInput.trim(), subtotal: cartTotal }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setCouponError(data.error ?? 'Invalid coupon.');
        setAppliedCoupon(null);
        return;
      }
      setAppliedCoupon({ code: data.coupon.code, discountAmount: data.discountAmount });
      showToast(`Applied ${data.coupon.code} — saved ${formatMoney(data.discountAmount, currency)}`, 'success');
    } finally {
      setApplying(false);
    }
  };

  if (!firebaseUser) {
    return (
      <div className="max-w-[720px] mx-auto px-4 py-20 text-center">
        <ShoppingBag className="w-8 h-8 text-gray-400 mx-auto" />
        <h1 className="mt-4 font-display text-2xl font-bold">Sign in to view your bag</h1>
        <p className="mt-2 text-sm text-gray-500">Your bag syncs securely to your Kartx account.</p>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  if (cartLoading) {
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

  const discount = appliedCoupon ? Math.min(appliedCoupon.discountAmount, cartTotal) : 0;
  const finalTotal = Math.max(0, cartTotal - discount);

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <Breadcrumbs items={[{ label: 'Bag' }]} onNavigate={navigate} />
      <h1 className="font-display text-3xl font-bold text-[#1F2937] dark:text-white">Your Bag</h1>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-8 divide-y divide-gray-200 dark:divide-slate-800 border-t border-b border-gray-200 dark:border-slate-800">
          {cartItems.map((item) => (
            <div key={item.productId} className="py-6 flex flex-col sm:flex-row gap-5">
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
                    <p className="text-xs text-gray-500">{item.category}</p>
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

                <div className="flex items-center justify-between">
                  <div className="inline-flex items-center border border-gray-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.productId, item.quantity - 1)}
                      className="p-2 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-3.5 text-sm font-medium tabular-nums">{item.quantity}</span>
                    <button
                      type="button"
                      disabled={item.quantity >= item.stock}
                      onClick={() => updateCartQty(item.productId, item.quantity + 1)}
                      className="p-2 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeCartItem(item.productId)}
                    className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <aside className="lg:col-span-4 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 space-y-5 lg:sticky lg:top-24">
          <h2 className="font-display text-lg font-semibold">Order Summary</h2>

          {/* Smart Coupon Engine */}
          <div className="space-y-2">
            <form onSubmit={handleApplyCoupon} className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="KARTLY10"
                  className="w-full pl-8 pr-3 py-2 text-xs font-mono uppercase bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={applying || !couponInput.trim()}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-lg cursor-pointer"
              >
                Apply
              </button>
            </form>
            {couponError && <p className="text-xs text-red-600">{couponError}</p>}
            {appliedCoupon && (
              <div className="flex items-center justify-between text-xs text-[#16A34A] font-medium">
                <span>Applied {appliedCoupon.code} (-{formatMoney(discount, currency)})</span>
                <button
                  type="button"
                  onClick={() => {
                    setAppliedCoupon(null);
                    setCouponInput('');
                  }}
                  className="text-gray-400 hover:text-red-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => navigate('/coupons')}
              className="text-xs text-[#1E3A8A] dark:text-blue-400 hover:underline cursor-pointer"
            >
              Browse available coupons
            </button>
          </div>

          <div className="space-y-2.5 text-sm pt-2 border-t border-gray-200 dark:border-slate-800">
            <div className="flex justify-between text-gray-600 dark:text-slate-400">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatMoney(cartTotal, currency)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-[#16A34A]">
                <span>Coupon Savings</span>
                <span className="font-mono tabular-nums">-{formatMoney(discount, currency)}</span>
              </div>
            )}
            <div className="flex justify-between text-gray-600 dark:text-slate-400">
              <span>Shipping</span>
              <span>{finalTotal >= 1999 ? 'Free' : 'Free for launch'}</span>
            </div>
          </div>

          <div className="pt-4 border-t border-gray-200 dark:border-slate-800 flex items-center justify-between">
            <span className="font-display font-semibold">Total</span>
            <span className="font-mono text-xl font-semibold text-[#1E3A8A] dark:text-blue-400">
              <AnimatedMoney amountInr={finalTotal} currency={currency} />
            </span>
          </div>

          <button
            type="button"
            onClick={() => navigate('/checkout')}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
          >
            <span>Proceed to Checkout</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </aside>
      </div>
    </div>
  );
}
