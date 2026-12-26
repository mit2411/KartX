import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  Check,
  Clock,
  Copy,
  Flame,
  Gift,
  Percent,
  Sparkles,
  Star,
  Store,
  Tag,
  Ticket,
  Zap,
} from 'lucide-react';
import { trackStoreEvent } from '../lib/activity.ts';
import { useApp } from '../lib/context.tsx';
import {
  formatCountdownParts,
  getActiveFestivalSale,
  getUpcomingFestivals,
  type FestivalSale,
  type UpcomingFestival,
} from '../lib/festivals.ts';

interface SpinPrize {
  label: string;
  code: string;
  detail: string;
  color: string;
}

const SPIN_STORAGE_KEY = 'kartx_daily_spin_v1';

const SPIN_PRIZES: SpinPrize[] = [
  { label: '5% OFF', code: 'SPIN5', detail: 'Extra 5% off orders above ₹199', color: '#1E3A8A' },
  { label: '10% OFF', code: 'KARTX10', detail: 'Extra 10% off orders above ₹1,000', color: '#F97316' },
  { label: '15% OFF', code: 'SPIN15', detail: 'Jackpot! 15% off above ₹499', color: '#059669' },
  { label: '20% OFF', code: 'WELCOME20', detail: '20% off orders above ₹2,000', color: '#7C3AED' },
  { label: '10% WKND', code: 'WEEKEND10', detail: '10% off above ₹399', color: '#0284C7' },
  { label: 'FESTIVE', code: 'NEWYEAR25', detail: 'Bonus festive savings on ₹799+', color: '#DC2626' },
];

interface SavedSpin {
  date: string;
  prizeIndex: number;
  code: string;
}

function getTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getMidnightIso() {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d.toISOString();
}

export function UniqueStoreFeatures() {
  const { navigate, showToast } = useApp();
  const [activeSale, setActiveSale] = useState<FestivalSale | null>(() => getActiveFestivalSale());
  const [upcoming, setUpcoming] = useState<UpcomingFestival[]>(() => getUpcomingFestivals(new Date(), 3));
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [savedSpin, setSavedSpin] = useState<SavedSpin | null>(() => {
    try {
      const raw = localStorage.getItem(SPIN_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as SavedSpin;
      if (parsed?.date === getTodayKey() && typeof parsed?.prizeIndex === 'number') {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  });
  const [isSpinning, setIsSpinning] = useState(false);
  const [wheelAngle, setWheelAngle] = useState(() => {
    if (!savedSpin) return 0;
    const slice = 360 / SPIN_PRIZES.length;
    return 1080 + (360 - (savedSpin.prizeIndex * slice + slice / 2));
  });

  // Sync festival calendar softly with backend
  useEffect(() => {
    let active = true;
    fetch('/api/festivals')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if ('activeSale' in data) setActiveSale(data.activeSale ?? null);
        if (Array.isArray(data.upcomingFestivals) && data.upcomingFestivals.length > 0) {
          setUpcoming(data.upcomingFestivals.slice(0, 3));
        }
      })
      .catch(() => {
        // fallback to client calendar already loaded
      });
    return () => {
      active = false;
    };
  }, []);

  // Tick live countdown every second
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const festivalCountdown = useMemo(
    () => (activeSale ? formatCountdownParts(activeSale.endsAt, nowMs) : null),
    [activeSale, nowMs],
  );

  const midnightCountdown = useMemo(
    () => formatCountdownParts(getMidnightIso(), nowMs),
    [nowMs],
  );

  const dynamicPrizes = useMemo(() => {
    if (!activeSale) return SPIN_PRIZES;
    return SPIN_PRIZES.map((p, idx) =>
      idx === SPIN_PRIZES.length - 1
        ? {
            label: `${activeSale.discountPercent}% OFF`,
            code: activeSale.code,
            detail: `${activeSale.name} · min ₹${activeSale.minOrder}`,
            color: '#DC2626',
          }
        : p,
    );
  }, [activeSale]);

  const activePrize = savedSpin ? dynamicPrizes[savedSpin.prizeIndex] ?? dynamicPrizes[0] : null;

  const copyCode = async (code: string, source: string) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // clipboard fallback silently ignored
    }
    setCopiedCode(code);
    showToast(`Coupon ${code} copied! Apply it at checkout.`, 'success');
    trackStoreEvent('coupon_copied', `Copied coupon ${code} (${source})`, code);
    window.setTimeout(() => setCopiedCode((cur) => (cur === code ? null : cur)), 2000);
  };

  const handleSpin = () => {
    if (isSpinning || savedSpin) return;
    const prizeIndex = Math.floor(Math.random() * dynamicPrizes.length);
    const slice = 360 / dynamicPrizes.length;
    const target = 360 * 5 + (360 - (prizeIndex * slice + slice / 2));
    setIsSpinning(true);
    setWheelAngle((prev) => prev + target - (prev % 360));

    window.setTimeout(() => {
      const won = dynamicPrizes[prizeIndex];
      const record: SavedSpin = { date: getTodayKey(), prizeIndex, code: won.code };
      setSavedSpin(record);
      setIsSpinning(false);
      try {
        localStorage.setItem(SPIN_STORAGE_KEY, JSON.stringify(record));
      } catch {
        // ignore quota errors
      }
      showToast(`Congrats! You won ${won.label} (${won.code})`, 'success');
      trackStoreEvent('spin_reward', `Won Daily Lucky Spin: ${won.label} (${won.code})`, won.code);
    }, 3600);
  };

  const wheelGradient = useMemo(() => {
    const step = 360 / dynamicPrizes.length;
    return `conic-gradient(${dynamicPrizes
      .map((p, i) => `${p.color} ${i * step}deg ${(i + 1) * step}deg`)
      .join(', ')})`;
  }, [dynamicPrizes]);

  const budgetCards = [
    {
      title: '₹1 Flash Deals',
      subtitle: 'Limited stock drops',
      icon: Flame,
      accent: 'text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/40',
      path: '/search?maxPrice=10',
    },
    {
      title: 'Under ₹200',
      subtitle: 'Daily steals & gadgets',
      icon: Tag,
      accent: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40',
      path: '/shop?maxPrice=200',
    },
    {
      title: 'Under ₹500',
      subtitle: 'Best-value essentials',
      icon: Percent,
      accent: 'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/40',
      path: '/shop?maxPrice=500',
    },
    {
      title: 'Top Rated 4.5+',
      subtitle: 'Verified bestsellers',
      icon: Star,
      accent: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40',
      path: '/shop?sort=rating',
    },
    {
      title: 'Seller Shops',
      subtitle: 'Unique reseller picks',
      icon: Store,
      accent: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40',
      path: '/resell',
    },
    {
      title: 'All Coupons',
      subtitle: 'Auto festival & spin codes',
      icon: Ticket,
      accent: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40',
      path: '/coupons',
    },
  ];

  return (
    <section className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-5">
      {/* Live Auto Festival Sale Banner */}
      {activeSale && festivalCountdown && (
        <div
          className={`relative overflow-hidden rounded-2xl bg-gradient-to-r ${activeSale.gradient} text-white p-5 sm:p-7 shadow-lg`}
        >
          <div className="pointer-events-none absolute -right-14 -top-14 w-56 h-56 rounded-full bg-white/10 blur-2xl" />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-white/20 backdrop-blur-xs">
                <Sparkles className="w-3.5 h-3.5" />
                {activeSale.badge}
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
                {activeSale.name} — Extra {activeSale.discountPercent}% OFF
              </h2>
              <p className="text-sm text-white/90">{activeSale.tagline}</p>
              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => copyCode(activeSale.code, activeSale.name)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#0F172A] font-mono text-sm font-bold hover:bg-amber-50 transition-colors cursor-pointer"
                >
                  {copiedCode === activeSale.code ? (
                    <Check className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Copy className="w-4 h-4 text-[#1E3A8A]" />
                  )}
                  <span>{activeSale.code}</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/shop')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-bold transition-colors cursor-pointer"
                >
                  <span>Shop Festival Deals</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <span className="text-xs text-white/80">
                  Min order ₹{activeSale.minOrder} · Max ₹{activeSale.maxDiscount} off
                </span>
              </div>
            </div>

            <div className="shrink-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80 mb-2 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Sale ends automatically in
              </p>
              <div className="grid grid-cols-4 gap-2 text-center">
                {[
                  { label: 'Days', value: String(festivalCountdown.days).padStart(2, '0') },
                  { label: 'Hrs', value: festivalCountdown.hours },
                  { label: 'Min', value: festivalCountdown.minutes },
                  { label: 'Sec', value: festivalCountdown.seconds },
                ].map((unit) => (
                  <div
                    key={unit.label}
                    className="rounded-xl bg-black/25 backdrop-blur-xs border border-white/15 px-3 py-2 min-w-[58px]"
                  >
                    <p className="font-mono text-lg sm:text-xl font-extrabold tabular-nums">
                      {unit.value}
                    </p>
                    <p className="text-[10px] uppercase tracking-wider text-white/75">
                      {unit.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Upcoming Auto-Sales Calendar Strip */}
      {upcoming.length > 0 && (
        <div className="kartx-card p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-[#1E3A8A] dark:text-sky-400 flex items-center justify-center">
              <CalendarClock className="w-4.5 h-4.5" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#1F2937] dark:text-white">
                Auto Festival Sale Calendar
              </p>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Sales &amp; coupons switch ON automatically on every festival
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {upcoming.map((f) => (
              <div
                key={f.id}
                className="px-3 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/70 text-xs"
              >
                <span className="font-bold text-[#1F2937] dark:text-slate-100">
                  {f.name.replace(/ Sale$/i, '')}
                </span>
                <span className="ml-2 font-mono font-bold text-[#F97316]">
                  {f.discountPercent}% OFF
                </span>
                <span className="ml-2 text-gray-500 dark:text-slate-400">
                  in {f.daysAway}d
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unique Features Deck: Daily Lucky Spin + Smart Budget Finder */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Daily Lucky Spin Wheel */}
        <div className="lg:col-span-5 kartx-card p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <h3 className="font-display text-lg font-extrabold text-[#1F2937] dark:text-white flex items-center gap-2">
                <Gift className="w-5 h-5 text-[#F97316]" />
                Daily Lucky Spin
              </h3>
              <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-orange-50 dark:bg-orange-950/40 text-[#EA580C] dark:text-orange-300">
                1 Free / Day
              </span>
            </div>
            <p className="text-xs text-gray-500 dark:text-slate-400">
              Spin once every day to unlock a real coupon you can apply directly in your cart.
            </p>
          </div>

          <div className="flex flex-col items-center gap-4">
            <div className="relative w-52 h-52 sm:w-56 sm:h-56">
              {/* Top Pointer */}
              <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[10px] border-l-transparent border-r-[10px] border-r-transparent border-t-[18px] border-t-[#0F172A] dark:border-t-white drop-shadow-sm" />
              <div
                className="w-full h-full rounded-full border-4 border-white dark:border-slate-800 shadow-xl relative overflow-hidden"
                style={{
                  background: wheelGradient,
                  transform: `rotate(${wheelAngle}deg)`,
                  transition: isSpinning ? 'transform 3.6s cubic-bezier(0.17, 0.67, 0.14, 0.99)' : 'none',
                }}
              >
                {dynamicPrizes.map((p, idx) => {
                  const angle = idx * (360 / dynamicPrizes.length) + 360 / dynamicPrizes.length / 2;
                  return (
                    <div
                      key={p.code + idx}
                      className="absolute inset-0 flex items-start justify-center pt-5"
                      style={{ transform: `rotate(${angle}deg)` }}
                    >
                      <span className="text-[10px] font-extrabold text-white tracking-wide drop-shadow-xs select-none">
                        {p.label}
                      </span>
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={handleSpin}
                disabled={isSpinning || Boolean(savedSpin)}
                className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-white dark:bg-slate-900 border-4 border-[#F97316] shadow-lg text-[11px] font-extrabold text-[#1E3A8A] dark:text-white flex items-center justify-center hover:scale-105 disabled:opacity-75 disabled:hover:scale-100 transition-transform cursor-pointer"
              >
                {isSpinning ? '...' : savedSpin ? 'DONE' : 'SPIN'}
              </button>
            </div>

            {activePrize ? (
              <div className="w-full rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    Today’s Reward: {activePrize.label}
                  </p>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400 truncate">
                    {activePrize.detail}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyCode(activePrize.code, 'Daily Lucky Spin')}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-mono text-xs font-bold cursor-pointer"
                >
                  {copiedCode === activePrize.code ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {activePrize.code}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSpin}
                disabled={isSpinning}
                className="w-full py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#172D6B] text-white text-sm font-bold transition-colors disabled:opacity-60 cursor-pointer"
              >
                {isSpinning ? 'Spinning your reward...' : 'Spin Now for Free Coupon'}
              </button>
            )}
          </div>
        </div>

        {/* Smart Budget Finder & Midnight Deal Timer */}
        <div className="lg:col-span-7 kartx-card p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-extrabold text-[#1F2937] dark:text-white flex items-center gap-2">
                <Zap className="w-5 h-5 text-[#1E3A8A] dark:text-sky-400" />
                Smart Budget Finder
              </h3>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Jump straight to deals matching your budget, rating, or community seller shops.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
              <Clock className="w-3.5 h-3.5 text-[#F97316]" />
              <span>Daily deals reset in</span>
              <span className="font-mono font-bold tabular-nums text-[#1E3A8A] dark:text-sky-400">
                {midnightCountdown.hours}:{midnightCountdown.minutes}:{midnightCountdown.seconds}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {budgetCards.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => {
                    trackStoreEvent('budget_finder', `Opened ${item.title}`, item.path);
                    navigate(item.path);
                  }}
                  className="group text-left p-4 rounded-xl border border-gray-200 dark:border-slate-700/80 bg-gray-50/70 dark:bg-slate-800/40 hover:border-[#F97316] dark:hover:border-[#F97316] transition-all cursor-pointer"
                >
                  <span className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${item.accent}`}>
                    <Icon className="w-5 h-5" />
                  </span>
                  <p className="text-sm font-bold text-[#1F2937] dark:text-white group-hover:text-[#1E3A8A] dark:group-hover:text-sky-400 transition-colors">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">
                    {item.subtitle}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
