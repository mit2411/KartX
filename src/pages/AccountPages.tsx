import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Bell, Copy, Heart, MapPin, Star, Tag, Trash2 } from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { AddressPinMap, geocodeAddressNominatim } from '../components/MapComponents.tsx';
import { ProductMedia } from '../components/ProductMedia.tsx';
import { useApp } from '../lib/context.tsx';
import { authFetch } from '../lib/firebase.ts';
import { formatDateTime, formatMoney, formatShortDate } from '../lib/format.ts';
import type { Coupon, Review, SavedAddress } from '../types.ts';

export function WishlistPage() {
  const { wishlist, firebaseUser, currency, allProducts, navigate, addToCart, toggleWishlist } =
    useApp();

  if (!firebaseUser) {
    return (
      <div className="max-w-[720px] mx-auto px-4 py-20 text-center">
        <Heart className="w-8 h-8 text-gray-400 mx-auto" />
        <h1 className="mt-4 font-display text-2xl font-bold">Sign in to view your wishlist</h1>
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
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <Breadcrumbs items={[{ label: 'Wishlist' }]} onNavigate={navigate} />
      <h1 className="font-display text-3xl font-bold">Wishlist</h1>
      <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
        Automatic price drop alerts notify you whenever a saved item drops below your saved price.
      </p>

      {wishlist.length === 0 ? (
        <div className="mt-10 py-16 text-center rounded-2xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <Heart className="w-8 h-8 text-gray-400 mx-auto" />
          <p className="mt-3 font-display text-lg font-semibold">No saved items yet</p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="mt-5 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer"
          >
            Browse Products
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {wishlist.map((item) => {
            const dropped = item.price < item.savedPrice;
            const prod = allProducts.find((p) => p.id === item.productId);
            return (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-4 space-y-3"
              >
                <button
                  type="button"
                  onClick={() => navigate(`/product/${item.productId}`)}
                  className="block w-full aspect-[4/3] rounded-xl overflow-hidden bg-[#EFF1F3] cursor-pointer"
                >
                  <ProductMedia imageUrl={item.imageUrl} alt={item.name} />
                </button>
                <div>
                  <p className="text-xs text-gray-500">{item.category}</p>
                  <p className="font-display font-semibold">{item.name}</p>
                  <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                    <span className="font-mono font-semibold">{formatMoney(item.price, currency)}</span>
                    {dropped && (
                      <span className="text-xs font-semibold text-[#16A34A]">
                        Price dropped from {formatMoney(item.savedPrice, currency)}!
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={item.stock <= 0 || !prod}
                    onClick={() => prod && addToCart(prod, 1)}
                    className="flex-1 py-2 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg disabled:bg-gray-300 cursor-pointer"
                  >
                    {item.stock > 0 ? 'Add to Bag' : 'Out of Stock'}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleWishlist(item.productId)}
                    className="px-3 py-2 text-xs border border-gray-300 dark:border-slate-700 rounded-lg hover:text-red-600 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function AddressesPage() {
  const { firebaseUser, profile, navigate, showToast } = useApp();
  const [list, setList] = useState<SavedAddress[]>([]);
  const [form, setForm] = useState({
    label: 'Home',
    fullName: profile?.displayName ?? '',
    line1: '',
    city: 'Ahmedabad',
    state: 'Gujarat',
    pincode: '380009',
    phone: profile?.phone ?? '',
    lat: 23.0338,
    lng: 72.585,
    isDefault: true,
  });

  const load = useCallback(async () => {
    if (!firebaseUser) return;
    const res = await authFetch('/api/addresses');
    if (res.ok) {
      const d = await res.json();
      setList(d.addresses ?? []);
    }
  }, [firebaseUser]);

  useEffect(() => {
    load();
  }, [load]);

  const handleLocate = async () => {
    const coords = await geocodeAddressNominatim(`${form.line1}, ${form.city}, ${form.state} ${form.pincode}, India`);
    if (coords) {
      setForm((f) => ({ ...f, lat: coords.lat, lng: coords.lng }));
      showToast('Map pin updated from address!', 'success');
    } else {
      showToast('Could not locate exact address. Click the map directly to pin.', 'info');
    }
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/addresses', {
      method: 'POST',
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error ?? 'Could not save address.', 'error');
      return;
    }
    showToast('Address saved with map pin!', 'success');
    setForm((f) => ({ ...f, line1: '' }));
    load();
  };

  const handleDelete = async (id: number) => {
    await authFetch(`/api/addresses/${id}`, { method: 'DELETE' });
    setList((prev) => prev.filter((a) => a.id !== id));
    showToast('Address deleted', 'info');
  };

  if (!firebaseUser) {
    return (
      <div className="max-w-[720px] mx-auto px-4 py-20 text-center">
        <MapPin className="w-8 h-8 text-gray-400 mx-auto" />
        <h1 className="mt-4 font-display text-2xl font-bold">Sign in to manage addresses</h1>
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
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <Breadcrumbs items={[{ label: 'Saved Addresses' }]} onNavigate={navigate} />
      <h1 className="font-display text-3xl font-bold">Saved Addresses</h1>
      <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
        Pin your exact delivery spot on OpenStreetMap for accurate live courier routing.
      </p>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form onSubmit={handleAdd} className="lg:col-span-6 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold">Add Address</h2>
          <div className="grid grid-cols-2 gap-3">
            <input required value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="Label (Home / Office)" className="px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg" />
            <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="Full Name" className="px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg" />
          </div>
          <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Phone (+919876543210)" className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg" />
          <input required value={form.line1} onChange={(e) => setForm({ ...form, line1: e.target.value })} placeholder="Street Address / Flat" className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg" />
          <div className="grid grid-cols-3 gap-3">
            <input required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="City" className="px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg" />
            <input required value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} placeholder="State" className="px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg" />
            <input required maxLength={6} value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value.replace(/\D/g, '') })} placeholder="PIN" className="px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg tabular-nums" />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-gray-500">Pin location on map (drag or click)</span>
              <button type="button" onClick={handleLocate} className="text-[#1E3A8A] dark:text-blue-400 font-medium hover:underline cursor-pointer">
                Auto-locate
              </button>
            </div>
            <AddressPinMap
              lat={form.lat}
              lng={form.lng}
              onChange={(lat, lng) => setForm((f) => ({ ...f, lat, lng }))}
            />
            <p className="text-[11px] font-mono text-gray-500">
              Lat {form.lat.toFixed(5)}, Lng {form.lng.toFixed(5)}
            </p>
          </div>
          <button type="submit" className="w-full py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer">
            Save Address
          </button>
        </form>

        <div className="lg:col-span-6 space-y-4">
          {list.length === 0 ? (
            <p className="text-sm text-gray-500">No saved addresses yet.</p>
          ) : (
            list.map((a) => (
              <div key={a.id} className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 flex items-start justify-between gap-4">
                <div className="space-y-1 text-sm">
                  <p className="font-display font-semibold text-[#1E3A8A] dark:text-blue-400">
                    {a.label} {a.isDefault ? '· Default' : ''}
                  </p>
                  <p className="font-medium">{a.fullName}</p>
                  <p className="text-gray-600 dark:text-slate-300">{a.line1}, {a.city}, {a.state} {a.pincode}</p>
                  <p className="text-xs text-gray-500">{a.phone}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(a.id)}
                  className="p-2 text-gray-400 hover:text-red-600 cursor-pointer"
                  aria-label="Delete address"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function NotificationsPage() {
  const {
    notifications,
    firebaseUser,
    navigate,
    markNotificationRead,
    markAllNotificationsRead,
    showToast,
  } = useApp();
  const [pushBusy, setPushBusy] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(
    () => typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted',
  );

  const enableBrowserPush = async () => {
    if (!('Notification' in window)) {
      showToast('Browser notifications are not supported on this device.', 'info');
      return;
    }
    setPushBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        showToast('Notification permission denied.', 'info');
        return;
      }
      let endpoint = `browser://kartx-web/${firebaseUser?.uid ?? 'guest'}`;
      let p256dh: string | undefined;
      let authKey: string | undefined;
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        const existingSub = await reg?.pushManager?.getSubscription().catch(() => null);
        if (existingSub) {
          const json = existingSub.toJSON();
          endpoint = json.endpoint ?? endpoint;
          p256dh = json.keys?.p256dh;
          authKey = json.keys?.auth;
        }
      }
      await authFetch('/api/push/subscribe', {
        method: 'POST',
        body: JSON.stringify({
          endpoint,
          p256dh,
          auth: authKey,
          userAgent: navigator.userAgent.slice(0, 200),
        }),
      });
      setPushEnabled(true);
      showToast('Browser alerts enabled!', 'success');
    } catch {
      showToast('Unable to enable push notifications.', 'error');
    } finally {
      setPushBusy(false);
    }
  };

  if (!firebaseUser) {
    return (
      <div className="max-w-[720px] mx-auto px-4 py-20 text-center">
        <Bell className="w-8 h-8 text-gray-400 mx-auto" />
        <h1 className="mt-4 font-display text-2xl font-bold">Sign in to view notifications</h1>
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
    <div className="max-w-[820px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <Breadcrumbs items={[{ label: 'Notifications' }]} onNavigate={navigate} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">Notifications</h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
            Real-time order updates, price drops, stock alerts, and referral bonuses.
          </p>
        </div>
        <div className="flex items-center gap-4">
          <button
            type="button"
            disabled={pushBusy || pushEnabled}
            onClick={enableBrowserPush}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-gray-300 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            {pushEnabled ? 'Push Alerts On' : pushBusy ? 'Enabling…' : 'Enable Push Alerts'}
          </button>
          {notifications.length > 0 && (
            <button
              type="button"
              onClick={markAllNotificationsRead}
              className="text-xs font-semibold text-[#1E3A8A] dark:text-blue-400 hover:underline cursor-pointer"
            >
              Mark all as read
            </button>
          )}
        </div>
      </div>

      <div className="mt-8 space-y-3">
        {notifications.length === 0 ? (
          <p className="text-sm text-gray-500">You are all caught up.</p>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              onClick={() => {
                if (!n.read) markNotificationRead(n.id);
                if (n.link) navigate(n.link);
              }}
              className={`p-5 rounded-xl border transition-colors cursor-pointer ${
                n.read
                  ? 'bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-800'
                  : 'bg-blue-50/70 dark:bg-blue-950/30 border-[#1E3A8A]/40'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <p className="font-display text-sm font-semibold">{n.title}</p>
                <span className="text-[11px] text-gray-500 shrink-0 tabular-nums">
                  {formatDateTime(n.createdAt)}
                </span>
              </div>
              <p className="mt-1 text-sm text-gray-600 dark:text-slate-300">{n.message}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function ReviewsHubPage() {
  const { navigate } = useApp();
  const [reviews, setReviews] = useState<Review[]>([]);

  useEffect(() => {
    fetch('/api/reviews')
      .then((r) => r.json())
      .then((d) => setReviews(d.reviews ?? []))
      .catch(() => {});
  }, []);

  return (
    <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <Breadcrumbs items={[{ label: 'Customer Reviews' }]} onNavigate={navigate} />
      <h1 className="font-display text-3xl font-bold">Customer Reviews</h1>
      <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
        Verified feedback from shoppers across the Kartx catalog.
      </p>

      <div className="mt-8 space-y-4">
        {reviews.length === 0 ? (
          <div className="p-10 text-center rounded-2xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <p className="text-sm text-gray-500">No community reviews posted yet. Open any product to share your feedback.</p>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="mt-4 px-4 py-2 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer"
            >
              Browse Products
            </button>
          </div>
        ) : (
          reviews.map((r) => (
            <div key={r.id} className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-gray-500">
                <button
                  type="button"
                  onClick={() => navigate(`/product/${r.productId}`)}
                  className="font-semibold text-[#1E3A8A] dark:text-blue-400 hover:underline cursor-pointer"
                >
                  {r.productName ?? 'Product'}
                </button>
                <span>{formatShortDate(r.createdAt)}</span>
              </div>
              <div className="flex gap-0.5 text-[#F97316]">
                {Array.from({ length: r.rating }).map((_, i) => (
                  <Star key={i} className="w-3.5 h-3.5 fill-current" />
                ))}
              </div>
              <p className="text-sm">{r.comment}</p>
              <p className="text-xs text-gray-500">— {r.userName}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function CouponsPage() {
  const { navigate, showToast } = useApp();
  const [coupons, setCoupons] = useState<Coupon[]>([]);

  useEffect(() => {
    fetch('/api/coupons')
      .then((r) => r.json())
      .then((d) => setCoupons(d.coupons ?? []))
      .catch(() => {});
  }, []);

  return (
    <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <Breadcrumbs items={[{ label: 'Coupons & Offers' }]} onNavigate={navigate} />
      <h1 className="font-display text-3xl font-bold">Coupons &amp; Active Offers</h1>
      <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
        Copy any promo code below and apply it inside your Bag to unlock instant savings.
      </p>

      <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {coupons.map((c) => (
          <div key={c.id} className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-[#F97316]">
                <Tag className="w-4 h-4" />
                <span className="font-mono text-base font-bold">{c.code}</span>
              </div>
              <p className="font-display text-2xl font-bold text-[#1E3A8A] dark:text-blue-400">
                {c.discountPercent}% OFF
              </p>
              <p className="text-sm text-gray-600 dark:text-slate-300">{c.description}</p>
              <p className="text-xs text-gray-500 tabular-nums">
                Min order ₹{c.minOrder.toLocaleString('en-IN')} · Max discount ₹{c.maxDiscount.toLocaleString('en-IN')} · Valid until {formatShortDate(c.expiresAt)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(c.code);
                showToast(`Copied ${c.code}! Apply in your Bag.`, 'success');
              }}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg hover:bg-[#1E40AF] cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Code</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
