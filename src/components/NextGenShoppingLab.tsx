import { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  Check,
  ClipboardList,
  Copy,
  FileSpreadsheet,
  Gift,
  Handshake,
  Leaf,
  MapPin,
  Package,
  Plus,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { trackStoreEvent } from '../lib/activity.ts';
import { STORE_BRANCHES } from '../lib/branches.ts';
import { useApp } from '../lib/context.tsx';
import { getActiveFestivalSale } from '../lib/festivals.ts';
import { formatMoney, resolveAssetUrl } from '../lib/format.ts';
import {
  DEFAULT_GIFT_WRAP_FEE,
  FREE_DELIVERY_THRESHOLD,
  GIFT_NOTE_TEMPLATES,
  getProductGstInfo,
} from '../lib/pricing.ts';
import type { Product } from '../types.ts';

type LabTab = 'emi' | 'bargain' | 'gift' | 'list' | 'gst' | 'delivery';

interface SharedListItem {
  id: string;
  productId: number | null;
  name: string;
  price: number;
  qty: number;
  assignee: string;
  done: boolean;
}

interface BargainLog {
  productName: string;
  offer: number;
  outcome: 'accepted' | 'counter' | 'rejected';
  code?: string;
  timestamp: string;
}

const LIST_STORAGE_KEY = 'kartx_shared_list_v1';
const BARGAIN_STORAGE_KEY = 'kartx_bargain_history_v1';

const RECIPIENTS = [
  { id: 'anyone', label: 'Anyone', keywords: [] as string[] },
  { id: 'tech', label: 'Tech Lover', keywords: ['electronic', 'audio', 'headphone', 'watch', 'usb', 'mouse', 'keyboard', 'speaker'] },
  { id: 'fashion', label: 'Fashion', keywords: ['fashion', 'shirt', 'watch', 'bag', 'sunglass', 'shoe', 'hoodie'] },
  { id: 'home', label: 'Home', keywords: ['home', 'kitchen', 'lamp', 'mug', 'bottle', 'decor', 'kettle'] },
  { id: 'fitness', label: 'Fitness', keywords: ['sport', 'fitness', 'yoga', 'gym', 'bottle', 'band'] },
  { id: 'books', label: 'Student', keywords: ['book', 'study', 'notebook', 'bag', 'lamp', 'desk'] },
] as const;

const PINCODE_ZONES: Record<string, { region: string; daysMin: number; daysMax: number; distanceKm: number; hubIndex: number }> = {
  '3': { region: 'Gujarat & Rajasthan (Local Hub)', daysMin: 1, daysMax: 2, distanceKm: 180, hubIndex: 0 },
  '4': { region: 'Maharashtra, MP & Goa', daysMin: 2, daysMax: 3, distanceKm: 560, hubIndex: 1 },
  '1': { region: 'Delhi NCR, Punjab & Haryana', daysMin: 2, daysMax: 4, distanceKm: 930, hubIndex: 2 },
  '2': { region: 'Uttar Pradesh & Uttarakhand', daysMin: 3, daysMax: 4, distanceKm: 980, hubIndex: 2 },
  '5': { region: 'Karnataka, Telangana & AP', daysMin: 3, daysMax: 5, distanceKm: 1220, hubIndex: 3 },
  '6': { region: 'Tamil Nadu & Kerala', daysMin: 3, daysMax: 5, distanceKm: 1480, hubIndex: 3 },
  '7': { region: 'West Bengal, Odisha & East', daysMin: 4, daysMax: 6, distanceKm: 1650, hubIndex: 0 },
  '8': { region: 'Bihar & Jharkhand', daysMin: 4, daysMax: 6, distanceKm: 1450, hubIndex: 2 },
  '9': { region: 'Army Postal / Remote Zone', daysMin: 5, daysMax: 8, distanceKm: 1850, hubIndex: 0 },
};

function addDaysFormatted(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

function SmallThumb({ product }: { product: Product }) {
  const [failed, setFailed] = useState(false);
  if (failed || !product.imageUrl) {
    return (
      <div className="w-12 h-12 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400 shrink-0">
        <Package className="w-4 h-4" />
      </div>
    );
  }
  return (
    <img
      src={resolveAssetUrl(product.imageUrl)}
      alt={product.name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-12 h-12 rounded-lg object-cover bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0"
    />
  );
}

export function NextGenShoppingLab() {
  const { allProducts, addToCart, cartItems, cartTotal, currency, showToast, navigate } = useApp();
  const activeSale = useMemo(() => getActiveFestivalSale(), []);
  const [tab, setTab] = useState<LabTab>('emi');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyText = async (text: string, label: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // clipboard fallback ignored
    }
    setCopiedId(key);
    showToast(`${label} copied!`, 'success');
    window.setTimeout(() => setCopiedId((c) => (c === key ? null : c)), 1800);
  };

  // ---------- 1. EMI & Affordability Calculator ----------
  const [emiProductId, setEmiProductId] = useState<number>(0);
  const [emiMonths, setEmiMonths] = useState<number>(6);
  const [emiNoCost, setEmiNoCost] = useState<boolean>(true);
  const [emiRate, setEmiRate] = useState<number>(14);
  const [emiDownPct, setEmiDownPct] = useState<number>(0);

  useEffect(() => {
    if (allProducts.length > 0 && emiProductId === 0) {
      const highVal = allProducts.find((p) => p.stock > 0 && p.price >= 1500) ?? allProducts[0];
      setEmiProductId(highVal.id);
    }
  }, [allProducts, emiProductId]);

  const emiProduct = useMemo(
    () => allProducts.find((p) => p.id === emiProductId) ?? allProducts[0] ?? null,
    [allProducts, emiProductId],
  );

  const emiCalc = useMemo(() => {
    if (!emiProduct) return null;
    const gst = getProductGstInfo(emiProduct.category, emiProduct.price, emiProduct.name);
    const totalPrice = emiProduct.price + Math.round((emiProduct.price * gst.rate) / 100);
    const downPayment = Math.round((totalPrice * emiDownPct) / 100);
    const principal = Math.max(0, totalPrice - downPayment);
    const annualRate = emiNoCost ? 0 : emiRate;
    let monthlyEmi = 0;
    if (principal > 0) {
      if (annualRate === 0) {
        monthlyEmi = Math.round(principal / emiMonths);
      } else {
        const r = annualRate / 12 / 100;
        const factor = Math.pow(1 + r, emiMonths);
        monthlyEmi = Math.round((principal * r * factor) / (factor - 1));
      }
    }
    const totalPayable = downPayment + monthlyEmi * emiMonths;
    const totalInterest = Math.max(0, totalPayable - totalPrice);
    const dailyCost = Math.max(1, Math.round(monthlyEmi / 30));
    return { totalPrice, downPayment, principal, monthlyEmi, totalPayable, totalInterest, dailyCost, gst };
  }, [emiDownPct, emiMonths, emiNoCost, emiProduct, emiRate]);

  // ---------- 2. Reverse Bargain / Smart Offer Maker ----------
  const [bargainProdId, setBargainProdId] = useState<number>(0);
  const [offerInput, setOfferInput] = useState<number>(0);
  const [bargainResult, setBargainResult] = useState<{
    status: 'accepted' | 'counter' | 'rejected';
    message: string;
    counterPrice?: number;
    couponCode?: string;
  } | null>(null);
  const [bargainHistory, setBargainHistory] = useState<BargainLog[]>(() => {
    try {
      const raw = localStorage.getItem(BARGAIN_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as BargainLog[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (allProducts.length > 0 && bargainProdId === 0) {
      const pick = allProducts.find((p) => p.stock > 0 && p.price >= 500) ?? allProducts[0];
      setBargainProdId(pick.id);
      setOfferInput(Math.round(pick.price * 0.9));
    }
  }, [allProducts, bargainProdId]);

  const bargainProduct = useMemo(
    () => allProducts.find((p) => p.id === bargainProdId) ?? allProducts[0] ?? null,
    [allProducts, bargainProdId],
  );

  const handleSubmitOffer = () => {
    if (!bargainProduct) return;
    const price = bargainProduct.price;
    const offer = Math.max(1, Math.round(offerInput));
    const ratio = offer / Math.max(1, price);
    const acceptFloor = bargainProduct.stock >= 25 ? 0.85 : 0.9;
    let res: NonNullable<typeof bargainResult>;
    if (ratio >= acceptFloor) {
      const discountPct = Math.round((1 - Math.min(1, ratio)) * 100);
      const code =
        discountPct >= 15 && activeSale
          ? activeSale.code
          : discountPct >= 12
            ? 'SPIN15'
            : discountPct >= 8
              ? 'KARTX10'
              : 'SPIN5';
      res = {
        status: 'accepted',
        message: `Offer accepted! Use coupon ${code} at checkout to lock in your deal.`,
        couponCode: code,
      };
    } else if (ratio >= 0.76) {
      const counter = Math.round((offer + price * acceptFloor) / 2);
      res = {
        status: 'counter',
        message: `Close! Our lowest counter-offer on this stock is ${formatMoney(counter, currency)}.`,
        counterPrice: counter,
        couponCode: 'KARTX10',
      };
    } else {
      const minPrice = Math.round(price * acceptFloor);
      res = {
        status: 'rejected',
        message: `Too low for this margin. Lowest offer we can consider is ${formatMoney(minPrice, currency)}.`,
      };
    }
    setBargainResult(res);
    const nextHist: BargainLog[] = [
      {
        productName: bargainProduct.name,
        offer,
        outcome: res.status,
        code: res.couponCode,
        timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      },
      ...bargainHistory,
    ].slice(0, 5);
    setBargainHistory(nextHist);
    try {
      localStorage.setItem(BARGAIN_STORAGE_KEY, JSON.stringify(nextHist));
    } catch {
      // ignore storage errors
    }
    trackStoreEvent('reverse_bargain', `Offered ₹${offer} on "${bargainProduct.name}" (${res.status})`, bargainProduct.id);
  };

  // ---------- 3. Smart Gift Finder ----------
  const [recipient, setRecipient] = useState<string>('anyone');
  const [giftMax, setGiftMax] = useState<number>(1500);
  const [includeWrap, setIncludeWrap] = useState<boolean>(true);
  const [giftTemplateIdx, setGiftTemplateIdx] = useState<number>(0);
  const [giftNote, setGiftNote] = useState<string>(GIFT_NOTE_TEMPLATES[0].text);

  const giftMatches = useMemo(() => {
    const rec = RECIPIENTS.find((r) => r.id === recipient) ?? RECIPIENTS[0];
    return allProducts
      .filter((p) => {
        if (p.stock <= 0 || p.price > giftMax) return false;
        if (rec.keywords.length === 0) return true;
        const hay = `${p.name} ${p.category} ${p.description}`.toLowerCase();
        return rec.keywords.some((kw) => hay.includes(kw));
      })
      .sort((a, b) => b.rating - a.rating || a.price - b.price)
      .slice(0, 4);
  }, [allProducts, giftMax, recipient]);

  // ---------- 4. Shared Family / Roommate Shopping List ----------
  const [listItems, setListItems] = useState<SharedListItem[]>(() => {
    try {
      const raw = localStorage.getItem(LIST_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SharedListItem[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [listProductId, setListProductId] = useState<number>(0);
  const [listAssignee, setListAssignee] = useState<string>('Shared');
  const [splitPeople, setSplitPeople] = useState<number>(2);

  useEffect(() => {
    if (allProducts.length > 0 && listProductId === 0) {
      setListProductId(allProducts[0].id);
    }
  }, [allProducts, listProductId]);

  const saveList = (next: SharedListItem[]) => {
    setListItems(next);
    try {
      localStorage.setItem(LIST_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const handleAddListItem = () => {
    const prod = allProducts.find((p) => p.id === listProductId);
    if (!prod) return;
    const item: SharedListItem = {
      id: `li-${Date.now()}`,
      productId: prod.id,
      name: prod.name,
      price: prod.price,
      qty: 1,
      assignee: listAssignee.trim().slice(0, 20) || 'Shared',
      done: false,
    };
    saveList([item, ...listItems]);
    showToast(`Added ${prod.name} to shared list`, 'success');
    trackStoreEvent('shared_list_add', `Added "${prod.name}" to shared list (${item.assignee})`, prod.id);
  };

  const listTotals = useMemo(() => {
    const pending = listItems.filter((i) => !i.done);
    const total = pending.reduce((s, i) => s + i.price * i.qty, 0);
    const perPerson = splitPeople > 0 ? Math.ceil(total / splitPeople) : total;
    return { pendingCount: pending.length, total, perPerson };
  }, [listItems, splitPeople]);

  const handleExportListToCart = async () => {
    const pending = listItems.filter((i) => !i.done && i.productId !== null);
    let added = 0;
    for (const item of pending) {
      const prod = allProducts.find((p) => p.id === item.productId);
      if (prod && (await addToCart(prod, item.qty))) added += 1;
    }
    if (added > 0) {
      showToast(`Moved ${added} list item(s) to your bag`, 'success');
      trackStoreEvent('shared_list_export', `Exported ${added} shared list items to bag`, added);
    }
  };

  // ---------- 5. GST & Business ITC Tax Saver ----------
  const [gstSource, setGstSource] = useState<'product' | 'bag'>('product');
  const [gstProductId, setGstProductId] = useState<number>(0);
  const [gstQty, setGstQty] = useState<number>(2);

  useEffect(() => {
    if (allProducts.length > 0 && gstProductId === 0) {
      const sample = allProducts.find((p) => p.category.toLowerCase().includes('electronic')) ?? allProducts[0];
      setGstProductId(sample.id);
    }
  }, [allProducts, gstProductId]);

  const gstCalc = useMemo(() => {
    if (gstSource === 'bag' && cartItems.length > 0) {
      let taxable = 0;
      let totalGst = 0;
      const rows = cartItems.map((ci) => {
        const info = getProductGstInfo(ci.category, ci.price, ci.name);
        const line = ci.price * ci.quantity;
        const tax = Math.round((line * info.rate) / 100);
        taxable += line;
        totalGst += tax;
        return { name: ci.name, qty: ci.quantity, line, rate: info.rate, hsn: info.hsn, tax };
      });
      return { rows, taxable, totalGst, cgst: Math.floor(totalGst / 2), sgst: totalGst - Math.floor(totalGst / 2), invoiceTotal: taxable + totalGst, effectiveBusinessCost: taxable };
    }
    const prod = allProducts.find((p) => p.id === gstProductId) ?? allProducts[0];
    if (!prod) return null;
    const info = getProductGstInfo(prod.category, prod.price, prod.name);
    const taxable = prod.price * Math.max(1, gstQty);
    const totalGst = Math.round((taxable * info.rate) / 100);
    return {
      rows: [{ name: prod.name, qty: Math.max(1, gstQty), line: taxable, rate: info.rate, hsn: info.hsn, tax: totalGst }],
      taxable,
      totalGst,
      cgst: Math.floor(totalGst / 2),
      sgst: totalGst - Math.floor(totalGst / 2),
      invoiceTotal: taxable + totalGst,
      effectiveBusinessCost: taxable,
    };
  }, [allProducts, cartItems, gstProductId, gstQty, gstSource]);

  // ---------- 6. Pincode Delivery & Carbon Eco Estimator ----------
  const [pincode, setPincode] = useState<string>('380009');
  const [checkedPin, setCheckedPin] = useState<string>('380009');
  const [deliveryMode, setDeliveryMode] = useState<'eco' | 'express'>('eco');

  const pinValid = /^[1-9]\d{5}$/.test(checkedPin);
  const pinInfo = useMemo(() => {
    if (!pinValid) return null;
    const zone = PINCODE_ZONES[checkedPin[0]] ?? PINCODE_ZONES['3'];
    const hub = STORE_BRANCHES[zone.hubIndex] ?? STORE_BRANCHES[0];
    const minDays = deliveryMode === 'express' ? Math.max(1, zone.daysMin - 1) : zone.daysMin + 1;
    const maxDays = deliveryMode === 'express' ? Math.max(minDays, zone.daysMax - 1) : zone.daysMax + 1;
    // Realistic parcel emission estimate (grams CO2 per shipment)
    const airCo2 = Math.round(140 + zone.distanceKm * 0.42);
    const ecoCo2 = Math.round(65 + zone.distanceKm * 0.14);
    const co2Saved = Math.max(0, airCo2 - ecoCo2);
    return {
      ...zone,
      hub,
      etaRange: `${addDaysFormatted(minDays)} – ${addDaysFormatted(maxDays)}`,
      airCo2,
      ecoCo2,
      co2Saved,
      codEligible: checkedPin[0] !== '9',
      freeDelivery: cartTotal >= FREE_DELIVERY_THRESHOLD,
    };
  }, [cartTotal, checkedPin, deliveryMode, pinValid]);

  const handleCheckPin = () => {
    const clean = pincode.replace(/\D/g, '').slice(0, 6);
    setPincode(clean);
    if (!/^[1-9]\d{5}$/.test(clean)) {
      showToast('Enter a valid 6-digit Indian pincode.', 'error');
      return;
    }
    setCheckedPin(clean);
    trackStoreEvent('pincode_check', `Checked delivery & eco estimate for pincode ${clean}`, clean);
  };

  if (allProducts.length === 0) return null;

  const tabs: { id: LabTab; label: string; icon: typeof Calculator }[] = [
    { id: 'emi', label: 'EMI Planner', icon: Calculator },
    { id: 'bargain', label: 'Make an Offer', icon: Handshake },
    { id: 'gift', label: 'Gift Matcher', icon: Gift },
    { id: 'list', label: 'Shared List', icon: ClipboardList },
    { id: 'gst', label: 'GST Tax Saver', icon: FileSpreadsheet },
    { id: 'delivery', label: 'ETA & Eco', icon: Leaf },
  ];

  return (
    <section className="max-w-[1280px] mx-auto px-4 sm:px-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {/* Header + Tab Selector */}
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col xl:flex-row xl:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              6 exclusive utilities · Accurate real-time calculations from Kartx inventory
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-1 text-balance">
              Shopping Utility Lab
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Shopping utility lab"
            className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl overflow-x-auto no-scrollbar"
          >
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-[#1E3A8A] dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6">
          {/* 1. SMART EMI & AFFORDABILITY CALCULATOR */}
          {tab === 'emi' && emiProduct && emiCalc && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-6 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Select Product
                  </label>
                  <select
                    value={emiProduct.id}
                    onChange={(e) => setEmiProductId(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    {allProducts.filter((p) => p.stock > 0).slice(0, 80).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatMoney(p.price, currency)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Repayment Tenure
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[3, 6, 9, 12, 18, 24].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setEmiMonths(m)}
                        className={`px-3 py-1.5 rounded-lg font-mono text-xs font-semibold tabular-nums whitespace-nowrap shrink-0 cursor-pointer ${
                          emiMonths === m
                            ? 'bg-[#1E3A8A] text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {m} mo
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">Down Payment</span>
                      <span className="font-mono tabular-nums">{emiDownPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={50}
                      step={5}
                      value={emiDownPct}
                      onChange={(e) => setEmiDownPct(Number(e.target.value))}
                      className="w-full accent-[#F97316] cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">Plan Type</span>
                      <button
                        type="button"
                        onClick={() => setEmiNoCost((v) => !v)}
                        className="text-[#1E3A8A] dark:text-sky-400 font-semibold cursor-pointer"
                      >
                        {emiNoCost ? 'Switch to Bank %' : 'Switch to No-Cost'}
                      </button>
                    </div>
                    {emiNoCost ? (
                      <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium pt-1">
                        0% No-Cost EMI selected
                      </p>
                    ) : (
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={10}
                          max={20}
                          step={0.5}
                          value={emiRate}
                          onChange={(e) => setEmiRate(Number(e.target.value))}
                          className="flex-1 accent-[#F97316] cursor-pointer"
                        />
                        <span className="font-mono text-xs tabular-nums w-12 text-right">{emiRate}%</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Monthly Installment</p>
                    <p className="font-mono text-3xl font-extrabold tabular-nums text-[#1E3A8A] dark:text-sky-400 mt-0.5">
                      {formatMoney(emiCalc.monthlyEmi, currency)}<span className="text-sm font-semibold text-slate-500">/mo</span>
                    </p>
                    <p className="text-xs text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                      About {formatMoney(emiCalc.dailyCost, currency)} per day for {emiMonths} months
                    </p>
                  </div>
                  <SmallThumb product={emiProduct} />
                </div>

                <div className="space-y-1.5 text-xs pt-3 border-t border-slate-200 dark:border-slate-700">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Price incl. {emiCalc.gst.rate}% GST</span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-white">{formatMoney(emiCalc.totalPrice, currency)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Down Payment Now</span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-white">{formatMoney(emiCalc.downPayment, currency)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Total Interest</span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-white">{formatMoney(emiCalc.totalInterest, currency)}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-sm font-bold">
                    <span className="text-slate-900 dark:text-white">Total Payable</span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-white">{formatMoney(emiCalc.totalPayable, currency)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void addToCart(emiProduct, 1)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#172D6B] text-white text-xs font-bold cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  Add Item to Bag
                </button>
              </div>
            </div>
          )}

          {/* 2. REVERSE BARGAIN / MAKE AN OFFER */}
          {tab === 'bargain' && bargainProduct && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-6 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Pick Product to Negotiate
                  </label>
                  <select
                    value={bargainProduct.id}
                    onChange={(e) => {
                      const next = allProducts.find((p) => p.id === Number(e.target.value));
                      if (next) {
                        setBargainProdId(next.id);
                        setOfferInput(Math.round(next.price * 0.9));
                        setBargainResult(null);
                      }
                    }}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    {allProducts.filter((p) => p.stock > 0 && p.price >= 199).slice(0, 80).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatMoney(p.price, currency)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">Your Offer Price</span>
                    <span className="font-mono font-bold tabular-nums text-[#1E3A8A] dark:text-sky-400">
                      {formatMoney(offerInput, currency)} (listed {formatMoney(bargainProduct.price, currency)})
                    </span>
                  </div>
                  <input
                    type="range"
                    min={Math.max(1, Math.round(bargainProduct.price * 0.5))}
                    max={bargainProduct.price}
                    step={1}
                    value={Math.min(offerInput, bargainProduct.price)}
                    onChange={(e) => setOfferInput(Number(e.target.value))}
                    className="w-full accent-[#F97316] cursor-pointer"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleSubmitOffer}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold cursor-pointer"
                >
                  <Handshake className="w-4 h-4" />
                  Submit Offer
                </button>

                {bargainResult && (
                  <div
                    className={`rounded-xl border p-4 text-xs space-y-2 ${
                      bargainResult.status === 'accepted'
                        ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                        : bargainResult.status === 'counter'
                          ? 'border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <p className="font-semibold">{bargainResult.message}</p>
                    <div className="flex flex-wrap gap-2">
                      {bargainResult.couponCode && (
                        <button
                          type="button"
                          onClick={() => void copyText(bargainResult.couponCode!, 'Coupon code', bargainResult.couponCode!)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-mono text-xs font-bold cursor-pointer"
                        >
                          {copiedId === bargainResult.couponCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          Copy {bargainResult.couponCode}
                        </button>
                      )}
                      {bargainResult.status !== 'rejected' && (
                        <button
                          type="button"
                          onClick={() => void addToCart(bargainProduct, 1)}
                          className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer"
                        >
                          Add to Bag
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-6 space-y-3">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Recent Offer History
                </p>
                {bargainHistory.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 border-t border-b border-slate-200 dark:border-slate-800">
                    Submit your first price offer to negotiate an instant discount code.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
                    {bargainHistory.map((h, i) => (
                      <div key={i} className="py-3 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-white truncate">{h.productName}</p>
                          <p className="text-slate-500 dark:text-slate-400 tabular-nums">
                            Offered {formatMoney(h.offer, currency)} · {h.timestamp}
                          </p>
                        </div>
                        <span className="font-semibold capitalize text-slate-700 dark:text-slate-200 shrink-0">
                          {h.outcome}{h.code ? ` · ${h.code}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 3. SMART GIFT MATCHER */}
          {tab === 'gift' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 space-y-4">
                <div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">Who is this gift for?</p>
                  <div className="flex flex-wrap gap-1.5">
                    {RECIPIENTS.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setRecipient(r.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                          recipient === r.id
                            ? 'bg-[#1E3A8A] text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">Gift Budget</span>
                    <span className="font-mono font-bold tabular-nums">{formatMoney(giftMax, currency)}</span>
                  </div>
                  <input
                    type="range"
                    min={199}
                    max={5000}
                    step={50}
                    value={giftMax}
                    onChange={(e) => setGiftMax(Number(e.target.value))}
                    className="w-full accent-[#F97316] cursor-pointer"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeWrap}
                    onChange={(e) => setIncludeWrap(e.target.checked)}
                    className="accent-[#F97316]"
                  />
                  Include premium gift wrap (+{formatMoney(DEFAULT_GIFT_WRAP_FEE, currency)})
                </label>

                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {GIFT_NOTE_TEMPLATES.map((tpl, idx) => (
                      <button
                        key={tpl.label}
                        type="button"
                        onClick={() => {
                          setGiftTemplateIdx(idx);
                          setGiftNote(tpl.text);
                        }}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                          giftTemplateIdx === idx
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    value={giftNote}
                    onChange={(e) => setGiftNote(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void copyText(giftNote, 'Gift note', 'gift-note')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E3A8A] dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy gift card message
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7 divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
                {giftMatches.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                    No gifts match under {formatMoney(giftMax, currency)}. Try raising the budget.
                  </p>
                ) : (
                  giftMatches.map((p) => {
                    const total = p.price + (includeWrap ? DEFAULT_GIFT_WRAP_FEE : 0);
                    return (
                      <div key={p.id} className="py-3.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <SmallThumb product={p} />
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => navigate(`/product/${p.slug || p.id}`)}
                              className="text-sm font-semibold text-slate-900 dark:text-white hover:text-[#1E3A8A] truncate block max-w-full cursor-pointer"
                            >
                              {p.name}
                            </button>
                            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {p.category} · {p.rating.toFixed(1)} rating · Total {formatMoney(total, currency)}{includeWrap ? ' incl. wrap' : ''}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await addToCart(p, 1);
                            trackStoreEvent('gift_added', `Added gift "${p.name}" (${recipient})`, p.id);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Add Gift
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* 4. SHARED FAMILY / ROOMMATE LIST */}
          {tab === 'list' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-6">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">Product</label>
                  <select
                    value={listProductId}
                    onChange={(e) => setListProductId(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  >
                    {allProducts.slice(0, 80).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatMoney(p.price, currency)})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">For Person</label>
                  <input
                    type="text"
                    value={listAssignee}
                    onChange={(e) => setListAssignee(e.target.value)}
                    placeholder="Shared / Name"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="button"
                    onClick={handleAddListItem}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add to List
                  </button>
                </div>
              </div>

              {listItems.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 border-t border-b border-slate-200 dark:border-slate-800">
                  Your shared family or roommate list is empty. Add items above to track and split costs.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
                  {listItems.map((item) => (
                    <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <label className="flex items-center gap-2.5 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.done}
                          onChange={() =>
                            saveList(listItems.map((x) => (x.id === item.id ? { ...x, done: !x.done } : x)))
                          }
                          className="accent-emerald-600"
                        />
                        <span className={`truncate ${item.done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white font-medium'}`}>
                          {item.name} · {item.assignee}
                        </span>
                      </label>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                          {formatMoney(item.price * item.qty, currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => saveList(listItems.filter((x) => x.id !== item.id))}
                          aria-label={`Remove ${item.name}`}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
                <div className="flex items-center gap-3">
                  <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                    Pending total: <strong>{formatMoney(listTotals.total, currency)}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    Split among
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={splitPeople}
                      onChange={(e) => setSplitPeople(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                      className="w-12 px-1.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums text-center"
                    />
                    = <strong>{formatMoney(listTotals.perPerson, currency)}/person</strong>
                  </label>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(
                        `Kartx Shared List (${listTotals.pendingCount} items)\n${listItems.filter((i) => !i.done).map((i) => `- ${i.name} (${i.assignee}): ₹${i.price * i.qty}`).join('\n')}\nTotal: ₹${listTotals.total} | Split (${splitPeople}): ₹${listTotals.perPerson}/person`,
                        'Shared list',
                        'shared-list',
                      )
                    }
                    className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap cursor-pointer"
                  >
                    Copy List
                  </button>
                  <button
                    type="button"
                    onClick={handleExportListToCart}
                    disabled={listTotals.pendingCount === 0}
                    className="px-3.5 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white font-bold disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    Move All to Bag
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 5. GST & BUSINESS ITC TAX SAVER */}
          {tab === 'gst' && gstCalc && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 space-y-4">
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
                  <button
                    type="button"
                    onClick={() => setGstSource('product')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                      gstSource === 'product' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    Single Product
                  </button>
                  <button
                    type="button"
                    onClick={() => setGstSource('bag')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                      gstSource === 'bag' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    My Bag ({cartItems.length})
                  </button>
                </div>

                {gstSource === 'product' ? (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Business Purchase Product
                      </label>
                      <select
                        value={gstProductId}
                        onChange={(e) => setGstProductId(Number(e.target.value))}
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
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Quantity
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={gstQty}
                        onChange={(e) => setGstQty(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                        className="w-28 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm tabular-nums"
                      />
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {cartItems.length > 0
                      ? 'Calculating exact HSN/GST slabs for every item currently in your Kartx bag.'
                      : 'Your bag is empty — add items or switch to Single Product.'}
                  </p>
                )}

                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      `Kartx GST Tax Summary\nTaxable Value: ₹${gstCalc.taxable}\nCGST: ₹${gstCalc.cgst} | SGST: ₹${gstCalc.sgst}\nClaimable ITC: ₹${gstCalc.totalGst}\nInvoice Total: ₹${gstCalc.invoiceTotal}\nEffective Business Cost: ₹${gstCalc.effectiveBusinessCost}`,
                      'GST summary',
                      'gst-summary',
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy for Accountant
                </button>
              </div>

              <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-5 space-y-3 text-xs">
                <div className="space-y-1.5">
                  {gstCalc.rows.map((r, i) => (
                    <div key={i} className="flex justify-between gap-2">
                      <span className="text-slate-700 dark:text-slate-200 truncate">
                        {r.name} ×{r.qty} · HSN {r.hsn} ({r.rate}%)
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-white shrink-0">
                        {formatMoney(r.line, currency)} + {formatMoney(r.tax, currency)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Taxable Base</span>
                    <span className="font-mono tabular-nums">{formatMoney(gstCalc.taxable, currency)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">CGST + SGST</span>
                    <span className="font-mono tabular-nums">{formatMoney(gstCalc.cgst, currency)} + {formatMoney(gstCalc.sgst, currency)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">Claimable GST Input Tax Credit (ITC)</span>
                    <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                      {formatMoney(gstCalc.totalGst, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-sm font-bold">
                    <span className="text-slate-900 dark:text-white">Net Effective Business Cost</span>
                    <span className="font-mono tabular-nums text-[#1E3A8A] dark:text-sky-400">
                      {formatMoney(gstCalc.effectiveBusinessCost, currency)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 6. PINCODE ETA & ECO CARBON ESTIMATOR */}
          {tab === 'delivery' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Indian Delivery Pincode
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={pincode}
                        onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleCheckPin();
                        }}
                        placeholder="e.g. 380009"
                        className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm tabular-nums text-slate-900 dark:text-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleCheckPin}
                      className="px-4 py-2.5 rounded-lg bg-[#1E3A8A] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      Check
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
                  <button
                    type="button"
                    onClick={() => setDeliveryMode('eco')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                      deliveryMode === 'eco' ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    Eco Ground
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryMode('express')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                      deliveryMode === 'express' ? 'bg-white dark:bg-slate-900 text-[#1E3A8A] dark:text-sky-400 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    Express Air
                  </button>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Dispatched from Kartx regional hubs with honest transit and estimated CO₂ comparison.
                </p>
              </div>

              {pinInfo && (
                <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Service Region</p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                      {pinInfo.region}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Estimated Arrival</p>
                    <p className="text-sm font-bold text-[#1E3A8A] dark:text-sky-400 mt-0.5">
                      {pinInfo.etaRange}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Nearest Dispatch Hub</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                      {pinInfo.hub.name}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Payment &amp; Shipping</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                      {pinInfo.codEligible ? 'COD available' : 'Prepaid only'} · {pinInfo.freeDelivery ? 'Free delivery unlocked' : `Free over ₹${FREE_DELIVERY_THRESHOLD}`}
                    </p>
                  </div>
                  <div className="sm:col-span-2 pt-3 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                      Est. shipment footprint: <strong>{deliveryMode === 'eco' ? `${pinInfo.ecoCo2} g CO₂` : `${pinInfo.airCo2} g CO₂`}</strong> ({pinInfo.distanceKm} km route)
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
                      {deliveryMode === 'eco'
                        ? `Saves ~${pinInfo.co2Saved} g CO₂ vs Express Air`
                        : `Switch to Eco Ground to save ~${pinInfo.co2Saved} g CO₂`}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
