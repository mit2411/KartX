import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Package,
  Plus,
  Share2,
  ShoppingBag,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { trackStoreEvent } from '../lib/activity.ts';
import { useApp } from '../lib/context.tsx';
import { formatCountdownParts } from '../lib/festivals.ts';
import { formatMoney, resolveAssetUrl } from '../lib/format.ts';
import { getProductGstInfo } from '../lib/pricing.ts';
import type { Product } from '../types.ts';

interface GroupMember {
  id: string;
  name: string;
  quantity: number;
  isHost: boolean;
}

interface GroupBuyRoom {
  code: string;
  productId: number;
  title: string;
  members: GroupMember[];
  splitMode: 'individual' | 'shared';
  expiresAt: string;
  createdAt: string;
}

const STORAGE_KEY = 'kartx_group_rooms_v1';

const GROUP_TIERS = [
  { minPeople: 1, discountPercent: 0, label: 'Solo' },
  { minPeople: 2, discountPercent: 10, label: 'Duo' },
  { minPeople: 3, discountPercent: 18, label: 'Squad' },
  { minPeople: 5, discountPercent: 25, label: 'Mega Group' },
] as const;

function getTierForCount(count: number) {
  let active: (typeof GROUP_TIERS)[number] = GROUP_TIERS[0];
  for (const t of GROUP_TIERS) {
    if (count >= t.minPeople) active = t;
  }
  const next = GROUP_TIERS.find((t) => t.minPeople > count) ?? null;
  return { active, next };
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'GRP';
  for (let i = 0; i < 4; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function Thumb({ product, className = 'w-14 h-14' }: { product: Product; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed || !product.imageUrl) {
    return (
      <div
        className={`${className} rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400 shrink-0`}
        aria-label={product.name}
      >
        <Package className="w-5 h-5" />
      </div>
    );
  }
  return (
    <img
      src={resolveAssetUrl(product.imageUrl)}
      alt={product.name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} rounded-xl object-cover bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0`}
    />
  );
}

function buildStarterRooms(products: Product[]): GroupBuyRoom[] {
  const picks = products
    .filter((p) => p.stock > 0 && p.price >= 199)
    .slice(0, 3);
  const now = Date.now();
  return picks.map((p, idx) => ({
    code: idx === 0 ? 'GRPDEMO1' : idx === 1 ? 'GRPSQUAD' : 'GRPMEGA5',
    productId: p.id,
    title: p.name,
    splitMode: idx === 1 ? 'shared' : 'individual',
    createdAt: new Date(now - (idx + 1) * 3600_000).toISOString(),
    expiresAt: new Date(now + (18 - idx * 3) * 3600_000).toISOString(),
    members:
      idx === 0
        ? [
            { id: 'm1', name: 'Aarav', quantity: 1, isHost: true },
            { id: 'm2', name: 'Priya', quantity: 1, isHost: false },
          ]
        : idx === 1
          ? [
              { id: 'm1', name: 'Meet', quantity: 1, isHost: true },
              { id: 'm2', name: 'Riya', quantity: 1, isHost: false },
              { id: 'm3', name: 'Karan', quantity: 1, isHost: false },
            ]
          : [{ id: 'm1', name: 'Dev', quantity: 1, isHost: true }],
  }));
}

export function GroupBuyRooms() {
  const { allProducts, addToCart, currency, firebaseUser, profile, showToast, navigate } = useApp();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [rooms, setRooms] = useState<GroupBuyRoom[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as GroupBuyRoom[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  // Seed starter rooms once real products load
  useEffect(() => {
    if (allProducts.length === 0) return;
    if (rooms.length === 0) {
      const starters = buildStarterRooms(allProducts);
      if (starters.length > 0) {
        setRooms(starters);
      }
    }
  }, [allProducts, rooms.length]);

  const [selectedCode, setSelectedCode] = useState<string>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return (params.get('group') || '').toUpperCase();
    } catch {
      return '';
    }
  });

  const [creating, setCreating] = useState(false);
  const [newProductId, setNewProductId] = useState<number>(0);
  const [newSplitMode, setNewSplitMode] = useState<'individual' | 'shared'>('shared');
  const [joinName, setJoinName] = useState('');
  const [joinQty, setJoinQty] = useState(1);

  useEffect(() => {
    if (allProducts.length > 0 && newProductId === 0) {
      const candidate = allProducts.find((p) => p.stock > 0 && p.price >= 299) ?? allProducts[0];
      setNewProductId(candidate.id);
    }
  }, [allProducts, newProductId]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const persistRooms = (next: GroupBuyRoom[]) => {
    setRooms(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  };

  const activeRoom = useMemo(() => {
    if (rooms.length === 0) return null;
    return rooms.find((r) => r.code === selectedCode) ?? rooms[0];
  }, [rooms, selectedCode]);

  const activeProduct = useMemo(() => {
    if (!activeRoom) return null;
    return allProducts.find((p) => p.id === activeRoom.productId) ?? allProducts[0] ?? null;
  }, [activeRoom, allProducts]);

  const roomMath = useMemo(() => {
    if (!activeRoom || !activeProduct) return null;
    const memberCount = activeRoom.members.length;
    const totalUnits = activeRoom.members.reduce((s, m) => s + m.quantity, 0);
    const { active: tier, next: nextTier } = getTierForCount(memberCount);
    const unitOriginal = activeProduct.price;
    const unitDiscount = Math.round((unitOriginal * tier.discountPercent) / 100);
    const unitGroupPrice = Math.max(1, unitOriginal - unitDiscount);
    const gst = getProductGstInfo(activeProduct.category, unitGroupPrice, activeProduct.name);
    const unitGst = Math.round((unitGroupPrice * gst.rate) / 100);
    const unitPayable = unitGroupPrice + unitGst;
    const groupSubtotal = unitGroupPrice * totalUnits;
    const groupGstTotal = unitGst * totalUnits;
    const groupGrandTotal = groupSubtotal + groupGstTotal;
    const totalGroupSavings = unitDiscount * totalUnits;
    const neededForNext = nextTier ? Math.max(1, nextTier.minPeople - memberCount) : 0;
    const progressPct = Math.min(100, Math.round((memberCount / 5) * 100));

    return {
      memberCount,
      totalUnits,
      tier,
      nextTier,
      neededForNext,
      progressPct,
      unitOriginal,
      unitDiscount,
      unitGroupPrice,
      gst,
      unitGst,
      unitPayable,
      groupSubtotal,
      groupGstTotal,
      groupGrandTotal,
      totalGroupSavings,
    };
  }, [activeProduct, activeRoom]);

  const countdown = useMemo(
    () => (activeRoom ? formatCountdownParts(activeRoom.expiresAt, nowMs) : null),
    [activeRoom, nowMs],
  );

  const handleCreateRoom = () => {
    const product = allProducts.find((p) => p.id === newProductId);
    if (!product) return;
    const hostName = (profile?.displayName || firebaseUser?.displayName || firebaseUser?.email?.split('@')[0] || 'You').slice(0, 24);
    const code = generateRoomCode();
    const room: GroupBuyRoom = {
      code,
      productId: product.id,
      title: product.name,
      splitMode: newSplitMode,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 24 * 3600_000).toISOString(),
      members: [{ id: `h-${Date.now()}`, name: hostName, quantity: 1, isHost: true }],
    };
    const next = [room, ...rooms].slice(0, 12);
    persistRooms(next);
    setSelectedCode(code);
    setCreating(false);
    showToast(`Group room ${code} created! Invite friends to unlock up to 25% off.`, 'success');
    trackStoreEvent('group_buy_created', `Created Group-Buy Room ${code} for "${product.name}"`, code);
  };

  const handleJoinMember = () => {
    if (!activeRoom) return;
    const cleanName = joinName.trim().slice(0, 28) || `Friend ${activeRoom.members.length + 1}`;
    const qty = Math.max(1, Math.min(5, Math.floor(joinQty) || 1));
    const next = rooms.map((r) =>
      r.code === activeRoom.code
        ? {
            ...r,
            members: [
              ...r.members,
              { id: `m-${Date.now()}`, name: cleanName, quantity: qty, isHost: false },
            ],
          }
        : r,
    );
    persistRooms(next);
    setJoinName('');
    setJoinQty(1);
    const newCount = activeRoom.members.length + 1;
    const newTier = getTierForCount(newCount).active;
    showToast(`${cleanName} joined ${activeRoom.code}! Group discount is now ${newTier.discountPercent}% OFF.`, 'success');
    trackStoreEvent('group_buy_joined', `${cleanName} joined Group Room ${activeRoom.code} (${newCount} members, ${newTier.discountPercent}% off)`, activeRoom.code);
  };

  const handleRemoveMember = (memberId: string) => {
    if (!activeRoom) return;
    const next = rooms.map((r) =>
      r.code === activeRoom.code
        ? { ...r, members: r.members.filter((m) => m.id !== memberId || m.isHost) }
        : r,
    );
    persistRooms(next);
  };

  const handleToggleSplitMode = (mode: 'individual' | 'shared') => {
    if (!activeRoom) return;
    persistRooms(rooms.map((r) => (r.code === activeRoom.code ? { ...r, splitMode: mode } : r)));
  };

  const handleDeleteRoom = (code: string) => {
    const next = rooms.filter((r) => r.code !== code);
    persistRooms(next);
    if (selectedCode === code) setSelectedCode(next[0]?.code ?? '');
    showToast(`Closed group room ${code}`, 'info');
  };

  const handleShareWhatsApp = async () => {
    if (!activeRoom || !activeProduct || !roomMath) return;
    const url = `${window.location.origin}/?group=${activeRoom.code}`;
    const msg = `Join my Kartx Group-Buy for ${activeProduct.name}!\nRoom Code: ${activeRoom.code}\nCurrent discount: ${roomMath.tier.discountPercent}% OFF (${roomMath.memberCount} joined, unlock up to 25% OFF at 5 members).\nPrice now: ${formatMoney(roomMath.unitGroupPrice, currency)} each\nJoin here: ${url}`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedCode(activeRoom.code);
      window.setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      // ignore clipboard fallback
    }
    showToast('Group invite message & link copied!', 'success');
    trackStoreEvent('group_buy_shared', `Copied invite for Group Room ${activeRoom.code}`, activeRoom.code);
  };

  const handleCheckoutShare = async () => {
    if (!activeRoom || !activeProduct || !roomMath) return;
    const ok = await addToCart(activeProduct, 1);
    if (ok) {
      showToast(
        `Added to bag! ${roomMath.tier.discountPercent > 0 ? `Room ${activeRoom.code} unlocked ${roomMath.tier.discountPercent}% group savings.` : 'Invite 1 friend to unlock 10% group savings!'}`,
        'success',
      );
      trackStoreEvent(
        'group_buy_checkout',
        `Added "${activeProduct.name}" from Group Room ${activeRoom.code} (${roomMath.tier.discountPercent}% tier)`,
        activeRoom.code,
      );
    }
  };

  if (allProducts.length === 0) return null;

  return (
    <section id="group-buy-rooms" className="max-w-[1280px] mx-auto px-4 sm:px-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Social Buying &amp; Live Split-Bill · Up to 25% extra off when 5 buyers join
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-1 text-balance">
              Group-Buy Rooms &amp; Split Checkout
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCreating((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#172D6B] text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {creating ? 'Close Creator' : 'Start New Group'}
            </button>
          </div>
        </div>

        {/* Inline Create Room Panel */}
        {creating && (
          <div className="px-5 sm:px-6 py-4 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-6">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Choose Product for Group Deal
              </label>
              <select
                value={newProductId}
                onChange={(e) => setNewProductId(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              >
                {allProducts.filter((p) => p.stock > 0).slice(0, 80).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {formatMoney(p.price, currency)}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Bill &amp; Delivery Mode
              </label>
              <select
                value={newSplitMode}
                onChange={(e) => setNewSplitMode(e.target.value as 'individual' | 'shared')}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              >
                <option value="shared">Shared Delivery (Split Bill)</option>
                <option value="individual">Individual Delivery</option>
              </select>
            </div>
            <div className="md:col-span-3">
              <button
                type="button"
                onClick={handleCreateRoom}
                className="w-full px-4 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Create 24h Room
              </button>
            </div>
          </div>
        )}

        {/* Main 2-Column Workspace */}
        <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Room Selector List */}
          <div className="lg:col-span-4 space-y-2.5">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Active Rooms ({rooms.length})
            </p>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
              {rooms.map((r) => {
                const prod = allProducts.find((p) => p.id === r.productId);
                if (!prod) return null;
                const { active: rTier } = getTierForCount(r.members.length);
                const isSelected = activeRoom?.code === r.code;
                return (
                  <button
                    key={r.code}
                    type="button"
                    onClick={() => setSelectedCode(r.code)}
                    className={`w-full text-left py-3.5 px-3 flex items-center gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50/70 dark:bg-slate-800/80'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <Thumb product={prod} className="w-12 h-12" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {prod.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                        {r.code} · {r.members.length} joined · {rTier.discountPercent}% off
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Active Group Room Details & Split-Bill Calculator */}
          {activeRoom && activeProduct && roomMath && countdown && (
            <div className="lg:col-span-8 space-y-6">
              {/* Product + Timer Row */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <Thumb product={activeProduct} className="w-20 h-20" />
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      Room {activeRoom.code} · {activeProduct.category}
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate(`/product/${activeProduct.slug || activeProduct.id}`)}
                      className="text-lg font-bold text-slate-900 dark:text-white hover:text-[#1E3A8A] dark:hover:text-sky-400 text-left truncate block max-w-full cursor-pointer"
                    >
                      {activeProduct.name}
                    </button>
                    <div className="flex items-baseline gap-2.5 mt-1">
                      <span className="font-mono text-xl font-extrabold tabular-nums text-[#1E3A8A] dark:text-sky-400">
                        {formatMoney(roomMath.unitGroupPrice, currency)}
                      </span>
                      {roomMath.unitDiscount > 0 && (
                        <span className="font-mono text-xs tabular-nums text-slate-400 line-through">
                          {formatMoney(roomMath.unitOriginal, currency)}
                        </span>
                      )}
                      <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {roomMath.tier.discountPercent > 0
                          ? `${roomMath.tier.label} unlocked · ${roomMath.tier.discountPercent}% extra off`
                          : 'Add 1 friend to unlock 10% off'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#F97316]" />
                    Room closes in
                  </p>
                  <p className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                    {countdown.hours}:{countdown.minutes}:{countdown.seconds}
                  </p>
                  {rooms.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteRoom(activeRoom.code)}
                      className="text-[11px] text-slate-400 hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Close room
                    </button>
                  )}
                </div>
              </div>

              {/* Tier Progress Bar */}
              <div className="space-y-2.5">
                <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-[#F97316] transition-all duration-300"
                    style={{ width: `${roomMath.progressPct}%` }}
                  />
                </div>
                <div className="grid grid-cols-4 gap-2 text-xs">
                  {GROUP_TIERS.map((tier) => {
                    const reached = roomMath.memberCount >= tier.minPeople;
                    return (
                      <div key={tier.minPeople} className={reached ? 'text-slate-900 dark:text-white font-semibold' : 'text-slate-400'}>
                        <p className="tabular-nums">{tier.minPeople}+ buyer{tier.minPeople === 1 ? '' : 's'}</p>
                        <p className="font-mono tabular-nums text-[11px]">
                          {tier.discountPercent === 0 ? 'Base price' : `${tier.discountPercent}% off`}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Split Mode + Add Co-Buyer */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4 border-t border-slate-200 dark:border-slate-800">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-sky-400" />
                      Group Members ({roomMath.memberCount})
                    </h3>
                    <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                      <button
                        type="button"
                        onClick={() => handleToggleSplitMode('shared')}
                        className={`px-2 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                          activeRoom.splitMode === 'shared'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-500'
                        }`}
                      >
                        Split Bill
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleSplitMode('individual')}
                        className={`px-2 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                          activeRoom.splitMode === 'individual'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-500'
                        }`}
                      >
                        Solo Ship
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[168px] overflow-y-auto pr-1">
                    {activeRoom.members.map((m) => (
                      <div key={m.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-800 dark:text-slate-100 font-medium truncate">
                          {m.name} {m.isHost ? '· Host' : ''} · {m.quantity} unit{m.quantity > 1 ? 's' : ''}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                            {formatMoney(roomMath.unitPayable * m.quantity, currency)}
                          </span>
                          {!m.isHost && (
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(m.id)}
                              aria-label={`Remove ${m.name}`}
                              className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={joinName}
                      onChange={(e) => setJoinName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleJoinMember();
                      }}
                      placeholder="Add friend's name"
                      className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={joinQty}
                      onChange={(e) => setJoinQty(Math.max(1, Math.min(5, Number(e.target.value) || 1)))}
                      aria-label="Quantity"
                      className="w-14 px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono tabular-nums text-center text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={handleJoinMember}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Join
                    </button>
                  </div>
                </div>

                {/* Live Split-Bill Summary */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-4 space-y-2.5 text-xs">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                    {activeRoom.splitMode === 'shared' ? 'Split-Bill Breakdown (Shared Delivery)' : 'Per-Member Breakdown (Individual Delivery)'}
                  </h3>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Units ({roomMath.totalUnits} total)</span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatMoney(roomMath.groupSubtotal, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">GST ({roomMath.gst.rate}% · HSN {roomMath.gst.hsn})</span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatMoney(roomMath.groupGstTotal, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Total Group Savings</span>
                    <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                      -{formatMoney(roomMath.totalGroupSavings, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-sm font-bold">
                    <span className="text-slate-900 dark:text-white">
                      {activeRoom.splitMode === 'shared' ? 'Grand Split Total' : 'Total Group Value'}
                    </span>
                    <span className="font-mono tabular-nums text-[#1E3A8A] dark:text-sky-400">
                      {formatMoney(roomMath.groupGrandTotal, currency)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    Your share (1 unit incl. GST): <strong>{formatMoney(roomMath.unitPayable, currency)}</strong>
                    {roomMath.nextTier
                      ? ` · Invite ${roomMath.neededForNext} more to unlock ${roomMath.nextTier.discountPercent}% off`
                      : ' · Maximum 25% group tier unlocked'}
                  </p>

                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleShareWhatsApp}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedCode === activeRoom.code ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : copiedCode ? (
                        <Copy className="w-3.5 h-3.5" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5" />
                      )}
                      Invite
                    </button>
                    <button
                      type="button"
                      onClick={handleCheckoutShare}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      Buy My Share
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
