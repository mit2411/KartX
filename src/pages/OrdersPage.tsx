import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, FileDown, MapPin, Package, RefreshCw, XCircle } from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { ProductMedia } from '../components/ProductMedia.tsx';
import { useApp } from '../lib/context.tsx';
import { authFetch } from '../lib/firebase.ts';
import { formatDateTime, formatMoney } from '../lib/format.ts';
import { downloadOrderInvoicePdf } from '../lib/invoice.ts';
import type { Order } from '../types.ts';

function PaymentStatusText({ status }: { status: string }) {
  if (status === 'paid') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A34A]">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>Paid</span>
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600">
        <XCircle className="w-3.5 h-3.5" />
        <span>Failed</span>
      </span>
    );
  }
  if (status === 'cancelled') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-gray-500">
        <XCircle className="w-3.5 h-3.5" />
        <span>Cancelled</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600">
      <Clock className="w-3.5 h-3.5" />
      <span>Pending</span>
    </span>
  );
}

export function OrdersPage() {
  const { firebaseUser, currency, navigate, refreshCart, showToast } = useApp();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [reorderingId, setReorderingId] = useState<number | null>(null);

  const loadOrders = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const res = await authFetch('/api/orders');
      const data = await res.json();
      setOrders(data.orders ?? []);
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleReorder = async (orderId: number) => {
    setReorderingId(orderId);
    try {
      const res = await authFetch(`/api/orders/${orderId}/reorder`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        await refreshCart();
        showToast(
          data.skipped?.length
            ? `Added available items to bag (${data.skipped.length} out of stock).`
            : 'Order items added to your bag!',
          'success',
        );
        navigate('/cart');
      } else {
        showToast(data.error ?? 'Could not reorder.', 'error');
      }
    } finally {
      setReorderingId(null);
    }
  };

  if (!firebaseUser) {
    return (
      <div className="max-w-[720px] mx-auto px-4 py-20 text-center">
        <Package className="w-8 h-8 text-gray-400 mx-auto" />
        <h1 className="mt-4 font-display text-2xl font-bold">Sign in to view your orders</h1>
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

  return (
    <div className="max-w-[1000px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <Breadcrumbs items={[{ label: 'My Orders' }]} onNavigate={navigate} />
      <h1 className="font-display text-3xl font-bold text-[#1F2937] dark:text-white">My Orders</h1>
      <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
        Track deliveries live, download PDF invoices, or reorder in one click.
      </p>

      {loading ? (
        <div className="mt-8 space-y-4 animate-pulse">
          {[1, 2].map((n) => <div key={n} className="h-44 rounded-2xl bg-gray-200 dark:bg-slate-800" />)}
        </div>
      ) : orders.length === 0 ? (
        <div className="mt-10 py-16 text-center rounded-2xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <Package className="w-8 h-8 text-gray-400 mx-auto" />
          <p className="mt-3 font-display text-lg font-semibold">No orders yet</p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="mt-5 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer"
          >
            Start Shopping
          </button>
        </div>
      ) : (
        <div className="mt-8 space-y-6">
          {orders.map((order) => (
            <article
              key={order.id}
              className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-200 dark:border-slate-800">
                <div>
                  <p className="font-display text-base font-bold tabular-nums">
                    Order #{order.id}
                    <span className="mx-2 text-gray-300">·</span>
                    <span className="font-normal text-sm text-[#1E3A8A] dark:text-blue-400">
                      {order.deliveryStatus}
                    </span>
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5 tabular-nums">
                    {formatDateTime(order.createdAt)}
                    {order.trackingId && (
                      <>
                        <span className="mx-1.5">·</span>
                        <span className="font-mono">{order.trackingId}</span>
                      </>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <PaymentStatusText status={order.paymentStatus} />
                  <span className="font-mono text-base font-semibold tabular-nums">
                    {formatMoney(order.totalAmount, currency)}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                {order.items.map((item) => (
                  <div key={`${order.id}-${item.productId}`} className="flex items-center justify-between gap-3 text-sm">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-14 aspect-[4/3] rounded-lg overflow-hidden bg-[#EFF1F3] shrink-0">
                        <ProductMedia imageUrl={item.imageUrl} alt={item.name} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium truncate">{item.name}</p>
                        <p className="text-xs text-gray-500 tabular-nums">Qty {item.quantity}</p>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums shrink-0">
                      {formatMoney(item.price * item.quantity, currency)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-4 border-t border-gray-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {order.trackingId && (
                    <button
                      type="button"
                      onClick={() => navigate(`/track/${order.trackingId}`)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg hover:bg-[#1E40AF] cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Track Live</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={reorderingId === order.id}
                    onClick={() => handleReorder(order.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-gray-300 dark:border-slate-700 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{reorderingId === order.id ? 'Adding...' : 'Order Again'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadOrderInvoicePdf(order)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-gray-300 dark:border-slate-700 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>Invoice PDF</span>
                  </button>
                </div>
                {order.deliverySlot && (
                  <span className="text-xs text-gray-500">Slot: {order.deliverySlot}</span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
