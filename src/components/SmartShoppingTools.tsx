import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  Bell,
  Check,
  Copy,
  Layers,
  Mic,
  MicOff,
  Package,
  Plus,
  Scale,
  Search,
  ShoppingBag,
  Shuffle,
  Trash2,
  TrendingDown,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { trackStoreEvent } from '../lib/activity.ts';
import { useApp } from '../lib/context.tsx';
import { getActiveFestivalSale } from '../lib/festivals.ts';
import { formatMoney, resolveAssetUrl } from '../lib/format.ts';
import { FREE_DELIVERY_THRESHOLD, getProductGstInfo } from '../lib/pricing.ts';
import type { Product } from '../types.ts';

type ToolTab = 'budget' | 'bundle' | 'compare' | 'watch' | 'voice';

interface PriceWatchEntry {
  productId: number;
  targetPrice: number;
  createdAt: string;
}

const WATCH_STORAGE_KEY = 'kartx_price_watch_v1';

const BUDGET_PRESETS = [500, 1000, 2000, 5000] as const;

const VOICE_EXAMPLES = [
  'Under 200 electronics',
  '1 rupee deals',
  'Best under 500 fashion',
  'Add cheapest item',
  'Compare two products',
] as const;

function ProductThumb({ product, size = 'md' }: { product: Product; size?: 'sm' | 'md' | 'lg' }) {
  const [failed, setFailed] = useState(false);
  const dim = size === 'sm' ? 'w-11 h-11' : size === 'lg' ? 'w-20 h-20' : 'w-14 h-14';
  if (failed || !product.imageUrl) {
    return (
      <div
        className={`${dim} rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 text-slate-400`}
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
      className={`${dim} rounded-lg object-cover bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0`}
    />
  );
}

function getDiscountPercent(product: Product): number {
  if (!product.originalPrice || product.originalPrice <= product.price) return 0;
  return Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100);
}

function getBundlePercent(count: number): number {
  if (count >= 4) return 15;
  if (count === 3) return 10;
  if (count === 2) return 5;
  return 0;
}

function buildBudgetBasket(
  products: Product[],
  budget: number,
  category: string,
  seed: number,
): Product[] {
  const pool = products.filter(
    (p) =>
      p.stock > 0 &&
      p.price > 0 &&
      p.price <= budget &&
      (category === 'All' || p.category.toLowerCase() === category.toLowerCase()),
  );
  if (pool.length === 0) return [];

  // Score products by rating + discount + slight deterministic shuffle offset
  const scored = pool
    .map((p, idx) => {
      const disc = getDiscountPercent(p);
      const pseudo = Math.sin((idx + 1) * 12.9898 + (seed + 1) * 78.233) * 43758.5453;
      const rand = pseudo - Math.floor(pseudo);
      const score = p.rating * 18 + disc * 0.7 + (seed === 0 ? 0 : rand * 35);
      return { p, score };
    })
    .sort((a, b) => b.score - a.score);

  const picked: Product[] = [];
  const usedCats = new Set<string>();
  let total = 0;

  // Pass 1: maximize category diversity inside budget
  for (const { p } of scored) {
    if (picked.length >= 6) break;
    if (total + p.price <= budget && !usedCats.has(p.category)) {
      picked.push(p);
      usedCats.add(p.category);
      total += p.price;
    }
  }
  // Pass 2: fill remaining budget with highest-scoring fits
  for (const { p } of scored) {
    if (picked.length >= 6) break;
    if (picked.some((x) => x.id === p.id)) continue;
    if (total + p.price <= budget) {
      picked.push(p);
      total += p.price;
    }
  }
  return picked;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export function SmartShoppingTools() {
  const { allProducts, addToCart, cartTotal, currency, navigate, showToast } = useApp();
  const [activeTab, setActiveTab] = useState<ToolTab>('budget');
  const activeSale = useMemo(() => getActiveFestivalSale(), []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of allProducts) {
      if (p.category) set.add(p.category);
    }
    return ['All', ...Array.from(set).sort()];
  }, [allProducts]);

  // 1) Budget Basket Auto-Builder
  const [budget, setBudget] = useState<number>(1000);
  const [budgetCategory, setBudgetCategory] = useState<string>('All');
  const [shuffleSeed, setShuffleSeed] = useState<number>(0);

  const basketItems = useMemo(
    () => buildBudgetBasket(allProducts, budget, budgetCategory, shuffleSeed),
    [allProducts, budget, budgetCategory, shuffleSeed],
  );
  const basketTotal = useMemo(() => basketItems.reduce((s, p) => s + p.price, 0), [basketItems]);
  const basketMrp = useMemo(
    () => basketItems.reduce((s, p) => s + (p.originalPrice && p.originalPrice > p.price ? p.originalPrice : p.price), 0),
    [basketItems],
  );
  const basketRemaining = Math.max(0, budget - basketTotal);

  const handleAddBasketToCart = async () => {
    if (basketItems.length === 0) return;
    let added = 0;
    for (const p of basketItems) {
      const ok = await addToCart(p, 1);
      if (ok) added += 1;
    }
    if (added > 0) {
      showToast(`Added ${added} curated item(s) to your bag`, 'success');
      trackStoreEvent('budget_basket_added', `Added ${added}-item budget basket under ₹${budget} (₹${basketTotal})`, budget);
    }
  };

  // 2) Custom Bundle Builder
  const [bundleIds, setBundleIds] = useState<number[]>([]);
  const [bundleSearch, setBundleSearch] = useState('');

  const bundleProducts = useMemo(
    () => bundleIds.map((id) => allProducts.find((p) => p.id === id)).filter((p): p is Product => Boolean(p)),
    [allProducts, bundleIds],
  );

  const bundleCandidates = useMemo(() => {
    const q = bundleSearch.trim().toLowerCase();
    return allProducts
      .filter((p) => {
        if (p.stock <= 0) return false;
        if (!q) return true;
        return p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
      })
      .slice(0, 6);
  }, [allProducts, bundleSearch]);

  const bundleStats = useMemo(() => {
    const count = bundleProducts.length;
    const subtotal = bundleProducts.reduce((s, p) => s + p.price, 0);
    const mrpTotal = bundleProducts.reduce(
      (s, p) => s + (p.originalPrice && p.originalPrice > p.price ? p.originalPrice : p.price),
      0,
    );
    const bundlePercent = getBundlePercent(count);
    const bundleDiscount = Math.round((subtotal * bundlePercent) / 100);
    const afterBundle = Math.max(0, subtotal - bundleDiscount);
    const couponDiscount =
      activeSale && afterBundle >= activeSale.minOrder
        ? Math.min(activeSale.maxDiscount, Math.round((afterBundle * activeSale.discountPercent) / 100))
        : 0;
    const finalTotal = Math.max(0, afterBundle - couponDiscount);
    return {
      count,
      subtotal,
      mrpTotal,
      bundlePercent,
      bundleDiscount,
      couponDiscount,
      finalTotal,
      totalSaved: Math.max(0, mrpTotal - finalTotal),
    };
  }, [activeSale, bundleProducts]);

  const toggleBundleItem = (id: number) => {
    setBundleIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) {
        showToast('Maximum 4 items allowed per custom bundle.', 'info');
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleAddBundleToCart = async () => {
    if (bundleProducts.length === 0) return;
    let added = 0;
    for (const p of bundleProducts) {
      const ok = await addToCart(p, 1);
      if (ok) added += 1;
    }
    if (added > 0) {
      showToast(`Added ${added} bundle item(s) to bag`, 'success');
      trackStoreEvent('bundle_added', `Added ${added}-item custom bundle (₹${bundleStats.finalTotal} est.)`, added);
    }
  };

  // 3) Side-by-Side Product Battle
  const [compareA, setCompareA] = useState<number>(0);
  const [compareB, setCompareB] = useState<number>(0);

  useEffect(() => {
    if (allProducts.length >= 2 && compareA === 0 && compareB === 0) {
      setCompareA(allProducts[0].id);
      const different = allProducts.find((p) => p.category !== allProducts[0].category) ?? allProducts[1];
      setCompareB(different.id);
    }
  }, [allProducts, compareA, compareB]);

  const prodA = useMemo(() => allProducts.find((p) => p.id === compareA) ?? allProducts[0] ?? null, [allProducts, compareA]);
  const prodB = useMemo(() => allProducts.find((p) => p.id === compareB) ?? allProducts[1] ?? null, [allProducts, compareB]);

  const comparison = useMemo(() => {
    if (!prodA || !prodB) return null;
    const scoreOf = (p: Product) => {
      const disc = getDiscountPercent(p);
      const ratingPts = (p.rating / 5) * 45;
      const discPts = Math.min(35, disc * 0.6);
      const stockPts = p.stock > 0 ? 15 : 0;
      const pricePts = p.price <= 500 ? 5 : p.price <= 1500 ? 3 : 1;
      return Math.round(ratingPts + discPts + stockPts + pricePts);
    };
    const scoreA = scoreOf(prodA);
    const scoreB = scoreOf(prodB);
    const winner = scoreA === scoreB ? (prodA.price <= prodB.price ? prodA : prodB) : scoreA > scoreB ? prodA : prodB;
    const gstA = getProductGstInfo(prodA.category, prodA.price, prodA.name);
    const gstB = getProductGstInfo(prodB.category, prodB.price, prodB.name);
    return { scoreA, scoreB, winner, gstA, gstB };
  }, [prodA, prodB]);

  // 4) Price-Drop Watchlist
  const [watches, setWatches] = useState<PriceWatchEntry[]>(() => {
    try {
      const raw = localStorage.getItem(WATCH_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as PriceWatchEntry[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [watchProductId, setWatchProductId] = useState<number>(0);
  const [watchTarget, setWatchTarget] = useState<number>(0);

  useEffect(() => {
    if (allProducts.length > 0 && watchProductId === 0) {
      const sample = allProducts.find((p) => p.price >= 200) ?? allProducts[0];
      setWatchProductId(sample.id);
      setWatchTarget(Math.max(1, Math.round(sample.price * 0.8)));
    }
  }, [allProducts, watchProductId]);

  const selectedWatchProd = useMemo(
    () => allProducts.find((p) => p.id === watchProductId) ?? allProducts[0] ?? null,
    [allProducts, watchProductId],
  );

  const saveWatches = (next: PriceWatchEntry[]) => {
    setWatches(next);
    try {
      localStorage.setItem(WATCH_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const handleAddWatch = () => {
    if (!selectedWatchProd) return;
    const target = Math.max(1, Math.min(selectedWatchProd.price, Math.round(watchTarget || selectedWatchProd.price * 0.85)));
    const next = [
      { productId: selectedWatchProd.id, targetPrice: target, createdAt: new Date().toISOString() },
      ...watches.filter((w) => w.productId !== selectedWatchProd.id),
    ].slice(0, 10);
    saveWatches(next);
    showToast(`Price watch saved for ${selectedWatchProd.name} at ${formatMoney(target, currency)}`, 'success');
    trackStoreEvent(
      'price_watch_set',
      `Set price watch on "${selectedWatchProd.name}" target ₹${target} (now ₹${selectedWatchProd.price})`,
      selectedWatchProd.id,
    );
  };

  const handleRemoveWatch = (productId: number) => {
    saveWatches(watches.filter((w) => w.productId !== productId));
  };

  // 5) Voice & Smart Command Finder
  const [commandInput, setCommandInput] = useState('');
  const [listening, setListening] = useState(false);
  const [commandFeedback, setCommandFeedback] = useState<string>('');
  const [commandMatches, setCommandMatches] = useState<Product[]>([]);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);

  const runSmartCommand = (rawText: string) => {
    const clean = rawText.trim();
    if (!clean) return;
    setCommandInput(clean);
    const lower = clean.toLowerCase();

    if (lower.includes('compare') || lower.includes('vs') || lower.includes('battle')) {
      setActiveTab('compare');
      setCommandFeedback('Switched to Side-by-Side Product Comparison.');
      trackStoreEvent('voice_command', `Command: "${clean}" -> compare`, 'compare');
      return;
    }
    if (lower.includes('bundle') || lower.includes('combo')) {
      setActiveTab('bundle');
      setCommandFeedback('Switched to Custom Bundle Builder.');
      trackStoreEvent('voice_command', `Command: "${clean}" -> bundle`, 'bundle');
      return;
    }
    if (lower.includes('watch') || lower.includes('alert') || lower.includes('drop')) {
      setActiveTab('watch');
      setCommandFeedback('Switched to Price-Drop Watchlist.');
      trackStoreEvent('voice_command', `Command: "${clean}" -> watch`, 'watch');
      return;
    }

    let maxPrice = Infinity;
    const priceMatch = lower.match(/(?:under|below|less than|<=?|max)\s*₹?\s*(\d+)/i);
    if (priceMatch) {
      maxPrice = Math.max(1, Number(priceMatch[1]));
    } else if (lower.includes('1 rupee') || lower.includes('₹1') || lower.includes('1 rs') || lower.includes('rs 1')) {
      maxPrice = 10;
    } else if (lower.includes('cheap') || lower.includes('sasta') || lower.includes('lowest')) {
      const sortedCheap = [...allProducts].filter((p) => p.stock > 0).sort((a, b) => a.price - b.price).slice(0, 4);
      setCommandMatches(sortedCheap);
      setCommandFeedback(`Showing ${sortedCheap.length} lowest-priced in-stock picks.`);
      trackStoreEvent('voice_command', `Command: "${clean}" -> cheapest`, sortedCheap.length);
      return;
    }

    const matchedCat = categories.find(
      (c) => c !== 'All' && lower.includes(c.toLowerCase().split(' ')[0]),
    );

    const stopWords = new Set(['under', 'below', 'less', 'than', 'show', 'me', 'find', 'buy', 'add', 'best', 'deals', 'deal', 'items', 'item', 'products', 'product', 'for', 'the', 'max', 'rs', 'rupee', 'rupees']);
    const keywords = lower
      .replace(/₹\d+|\b\d+\b/g, '')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stopWords.has(w) && (!matchedCat || !matchedCat.toLowerCase().includes(w)));

    const filtered = allProducts
      .filter((p) => {
        if (p.stock <= 0 || p.price > maxPrice) return false;
        if (matchedCat && p.category !== matchedCat) return false;
        if (keywords.length > 0) {
          const hay = `${p.name} ${p.category} ${p.description}`.toLowerCase();
          return keywords.some((kw) => hay.includes(kw));
        }
        return true;
      })
      .sort((a, b) => b.rating - a.rating || a.price - b.price)
      .slice(0, 6);

    setCommandMatches(filtered);
    const parts = [
      matchedCat ? matchedCat : 'all categories',
      Number.isFinite(maxPrice) ? `under ₹${maxPrice}` : null,
    ].filter(Boolean);
    setCommandFeedback(
      filtered.length > 0
        ? `Found ${filtered.length} real match(es) in ${parts.join(', ')}.`
        : `No exact matches for "${clean}". Try "under 500" or "1 rupee deals".`,
    );
    trackStoreEvent('voice_command', `Command: "${clean}" (${filtered.length} results)`, filtered.length);
  };

  const handleToggleMic = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Voice mic is not supported in this browser. Type a command or click an example.', 'info');
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        setListening(false);
        if (transcript) runSmartCommand(transcript);
      };
      rec.onerror = () => {
        setListening(false);
        showToast('Could not hear clearly. Try typing your command below.', 'info');
      };
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      showToast('Unable to start microphone.', 'error');
    }
  };

  // Savings summary footer
  const freeDeliveryLeft = Math.max(0, FREE_DELIVERY_THRESHOLD - cartTotal);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const handleCopySummary = async () => {
    const lines = [
      'Kartx Shopping Summary',
      `Current Bag Total: ${formatMoney(cartTotal, currency)}`,
      freeDeliveryLeft === 0
        ? 'Free Delivery: Unlocked'
        : `Add ${formatMoney(freeDeliveryLeft, currency)} more for Free Delivery`,
      activeSale ? `Active Festival Code: ${activeSale.code} (${activeSale.discountPercent}% OFF)` : 'Standard Coupon: KARTX10',
      `Active Price Watches: ${watches.length}`,
      bundleProducts.length >= 2 ? `Custom Bundle Savings: ${formatMoney(bundleStats.totalSaved, currency)}` : null,
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
    } catch {
      // clipboard fallback ignored
    }
    setCopiedSummary(true);
    showToast('Shopping summary copied!', 'success');
    trackStoreEvent('savings_summary_copied', `Copied personal savings summary (${watches.length} watches, bag ₹${cartTotal})`);
    window.setTimeout(() => setCopiedSummary(false), 1800);
  };

  if (allProducts.length === 0) return null;

  const tabs: { id: ToolTab; label: string; icon: typeof Wallet }[] = [
    { id: 'budget', label: 'Budget Basket', icon: Wallet },
    { id: 'bundle', label: 'Bundle Builder', icon: Layers },
    { id: 'compare', label: 'Product Compare', icon: Scale },
    { id: 'watch', label: 'Price Watch', icon: TrendingDown },
    { id: 'voice', label: 'Voice Finder', icon: Mic },
  ];

  return (
    <section className="max-w-[1280px] mx-auto px-4 sm:px-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {/* Header + Segmented Navigation Tabs */}
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-xl">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Built exclusively for Kartx · Powered by live catalog pricing
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-1 text-balance">
              Smart Shopping Tools
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Smart shopping tools"
            className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl overflow-x-auto no-scrollbar"
          >
            {tabs.map((t) => {
              const Icon = t.icon;
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  role="tab"
                  type="button"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-white dark:bg-slate-900 text-[#1E3A8A] dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.label}</span>
                  {t.id === 'watch' && watches.length > 0 && (
                    <span className="font-mono tabular-nums text-[10px] text-[#F97316]">
                      {watches.length}
                    </span>
                  )}
                  {t.id === 'bundle' && bundleIds.length > 0 && (
                    <span className="font-mono tabular-nums text-[10px] text-[#F97316]">
                      {bundleIds.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Workspace Body */}
        <div className="p-5 sm:p-6">
          {/* 1. BUDGET BASKET AUTO-BUILDER */}
          {activeTab === 'budget' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-4 space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                    Maximum Budget: <span className="font-mono tabular-nums text-[#1E3A8A] dark:text-sky-400">{formatMoney(budget, currency)}</span>
                  </label>
                  <input
                    type="range"
                    min={100}
                    max={10000}
                    step={50}
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value))}
                    className="w-full accent-[#F97316] cursor-pointer"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    {BUDGET_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setBudget(preset)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          budget === preset
                            ? 'bg-[#1E3A8A] text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {formatMoney(preset, currency)}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                    Category Focus
                  </label>
                  <select
                    value={budgetCategory}
                    onChange={(e) => {
                      setBudgetCategory(e.target.value);
                      setShuffleSeed(0);
                    }}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Combo Total</span>
                    <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatMoney(basketTotal, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Budget Remaining</span>
                    <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatMoney(basketRemaining, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">MRP Discount Saved</span>
                    <span className="font-mono font-semibold tabular-nums text-[#EA580C] dark:text-orange-400">
                      {formatMoney(Math.max(0, basketMrp - basketTotal), currency)}
                    </span>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShuffleSeed((s) => s + 1)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    Shuffle
                  </button>
                  <button
                    type="button"
                    onClick={handleAddBasketToCart}
                    disabled={basketItems.length === 0}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#172D6B] text-white text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    Add All ({basketItems.length}) to Bag
                  </button>
                </div>
              </div>

              <div className="lg:col-span-8">
                {basketItems.length === 0 ? (
                  <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                    No in-stock products fit under {formatMoney(budget, currency)} in {budgetCategory}. Try raising your budget or switching to All categories.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
                    {basketItems.map((p) => (
                      <div key={p.id} className="py-3.5 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <ProductThumb product={p} />
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => navigate(`/product/${p.slug || p.id}`)}
                              className="text-sm font-semibold text-slate-900 dark:text-white hover:text-[#1E3A8A] dark:hover:text-sky-400 text-left truncate block max-w-full cursor-pointer"
                            >
                              {p.name}
                            </button>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                              {p.category} · {p.rating.toFixed(1)} rating · {p.stock} in stock
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                            {formatMoney(p.price, currency)}
                          </p>
                          {p.originalPrice && p.originalPrice > p.price && (
                            <p className="font-mono text-[11px] tabular-nums text-slate-400 line-through">
                              {formatMoney(p.originalPrice, currency)}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. CUSTOM BUNDLE BUILDER */}
          {activeTab === 'bundle' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Pick 2 items for 5% extra · 3 items for 10% extra · 4 items for 15% extra savings
                  </p>
                  <div className="relative w-full sm:w-56">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={bundleSearch}
                      onChange={(e) => setBundleSearch(e.target.value)}
                      placeholder="Search items to add"
                      className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
                  {bundleCandidates.map((p) => {
                    const selected = bundleIds.includes(p.id);
                    return (
                      <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <ProductThumb product={p} size="sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                              {p.name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {p.category} · {formatMoney(p.price, currency)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleBundleItem(p.id)}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            selected
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          {selected ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                          {selected ? 'Added' : 'Select'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Your Custom Bundle ({bundleStats.count}/4)
                  </h3>
                  {bundleIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setBundleIds([])}
                      className="text-xs font-medium text-slate-500 hover:text-rose-600 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {bundleProducts.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                    Select at least 2 products from the list to unlock extra bundle savings.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {bundleProducts.map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-700 dark:text-slate-200 truncate">{p.name}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                            {formatMoney(p.price, currency)}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleBundleItem(p.id)}
                            aria-label={`Remove ${p.name}`}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Regular Total</span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatMoney(bundleStats.subtotal, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">
                      Bundle Tier Discount ({bundleStats.bundlePercent}%)
                    </span>
                    <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      -{formatMoney(bundleStats.bundleDiscount, currency)}
                    </span>
                  </div>
                  {activeSale && (
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">
                        Est. {activeSale.code} ({activeSale.discountPercent}%)
                      </span>
                      <span className="font-mono tabular-nums text-[#EA580C] dark:text-orange-400">
                        -{formatMoney(bundleStats.couponDiscount, currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-sm font-bold">
                    <span className="text-slate-900 dark:text-white">Estimated Net Total</span>
                    <span className="font-mono tabular-nums text-[#1E3A8A] dark:text-sky-400">
                      {formatMoney(bundleStats.finalTotal, currency)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAddBundleToCart}
                  disabled={bundleProducts.length === 0}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  Add Bundle to Bag
                </button>
              </div>
            </div>
          )}

          {/* 3. SIDE-BY-SIDE PRODUCT BATTLE */}
          {activeTab === 'compare' && prodA && prodB && comparison && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                    Product A
                  </label>
                  <select
                    value={prodA.id}
                    onChange={(e) => setCompareA(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    {allProducts.slice(0, 80).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatMoney(p.price, currency)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                    Product B
                  </label>
                  <select
                    value={prodB.id}
                    onChange={(e) => setCompareB(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    {allProducts.slice(0, 80).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatMoney(p.price, currency)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto border-t border-b border-slate-200 dark:border-slate-800">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left">
                      <th className="py-3 pr-4 text-xs font-semibold text-slate-500 dark:text-slate-400 w-36">
                        Attribute
                      </th>
                      <th className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                        <div className="flex items-center gap-3">
                          <ProductThumb product={prodA} size="sm" />
                          <span className="truncate max-w-[200px]">{prodA.name}</span>
                        </div>
                      </th>
                      <th className="py-3 pl-4 font-semibold text-slate-900 dark:text-white">
                        <div className="flex items-center gap-3">
                          <ProductThumb product={prodB} size="sm" />
                          <span className="truncate max-w-[200px]">{prodB.name}</span>
                        </div>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs sm:text-sm">
                    <tr>
                      <td className="py-3 pr-4 text-slate-500 dark:text-slate-400">Price</td>
                      <td className={`py-3 px-4 font-mono tabular-nums font-bold ${prodA.price <= prodB.price ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-900 dark:text-white'}`}>
                        {formatMoney(prodA.price, currency)}
                      </td>
                      <td className={`py-3 pl-4 font-mono tabular-nums font-bold ${prodB.price < prodA.price ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-900 dark:text-white'}`}>
                        {formatMoney(prodB.price, currency)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 pr-4 text-slate-500 dark:text-slate-400">Discount</td>
                      <td className={`py-3 px-4 font-mono tabular-nums ${getDiscountPercent(prodA) >= getDiscountPercent(prodB) ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-slate-700 dark:text-slate-300'}`}>
                        {getDiscountPercent(prodA)}% off
                      </td>
                      <td className={`py-3 pl-4 font-mono tabular-nums ${getDiscountPercent(prodB) > getDiscountPercent(prodA) ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-slate-700 dark:text-slate-300'}`}>
                        {getDiscountPercent(prodB)}% off
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 pr-4 text-slate-500 dark:text-slate-400">Rating</td>
                      <td className={`py-3 px-4 font-mono tabular-nums ${prodA.rating >= prodB.rating ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-slate-700 dark:text-slate-300'}`}>
                        {prodA.rating.toFixed(1)} / 5 ({prodA.reviewCount} reviews)
                      </td>
                      <td className={`py-3 pl-4 font-mono tabular-nums ${prodB.rating > prodA.rating ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-slate-700 dark:text-slate-300'}`}>
                        {prodB.rating.toFixed(1)} / 5 ({prodB.reviewCount} reviews)
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 pr-4 text-slate-500 dark:text-slate-400">GST Slab</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {comparison.gstA.rate}% · HSN {comparison.gstA.hsn}
                      </td>
                      <td className="py-3 pl-4 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {comparison.gstB.rate}% · HSN {comparison.gstB.hsn}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 pr-4 text-slate-500 dark:text-slate-400">Availability</td>
                      <td className="py-3 px-4 tabular-nums text-slate-700 dark:text-slate-300">
                        {prodA.stock > 0 ? `${prodA.stock} in stock` : 'Out of stock'}
                      </td>
                      <td className="py-3 pl-4 tabular-nums text-slate-700 dark:text-slate-300">
                        {prodB.stock > 0 ? `${prodB.stock} in stock` : 'Out of stock'}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 pr-4 text-slate-500 dark:text-slate-400">Overall Value</td>
                      <td className="py-3 px-4 font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {comparison.scoreA} / 100
                      </td>
                      <td className="py-3 pl-4 font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {comparison.scoreB} / 100
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm text-slate-800 dark:text-slate-100">
                  <Award className="w-4 h-4 text-[#F97316] shrink-0" />
                  <span>
                    Better value pick: <strong>{comparison.winner.name}</strong> at{' '}
                    <span className="font-mono tabular-nums">{formatMoney(comparison.winner.price, currency)}</span>
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/product/${comparison.winner.slug || comparison.winner.id}`)}
                    className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    View Details
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await addToCart(comparison.winner, 1);
                      trackStoreEvent('compare_buy_winner', `Bought comparison winner: ${comparison.winner.name}`, comparison.winner.id);
                    }}
                    className="px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#172D6B] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Add Winner to Bag
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 4. PRICE-DROP WATCHLIST */}
          {activeTab === 'watch' && selectedWatchProd && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Select Product to Watch
                  </label>
                  <select
                    value={selectedWatchProd.id}
                    onChange={(e) => {
                      const next = allProducts.find((p) => p.id === Number(e.target.value));
                      if (next) {
                        setWatchProductId(next.id);
                        setWatchTarget(Math.max(1, Math.round(next.price * 0.85)));
                      }
                    }}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    {allProducts.slice(0, 80).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatMoney(p.price, currency)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Target Price
                    </span>
                    <span className="font-mono tabular-nums font-bold text-[#1E3A8A] dark:text-sky-400">
                      {formatMoney(watchTarget, currency)} (now {formatMoney(selectedWatchProd.price, currency)})
                    </span>
                  </div>
                  <input
                    type="range"
                    min={Math.max(1, Math.round(selectedWatchProd.price * 0.4))}
                    max={selectedWatchProd.price}
                    step={1}
                    value={Math.min(watchTarget, selectedWatchProd.price)}
                    onChange={(e) => setWatchTarget(Number(e.target.value))}
                    className="w-full accent-[#F97316] cursor-pointer"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleAddWatch}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#172D6B] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5" />
                  Save Price-Drop Alert
                </button>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  We automatically check your target against both live selling price and any active festival coupon.
                </p>
              </div>

              <div className="lg:col-span-7">
                {watches.length === 0 ? (
                  <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                    No active price watches yet. Set a target price on the left to track drops automatically.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
                    {watches.map((entry) => {
                      const prod = allProducts.find((p) => p.id === entry.productId);
                      if (!prod) return null;
                      const effPrice =
                        activeSale && prod.price >= activeSale.minOrder
                          ? Math.max(1, prod.price - Math.min(activeSale.maxDiscount, Math.round((prod.price * activeSale.discountPercent) / 100)))
                          : prod.price;
                      const reached = effPrice <= entry.targetPrice;
                      return (
                        <div key={entry.productId} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <ProductThumb product={prod} size="sm" />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {prod.name}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                                Target {formatMoney(entry.targetPrice, currency)} · Now {formatMoney(prod.price, currency)}
                                {effPrice < prod.price && activeSale
                                  ? ` · ${formatMoney(effPrice, currency)} with ${activeSale.code}`
                                  : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`text-xs font-semibold ${
                                reached ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {reached ? 'Target reached' : 'Watching'}
                            </span>
                            <button
                              type="button"
                              onClick={() => void addToCart(prod, 1)}
                              className="px-3 py-1.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                            >
                              Buy
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveWatch(entry.productId)}
                              aria-label={`Delete watch for ${prod.name}`}
                              className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 5. VOICE & SMART COMMAND FINDER */}
          {activeTab === 'voice' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={handleToggleMic}
                  className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    listening
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-[#F97316] hover:bg-[#EA580C] text-white'
                  }`}
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  {listening ? 'Stop Listening' : 'Speak Command'}
                </button>
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={commandInput}
                    onChange={(e) => setCommandInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') runSmartCommand(commandInput);
                    }}
                    placeholder='Try "under 200 electronics" or "1 rupee deals" or "compare"'
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => runSmartCommand(commandInput)}
                  className="px-5 py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#172D6B] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Run
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">Quick commands:</span>
                {VOICE_EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => runSmartCommand(ex)}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {ex}
                  </button>
                ))}
              </div>

              {commandFeedback && (
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  {commandFeedback}
                </p>
              )}

              {commandMatches.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {commandMatches.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ProductThumb product={p} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {p.name}
                          </p>
                          <p className="font-mono text-xs tabular-nums text-[#1E3A8A] dark:text-sky-400 mt-0.5">
                            {formatMoney(p.price, currency)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void addToCart(p, 1)}
                        className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] hover:bg-[#172D6B] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Summary Bar: Free Delivery Tracker & Shareable Summary */}
        <div className="px-5 sm:px-6 py-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Truck className="w-4 h-4 text-[#1E3A8A] dark:text-sky-400 shrink-0" />
              {freeDeliveryLeft === 0
                ? 'Free delivery unlocked on your current bag'
                : `Add ${formatMoney(freeDeliveryLeft, currency)} more for free delivery`}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Bag: {formatMoney(cartTotal, currency)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {watches.length} price watch{watches.length === 1 ? '' : 'es'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopySummary}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedSummary ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              Copy Summary
            </button>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#1E3A8A] dark:text-sky-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Browse All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
