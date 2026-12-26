import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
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
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FolderKanban,
  Globe,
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
  Plus,
  RefreshCw,
  Repeat2,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Star,
  Tag,
  Ticket,
  Trash2,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { AdminSitePagesEditor } from '../components/AdminSitePagesEditor.tsx';
import { useApp } from '../lib/context.tsx';
import { getActiveFestivalSale, getUpcomingFestivals } from '../lib/festivals.ts';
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

type EntityId = string | number;

interface AdminUserRow {
  id: EntityId;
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
  id: EntityId;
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
  id: EntityId;
  productId: EntityId;
  userUid: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

interface AdminResellRow {
  id: EntityId;
  userUid: string;
  sellerName: string;
  productId: EntityId | null;
  resellCode: string;
  productName: string;
  category: string;
  imageUrl: string;
  description: string;
  isCustom?: boolean;
  basePrice: number;
  resellPrice: number;
  profitPerUnit: number;
  note: string;
  soldCount: number;
  totalEarned: number;
  isPublished: boolean;
  createdAt: string;
}

interface AdminBranchRow {
  id: EntityId;
  code: string;
  name: string;
  city: string;
  state: string;
  pincode: string;
  address: string;
  phone: string;
  email: string;
  hours: string;
  type: string;
  sameDayCutoff: string;
  lat: number;
  lng: number;
}

interface AdminProductRow extends Omit<Product, 'id'> {
  id: EntityId;
}

interface AdminOrderRow extends Omit<Order, 'id'> {
  id: EntityId;
}

interface AdminAlertRow extends Omit<AdminAlert, 'id' | 'referenceId'> {
  id: EntityId;
  referenceId: EntityId;
}

interface AdminQuestionRow extends Omit<ProductQuestion, 'id' | 'productId'> {
  id: EntityId;
  productId: EntityId;
}

interface AdminCallRow extends Omit<CallRecording, 'id' | 'ticketId'> {
  id: EntityId;
  ticketId: EntityId | null;
}

interface AdminTableStat {
  name: string;
  label: string;
  tab: string;
  count: number;
  ok: boolean;
  error?: string | null;
}

interface AdminPayload {
  generatedAt?: string;
  source?: string;
  supabaseHost?: string;
  tableStats?: AdminTableStat[];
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
  orders: AdminOrderRow[];
  orderTracking: Array<{
    id: EntityId;
    orderId: EntityId;
    status: string;
    locationLat: number;
    locationLng: number;
    note: string;
    timestamp: string;
  }>;
  cart: Array<{ id: EntityId; userUid: string; productId: EntityId; quantity: number }>;
  wishlist: Array<{ id: EntityId; userUid: string; productId: EntityId; savedPrice: number }>;
  reviews: AdminReviewRow[];
  addresses: AdminAddressRow[];
  categories: Category[];
  coupons: Array<{
    id: EntityId;
    code: string;
    discountPercent: number;
    maxDiscount: number;
    minOrder: number;
    expiresAt: string;
    active: boolean;
  }>;
  notifications: Array<{
    id: EntityId;
    userUid: string;
    title: string;
    message: string;
    type: string;
    read: boolean;
    createdAt: string;
  }>;
  helpTickets: HelpTicket[];
  callRecordings: AdminCallRow[];
  messageLogs: MessageLog[];
  trackingSessions: TrackingSession[];
  adminAlerts: AdminAlertRow[];
  products: AdminProductRow[];
  users: AdminUserRow[];
  questions: AdminQuestionRow[];
  resellListings?: AdminResellRow[];
  storeBranches?: AdminBranchRow[];
}

type TabKey =
  | 'analytics'
  | 'orders'
  | 'products'
  | 'categories'
  | 'resell_listings'
  | 'store_branches'
  | 'coupons'
  | 'users'
  | 'reviews'
  | 'qa'
  | 'addresses'
  | 'cart'
  | 'wishlist'
  | 'order_tracking'
  | 'tracking_sessions'
  | 'help_tickets'
  | 'call_recordings'
  | 'notifications'
  | 'message_logs'
  | 'admin_alerts'
  | 'site_pages';

type DetailModalState =
  | { kind: 'order'; row: AdminOrderRow }
  | { kind: 'product'; row: AdminProductRow }
  | { kind: 'user'; row: AdminUserRow }
  | { kind: 'review'; row: AdminReviewRow }
  | { kind: 'resell'; row: AdminResellRow }
  | { kind: 'generic'; title: string; row: Record<string, unknown> }
  | null;

interface TableColumn {
  key: string;
  label: string;
  align?: 'left' | 'right';
  format?: 'text' | 'currency' | 'date' | 'bool' | 'status' | 'mono' | 'number';
}

const CHART_COLORS = ['#1E3A8A', '#0EA5E9', '#F97316', '#16A34A', '#6366F1', '#64748B'];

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

function shortId(id: EntityId | null | undefined): string {
  const s = String(id ?? '');
  if (!s) return '—';
  if (s.length > 14 && s.includes('-')) return `${s.slice(0, 8)}…`;
  return s;
}

function formatClock(iso: string | null): string {
  if (!iso) return 'Not synced';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function statusTextClass(val: string): string {
  const lower = val.toLowerCase();
  if (
    lower === 'paid' ||
    lower === 'delivered' ||
    lower === 'published' ||
    lower === 'sent' ||
    lower === 'resolved' ||
    lower === 'active'
  ) {
    return 'text-emerald-700 dark:text-emerald-400 font-semibold';
  }
  if (
    lower === 'pending' ||
    lower === 'open' ||
    lower === 'draft' ||
    lower === 'low_stock' ||
    lower === 'packed'
  ) {
    return 'text-amber-700 dark:text-amber-400 font-semibold';
  }
  if (lower === 'failed' || lower === 'cancelled' || lower === 'hidden' || lower === 'error') {
    return 'text-red-700 dark:text-red-400 font-semibold';
  }
  if (lower === 'shipped' || lower === 'out for delivery' || lower === 'confirmed') {
    return 'text-blue-700 dark:text-sky-400 font-semibold';
  }
  return 'text-slate-700 dark:text-slate-300 font-medium';
}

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

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return fallback;
    try {
      const json = JSON.parse(text) as { error?: string; message?: string };
      return json.error || json.message || fallback;
    } catch {
      return res.status === 404
        ? 'API endpoint not deployed yet on this server. Redeploy latest code.'
        : fallback;
    }
  } catch {
    return fallback;
  }
}

function DataTable({
  tableKey,
  title,
  rows,
  columns,
  onRowClick,
  renderActions,
  emptyMessage = 'No records found.',
  refreshing,
  onRefresh,
  toolbarExtra,
}: {
  tableKey: string;
  title: string;
  rows: Record<string, unknown>[];
  columns: TableColumn[];
  onRowClick?: (row: Record<string, unknown>) => void;
  renderActions?: (row: Record<string, unknown>) => React.ReactNode;
  emptyMessage?: string;
  refreshing?: boolean;
  onRefresh: () => void;
  toolbarExtra?: React.ReactNode;
}) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState(columns[0]?.key ?? 'id');
  const [asc, setAsc] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 12;

  useEffect(() => {
    setQuery('');
    setPage(1);
    setSortKey(columns[0]?.key ?? 'id');
  }, [tableKey]); // eslint-disable-line react-hooks/exhaustive-deps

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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          <div className="relative flex-1 min-w-[180px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder={`Filter ${title.toLowerCase()}...`}
              className="w-full h-9 pl-9 pr-3 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#1E3A8A] dark:focus:border-sky-400"
            />
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
            {filtered.length} {filtered.length === 1 ? 'row' : 'rows'}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {toolbarExtra}
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => exportToCsv(`kartx_${tableKey}`, columns, filtered)}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
              <tr>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={`px-3.5 py-2.5 whitespace-nowrap font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px] ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort(col.key)}
                      className={`inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer ${
                        col.align === 'right' ? 'flex-row-reverse' : ''
                      }`}
                    >
                      <span>{col.label}</span>
                      <ArrowUpDown
                        className={`w-3 h-3 shrink-0 ${
                          sortKey === col.key ? 'text-[#1E3A8A] dark:text-sky-400' : 'opacity-40'
                        }`}
                      />
                    </button>
                  </th>
                ))}
                {renderActions && (
                  <th className="px-3.5 py-2.5 text-right whitespace-nowrap font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px]">
                    Actions
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {pageRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length + (renderActions ? 1 : 0)}
                    className="px-4 py-12 text-center text-xs text-slate-500 dark:text-slate-400"
                  >
                    {query.trim() ? 'No records match your filter.' : emptyMessage}
                  </td>
                </tr>
              ) : (
                pageRows.map((row, idx) => (
                  <tr
                    key={String(row['id'] ?? `${tableKey}-${safePage}-${idx}`)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={`h-11 transition-colors ${
                      onRowClick
                        ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    {columns.map((col) => {
                      const raw = row[col.key];
                      const isRight = col.align === 'right';
                      let content: React.ReactNode = '—';

                      if (col.format === 'currency') {
                        content = raw != null && raw !== '' ? formatINR(Number(raw)) : '—';
                      } else if (col.format === 'number') {
                        content =
                          raw != null && raw !== ''
                            ? Number(raw).toLocaleString('en-IN')
                            : '—';
                      } else if (col.format === 'date') {
                        content = raw ? formatDateTime(String(raw)) : '—';
                      } else if (col.format === 'bool') {
                        content = (
                          <span
                            className={
                              raw
                                ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                : 'text-slate-400 dark:text-slate-500'
                            }
                          >
                            {raw ? 'Yes' : 'No'}
                          </span>
                        );
                      } else if (col.format === 'status') {
                        const label = String(raw ?? '—');
                        content = <span className={statusTextClass(label)}>{label}</span>;
                      } else if (col.format === 'mono') {
                        content = shortId(raw as EntityId);
                      } else {
                        content = raw != null && raw !== '' ? String(raw) : '—';
                      }

                      return (
                        <td
                          key={col.key}
                          title={raw != null ? String(raw) : undefined}
                          className={`px-3.5 py-2.5 max-w-[260px] truncate ${
                            isRight ? 'text-right' : 'text-left'
                          } ${
                            col.format === 'currency' ||
                            col.format === 'number' ||
                            col.format === 'mono' ||
                            col.format === 'date'
                              ? 'font-mono tabular-nums text-[11px]'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {content}
                        </td>
                      );
                    })}
                    {renderActions && (
                      <td
                        className="px-3.5 py-2 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          {renderActions(row)}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
          <span className="font-mono tabular-nums">
            Showing {(safePage - 1) * pageSize + 1}–
            {Math.min(safePage * pageSize, filtered.length)} of {filtered.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 inline-flex items-center justify-center disabled:opacity-35 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 font-mono tabular-nums text-[11px]">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 inline-flex items-center justify-center disabled:opacity-35 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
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
  const { adminToken, setAdminToken, navigate, refreshProducts, showToast } = useApp();

  const [data, setData] = useState<AdminPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(false);

  const [tab, setTab] = useState<TabKey>('analytics');
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [liveAlerts, setLiveAlerts] = useState<AdminAlertRow[]>([]);
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});
  const audioUrlsRef = useRef<Record<string, string>>({});
  const [detailModal, setDetailModal] = useState<DetailModalState>(null);
  const [showCreateProd, setShowCreateProd] = useState(false);
  const [confirmDeleteProd, setConfirmDeleteProd] = useState<EntityId | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [sendingDaily, setSendingDaily] = useState(false);
  const [lastDailyResult, setLastDailyResult] = useState<string | null>(null);
  const activeFestival = useMemo(() => getActiveFestivalSale(), []);
  const nextUpcomingFestival = useMemo(() => getUpcomingFestivals(new Date(), 1)[0] ?? null, []);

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
    id: EntityId;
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
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});

  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);

  const hasAccess = Boolean(adminToken);

  const [gateLoading, setGateLoading] = useState(!hasAccess);
  const [gateMode, setGateMode] = useState<'unlock' | 'claim'>('unlock');
  const [gatePassword, setGatePassword] = useState('');
  const [gateShowPw, setGateShowPw] = useState(false);
  const [gateBusy, setGateBusy] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);
  const [gateLockSec, setGateLockSec] = useState(0);
  const [supabaseConnected, setSupabaseConnected] = useState(false);
  const [supabaseHost, setSupabaseHost] = useState('');
  const [seedingCatalog, setSeedingCatalog] = useState(false);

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
      .then(async (r) => {
        const text = await r.text();
        try {
          return JSON.parse(text);
        } catch {
          return null;
        }
      })
      .then((status) => {
        if (cancelled) return;
        if (!status || typeof status !== 'object') {
          setGateMode('unlock');
          return;
        }
        setSupabaseConnected(Boolean(status.supabaseConnected));
        setSupabaseHost(String(status.supabaseHost ?? ''));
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
    if (gateMode === 'claim' && gatePassword.length < 6) {
      setGateError('Password must be at least 6 characters.');
      return;
    }
    setGateBusy(true);
    try {
      const endpoint = gateMode === 'claim' ? '/api/admin/claim' : '/api/admin/unlock';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: gatePassword }),
      });
      const rawText = await res.text();
      let payload: Record<string, any> = {};
      let parsedJson = false;
      try {
        payload = rawText ? (JSON.parse(rawText) as Record<string, any>) : {};
        parsedJson = true;
      } catch {
        parsedJson = false;
      }
      if (!res.ok) {
        if (!parsedJson) {
          const msg =
            res.status === 404
              ? 'Admin API endpoint not deployed yet on this server. Please redeploy latest code.'
              : `Server returned an unexpected response (HTTP ${res.status}). Please try again.`;
          setGateError(msg);
          showToast(msg, 'error');
          return;
        }
        if (payload.needsSetup) {
          setGateMode('claim');
          setGateError('No database password set yet. Create your database console password below.');
          return;
        }
        if (res.status === 429 && typeof payload.retryAfterSec === 'number') {
          setGateLockSec(payload.retryAfterSec);
        }
        setGateError(payload.error ?? 'Incorrect database password.');
        showToast(payload.error ?? 'Access denied.', 'error');
        return;
      }
      if (!parsedJson || !payload.adminToken) {
        const msg = 'Admin API returned an invalid response. Please check Vercel deployment and environment variables.';
        setGateError(msg);
        showToast(msg, 'error');
        return;
      }
      setAdminToken(payload.adminToken);
      setGatePassword('');
      setGateError(null);
      setGateLockSec(0);
      showToast(
        gateMode === 'claim'
          ? 'Database password saved and portal unlocked.'
          : 'Supabase database console unlocked.',
        'success',
      );
    } catch {
      setGateError('Network error: Unable to reach server. Please check your connection and try again.');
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

  const load = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!adminToken) {
        setLoading(false);
        return;
      }
      if (opts?.silent) setRefreshing(true);
      else if (!data) setLoading(true);
      else setRefreshing(true);
      setLoadError(null);

      try {
        const res = await adminFetch('/api/admin/analytics');
        if (res.status === 401) {
          setAdminToken(null);
          setData(null);
          setLoadError(null);
          showToast('Session expired. Enter your database password to continue.', 'info');
          return;
        }
        if (!res.ok) {
          const msg = await readErrorMessage(res, `Failed to load database (HTTP ${res.status}).`);
          setLoadError(msg);
          if (!opts?.silent) showToast(msg, 'error');
          return;
        }
        const payload = (await res.json()) as AdminPayload;
        setData(payload);
        setLiveAlerts(payload.adminAlerts ?? []);
        setLastSyncedAt(payload.generatedAt ?? new Date().toISOString());
        if (opts?.silent) {
          // quiet auto-refresh
        }
      } catch {
        const msg = 'Unable to reach the database server. Check your internet connection and retry.';
        setLoadError(msg);
        if (!opts?.silent) showToast(msg, 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [adminToken, adminFetch, setAdminToken, showToast], // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(() => {
    if (adminToken) {
      void load();
    }
  }, [adminToken]); // eslint-disable-line react-hooks/exhaustive-deps

  // Optional 30s Auto-Refresh
  useEffect(() => {
    if (!adminToken || !autoRefresh) return;
    const id = window.setInterval(() => {
      void load({ silent: true });
    }, 30_000);
    return () => window.clearInterval(id);
  }, [adminToken, autoRefresh, load]);

  useEffect(() => {
    return () => {
      Object.values(audioUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  // Real-time SSE (Express) + Supabase Realtime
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
                const incoming = JSON.parse(line.slice(6)) as AdminAlertRow;
                setLiveAlerts((prev) =>
                  prev.some((a) => String(a.id) === String(incoming.id)) ? prev : [incoming, ...prev],
                );
                showToast(`Alert: ${incoming.message}`, 'info');
              }
            } else if (
              block.includes('event: admin_review') ||
              block.includes('event: admin_ticket') ||
              block.includes('event: admin_call')
            ) {
              void load({ silent: true });
            }
          }
        }
      } catch {
        // Stream closed cleanly
      }
    })();

    const sbChannel = supabase
      ? supabase
          .channel('admin-all-tables-live')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'admin_alerts' },
            () => void load({ silent: true }),
          )
          .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () =>
            void load({ silent: true }),
          )
          .on('postgres_changes', { event: '*', schema: 'public', table: 'reviews' }, () =>
            void load({ silent: true }),
          )
          .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () =>
            void load({ silent: true }),
          )
          .on('postgres_changes', { event: '*', schema: 'public', table: 'resell_listings' }, () =>
            void load({ silent: true }),
          )
          .on('postgres_changes', { event: '*', schema: 'public', table: 'help_tickets' }, () =>
            void load({ silent: true }),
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

  const handleSendDailyNotifications = useCallback(async () => {
    setSendingDaily(true);
    setLastDailyResult(null);
    try {
      const res = await adminFetch('/api/cron-daily', { method: 'POST' });
      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        sentCount?: number;
        skippedCount?: number;
        totalUsers?: number;
        error?: string;
      };
      if (!res.ok) {
        const msg = payload.error || 'Failed to send daily notifications.';
        showToast(msg, 'error');
        setLastDailyResult(msg);
        return;
      }
      const msg = `Sent to ${payload.sentCount ?? 0} user(s)${
        (payload.skippedCount ?? 0) > 0 ? ` (${payload.skippedCount} already notified today)` : ''
      }.`;
      setLastDailyResult(msg);
      showToast(`Daily notifications complete: ${msg}`, 'success');
      void load({ silent: true });
    } catch {
      showToast('Unable to trigger daily notifications.', 'error');
    } finally {
      setSendingDaily(false);
    }
  }, [adminFetch, load, showToast]);

  // Declared BEFORE the early return so React hook order stays identical when unlocking (fixes Error #310)
  const resellRows = useMemo(
    () =>
      (data?.resellListings ?? []).map((r) => ({
        ...r,
        statusLabel: r.isPublished ? 'Published' : 'Hidden',
      })),
    [data?.resellListings],
  );

  // Lock screen gate
  if (!hasAccess) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-[450px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 sm:p-8 space-y-5 shadow-lg">
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#1E3A8A] to-emerald-600 text-white flex items-center justify-center shadow-md">
              {gateMode === 'claim' ? <Database className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
            </div>
            <div>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold mb-2 ${
                  supabaseConnected
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${supabaseConnected ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                <span>
                  {supabaseConnected
                    ? `Database Connected${supabaseHost ? ` · ${supabaseHost}` : ''}`
                    : 'Database Console'}
                </span>
              </span>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {gateMode === 'claim' ? 'Set Database Password' : 'Database Console'}
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                {gateMode === 'claim'
                  ? 'Create a console password (min 6 characters) to protect and open your connected database.'
                  : 'Enter your real database password (or Admin Password) to unlock and manage live tables & operations.'}
              </p>
            </div>
          </div>

          {gateLoading ? (
            <div className="py-6 flex items-center justify-center gap-2 text-sm text-slate-500">
              <RefreshCw className="w-4 h-4 animate-spin text-[#1E3A8A] dark:text-sky-400" />
              <span>Checking database status...</span>
            </div>
          ) : (
            <form onSubmit={handleGateSubmit} className="space-y-4">
              {gateError && (
                <div className="px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 font-medium">
                  {gateError}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {gateMode === 'claim' ? 'New Console Password' : 'Supabase DB / Admin Password'}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                          ? 'Choose password (min 6 chars)'
                          : 'Enter Supabase database password'
                    }
                    className="w-full h-10 pl-9 pr-10 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-[#1E3A8A] dark:focus:border-sky-400 disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setGateShowPw((s) => !s)}
                    aria-label={gateShowPw ? 'Hide password' : 'Show password'}
                    className="p-1.5 absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  >
                    {gateShowPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={gateBusy || gateLockSec > 0}
                className="w-full h-10 rounded-lg bg-[#1E3A8A] hover:bg-[#172554] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
              >
                <Lock className="w-4 h-4" />
                <span>
                  {gateLockSec > 0
                    ? `Locked (${gateLockSec}s)`
                    : gateBusy
                      ? 'Verifying...'
                      : gateMode === 'claim'
                        ? 'Save Password & Unlock'
                        : 'Unlock Supabase Console'}
                </span>
              </button>
            </form>
          )}

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 font-semibold hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Store</span>
            </button>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Server-Verified Session</span>
            </span>
          </div>
        </div>
      </div>
    );
  }

  // Action handlers (UUID & integer safe!)
  const handleMarkAlertRead = async (id: EntityId) => {
    const res = await adminFetch(`/api/admin/alerts/${encodeURIComponent(String(id))}/read`, {
      method: 'PATCH',
    });
    if (res.ok) {
      setLiveAlerts((prev) =>
        prev.map((a) => (String(a.id) === String(id) ? { ...a, read: true } : a)),
      );
    } else {
      showToast(await readErrorMessage(res, 'Could not mark alert read.'), 'error');
    }
  };

  const handleMarkAllAlertsRead = async () => {
    const res = await adminFetch('/api/admin/alerts/read-all', { method: 'POST' });
    if (res.ok) {
      setLiveAlerts((prev) => prev.map((a) => ({ ...a, read: true })));
      showToast('All alerts marked as read.', 'success');
    } else {
      showToast(await readErrorMessage(res, 'Could not mark alerts read.'), 'error');
    }
  };

  const handleDeleteReview = async (reviewId: EntityId) => {
    setBusyAction(true);
    try {
      const res = await adminFetch(`/api/admin/reviews/${encodeURIComponent(String(reviewId))}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        showToast('Review deleted.', 'info');
        setDetailModal(null);
        await load({ silent: true });
      } else {
        showToast(await readErrorMessage(res, 'Could not delete review.'), 'error');
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handlePlayRecording = async (rec: AdminCallRow) => {
    const key = String(rec.id);
    if (audioUrls[key]) return;
    if (rec.recordingUrl.startsWith('https://')) {
      setAudioUrls((prev) => ({ ...prev, [key]: rec.recordingUrl }));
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
      audioUrlsRef.current[key] = url;
      setAudioUrls((prev) => ({ ...prev, [key]: url }));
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
    setPwBusy(true);
    try {
      const res = await adminFetch('/api/admin/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: curPw, newPassword: newPw }),
      });
      const msg = res.ok ? null : await readErrorMessage(res, 'Unable to update password.');
      if (!res.ok) {
        setPwError(msg);
        showToast(msg ?? 'Unable to update password.', 'error');
        return;
      }
      showToast('Database password updated.', 'success');
      setPwModalOpen(false);
      setCurPw('');
      setNewPw('');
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
      setAutoRefresh(false);
      showToast('Database console locked.', 'info');
    }
  };

  const handleSeedCatalog = async () => {
    setSeedingCatalog(true);
    try {
      const res = await adminFetch('/api/admin/seed-catalog', { method: 'POST' });
      const payload = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) {
        showToast(payload.error ?? 'Could not sync 480 products.', 'error');
        return;
      }
      showToast(payload.message ?? '480 catalog products synced!', 'success');
      await Promise.all([load({ silent: true }), refreshProducts()]);
    } catch {
      showToast('Network error while syncing catalog.', 'error');
    } finally {
      setSeedingCatalog(false);
    }
  };

  const handleCreateProduct = async (e: FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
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
        setShowCreateProd(false);
        showToast('Product created in database.', 'success');
        await Promise.all([load({ silent: true }), refreshProducts()]);
      } else {
        showToast(await readErrorMessage(res, 'Could not create product.'), 'error');
      }
    } finally {
      setBusyAction(false);
    }
  };

  const openProductEditor = (p: AdminProductRow) => {
    setConfirmDeleteProd(null);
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
    setBusyAction(true);
    try {
      const res = await adminFetch(`/api/admin/products/${encodeURIComponent(String(editProd.id))}`, {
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
        showToast('Product updated.', 'success');
        setDetailModal(null);
        setEditProd(null);
        await Promise.all([load({ silent: true }), refreshProducts()]);
      } else {
        showToast(await readErrorMessage(res, 'Could not update product.'), 'error');
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteProduct = async (productId: EntityId) => {
    setBusyAction(true);
    try {
      const res = await adminFetch(`/api/admin/products/${encodeURIComponent(String(productId))}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        showToast('Product deleted.', 'info');
        setDetailModal(null);
        setEditProd(null);
        setConfirmDeleteProd(null);
        await Promise.all([load({ silent: true }), refreshProducts()]);
      } else {
        showToast(await readErrorMessage(res, 'Could not delete product.'), 'error');
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleOrderStatus = async (
    orderId: EntityId,
    status: string,
    extra?: { lat?: number; lng?: number; note?: string },
  ) => {
    setBusyAction(true);
    try {
      const res = await adminFetch(
        `/api/admin/orders/${encodeURIComponent(String(orderId))}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status, ...extra }),
        },
      );
      if (res.ok) {
        showToast(`Order #${shortId(orderId)} updated to ${status}.`, 'success');
        await load({ silent: true });
        setDetailModal((cur) =>
          cur?.kind === 'order' && String(cur.row.id) === String(orderId)
            ? { kind: 'order', row: { ...cur.row, deliveryStatus: status } }
            : cur,
        );
      } else {
        showToast(await readErrorMessage(res, 'Could not update order status.'), 'error');
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handlePushTrackingRow = async (e: FormEvent) => {
    e.preventDefault();
    const id = trackDraft.orderId.trim();
    if (!id) {
      showToast('Enter a valid Order ID.', 'error');
      return;
    }
    await handleOrderStatus(id, trackDraft.status, {
      lat: Number(trackDraft.lat),
      lng: Number(trackDraft.lng),
      note: trackDraft.note,
    });
  };

  const handleAnswer = async (qId: EntityId) => {
    const key = String(qId);
    const answer = answerDrafts[key]?.trim();
    if (!answer) return;
    setBusyAction(true);
    try {
      const res = await adminFetch(
        `/api/admin/questions/${encodeURIComponent(key)}/answer`,
        {
          method: 'PATCH',
          body: JSON.stringify({ answer }),
        },
      );
      if (res.ok) {
        showToast('Answer published.', 'success');
        setAnswerDrafts((d) => ({ ...d, [key]: '' }));
        await load({ silent: true });
      } else {
        showToast(await readErrorMessage(res, 'Could not save answer.'), 'error');
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleResellPublish = async (row: AdminResellRow) => {
    setBusyAction(true);
    try {
      const res = await adminFetch(
        `/api/admin/resell/${encodeURIComponent(String(row.id))}/publish`,
        {
          method: 'PATCH',
          body: JSON.stringify({ isPublished: !row.isPublished }),
        },
      );
      if (res.ok) {
        showToast(
          !row.isPublished ? 'Resell listing published live.' : 'Resell listing hidden.',
          'success',
        );
        setDetailModal((cur) =>
          cur?.kind === 'resell' && String(cur.row.id) === String(row.id)
            ? { kind: 'resell', row: { ...cur.row, isPublished: !row.isPublished } }
            : cur,
        );
        await load({ silent: true });
      } else {
        showToast(await readErrorMessage(res, 'Could not update listing status.'), 'error');
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteResell = async (id: EntityId) => {
    setBusyAction(true);
    try {
      const res = await adminFetch(`/api/admin/resell/${encodeURIComponent(String(id))}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        showToast('Resell listing deleted.', 'info');
        setDetailModal(null);
        await load({ silent: true });
      } else {
        showToast(await readErrorMessage(res, 'Could not delete resell listing.'), 'error');
      }
    } finally {
      setBusyAction(false);
    }
  };

  const navGroups: Array<{
    title: string;
    items: Array<{ key: TabKey; label: string; icon: typeof BarChart3; count?: number; urgent?: boolean }>;
  }> = [
    {
      title: 'Overview',
      items: [{ key: 'analytics', label: 'Analytics', icon: BarChart3 }],
    },
    {
      title: 'Commerce',
      items: [
        { key: 'orders', label: 'Orders', icon: ShoppingBag, count: data?.orders.length },
        { key: 'products', label: 'Products', icon: Package, count: data?.products.length },
        { key: 'categories', label: 'Categories', icon: FolderKanban, count: data?.categories.length },
        { key: 'resell_listings', label: 'Resell Listings', icon: Repeat2, count: data?.resellListings?.length ?? 0 },
        { key: 'store_branches', label: 'Store Branches', icon: Building2, count: data?.storeBranches?.length ?? 0 },
        { key: 'coupons', label: 'Coupons', icon: Tag, count: data?.coupons.length },
      ],
    },
    {
      title: 'Customers',
      items: [
        { key: 'users', label: 'Users', icon: Users, count: data?.users.length },
        { key: 'reviews', label: 'Reviews', icon: Star, count: data?.reviews.length },
        { key: 'qa', label: 'Product Q&A', icon: HelpCircle, count: data?.questions.length },
        { key: 'addresses', label: 'Addresses', icon: Home, count: data?.addresses.length },
        { key: 'cart', label: 'Carts', icon: ShoppingCart, count: data?.cart.length },
        { key: 'wishlist', label: 'Wishlists', icon: Heart, count: data?.wishlist.length },
      ],
    },
    {
      title: 'Support & Ops',
      items: [
        { key: 'order_tracking', label: 'Order Tracking', icon: Truck, count: data?.orderTracking.length },
        { key: 'tracking_sessions', label: 'Tracking Sessions', icon: Activity, count: data?.trackingSessions.length },
        { key: 'help_tickets', label: 'Help Tickets', icon: Ticket, count: data?.helpTickets.length },
        { key: 'call_recordings', label: 'Call Recordings', icon: Mic, count: data?.callRecordings.length },
        { key: 'notifications', label: 'Notifications', icon: Bell, count: data?.notifications.length },
        { key: 'message_logs', label: 'Message Logs', icon: MessageSquare, count: data?.messageLogs.length },
        {
          key: 'admin_alerts',
          label: 'Admin Alerts',
          icon: ShieldAlert,
          count: unreadAlertsCount || undefined,
          urgent: unreadAlertsCount > 0,
        },
        { key: 'site_pages', label: 'Site Pages', icon: FileText },
      ],
    },
  ];

  const activeItem = navGroups.flatMap((g) => g.items).find((i) => i.key === tab);
  const userOrders = (uid: string) => (data?.orders ?? []).filter((o) => o.userUid === uid);
  const userCart = (uid: string) => (data?.cart ?? []).filter((c) => c.userUid === uid);
  const userWishlist = (uid: string) => (data?.wishlist ?? []).filter((w) => w.userUid === uid);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
      {/* Top Console Header */}
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Database className="w-3.5 h-3.5 shrink-0 text-[#1E3A8A] dark:text-sky-400" />
            <span className="font-semibold uppercase tracking-wider text-[11px]">
              Database Console
            </span>
            {data?.source === 'supabase' && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span>LIVE SUPABASE{data.supabaseHost ? ` · ${data.supabaseHost}` : ''}</span>
              </span>
            )}
            {data?.source && data.source !== 'supabase' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="capitalize font-mono text-[11px]">{data.source}</span>
              </>
            )}
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
            {activeItem?.label ?? 'Kartx Admin'}
          </h1>
          <div className="mt-1 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[11px]">
              <Clock className="w-3 h-3 shrink-0" />
              Last synced: {formatClock(lastSyncedAt)}
            </span>
            {data && (
              <span className="font-mono tabular-nums text-[11px]">
                {data.products.length} products · {data.orders.length} orders · {data.users.length} users
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => void handleSeedCatalog()}
            disabled={seedingCatalog || loading}
            className="h-9 px-3 rounded-lg border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 transition-colors"
          >
            <Database className={`w-3.5 h-3.5 shrink-0 ${seedingCatalog ? 'animate-pulse' : ''}`} />
            <span>{seedingCatalog ? 'Syncing 480...' : 'Sync 480 Products'}</span>
          </button>

          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              autoRefresh
                ? 'border-[#1E3A8A] bg-[#1E3A8A]/10 text-[#1E3A8A] dark:border-sky-400 dark:bg-sky-400/15 dark:text-sky-300'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Activity className="w-3.5 h-3.5 shrink-0" />
            <span>Auto 30s: {autoRefresh ? 'On' : 'Off'}</span>
          </button>

          <button
            type="button"
            onClick={() => void load()}
            disabled={refreshing || loading}
            className="h-9 px-3.5 rounded-lg bg-[#1E3A8A] hover:bg-[#172554] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${refreshing || loading ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setAlertsOpen((o) => !o)}
              aria-label="Toggle live alerts"
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 shrink-0" />
              <span>Alerts</span>
              {unreadAlertsCount > 0 && (
                <span className="font-mono tabular-nums text-[11px] font-bold text-[#EA580C] dark:text-orange-400">
                  {unreadAlertsCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {alertsOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg z-30 overflow-hidden"
                >
                  <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="font-display text-xs font-bold text-slate-900 dark:text-white">
                      Admin Alerts
                    </span>
                    {unreadAlertsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleMarkAllAlertsRead()}
                        className="text-[11px] font-semibold text-[#1E3A8A] dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {liveAlerts.length === 0 ? (
                      <p className="p-4 text-xs text-slate-500 text-center">No alerts yet.</p>
                    ) : (
                      liveAlerts.slice(0, 12).map((a) => (
                        <button
                          key={String(a.id)}
                          type="button"
                          onClick={() => void handleMarkAlertRead(a.id)}
                          className={`w-full text-left px-4 py-2.5 text-xs space-y-0.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/70 ${
                            a.read ? 'opacity-65' : 'bg-amber-50/60 dark:bg-amber-950/20'
                          }`}
                        >
                          <p className="font-semibold text-slate-900 dark:text-white leading-snug">
                            {a.message}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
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

          <button
            type="button"
            onClick={() => {
              setPwError(null);
              setCurPw('');
              setNewPw('');
              setPwModalOpen(true);
            }}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5 shrink-0" />
            <span>Password</span>
          </button>

          <button
            type="button"
            onClick={() => void handleLock()}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>Lock</span>
          </button>
        </div>
      </header>

      {/* Error Banner (never silent!) */}
      {loadError && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-red-800 dark:text-red-300">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Database Sync Failed</p>
              <p className="mt-0.5">{loadError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="h-8 px-3 rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-red-950 text-red-700 dark:text-red-200 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer hover:bg-red-50"
          >
            Retry Now
          </button>
        </div>
      )}

      {/* Main Layout: Sidebar + Content */}
      <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] gap-6 items-start">
        {/* Desktop Grouped Sidebar + Mobile Horizontal Rail */}
        <aside className="lg:sticky lg:top-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 lg:p-3 overflow-x-auto lg:overflow-y-auto lg:max-h-[calc(100vh-120px)] no-scrollbar">
          <nav className="flex lg:flex-col gap-1 lg:gap-4" aria-label="Database tables">
            {navGroups.map((group) => (
              <div key={group.title} className="flex lg:flex-col gap-1 shrink-0">
                <p className="hidden lg:block px-2.5 pb-1 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                  {group.title}
                </p>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setTab(item.key)}
                      className={`h-9 px-2.5 rounded-lg flex items-center justify-between gap-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors text-left ${
                        active
                          ? 'bg-[#1E3A8A] text-white font-semibold'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white' : 'text-slate-400 dark:text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.count === 'number' && (
                        <span
                          className={`font-mono tabular-nums text-[10px] shrink-0 ${
                            active
                              ? 'text-white/80'
                              : item.urgent
                                ? 'text-[#EA580C] dark:text-orange-400 font-bold'
                                : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </aside>

        {/* Workspace Area */}
        <main className="min-w-0 space-y-5">
          {loading && !data ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-24 rounded-xl skeleton-shimmer" />
                ))}
              </div>
              <div className="h-72 rounded-xl skeleton-shimmer" />
            </div>
          ) : !data ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
              <Database className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                No database snapshot loaded
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Click refresh to fetch the latest records from your connected database.
              </p>
              <button
                type="button"
                onClick={() => void load()}
                className="h-9 px-4 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Load Database</span>
              </button>
            </div>
          ) : (
            <>
              {tab === 'analytics' && (
                <div className="space-y-5">
                  {/* Flat Hairline KPI Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <span>Verified Revenue</span>
                        <IndianRupee className="w-4 h-4 text-[#1E3A8A] dark:text-sky-400 shrink-0" />
                      </div>
                      <p className="font-mono text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
                        {formatINR(data.summary.totalRevenue)}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        From {data.summary.paidOrders} paid orders
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <span>Total Orders</span>
                        <ShoppingBag className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      </div>
                      <p className="font-mono text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
                        {data.summary.totalOrders.toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {data.summary.paidOrders} paid · {Math.max(0, data.summary.totalOrders - data.summary.paidOrders)} pending
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <span>Users &amp; Products</span>
                        <Users className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                      </div>
                      <p className="font-mono text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
                        {data.summary.totalUsers} <span className="text-slate-300 dark:text-slate-600 font-normal">/</span> {data.summary.totalProducts}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {(data.resellListings ?? []).length} resell · {(data.storeBranches ?? []).length} branches
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <span>Attention Needed</span>
                        <AlertTriangle className="w-4 h-4 text-[#EA580C] dark:text-orange-400 shrink-0" />
                      </div>
                      <p className="font-mono text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
                        {data.summary.lowStockCount} <span className="text-slate-300 dark:text-slate-600 font-normal">/</span> {unreadAlertsCount}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Low stock items / unread alerts
                      </p>
                    </div>
                  </div>

                  {/* Store Automation & Live Customer Activity */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4">
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-[#F97316]" />
                            Auto Festival Sales &amp; Daily Push
                          </h2>
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                            Auto Active
                          </span>
                        </div>
                        {activeFestival ? (
                          <div className="rounded-lg border border-orange-200/80 dark:border-orange-900/50 bg-orange-50/60 dark:bg-orange-950/20 p-3 space-y-1">
                            <p className="text-xs font-bold text-slate-900 dark:text-white">
                              LIVE: {activeFestival.name}
                            </p>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300">
                              Code <span className="font-mono font-bold text-[#EA580C]">{activeFestival.code}</span> · {activeFestival.discountPercent}% off (max ₹{activeFestival.maxDiscount})
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Ends {formatDateTime(activeFestival.endsAt)}
                            </p>
                          </div>
                        ) : (
                          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3 space-y-1">
                            <p className="text-xs font-bold text-slate-900 dark:text-white">
                              Next Auto-Sale: {nextUpcomingFestival?.name ?? 'Weekend Flash Sale'}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {nextUpcomingFestival
                                ? `Starts automatically in ${nextUpcomingFestival.daysAway} day(s) with code ${nextUpcomingFestival.code}`
                                : 'Automatically switches on every Sat–Sun & Indian festival.'}
                            </p>
                          </div>
                        )}
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Vercel Cron sends automatic daily offer notifications to registered users every morning at 8:30 AM IST.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={handleSendDailyNotifications}
                          disabled={sendingDaily}
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#172D6B] text-white text-xs font-bold transition-colors disabled:opacity-60 cursor-pointer"
                        >
                          <Bell className="w-3.5 h-3.5" />
                          {sendingDaily ? 'Sending notifications...' : 'Send Daily Offer Notifications Now'}
                        </button>
                        {lastDailyResult && (
                          <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 text-center">
                            {lastDailyResult}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <Activity className="w-4 h-4 text-[#1E3A8A] dark:text-sky-400" />
                          Live Customer Activity Feed
                        </h2>
                        <button
                          type="button"
                          onClick={() => void load({ silent: true })}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A8A] dark:text-sky-400 hover:underline cursor-pointer"
                        >
                          <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
                          Refresh
                        </button>
                      </div>
                      {liveAlerts.length === 0 ? (
                        <p className="text-xs text-slate-400 py-8 text-center">
                          Customer logins, cart adds, wishlists, spins, coupons, reseller shops &amp; orders will appear here live.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[210px] overflow-y-auto pr-1">
                          {liveAlerts.slice(0, 8).map((alert) => (
                            <div key={String(alert.id)} className="py-2.5 flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-slate-800 dark:text-slate-100 break-words">
                                  {alert.message}
                                </p>
                                <p className="text-[10px] text-slate-400 uppercase tracking-wider mt-0.5">
                                  {alert.type} · {formatDateTime(alert.createdAt)}
                                </p>
                              </div>
                              {!alert.read && (
                                <span className="shrink-0 mt-1 w-2 h-2 rounded-full bg-[#F97316]" />
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Charts */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                      <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-4">
                        Top Products by Revenue
                      </h2>
                      <div className="h-[220px]">
                        {data.topProducts.length === 0 ? (
                          <p className="text-xs text-slate-400 pt-20 text-center">
                            No paid product sales yet.
                          </p>
                        ) : (
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={data.topProducts}>
                              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                              <YAxis tick={{ fontSize: 10 }} />
                              <Tooltip />
                              <Bar dataKey="revenue" fill="#1E3A8A" radius={[4, 4, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                      <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-4">
                        Orders Over Time
                      </h2>
                      <div className="h-[220px]">
                        {data.dailyOrders.length === 0 ? (
                          <p className="text-xs text-slate-400 pt-20 text-center">
                            No daily order activity yet.
                          </p>
                        ) : (
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={data.dailyOrders}>
                              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                              <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                              <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                              <Tooltip />
                              <Line
                                type="monotone"
                                dataKey="orders"
                                stroke="#EA580C"
                                strokeWidth={2}
                                dot={{ r: 3 }}
                              />
                            </LineChart>
                          </ResponsiveContainer>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                      <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-4">
                        Revenue by Category
                      </h2>
                      <div className="h-[220px]">
                        {data.categoryBreakdown.length === 0 ? (
                          <p className="text-xs text-slate-400 pt-20 text-center">
                            No paid category sales yet.
                          </p>
                        ) : (
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={data.categoryBreakdown}
                                dataKey="revenue"
                                nameKey="category"
                                outerRadius={76}
                                label
                              >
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

                  {/* 19-Table Supabase Schema Inspector */}
                  {Array.isArray(data.tableStats) && data.tableStats.length > 0 && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                            Supabase Schema Inspector ({data.tableStats.length} Tables)
                          </h2>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Click any table below to inspect live rows, export CSV, or run updates.
                          </p>
                        </div>
                        <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
                          {data.tableStats.filter((t) => t.ok).length}/{data.tableStats.length} Online
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                        {data.tableStats.map((tbl) => (
                          <button
                            key={tbl.name}
                            type="button"
                            onClick={() => setTab(tbl.tab as TabKey)}
                            className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#1E3A8A] dark:hover:border-sky-400 bg-slate-50/70 dark:bg-slate-950/60 text-left transition-colors cursor-pointer group"
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate group-hover:text-[#1E3A8A] dark:group-hover:text-sky-400">
                                {tbl.name}
                              </span>
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  tbl.ok ? 'bg-emerald-500' : 'bg-amber-500'
                                }`}
                                title={tbl.error || 'Online'}
                              />
                            </div>
                            <p className="mt-1 font-mono text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                              {tbl.count.toLocaleString('en-IN')}
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              {tbl.ok ? tbl.label : 'Schema missing'}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Quick Recent Orders */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                        Recent Orders
                      </h2>
                      <button
                        type="button"
                        onClick={() => setTab('orders')}
                        className="text-xs font-semibold text-[#1E3A8A] dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        View all orders
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-100 dark:border-slate-800 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          <tr>
                            <th className="px-4 py-2.5">Order</th>
                            <th className="px-4 py-2.5">Tracking</th>
                            <th className="px-4 py-2.5">Payment</th>
                            <th className="px-4 py-2.5">Delivery</th>
                            <th className="px-4 py-2.5 text-right">Amount</th>
                            <th className="px-4 py-2.5">Created</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                          {data.orders.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                                No orders placed yet.
                              </td>
                            </tr>
                          ) : (
                            data.orders.slice(0, 6).map((o) => (
                              <tr
                                key={String(o.id)}
                                onClick={() => {
                                  setOrderTrackLat(o.deliveryLat ?? 23.035);
                                  setOrderTrackLng(o.deliveryLng ?? 72.568);
                                  setDetailModal({ kind: 'order', row: o });
                                }}
                                className="h-11 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                              >
                                <td className="px-4 py-2 font-mono text-[11px]">{shortId(o.id)}</td>
                                <td className="px-4 py-2 font-mono text-[11px]">{o.trackingId ?? '—'}</td>
                                <td className={`px-4 py-2 ${statusTextClass(o.paymentStatus)}`}>
                                  {o.paymentStatus}
                                </td>
                                <td className={`px-4 py-2 ${statusTextClass(o.deliveryStatus)}`}>
                                  {o.deliveryStatus}
                                </td>
                                <td className="px-4 py-2 text-right font-mono tabular-nums font-semibold">
                                  {formatINR(o.totalAmount)}
                                </td>
                                <td className="px-4 py-2 font-mono text-[11px] text-slate-500">
                                  {formatDateTime(o.createdAt)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {tab === 'orders' && (
                <DataTable
                  tableKey="orders"
                  title="Orders"
                  rows={data.orders as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'id', label: 'ID', format: 'mono' },
                    { key: 'trackingId', label: 'Tracking', format: 'mono' },
                    { key: 'userUid', label: 'Customer UID', format: 'mono' },
                    { key: 'paymentStatus', label: 'Payment', format: 'status' },
                    { key: 'deliveryStatus', label: 'Delivery', format: 'status' },
                    { key: 'totalAmount', label: 'Total', align: 'right', format: 'currency' },
                    { key: 'createdAt', label: 'Created', format: 'date' },
                  ]}
                  refreshing={refreshing}
                  onRefresh={() => void load()}
                  onRowClick={(r) => {
                    const o = r as unknown as AdminOrderRow;
                    setOrderTrackLat(o.deliveryLat ?? 23.035);
                    setOrderTrackLng(o.deliveryLng ?? 72.568);
                    setDetailModal({ kind: 'order', row: o });
                  }}
                />
              )}

              {tab === 'products' && (
                <div className="space-y-4">
                  <AnimatePresence>
                    {showCreateProd && (
                      <motion.form
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        onSubmit={handleCreateProduct}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
                      >
                        <div className="flex items-center justify-between">
                          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                            Add New Product
                          </h2>
                          <button
                            type="button"
                            onClick={() => setShowCreateProd(false)}
                            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                          <input
                            required
                            value={newProd.name}
                            onChange={(e) => setNewProd({ ...newProd, name: e.target.value })}
                            placeholder="Product Name"
                            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:col-span-2"
                          />
                          <input
                            required
                            type="number"
                            min={1}
                            value={newProd.price}
                            onChange={(e) => setNewProd({ ...newProd, price: Number(e.target.value) })}
                            placeholder="Price (INR)"
                            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                          />
                          <input
                            required
                            type="number"
                            min={1}
                            value={newProd.originalPrice}
                            onChange={(e) =>
                              setNewProd({ ...newProd, originalPrice: Number(e.target.value) })
                            }
                            placeholder="MRP (INR)"
                            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                          <select
                            value={newProd.category}
                            onChange={(e) => setNewProd({ ...newProd, category: e.target.value })}
                            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                          >
                            {PRODUCT_CATEGORIES.map((c) => (
                              <option key={c}>{c}</option>
                            ))}
                          </select>
                          <input
                            required
                            type="number"
                            min={0}
                            value={newProd.stock}
                            onChange={(e) => setNewProd({ ...newProd, stock: Number(e.target.value) })}
                            placeholder="Stock"
                            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                          />
                          <input
                            value={newProd.imageUrl}
                            onChange={(e) => setNewProd({ ...newProd, imageUrl: e.target.value })}
                            placeholder="Image URL (https://...)"
                            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:col-span-2"
                          />
                        </div>
                        <input
                          value={newProd.specs}
                          onChange={(e) => setNewProd({ ...newProd, specs: e.target.value })}
                          placeholder="Key specs (dot separated)"
                          className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                        />
                        <textarea
                          required
                          minLength={5}
                          rows={2}
                          value={newProd.description}
                          onChange={(e) => setNewProd({ ...newProd, description: e.target.value })}
                          placeholder="Product description..."
                          className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowCreateProd(false)}
                            className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={busyAction}
                            className="h-9 px-4 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                          >
                            {busyAction ? 'Saving...' : 'Create Product'}
                          </button>
                        </div>
                      </motion.form>
                    )}
                  </AnimatePresence>

                  <DataTable
                    tableKey="products"
                    title="Products"
                    rows={data.products as unknown as Record<string, unknown>[]}
                    columns={[
                      { key: 'id', label: 'ID', format: 'mono' },
                      { key: 'name', label: 'Name' },
                      { key: 'category', label: 'Category' },
                      { key: 'price', label: 'Price', align: 'right', format: 'currency' },
                      { key: 'originalPrice', label: 'MRP', align: 'right', format: 'currency' },
                      { key: 'stock', label: 'Stock', align: 'right', format: 'number' },
                      { key: 'rating', label: 'Rating', align: 'right', format: 'number' },
                    ]}
                    refreshing={refreshing}
                    onRefresh={() => void load()}
                    onRowClick={(r) => openProductEditor(r as unknown as AdminProductRow)}
                    toolbarExtra={
                      <button
                        type="button"
                        onClick={() => setShowCreateProd((v) => !v)}
                        className="h-9 px-3 rounded-lg bg-[#EA580C] hover:bg-[#c2410c] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        <span>Add Product</span>
                      </button>
                    }
                    renderActions={(r) => (
                      <button
                        type="button"
                        onClick={() => openProductEditor(r as unknown as AdminProductRow)}
                        className="h-7 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    )}
                  />
                </div>
              )}

              {tab === 'categories' && (
                <DataTable
                  tableKey="categories"
                  title="Categories"
                  rows={data.categories as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'id', label: 'ID', format: 'mono' },
                    { key: 'name', label: 'Name' },
                    { key: 'slug', label: 'Slug', format: 'mono' },
                    { key: 'description', label: 'Description' },
                  ]}
                  refreshing={refreshing}
                  onRefresh={() => void load()}
                  onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Category Details', row: r })}
                />
              )}

              {tab === 'resell_listings' && (
                <DataTable
                  tableKey="resell_listings"
                  title="Resell Listings"
                  rows={resellRows as unknown as Record<string, unknown>[]}
                  emptyMessage="No reseller listings yet. Sellers can add custom or catalog products from the Reseller Hub."
                  columns={[
                    { key: 'resellCode', label: 'Code', format: 'mono' },
                    { key: 'productName', label: 'Product' },
                    { key: 'sellerName', label: 'Seller' },
                    { key: 'category', label: 'Category' },
                    { key: 'basePrice', label: 'Base', align: 'right', format: 'currency' },
                    { key: 'resellPrice', label: 'Sell Price', align: 'right', format: 'currency' },
                    { key: 'soldCount', label: 'Sold', align: 'right', format: 'number' },
                    { key: 'statusLabel', label: 'Status', format: 'status' },
                  ]}
                  refreshing={refreshing}
                  onRefresh={() => void load()}
                  onRowClick={(r) => setDetailModal({ kind: 'resell', row: r as unknown as AdminResellRow })}
                  renderActions={(r) => {
                    const row = r as unknown as AdminResellRow;
                    return (
                      <>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleToggleResellPublish(row)}
                          className="h-7 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                        >
                          {row.isPublished ? 'Hide' : 'Publish'}
                        </button>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleDeleteResell(row.id)}
                          aria-label="Delete listing"
                          className="h-7 w-7 rounded-md border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    );
                  }}
                />
              )}

              {tab === 'store_branches' && (
                <DataTable
                  tableKey="store_branches"
                  title="Store Branches"
                  rows={(data.storeBranches ?? []) as unknown as Record<string, unknown>[]}
                  emptyMessage="No store branches found."
                  columns={[
                    { key: 'code', label: 'Code', format: 'mono' },
                    { key: 'name', label: 'Branch Name' },
                    { key: 'city', label: 'City' },
                    { key: 'state', label: 'State' },
                    { key: 'pincode', label: 'PIN', format: 'mono' },
                    { key: 'type', label: 'Type' },
                    { key: 'sameDayCutoff', label: 'Cutoff' },
                  ]}
                  refreshing={refreshing}
                  onRefresh={() => void load()}
                  onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Store Branch', row: r })}
                />
              )}

              {tab === 'coupons' && (
                <DataTable
                  tableKey="coupons"
                  title="Coupons"
                  rows={data.coupons as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'code', label: 'Code', format: 'mono' },
                    { key: 'discountPercent', label: '% Off', align: 'right', format: 'number' },
                    { key: 'maxDiscount', label: 'Max Discount', align: 'right', format: 'currency' },
                    { key: 'minOrder', label: 'Min Order', align: 'right', format: 'currency' },
                    { key: 'active', label: 'Active', format: 'bool' },
                    { key: 'expiresAt', label: 'Expires', format: 'date' },
                  ]}
                  refreshing={refreshing}
                  onRefresh={() => void load()}
                  onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Coupon Details', row: r })}
                />
              )}

              {tab === 'users' && (
                <DataTable
                  tableKey="users"
                  title="Users"
                  rows={data.users as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'id', label: 'ID', format: 'mono' },
                    { key: 'displayName', label: 'Name' },
                    { key: 'email', label: 'Email' },
                    { key: 'phone', label: 'Phone', format: 'mono' },
                    { key: 'loyaltyPoints', label: 'Points', align: 'right', format: 'number' },
                    { key: 'role', label: 'Role', format: 'status' },
                    { key: 'createdAt', label: 'Joined', format: 'date' },
                  ]}
                  refreshing={refreshing}
                  onRefresh={() => void load()}
                  onRowClick={(r) => setDetailModal({ kind: 'user', row: r as unknown as AdminUserRow })}
                />
              )}

              {tab === 'reviews' && (
                <DataTable
                  tableKey="reviews"
                  title="Reviews"
                  rows={data.reviews as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'id', label: 'ID', format: 'mono' },
                    { key: 'productId', label: 'Product', format: 'mono' },
                    { key: 'userName', label: 'Author' },
                    { key: 'rating', label: 'Rating', align: 'right', format: 'number' },
                    { key: 'comment', label: 'Comment' },
                    { key: 'createdAt', label: 'Date', format: 'date' },
                  ]}
                  refreshing={refreshing}
                  onRefresh={() => void load()}
                  onRowClick={(r) => setDetailModal({ kind: 'review', row: r as unknown as AdminReviewRow })}
                  renderActions={(r) => (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleDeleteReview((r as unknown as AdminReviewRow).id)}
                      aria-label="Delete review"
                      className="h-7 w-7 rounded-md border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                />
              )}

              {tab === 'qa' && (
                <div className="space-y-3">
                  {data.questions.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-500">
                      No customer questions yet.
                    </div>
                  ) : (
                    data.questions.map((q) => {
                      const qKey = String(q.id);
                      return (
                        <div
                          key={qKey}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                {q.question}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                                Asked by {q.userName} · Product {shortId(q.productId)} · {formatDateTime(q.createdAt)}
                              </p>
                            </div>
                          </div>
                          {q.answer ? (
                            <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium pt-1 border-t border-slate-100 dark:border-slate-800">
                              Answer: {q.answer}
                            </p>
                          ) : (
                            <div className="flex gap-2 pt-1">
                              <input
                                value={answerDrafts[qKey] ?? ''}
                                onChange={(e) =>
                                  setAnswerDrafts({ ...answerDrafts, [qKey]: e.target.value })
                                }
                                placeholder="Write answer to publish..."
                                className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                              />
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => void handleAnswer(q.id)}
                                className="h-9 px-4 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                              >
                                Post Answer
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {tab === 'addresses' && (
                <DataTable
                  tableKey="addresses"
                  title="Addresses"
                  rows={data.addresses as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'userUid', label: 'User UID', format: 'mono' },
                    { key: 'label', label: 'Label' },
                    { key: 'name', label: 'Recipient' },
                    { key: 'city', label: 'City' },
                    { key: 'state', label: 'State' },
                    { key: 'pin', label: 'PIN', format: 'mono' },
                    { key: 'isDefault', label: 'Default', format: 'bool' },
                  ]}
                  refreshing={refreshing}
                  onRefresh={() => void load()}
                  onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Address Record', row: r })}
                />
              )}

              {tab === 'cart' && (
                <DataTable
                  tableKey="cart"
                  title="Carts"
                  rows={data.cart as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'id', label: 'ID', format: 'mono' },
                    { key: 'userUid', label: 'User UID', format: 'mono' },
                    { key: 'productId', label: 'Product ID', format: 'mono' },
                    { key: 'quantity', label: 'Qty', align: 'right', format: 'number' },
                  ]}
                  refreshing={refreshing}
                  onRefresh={() => void load()}
                  onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Cart Item', row: r })}
                />
              )}

              {tab === 'wishlist' && (
                <DataTable
                  tableKey="wishlist"
                  title="Wishlists"
                  rows={data.wishlist as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'id', label: 'ID', format: 'mono' },
                    { key: 'userUid', label: 'User UID', format: 'mono' },
                    { key: 'productId', label: 'Product ID', format: 'mono' },
                    { key: 'savedPrice', label: 'Saved Price', align: 'right', format: 'currency' },
                  ]}
                  refreshing={refreshing}
                  onRefresh={() => void load()}
                  onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Wishlist Item', row: r })}
                />
              )}

              {tab === 'order_tracking' && (
                <div className="space-y-4">
                  <form
                    onSubmit={handlePushTrackingRow}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                  >
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#EA580C] shrink-0" />
                      <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                        Push Courier Tracking Event
                      </h2>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <input
                        required
                        type="text"
                        value={trackDraft.orderId}
                        onChange={(e) => setTrackDraft({ ...trackDraft, orderId: e.target.value })}
                        placeholder="Order ID (number or UUID)"
                        className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                      />
                      <select
                        value={trackDraft.status}
                        onChange={(e) =>
                          setTrackDraft({
                            ...trackDraft,
                            status: e.target.value as (typeof DELIVERY_STEPS)[number],
                          })
                        }
                        className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                      >
                        {DELIVERY_STEPS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      <input
                        required
                        type="number"
                        step="0.0001"
                        value={trackDraft.lat}
                        onChange={(e) =>
                          setTrackDraft({ ...trackDraft, lat: Number(e.target.value) })
                        }
                        placeholder="Latitude"
                        className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                      />
                      <input
                        required
                        type="number"
                        step="0.0001"
                        value={trackDraft.lng}
                        onChange={(e) =>
                          setTrackDraft({ ...trackDraft, lng: Number(e.target.value) })
                        }
                        placeholder="Longitude"
                        className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                      />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        required
                        value={trackDraft.note}
                        onChange={(e) => setTrackDraft({ ...trackDraft, note: e.target.value })}
                        placeholder="Tracking note..."
                        className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={busyAction}
                        className="h-9 px-4 rounded-lg bg-[#EA580C] hover:bg-[#c2410c] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        Push Update
                      </button>
                    </div>
                  </form>

                  <DataTable
                    tableKey="order_tracking"
                    title="Order Tracking"
                    rows={data.orderTracking as unknown as Record<string, unknown>[]}
                    columns={[
                      { key: 'id', label: 'ID', format: 'mono' },
                      { key: 'orderId', label: 'Order ID', format: 'mono' },
                      { key: 'status', label: 'Status', format: 'status' },
                      { key: 'locationLat', label: 'Lat', align: 'right', format: 'number' },
                      { key: 'locationLng', label: 'Lng', align: 'right', format: 'number' },
                      { key: 'note', label: 'Note' },
                      { key: 'timestamp', label: 'Timestamp', format: 'date' },
                    ]}
                    refreshing={refreshing}
                    onRefresh={() => void load()}
                    onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Tracking Event', row: r })}
                  />
                </div>
              )}

              {tab === 'tracking_sessions' && (
                <DataTable
                  tableKey="tracking_sessions"
                  title="Tracking Sessions"
                  rows={data.trackingSessions as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'id', label: 'ID', format: 'mono' },
                    { key: 'orderId', label: 'Order ID', format: 'mono' },
                    { key: 'courierLat', label: 'Lat', align: 'right', format: 'number' },
                    { key: 'courierLng', label: 'Lng', align: 'right', format: 'number' },
                    { key: 'etaMinutes', label: 'ETA (min)', align: 'right', format: 'number' },
                    { key: 'updatedAt', label: 'Updated', format: 'date' },
                  ]}
                  refreshing={refreshing}
                  onRefresh={() => void load()}
                  onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Tracking Session', row: r })}
                />
              )}

              {tab === 'help_tickets' && (
                <DataTable
                  tableKey="help_tickets"
                  title="Help Tickets"
                  rows={data.helpTickets as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'id', label: 'ID', format: 'mono' },
                    { key: 'userUid', label: 'User UID', format: 'mono' },
                    { key: 'subject', label: 'Subject' },
                    { key: 'message', label: 'Message' },
                    { key: 'status', label: 'Status', format: 'status' },
                    { key: 'createdAt', label: 'Created', format: 'date' },
                  ]}
                  refreshing={refreshing}
                  onRefresh={() => void load()}
                  onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Help Ticket', row: r })}
                />
              )}

              {tab === 'call_recordings' && (
                <div className="space-y-3">
                  {data.callRecordings.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-500">
                      No support call recordings saved yet.
                    </div>
                  ) : (
                    data.callRecordings.map((r) => {
                      const key = String(r.id);
                      return (
                        <div
                          key={key}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="text-xs space-y-1">
                            <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                              Recording #{shortId(r.id)} · {r.duration}s ({r.mimeType})
                              {r.ticketId ? ` · Ticket #${shortId(r.ticketId)}` : ''}
                            </p>
                            {r.transcriptKeywords && (
                              <p className="text-xs font-semibold text-[#1E3A8A] dark:text-sky-400">
                                Issue: {r.transcriptKeywords}
                              </p>
                            )}
                            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                              User: {shortId(r.userUid)} · {formatDateTime(r.createdAt)}
                            </p>
                          </div>
                          {audioUrls[key] ? (
                            <audio controls src={audioUrls[key]} className="h-9 w-full sm:w-72" />
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handlePlayRecording(r)}
                              className="h-9 px-3.5 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5" />
                              <span>Play Audio</span>
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {tab === 'notifications' && (
                <DataTable
                  tableKey="notifications"
                  title="Notifications"
                  rows={data.notifications as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'userUid', label: 'User UID', format: 'mono' },
                    { key: 'title', label: 'Title' },
                    { key: 'message', label: 'Message' },
                    { key: 'type', label: 'Type' },
                    { key: 'read', label: 'Read', format: 'bool' },
                    { key: 'createdAt', label: 'Created', format: 'date' },
                  ]}
                  refreshing={refreshing}
                  onRefresh={() => void load()}
                  onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Notification', row: r })}
                />
              )}

              {tab === 'message_logs' && (
                <DataTable
                  tableKey="message_logs"
                  title="Message Logs"
                  rows={data.messageLogs as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'channel', label: 'Channel' },
                    { key: 'recipient', label: 'Recipient', format: 'mono' },
                    { key: 'content', label: 'Content' },
                    { key: 'status', label: 'Status', format: 'status' },
                    { key: 'sentAt', label: 'Sent At', format: 'date' },
                  ]}
                  refreshing={refreshing}
                  onRefresh={() => void load()}
                  onRowClick={(r) => setDetailModal({ kind: 'generic', title: 'Message Log', row: r })}
                />
              )}

              {tab === 'admin_alerts' && (
                <DataTable
                  tableKey="admin_alerts"
                  title="Admin Alerts"
                  rows={liveAlerts as unknown as Record<string, unknown>[]}
                  columns={[
                    { key: 'type', label: 'Type', format: 'status' },
                    { key: 'referenceId', label: 'Ref ID', format: 'mono' },
                    { key: 'message', label: 'Message' },
                    { key: 'read', label: 'Read', format: 'bool' },
                    { key: 'createdAt', label: 'Created', format: 'date' },
                  ]}
                  refreshing={refreshing}
                  onRefresh={() => void load()}
                  toolbarExtra={
                    unreadAlertsCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => void handleMarkAllAlertsRead()}
                        className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-[#1E3A8A] dark:text-sky-400 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer hover:bg-slate-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Mark All Read</span>
                      </button>
                    ) : undefined
                  }
                  onRowClick={(r) => {
                    const a = r as unknown as AdminAlertRow;
                    if (!a.read) void handleMarkAlertRead(a.id);
                    setDetailModal({ kind: 'generic', title: 'Admin Alert', row: r });
                  }}
                />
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
        </main>
      </div>

      {/* Row Inspector / Edit Modals */}
      <AnimatePresence>
        {detailModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              setDetailModal(null);
              setConfirmDeleteProd(null);
            }}
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white truncate">
                  {detailModal.kind === 'order' &&
                    `Order #${shortId(detailModal.row.id)} · ${detailModal.row.trackingId ?? 'No tracking'}`}
                  {detailModal.kind === 'product' && `Edit Product #${shortId(detailModal.row.id)}`}
                  {detailModal.kind === 'user' &&
                    `User · ${detailModal.row.displayName || detailModal.row.email}`}
                  {detailModal.kind === 'review' && `Review #${shortId(detailModal.row.id)}`}
                  {detailModal.kind === 'resell' &&
                    `Resell Listing · ${detailModal.row.resellCode || shortId(detailModal.row.id)}`}
                  {detailModal.kind === 'generic' && detailModal.title}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setDetailModal(null);
                    setConfirmDeleteProd(null);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {detailModal.kind === 'order' && (
                <div className="space-y-4 text-sm">
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                      <p className="text-slate-500">Total</p>
                      <p className="font-mono font-bold text-sm mt-0.5 tabular-nums">
                        {formatINR(detailModal.row.totalAmount)}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                      <p className="text-slate-500">Payment</p>
                      <p className={`mt-0.5 uppercase ${statusTextClass(detailModal.row.paymentStatus)}`}>
                        {detailModal.row.paymentStatus}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                      <p className="text-slate-500">Delivery</p>
                      <p className={`mt-0.5 ${statusTextClass(detailModal.row.deliveryStatus)}`}>
                        {detailModal.row.deliveryStatus}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Order Items
                    </p>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                      {(detailModal.row.items ?? []).map((item, i) => (
                        <div key={i} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {item.name} × {item.quantity}
                          </span>
                          <span className="font-mono tabular-nums font-semibold">
                            {formatINR(item.price * item.quantity)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Update Status &amp; Push Tracking Event
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="number"
                        step="0.0001"
                        value={orderTrackLat}
                        onChange={(e) => setOrderTrackLat(Number(e.target.value))}
                        placeholder="Latitude"
                        className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                      />
                      <input
                        type="number"
                        step="0.0001"
                        value={orderTrackLng}
                        onChange={(e) => setOrderTrackLng(Number(e.target.value))}
                        placeholder="Longitude"
                        className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                      />
                    </div>
                    <input
                      value={orderTrackNote}
                      onChange={(e) => setOrderTrackNote(e.target.value)}
                      placeholder="Tracking note..."
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                    <div className="flex flex-wrap gap-2">
                      {DELIVERY_STEPS.map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={busyAction}
                          onClick={() =>
                            void handleOrderStatus(detailModal.row.id, st, {
                              lat: orderTrackLat,
                              lng: orderTrackLng,
                              note: orderTrackNote,
                            })
                          }
                          className={`h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                            detailModal.row.deliveryStatus === st
                              ? 'bg-emerald-600 text-white'
                              : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800'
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
                          className="h-8 px-3 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Live Map</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {detailModal.kind === 'product' && editProd && (
                <form onSubmit={handleSaveProductEdit} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <span>Name</span>
                      <input
                        required
                        value={editProd.name}
                        onChange={(e) => setEditProd({ ...editProd, name: e.target.value })}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-normal"
                      />
                    </label>
                    <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <span>Category</span>
                      <select
                        value={editProd.category}
                        onChange={(e) => setEditProd({ ...editProd, category: e.target.value })}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-normal"
                      >
                        {PRODUCT_CATEGORIES.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <span>Price (INR)</span>
                      <input
                        required
                        type="number"
                        min={1}
                        value={editProd.price}
                        onChange={(e) => setEditProd({ ...editProd, price: Number(e.target.value) })}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono font-normal"
                      />
                    </label>
                    <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <span>MRP (INR)</span>
                      <input
                        required
                        type="number"
                        min={1}
                        value={editProd.originalPrice}
                        onChange={(e) =>
                          setEditProd({ ...editProd, originalPrice: Number(e.target.value) })
                        }
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono font-normal"
                      />
                    </label>
                    <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <span>Stock</span>
                      <input
                        required
                        type="number"
                        min={0}
                        value={editProd.stock}
                        onChange={(e) => setEditProd({ ...editProd, stock: Number(e.target.value) })}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono font-normal"
                      />
                    </label>
                  </div>
                  <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <span>Image URL</span>
                    <input
                      value={editProd.imageUrl}
                      onChange={(e) => setEditProd({ ...editProd, imageUrl: e.target.value })}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-normal"
                    />
                  </label>
                  <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <span>Specs</span>
                    <input
                      value={editProd.specs}
                      onChange={(e) => setEditProd({ ...editProd, specs: e.target.value })}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-normal"
                    />
                  </label>
                  <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <span>Description</span>
                    <textarea
                      rows={3}
                      value={editProd.description}
                      onChange={(e) => setEditProd({ ...editProd, description: e.target.value })}
                      className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-normal"
                    />
                  </label>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    {String(confirmDeleteProd) === String(editProd.id) ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleDeleteProduct(editProd.id)}
                          className="h-9 px-3 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteProd(null)}
                          className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteProd(editProd.id)}
                        className="h-9 px-3 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}

                    <button
                      type="submit"
                      disabled={busyAction}
                      className="h-9 px-4 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{busyAction ? 'Saving...' : 'Save Changes'}</span>
                    </button>
                  </div>
                </form>
              )}

              {detailModal.kind === 'resell' && (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                      <p className="text-slate-500">Base Price</p>
                      <p className="font-mono font-bold mt-0.5">{formatINR(detailModal.row.basePrice)}</p>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                      <p className="text-slate-500">Sell Price</p>
                      <p className="font-mono font-bold mt-0.5">{formatINR(detailModal.row.resellPrice)}</p>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                      <p className="text-slate-500">Sold</p>
                      <p className="font-mono font-bold mt-0.5">{detailModal.row.soldCount}</p>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                      <p className="text-slate-500">Earned</p>
                      <p className="font-mono font-bold mt-0.5 text-emerald-700 dark:text-emerald-400">
                        {formatINR(detailModal.row.totalEarned)}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="font-bold text-slate-900 dark:text-white text-sm">
                      {detailModal.row.productName}
                    </p>
                    <p className="text-slate-500">
                      Seller: {detailModal.row.sellerName} · Category: {detailModal.row.category} ·{' '}
                      <span className={detailModal.row.isPublished ? 'text-emerald-600 font-semibold' : 'text-slate-400'}>
                        {detailModal.row.isPublished ? 'Published' : 'Hidden'}
                      </span>
                    </p>
                    {detailModal.row.description && (
                      <p className="pt-1 text-slate-700 dark:text-slate-300 leading-relaxed">
                        {detailModal.row.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleDeleteResell(detailModal.row.id)}
                      className="h-9 px-3 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Listing</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleToggleResellPublish(detailModal.row)}
                      className="h-9 px-4 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>{detailModal.row.isPublished ? 'Unpublish' : 'Publish Live'}</span>
                    </button>
                  </div>
                </div>
              )}

              {detailModal.kind === 'user' && (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                      <p className="text-slate-500">Email</p>
                      <p className="font-semibold break-all mt-0.5">{detailModal.row.email}</p>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                      <p className="text-slate-500">Phone / Points</p>
                      <p className="font-mono font-semibold mt-0.5">
                        {detailModal.row.phone || '—'} · {detailModal.row.loyaltyPoints} pts
                      </p>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <p className="font-bold uppercase tracking-wider text-slate-500 text-[10px]">
                      Orders ({userOrders(detailModal.row.uid).length})
                    </p>
                    {userOrders(detailModal.row.uid).length === 0 ? (
                      <p className="text-slate-400">No orders yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {userOrders(detailModal.row.uid).map((o) => (
                          <div
                            key={String(o.id)}
                            className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex justify-between"
                          >
                            <span>
                              Order #{shortId(o.id)} · {o.deliveryStatus}
                            </span>
                            <span className="font-mono tabular-nums font-bold">
                              {formatINR(o.totalAmount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="font-bold uppercase tracking-wider text-slate-500 text-[10px] mb-1">
                        Cart ({userCart(detailModal.row.uid).length})
                      </p>
                      {userCart(detailModal.row.uid).length === 0 ? (
                        <p className="text-slate-400">Empty</p>
                      ) : (
                        userCart(detailModal.row.uid).map((c) => (
                          <p key={String(c.id)} className="font-mono text-[11px]">
                            #{shortId(c.productId)} × {c.quantity}
                          </p>
                        ))
                      )}
                    </div>
                    <div>
                      <p className="font-bold uppercase tracking-wider text-slate-500 text-[10px] mb-1">
                        Wishlist ({userWishlist(detailModal.row.uid).length})
                      </p>
                      {userWishlist(detailModal.row.uid).length === 0 ? (
                        <p className="text-slate-400">Empty</p>
                      ) : (
                        userWishlist(detailModal.row.uid).map((w) => (
                          <p key={String(w.id)} className="font-mono text-[11px]">
                            #{shortId(w.productId)} ({formatINR(w.savedPrice)})
                          </p>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {detailModal.kind === 'review' && (
                <div className="space-y-4 text-sm">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      By{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {detailModal.row.userName}
                      </strong>
                    </span>
                    <span className="font-mono font-bold text-[#EA580C]">
                      {detailModal.row.rating} / 5
                    </span>
                  </div>
                  <p className="p-4 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs leading-relaxed">
                    {detailModal.row.comment}
                  </p>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleDeleteReview(detailModal.row.id)}
                      className="h-9 px-4 rounded-lg bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Review</span>
                    </button>
                  </div>
                </div>
              )}

              {detailModal.kind === 'generic' && (
                <div className="space-y-1.5 text-xs">
                  {Object.entries(detailModal.row).map(([k, v]) => (
                    <div
                      key={k}
                      className="grid grid-cols-[140px_1fr] gap-3 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800"
                    >
                      <span className="font-mono font-semibold text-slate-500 truncate">{k}</span>
                      <span className="break-all text-slate-800 dark:text-slate-200 font-mono text-[11px]">
                        {typeof v === 'object' && v !== null
                          ? JSON.stringify(v, null, 2)
                          : String(v ?? '—')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Password Modal */}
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
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Update Console Password
                </h3>
                <button
                  type="button"
                  onClick={() => setPwModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                On local/Express servers the new password is saved hashed. On Vercel, update{' '}
                <code className="font-mono text-[11px]">ADMIN_PASSWORD</code> or Supabase{' '}
                <code className="font-mono text-[11px]">POSTGRES_PASSWORD</code> in Environment Variables.
              </p>
              {pwError && (
                <div className="px-3 py-2 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 font-medium">
                  {pwError}
                </div>
              )}
              <form onSubmit={handleSavePassword} className="space-y-3">
                <input
                  type="password"
                  value={curPw}
                  onChange={(e) => setCurPw(e.target.value)}
                  placeholder="Current password (optional while unlocked)"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  placeholder="New password (min 6 characters)"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
                <button
                  type="submit"
                  disabled={pwBusy}
                  className="w-full h-9 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {pwBusy ? 'Saving...' : 'Save Password'}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
