import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  BarChart3,
  Bell,
  FileText,
  Heart,
  HelpCircle,
  IndianRupee,
  Lock,
  MapPin,
  MessageSquare,
  Mic,
  Package,
  Play,
  Search,
  ShieldAlert,
  ShoppingBag,
  ShoppingCart,
  Star,
  Tag,
  Ticket,
  Trash2,
  Truck,
  Users,
} from 'lucide-react';
import { AdminSitePagesEditor } from '../components/AdminSitePagesEditor.tsx';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { AnimatedNumber } from '../components/MotionPrimitives.tsx';
import { useApp } from '../lib/context.tsx';
import { auth } from '../lib/firebase.ts';
import { formatDateTime, formatINR } from '../lib/format.ts';
import { supabase } from '../lib/supabase.ts';
import {
  DELIVERY_STEPS,
  type AdminAlert,
  type CallRecording,
  type HelpTicket,
  type MessageLog,
  type Order,
  type Product,
  type ProductQuestion,
  type TrackingSession,
} from '../types.ts';

interface AdminPayload {
  summary: {
    totalRevenue: number;
    totalOrders: number;
    paidOrders: number;
    totalUsers: number;
    totalProducts: number;
    lowStockCount: number;
    unreadAlerts: number;
  };
  topProducts: Array<{ name: string; revenue: number; units: number }>;
  categoryBreakdown: Array<{ category: string; revenue: number }>;
  dailyOrders: Array<{ date: string; orders: number; revenue: number }>;
  statusBreakdown: Array<{ status: string; count: number }>;
  orders: Order[];
  orderTracking: Array<{
    id: number;
    orderId: number;
    status: string;
    locationLat: number;
    locationLng: number;
    note: string;
    timestamp: string;
  }>;
  cart: Array<{ id: number; userUid: string; productId: number; quantity: number }>;
  wishlist: Array<{ id: number; userUid: string; productId: number; savedPrice: number }>;
  reviews: Array<{
    id: number;
    productId: number;
    userUid: string;
    userName: string;
    rating: number;
    comment: string;
    createdAt: string;
  }>;
  coupons: Array<{
    id: number;
    code: string;
    discountPercent: number;
    maxDiscount: number;
    minOrder: number;
    expiresAt: string;
    active: boolean;
  }>;
  notifications: Array<{
    id: number;
    userUid: string;
    title: string;
    message: string;
    type: string;
    read: boolean;
    createdAt: string;
  }>;
  helpTickets: HelpTicket[];
  callRecordings: CallRecording[];
  messageLogs: MessageLog[];
  trackingSessions: TrackingSession[];
  adminAlerts: AdminAlert[];
  products: Product[];
  users: Array<{
    id: number;
    uid: string;
    email: string;
    phone: string | null;
    displayName: string | null;
    address: string | null;
    role: string;
    loyaltyPoints: number;
    referralCode: string | null;
    referralCount: number;
    createdAt: string;
  }>;
  questions: ProductQuestion[];
}

type TabKey =
  | 'analytics'
  | 'users'
  | 'products'
  | 'orders'
  | 'order_tracking'
  | 'cart'
  | 'wishlist'
  | 'reviews'
  | 'coupons'
  | 'notifications'
  | 'help_tickets'
  | 'call_recordings'
  | 'message_logs'
  | 'tracking_sessions'
  | 'admin_alerts'
  | 'qa'
  | 'site_pages';

const CHART_COLORS = ['#1E3A8A', '#F97316', '#16A34A', '#3B82F6', '#6366F1'];

function SortableDataTable({
  rows,
  columns,
}: {
  rows: Record<string, unknown>[];
  columns: Array<{ key: string; label: string }>;
}) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState(columns[0]?.key ?? 'id');
  const [asc, setAsc] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? rows.filter((r) =>
          columns.some((c) => String(r[c.key] ?? '').toLowerCase().includes(q)),
        )
      : [...rows];

    list.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === 'number' && typeof bv === 'number') {
        return asc ? av - bv : bv - av;
      }
      return asc
        ? String(av ?? '').localeCompare(String(bv ?? ''))
        : String(bv ?? '').localeCompare(String(av ?? ''));
    });
    return list;
  }, [rows, columns, query, sortKey, asc]);

  const toggleSort = (key: string) => {
    if (key === sortKey) setAsc((v) => !v);
    else {
      setSortKey(key);
      setAsc(true);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search table rows..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 rounded-lg"
          />
        </div>
        <span className="text-xs text-gray-500 tabular-nums">{filtered.length} rows</span>
      </div>

      <div className="overflow-x-auto bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl">
        <table className="w-full text-xs text-left">
          <thead className="border-b border-gray-200 dark:border-slate-800 text-gray-500 bg-gray-50/70 dark:bg-slate-800/50">
            <tr>
              {columns.map((col) => (
                <th key={col.key} className="p-3.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort(col.key)}
                    className="inline-flex items-center gap-1 font-semibold hover:text-[#1E3A8A] dark:hover:text-blue-400 cursor-pointer"
                  >
                    <span>{col.label}</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 dark:divide-slate-800">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="p-8 text-center text-gray-500">
                  No matching records.
                </td>
              </tr>
            ) : (
              filtered.map((row, i) => (
                <tr key={String(row['id'] ?? i)} className="hover:bg-gray-50/60 dark:hover:bg-slate-800/30">
                  {columns.map((col) => {
                    const val = row[col.key];
                    const formatted =
                      col.key.toLowerCase().includes('at') || col.key === 'timestamp'
                        ? val
                          ? formatDateTime(String(val))
                          : '—'
                        : typeof val === 'boolean'
                          ? val
                            ? 'Yes'
                            : 'No'
                          : String(val ?? '—');
                    return (
                      <td key={col.key} className="p-3.5 max-w-[260px] truncate tabular-nums">
                        {formatted}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminPage() {
  const { firebaseUser, profile, adminToken, setAdminToken, navigate, refreshProducts, showToast } =
    useApp();
  const [data, setData] = useState<AdminPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabKey>('analytics');
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [liveAlerts, setLiveAlerts] = useState<AdminAlert[]>([]);
  const [audioUrls, setAudioUrls] = useState<Record<number, string>>({});
  const audioUrlsRef = useRef<Record<number, string>>({});

  const [newProd, setNewProd] = useState({
    name: '',
    description: '',
    price: 1999,
    stock: 20,
    category: 'Electronics',
    specs: '',
  });
  const [trackDraft, setTrackDraft] = useState({
    orderId: '',
    status: 'Out for Delivery' as (typeof DELIVERY_STEPS)[number],
    lat: 23.035,
    lng: 72.568,
    note: 'Courier departed hub and is heading to destination.',
  });
  const [answerDrafts, setAnswerDrafts] = useState<Record<number, string>>({});

  const hasAccess = Boolean(adminToken) || profile?.role === 'admin';

  const adminFetch = useCallback(
    async (input: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      if (adminToken) {
        headers.set('X-Admin-Token', adminToken);
      } else if (auth.currentUser) {
        const idToken = await auth.currentUser.getIdToken();
        headers.set('Authorization', `Bearer ${idToken}`);
      }
      return fetch(input, { ...init, headers });
    },
    [adminToken],
  );

  const load = useCallback(async () => {
    if (!hasAccess) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await adminFetch('/api/admin/analytics');
      if (res.ok) {
        const payload = (await res.json()) as AdminPayload;
        setData(payload);
        setLiveAlerts(payload.adminAlerts ?? []);
      } else {
        setData(null);
      }
    } finally {
      setLoading(false);
    }
  }, [hasAccess, adminFetch]);

  useEffect(() => {
    load();
  }, [load, firebaseUser]);

  useEffect(() => {
    return () => {
      Object.values(audioUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  // Real-time SSE stream for Admin Alerts bell (supports X-Admin-Token or Firebase Bearer)
  useEffect(() => {
    if (!hasAccess) return;
    const abortCtrl = new AbortController();

    (async () => {
      try {
        const headers: Record<string, string> = {};
        if (adminToken) {
          headers['X-Admin-Token'] = adminToken;
        } else if (auth.currentUser) {
          const idToken = await auth.currentUser.getIdToken();
          headers['Authorization'] = `Bearer ${idToken}`;
        } else {
          return;
        }
        const res = await fetch('/api/stream/admin/alerts', {
          headers,
          signal: abortCtrl.signal,
        });
        if (!res.ok || !res.body) return;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() ?? '';
          for (const block of blocks) {
            if (block.includes('event: admin_alert')) {
              const line = block.split('\n').find((l) => l.startsWith('data: '));
              if (line) {
                const incoming = JSON.parse(line.slice(6)) as AdminAlert;
                setLiveAlerts((prev) =>
                  prev.some((a) => a.id === incoming.id) ? prev : [incoming, ...prev],
                );
                showToast(`Admin Alert: ${incoming.message}`, 'info');
              }
            } else if (block.includes('event: admin_review') || block.includes('event: admin_ticket')) {
              void load();
            }
          }
        }
      } catch {
        // Stream closed cleanly on unmount
      }
    })();

    const sbChannel = supabase
      ? supabase
          .channel('admin-alerts-live')
          .on(
            'postgres_changes',
            { event: 'INSERT', schema: 'public', table: 'admin_alerts' },
            (payload) => {
              const row = payload.new as Record<string, unknown>;
              const incoming: AdminAlert = {
                id: Number(row['id']),
                type: String(row['type'] ?? 'info'),
                referenceId: Number(row['reference_id'] ?? 0),
                message: String(row['message'] ?? 'New alert'),
                read: Boolean(row['read']),
                createdAt: String(row['created_at'] ?? new Date().toISOString()),
              };
              setLiveAlerts((prev) =>
                prev.some((a) => a.id === incoming.id) ? prev : [incoming, ...prev],
              );
              showToast(`Admin Alert: ${incoming.message}`, 'info');
              void load();
            },
          )
          .subscribe()
      : null;

    return () => {
      abortCtrl.abort();
      if (sbChannel && supabase) {
        void supabase.removeChannel(sbChannel);
      }
    };
  }, [hasAccess, adminToken, load, showToast]);

  const unreadAlertsCount = useMemo(
    () => liveAlerts.filter((a) => !a.read).length,
    [liveAlerts],
  );

  const handleMarkAlertRead = async (id: number) => {
    const res = await adminFetch(`/api/admin/alerts/${id}/read`, { method: 'PATCH' });
    if (res.ok) {
      setLiveAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, read: true } : a)));
    }
  };

  const handleMarkAllAlertsRead = async () => {
    const res = await adminFetch('/api/admin/alerts/read-all', { method: 'POST' });
    if (res.ok) {
      setLiveAlerts((prev) => prev.map((a) => ({ ...a, read: true })));
    }
  };

  const handleDeleteReview = async (reviewId: number) => {
    const res = await adminFetch(`/api/admin/reviews/${reviewId}`, { method: 'DELETE' });
    if (res.ok) {
      showToast('Review deleted live.', 'info');
      await load();
    }
  };

  const handlePlayRecording = async (rec: CallRecording) => {
    if (audioUrls[rec.id]) return;
    try {
      const res = await adminFetch(rec.recordingUrl);
      if (!res.ok) {
        showToast('Could not load call recording.', 'error');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      audioUrlsRef.current[rec.id] = url;
      setAudioUrls((prev) => ({ ...prev, [rec.id]: url }));
    } catch {
      showToast('Unable to stream recording.', 'error');
    }
  };

  const handleLock = async () => {
    if (adminToken) {
      await fetch('/api/admin/lock', {
        method: 'POST',
        headers: { 'X-Admin-Token': adminToken },
      }).catch(() => {});
      setAdminToken(null);
      showToast('Developer admin session locked.', 'info');
      navigate('/');
    }
  };

  if (!hasAccess) {
    return (
      <div className="max-w-[680px] mx-auto px-4 py-20 text-center space-y-4">
        <ShieldAlert className="w-10 h-10 text-[#F97316] mx-auto" />
        <h1 className="font-display text-2xl font-bold">Developer / Admin access required</h1>
        <p className="text-sm text-gray-600 dark:text-slate-400">
          Click the subtle menu icon in the bottom-right Developer Access section of the footer and
          enter your admin passcode, or sign in with an authorized administrator Google account.
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer"
        >
          Back to Store
        </button>
      </div>
    );
  }

  const handleCreateProduct = async (e: FormEvent) => {
    e.preventDefault();
    const res = await adminFetch('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify(newProd),
    });
    if (res.ok) {
      setNewProd({
        name: '',
        description: '',
        price: 1999,
        stock: 20,
        category: 'Electronics',
        specs: '',
      });
      showToast('Product added to catalog!', 'success');
      await Promise.all([load(), refreshProducts()]);
    } else {
      showToast('Could not create product.', 'error');
    }
  };

  const handleQuickAdjust = async (productId: number, patch: { price?: number; stock?: number }) => {
    const res = await adminFetch(`/api/admin/products/${productId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      showToast('Product updated.', 'success');
      await Promise.all([load(), refreshProducts()]);
    }
  };

  const handleDeleteProduct = async (productId: number) => {
    await adminFetch(`/api/admin/products/${productId}`, { method: 'DELETE' });
    showToast('Product deleted', 'info');
    await Promise.all([load(), refreshProducts()]);
  };

  const handleOrderStatus = async (orderId: number, status: string) => {
    const res = await adminFetch(`/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      showToast(`Order #${orderId} updated to ${status}`, 'success');
      load();
    }
  };

  const handlePushTrackingRow = async (e: FormEvent) => {
    e.preventDefault();
    const id = Number(trackDraft.orderId);
    if (!Number.isInteger(id) || id <= 0) {
      showToast('Enter a valid Order ID.', 'error');
      return;
    }
    const res = await adminFetch(`/api/admin/orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: trackDraft.status,
        lat: Number(trackDraft.lat),
        lng: Number(trackDraft.lng),
        note: trackDraft.note,
      }),
    });
    if (res.ok) {
      showToast('Live courier tracking row pushed!', 'success');
      load();
    } else {
      showToast('Order ID not found.', 'error');
    }
  };

  const handleAnswer = async (qId: number) => {
    const answer = answerDrafts[qId]?.trim();
    if (!answer) return;
    const res = await adminFetch(`/api/admin/questions/${qId}/answer`, {
      method: 'PATCH',
      body: JSON.stringify({ answer }),
    });
    if (res.ok) {
      showToast('Answer published!', 'success');
      load();
    }
  };

  const tabs: Array<{ key: TabKey; label: string; icon: typeof BarChart3 }> = [
    { key: 'analytics', label: 'Analytics', icon: BarChart3 },
    { key: 'users', label: 'Users', icon: Users },
    { key: 'products', label: 'Products', icon: Package },
    { key: 'orders', label: 'Orders', icon: ShoppingBag },
    { key: 'order_tracking', label: 'Order Tracking', icon: Truck },
    { key: 'cart', label: 'Cart', icon: ShoppingCart },
    { key: 'wishlist', label: 'Wishlist', icon: Heart },
    { key: 'reviews', label: 'Reviews', icon: Star },
    { key: 'coupons', label: 'Coupons', icon: Tag },
    { key: 'notifications', label: 'Notifications', icon: Bell },
    { key: 'help_tickets', label: 'Help Tickets', icon: Ticket },
    { key: 'call_recordings', label: 'Call Recordings', icon: Mic },
    { key: 'message_logs', label: 'Message Logs', icon: MessageSquare },
    { key: 'tracking_sessions', label: 'Tracking Sessions', icon: Activity },
    { key: 'admin_alerts', label: 'Admin Alerts', icon: ShieldAlert },
    { key: 'qa', label: 'Q&A', icon: HelpCircle },
    { key: 'site_pages', label: 'Site Pages', icon: FileText },
  ];

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <Breadcrumbs items={[{ label: 'Admin Dashboard' }]} onNavigate={navigate} />
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1F2937] dark:text-[#F1F5F9]">Kartx Admin Portal</h1>
          <p className="mt-1 text-sm text-[#6B7280] dark:text-[#94A3B8]">
            Live analytics, real-time alerts, automated comms logs, Help Center tickets, and all database tables.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Live Admin Alerts Bell */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setAlertsOpen((o) => !o)}
              aria-label="Toggle live admin alerts"
              className="relative inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-gray-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Bell className="w-4 h-4 text-[#1E3A8A] dark:text-blue-400" />
              <span>Alerts</span>
              {unreadAlertsCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[#F97316] text-white text-[10px] font-bold tabular-nums">
                  {unreadAlertsCount}
                </span>
              )}
            </button>

            {alertsOpen && (
              <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-2xl shadow-xl z-30 overflow-hidden">
                <div className="px-4 py-3 border-b border-gray-200 dark:border-slate-800 flex items-center justify-between">
                  <span className="font-display text-xs font-bold">Live Admin Alerts</span>
                  {unreadAlertsCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllAlertsRead}
                      className="text-[11px] font-semibold text-[#1E3A8A] dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-gray-100 dark:divide-slate-800">
                  {liveAlerts.length === 0 ? (
                    <p className="p-4 text-xs text-gray-500 text-center">No alerts yet.</p>
                  ) : (
                    liveAlerts.slice(0, 12).map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => handleMarkAlertRead(a.id)}
                        className={`w-full text-left px-4 py-3 text-xs space-y-0.5 cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-800 ${
                          a.read ? 'opacity-70' : 'bg-orange-50/60 dark:bg-orange-950/20'
                        }`}
                      >
                        <p className="font-semibold text-[#1F2937] dark:text-white">{a.message}</p>
                        <p className="text-[11px] text-gray-400 tabular-nums">
                          {a.type.toUpperCase()} · {formatDateTime(a.createdAt)}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {adminToken && (
            <button
              type="button"
              onClick={handleLock}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-gray-300 dark:border-slate-700 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Lock Session</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[230px_minmax(0,1fr)] gap-6 items-start">
        {/* Responsive Sidebar (horizontal scroll on mobile, sticky rail on desktop) */}
        <aside className="lg:sticky lg:top-28 kartx-card p-2 flex lg:flex-col gap-1 overflow-x-auto no-scrollbar">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-xs font-semibold rounded-[10px] whitespace-nowrap cursor-pointer transition-all shrink-0 text-left ${
                  active
                    ? 'bg-gradient-to-r from-[#1E3A8A] to-indigo-600 text-white shadow-sm'
                    : 'text-[#6B7280] dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#1F2937] dark:hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#F97316]' : ''}`} />
                  <span>{t.label}</span>
                </span>
                {t.key === 'admin_alerts' && unreadAlertsCount > 0 && (
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${active ? 'bg-[#F97316] text-white' : 'bg-[#F97316]/15 text-[#F97316]'}`}>
                    {unreadAlertsCount}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        <div className="min-w-0 space-y-6">
      {loading || !data ? (
        <div className="h-64 rounded-2xl skeleton-shimmer" />
      ) : (
        <>
          {tab === 'analytics' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="kartx-card p-5 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8]">Verified Revenue</p>
                    <p className="mt-1.5 font-display text-2xl font-extrabold text-[#1E3A8A] dark:text-[#0EA5E9] tabular-nums">
                      {formatINR(data.summary.totalRevenue)}
                    </p>
                  </div>
                  <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#1E3A8A] to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <IndianRupee className="w-5 h-5" />
                  </span>
                </div>
                <div className="kartx-card p-5 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8]">Orders (Paid / Total)</p>
                    <p className="mt-1.5 font-display text-2xl font-extrabold tabular-nums text-[#1F2937] dark:text-[#F1F5F9]">
                      <AnimatedNumber value={data.summary.paidOrders} /> / <AnimatedNumber value={data.summary.totalOrders} />
                    </p>
                  </div>
                  <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#16A34A] to-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <ShoppingBag className="w-5 h-5" />
                  </span>
                </div>
                <div className="kartx-card p-5 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8]">Registered Users</p>
                    <p className="mt-1.5 font-display text-2xl font-extrabold tabular-nums text-[#1F2937] dark:text-[#F1F5F9]">
                      <AnimatedNumber value={data.summary.totalUsers} />
                    </p>
                  </div>
                  <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0EA5E9] to-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Users className="w-5 h-5" />
                  </span>
                </div>
                <div className="kartx-card p-5 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8]">Low Stock / Alerts</p>
                    <p className="mt-1.5 font-display text-2xl font-extrabold text-[#F97316] tabular-nums">
                      <AnimatedNumber value={data.summary.lowStockCount} /> / <AnimatedNumber value={unreadAlertsCount} />
                    </p>
                  </div>
                  <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F97316] to-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <AlertTriangle className="w-5 h-5" />
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6">
                  <h2 className="font-display text-sm font-semibold mb-4">Top Products by Revenue</h2>
                  <div className="h-[240px]">
                    {data.topProducts.length === 0 ? (
                      <p className="text-xs text-gray-500 pt-16 text-center">Complete a checkout to view sales charts.</p>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.topProducts}>
                          <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                          <XAxis dataKey="name" tick={{ fontSize: 9 }} />
                          <YAxis tick={{ fontSize: 10 }} />
                          <Tooltip />
                          <Bar dataKey="revenue" fill="#1E3A8A" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6">
                  <h2 className="font-display text-sm font-semibold mb-4">Orders per Day</h2>
                  <div className="h-[240px]">
                    {data.dailyOrders.length === 0 ? (
                      <p className="text-xs text-gray-500 pt-16 text-center">No daily orders yet.</p>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={data.dailyOrders}>
                          <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                          <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                          <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                          <Tooltip />
                          <Line type="monotone" dataKey="orders" stroke="#F97316" strokeWidth={2.5} dot={{ r: 3 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6">
                  <h2 className="font-display text-sm font-semibold mb-4">Revenue by Category</h2>
                  <div className="h-[240px]">
                    {data.categoryBreakdown.length === 0 ? (
                      <p className="text-xs text-gray-500 pt-16 text-center">No paid category sales yet.</p>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={data.categoryBreakdown} dataKey="revenue" nameKey="category" outerRadius={80} label>
                            {data.categoryBreakdown.map((_, idx) => (
                              <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'users' && (
            <SortableDataTable
              rows={data.users as unknown as Record<string, unknown>[]}
              columns={[
                { key: 'id', label: 'ID' },
                { key: 'displayName', label: 'Name' },
                { key: 'email', label: 'Email' },
                { key: 'phone', label: 'Phone' },
                { key: 'address', label: 'Address' },
                { key: 'loyaltyPoints', label: 'Points' },
                { key: 'referralCode', label: 'Referral' },
                { key: 'role', label: 'Role' },
                { key: 'createdAt', label: 'Joined' },
              ]}
            />
          )}

          {tab === 'products' && (
            <div className="space-y-8">
              <form onSubmit={handleCreateProduct} className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                <h2 className="font-display text-lg font-semibold">Add New Product</h2>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input required value={newProd.name} onChange={(e) => setNewProd({ ...newProd, name: e.target.value })} placeholder="Product Name" className="px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg sm:col-span-2" />
                  <input required type="number" min={1} value={newProd.price} onChange={(e) => setNewProd({ ...newProd, price: Number(e.target.value) })} placeholder="Price (INR)" className="px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg" />
                  <input required type="number" min={0} value={newProd.stock} onChange={(e) => setNewProd({ ...newProd, stock: Number(e.target.value) })} placeholder="Stock" className="px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select value={newProd.category} onChange={(e) => setNewProd({ ...newProd, category: e.target.value })} className="px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg">
                    <option>Electronics</option>
                    <option>Fashion</option>
                    <option>Home</option>
                    <option>Books</option>
                    <option>Accessories</option>
                  </select>
                  <input value={newProd.specs} onChange={(e) => setNewProd({ ...newProd, specs: e.target.value })} placeholder="Specs (dot separated)" className="px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg" />
                </div>
                <textarea required minLength={10} rows={2} value={newProd.description} onChange={(e) => setNewProd({ ...newProd, description: e.target.value })} placeholder="Product description..." className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg" />
                <button type="submit" className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer">
                  Create Product
                </button>
              </form>

              <div className="overflow-x-auto bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl">
                <table className="w-full text-sm text-left">
                  <thead className="border-b border-gray-200 dark:border-slate-800 text-xs text-gray-500">
                    <tr>
                      <th className="p-4">Product</th>
                      <th className="p-4">Category</th>
                      <th className="p-4">Price</th>
                      <th className="p-4">Stock</th>
                      <th className="p-4">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 dark:divide-slate-800">
                    {data.products.map((p) => (
                      <tr key={p.id}>
                        <td className="p-4 font-medium">{p.name}</td>
                        <td className="p-4 text-gray-500">{p.category}</td>
                        <td className="p-4 font-mono tabular-nums">{formatINR(p.price)}</td>
                        <td className="p-4 tabular-nums">{p.stock}</td>
                        <td className="p-4 flex items-center gap-2">
                          <button type="button" onClick={() => handleQuickAdjust(p.id, { price: Math.max(99, p.price - 200) })} className="px-2.5 py-1 text-xs border border-gray-300 dark:border-slate-700 rounded cursor-pointer">-₹200</button>
                          <button type="button" onClick={() => handleQuickAdjust(p.id, { stock: p.stock + 10 })} className="px-2.5 py-1 text-xs border border-gray-300 dark:border-slate-700 rounded cursor-pointer">+10 Stock</button>
                          <button type="button" onClick={() => handleDeleteProduct(p.id)} className="p-1.5 text-gray-400 hover:text-red-600 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'orders' && (
            <div className="space-y-3">
              {data.orders.map((o) => (
                <div key={o.id} className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="font-display font-semibold">Order #{o.id} · {o.trackingId}</p>
                    <p className="text-xs text-gray-500 tabular-nums">
                      {formatINR(o.totalAmount)} · Payment: {o.paymentStatus} · {formatDateTime(o.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={o.deliveryStatus}
                      onChange={(e) => handleOrderStatus(o.id, e.target.value)}
                      className="px-3 py-2 text-xs bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg"
                    >
                      {DELIVERY_STEPS.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                    {o.trackingId && (
                      <button
                        type="button"
                        onClick={() => navigate(`/track/${o.trackingId}`)}
                        className="px-3 py-2 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer"
                      >
                        Map
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'order_tracking' && (
            <div className="space-y-6">
              <form onSubmit={handlePushTrackingRow} className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#F97316]" />
                  <h2 className="font-display text-base font-semibold">Insert Courier Tracking Event</h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input required type="number" min={1} value={trackDraft.orderId} onChange={(e) => setTrackDraft({ ...trackDraft, orderId: e.target.value })} placeholder="Order ID" className="px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg" />
                  <select value={trackDraft.status} onChange={(e) => setTrackDraft({ ...trackDraft, status: e.target.value as (typeof DELIVERY_STEPS)[number] })} className="px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg">
                    {DELIVERY_STEPS.map((st) => <option key={st} value={st}>{st}</option>)}
                  </select>
                  <input required type="number" step="0.0001" value={trackDraft.lat} onChange={(e) => setTrackDraft({ ...trackDraft, lat: Number(e.target.value) })} placeholder="Latitude" className="px-3 py-2 text-sm font-mono bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg" />
                  <input required type="number" step="0.0001" value={trackDraft.lng} onChange={(e) => setTrackDraft({ ...trackDraft, lng: Number(e.target.value) })} placeholder="Longitude" className="px-3 py-2 text-sm font-mono bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg" />
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input required value={trackDraft.note} onChange={(e) => setTrackDraft({ ...trackDraft, note: e.target.value })} placeholder="Status note..." className="flex-1 px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg" />
                  <button type="submit" className="px-5 py-2 text-sm font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-lg cursor-pointer whitespace-nowrap">
                    Push Live Update
                  </button>
                </div>
              </form>

              <SortableDataTable
                rows={data.orderTracking as unknown as Record<string, unknown>[]}
                columns={[
                  { key: 'id', label: 'ID' },
                  { key: 'orderId', label: 'Order ID' },
                  { key: 'status', label: 'Status' },
                  { key: 'locationLat', label: 'Lat' },
                  { key: 'locationLng', label: 'Lng' },
                  { key: 'note', label: 'Note' },
                  { key: 'timestamp', label: 'Timestamp' },
                ]}
              />
            </div>
          )}

          {tab === 'cart' && (
            <SortableDataTable
              rows={data.cart as unknown as Record<string, unknown>[]}
              columns={[
                { key: 'id', label: 'ID' },
                { key: 'userUid', label: 'User UID' },
                { key: 'productId', label: 'Product ID' },
                { key: 'quantity', label: 'Quantity' },
              ]}
            />
          )}

          {tab === 'wishlist' && (
            <SortableDataTable
              rows={data.wishlist as unknown as Record<string, unknown>[]}
              columns={[
                { key: 'id', label: 'ID' },
                { key: 'userUid', label: 'User UID' },
                { key: 'productId', label: 'Product ID' },
                { key: 'savedPrice', label: 'Saved Price (INR)' },
              ]}
            />
          )}

          {tab === 'reviews' && (
            <div className="space-y-4">
              <div className="overflow-x-auto bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-gray-200 dark:border-slate-800 text-gray-500 bg-gray-50/70 dark:bg-slate-800/50">
                    <tr>
                      <th className="p-3.5">ID</th>
                      <th className="p-3.5">Product</th>
                      <th className="p-3.5">Author</th>
                      <th className="p-3.5">Rating</th>
                      <th className="p-3.5">Comment</th>
                      <th className="p-3.5">Date</th>
                      <th className="p-3.5">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 dark:divide-slate-800">
                    {data.reviews.length === 0 ? (
                      <tr><td colSpan={7} className="p-8 text-center text-gray-500">No reviews yet.</td></tr>
                    ) : (
                      data.reviews.map((r) => (
                        <tr key={r.id}>
                          <td className="p-3.5 tabular-nums">{r.id}</td>
                          <td className="p-3.5 tabular-nums">#{r.productId}</td>
                          <td className="p-3.5 font-medium">{r.userName}</td>
                          <td className="p-3.5 tabular-nums">{r.rating}★</td>
                          <td className="p-3.5 max-w-[280px] truncate">{r.comment}</td>
                          <td className="p-3.5 whitespace-nowrap tabular-nums">{formatDateTime(r.createdAt)}</td>
                          <td className="p-3.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteReview(r.id)}
                              className="p-1.5 text-gray-400 hover:text-red-600 cursor-pointer"
                              aria-label="Delete review"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'coupons' && (
            <SortableDataTable
              rows={data.coupons as unknown as Record<string, unknown>[]}
              columns={[
                { key: 'id', label: 'ID' },
                { key: 'code', label: 'Code' },
                { key: 'discountPercent', label: '% Off' },
                { key: 'maxDiscount', label: 'Max (INR)' },
                { key: 'minOrder', label: 'Min Order' },
                { key: 'active', label: 'Active' },
                { key: 'expiresAt', label: 'Expires' },
              ]}
            />
          )}

          {tab === 'notifications' && (
            <SortableDataTable
              rows={data.notifications as unknown as Record<string, unknown>[]}
              columns={[
                { key: 'id', label: 'ID' },
                { key: 'userUid', label: 'User UID' },
                { key: 'title', label: 'Title' },
                { key: 'message', label: 'Message' },
                { key: 'type', label: 'Type' },
                { key: 'read', label: 'Read' },
                { key: 'createdAt', label: 'Created' },
              ]}
            />
          )}

          {tab === 'help_tickets' && (
            <SortableDataTable
              rows={data.helpTickets as unknown as Record<string, unknown>[]}
              columns={[
                { key: 'id', label: 'ID' },
                { key: 'userUid', label: 'User UID' },
                { key: 'subject', label: 'Subject' },
                { key: 'message', label: 'Message' },
                { key: 'status', label: 'Status' },
                { key: 'createdAt', label: 'Created' },
              ]}
            />
          )}

          {tab === 'call_recordings' && (
            <div className="space-y-3">
              {data.callRecordings.length === 0 ? (
                <p className="text-sm text-gray-500">No support call recordings saved yet.</p>
              ) : (
                data.callRecordings.map((r) => (
                  <div
                    key={r.id}
                    className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="text-sm space-y-0.5">
                      <p className="font-display font-semibold">
                        Recording #{r.id} · {r.duration}s ({r.mimeType})
                      </p>
                      <p className="text-xs text-gray-500 tabular-nums">
                        User: {r.userUid} · {formatDateTime(r.createdAt)}
                      </p>
                    </div>
                    {audioUrls[r.id] ? (
                      <audio controls src={audioUrls[r.id]} className="h-9 w-full sm:w-72" />
                    ) : (
                      <button
                        type="button"
                        onClick={() => handlePlayRecording(r)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer shrink-0"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Play Audio</span>
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'message_logs' && (
            <SortableDataTable
              rows={data.messageLogs as unknown as Record<string, unknown>[]}
              columns={[
                { key: 'id', label: 'ID' },
                { key: 'channel', label: 'Channel' },
                { key: 'recipient', label: 'Recipient' },
                { key: 'content', label: 'Content' },
                { key: 'status', label: 'Status' },
                { key: 'sentAt', label: 'Sent At' },
              ]}
            />
          )}

          {tab === 'tracking_sessions' && (
            <SortableDataTable
              rows={data.trackingSessions as unknown as Record<string, unknown>[]}
              columns={[
                { key: 'id', label: 'ID' },
                { key: 'orderId', label: 'Order ID' },
                { key: 'courierLat', label: 'Lat' },
                { key: 'courierLng', label: 'Lng' },
                { key: 'etaMinutes', label: 'ETA (min)' },
                { key: 'updatedAt', label: 'Updated' },
              ]}
            />
          )}

          {tab === 'admin_alerts' && (
            <div className="space-y-4">
              {unreadAlertsCount > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleMarkAllAlertsRead}
                    className="text-xs font-semibold text-[#1E3A8A] dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Mark all alerts as read
                  </button>
                </div>
              )}
              <SortableDataTable
                rows={liveAlerts as unknown as Record<string, unknown>[]}
                columns={[
                  { key: 'id', label: 'ID' },
                  { key: 'type', label: 'Type' },
                  { key: 'referenceId', label: 'Ref ID' },
                  { key: 'message', label: 'Message' },
                  { key: 'read', label: 'Read' },
                  { key: 'createdAt', label: 'Created' },
                ]}
              />
            </div>
          )}

          {tab === 'qa' && (
            <div className="space-y-4">
              {data.questions.length === 0 ? (
                <p className="text-sm text-gray-500">No customer questions yet.</p>
              ) : (
                data.questions.map((q) => (
                  <div key={q.id} className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                    <p className="text-sm font-medium">{q.question}</p>
                    <p className="text-xs text-gray-500">Asked by {q.userName}</p>
                    {q.answer ? (
                      <p className="text-sm text-[#16A34A]">Answered: {q.answer}</p>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          value={answerDrafts[q.id] ?? ''}
                          onChange={(e) => setAnswerDrafts({ ...answerDrafts, [q.id]: e.target.value })}
                          placeholder="Write answer..."
                          className="flex-1 px-3 py-2 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg"
                        />
                        <button type="button" onClick={() => handleAnswer(q.id)} className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer">
                          Post Answer
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'site_pages' && (
            <AdminSitePagesEditor
              adminFetch={adminFetch}
              onNavigate={navigate}
              showToast={showToast}
            />
          )}
        </>
      )}
        </div>
      </div>
    </div>
  );
}
