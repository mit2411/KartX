import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Apple,
  ArrowRight,
  BadgePercent,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Dumbbell,
  Flame,
  Gamepad2,
  Glasses,
  Home as HomeIcon,
  Layers,
  ShieldCheck,
  Shirt,
  Smartphone,
  Sparkles,
  Star,
  Store,
  Tag,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { ShimmerCardSkeleton, StaggerGrid, StaggerItem } from '../components/MotionPrimitives.tsx';
import { ProductCard } from '../components/ProductCard.tsx';
import { GroupBuyRooms } from '../components/GroupBuyRooms.tsx';
import { NextGenShoppingLab } from '../components/NextGenShoppingLab.tsx';
import { QuickViewModal } from '../components/QuickViewModal.tsx';
import { SmartShoppingTools } from '../components/SmartShoppingTools.tsx';
import { UniqueStoreFeatures } from '../components/UniqueStoreFeatures.tsx';
import { useApp } from '../lib/context.tsx';
import { formatMoney, resolveAssetUrl } from '../lib/format.ts';
import type { Product } from '../types.ts';

interface HeroSlide {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaPath: string;
  secondaryLabel: string;
  secondaryPath: string;
  image: string;
  accentGradient: string;
  tag: string;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'electronics-fest',
    eyebrow: 'Great Kartx Savings',
    title: 'Upgrade your everyday tech & desk setup.',
    subtitle:
      'Wireless audio, smartwatches, fast power banks, and mechanical keyboards with verified Razorpay checkout.',
    ctaLabel: 'Shop Electronics',
    ctaPath: '/category/electronics',
    secondaryLabel: 'All Deals',
    secondaryPath: '/shop',
    image: '/src/assets/images/hero_desk_essentials_1798092098865.jpg',
    accentGradient: 'from-[#0F172A] via-[#1E3A8A]/90 to-[#1E3A8A]/40',
    tag: 'Up to 45% off',
  },
  {
    id: 'audio-drops',
    eyebrow: 'Audio Spotlight',
    title: 'Studio-grade sound built for daily commutes.',
    subtitle:
      'Explore wireless headphones, TWS earbuds, and rugged portable speakers with free delivery across India.',
    ctaLabel: 'Explore Audio',
    ctaPath: '/search?q=boAt',
    secondaryLabel: 'View Coupons',
    secondaryPath: '/coupons',
    image: '/src/assets/images/product_headphones_1798092099610.jpg',
    accentGradient: 'from-[#111827] via-[#1E293B]/90 to-[#F97316]/35',
    tag: 'Bestsellers',
  },
  {
    id: 'smart-wearables',
    eyebrow: 'Smart Wearables',
    title: 'Track fitness, sleep & calls right from your wrist.',
    subtitle:
      'Bright AMOLED displays, 7-day battery life, and live courier tracking right to your doorstep.',
    ctaLabel: 'Shop Smartwatches',
    ctaPath: '/search?q=watch',
    secondaryLabel: 'Compare Items',
    secondaryPath: '/compare',
    image: '/src/assets/images/product_smartwatch_1798093164947.jpg',
    accentGradient: 'from-[#0C1D3A] via-[#1E3A8A]/85 to-[#0F172A]/40',
    tag: 'New Arrivals',
  },
  {
    id: 'fashion-essentials',
    eyebrow: 'Style & Everyday Carry',
    title: 'Fresh fashion, footwear & travel essentials.',
    subtitle:
      'Crisp shirts, running shoes, analog watches, and durable backpacks curated for work and weekends.',
    ctaLabel: 'Shop Fashion',
    ctaPath: '/category/fashion',
    secondaryLabel: 'Accessories',
    secondaryPath: '/category/accessories',
    image: '/src/assets/images/product_sneakers_1798093164206.jpg',
    accentGradient: 'from-[#1C1917] via-[#292524]/85 to-[#F97316]/40',
    tag: 'Flat 20% Coupon',
  },
];

const CATEGORY_STRIP = [
  {
    name: 'Electronics',
    slug: 'electronics',
    icon: Smartphone,
    image: '/src/assets/images/product_earbuds_1798093164667.jpg',
    color: 'from-blue-500/15 to-indigo-500/10 text-[#1E3A8A] dark:text-blue-300',
  },
  {
    name: 'Fashion',
    slug: 'fashion',
    icon: Shirt,
    image: '/src/assets/images/product_casual_shirt_1798094396093.jpg',
    color: 'from-orange-500/15 to-amber-500/10 text-[#F97316]',
  },
  {
    name: 'Home',
    slug: 'home',
    icon: HomeIcon,
    image: '/src/assets/images/product_pressure_cooker_1798094398508.jpg',
    color: 'from-emerald-500/15 to-teal-500/10 text-[#16A34A]',
  },
  {
    name: 'Books',
    slug: 'books',
    icon: BookOpen,
    image: '/src/assets/images/product_book_habits_1798094398979.jpg',
    color: 'from-purple-500/15 to-violet-500/10 text-purple-600 dark:text-purple-300',
  },
  {
    name: 'Accessories',
    slug: 'accessories',
    icon: Glasses,
    image: '/src/assets/images/product_sunglasses_1798096303470.jpg',
    color: 'from-cyan-500/15 to-sky-500/10 text-sky-600 dark:text-sky-300',
  },
  {
    name: 'Beauty',
    slug: 'beauty',
    icon: Sparkles,
    image: '/src/assets/images/product_skincare_set_1798093165144.jpg',
    color: 'from-pink-500/15 to-rose-500/10 text-pink-600 dark:text-pink-300',
  },
  {
    name: 'Sports',
    slug: 'sports',
    icon: Dumbbell,
    image: '/src/assets/images/product_sneakers_1798093164206.jpg',
    color: 'from-lime-500/15 to-green-500/10 text-green-600 dark:text-green-300',
  },
  {
    name: 'Toys',
    slug: 'toys',
    icon: Gamepad2,
    image: '/src/assets/images/product_keyboard_1798092098248.jpg',
    color: 'from-amber-500/15 to-yellow-500/10 text-amber-600 dark:text-amber-300',
  },
  {
    name: 'Grocery',
    slug: 'grocery',
    icon: Apple,
    image: '/src/assets/images/product_coffee_maker_1798093163834.jpg',
    color: 'from-teal-500/15 to-emerald-500/10 text-teal-600 dark:text-teal-300',
  },
];

const FEATURED_HOME_CATEGORIES: { label: string; slug: string; matchers: string[] }[] = [
  { label: 'Electronics', slug: 'electronics', matchers: ['electronics', 'audio'] },
  { label: 'Fashion', slug: 'fashion', matchers: ['fashion', 'fashion & carry'] },
  { label: 'Home & Kitchen', slug: 'home', matchers: ['home', 'home & kitchen', 'wellness'] },
  { label: 'Books', slug: 'books', matchers: ['books'] },
  { label: 'Accessories', slug: 'accessories', matchers: ['accessories', 'desk gear', 'lighting', 'carry'] },
  { label: 'Beauty & Personal Care', slug: 'beauty', matchers: ['beauty', 'wellness'] },
  { label: 'Sports & Fitness', slug: 'sports', matchers: ['sports'] },
  { label: 'Toys & Games', slug: 'toys', matchers: ['toys'] },
  { label: 'Grocery & Gourmet', slug: 'grocery', matchers: ['grocery'] },
];

const TESTIMONIALS = [
  {
    name: 'Rohan Mehta',
    role: 'Product Designer, Bengaluru',
    quote:
      'Live courier tracking showed my Noise ColorFit Pro 4 moving straight toward Indiranagar. The delivery ETA updated automatically every few seconds.',
  },
  {
    name: 'Ananya Deshmukh',
    role: 'Architect, Pune',
    quote:
      'Ordered the Wildhorn Backpack and Atomic Habits using WELCOME20. Smooth Razorpay payment and PDF invoice arrived instantly.',
  },
  {
    name: 'Kabir Nair',
    role: 'Software Engineer, Kochi',
    quote:
      'I saw real-time reviews appear on the boAt Rockerz 450 page right before buying. Easily the smartest shopping experience.',
  },
];

function getDiscountPct(p: Product): number {
  if (p.originalPrice && p.originalPrice > p.price) {
    return Math.round(((p.originalPrice - p.price) / p.originalPrice) * 100);
  }
  return 0;
}

function useDealCountdown() {
  const [secondsLeft, setSecondsLeft] = useState(() => {
    const now = new Date();
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    return Math.max(0, Math.floor((end.getTime() - now.getTime()) / 1000));
  });

  useEffect(() => {
    const id = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 86400));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const h = String(Math.floor(secondsLeft / 3600)).padStart(2, '0');
  const m = String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, '0');
  const s = String(secondsLeft % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function HomePage() {
  const {
    allProducts,
    totalProductsCount,
    productsLoading,
    currency,
    wishlist,
    compareIds,
    recentlyViewed,
    navigate,
    addToCart,
    toggleWishlist,
    toggleCompare,
  } = useApp();

  const [slideIdx, setSlideIdx] = useState(0);
  const [slideDir, setSlideDir] = useState(1);
  const [paused, setPaused] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const trendingRef = useRef<HTMLDivElement | null>(null);
  const dealClock = useDealCountdown();

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setSlideDir(1);
      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [paused]);

  const goToSlide = (next: number) => {
    const normalized = (next + HERO_SLIDES.length) % HERO_SLIDES.length;
    setSlideDir(normalized > slideIdx ? 1 : -1);
    setSlideIdx(normalized);
  };

  const wishSet = useMemo(() => new Set(wishlist.map((w) => w.productId)), [wishlist]);

  const dealsOfDay = useMemo(() => {
    return [...allProducts]
      .sort((a, b) => getDiscountPct(b) - getDiscountPct(a) || b.rating - a.rating)
      .slice(0, 8);
  }, [allProducts]);

  const oneRupeeDeals = useMemo(() => {
    return [...allProducts]
      .filter((p) => p.price === 1 && p.stock > 0)
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 8);
  }, [allProducts]);

  const underTwoHundredDeals = useMemo(() => {
    return [...allProducts]
      .filter((p) => p.price > 1 && p.price <= 200 && p.stock > 0)
      .sort((a, b) => getDiscountPct(b) - getDiscountPct(a) || b.rating - a.rating)
      .slice(0, 8);
  }, [allProducts]);

  const budgetSteals = useMemo(() => {
    return [...allProducts]
      .filter((p) => p.price > 200 && p.price <= 999 && p.stock > 0)
      .sort((a, b) => getDiscountPct(b) - getDiscountPct(a) || b.rating - a.rating)
      .slice(0, 8);
  }, [allProducts]);

  const categoryRows = useMemo(() => {
    return FEATURED_HOME_CATEGORIES.map((group) => ({
      ...group,
      items: allProducts
        .filter((p) => group.matchers.includes(p.category.toLowerCase()))
        .slice(0, 6),
    })).filter((g) => g.items.length > 0);
  }, [allProducts]);

  const trendingProducts = useMemo(() => {
    return [...allProducts]
      .sort((a, b) => b.reviewCount * b.rating - a.reviewCount * a.rating)
      .slice(0, 10);
  }, [allProducts]);

  const recentProducts = useMemo(
    () =>
      recentlyViewed
        .map((id) => allProducts.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p))
        .slice(0, 4),
    [recentlyViewed, allProducts],
  );

  const recommended = useMemo(() => {
    return [...allProducts]
      .sort((a, b) => (b.isFeatured ? 1 : 0) - (a.isFeatured ? 1 : 0) || b.rating - a.rating)
      .slice(0, 8);
  }, [allProducts]);

  const scrollTrending = (dir: -1 | 1) => {
    if (!trendingRef.current) return;
    trendingRef.current.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };

  const currentSlide = HERO_SLIDES[slideIdx];

  return (
    <div className="bg-transparent pb-16 pt-4 sm:pt-6 space-y-12 sm:space-y-16 transition-colors duration-300">
      {/* 1. Rounded Hero Carousel */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6">
        <div
          className="relative w-full overflow-hidden rounded-[20px] bg-[#0F172A] shadow-[0_12px_40px_rgba(15,23,42,0.18)]"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <div className="relative h-[320px] sm:h-[390px] lg:h-[440px]">
            <AnimatePresence initial={false} mode="wait" custom={slideDir}>
              <motion.div
                key={currentSlide.id}
                initial={{ opacity: 0, x: slideDir * 44 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: slideDir * -44 }}
                transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-0"
              >
                <img
                  src={resolveAssetUrl(currentSlide.image)}
                  alt={currentSlide.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div
                  className={`absolute inset-0 bg-gradient-to-r ${currentSlide.accentGradient}`}
                />

                {/* Animated ambient accent blobs */}
                <motion.div
                  animate={{ x: [0, 20, 0], y: [0, -14, 0] }}
                  transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
                  className="pointer-events-none absolute -top-16 right-12 w-72 h-72 rounded-full bg-[#F97316]/20 blur-3xl"
                />

                <div className="relative h-full px-6 sm:px-12 lg:px-14 flex flex-col justify-center">
                  <div className="max-w-xl space-y-3.5 sm:space-y-4">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-orange-300">
                        {currentSlide.eyebrow}
                      </span>
                      <span className="px-2.5 py-0.5 text-[11px] font-bold bg-gradient-to-r from-[#F97316] to-amber-500 text-white rounded-[6px] shadow-sm">
                        {currentSlide.tag}
                      </span>
                    </div>
                    <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white leading-[1.08] tracking-tight text-balance">
                      {currentSlide.title}
                    </h1>
                    <p className="text-xs sm:text-sm lg:text-base text-slate-200/95 max-w-lg leading-relaxed line-clamp-2 sm:line-clamp-none">
                      {currentSlide.subtitle}
                    </p>
                    <div className="pt-1.5 flex flex-wrap items-center gap-3">
                      <motion.button
                        whileTap={{ scale: 0.96 }}
                        type="button"
                        onClick={() => navigate(currentSlide.ctaPath)}
                        className="group kartx-btn-accent inline-flex items-center gap-2 px-6 py-3 text-sm font-bold"
                      >
                        <span>{currentSlide.ctaLabel}</span>
                        <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                      </motion.button>
                      <button
                        type="button"
                        onClick={() => navigate(currentSlide.secondaryPath)}
                        className="px-5 py-3 text-sm font-semibold text-white bg-white/12 hover:bg-white/22 backdrop-blur-md border border-white/25 rounded-[10px] transition-colors cursor-pointer"
                      >
                        {currentSlide.secondaryLabel}
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Left / Right arrows */}
            <button
              type="button"
              onClick={() => goToSlide(slideIdx - 1)}
              aria-label="Previous banner"
              className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-950/35 hover:bg-slate-950/65 border border-white/15 text-white items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => goToSlide(slideIdx + 1)}
              aria-label="Next banner"
              className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-950/35 hover:bg-slate-950/65 border border-white/15 text-white items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            {/* Progress Dots indicator */}
            <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-950/30 backdrop-blur-md">
              {HERO_SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => goToSlide(idx)}
                  aria-label={`Go to banner ${idx + 1}`}
                  className={`relative h-1.5 rounded-full overflow-hidden transition-all cursor-pointer ${
                    idx === slideIdx ? 'w-9 bg-white/30' : 'w-2 bg-white/50 hover:bg-white/80'
                  }`}
                >
                  {idx === slideIdx && (
                    <motion.span
                      key={`${slideIdx}-${paused}`}
                      initial={{ width: '0%' }}
                      animate={{ width: paused ? '45%' : '100%' }}
                      transition={{ duration: paused ? 0.2 : 5.2, ease: 'linear' }}
                      className="absolute inset-y-0 left-0 bg-[#F97316] rounded-full"
                    />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 1b. Auto Festival Sale, Daily Lucky Spin & Smart Budget Finder */}
      <UniqueStoreFeatures />

      {/* 1c. Interactive Smart Shopping Tools (Budget Basket, Bundle Builder, Compare, Price Watch, Voice Finder) */}
      <SmartShoppingTools />

      {/* 1d. Flagship Social Group-Buy Rooms & Live Split-Bill Checkout */}
      <GroupBuyRooms />

      {/* 1e. Shopping Utility Lab (EMI Planner, Reverse Bargain, Gift Matcher, Shared List, GST Tax Saver, Pincode Eco ETA) */}
      <NextGenShoppingLab />

      {/* 2. Horizontal Category Strip */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6">
        <div className="kartx-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-[#1F2937] dark:text-[#F1F5F9]">
              Browse Categories
            </h2>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="group inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[#1E3A8A]/20 dark:border-sky-500/30 bg-blue-50/70 dark:bg-sky-950/30 hover:bg-[#1E3A8A] hover:text-white dark:hover:bg-[#0EA5E9] dark:hover:text-slate-950 text-xs sm:text-sm font-bold text-[#1E3A8A] dark:text-[#0EA5E9] whitespace-nowrap cursor-pointer active:scale-[0.97] transition-all"
            >
              <span>See all products</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
          <div className="flex items-stretch gap-3 overflow-x-auto pb-2 no-scrollbar">
            {CATEGORY_STRIP.map((cat) => {
              const Icon = cat.icon;
              return (
                <motion.button
                  key={cat.slug}
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.96 }}
                  type="button"
                  onClick={() => navigate(`/category/${cat.slug}`)}
                  className="group shrink-0 w-[104px] sm:w-[122px] flex flex-col items-center text-center gap-2 p-2.5 rounded-xl border border-gray-100 dark:border-slate-800 hover:border-[#F97316]/60 bg-gray-50/70 dark:bg-slate-800/50 transition-colors cursor-pointer"
                >
                  <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-white dark:bg-slate-800 shadow-xs">
                    <img
                      src={resolveAssetUrl(cat.image)}
                      alt={cat.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                    />
                    <span
                      className={`absolute bottom-1 right-1 p-1 rounded-md bg-white/90 dark:bg-slate-900/90 shadow-xs ${cat.color}`}
                    >
                      <Icon className="w-3 h-3" />
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-[#1F2937] dark:text-slate-100 group-hover:text-[#1E3A8A] dark:group-hover:text-blue-400 truncate w-full">
                    {cat.name}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Quick Feature Access Strip */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="kartx-card p-5 text-left flex items-center gap-4 hover:border-[#1E3A8A] transition-colors cursor-pointer group"
          >
            <span className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-[#1E3A8A] dark:text-[#0EA5E9] flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-extrabold text-[#1F2937] dark:text-white group-hover:text-[#1E3A8A] dark:group-hover:text-[#0EA5E9]">
                {totalProductsCount.toLocaleString('en-IN')}+ Products
              </p>
              <p className="text-xs text-[#6B7280] dark:text-[#94A3B8] mt-0.5">
                9 categories with fast search &amp; filters
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-gray-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => navigate('/shop?maxPrice=200')}
            className="kartx-card p-5 text-left flex items-center gap-4 hover:border-emerald-600 transition-colors cursor-pointer group"
          >
            <span className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-extrabold text-[#1F2937] dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                ₹1 &amp; Under ₹200
              </p>
              <p className="text-xs text-[#6B7280] dark:text-[#94A3B8] mt-0.5">
                Daily flash steals &amp; budget essentials
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-gray-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => navigate('/resell')}
            className="kartx-card p-5 text-left flex items-center gap-4 hover:border-[#16A34A] transition-colors cursor-pointer group"
          >
            <span className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-[#16A34A] flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-extrabold text-[#1F2937] dark:text-white group-hover:text-[#16A34A]">
                Resell &amp; Earn
              </p>
              <p className="text-xs text-[#6B7280] dark:text-[#94A3B8] mt-0.5">
                Set your margin &amp; share WhatsApp links
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-gray-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => navigate('/branches')}
            className="kartx-card p-5 text-left flex items-center gap-4 hover:border-[#F97316] transition-colors cursor-pointer group"
          >
            <span className="w-11 h-11 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-[#F97316] flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-extrabold text-[#1F2937] dark:text-white group-hover:text-[#F97316]">
                14 India Branches
              </p>
              <p className="text-xs text-[#6B7280] dark:text-[#94A3B8] mt-0.5">
                Interactive map &amp; same-day pickup hubs
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-gray-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
          </button>
        </div>
      </section>

      {/* Bank & UPI Offers Ribbon */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6">
        <div className="rounded-2xl bg-gradient-to-r from-[#1E3A8A] via-indigo-900 to-[#0F172A] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-4 shadow-md">
          <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs sm:text-sm font-medium">
            <span className="inline-flex items-center gap-2">
              <BadgePercent className="w-4 h-4 text-[#F97316]" />
              <span>10% Instant Off on UPI</span>
            </span>
            <span className="hidden sm:inline text-white/30">|</span>
            <span className="inline-flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-sky-300" />
              <span>5% Cashback on Kartx Axis &amp; No-Cost EMI</span>
            </span>
            <span className="hidden md:inline text-white/30">|</span>
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>0%–28% Honest GST Invoices</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/coupons')}
            className="kartx-btn-accent px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer active:scale-[0.97]"
          >
            Claim Offers
          </button>
        </div>
      </section>

      {/* 2b. ₹1 Flash Steals Spotlight */}
      {oneRupeeDeals.length > 0 && (
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6">
          <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-950/[0.04] via-white to-teal-50/40 dark:from-emerald-950/35 dark:via-slate-900 dark:to-slate-900 p-5 sm:p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-emerald-500/15">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                    <Zap className="w-4 h-4 fill-current" />
                  </span>
                  <div>
                    <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#1F2937] dark:text-white">
                      {formatMoney(1, currency)} Flash Steals
                    </h2>
                    <p className="text-xs text-gray-500 dark:text-slate-400">
                      Limited-stock daily steals at just ₹1 each — grab before they sell out
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-600 text-white text-xs font-mono font-bold tabular-nums">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Live · {dealClock}</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigate('/shop?maxPrice=1')}
                className="group inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-emerald-600/25 dark:border-emerald-500/35 bg-emerald-50/80 dark:bg-emerald-950/35 hover:bg-emerald-600 hover:text-white text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap cursor-pointer active:scale-[0.97] transition-all"
              >
                <span>View all ₹1 deals</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
              {oneRupeeDeals.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  currency={currency}
                  isWishlisted={wishSet.has(product.id)}
                  isCompared={compareIds.includes(product.id)}
                  onOpen={(id) => navigate(`/product/${id}`)}
                  onQuickView={setQuickViewProduct}
                  onAddToCart={(p) => addToCart(p, 1)}
                  onToggleWishlist={toggleWishlist}
                  onToggleCompare={toggleCompare}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 2c. Everyday Super Savers Below ₹200 */}
      {underTwoHundredDeals.length > 0 && (
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6">
          <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-gray-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-[#1E3A8A]/10 dark:bg-sky-500/15 text-[#1E3A8A] dark:text-[#0EA5E9] flex items-center justify-center">
                  <Tag className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#1F2937] dark:text-white">
                    Super Savers Below {formatMoney(200, currency)}
                  </h2>
                  <p className="text-xs text-gray-500 dark:text-slate-400">
                    Everyday chargers, stationery, snacks, grooming &amp; home picks under ₹200
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/shop?maxPrice=200')}
                className="group inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[#1E3A8A]/20 dark:border-sky-500/30 bg-blue-50/70 dark:bg-sky-950/30 hover:bg-[#1E3A8A] hover:text-white dark:hover:bg-[#0EA5E9] dark:hover:text-slate-950 text-xs sm:text-sm font-bold text-[#1E3A8A] dark:text-[#0EA5E9] whitespace-nowrap cursor-pointer active:scale-[0.97] transition-all"
              >
                <span>See all under ₹200</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
            <div className="mt-5 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
              {underTwoHundredDeals.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  currency={currency}
                  isWishlisted={wishSet.has(product.id)}
                  isCompared={compareIds.includes(product.id)}
                  onOpen={(id) => navigate(`/product/${id}`)}
                  onQuickView={setQuickViewProduct}
                  onAddToCart={(p) => addToCart(p, 1)}
                  onToggleWishlist={toggleWishlist}
                  onToggleCompare={toggleCompare}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 3. Deals of the Day */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6">
        <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-gray-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <Flame className="w-5 h-5 text-[#F97316] fill-[#F97316]" />
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#1F2937] dark:text-white">
                  Deals of the Day
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-600 text-white text-xs font-mono font-bold tabular-nums">
                <Clock className="w-3.5 h-3.5" />
                <span>Ends in {dealClock}</span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="group inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[#F97316]/30 bg-orange-50/80 dark:bg-orange-950/30 hover:bg-[#F97316] hover:text-white text-xs sm:text-sm font-bold text-[#EA580C] dark:text-orange-400 whitespace-nowrap cursor-pointer active:scale-[0.97] transition-all"
            >
              <span>See all deals</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>

          {productsLoading || dealsOfDay.length === 0 ? (
            <div className="mt-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
              {[1, 2, 3, 4].map((n) => (
                <ShimmerCardSkeleton key={n} />
              ))}
            </div>
          ) : (
            <StaggerGrid className="mt-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
              {dealsOfDay.map((product) => (
                <StaggerItem key={product.id}>
                  <ProductCard
                    product={product}
                    currency={currency}
                    isWishlisted={wishSet.has(product.id)}
                    isCompared={compareIds.includes(product.id)}
                    onOpen={(id) => navigate(`/product/${id}`)}
                    onQuickView={setQuickViewProduct}
                    onAddToCart={(p) => addToCart(p, 1)}
                    onToggleWishlist={toggleWishlist}
                    onToggleCompare={toggleCompare}
                  />
                </StaggerItem>
              ))}
            </StaggerGrid>
          )}
        </div>
      </section>

      {/* 3b. Budget Steals Under ₹999 */}
      {budgetSteals.length > 0 && (
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6">
          <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-gray-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Tag className="w-5 h-5 text-[#16A34A]" />
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#1F2937] dark:text-white">
                    Budget Steals Under {formatMoney(999, currency)}
                  </h2>
                  <p className="text-xs text-gray-500 dark:text-slate-400">
                    High-value essentials &amp; bestsellers under ₹999 with fast delivery
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="group inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[#1E3A8A]/20 dark:border-sky-500/30 bg-blue-50/70 dark:bg-sky-950/30 hover:bg-[#1E3A8A] hover:text-white dark:hover:bg-[#0EA5E9] dark:hover:text-slate-950 text-xs sm:text-sm font-bold text-[#1E3A8A] dark:text-[#0EA5E9] whitespace-nowrap cursor-pointer active:scale-[0.97] transition-all"
              >
                <span>Shop all budget picks</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
            <div className="mt-5 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
              {budgetSteals.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  currency={currency}
                  isWishlisted={wishSet.has(product.id)}
                  isCompared={compareIds.includes(product.id)}
                  onOpen={(id) => navigate(`/product/${id}`)}
                  onQuickView={setQuickViewProduct}
                  onAddToCart={(p) => addToCart(p, 1)}
                  onToggleWishlist={toggleWishlist}
                  onToggleCompare={toggleCompare}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 4. Trending Now Horizontal Carousel */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6">
        <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-gray-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-[#1E3A8A] dark:text-blue-400" />
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#1F2937] dark:text-white">
                Trending Now
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => scrollTrending(-1)}
                aria-label="Scroll trending left"
                className="w-9 h-9 rounded-[10px] border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#F97316] hover:text-[#F97316] flex items-center justify-center cursor-pointer active:scale-[0.95] transition-all"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollTrending(1)}
                aria-label="Scroll trending right"
                className="w-9 h-9 rounded-[10px] border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#F97316] hover:text-[#F97316] flex items-center justify-center cursor-pointer active:scale-[0.95] transition-all"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            ref={trendingRef}
            className="mt-5 flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory scroll-smooth no-scrollbar"
          >
            {productsLoading || trendingProducts.length === 0
              ? [1, 2, 3, 4].map((n) => (
                  <div key={n} className="w-[240px] sm:w-[270px] shrink-0">
                    <ShimmerCardSkeleton />
                  </div>
                ))
              : trendingProducts.map((product) => (
                  <div
                    key={product.id}
                    className="w-[220px] sm:w-[260px] shrink-0 snap-start"
                  >
                    <ProductCard
                      product={product}
                      currency={currency}
                      isWishlisted={wishSet.has(product.id)}
                      isCompared={compareIds.includes(product.id)}
                      onOpen={(id) => navigate(`/product/${id}`)}
                      onQuickView={setQuickViewProduct}
                      onAddToCart={(p) => addToCart(p, 1)}
                      onToggleWishlist={toggleWishlist}
                      onToggleCompare={toggleCompare}
                    />
                  </div>
                ))}
          </div>
        </div>
      </section>

      {/* 5. Shop by Category Rows */}
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6">
        {categoryRows.map((row) => (
          <section
            key={row.slug}
            className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs"
          >
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-gray-100 dark:border-slate-800">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1F2937] dark:text-white">
                  {row.label}
                </h2>
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Top picks in {row.label.toLowerCase()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/category/${row.slug}`)}
                className="group inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[#1E3A8A]/20 dark:border-sky-500/30 bg-blue-50/70 dark:bg-sky-950/30 hover:bg-[#1E3A8A] hover:text-white dark:hover:bg-[#0EA5E9] dark:hover:text-slate-950 text-xs sm:text-sm font-bold text-[#1E3A8A] dark:text-[#0EA5E9] whitespace-nowrap cursor-pointer active:scale-[0.97] transition-all"
              >
                <span>See all</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
            <div className="mt-5 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
              {row.items.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  currency={currency}
                  isWishlisted={wishSet.has(product.id)}
                  isCompared={compareIds.includes(product.id)}
                  onOpen={(id) => navigate(`/product/${id}`)}
                  onQuickView={setQuickViewProduct}
                  onAddToCart={(p) => addToCart(p, 1)}
                  onToggleWishlist={toggleWishlist}
                  onToggleCompare={toggleCompare}
                />
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* 6. Recently Viewed */}
      {recentProducts.length > 0 && (
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6">
          <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs">
            <div className="pb-4 border-b border-gray-100 dark:border-slate-800">
              <h2 className="font-display text-xl font-bold text-[#1F2937] dark:text-white">
                Recently Viewed
              </h2>
            </div>
            <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-5">
              {recentProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  currency={currency}
                  isWishlisted={wishSet.has(product.id)}
                  isCompared={compareIds.includes(product.id)}
                  onOpen={(id) => navigate(`/product/${id}`)}
                  onQuickView={setQuickViewProduct}
                  onAddToCart={(p) => addToCart(p, 1)}
                  onToggleWishlist={toggleWishlist}
                  onToggleCompare={toggleCompare}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 7. Recommended for You */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6">
        <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-gray-100 dark:border-slate-800">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1F2937] dark:text-white">
                Recommended for You
              </h2>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Hand-picked based on popularity and customer ratings
              </p>
            </div>
            <div className="flex items-center gap-3">
              {compareIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => navigate('/compare')}
                  className="kartx-btn-accent px-3.5 py-2 text-xs font-bold whitespace-nowrap cursor-pointer active:scale-[0.97]"
                >
                  Compare ({compareIds.length}/3)
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="group inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[#1E3A8A]/20 dark:border-sky-500/30 bg-blue-50/70 dark:bg-sky-950/30 hover:bg-[#1E3A8A] hover:text-white dark:hover:bg-[#0EA5E9] dark:hover:text-slate-950 text-xs sm:text-sm font-bold text-[#1E3A8A] dark:text-[#0EA5E9] whitespace-nowrap cursor-pointer active:scale-[0.97] transition-all"
              >
                <span>Explore all</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {productsLoading || recommended.length === 0
              ? [1, 2, 3, 4].map((n) => <ShimmerCardSkeleton key={n} />)
              : recommended.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    currency={currency}
                    isWishlisted={wishSet.has(product.id)}
                    isCompared={compareIds.includes(product.id)}
                    onOpen={(id) => navigate(`/product/${id}`)}
                    onQuickView={setQuickViewProduct}
                    onAddToCart={(p) => addToCart(p, 1)}
                    onToggleWishlist={toggleWishlist}
                    onToggleCompare={toggleCompare}
                  />
                ))}
          </div>
        </div>
      </section>

      {/* 8. Social proof strip */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6">
        <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs">
          <h2 className="font-display text-xl font-bold text-[#1F2937] dark:text-white">
            Trusted by shoppers across India
          </h2>
          <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-6">
            {TESTIMONIALS.map((t) => (
              <blockquote
                key={t.name}
                className="p-4 rounded-xl bg-gray-50 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-800 space-y-2.5"
              >
                <div className="flex gap-0.5 text-[#F97316]" aria-label="5 out of 5 stars">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star key={s} className="w-3.5 h-3.5 fill-current" />
                  ))}
                </div>
                <p className="text-xs sm:text-sm leading-relaxed text-gray-700 dark:text-slate-300">
                  "{t.quote}"
                </p>
                <footer className="text-[11px] text-gray-500 dark:text-slate-400">
                  <strong className="text-[#1F2937] dark:text-white font-semibold">{t.name}</strong>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  {t.role}
                </footer>
              </blockquote>
            ))}
          </div>
        </div>
      </section>
      <QuickViewModal
        product={quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
      />
    </div>
  );
}
