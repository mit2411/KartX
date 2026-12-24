import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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
  ArrowLeft,
  ArrowUpDown,
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  Eye,
  EyeOff,
  FileText,
  FolderKanban,
  Heart,
  HelpCircle,
  Home,
  IndianRupee,
  KeyRound,
  Lock,
  MapPin,
  MessageSquare,
  Mic,
  Package,
  Pencil,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Star,
  Tag,
  Ticket,
  Trash2,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { AdminSitePagesEditor } from '../components/AdminSitePagesEditor.tsx';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { AnimatedNumber } from '../components/MotionPrimitives.tsx';
import { useApp } from '../lib/context.tsx';
import { formatDateTime, formatINR } from '../lib/format.ts';
import { supabase } from '../lib/supabase.ts';
import {
  DELIVERY_STEPS,
  type AdminAlert,
  type CallRecording,
  type Category,
  type HelpTicket,
  type MessageLog,
  type Order,
  type Product,
  type ProductQuestion,
  type TrackingSession,
} from '../types.ts';

interface AdminUserRow {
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
}

interface AdminAddressRow {
  id: number;
  userUid: string;
  label: string;
  name: string;
  phone: string;
  street: string;
  city: string;
  state: string;
  pin: string;
  isDefault: boolean;
  createdAt: string;
}

interface AdminReviewRow {
  id: number;
  productId: number;
  userUid: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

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
  reviews: AdminReviewRow[];
  addresses: AdminAddressRow[];
  categories: Category[];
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
  users: AdminUserRow[];
  questions: ProductQuestion[];
}

type TabKey =
  | 'analytics'
  | 'users'
  | 'products'
  | 'categories'
  | 'orders'
  | 'order_tracking'
  | 'cart'
  | 'wishlist'
  | 'reviews'
  | 'addresses'
  | 'coupons'
  | 'notifications'
  | 'help_tickets'
  | 'call_recordings'
  | 'message_logs'
  | 'tracking_sessions'
  | 'admin_alerts'
  | 'qa'
  | 'site_pages';

type DetailModalState =
  | { kind: 'order'; row: Order }
  | { kind: 'product'; row: Product }
  | { kind: 'user'; row: AdminUserRow }
  | { kind: 'review'; row: AdminReviewRow }
  | { kind: 'generic'; title: string; row: Record<string, unknown> }
  | null;

const CHART_COLORS = ['#1E3A8A', '#F97316', '#16A34A', '#3B82F6', '#6366F1', '#0EA5E9'];
const PRODUCT_CATEGORIES = [
  'Electronics',
  'Fashion',
  'Home',
  'Books',
  'Accessories',
  'Beauty',
  'Sports',
  'Toys',
  'Grocery',
];

function exportToCsv(
  filename: string,
  columns: Array<{ key: string; label: string }>,
  rows: Record<string, unknown>[],
) {
  const esc = (v: unknown) => {
    const s = typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v ?? '');
    return `"${s.replace(/"/g, '""')}"`;
  };
  const header = columns.map((c) => esc(c.label)).join(',');
  const body = rows.map((r) => columns.map((c) => esc(r[c.key])).join(',')).join('\n');
  const blob = new Blob([`${header}\n${body}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function SortableDataTable({
  tableName,
  rows,
  columns,
  onRefresh,
  onRowClick,
}: {
  tableName: string;
  rows: Record<string, unknown>[];
  columns: Array<{ key: string; label: string }>;
  onRefresh: () => void;
  onRowClick?: (row: Record<string, unknown>) => void;
}) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState(columns[0]?.key ?? 'id');
  const [asc, setAsc] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 10;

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

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (key: string) => {
    if (key === sortKey) setAsc((v) => !v);
    else {
      setSortKey(key);
      setAsc(true);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder={`Search ${tableName}...`}
            className="kartx-input w-full pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-[#6B7280] dark:text-[#94A3B8] tabular-nums">
            {filtered.length} rows
          </span>
          <button
            type="button"
            onClick={onRefresh}
            className="kartx-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => exportToCsv(`kartx_${tableName}`, columns, filtered)}
            className="kartx-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      <div className="kartx-card overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="border-b border-[#E5E7EB] dark:border-[#334155] text-[#6B7280] dark:text-[#94A3B8] bg-slate-50/80 dark:bg-slate-800/60">
            <tr>
              {columns.map((col) => (
                <th key={col.key} className="p-3.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort(col.key)}
                    className="inline-flex items-center gap-1 font-semibold hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] cursor-pointer"
                  >
                    <span>{col.label}</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#334155]">
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="p-8 text-center text-[#6B7280]">
                  No matching records.
                </td>
              </tr>
            ) : (
              pageRows.map((row, i) => (
                <tr
                  key={String(row['id'] ?? `${safePage}-${i}`)}
                  onClick={() => onRowClick?.(row)}
                  className={`transition-colors ${
                    onRowClick
                      ? 'cursor-pointer hover:bg-blue-50/60 dark:hover:bg-slate-800/70'
                      : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/30'
                  }`}
                >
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
                      <td key={col.key} className="p-3.5 max-w-[240px] truncate tabular-nums">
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

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-[#6B7280] dark:text-[#94A3B8]">
          <span className="tabular-nums">
            Page {safePage} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="kartx-btn-secondary p-1.5 disabled:opacity-40"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="kartx-btn-secondary p-1.5 disabled:opacity-40"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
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
  const [detailModal, setDetailModal] = useState<DetailModalState>(null);

  const [newProd, setNewProd] = useState({
    name: '',
    description: '',
    price: 1999,
    originalPrice: 2999,
    imageUrl: '',
    stock: 20,
    category: 'Electronics',
    specs: '',
  });
  const [editProd, setEditProd] = useState<{
    id: number;
    name: string;
    price: number;
    originalPrice: number;
    stock: number;
    category: string;
    imageUrl: string;
    description: string;
    specs: string;
  } | null>(null);
  const [trackDraft, setTrackDraft] = useState({
    orderId: '',
    status: 'Out for Delivery' as (typeof DELIVERY_STEPS)[number],
    lat: 23.035,
    lng: 72.568,
    note: 'Courier departed hub and is heading to destination.',
  });
  const [orderTrackNote, setOrderTrackNote] = useState('Package processed by operations team.');
  const [orderTrackLat, setOrderTrackLat] = useState(23.035);
  const [orderTrackLng, setOrderTrackLng] = useState(72.568);
  const [answerDrafts, setAnswerDrafts] = useState<Record<number, string>>({});
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);

  const hasAccess = Boolean(adminToken);

  const [gateLoading, setGateLoading] = useState(!hasAccess);
  const [gateMode, setGateMode] = useState<'unlock' | 'claim'>('unlock');
  const [gatePassword, setGatePassword] = useState('');
  const [gateConfirm, setGateConfirm] = useState('');
  const [gateShowPw, setGateShowPw] = useState(false);
  const [gateBusy, setGateBusy] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);
  const [gateLockSec, setGateLockSec] = useState(0);

  useEffect(() => {
    if (gateLockSec <= 0) return;
    const t = window.setInterval(() => {
      setGateLockSec((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [gateLockSec]);

  useEffect(() => {
    if (hasAccess) {
      setGateLoading(false);
      return;
    }
    let cancelled = false;
    setGateLoading(true);
    setGateError(null);
    fetch('/api/admin/status')
      .then((r) => r.json())
      .then((status) => {
        if (cancelled) return;
        const alreadySet = Boolean(status.envConfigured || status.claimed || status.hasCustomPassword);
        setGateMode(alreadySet ? 'unlock' : 'claim');
      })
      .catch(() => {
        if (!cancelled) setGateMode('unlock');
      })
      .finally(() => {
        if (!cancelled) setGateLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [hasAccess]);

  const handleGateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (gateLockSec > 0) return;
    setGateError(null);
    if (gateMode === 'claim') {
      if (gatePassword.length < 6) {
        setGateError('Password must be at least 6 characters.');
        return;
      }
      if (gatePassword !== gateConfirm) {
        setGateError('Passwords do not match.');
        return;
      }
    }
    setGateBusy(true);
    try {
      const endpoint = gateMode === 'claim' ? '/api/admin/claim' : '/api/admin/unlock';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: gatePassword }),
      });
      const payload = await res.json();
      if (!res.ok) {
        if (payload.needsSetup) {
          setGateMode('claim');
          setGateError('No database password set yet. Create your password below.');
          return;
        }
        if (res.status === 429 && typeof payload.retryAfterSec === 'number') {
          setGateLockSec(payload.retryAfterSec);
        }
        setGateError(payload.error ?? 'Incorrect database password.');
        showToast(payload.error ?? 'Access denied.', 'error');
        return;
      }
      setAdminToken(payload.adminToken);
      setGatePassword('');
      setGateConfirm('');
      setGateError(null);
      setGateLockSec(0);
      showToast(
        gateMode === 'claim'
          ? 'Database password saved and portal unlocked!'
          : 'Database portal unlocked.',
        'success',
      );
    } catch {
      setGateError('Unable to reach server. Please try again.');
    } finally {
      setGateBusy(false);
    }
  };

  const adminFetch = useCallback(
    async (input: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      if (adminToken) {
        headers.set('X-Admin-Token', adminToken);
      }
      return fetch(input, { ...init, headers });
    },
    [adminToken],
  );

  const load = useCallback(async () => {
    if (!adminToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await adminFetch('/api/admin/analytics');
      if (res.status === 401) {
        setAdminToken(null);
        setData(null);
        showToast('Database portal locked. Enter your password to continue.', 'info');
        return;
      }
      if (res.ok) {
        const payload = (await res.json()) as AdminPayload;
        setData(payload);
        setLiveAlerts(payload.adminAlerts ?? []);
      } else {
        setData(null);
      }
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [adminToken, adminFetch, setAdminToken, showToast]);

  useEffect(() => {
    if (adminToken) {
      void load();
    }
  }, [adminToken, load]);

  useEffect(() => {
    return () => {
      Object.values(audioUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  // Real-time SSE + Supabase Realtime subscriptions
  useEffect(() => {
    if (!adminToken) return;
    const abortCtrl = new AbortController();

    (async () => {
      try {
        const res = await fetch('/api/stream/admin/alerts', {
          headers: { 'X-Admin-Token': adminToken },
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
            } else if (
              block.includes('event: admin_review') ||
              block.includes('event: admin_ticket') ||
              block.includes('event: admin_call')
            ) {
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
          .channel('admin-all-tables-live')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'admin_alerts' },
            (payload) => {
              if (payload.eventType === 'INSERT') {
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
              }
              void load();
            },
          )
          .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => void load())
          .on('postgres_changes', { event: '*', schema: 'public', table: 'reviews' }, () => void load())
          .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => void load())
          .on('postgres_changes', { event: '*', schema: 'public', table: 'call_recordings' }, () => void load())
          .on('postgres_changes', { event: '*', schema: 'public', table: 'help_tickets' }, () => void load())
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

  if (!hasAccess) {
    return (
      <div className="max-w-[520px] mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="kartx-card p-7 sm:p-9 space-y-6 shadow-xl">
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#1E3A8A] to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-blue-900/20">
              {gateMode === 'claim' ? <Database className="w-7 h-7" /> : <Lock className="w-7 h-7" />}
            </div>
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1F2937] dark:text-[#F1F5F9]">
                {gateMode === 'claim' ? 'Create Database Password' : 'Database Portal'}
              </h1>
              <p className="mt-1.5 text-sm text-[#6B7280] dark:text-[#94A3B8] leading-relaxed">
                {gateMode === 'claim'
                  ? 'Set a custom password (minimum 6 characters). This portal will only open when you enter this password.'
                  : 'Enter your database password to unlock all tables, orders, users, and store controls.'}
              </p>
            </div>
          </div>

          {gateLoading ? (
            <div className="py-6 flex items-center justify-center gap-2.5 text-sm text-[#6B7280]">
              <RefreshCw className="w-4 h-4 animate-spin text-[#1E3A8A]" />
              <span>Checking portal status...</span>
            </div>
          ) : (
            <form onSubmit={handleGateSubmit} className="space-y-4">
              {gateError && (
                <div className="px-3.5 py-2.5 rounded-[10px] bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-[#DC2626] dark:text-red-400 font-medium">
                  {gateError}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#1F2937] dark:text-slate-200">
                  {gateMode === 'claim' ? 'New Database Password' : 'Database Password'}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={gateShowPw ? 'text' : 'password'}
                    required
                    autoFocus
                    disabled={gateBusy || gateLockSec > 0}
                    minLength={gateMode === 'claim' ? 6 : 1}
                    value={gatePassword}
                    onChange={(e) => setGatePassword(e.target.value)}
                    placeholder={
                      gateLockSec > 0
                        ? `Locked for ${gateLockSec}s...`
                        : gateMode === 'claim'
                          ? 'Choose password (min 6 characters)'
                          : 'Enter database password'
                    }
                    className="kartx-input w-full pl-10 pr-10 py-2.5 text-sm disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setGateShowPw((s) => !s)}
                    aria-label={gateShowPw ? 'Hide password' : 'Show password'}
                    className="p-1.5 absolute right-2 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#1F2937] dark:hover:text-white cursor-pointer"
                  >
                    {gateShowPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {gateMode === 'claim' && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#1F2937] dark:text-slate-200">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <ShieldCheck className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={gateShowPw ? 'text' : 'password'}
                      required
                      disabled={gateBusy}
                      minLength={6}
                      value={gateConfirm}
                      onChange={(e) => setGateConfirm(e.target.value)}
                      placeholder="Re-enter database password"
                      className="kartx-input w-full pl-10 pr-3.5 py-2.5 text-sm disabled:opacity-60"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={gateBusy || gateLockSec > 0}
                className="kartx-btn-primary w-full py-3 px-4 text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Lock className="w-4 h-4" />
                <span>
                  {gateLockSec > 0
                    ? `Locked (${gateLockSec}s)`
                    : gateBusy
                      ? 'Verifying...'
                      : gateMode === 'claim'
                        ? 'Save Password & Open Database'
                        : 'Unlock Database Portal'}
                </span>
              </button>
            </form>
          )}

          <div className="pt-4 border-t border-[#E5E7EB] dark:border-[#334155] flex items-center justify-between text-xs text-[#6B7280] dark:text-[#94A3B8]">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 font-semibold hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Store</span>
            </button>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" />
              <span>Password protected</span>
            </span>
          </div>
        </div>
      </div>
    );
  }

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
      setDetailModal(null);
      await load();
    }
  };

  const handlePlayRecording = async (rec: CallRecording) => {
    if (audioUrls[rec.id]) return;
    if (rec.recordingUrl.startsWith('https://')) {
      setAudioUrls((prev) => ({ ...prev, [rec.id]: rec.recordingUrl }));
      return;
    }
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

  const handleSavePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (newPw.length < 6) {
      setPwError('New password must be at least 6 characters.');
      return;
    }
    if (newPw !== confirmPw) {
      setPwError('New passwords do not match.');
      return;
    }
    setPwBusy(true);
    try {
      const res = await adminFetch('/api/admin/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: curPw, newPassword: newPw }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwError(data.error ?? 'Unable to update password.');
        showToast(data.error ?? 'Unable to update password.', 'error');
        return;
      }
      showToast('Database password updated and encrypted!', 'success');
      setPwModalOpen(false);
      setCurPw('');
      setNewPw('');
      setConfirmPw('');
    } catch {
      setPwError('Unable to reach server.');
    } finally {
      setPwBusy(false);
    }
  };

  const handleLock = async () => {
    if (adminToken) {
      await fetch('/api/admin/lock', {
        method: 'POST',
        headers: { 'X-Admin-Token': adminToken },
      }).catch(() => {});
      setAdminToken(null);
      setData(null);
      showToast('Database portal locked.', 'info');
    }
  };

  const handleCreateProduct = async (e: FormEvent) => {
    e.preventDefault();
    const res = await adminFetch('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify({
        name: newProd.name,
        description: newProd.description,
        price: Number(newProd.price),
        originalPrice: Number(newProd.originalPrice) || Number(newProd.price),
        imageUrl: newProd.imageUrl.trim() || 'svg:laptop-stand',
        stock: Number(newProd.stock),
        category: newProd.category,
        specs: newProd.specs,
      }),
    });
    if (res.ok) {
      setNewProd({
        name: '',
        description: '',
        price: 1999,
        originalPrice: 2999,
        imageUrl: '',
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

  const openProductEditor = (p: Product) => {
    setEditProd({
      id: p.id,
      name: p.name,
      price: p.price,
      originalPrice: p.originalPrice ?? p.price,
      stock: p.stock,
      category: p.category,
      imageUrl: p.imageUrl,
      description: p.description,
      specs: p.specs,
    });
    setDetailModal({ kind: 'product', row: p });
  };

  const handleSaveProductEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editProd) return;
    const res = await adminFetch(`/api/admin/products/${editProd.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        name: editProd.name,
        price: Number(editProd.price),
        originalPrice: Number(editProd.originalPrice) || Number(editProd.price),
        stock: Number(editProd.stock),
        category: editProd.category,
        imageUrl: editProd.imageUrl.trim() || 'svg:laptop-stand',
        description: editProd.description,
        specs: editProd.specs,
      }),
    });
    if (res.ok) {
      showToast('Product updated successfully!', 'success');
      setDetailModal(null);
      setEditProd(null);
      await Promise.all([load(), refreshProducts()]);
    } else {
      showToast('Could not update product.', 'error');
    }
  };

  const handleDeleteProduct = async (productId: number) => {
    const res = await adminFetch(`/api/admin/products/${productId}`, { method: 'DELETE' });
    if (res.ok) {
      showToast('Product deleted', 'info');
      setDetailModal(null);
      setEditProd(null);
      await Promise.all([load(), refreshProducts()]);
    }
  };

  const handleOrderStatus = async (
    orderId: number,
    status: string,
    extra?: { lat?: number; lng?: number; note?: string },
  ) => {
    const res = await adminFetch(`/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, ...extra }),
    });
    if (res.ok) {
      showToast(`Order #${orderId} updated to ${status}`, 'success');
      await load();
      setDetailModal((cur) =>
        cur?.kind === 'order' && cur.row.id === orderId
          ? { kind: 'order', row: { ...cur.row, deliveryStatus: status } }
          : cur,
      );
    } else {
      showToast('Could not update order status.', 'error');
    }
  };

  const handlePushTrackingRow = async (e: FormEvent) => {
    e.preventDefault();
    const id = Number(trackDraft.orderId);
    if (!Number.isInteger(id) || id <= 0) {
      showToast('Enter a valid Order ID.', 'error');
      return;
    }
    await handleOrderStatus(id, trackDraft.status, {
      lat: Number(trackDraft.lat),
      lng: Number(trackDraft.lng),
      note: trackDraft.note,
    });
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

  const tabs: Array<{ key: TabKey; label: string; icon: typeof BarChart3; count?: number }> = [
    { key: 'analytics', label: 'Analytics', icon: BarChart3 },
    { key: 'users', label: 'users', icon: Users, count: data?.users.length },
    { key: 'products', label: 'products', icon: Package, count: data?.products.length },
    { key: 'categories', label: 'categories', icon: FolderKanban, count: data?.categories.length },
    { key: 'orders', label: 'orders', icon: ShoppingBag, count: data?.orders.length },
    { key: 'order_tracking', label: 'order_tracking', icon: Truck, count: data?.orderTracking.length },
    { key: 'cart', label: 'cart', icon: ShoppingCart, count: data?.cart.length },
    { key: 'wishlist', label: 'wishlist', icon: Heart, count: data?.wishlist.length },
    { key: 'reviews', label: 'reviews', icon: Star, count: data?.reviews.length },
    { key: 'addresses', label: 'addresses', icon: Home, count: data?.addresses.length },
    { key: 'coupons', label: 'coupons', icon: Tag, count: data?.coupons.length },
    { key: 'notifications', label: 'notifications', icon: Bell, count: data?.notifications.length },
    { key: 'help_tickets', label: 'help_tickets', icon: Ticket, count: data?.helpTickets.length },
    { key: 'call_recordings', label: 'call_recordings', icon: Mic, count: data?.callRecordings.length },
    { key: 'message_logs', label: 'message_logs', icon: MessageSquare, count: data?.messageLogs.length },
    { key: 'tracking_sessions', label: 'tracking_sessions', icon: Activity, count: data?.trackingSessions.length },
    { key: 'admin_alerts', label: 'admin_alerts', icon: ShieldAlert, count: unreadAlertsCount || undefined },
    { key: 'qa', label: 'Q&A', icon: HelpCircle, count: data?.questions.length },
    { key: 'site_pages', label: 'Site Pages', icon: FileText },
  ];

  const userOrders = (uid: string) => (data?.orders ?? []).filter((o) => o.userUid === uid);
  const userCart = (uid: string) => (data?.cart ?? []).filter((c) => c.userUid === uid);
  const userWishlist = (uid: string) => (data?.wishlist ?? []).filter((w) => w.userUid === uid);

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <Breadcrumbs items={[{ label: 'Private Database Portal' }]} onNavigate={navigate} />
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1F2937] dark:text-[#F1F5F9]">
            Kartx Admin Portal
          </h1>
          <p className="mt-1 text-sm text-[#6B7280] dark:text-[#94A3B8]">
            All 16 database tables with live alerts, clickable row inspectors, CSV export, and real-time controls.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setPwError(null);
              setCurPw('');
              setNewPw('');
              setConfirmPw('');
              setPwModalOpen(true);
            }}
            className="kartx-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
          >
            <KeyRound className="w-3.5 h-3.5 text-[#F97316]" />
            <span>Password</span>
          </button>

          <button
            type="button"
            onClick={load}
            className="kartx-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>

          {/* Live Admin Alerts Bell */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setAlertsOpen((o) => !o)}
              aria-label="Toggle live admin alerts"
              className="kartx-btn-secondary relative inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
            >
              <Bell className="w-4 h-4 text-[#1E3A8A] dark:text-[#0EA5E9]" />
              <span>Alerts</span>
              {unreadAlertsCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[#F97316] text-white text-[10px] font-bold tabular-nums">
                  {unreadAlertsCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {alertsOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  className="absolute right-0 mt-2 w-80 kartx-card shadow-2xl z-30 overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-[#E5E7EB] dark:border-[#334155] flex items-center justify-between">
                    <span className="font-display text-xs font-bold">Live Admin Alerts</span>
                    {unreadAlertsCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllAlertsRead}
                        className="text-[11px] font-semibold text-[#1E3A8A] dark:text-[#0EA5E9] hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#E5E7EB] dark:divide-[#334155]">
                    {liveAlerts.length === 0 ? (
                      <p className="p-4 text-xs text-[#6B7280] text-center">No alerts yet.</p>
                    ) : (
                      liveAlerts.slice(0, 12).map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => handleMarkAlertRead(a.id)}
                          className={`w-full text-left px-4 py-3 text-xs space-y-0.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 ${
                            a.read ? 'opacity-70' : 'bg-orange-50/70 dark:bg-orange-950/25'
                          }`}
                        >
                          <p className="font-semibold text-[#1F2937] dark:text-white">{a.message}</p>
                          <p className="text-[11px] text-[#6B7280] tabular-nums">
                            {a.type.toUpperCase()} · {formatDateTime(a.createdAt)}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {adminToken && (
            <button
              type="button"
              onClick={handleLock}
              className="kartx-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Lock</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] gap-6 items-start">
        {/* Sidebar Rail */}
        <aside className="lg:sticky lg:top-28 kartx-card p-2 flex lg:flex-col gap-1 overflow-x-auto no-scrollbar max-h-[80vh]">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold rounded-[10px] whitespace-nowrap cursor-pointer transition-all shrink-0 text-left ${
                  active
                    ? 'bg-gradient-to-r from-[#1E3A8A] to-indigo-600 text-white shadow-sm'
                    : 'text-[#6B7280] dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#1F2937] dark:hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#F97316]' : ''}`} />
                  <span>{t.label}</span>
                </span>
                {typeof t.count === 'number' && t.count > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : t.key === 'admin_alerts'
                          ? 'bg-[#F97316] text-white'
                          : 'bg-slate-200/70 dark:bg-slate-800 text-[#6B7280] dark:text-[#94A3B8]'
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        <div className="min-w-0 space-y-6">
          {loading || !data ? (
            <div className="h-72 rounded-2xl skeleton-shimmer" />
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
                      <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#1E3A8A] to-indigo-600 text-white flex items-center justify-center shrink-0">
                        <IndianRupee className="w-5 h-5" />
                      </span>
                    </div>
                    <div className="kartx-card p-5 flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8]">Orders (Paid / Total)</p>
                        <p className="mt-1.5 font-display text-2xl font-extrabold tabular-nums">
                          <AnimatedNumber value={data.summary.paidOrders} /> / <AnimatedNumber value={data.summary.totalOrders} />
                        </p>
                      </div>
                      <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#16A34A] to-emerald-600 text-white flex items-center justify-center shrink-0">
                        <ShoppingBag className="w-5 h-5" />
                      </span>
                    </div>
                    <div className="kartx-card p-5 flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8]">Users / Products</p>
                        <p className="mt-1.5 font-display text-2xl font-extrabold tabular-nums">
                          <AnimatedNumber value={data.summary.totalUsers} /> / <AnimatedNumber value={data.summary.totalProducts} />
                        </p>
                      </div>
                      <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0EA5E9] to-blue-600 text-white flex items-center justify-center shrink-0">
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
                      <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F97316] to-amber-500 text-white flex items-center justify-center shrink-0">
                        <AlertTriangle className="w-5 h-5" />
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="kartx-card p-6">
                      <h2 className="font-display text-sm font-bold mb-4">Top Products by Revenue</h2>
                      <div className="h-[240px]">
                        {data.topProducts.length === 0 ? (
                          <p className="text-xs text-[#6B7280] pt-16 text-center">Complete a checkout to view sales charts.</p>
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

                    <div className="kartx-card p-6">
                      <h2 className="font-display text-sm font-bold mb-4">Orders per Day</h2>
                      <div className="h-[240px]">
                        {data.dailyOrders.length === 0 ? (
                          <p className="text-xs text-[#6B7280] pt-16 text-center">No daily orders yet.</p>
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

                    <div className="kartx-card p-6">
                      <h2 className="font-display text-sm font-bold mb-4">Revenue by Category</h2>
                      <div className="h-[240px]">
                        {data.categoryBreakdown.length === 0 ? (
                          <p className="text-xs text-[#6B7280] pt-16 text-center">No paid category sales yet.</p>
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
                  tableName="users"
                  rows={data.users as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'id', label: 'ID' },
                    { key: 'displayName', label: 'Name' },
                    { key: 'email', label: 'Email' },
                    { key: 'phone', label: 'Phone' },
                    { key: 'loyaltyPoints', label: 'Points' },
                    { key: 'role', label: 'Role' },
                    { key: 'createdAt', label: 'Joined' },
                  ]}
                  onRefresh={load}
                  onRowClick={(r) => setDetailModal({ kind: 'user', row: r as unknown as AdminUserRow })}
                />
              )}

              {tab === 'products' && (
                <div className="space-y-6">
                  <form onSubmit={handleCreateProduct} className="kartx-card p-6 space-y-4">
                    <h2 className="font-display text-lg font-bold">Add New Product</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <input required value={newProd.name} onChange={(e) => setNewProd({ ...newProd, name: e.target.value })} placeholder="Product Name" className="kartx-input px-3 py-2 text-sm sm:col-span-2" />
                      <input required type="number" min={1} value={newProd.price} onChange={(e) => setNewProd({ ...newProd, price: Number(e.target.value) })} placeholder="Price (INR)" className="kartx-input px-3 py-2 text-sm" />
                      <input required type="number" min={1} value={newProd.originalPrice} onChange={(e) => setNewProd({ ...newProd, originalPrice: Number(e.target.value) })} placeholder="MRP (INR)" className="kartx-input px-3 py-2 text-sm" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <select value={newProd.category} onChange={(e) => setNewProd({ ...newProd, category: e.target.value })} className="kartx-input px-3 py-2 text-sm">
                        {PRODUCT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                      </select>
                      <input required type="number" min={0} value={newProd.stock} onChange={(e) => setNewProd({ ...newProd, stock: Number(e.target.value) })} placeholder="Stock" className="kartx-input px-3 py-2 text-sm" />
                      <input value={newProd.imageUrl} onChange={(e) => setNewProd({ ...newProd, imageUrl: e.target.value })} placeholder="Image URL (https://...)" className="kartx-input px-3 py-2 text-sm sm:col-span-2" />
                    </div>
                    <input value={newProd.specs} onChange={(e) => setNewProd({ ...newProd, specs: e.target.value })} placeholder="Specs (dot separated)" className="kartx-input w-full px-3 py-2 text-sm" />
                    <textarea required minLength={10} rows={2} value={newProd.description} onChange={(e) => setNewProd({ ...newProd, description: e.target.value })} placeholder="Product description..." className="kartx-input w-full px-3 py-2 text-sm" />
                    <button type="submit" className="kartx-btn-primary px-5 py-2.5 text-sm font-semibold">
                      Create Product
                    </button>
                  </form>

                  <SortableDataTable
                    tableName="products"
                    rows={data.products as unknown as Record<string, unknown>[]}
                    columns={[
                      { key: 'id', label: 'ID' },
                      { key: 'name', label: 'Product' },
                      { key: 'category', label: 'Category' },
                      { key: 'price', label: 'Price' },
                      { key: 'originalPrice', label: 'MRP' },
                      { key: 'stock', label: 'Stock' },
                      { key: 'rating', label: 'Rating' },
                    ]}
                    onRefresh={load}
                    onRowClick={(r) => openProductEditor(r as unknown as Product)}
                  />
                </div>
              )}

              {tab === 'categories' && (
                <SortableDataTable
                  tableName="categories"
                  rows={data.categories as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'id', label: 'ID' },
                    { key: 'name', label: 'Name' },
                    { key: 'slug', label: 'Slug' },
                    { key: 'description', label: 'Description' },
                  ]}
                  onRefresh={load}
                  onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Category Details', row: r })}
                />
              )}

              {tab === 'orders' && (
                <SortableDataTable
                  tableName="orders"
                  rows={data.orders as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'id', label: 'ID' },
                    { key: 'trackingId', label: 'Tracking' },
                    { key: 'userUid', label: 'User UID' },
                    { key: 'totalAmount', label: 'Total (INR)' },
                    { key: 'paymentStatus', label: 'Payment' },
                    { key: 'deliveryStatus', label: 'Delivery' },
                    { key: 'createdAt', label: 'Created' },
                  ]}
                  onRefresh={load}
                  onRowClick={(r) => {
                    const o = r as unknown as Order;
                    setOrderTrackLat(o.deliveryLat ?? 23.035);
                    setOrderTrackLng(o.deliveryLng ?? 72.568);
                    setDetailModal({ kind: 'order', row: o });
                  }}
                />
              )}

              {tab === 'order_tracking' && (
                <div className="space-y-6">
                  <form onSubmit={handlePushTrackingRow} className="kartx-card p-6 space-y-4">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#F97316]" />
                      <h2 className="font-display text-base font-bold">Insert Courier Tracking Event</h2>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <input required type="number" min={1} value={trackDraft.orderId} onChange={(e) => setTrackDraft({ ...trackDraft, orderId: e.target.value })} placeholder="Order ID" className="kartx-input px-3 py-2 text-sm" />
                      <select value={trackDraft.status} onChange={(e) => setTrackDraft({ ...trackDraft, status: e.target.value as (typeof DELIVERY_STEPS)[number] })} className="kartx-input px-3 py-2 text-sm">
                        {DELIVERY_STEPS.map((st) => <option key={st} value={st}>{st}</option>)}
                      </select>
                      <input required type="number" step="0.0001" value={trackDraft.lat} onChange={(e) => setTrackDraft({ ...trackDraft, lat: Number(e.target.value) })} placeholder="Latitude" className="kartx-input px-3 py-2 text-sm font-mono" />
                      <input required type="number" step="0.0001" value={trackDraft.lng} onChange={(e) => setTrackDraft({ ...trackDraft, lng: Number(e.target.value) })} placeholder="Longitude" className="kartx-input px-3 py-2 text-sm font-mono" />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-3">
                      <input required value={trackDraft.note} onChange={(e) => setTrackDraft({ ...trackDraft, note: e.target.value })} placeholder="Status note..." className="kartx-input flex-1 px-3 py-2 text-sm" />
                      <button type="submit" className="kartx-btn-accent px-5 py-2 text-sm font-semibold whitespace-nowrap">
                        Push Live Update
                      </button>
                    </div>
                  </form>

                  <SortableDataTable
                    tableName="order_tracking"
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
                    onRefresh={load}
                    onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Tracking Event', row: r })}
                  />
                </div>
              )}

              {tab === 'cart' && (
                <SortableDataTable
                  tableName="cart"
                  rows={data.cart as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'id', label: 'ID' },
                    { key: 'userUid', label: 'User UID' },
                    { key: 'productId', label: 'Product ID' },
                    { key: 'quantity', label: 'Quantity' },
                  ]}
                  onRefresh={load}
                  onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Cart Item', row: r })}
                />
              )}

              {tab === 'wishlist' && (
                <SortableDataTable
                  tableName="wishlist"
                  rows={data.wishlist as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'id', label: 'ID' },
                    { key: 'userUid', label: 'User UID' },
                    { key: 'productId', label: 'Product ID' },
                    { key: 'savedPrice', label: 'Saved Price (INR)' },
                  ]}
                  onRefresh={load}
                  onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Wishlist Item', row: r })}
                />
              )}

              {tab === 'reviews' && (
                <SortableDataTable
                  tableName="reviews"
                  rows={data.reviews as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'id', label: 'ID' },
                    { key: 'productId', label: 'Product ID' },
                    { key: 'userName', label: 'Author' },
                    { key: 'rating', label: 'Rating' },
                    { key: 'comment', label: 'Comment' },
                    { key: 'createdAt', label: 'Date' },
                  ]}
                  onRefresh={load}
                  onRowClick={(r) => setDetailModal({ kind: 'review', row: r as unknown as AdminReviewRow })}
                />
              )}

              {tab === 'addresses' && (
                <SortableDataTable
                  tableName="addresses"
                  rows={data.addresses as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'id', label: 'ID' },
                    { key: 'userUid', label: 'User UID' },
                    { key: 'label', label: 'Label' },
                    { key: 'name', label: 'Recipient' },
                    { key: 'city', label: 'City' },
                    { key: 'pin', label: 'PIN' },
                    { key: 'isDefault', label: 'Default' },
                  ]}
                  onRefresh={load}
                  onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Address Record', row: r })}
                />
              )}

              {tab === 'coupons' && (
                <SortableDataTable
                  tableName="coupons"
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
                  onRefresh={load}
                  onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Coupon Details', row: r })}
                />
              )}

              {tab === 'notifications' && (
                <SortableDataTable
                  tableName="notifications"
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
                  onRefresh={load}
                  onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Notification', row: r })}
                />
              )}

              {tab === 'help_tickets' && (
                <SortableDataTable
                  tableName="help_tickets"
                  rows={data.helpTickets as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'id', label: 'ID' },
                    { key: 'userUid', label: 'User UID' },
                    { key: 'subject', label: 'Subject' },
                    { key: 'message', label: 'Message' },
                    { key: 'status', label: 'Status' },
                    { key: 'createdAt', label: 'Created' },
                  ]}
                  onRefresh={load}
                  onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Help Ticket', row: r })}
                />
              )}

              {tab === 'call_recordings' && (
                <div className="space-y-3">
                  {data.callRecordings.length === 0 ? (
                    <div className="kartx-card p-8 text-center text-sm text-[#6B7280]">
                      No support call recordings saved yet.
                    </div>
                  ) : (
                    data.callRecordings.map((r) => (
                      <div
                        key={r.id}
                        className="kartx-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="text-sm space-y-0.5">
                          <p className="font-display font-bold">
                            Recording #{r.id} · {r.duration}s ({r.mimeType})
                            {r.ticketId ? ` · Ticket #${r.ticketId}` : ''}
                          </p>
                          {r.transcriptKeywords && (
                            <p className="text-xs font-semibold text-[#1E3A8A] dark:text-[#0EA5E9]">
                              Detected Issue: {r.transcriptKeywords}
                            </p>
                          )}
                          <p className="text-xs text-[#6B7280] tabular-nums">
                            User: {r.userUid} · {formatDateTime(r.createdAt)}
                          </p>
                        </div>
                        {audioUrls[r.id] ? (
                          <audio controls src={audioUrls[r.id]} className="h-9 w-full sm:w-72" />
                        ) : (
                          <button
                            type="button"
                            onClick={() => handlePlayRecording(r)}
                            className="kartx-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold shrink-0"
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
                  tableName="message_logs"
                  rows={data.messageLogs as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'id', label: 'ID' },
                    { key: 'channel', label: 'Channel' },
                    { key: 'recipient', label: 'Recipient' },
                    { key: 'content', label: 'Content' },
                    { key: 'status', label: 'Status' },
                    { key: 'sentAt', label: 'Sent At' },
                  ]}
                  onRefresh={load}
                  onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Message Log', row: r })}
                />
              )}

              {tab === 'tracking_sessions' && (
                <SortableDataTable
                  tableName="tracking_sessions"
                  rows={data.trackingSessions as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'id', label: 'ID' },
                    { key: 'orderId', label: 'Order ID' },
                    { key: 'courierLat', label: 'Lat' },
                    { key: 'courierLng', label: 'Lng' },
                    { key: 'etaMinutes', label: 'ETA (min)' },
                    { key: 'updatedAt', label: 'Updated' },
                  ]}
                  onRefresh={load}
                  onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Tracking Session', row: r })}
                />
              )}

              {tab === 'admin_alerts' && (
                <div className="space-y-4">
                  {unreadAlertsCount > 0 && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleMarkAllAlertsRead}
                        className="text-xs font-semibold text-[#1E3A8A] dark:text-[#0EA5E9] hover:underline cursor-pointer"
                      >
                        Mark all alerts as read
                      </button>
                    </div>
                  )}
                  <SortableDataTable
                    tableName="admin_alerts"
                    rows={liveAlerts as unknown as Record<string, unknown>[]}
                    columns={[
                      { key: 'id', label: 'ID' },
                      { key: 'type', label: 'Type' },
                      { key: 'referenceId', label: 'Ref ID' },
                      { key: 'message', label: 'Message' },
                      { key: 'read', label: 'Read' },
                      { key: 'createdAt', label: 'Created' },
                    ]}
                    onRefresh={load}
                    onRowClick={(r) => {
                      const a = r as unknown as AdminAlert;
                      if (!a.read) void handleMarkAlertRead(a.id);
                      setDetailModal({ kind: 'generic', title: 'Admin Alert', row: r });
                    }}
                  />
                </div>
              )}

              {tab === 'qa' && (
                <div className="space-y-4">
                  {data.questions.length === 0 ? (
                    <div className="kartx-card p-8 text-center text-sm text-[#6B7280]">No customer questions yet.</div>
                  ) : (
                    data.questions.map((q) => (
                      <div key={q.id} className="kartx-card p-5 space-y-3">
                        <p className="text-sm font-semibold">{q.question}</p>
                        <p className="text-xs text-[#6B7280]">Asked by {q.userName}</p>
                        {q.answer ? (
                          <p className="text-sm text-[#16A34A]">Answered: {q.answer}</p>
                        ) : (
                          <div className="flex gap-2">
                            <input
                              value={answerDrafts[q.id] ?? ''}
                              onChange={(e) => setAnswerDrafts({ ...answerDrafts, [q.id]: e.target.value })}
                              placeholder="Write answer..."
                              className="kartx-input flex-1 px-3 py-2 text-sm"
                            />
                            <button type="button" onClick={() => handleAnswer(q.id)} className="kartx-btn-primary px-4 py-2 text-xs font-semibold">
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

      {/* Interactive Detail Modal for ANY Clicked Row */}
      <AnimatePresence>
        {detailModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setDetailModal(null)}
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[85vh] overflow-y-auto kartx-card p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB] dark:border-[#334155]">
                <h2 className="font-display text-lg font-extrabold">
                  {detailModal.kind === 'order' && `Order #${detailModal.row.id} · ${detailModal.row.trackingId}`}
                  {detailModal.kind === 'product' && `Edit Product #${detailModal.row.id}`}
                  {detailModal.kind === 'user' && `User: ${detailModal.row.displayName || detailModal.row.email}`}
                  {detailModal.kind === 'review' && `Review #${detailModal.row.id}`}
                  {detailModal.kind === 'generic' && detailModal.title}
                </h2>
                <button
                  type="button"
                  onClick={() => setDetailModal(null)}
                  className="p-1.5 rounded-lg text-[#6B7280] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Order Inspector */}
              {detailModal.kind === 'order' && (
                <div className="space-y-4 text-sm">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                      <p className="text-[#6B7280]">Total</p>
                      <p className="font-bold font-mono text-sm">{formatINR(detailModal.row.totalAmount)}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                      <p className="text-[#6B7280]">Payment</p>
                      <p className="font-bold uppercase text-[#16A34A]">{detailModal.row.paymentStatus}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                      <p className="text-[#6B7280]">Delivery</p>
                      <p className="font-bold text-[#1E3A8A] dark:text-[#0EA5E9]">{detailModal.row.deliveryStatus}</p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#6B7280]">Items</p>
                    <div className="divide-y divide-[#E5E7EB] dark:divide-[#334155] border border-[#E5E7EB] dark:border-[#334155] rounded-xl">
                      {(detailModal.row.items ?? []).map((item, i) => (
                        <div key={i} className="p-3 flex items-center justify-between text-xs">
                          <span className="font-medium">{item.name} × {item.quantity}</span>
                          <span className="font-mono font-semibold">{formatINR(item.price * item.quantity)}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3 pt-2 border-t border-[#E5E7EB] dark:border-[#334155]">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#6B7280]">Update Status &amp; Push Tracking Row</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input type="number" step="0.0001" value={orderTrackLat} onChange={(e) => setOrderTrackLat(Number(e.target.value))} placeholder="Lat" className="kartx-input px-3 py-2 text-xs font-mono" />
                      <input type="number" step="0.0001" value={orderTrackLng} onChange={(e) => setOrderTrackLng(Number(e.target.value))} placeholder="Lng" className="kartx-input px-3 py-2 text-xs font-mono" />
                    </div>
                    <input value={orderTrackNote} onChange={(e) => setOrderTrackNote(e.target.value)} placeholder="Tracking note..." className="kartx-input w-full px-3 py-2 text-xs" />
                    <div className="flex flex-wrap gap-2">
                      {DELIVERY_STEPS.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => handleOrderStatus(detailModal.row.id, st, { lat: orderTrackLat, lng: orderTrackLng, note: orderTrackNote })}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                            detailModal.row.deliveryStatus === st
                              ? 'bg-[#16A34A] text-white'
                              : 'kartx-btn-secondary'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                      {detailModal.row.trackingId && (
                        <button
                          type="button"
                          onClick={() => {
                            setDetailModal(null);
                            navigate(`/track/${detailModal.row.trackingId}`);
                          }}
                          className="kartx-btn-primary px-3 py-1.5 text-xs font-semibold"
                        >
                          Open Live Map
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Product Editor */}
              {detailModal.kind === 'product' && editProd && (
                <form onSubmit={handleSaveProductEdit} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1 text-xs font-semibold">
                      <span>Name</span>
                      <input required value={editProd.name} onChange={(e) => setEditProd({ ...editProd, name: e.target.value })} className="kartx-input w-full px-3 py-2 text-sm font-normal" />
                    </label>
                    <label className="space-y-1 text-xs font-semibold">
                      <span>Category</span>
                      <select value={editProd.category} onChange={(e) => setEditProd({ ...editProd, category: e.target.value })} className="kartx-input w-full px-3 py-2 text-sm font-normal">
                        {PRODUCT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                      </select>
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <label className="space-y-1 text-xs font-semibold">
                      <span>Price (INR)</span>
                      <input required type="number" min={1} value={editProd.price} onChange={(e) => setEditProd({ ...editProd, price: Number(e.target.value) })} className="kartx-input w-full px-3 py-2 text-sm font-normal" />
                    </label>
                    <label className="space-y-1 text-xs font-semibold">
                      <span>MRP (INR)</span>
                      <input required type="number" min={1} value={editProd.originalPrice} onChange={(e) => setEditProd({ ...editProd, originalPrice: Number(e.target.value) })} className="kartx-input w-full px-3 py-2 text-sm font-normal" />
                    </label>
                    <label className="space-y-1 text-xs font-semibold">
                      <span>Stock</span>
                      <input required type="number" min={0} value={editProd.stock} onChange={(e) => setEditProd({ ...editProd, stock: Number(e.target.value) })} className="kartx-input w-full px-3 py-2 text-sm font-normal" />
                    </label>
                  </div>
                  <label className="block space-y-1 text-xs font-semibold">
                    <span>Image URL</span>
                    <input value={editProd.imageUrl} onChange={(e) => setEditProd({ ...editProd, imageUrl: e.target.value })} className="kartx-input w-full px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="block space-y-1 text-xs font-semibold">
                    <span>Description</span>
                    <textarea rows={3} value={editProd.description} onChange={(e) => setEditProd({ ...editProd, description: e.target.value })} className="kartx-input w-full px-3 py-2 text-sm font-normal" />
                  </label>
                  <div className="flex items-center justify-between pt-3">
                    <button
                      type="button"
                      onClick={() => handleDeleteProduct(editProd.id)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#DC2626] hover:bg-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Product</span>
                    </button>
                    <button type="submit" className="kartx-btn-primary inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold">
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Save Changes</span>
                    </button>
                  </div>
                </form>
              )}

              {/* User Inspector */}
              {detailModal.kind === 'user' && (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                      <p className="text-[#6B7280]">Email</p>
                      <p className="font-semibold break-all">{detailModal.row.email}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                      <p className="text-[#6B7280]">Phone / Points</p>
                      <p className="font-semibold">{detailModal.row.phone || '—'} · {detailModal.row.loyaltyPoints} pts</p>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="font-bold uppercase tracking-wider text-[#6B7280]">Orders ({userOrders(detailModal.row.uid).length})</p>
                    {userOrders(detailModal.row.uid).length === 0 ? (
                      <p className="text-[#6B7280]">No orders yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {userOrders(detailModal.row.uid).map((o) => (
                          <div key={o.id} className="p-2.5 rounded-lg border border-[#E5E7EB] dark:border-[#334155] flex justify-between">
                            <span>Order #{o.id} · {o.deliveryStatus}</span>
                            <span className="font-mono font-bold">{formatINR(o.totalAmount)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="font-bold uppercase tracking-wider text-[#6B7280] mb-1">Cart Items ({userCart(detailModal.row.uid).length})</p>
                      {userCart(detailModal.row.uid).map((c) => (
                        <p key={c.id}>Product #{c.productId} × {c.quantity}</p>
                      ))}
                    </div>
                    <div>
                      <p className="font-bold uppercase tracking-wider text-[#6B7280] mb-1">Wishlist ({userWishlist(detailModal.row.uid).length})</p>
                      {userWishlist(detailModal.row.uid).map((w) => (
                        <p key={w.id}>Product #{w.productId} ({formatINR(w.savedPrice)})</p>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Review Inspector */}
              {detailModal.kind === 'review' && (
                <div className="space-y-4 text-sm">
                  <div className="flex items-center justify-between text-xs text-[#6B7280]">
                    <span>By <strong className="text-[#1F2937] dark:text-white">{detailModal.row.userName}</strong></span>
                    <span className="text-[#F97316] font-bold">{detailModal.row.rating} ★</span>
                  </div>
                  <p className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70">{detailModal.row.comment}</p>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleDeleteReview(detailModal.row.id)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#DC2626] hover:bg-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Review</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Generic Row Inspector */}
              {detailModal.kind === 'generic' && (
                <div className="space-y-2 text-xs">
                  {Object.entries(detailModal.row).map(([k, v]) => (
                    <div key={k} className="grid grid-cols-[140px_1fr] gap-3 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                      <span className="font-mono font-semibold text-[#6B7280]">{k}</span>
                      <span className="break-all font-medium">
                        {typeof v === 'object' && v !== null ? JSON.stringify(v, null, 2) : String(v ?? '—')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Set / Change Custom Database Password Modal */}
      <AnimatePresence>
        {pwModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setPwModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm kartx-card p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-[10px] bg-gradient-to-br from-[#F97316] to-amber-500 text-white flex items-center justify-center">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <h3 className="font-display text-base font-bold">Set Database Password</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPwModalOpen(false)}
                  className="p-1.5 rounded-lg text-[#6B7280] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-[#6B7280] dark:text-[#94A3B8]">
                Set or change your custom Database Portal password. It is stored securely hashed on the server.
              </p>
              {pwError && (
                <div className="px-3 py-2 rounded-[10px] bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-[#DC2626] dark:text-red-400 font-medium">
                  {pwError}
                </div>
              )}
              <form onSubmit={handleSavePassword} className="space-y-3">
                <input
                  type="password"
                  value={curPw}
                  onChange={(e) => setCurPw(e.target.value)}
                  placeholder="Current password (optional while unlocked)"
                  className="kartx-input w-full px-3.5 py-2.5 text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  placeholder="New password (min 6 chars)"
                  className="kartx-input w-full px-3.5 py-2.5 text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  placeholder="Confirm new password"
                  className="kartx-input w-full px-3.5 py-2.5 text-sm"
                />
                <button
                  type="submit"
                  disabled={pwBusy}
                  className="kartx-btn-primary w-full py-2.5 text-sm font-semibold disabled:opacity-60"
                >
                  {pwBusy ? 'Saving...' : 'Save New Password'}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
