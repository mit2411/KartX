import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Award,
  Bell,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileDown,
  Headphones,
  Heart,
  KeyRound,
  LogOut,
  Mail,
  MapPin,
  MessageSquare,
  Package,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Star,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { ProductMedia } from '../components/ProductMedia.tsx';
import { useApp } from '../lib/context.tsx';
import {
  authFetch,
  logOut,
  resetPassword,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase.ts';
import { formatAuthError, formatDateTime, formatMoney, formatShortDate } from '../lib/format.ts';
import { downloadOrderInvoicePdf } from '../lib/invoice.ts';
import { getProductGstInfo } from '../lib/pricing.ts';
import type {
  CallRecording,
  CartItem,
  HelpTicket,
  AppNotification,
  Order,
  Review,
  SavedAddress,
  UserProfile,
  WishlistItem,
} from '../types.ts';

type PortalTab =
  | 'overview'
  | 'orders'
  | 'bag'
  | 'wishlist'
  | 'addresses'
  | 'reviews'
  | 'support'
  | 'resell'
  | 'notifications';

interface PortalResellItem {
  id: number | string;
  productName: string;
  productImage?: string;
  category: string;
  basePrice: number;
  resellPrice: number;
  profitPerUnit: number;
  soldCount: number;
  totalProfit?: number;
  totalEarned?: number;
  resellCode: string;
  isPublished?: boolean;
  createdAt: string;
}

interface PortalPayload {
  user: UserProfile;
  firebaseMeta: {
    uid: string;
    email: string;
    displayName: string;
    photoUrl: string;
    emailVerified: boolean;
    provider: string;
  };
  stats: {
    ordersCount: number;
    paidOrdersCount: number;
    totalSpent: number;
    cartItemsCount: number;
    wishlistCount: number;
    addressesCount: number;
    reviewsCount: number;
    ticketsCount: number;
    callsCount: number;
    unreadNotifications: number;
    resellCount: number;
    totalResellProfit: number;
    loyaltyPoints: number;
  };
  orders: Order[];
  cart: CartItem[];
  wishlist: WishlistItem[];
  addresses: SavedAddress[];
  reviews: Review[];
  tickets: HelpTicket[];
  calls: CallRecording[];
  notifications: AppNotification[];
  resellListings: PortalResellItem[];
  resellShop?: {
    handle: string;
    shopName: string;
    tagline: string;
    city: string;
    whatsapp: string;
    bannerColor: string;
  } | null;
}

export function UserPortalPage() {
  const { firebaseUser, profile, setProfile, currency, navigate, showToast, refreshCart } = useApp();

  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  const [portal, setPortal] = useState<PortalPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<PortalTab>('overview');
  const [copiedUid, setCopiedUid] = useState(false);

  const loadPortalData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await authFetch('/api/account/portal');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoadError(data.error ?? 'Unable to load Firebase user data portal.');
        return;
      }
      setPortal(data as PortalPayload);
      if (data.user) {
        setProfile(data.user as UserProfile);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to reach portal API.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, setProfile]);

  useEffect(() => {
    if (firebaseUser) {
      void loadPortalData();
    } else {
      setPortal(null);
    }
  }, [firebaseUser, loadPortalData]);

  const handlePortalEmailLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setResetSent(false);
    setAuthBusy(true);
    try {
      const cred = await signInWithEmail(emailInput.trim(), passwordInput);
      await authFetch('/api/auth/sync', {
        method: 'POST',
        body: JSON.stringify({
          email: cred.user.email ?? emailInput.trim(),
          displayName: cred.user.displayName ?? undefined,
          avatarUrl: cred.user.photoURL ?? undefined,
        }),
      }).catch(() => {});
      await refreshCart();
      setPasswordInput('');
      showToast('Firebase account verified! Loading your complete data...', 'success');
    } catch (err) {
      setAuthError(formatAuthError(err, 'email'));
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePortalGoogleLogin = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const cred = await signInWithGoogle();
      await authFetch('/api/auth/sync', {
        method: 'POST',
        body: JSON.stringify({
          email: cred.user.email ?? undefined,
          displayName: cred.user.displayName ?? undefined,
          avatarUrl: cred.user.photoURL ?? undefined,
        }),
      }).catch(() => {});
      await refreshCart();
      showToast('Google / Firebase account verified!', 'success');
    } catch (err) {
      setAuthError(formatAuthError(err, 'google'));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSendReset = async () => {
    if (!emailInput.trim()) {
      setAuthError('Enter your Firebase email address above to send a password reset link.');
      return;
    }
    setAuthError(null);
    try {
      await resetPassword(emailInput.trim());
      setResetSent(true);
      showToast('Password reset link sent to your email.', 'success');
    } catch (err) {
      setAuthError(formatAuthError(err, 'email'));
    }
  };

  const handleCopyUid = async (uid: string) => {
    try {
      await navigator.clipboard.writeText(uid);
      setCopiedUid(true);
      showToast('Firebase UID copied!', 'success');
      window.setTimeout(() => setCopiedUid(false), 1800);
    } catch {
      showToast(uid, 'info');
    }
  };

  const handleExportJson = () => {
    if (!portal) return;
    const blob = new Blob([JSON.stringify(portal, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kartx-firebase-data-${portal.firebaseMeta.uid.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded your complete Firebase account snapshot (JSON).', 'success');
  };

  if (!firebaseUser) {
    return (
      <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-10">
        <Breadcrumbs items={[{ label: 'Firebase User Portal' }]} onNavigate={navigate} />

        <div className="kartx-card overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-lg">
          <div className="lg:col-span-5 bg-gradient-to-br from-[#0F172A] via-[#1E3A8A] to-indigo-800 text-white p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-white/10 border border-white/15 text-xs font-semibold text-sky-200 w-fit">
                <UserCheck className="w-4 h-4 text-[#F97316]" />
                <span>Firebase Account Vault</span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold leading-tight">
                Sign in with your Firebase ID &amp; Password
              </h1>
              <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed">
                Enter your Kartx account credentials to unlock your live Orders, GST Tax Invoices, Saved Bag, Wishlist, Addresses, Reviews, Support Tickets, Voice Call Logs, and Reseller Earnings in one portal.
              </p>
            </div>
            <ul className="space-y-2.5 text-xs text-blue-100">
              <li className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Verified via Firebase Authentication tokens</span>
              </li>
              <li className="flex items-center gap-2">
                <Download className="w-4 h-4 text-[#F97316] shrink-0" />
                <span>One-click JSON data export &amp; GST PDF invoices</span>
              </li>
              <li className="flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-sky-300 shrink-0" />
                <span>Real-time sync with Supabase &amp; Kartx servers</span>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-7 p-6 sm:p-9 bg-white dark:bg-[#1E293B] space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold text-[#1F2937] dark:text-white">
                Access Your User Data Portal
              </h2>
              <p className="text-xs text-[#6B7280] dark:text-[#94A3B8] mt-1">
                Sign in with the email ID and password registered on Firebase.
              </p>
            </div>

            {authError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs font-medium text-red-700 dark:text-red-300">
                {authError}
              </div>
            )}
            {resetSent && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-xs font-medium text-emerald-800 dark:text-emerald-200">
                Password reset email sent to <strong>{emailInput}</strong>.
              </div>
            )}

            <form onSubmit={handlePortalEmailLogin} className="space-y-4">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">
                  Firebase Email ID
                </span>
                <div className="relative">
                  <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="you@example.com"
                    className="kartx-input w-full pl-10 pr-3.5 py-2.5 text-sm"
                  />
                </div>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">
                  Password
                </span>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Enter your password"
                    className="kartx-input w-full pl-10 pr-10 py-2.5 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>

              <button
                type="submit"
                disabled={authBusy}
                className="kartx-btn-primary w-full py-3 text-sm font-bold disabled:opacity-60 cursor-pointer"
              >
                {authBusy ? 'Verifying Firebase Credentials...' : 'Unlock My Data Portal'}
              </button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={handleSendReset}
                className="text-[#1E3A8A] dark:text-[#0EA5E9] font-semibold hover:underline cursor-pointer"
              >
                Send Password Reset Email
              </button>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="inline-flex items-center gap-1 text-gray-500 hover:text-[#1F2937] dark:hover:text-white cursor-pointer"
              >
                <span>Need a new account? Register</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="pt-3 border-t border-gray-200 dark:border-slate-700">
              <button
                type="button"
                disabled={authBusy}
                onClick={handlePortalGoogleLogin}
                className="kartx-btn-secondary w-full py-2.5 px-4 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2.5 cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                <span>Sign in with Google Firebase Account</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const displayName =
    portal?.user?.displayName ||
    portal?.firebaseMeta?.displayName ||
    profile?.displayName ||
    firebaseUser.displayName ||
    'Kartx Member';
  const email = portal?.firebaseMeta?.email || firebaseUser.email || '';
  const uid = portal?.firebaseMeta?.uid || firebaseUser.uid;
  const stats = portal?.stats;

  const tabs: { id: PortalTab; label: string; count?: number; icon: typeof Package }[] = [
    { id: 'overview', label: 'Overview', icon: UserCheck },
    { id: 'orders', label: 'Orders & Invoices', count: stats?.ordersCount ?? 0, icon: Package },
    { id: 'bag', label: 'Active Bag', count: stats?.cartItemsCount ?? 0, icon: ShoppingBag },
    { id: 'wishlist', label: 'Wishlist', count: stats?.wishlistCount ?? 0, icon: Heart },
    { id: 'addresses', label: 'Addresses', count: stats?.addressesCount ?? 0, icon: MapPin },
    { id: 'reviews', label: 'My Reviews', count: stats?.reviewsCount ?? 0, icon: Star },
    {
      id: 'support',
      label: 'Support & Calls',
      count: (stats?.ticketsCount ?? 0) + (stats?.callsCount ?? 0),
      icon: Headphones,
    },
    { id: 'resell', label: 'Resell Hub', count: stats?.resellCount ?? 0, icon: TrendingUp },
    { id: 'notifications', label: 'Notifications', count: portal?.notifications.length ?? 0, icon: Bell },
  ];

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <Breadcrumbs items={[{ label: 'Firebase User Portal' }]} onNavigate={navigate} />

      {/* Firebase Account Header Banner */}
      <div className="kartx-card p-6 bg-gradient-to-r from-[#0F172A] via-[#1E3A8A] to-indigo-900 text-white border-0 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4">
            {portal?.firebaseMeta?.photoUrl || firebaseUser.photoURL ? (
              <img
                src={portal?.firebaseMeta?.photoUrl || firebaseUser.photoURL || ''}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-2xl object-cover ring-2 ring-[#F97316] shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#F97316] to-amber-500 text-white flex items-center justify-center font-display text-2xl font-extrabold shrink-0">
                {displayName.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl sm:text-2xl font-extrabold truncate">
                  {displayName}
                </h1>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${
                    portal?.firebaseMeta?.emailVerified || firebaseUser.emailVerified
                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                      : 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>
                    {portal?.firebaseMeta?.emailVerified || firebaseUser.emailVerified
                      ? 'Email Verified'
                      : 'Unverified Email'}
                  </span>
                </span>
                <span className="px-2 py-0.5 rounded bg-white/10 text-blue-100 text-[11px] font-semibold uppercase">
                  {portal?.firebaseMeta?.provider || 'password'}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-blue-100">{email}</p>
              <div className="flex flex-wrap items-center gap-2 text-xs text-blue-200">
                <span className="font-mono bg-black/25 px-2.5 py-0.5 rounded">UID: {uid}</span>
                <button
                  type="button"
                  onClick={() => handleCopyUid(uid)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  {copiedUid ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedUid ? 'Copied' : 'Copy UID'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={loading}
              onClick={loadPortalData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold text-white whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Refreshing...' : 'Refresh Data'}</span>
            </button>
            <button
              type="button"
              disabled={!portal}
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F97316] hover:bg-orange-600 text-xs font-bold text-white whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                await logOut();
                setPortal(null);
                showToast('Signed out. Enter another Firebase ID & Password anytime.', 'info');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-950/40 hover:bg-red-600/80 border border-white/15 text-xs font-bold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Switch Account</span>
            </button>
          </div>
        </div>
      </div>

      {loadError && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={loadPortalData}
            className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Stat Cards */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Total Orders', value: stats.ordersCount, sub: `${stats.paidOrdersCount} paid`, tab: 'orders' as PortalTab },
            { label: 'Total Spent', value: formatMoney(stats.totalSpent, currency), sub: 'Verified INR', tab: 'orders' as PortalTab },
            { label: 'Bag & Wishlist', value: `${stats.cartItemsCount} / ${stats.wishlistCount}`, sub: 'Saved items', tab: 'bag' as PortalTab },
            { label: 'Loyalty Points', value: stats.loyaltyPoints, sub: '₹1/pt redeemable', tab: 'overview' as PortalTab },
            { label: 'Resell Profit', value: formatMoney(stats.totalResellProfit, currency), sub: `${stats.resellCount} listings`, tab: 'resell' as PortalTab },
            { label: 'Support & Calls', value: stats.ticketsCount + stats.callsCount, sub: `${stats.reviewsCount} reviews`, tab: 'support' as PortalTab },
          ].map((card) => (
            <button
              key={card.label}
              type="button"
              onClick={() => setActiveTab(card.tab)}
              className="kartx-card p-4 text-left hover:border-[#1E3A8A] transition-colors cursor-pointer"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                {card.label}
              </p>
              <p className="mt-1 font-display text-xl font-extrabold text-[#1E3A8A] dark:text-[#0EA5E9] tabular-nums">
                {card.value}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">{card.sub}</p>
            </button>
          ))}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                  : 'bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-200 border-gray-200 dark:border-slate-700 hover:border-[#F97316]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      {loading && !portal ? (
        <div className="kartx-card p-10 text-center text-sm text-gray-500">
          Fetching all Firebase &amp; Kartx records for {email}...
        </div>
      ) : !portal ? null : (
        <div className="kartx-card p-5 sm:p-6">
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-4">
                <h2 className="font-display text-lg font-bold">Account Record Summary</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-slate-800/60">
                    <p className="text-xs text-gray-500">Full Name</p>
                    <p className="font-semibold">{portal.user.displayName || 'Not set'}</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-slate-800/60">
                    <p className="text-xs text-gray-500">Email</p>
                    <p className="font-semibold truncate">{portal.user.email}</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-slate-800/60">
                    <p className="text-xs text-gray-500">Phone</p>
                    <p className="font-semibold">{portal.user.phone || 'Not linked'}</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-slate-800/60">
                    <p className="text-xs text-gray-500">Member Since</p>
                    <p className="font-semibold">{formatShortDate(portal.user.createdAt)}</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-slate-800/60 sm:col-span-2">
                    <p className="text-xs text-gray-500">Primary Address</p>
                    <p className="font-semibold">{portal.user.address || 'No primary address saved yet'}</p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 space-y-4">
                <div className="p-4 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 space-y-2">
                  <div className="flex items-center gap-2 text-[#F97316] font-bold text-sm">
                    <Award className="w-4 h-4" />
                    <span>Rewards &amp; Referral Code</span>
                  </div>
                  <p className="text-xs text-gray-600 dark:text-slate-300">
                    Points Balance: <strong className="font-mono text-base text-[#1E3A8A] dark:text-[#0EA5E9]">{portal.user.loyaltyPoints} pts</strong>
                  </p>
                  <p className="text-xs font-mono bg-white dark:bg-slate-900 px-3 py-1.5 rounded border border-amber-200 dark:border-amber-800 inline-block">
                    {portal.user.referralCode || 'KRT-USER'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => navigate('/profile')}
                    className="px-4 py-2 rounded-lg bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer"
                  >
                    Edit Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/shop')}
                    className="px-4 py-2 rounded-lg border border-gray-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Continue Shopping
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'orders' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold">Orders &amp; GST Tax Invoices ({portal.orders.length})</h2>
              </div>
              {portal.orders.length === 0 ? (
                <p className="text-sm text-gray-500 py-8 text-center">No orders placed from this Firebase account yet.</p>
              ) : (
                <div className="space-y-3">
                  {portal.orders.map((order) => (
                    <div
                      key={order.id}
                      className="p-4 rounded-xl border border-gray-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-display text-base font-bold">Order #{order.id}</span>
                          <span
                            className={`px-2 py-0.5 rounded font-bold uppercase ${
                              order.paymentStatus === 'paid'
                                ? 'bg-emerald-50 text-[#16A34A] dark:bg-emerald-950/40'
                                : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40'
                            }`}
                          >
                            {order.paymentStatus}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-[#1E3A8A] dark:bg-blue-950/40 dark:text-blue-300 font-semibold">
                            {order.deliveryStatus}
                          </span>
                          {order.shippingAddress?.gstin && (
                            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">
                              GSTIN: {order.shippingAddress.gstin}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500">
                          {formatDateTime(order.createdAt)} · {order.items.length} item(s) · GST {formatMoney(order.gstAmount ?? 0, currency)}
                          {order.trackingId ? ` · Tracking ${order.trackingId}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        <span className="font-mono text-base font-bold text-[#1E3A8A] dark:text-[#0EA5E9]">
                          {formatMoney(order.totalAmount, currency)}
                        </span>
                        {order.trackingId && (
                          <button
                            type="button"
                            onClick={() => navigate(`/track/${order.trackingId}`)}
                            className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer"
                          >
                            Track Live
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => downloadOrderInvoicePdf(order)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          <span>PDF Invoice</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'bag' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold">Saved Shopping Bag ({portal.cart.length})</h2>
                <button
                  type="button"
                  onClick={() => navigate('/cart')}
                  className="text-xs font-bold text-[#1E3A8A] dark:text-[#0EA5E9] hover:underline cursor-pointer"
                >
                  Open Full Bag →
                </button>
              </div>
              {portal.cart.length === 0 ? (
                <p className="text-sm text-gray-500 py-8 text-center">Your bag is currently empty.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {portal.cart.map((item) => {
                    const gst = getProductGstInfo(item.category, item.price, item.name);
                    return (
                      <div key={item.productId} className="p-3.5 rounded-xl border border-gray-200 dark:border-slate-800 flex items-center gap-3.5">
                        <div className="w-16 h-14 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0">
                          <ProductMedia imageUrl={item.imageUrl} alt={item.name} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => navigate(`/product/${item.productId}`)}
                            className="font-semibold text-sm hover:text-[#1E3A8A] truncate block text-left w-full cursor-pointer"
                          >
                            {item.name}
                          </button>
                          <p className="text-xs text-gray-500">
                            Qty {item.quantity} · {formatMoney(item.price, currency)} · GST {gst.rate}%
                          </p>
                        </div>
                        <span className="font-mono font-bold text-sm shrink-0">
                          {formatMoney(item.price * item.quantity, currency)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'wishlist' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold">Saved Wishlist ({portal.wishlist.length})</h2>
                <button
                  type="button"
                  onClick={() => navigate('/wishlist')}
                  className="text-xs font-bold text-[#1E3A8A] dark:text-[#0EA5E9] hover:underline cursor-pointer"
                >
                  Manage Wishlist →
                </button>
              </div>
              {portal.wishlist.length === 0 ? (
                <p className="text-sm text-gray-500 py-8 text-center">No items in wishlist yet.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {portal.wishlist.map((w) => (
                    <div key={w.productId} className="p-3.5 rounded-xl border border-gray-200 dark:border-slate-800 flex items-center gap-3">
                      <div className="w-14 h-14 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0">
                        <ProductMedia imageUrl={w.imageUrl} alt={w.name} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/product/${w.productId}`)}
                          className="font-semibold text-xs sm:text-sm hover:text-[#1E3A8A] truncate block w-full text-left cursor-pointer"
                        >
                          {w.name}
                        </button>
                        <p className="text-xs font-mono font-bold text-[#1E3A8A] dark:text-[#0EA5E9] mt-0.5">
                          {formatMoney(w.price, currency)}
                        </p>
                      </div>
                      <ExternalLink className="w-4 h-4 text-gray-400 shrink-0" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'addresses' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold">Saved Delivery Addresses ({portal.addresses.length})</h2>
                <button
                  type="button"
                  onClick={() => navigate('/addresses')}
                  className="text-xs font-bold text-[#1E3A8A] dark:text-[#0EA5E9] hover:underline cursor-pointer"
                >
                  Add / Edit Addresses →
                </button>
              </div>
              {portal.addresses.length === 0 ? (
                <p className="text-sm text-gray-500 py-8 text-center">No saved delivery addresses yet.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {portal.addresses.map((a) => (
                    <div key={a.id} className="p-4 rounded-xl border border-gray-200 dark:border-slate-800 space-y-1 text-xs sm:text-sm">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#1E3A8A] dark:text-[#0EA5E9]">{a.label}</span>
                        {a.isDefault && (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-[#16A34A] text-[10px] font-bold">
                            Default
                          </span>
                        )}
                      </div>
                      <p className="font-semibold">{a.fullName} · {a.phone}</p>
                      <p className="text-gray-600 dark:text-slate-300">
                        {a.line1}, {a.city}, {a.state} - {a.pincode}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'reviews' && (
            <div className="space-y-4">
              <h2 className="font-display text-lg font-bold">Product Reviews Submitted ({portal.reviews.length})</h2>
              {portal.reviews.length === 0 ? (
                <p className="text-sm text-gray-500 py-8 text-center">You haven&apos;t posted any product reviews yet.</p>
              ) : (
                <div className="space-y-3">
                  {portal.reviews.map((r) => (
                    <div key={r.id} className="p-4 rounded-xl border border-gray-200 dark:border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => navigate(`/product/${r.productId}`)}
                          className="font-bold text-[#1E3A8A] dark:text-[#0EA5E9] hover:underline cursor-pointer"
                        >
                          Product #{r.productId} · {r.rating}★
                        </button>
                        <span className="text-gray-500">{formatShortDate(r.createdAt)}</span>
                      </div>
                      <p className="text-sm text-gray-700 dark:text-slate-300">{r.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'support' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-[#1E3A8A]" />
                    <span>Help Tickets ({portal.tickets.length})</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigate('/help-center')}
                    className="text-xs font-bold text-[#1E3A8A] dark:text-[#0EA5E9] hover:underline cursor-pointer"
                  >
                    Open Help Center →
                  </button>
                </div>
                {portal.tickets.length === 0 ? (
                  <p className="text-sm text-gray-500 py-6">No support tickets logged.</p>
                ) : (
                  portal.tickets.map((t) => (
                    <div key={t.id} className="p-3.5 rounded-xl border border-gray-200 dark:border-slate-800 space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm">{t.subject}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 uppercase font-semibold">
                          {t.status}
                        </span>
                      </div>
                      <p className="text-gray-600 dark:text-slate-300">{t.message}</p>
                      <p className="text-gray-400">{formatDateTime(t.createdAt)}</p>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-3">
                <h2 className="font-display text-lg font-bold flex items-center gap-2">
                  <Headphones className="w-4 h-4 text-[#F97316]" />
                  <span>Voice Support Calls ({portal.calls.length})</span>
                </h2>
                {portal.calls.length === 0 ? (
                  <p className="text-sm text-gray-500 py-6">No voice support recordings yet.</p>
                ) : (
                  portal.calls.map((c) => (
                    <div key={c.id} className="p-3.5 rounded-xl border border-gray-200 dark:border-slate-800 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">Call #{c.id} ({c.duration}s)</span>
                        <span className="text-gray-400">{formatDateTime(c.createdAt)}</span>
                      </div>
                      {c.recordingUrl && (
                        <audio controls src={c.recordingUrl} className="w-full h-8" />
                      )}
                      {c.transcriptKeywords && (
                        <p className="text-gray-500">Keywords: {c.transcriptKeywords}</p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'resell' && (
            <div className="space-y-4">
              {portal.resellShop && (
                <div className="p-4 rounded-xl bg-gradient-to-r from-[#1E3A8A] to-[#0EA5E9] text-white flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-white/80">My Seller Shop Account</p>
                    <p className="font-display text-lg font-extrabold">{portal.resellShop.shopName}</p>
                    <p className="text-xs font-mono text-white/85">
                      @{portal.resellShop.handle}
                      {portal.resellShop.city ? ` · ${portal.resellShop.city}` : ''}
                      {portal.resellShop.whatsapp ? ` · ${portal.resellShop.whatsapp}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/resell?shop=${encodeURIComponent(portal.resellShop!.handle)}`)}
                    className="px-4 py-2 rounded-lg bg-white text-[#1E3A8A] text-xs font-bold cursor-pointer hover:bg-slate-100"
                  >
                    Open My Storefront →
                  </button>
                </div>
              )}
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold">My Reseller Listings ({portal.resellListings.length})</h2>
                <button
                  type="button"
                  onClick={() => navigate('/resell')}
                  className="text-xs font-bold text-[#16A34A] hover:underline cursor-pointer"
                >
                  Open Resell &amp; Earn Hub →
                </button>
              </div>
              {portal.resellListings.length === 0 ? (
                <p className="text-sm text-gray-500 py-8 text-center">No reseller listings created yet.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {portal.resellListings.map((r) => (
                    <div key={r.id} className="p-4 rounded-xl border border-gray-200 dark:border-slate-800 flex items-center justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <p className="font-bold text-sm truncate">{r.productName}</p>
                        <p className="text-xs text-gray-500">
                          Code: <span className="font-mono">{r.resellCode}</span> · Sold {r.soldCount}×
                        </p>
                        <p className="text-xs text-[#16A34A] font-semibold">
                          Sell {formatMoney(r.resellPrice, currency)} (+{formatMoney(r.profitPerUnit, currency)}/unit)
                        </p>
                      </div>
                      <span className="font-mono font-bold text-sm text-[#16A34A] shrink-0">
                        {formatMoney(r.totalProfit ?? r.totalEarned ?? 0, currency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold">Account Notifications ({portal.notifications.length})</h2>
                <button
                  type="button"
                  onClick={() => navigate('/notifications')}
                  className="text-xs font-bold text-[#1E3A8A] dark:text-[#0EA5E9] hover:underline cursor-pointer"
                >
                  Open Notification Center →
                </button>
              </div>
              {portal.notifications.length === 0 ? (
                <p className="text-sm text-gray-500 py-8 text-center">No notifications yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {portal.notifications.map((n) => (
                    <div key={n.id} className="p-3.5 rounded-xl border border-gray-200 dark:border-slate-800 flex items-start justify-between gap-3 text-xs">
                      <div className="space-y-0.5">
                        <p className="font-bold text-sm">{n.title}</p>
                        <p className="text-gray-600 dark:text-slate-300">{n.message}</p>
                      </div>
                      <span className="text-gray-400 shrink-0">{formatShortDate(n.createdAt)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
