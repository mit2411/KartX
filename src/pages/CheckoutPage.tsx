import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Gift, Lock, X, XCircle } from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { geocodeAddressNominatim } from '../components/MapComponents.tsx';
import { useApp } from '../lib/context.tsx';
import { authFetch } from '../lib/firebase.ts';
import { formatMoney } from '../lib/format.ts';
import { loadRazorpayScript } from '../lib/razorpay.ts';
import type { Order, SavedAddress, ShippingAddress } from '../types.ts';

const DELIVERY_SLOTS = [
  'Tomorrow, 9 AM – 1 PM',
  'Tomorrow, 2 PM – 6 PM',
  'In 2 Days, 10 AM – 2 PM',
  'Weekend Express (Sat, 11 AM – 5 PM)',
];

export function CheckoutPage({ onConfirmed }: { onConfirmed: (order: Order) => void }) {
  const {
    cartItems,
    cartTotal,
    profile,
    firebaseUser,
    currency,
    appliedCoupon,
    setAppliedCoupon,
    razorpayConfigured,
    giftWrapFee,
    refreshCart,
    refreshProducts,
    refreshProfile,
    navigate,
    showToast,
  } = useApp();

  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [address, setAddress] = useState<ShippingAddress>({
    fullName: profile?.displayName ?? '',
    phone: profile?.phone ?? '',
    street: profile?.address ?? '',
    city: 'Ahmedabad',
    state: 'Gujarat',
    pincode: '380009',
  });
  const [deliverySlot, setDeliverySlot] = useState(DELIVERY_SLOTS[0]);
  const [giftWrap, setGiftWrap] = useState(false);
  const [giftMessage, setGiftMessage] = useState('');
  const [redeemPoints, setRedeemPoints] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoModal, setDemoModal] = useState<{
    order: Order;
    razorpayOrderId: string;
    amountPaise: number;
  } | null>(null);
  const [demoBusy, setDemoBusy] = useState(false);

  useEffect(() => {
    if (!firebaseUser) return;
    authFetch('/api/addresses')
      .then((r) => r.json())
      .then((d) => {
        const list: SavedAddress[] = d.addresses ?? [];
        setSavedAddresses(list);
        const def = list.find((a) => a.isDefault) ?? list[0];
        if (def) {
          setAddress({
            fullName: def.fullName,
            phone: def.phone,
            street: def.line1,
            city: def.city,
            state: def.state,
            pincode: def.pincode,
            lat: def.lat,
            lng: def.lng,
          });
        }
      })
      .catch(() => {});
  }, [firebaseUser]);

  if (!firebaseUser) {
    return (
      <div className="max-w-[720px] mx-auto px-4 py-20 text-center">
        <Lock className="w-8 h-8 text-gray-400 mx-auto" />
        <h1 className="mt-4 font-display text-2xl font-bold">Sign in to check out</h1>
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

  if (cartItems.length === 0 && !demoModal) {
    return (
      <div className="max-w-[720px] mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold">Your bag is empty</h1>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer"
        >
          Shop Now
        </button>
      </div>
    );
  }

  const discount = appliedCoupon ? Math.min(appliedCoupon.discountAmount, cartTotal) : 0;
  const maxPointsRedeemable = Math.min(profile?.loyaltyPoints ?? 0, Math.floor(cartTotal * 0.25));
  const pointsUsed = redeemPoints ? maxPointsRedeemable : 0;
  const wrapFee = giftWrap ? giftWrapFee : 0;
  const grandTotal = Math.max(1, cartTotal - discount - pointsUsed + wrapFee);

  const updateStatus = async (orderId: number, status: 'failed' | 'cancelled') => {
    await authFetch('/api/payments/status', {
      method: 'POST',
      body: JSON.stringify({ orderId, status }),
    }).catch(() => {});
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      // Ensure local optimistic cart items are synced to the server before order creation
      if (cartItems.length > 0) {
        await Promise.allSettled(
          cartItems.map((item) =>
            authFetch(`/api/cart/${item.productId}`, {
              method: 'PUT',
              body: JSON.stringify({ quantity: item.quantity }),
            }),
          ),
        );
      }

      // Geocode delivery address via Nominatim if coordinates aren't already pinned
      let coords = address.lat && address.lng ? { lat: address.lat, lng: address.lng } : null;
      if (!coords) {
        coords = await geocodeAddressNominatim(
          `${address.street}, ${address.city}, ${address.state} ${address.pincode}, India`,
        );
      }

      const res = await authFetch('/api/payments/create-order', {
        method: 'POST',
        body: JSON.stringify({
          shippingAddress: {
            ...address,
            lat: coords?.lat ?? 23.0396,
            lng: coords?.lng ?? 72.566,
          },
          couponCode: appliedCoupon?.code ?? null,
          giftWrap,
          giftMessage: giftWrap ? giftMessage : null,
          deliverySlot,
          loyaltyPointsToRedeem: pointsUsed,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? 'Could not create payment order.');
        return;
      }

      if (data.mode === 'demo') {
        setDemoModal({
          order: data.order,
          razorpayOrderId: data.razorpayOrder.id,
          amountPaise: data.razorpayOrder.amount,
        });
        return;
      }

      if (!data.keyId || !data.razorpayOrder?.id) {
        setError('Payment configuration returned incomplete Razorpay order data.');
        return;
      }

      const ok = await loadRazorpayScript();
      if (!ok || !window.Razorpay) {
        await updateStatus(data.order.id, 'failed');
        setError('Unable to load Razorpay Checkout script. Check your internet or ad blocker.');
        return;
      }

      let paymentHandled = false;
      const cleanPhone = address.phone.replace(/[^\d+]/g, '');

      const rzp = new window.Razorpay({
        key: data.keyId,
        amount: Number(data.razorpayOrder.amount),
        currency: data.razorpayOrder.currency || 'INR',
        name: 'Kartx',
        description: `Order #${data.order.id}`,
        order_id: data.razorpayOrder.id,
        prefill: {
          name: address.fullName,
          email: profile?.email ?? firebaseUser?.email ?? undefined,
          contact: cleanPhone || undefined,
        },
        theme: { color: '#1E3A8A' },
        handler: async (response) => {
          paymentHandled = true;
          try {
            const vRes = await authFetch('/api/payments/verify', {
              method: 'POST',
              body: JSON.stringify({
                orderId: data.order.id,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              }),
            });
            const vData = await vRes.json().catch(() => ({}));
            if (!vRes.ok) {
              setError(vData.error ?? 'Signature verification failed.');
              return;
            }
            setAppliedCoupon(null);
            await Promise.all([refreshCart(true), refreshProducts(), refreshProfile()]);
            onConfirmed(vData.order);
          } catch (verifyErr) {
            setError(
              verifyErr instanceof Error
                ? verifyErr.message
                : 'Payment completed, but verification failed. Please check Orders.',
            );
          }
        },
        modal: {
          ondismiss: async () => {
            if (paymentHandled) return;
            await updateStatus(data.order.id, 'cancelled');
            showToast('Payment cancelled.', 'info');
          },
        },
      });
      rzp.on('payment.failed', async (fail) => {
        if (paymentHandled) return;
        await updateStatus(data.order.id, 'failed');
        setError(fail.error?.description ?? 'Payment failed. Please retry.');
      });
      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start checkout.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoPay = async () => {
    if (!demoModal) return;
    setDemoBusy(true);
    try {
      const signRes = await authFetch('/api/payments/demo-sign', {
        method: 'POST',
        body: JSON.stringify({ orderId: demoModal.order.id }),
      });
      const signData = await signRes.json().catch(() => ({}));
      if (!signRes.ok) {
        setError(signData.error ?? 'Failed to prepare verification.');
        return;
      }
      const vRes = await authFetch('/api/payments/verify', {
        method: 'POST',
        body: JSON.stringify({
          orderId: demoModal.order.id,
          razorpayOrderId: signData.razorpayOrderId,
          razorpayPaymentId: signData.razorpayPaymentId,
          razorpaySignature: signData.razorpaySignature,
        }),
      });
      const vData = await vRes.json().catch(() => ({}));
      if (!vRes.ok) {
        setError(vData.error ?? 'Verification failed.');
        return;
      }
      setDemoModal(null);
      setAppliedCoupon(null);
      await Promise.all([refreshCart(true), refreshProducts(), refreshProfile()]);
      onConfirmed(vData.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify demo payment.');
    } finally {
      setDemoBusy(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <Breadcrumbs items={[{ label: 'Bag', path: '/cart' }, { label: 'Checkout' }]} onNavigate={navigate} />
      <h1 className="font-display text-3xl font-bold text-[#1F2937] dark:text-white">Checkout</h1>

      {!razorpayConfigured && (
        <p className="mt-4 px-4 py-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs text-[#1E3A8A] dark:text-blue-300">
          Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Settings for live Razorpay payments. Test
          checkout runs full server-side HMAC-SHA256 verification.
        </p>
      )}

      {error && (
        <div className="mt-4 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <form onSubmit={handleSubmit} className="lg:col-span-7 space-y-6">
          {savedAddresses.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-semibold">Use a saved address</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {savedAddresses.map((sa) => (
                  <button
                    key={sa.id}
                    type="button"
                    onClick={() =>
                      setAddress({
                        fullName: sa.fullName,
                        phone: sa.phone,
                        street: sa.line1,
                        city: sa.city,
                        state: sa.state,
                        pincode: sa.pincode,
                        lat: sa.lat,
                        lng: sa.lng,
                      })
                    }
                    className="p-3 text-left rounded-xl border border-gray-200 dark:border-slate-700 hover:border-[#1E3A8A] bg-white dark:bg-slate-900 cursor-pointer"
                  >
                    <p className="text-xs font-semibold text-[#1E3A8A] dark:text-blue-400">{sa.label}</p>
                    <p className="text-xs text-gray-600 dark:text-slate-300 truncate">{sa.line1}, {sa.city}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold">Shipping Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input
                type="text"
                required
                value={address.fullName}
                onChange={(e) => setAddress({ ...address, fullName: e.target.value })}
                placeholder="Full Name"
                className="px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 rounded-lg"
              />
              <input
                type="tel"
                required
                value={address.phone}
                onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                placeholder="Phone (+91...)"
                className="px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 rounded-lg"
              />
            </div>
            <input
              type="text"
              required
              value={address.street}
              onChange={(e) => setAddress({ ...address, street: e.target.value })}
              placeholder="House / Street / Area"
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 rounded-lg"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <input
                type="text"
                required
                value={address.city}
                onChange={(e) => setAddress({ ...address, city: e.target.value })}
                placeholder="City"
                className="px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 rounded-lg"
              />
              <input
                type="text"
                required
                value={address.state}
                onChange={(e) => setAddress({ ...address, state: e.target.value })}
                placeholder="State"
                className="px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 rounded-lg"
              />
              <input
                type="text"
                required
                maxLength={6}
                pattern="\d{6}"
                value={address.pincode}
                onChange={(e) => setAddress({ ...address, pincode: e.target.value.replace(/\D/g, '') })}
                placeholder="PIN Code"
                className="px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 rounded-lg tabular-nums"
              />
            </div>
          </div>

          {/* Delivery Slot Picker */}
          <div className="space-y-2.5">
            <h2 className="font-display text-lg font-semibold">Delivery Slot</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DELIVERY_SLOTS.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setDeliverySlot(slot)}
                  className={`px-3.5 py-2.5 text-xs font-medium rounded-lg border text-left cursor-pointer ${
                    deliverySlot === slot
                      ? 'border-[#1E3A8A] bg-blue-50 dark:bg-blue-950/40 text-[#1E3A8A] dark:text-blue-300'
                      : 'border-gray-200 dark:border-slate-700'
                  }`}
                >
                  {slot}
                </button>
              ))}
            </div>
          </div>

          {/* Gift Wrap Option */}
          <div className="p-4 rounded-xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="inline-flex items-center gap-2 text-sm font-medium">
                <Gift className="w-4 h-4 text-[#F97316]" />
                <span>Add gift wrap &amp; printed card</span>
              </span>
              <span className="flex items-center gap-2 text-xs font-mono">
                +{formatMoney(giftWrapFee, currency)}
                <input
                  type="checkbox"
                  checked={giftWrap}
                  onChange={(e) => setGiftWrap(e.target.checked)}
                  className="accent-[#F97316]"
                />
              </span>
            </label>
            {giftWrap && (
              <textarea
                rows={2}
                value={giftMessage}
                onChange={(e) => setGiftMessage(e.target.value)}
                placeholder="Write your gift note..."
                className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg"
              />
            )}
          </div>

          {/* Loyalty Points Redemption */}
          {maxPointsRedeemable > 0 && (
            <label className="p-4 rounded-xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between cursor-pointer">
              <div>
                <p className="text-sm font-medium">Redeem Loyalty Points</p>
                <p className="text-xs text-gray-500">
                  Available: {profile?.loyaltyPoints ?? 0} pts · Save {formatMoney(maxPointsRedeemable, currency)} on this order
                </p>
              </div>
              <input
                type="checkbox"
                checked={redeemPoints}
                onChange={(e) => setRedeemPoints(e.target.checked)}
                className="accent-[#16A34A]"
              />
            </label>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="kartx-btn-accent w-full inline-flex items-center justify-center gap-2 py-4 px-6 text-sm sm:text-base font-bold"
          >
            <Lock className="w-4 h-4" />
            <span>{submitting ? 'Creating Order...' : `Pay Securely · ${formatMoney(grandTotal, currency)}`}</span>
          </button>
        </form>

        <aside className="lg:col-span-5 kartx-card p-6 space-y-4 lg:sticky lg:top-28">
          <h2 className="font-display text-lg font-semibold">Order Summary</h2>
          <ul className="divide-y divide-gray-100 dark:divide-slate-800">
            {cartItems.map((i) => (
              <li key={i.productId} className="py-2.5 flex justify-between gap-4 text-sm">
                <span className="truncate">{i.name} × {i.quantity}</span>
                <span className="font-mono tabular-nums shrink-0">{formatMoney(i.price * i.quantity, currency)}</span>
              </li>
            ))}
          </ul>
          <div className="pt-3 border-t border-gray-200 dark:border-slate-800 space-y-2 text-sm">
            <div className="flex justify-between text-gray-600 dark:text-slate-400">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatMoney(cartTotal, currency)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-[#16A34A]">
                <span>Coupon ({appliedCoupon?.code})</span>
                <span className="font-mono tabular-nums">-{formatMoney(discount, currency)}</span>
              </div>
            )}
            {pointsUsed > 0 && (
              <div className="flex justify-between text-[#16A34A]">
                <span>Loyalty Points</span>
                <span className="font-mono tabular-nums">-{formatMoney(pointsUsed, currency)}</span>
              </div>
            )}
            {wrapFee > 0 && (
              <div className="flex justify-between text-gray-600 dark:text-slate-400">
                <span>Gift Wrap</span>
                <span className="font-mono tabular-nums">+{formatMoney(wrapFee, currency)}</span>
              </div>
            )}
          </div>
          <div className="pt-4 border-t border-gray-200 dark:border-slate-800 flex justify-between items-center">
            <span className="font-display font-semibold">Payable Total</span>
            <span className="font-mono text-xl font-semibold text-[#1E3A8A] dark:text-blue-400 tabular-nums">
              {formatMoney(grandTotal, currency)}
            </span>
          </div>
          <p className="text-xs text-gray-500">
            Earns ~{Math.max(10, Math.floor(grandTotal / 100) * 2)} Kartx loyalty points on completion.
          </p>
        </aside>
      </div>

      <AnimatePresence>
        {demoModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              className="w-full max-w-md bg-white dark:bg-[#1E293B] border border-[#E5E7EB] dark:border-[#334155] rounded-2xl shadow-2xl overflow-hidden"
            >
              <div className="bg-gradient-to-r from-[#1E3A8A] to-indigo-700 text-white px-6 py-5 flex items-start justify-between">
                <div>
                  <p className="text-xs text-blue-200 font-medium">Razorpay Test Checkout</p>
                  <p className="font-display text-lg font-extrabold tracking-tight">Kartx</p>
                  <p className="font-mono text-sm mt-1 tabular-nums">{formatMoney(demoModal.amountPaise / 100, currency)}</p>
                </div>
                <motion.button
                  whileHover={{ rotate: 90 }}
                  transition={{ duration: 0.18 }}
                  type="button"
                  onClick={async () => {
                    await updateStatus(demoModal.order.id, 'cancelled');
                    setDemoModal(null);
                  }}
                  className="p-1.5 rounded-lg text-blue-200 hover:text-white hover:bg-white/15 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </motion.button>
              </div>
              <div className="p-6 space-y-4">
                <p className="text-xs text-[#6B7280] dark:text-[#94A3B8] leading-relaxed">
                  Reference <span className="font-mono font-semibold text-[#1F2937] dark:text-slate-200">{demoModal.razorpayOrderId}</span>. Uses the
                  exact server-side HMAC-SHA256 verification endpoint.
                </p>
                <button
                  type="button"
                  disabled={demoBusy}
                  onClick={handleDemoPay}
                  className="w-full py-3 text-sm font-bold text-white bg-[#16A34A] hover:bg-green-700 rounded-[10px] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{demoBusy ? 'Verifying...' : 'Pay & Verify Signature'}</span>
                </button>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={demoBusy}
                    onClick={async () => {
                      await updateStatus(demoModal.order.id, 'failed');
                      setDemoModal(null);
                      setError('Payment marked failed.');
                    }}
                    className="py-2.5 text-xs font-semibold text-[#DC2626] border border-red-200 dark:border-red-900/50 rounded-[10px] hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer transition-colors"
                  >
                    Simulate Failure
                  </button>
                  <button
                    type="button"
                    disabled={demoBusy}
                    onClick={async () => {
                      await updateStatus(demoModal.order.id, 'cancelled');
                      setDemoModal(null);
                      showToast('Payment cancelled.', 'info');
                    }}
                    className="kartx-btn-secondary py-2.5 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
