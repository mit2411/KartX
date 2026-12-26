import { useEffect, useState } from 'react';
import { CheckCircle2, FileDown, MapPin } from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { useApp } from '../lib/context.tsx';
import { authFetch } from '../lib/firebase.ts';
import { formatDateTime, formatMoney } from '../lib/format.ts';
import { downloadOrderInvoicePdf } from '../lib/invoice.ts';
import { calculateOrderPricing } from '../lib/pricing.ts';
import type { Order } from '../types.ts';

export function OrderConfirmationPage({
  orderId,
  initialOrder,
}: {
  orderId: number;
  initialOrder?: Order | null;
}) {
  const { currency, navigate } = useApp();
  const [order, setOrder] = useState<Order | null>(initialOrder ?? null);

  useEffect(() => {
    if (order && order.id === orderId) return;
    authFetch(`/api/orders/${orderId}`)
      .then((r) => r.json())
      .then((d) => setOrder(d.order ?? null))
      .catch(() => {});
  }, [orderId, order]);

  if (!order) {
    return (
      <div className="max-w-[720px] mx-auto px-4 py-20 text-center">
        <p className="text-sm text-gray-500">Loading order confirmation...</p>
      </div>
    );
  }

  return (
    <div className="max-w-[760px] mx-auto px-4 sm:px-6 py-10">
      <Breadcrumbs
        items={[{ label: 'Orders', path: '/orders' }, { label: `Order #${order.id}` }]}
        onNavigate={navigate}
      />

      <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10 space-y-6">
        <div className="flex items-start gap-4">
          <CheckCircle2 className="w-9 h-9 text-[#16A34A] shrink-0" />
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1F2937] dark:text-white">
              Order #{order.id} Confirmed
            </h1>
            <p className="mt-1 text-sm text-gray-600 dark:text-slate-300">
              {order.paymentMode === 'upi'
                ? `UPI payment verified (Ref: ${order.razorpayPaymentId ?? 'Verified'}).`
                : 'Payment verified via Razorpay HMAC-SHA256.'}{' '}
              Placed {formatDateTime(order.createdAt)}.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-5 border-y border-gray-200 dark:border-slate-800 text-sm">
          <div>
            <p className="text-xs text-gray-500">Tracking ID</p>
            <p className="font-mono font-semibold text-[#1E3A8A] dark:text-blue-400">
              {order.trackingId}
            </p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Delivery Slot</p>
            <p className="font-medium">{order.deliverySlot ?? 'Standard Delivery'}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Total Paid</p>
            <p className="font-mono font-semibold tabular-nums">
              {formatMoney(order.totalAmount, currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Points Earned</p>
            <p className="font-semibold text-[#16A34A]">+{order.loyaltyPointsEarned} pts</p>
          </div>
        </div>

        <ul className="space-y-2 text-sm">
          {order.items.map((item) => (
            <li key={item.productId} className="flex justify-between">
              <span>{item.name} × {item.quantity}</span>
              <span className="font-mono tabular-nums">{formatMoney(item.price * item.quantity, currency)}</span>
            </li>
          ))}
        </ul>

        {(() => {
          const subtotal = order.subtotalAmount || order.totalAmount;
          const computed = calculateOrderPricing({
            subtotal,
            discountAmount: order.discountAmount,
            loyaltyPointsUsed: order.loyaltyPointsUsed,
            giftWrapFee: order.giftWrapFee,
            items: order.items.map((item) => ({
              productId: item.productId,
              name: item.name,
              category: item.category,
              price: item.price,
              quantity: item.quantity,
            })),
          });
          const deliveryFee = order.deliveryFee ?? computed.deliveryFee;
          const platformFee = order.platformFee ?? computed.platformFee;
          const gstAmount = order.gstAmount ?? computed.gstAmount;
          const cgstAmount = Math.floor(gstAmount / 2);
          const sgstAmount = gstAmount - cgstAmount;
          return (
            <div className="p-4 rounded-xl bg-gray-50 dark:bg-slate-800/60 border border-gray-200 dark:border-slate-700 space-y-2 text-xs sm:text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <p className="font-display font-semibold text-[#1F2937] dark:text-white">
                  GST Tax Invoice Breakdown
                </p>
                {order.shippingAddress?.gstin && (
                  <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-[11px] font-mono text-[#1E3A8A] dark:text-blue-300">
                    Buyer GSTIN: {order.shippingAddress.gstin}
                  </span>
                )}
              </div>
              <div className="flex justify-between text-gray-600 dark:text-slate-300">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatMoney(subtotal, currency)}</span>
              </div>
              {order.discountAmount > 0 && (
                <div className="flex justify-between text-[#16A34A]">
                  <span>Coupon ({order.couponCode ?? 'PROMO'})</span>
                  <span className="font-mono tabular-nums">-{formatMoney(order.discountAmount, currency)}</span>
                </div>
              )}
              {order.loyaltyPointsUsed > 0 && (
                <div className="flex justify-between text-[#16A34A]">
                  <span>Loyalty Points Redeemed</span>
                  <span className="font-mono tabular-nums">-{formatMoney(order.loyaltyPointsUsed, currency)}</span>
                </div>
              )}
              {order.giftWrapFee > 0 && (
                <div className="flex justify-between text-gray-600 dark:text-slate-300">
                  <span>Gift Wrap</span>
                  <span className="font-mono tabular-nums">+{formatMoney(order.giftWrapFee, currency)}</span>
                </div>
              )}
              <div className="flex justify-between text-gray-600 dark:text-slate-300">
                <span>Delivery Fee</span>
                <span className={deliveryFee === 0 ? 'font-semibold text-[#16A34A]' : 'font-mono tabular-nums'}>
                  {deliveryFee === 0 ? 'FREE' : `+${formatMoney(deliveryFee, currency)}`}
                </span>
              </div>
              <div className="flex justify-between text-gray-600 dark:text-slate-300">
                <span>Platform Fee</span>
                <span className="font-mono tabular-nums">+{formatMoney(platformFee, currency)}</span>
              </div>
              <div className="flex justify-between text-gray-600 dark:text-slate-300">
                <span>Total GST ({computed.effectiveGstRate}% avg)</span>
                <span className="font-mono tabular-nums">+{formatMoney(gstAmount, currency)}</span>
              </div>
              <div className="rounded-lg bg-white dark:bg-slate-900/70 border border-gray-200/80 dark:border-slate-700/70 px-2.5 py-1.5 flex justify-between text-[11px] text-gray-500 dark:text-slate-400">
                <span>CGST + SGST Split</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(cgstAmount, currency)} + {formatMoney(sgstAmount, currency)}
                </span>
              </div>
              <div className="pt-2 border-t border-gray-200 dark:border-slate-700 flex justify-between font-bold text-[#1F2937] dark:text-white">
                <span>Total Paid</span>
                <span className="font-mono tabular-nums text-[#1E3A8A] dark:text-blue-400">
                  {formatMoney(order.totalAmount, currency)}
                </span>
              </div>
            </div>
          );
        })()}

        <div className="flex flex-wrap gap-3 pt-2">
          {order.trackingId && (
            <button
              type="button"
              onClick={() => navigate(`/track/${order.trackingId}`)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
            >
              <MapPin className="w-4 h-4" />
              <span>Track Live on Map</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => downloadOrderInvoicePdf(order)}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium border border-gray-300 dark:border-slate-700 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            <span>Download PDF Invoice</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="px-4 py-2.5 text-sm font-medium text-gray-600 dark:text-slate-300 hover:text-[#1E3A8A] cursor-pointer"
          >
            Continue Shopping
          </button>
        </div>
      </div>
    </div>
  );
}
