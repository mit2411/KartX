import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Gift,
  Lock,
  QrCode,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import QRCode from 'qrcode';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { geocodeAddressNominatim } from '../components/MapComponents.tsx';
import { useApp } from '../lib/context.tsx';
import { authFetch } from '../lib/firebase.ts';
import { formatMoney } from '../lib/format.ts';
import {
  FREE_DELIVERY_THRESHOLD,
  GIFT_NOTE_TEMPLATES,
  calculateOrderPricing,
  getProductGstInfo,
} from '../lib/pricing.ts';
import { loadRazorpayScript } from '../lib/razorpay.ts';
import type { Order, SavedAddress, ShippingAddress } from '../types.ts';

const STORE_UPI_ID = 'mitpatel24112007@okhdfcbank';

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
    clearCart,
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
    gstin: '',
  });
  const [deliverySlot, setDeliverySlot] = useState(DELIVERY_SLOTS[0]);
  const [giftWrap, setGiftWrap] = useState(false);
  const [giftMessage, setGiftMessage] = useState('');
  const [redeemPoints, setRedeemPoints] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'razorpay' | 'upi'>('razorpay');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoModal, setDemoModal] = useState<{
    order: Order;
    razorpayOrderId: string;
    amountPaise: number;
  } | null>(null);
  const [demoBusy, setDemoBusy] = useState(false);

  const [upiModal, setUpiModal] = useState<{
    order: Order;
    upiId: string;
    payeeName: string;
    orderRef: string;
    amount: number;
    upiUri: string;
    qrDataUrl: string;
  } | null>(null);
  const [upiUtr, setUpiUtr] = useState('');
  const [upiConfirmedPaid, setUpiConfirmedPaid] = useState(false);
  const [upiVerifying, setUpiVerifying] = useState(false);
  const [upiError, setUpiError] = useState<string | null>(null);
  const [upiCopied, setUpiCopied] = useState(false);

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

  if (cartItems.length === 0 && !demoModal && !upiModal) {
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
  const pricing = calculateOrderPricing({
    subtotal: cartTotal,
    discountAmount: discount,
    loyaltyPointsUsed: pointsUsed,
    giftWrapFee: wrapFee,
    items: cartItems.map((i) => ({
      productId: i.productId,
      name: i.name,
      category: i.category,
      price: i.price,
      quantity: i.quantity,
    })),
  });
  const grandTotal = pricing.totalAmount;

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

      const shippingPayload = {
        ...address,
        gstin: address.gstin?.trim().toUpperCase() || null,
        lat: coords?.lat ?? 23.0396,
        lng: coords?.lng ?? 72.566,
      };

      if (paymentMethod === 'upi') {
        const upiRes = await authFetch('/api/payments/upi/create-order', {
          method: 'POST',
          body: JSON.stringify({
            paymentMethod: 'upi',
            shippingAddress: shippingPayload,
            couponCode: appliedCoupon?.code ?? null,
            discountAmount: discount,
            giftWrap,
            giftMessage: giftWrap ? giftMessage : null,
            deliverySlot,
            loyaltyPointsToRedeem: pointsUsed,
            items: cartItems.map((i) => ({
              productId: i.productId,
              name: i.name,
              price: i.price,
              quantity: i.quantity,
              category: i.category,
              imageUrl: i.imageUrl,
            })),
          }),
        });
        const upiData = await upiRes.json().catch(() => ({}));
        if (!upiRes.ok) {
          setError(upiData.error ?? 'Could not create UPI payment QR.');
          return;
        }
        const upiUri: string =
          upiData.upiUri ||
          `upi://pay?pa=${encodeURIComponent(STORE_UPI_ID)}&pn=Kartx&am=${grandTotal.toFixed(2)}&cu=INR`;
        const qrDataUrl = await QRCode.toDataURL(upiUri, {
          width: 260,
          margin: 2,
          color: { dark: '#0F172A', light: '#FFFFFF' },
          errorCorrectionLevel: 'M',
        });
        setUpiUtr('');
        setUpiConfirmedPaid(false);
        setUpiError(null);
        setUpiModal({
          order: upiData.order,
          upiId: upiData.upiId || STORE_UPI_ID,
          payeeName: upiData.payeeName || 'Kartx',
          orderRef: upiData.orderRef || upiData.order?.razorpayOrderId || `KRTUPI${upiData.order?.id}`,
          amount: Number(upiData.amount ?? grandTotal),
          upiUri,
          qrDataUrl,
        });
        return;
      }

      const res = await authFetch('/api/payments/create-order', {
        method: 'POST',
        body: JSON.stringify({
          shippingAddress: shippingPayload,
          couponCode: appliedCoupon?.code ?? null,
          discountAmount: discount,
          giftWrap,
          giftMessage: giftWrap ? giftMessage : null,
          deliverySlot,
          loyaltyPointsToRedeem: pointsUsed,
          items: cartItems.map((i) => ({
            productId: i.productId,
            name: i.name,
            price: i.price,
            quantity: i.quantity,
            category: i.category,
            imageUrl: i.imageUrl,
          })),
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
                order: data.order,
              }),
            });
            const vData = await vRes.json().catch(() => ({}));
            if (!vRes.ok) {
              setError(vData.error ?? 'Signature verification failed.');
              return;
            }
            setAppliedCoupon(null);
            clearCart();
            await Promise.allSettled([refreshCart(true), refreshProducts(), refreshProfile()]);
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
      clearCart();
      await Promise.all([refreshCart(true), refreshProducts(), refreshProfile()]);
      onConfirmed(vData.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify demo payment.');
    } finally {
      setDemoBusy(false);
    }
  };

  const handleUpiCopy = async () => {
    const id = upiModal?.upiId || STORE_UPI_ID;
    try {
      await navigator.clipboard.writeText(id);
      setUpiCopied(true);
      showToast('UPI ID copied!', 'success');
      setTimeout(() => setUpiCopied(false), 1800);
    } catch {
      showToast(id, 'info');
    }
  };

  const handleUpiVerify = async (e: FormEvent) => {
    e.preventDefault();
    if (!upiModal) return;
    const cleanedUtr = upiUtr.replace(/[\s-]/g, '').trim();
    if (!/^\d{12}$/.test(cleanedUtr)) {
      setUpiError('Please enter your exact 12-digit UPI UTR / Reference number.');
      return;
    }
    if (!upiConfirmedPaid) {
      setUpiError('Please confirm that you have completed the payment.');
      return;
    }
    setUpiError(null);
    setUpiVerifying(true);
    try {
      const res = await authFetch('/api/payments/upi/verify', {
        method: 'POST',
        body: JSON.stringify({
          paymentMethod: 'upi',
          orderId: upiModal.order.id,
          utr: cleanedUtr,
          order: upiModal.order,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setUpiError(data.error ?? 'Unable to verify UPI payment.');
        return;
      }
      setUpiModal(null);
      setAppliedCoupon(null);
      clearCart();
      await Promise.allSettled([refreshCart(true), refreshProducts(), refreshProfile()]);
      showToast('UPI payment verified! Order confirmed.', 'success');
      onConfirmed(data.order);
    } catch (err) {
      setUpiError(err instanceof Error ? err.message : 'Unable to verify UPI payment.');
    } finally {
      setUpiVerifying(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <Breadcrumbs items={[{ label: 'Bag', path: '/cart' }, { label: 'Checkout' }]} onNavigate={navigate} />
      <h1 className="font-display text-3xl font-bold text-[#1F2937] dark:text-white">Checkout</h1>

      {paymentMethod === 'razorpay' && !razorpayConfigured && (
        <p className="mt-4 px-4 py-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs text-[#1E3A8A] dark:text-blue-300">
          Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Settings for live Razorpay payments, or
          switch to UPI QR Scanner ({STORE_UPI_ID}) for instant verified checkout.
        </p>
      )}

      {error && (
        <div className="mt-4 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <XCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          {paymentMethod === 'razorpay' && (
            <button
              type="button"
              onClick={() => {
                setPaymentMethod('upi');
                setError(null);
              }}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#1E3A8A] text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              Switch to UPI QR
            </button>
          )}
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
            <div>
              <input
                type="text"
                maxLength={15}
                value={address.gstin ?? ''}
                onChange={(e) =>
                  setAddress({ ...address, gstin: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15) })
                }
                placeholder="Buyer GSTIN (optional, 15 chars for B2B Tax Invoice)"
                className="w-full px-3.5 py-2 text-xs font-mono uppercase bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg"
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
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {GIFT_NOTE_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => setGiftMessage(tpl.text)}
                      className="px-2.5 py-1 rounded-md text-[11px] font-semibold border border-orange-200 dark:border-orange-900/50 bg-orange-50 dark:bg-orange-950/30 text-orange-800 dark:text-orange-200 hover:bg-orange-100 cursor-pointer"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  value={giftMessage}
                  onChange={(e) => setGiftMessage(e.target.value)}
                  placeholder="Write your gift note or pick a template above..."
                  className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg"
                />
              </div>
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

          {/* Payment Method Selector */}
          <div className="space-y-2.5">
            <h2 className="font-display text-lg font-semibold">Payment Method</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setPaymentMethod('razorpay');
                  setError(null);
                }}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  paymentMethod === 'razorpay'
                    ? 'border-[#1E3A8A] bg-blue-50 dark:bg-blue-950/40'
                    : 'border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm text-[#1F2937] dark:text-white">
                  <CreditCard className="w-4 h-4 text-[#1E3A8A] dark:text-blue-400" />
                  <span>Razorpay Gateway</span>
                </div>
                <p className="mt-1 text-xs text-gray-600 dark:text-slate-300">
                  Cards, Netbanking &amp; UPI
                </p>
                <p className="mt-0.5 text-[11px] text-[#16A34A] font-medium">
                  {razorpayConfigured ? 'Gateway configured' : 'Requires gateway keys'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPaymentMethod('upi');
                  setError(null);
                }}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  paymentMethod === 'upi'
                    ? 'border-[#1E3A8A] bg-blue-50 dark:bg-blue-950/40'
                    : 'border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm text-[#1F2937] dark:text-white">
                  <QrCode className="w-4 h-4 text-[#1E3A8A] dark:text-blue-400" />
                  <span>UPI QR Scanner</span>
                </div>
                <p className="mt-1 text-xs font-mono text-gray-600 dark:text-slate-300 truncate">
                  {STORE_UPI_ID}
                </p>
                <p className="mt-0.5 text-[11px] text-gray-500">
                  GPay · PhonePe · Paytm · UTR Verified
                </p>
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="kartx-btn-accent w-full inline-flex items-center justify-center gap-2 py-4 px-6 text-sm sm:text-base font-bold whitespace-nowrap"
          >
            {paymentMethod === 'upi' ? <QrCode className="w-4 h-4 shrink-0" /> : <Lock className="w-4 h-4 shrink-0" />}
            <span>
              {submitting
                ? paymentMethod === 'upi'
                  ? 'Generating UPI QR...'
                  : 'Creating Order...'
                : paymentMethod === 'upi'
                  ? `Pay via UPI QR · ${formatMoney(grandTotal, currency)}`
                  : `Pay Securely · ${formatMoney(grandTotal, currency)}`}
            </span>
          </button>
          <p className="flex items-center justify-center gap-1.5 text-xs text-gray-500 dark:text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
            <span>256-bit SSL encrypted · Verified Razorpay &amp; UPI settlement</span>
          </p>
        </form>

        <aside className="lg:col-span-5 kartx-card p-6 space-y-4 lg:sticky lg:top-28">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold">GST Tax Summary</h2>
            <span className="text-[11px] font-semibold text-[#16A34A]">
              {pricing.freeDeliveryUnlocked ? 'FREE Delivery' : `₹${FREE_DELIVERY_THRESHOLD}+ for FREE`}
            </span>
          </div>
          {!pricing.freeDeliveryUnlocked && pricing.amountNeededForFreeDelivery > 0 && (
            <div className="px-3 py-2 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 text-[11px] font-medium text-[#1E3A8A] dark:text-blue-200">
              Add {formatMoney(pricing.amountNeededForFreeDelivery, currency)} more in bag to waive the {formatMoney(99, currency)} delivery fee.
            </div>
          )}
          <ul className="divide-y divide-gray-100 dark:divide-slate-800">
            {cartItems.map((i) => {
              const gstInfo = getProductGstInfo(i.category, i.price, i.name);
              const detail = pricing.itemGstDetails.find((d) => d.productId === i.productId);
              return (
                <li key={i.productId} className="py-2.5 flex justify-between gap-4 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[#1F2937] dark:text-slate-100">{i.name} × {i.quantity}</p>
                    <p className="text-[11px] text-gray-500 dark:text-slate-400">
                      GST {gstInfo.rate}% · HSN {gstInfo.hsn}
                      {detail ? ` · Tax ${formatMoney(detail.gstAmount, currency)}` : ''}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums shrink-0">{formatMoney(i.price * i.quantity, currency)}</span>
                </li>
              );
            })}
          </ul>
          <div className="pt-3 border-t border-gray-200 dark:border-slate-800 space-y-2 text-sm">
            <div className="flex justify-between text-gray-600 dark:text-slate-400">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatMoney(pricing.subtotal, currency)}</span>
            </div>
            {pricing.discountAmount > 0 && (
              <div className="flex justify-between text-[#16A34A]">
                <span>Coupon ({appliedCoupon?.code})</span>
                <span className="font-mono tabular-nums">-{formatMoney(pricing.discountAmount, currency)}</span>
              </div>
            )}
            {pricing.loyaltyPointsUsed > 0 && (
              <div className="flex justify-between text-[#16A34A]">
                <span>Loyalty Points</span>
                <span className="font-mono tabular-nums">-{formatMoney(pricing.loyaltyPointsUsed, currency)}</span>
              </div>
            )}
            {pricing.giftWrapFee > 0 && (
              <div className="flex justify-between text-gray-600 dark:text-slate-400">
                <span>Gift Wrap</span>
                <span className="font-mono tabular-nums">+{formatMoney(pricing.giftWrapFee, currency)}</span>
              </div>
            )}
            <div className="flex justify-between text-gray-600 dark:text-slate-400">
              <span>Delivery Fee</span>
              {pricing.freeDeliveryUnlocked ? (
                <span className="text-[#16A34A] font-semibold">
                  FREE <span className="line-through text-[11px] text-gray-400 font-normal">{formatMoney(99, currency)}</span>
                </span>
              ) : (
                <span className="font-mono tabular-nums">+{formatMoney(pricing.deliveryFee, currency)}</span>
              )}
            </div>
            <div className="flex justify-between text-gray-600 dark:text-slate-400">
              <span>Platform Fee</span>
              <span className="font-mono tabular-nums">+{formatMoney(pricing.platformFee, currency)}</span>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-gray-600 dark:text-slate-400">
                <span>Total GST ({pricing.effectiveGstRate}% avg)</span>
                <span className="font-mono tabular-nums">+{formatMoney(pricing.gstAmount, currency)}</span>
              </div>
              {pricing.slabSummaries.length > 0 && (
                <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 px-2.5 py-2 space-y-0.5 text-[11px] text-gray-500 dark:text-slate-400">
                  {pricing.slabSummaries.map((slab) => (
                    <div key={slab.rate} className="flex justify-between">
                      <span>{slab.rate}% Slab (Taxable {formatMoney(slab.taxableAmount, currency)})</span>
                      <span className="font-mono tabular-nums">{formatMoney(slab.gstAmount, currency)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between">
                    <span>CGST ({formatMoney(pricing.cgstAmount, currency)}) + SGST ({formatMoney(pricing.sgstAmount, currency)})</span>
                    <span className="font-mono tabular-nums">{formatMoney(pricing.gstAmount, currency)}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
          {pricing.totalSavings > 0 && (
            <div className="px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-xs font-semibold text-[#16A34A]">
              Total savings on this order: {formatMoney(pricing.totalSavings, currency)}
            </div>
          )}
          <div className="pt-4 border-t border-gray-200 dark:border-slate-800 flex justify-between items-center">
            <div>
              <span className="font-display font-semibold">Payable Total</span>
              <p className="text-[11px] text-gray-500">Incl. delivery, platform fee &amp; per-product GST</p>
            </div>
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
                  aria-label="Close payment modal"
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
      <AnimatePresence>
        {upiModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              className="w-full max-w-md my-auto bg-white dark:bg-[#1E293B] border border-[#E5E7EB] dark:border-[#334155] rounded-2xl shadow-2xl overflow-hidden"
            >
              <div className="bg-gradient-to-r from-[#1E3A8A] to-indigo-700 text-white px-6 py-4 flex items-start justify-between">
                <div>
                  <p className="text-xs text-blue-200 font-medium">Scan &amp; Pay via UPI</p>
                  <p className="font-display text-lg font-extrabold tracking-tight">
                    {upiModal.payeeName}
                  </p>
                  <p className="font-mono text-base font-bold mt-0.5 tabular-nums">
                    {formatMoney(upiModal.amount, currency)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await updateStatus(upiModal.order.id, 'cancelled');
                    setUpiModal(null);
                  }}
                  className="p-1.5 rounded-lg text-blue-200 hover:text-white hover:bg-white/15 cursor-pointer"
                  aria-label="Close UPI payment modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 sm:p-6 space-y-4">
                <div className="flex flex-col items-center">
                  <div className="p-3 bg-white rounded-2xl border border-gray-200 shadow-sm">
                    <img
                      src={upiModal.qrDataUrl}
                      alt={`UPI QR Code for ${upiModal.upiId}`}
                      className="w-52 h-52 sm:w-56 sm:h-56 block"
                    />
                  </div>
                  <p className="mt-2.5 text-xs text-gray-500 dark:text-slate-400 text-center">
                    Scan with Google Pay, PhonePe, Paytm, BHIM or HDFC App
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700">
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                      UPI ID
                    </p>
                    <p className="text-xs sm:text-sm font-mono font-semibold text-[#1F2937] dark:text-white truncate">
                      {upiModal.upiId}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleUpiCopy}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:bg-gray-100 dark:hover:bg-slate-700 cursor-pointer shrink-0"
                  >
                    {upiCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                <a
                  href={upiModal.upiUri}
                  className="w-full py-2.5 text-xs font-semibold text-[#1E3A8A] dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg inline-flex items-center justify-center gap-2 hover:bg-blue-100 dark:hover:bg-blue-950/60"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open UPI App on Mobile</span>
                </a>

                <form onSubmit={handleUpiVerify} className="pt-2 border-t border-gray-200 dark:border-slate-700 space-y-3">
                  <div>
                    <label
                      htmlFor="upi-utr-input"
                      className="block text-xs font-semibold text-[#1F2937] dark:text-slate-200 mb-1"
                    >
                      Enter 12-Digit UPI UTR / Transaction Ref No.
                    </label>
                    <input
                      id="upi-utr-input"
                      type="text"
                      inputMode="numeric"
                      maxLength={14}
                      required
                      value={upiUtr}
                      onChange={(e) => setUpiUtr(e.target.value.replace(/[^\d]/g, '').slice(0, 12))}
                      placeholder="e.g. 435912345678"
                      className="w-full px-3.5 py-2.5 text-sm font-mono tracking-wider bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-600 rounded-lg tabular-nums"
                    />
                    <p className="mt-1 text-[11px] text-gray-500">
                      Order Ref: <span className="font-mono">{upiModal.orderRef}</span> · Found in your UPI app payment receipt
                    </p>
                  </div>

                  <label className="flex items-start gap-2 text-xs text-gray-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={upiConfirmedPaid}
                      onChange={(e) => setUpiConfirmedPaid(e.target.checked)}
                      className="mt-0.5 accent-[#16A34A]"
                    />
                    <span>
                      I have paid <strong>{formatMoney(upiModal.amount, currency)}</strong> to{' '}
                      <span className="font-mono">{upiModal.upiId}</span>.
                    </span>
                  </label>

                  {upiError && (
                    <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                      <XCircle className="w-4 h-4 shrink-0" />
                      <span>{upiError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={upiVerifying}
                    className="w-full py-3 text-sm font-bold text-white bg-[#16A34A] hover:bg-green-700 rounded-[10px] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{upiVerifying ? 'Verifying UTR...' : 'Verify Payment & Confirm Order'}</span>
                  </button>
                </form>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
