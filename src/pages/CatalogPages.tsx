import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { ShimmerCardSkeleton, StaggerGrid, StaggerItem } from '../components/MotionPrimitives.tsx';
import { ProductCard } from '../components/ProductCard.tsx';
import { ProductMedia } from '../components/ProductMedia.tsx';
import { VoiceSearchButton } from '../components/VoiceSearchButton.tsx';
import { useApp } from '../lib/context.tsx';
import { formatMoney } from '../lib/format.ts';

interface CatalogPageProps {
  mode: 'shop' | 'category' | 'search';
  categorySlug?: string;
}

const ITEMS_PER_PAGE = 24;

const CATEGORY_META: Record<
  string,
  { name: string; description: string; image: string; matchers: string[]; chips: string[] }
> = {
  electronics: {
    name: 'Electronics',
    description: 'Headphones, smartwatches, earbuds, power banks, and portable speakers.',
    image: '/src/assets/images/product_headphones_1798092099610.jpg',
    matchers: ['electronics', 'audio'],
    chips: ['All', 'Headphones', 'Smartwatch', 'Earbuds', 'Power Bank', 'Speaker'],
  },
  fashion: {
    name: 'Fashion',
    description: 'Everyday shirts, analog watches, running sneakers, and carry essentials.',
    image: '/src/assets/images/product_casual_shirt_1798094396093.jpg',
    matchers: ['fashion', 'fashion & carry'],
    chips: ['All', 'Shirt', 'Watch', 'Shoes', 'Sneakers'],
  },
  home: {
    name: 'Home & Kitchen',
    description: 'Insulated bottles, orthopedic pillows, pressure cookers, and coffee gear.',
    image: '/src/assets/images/product_pressure_cooker_1798094398508.jpg',
    matchers: ['home', 'home & kitchen', 'wellness'],
    chips: ['All', 'Bottle', 'Pillow', 'Cooker', 'Coffee'],
  },
  books: {
    name: 'Books',
    description: 'Top-rated non-fiction reads on habits, psychology, and personal finance.',
    image: '/src/assets/images/product_book_habits_1798094398979.jpg',
    matchers: ['books'],
    chips: ['All', 'Habits', 'Money', 'Finance'],
  },
  accessories: {
    name: 'Accessories',
    description: 'Backpacks, sunglasses, mechanical keyboards, and minimalist desk lamps.',
    image: '/src/assets/images/product_backpack_1798092099925.jpg',
    matchers: ['accessories', 'desk gear', 'lighting', 'carry'],
    chips: ['All', 'Backpack', 'Sunglasses', 'Keyboard', 'Lamp'],
  },
  beauty: {
    name: 'Beauty & Personal Care',
    description: 'Daily skincare sets, serums, sunscreen, perfumes, and grooming kits.',
    image: '/src/assets/images/product_skincare_set_1798093165144.jpg',
    matchers: ['beauty', 'wellness'],
    chips: ['All', 'Skincare', 'Serum', 'Sunscreen', 'Perfume', 'Trimmer'],
  },
  sports: {
    name: 'Sports & Fitness',
    description: 'Yoga mats, dumbbells, gym bags, badminton racquets, and footballs.',
    image: '/src/assets/images/product_sneakers_1798093164206.jpg',
    matchers: ['sports'],
    chips: ['All', 'Yoga', 'Dumbbells', 'Gym', 'Badminton', 'Football'],
  },
  toys: {
    name: 'Toys & Games',
    description: 'Building blocks, RC stunt cars, strategy board games, cubes, and chess.',
    image: '/src/assets/images/product_keyboard_1798092098248.jpg',
    matchers: ['toys'],
    chips: ['All', 'LEGO', 'RC', 'Board Game', 'Cube', 'Chess'],
  },
  grocery: {
    name: 'Grocery & Gourmet',
    description: 'Roasted coffee, raw honey, almonds, olive oil, and green tea.',
    image: '/src/assets/images/product_coffee_maker_1798093163834.jpg',
    matchers: ['grocery'],
    chips: ['All', 'Coffee', 'Honey', 'Almonds', 'Olive Oil', 'Tea'],
  },
};

export function CatalogPage({ mode, categorySlug }: CatalogPageProps) {
  const {
    allProducts,
    productsLoading,
    categories,
    searchParams,
    currency,
    wishlist,
    compareIds,
    navigate,
    addToCart,
    toggleWishlist,
    toggleCompare,
    showToast,
  } = useApp();

  const urlQuery = searchParams.get('q') ?? '';
  const urlCat = searchParams.get('cat') ?? '';

  const [query, setQuery] = useState(urlQuery);
  const [selectedCats, setSelectedCats] = useState<string[]>(
    urlCat && urlCat.toLowerCase() !== 'all' ? [urlCat] : [],
  );
  const [subChip, setSubChip] = useState<string>('All');
  const [maxPrice, setMaxPrice] = useState<number>(15000);
  const [minRating, setMinRating] = useState<number>(0);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<string>('featured');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [page, setPage] = useState<number>(1);
  const [serverProducts, setServerProducts] = useState<typeof allProducts | null>(null);
  const [serverTotal, setServerTotal] = useState<number>(0);
  const [serverPages, setServerPages] = useState<number>(1);
  const [fetchingPage, setFetchingPage] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    category: true,
    price: true,
    rating: true,
    availability: true,
  });
  const toggleSection = (key: string) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  // Sync URL search params (when navigating via header search bar)
  useEffect(() => {
    setQuery(urlQuery);
    if (urlCat && urlCat.toLowerCase() !== 'all') {
      setSelectedCats([urlCat]);
    } else if (mode !== 'category') {
      setSelectedCats([]);
    }
    setPage(1);
  }, [urlQuery, urlCat, mode, categorySlug]);

  useEffect(() => {
    setSubChip('All');
    setPage(1);
  }, [categorySlug]);

  const slugLower = (categorySlug ?? '').toLowerCase();
  const dbCategory = useMemo(
    () =>
      categorySlug
        ? categories.find((c) => c.slug.toLowerCase() === slugLower)
        : null,
    [categories, categorySlug, slugLower],
  );
  const metaCategory = categorySlug ? CATEGORY_META[slugLower] : undefined;

  const uniqueCategoryNames = useMemo(() => {
    const set = new Set<string>();
    allProducts.forEach((p) => set.add(p.category));
    categories.forEach((c) => set.add(c.name));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allProducts, categories]);

  const toggleCategory = (catName: string) => {
    setSelectedCats((prev) =>
      prev.includes(catName) ? prev.filter((c) => c !== catName) : [...prev, catName],
    );
    setPage(1);
  };

  // Server-backed pagination & search over all 10,000+ products
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setFetchingPage(true);
      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(ITEMS_PER_PAGE),
          sort: sortBy,
        });
        const effectiveQuery =
          subChip && subChip !== 'All'
            ? [query.trim(), subChip].filter(Boolean).join(' ')
            : query.trim();
        if (effectiveQuery) params.set('search', effectiveQuery);

        if (mode === 'category' && categorySlug) {
          params.set('category', dbCategory?.name ?? categorySlug);
        } else if (selectedCats.length === 1) {
          params.set('category', selectedCats[0]);
        }
        if (maxPrice < 15000) params.set('maxPrice', String(maxPrice));
        if (minRating > 0) params.set('minRating', String(minRating));
        if (inStockOnly) params.set('inStock', 'true');

        const res = await fetch(`/api/products?${params.toString()}`);
        if (res.ok && !cancelled) {
          const data = await res.json();
          if (Array.isArray(data.products)) {
            setServerProducts(data.products);
            setServerTotal(typeof data.totalCount === 'number' ? data.totalCount : data.products.length);
            setServerPages(typeof data.totalPages === 'number' ? data.totalPages : 1);
            return;
          }
        }
      } catch {
        // Fallback to local filter below
      } finally {
        if (!cancelled) setFetchingPage(false);
      }
      if (!cancelled) setServerProducts(null);
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [page, sortBy, query, subChip, mode, categorySlug, dbCategory, selectedCats, maxPrice, minRating, inStockOnly]);

  // Local fallback if API is offline or multiple categories checked
  const useLocalFilter = serverProducts === null || (mode !== 'category' && selectedCats.length > 1);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const chip = subChip.trim().toLowerCase();

    const list = allProducts.filter((p) => {
      const pCat = p.category.toLowerCase();

      if (mode === 'category' && categorySlug) {
        const matchers = metaCategory?.matchers ?? [slugLower, (dbCategory?.name ?? '').toLowerCase()].filter(Boolean);
        if (!matchers.some((m) => pCat === m || pCat.includes(m))) return false;
      } else if (selectedCats.length > 0) {
        const matchesSelected = selectedCats.some((c) => {
          const cl = c.toLowerCase();
          return pCat === cl || pCat.includes(cl);
        });
        if (!matchesSelected) return false;
      }

      if (chip && chip !== 'all') {
        const hay = `${p.name} ${p.description} ${p.specs} ${p.category}`.toLowerCase();
        if (!hay.includes(chip)) return false;
      }

      if (p.price > maxPrice) return false;
      if (minRating > 0 && p.rating < minRating) return false;
      if (inStockOnly && p.stock <= 0) return false;

      if (q) {
        const hay = `${p.name} ${p.description} ${p.category} ${p.specs}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    if (sortBy === 'price_asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price_desc') return [...list].sort((a, b) => b.price - a.price);
    if (sortBy === 'rating') return [...list].sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
    if (sortBy === 'newest') {
      return [...list].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || b.id - a.id,
      );
    }
    return [...list].sort((a, b) => (b.isFeatured ? 1 : 0) - (a.isFeatured ? 1 : 0) || b.rating - a.rating);
  }, [
    allProducts,
    mode,
    categorySlug,
    metaCategory,
    slugLower,
    dbCategory,
    selectedCats,
    subChip,
    maxPrice,
    minRating,
    inStockOnly,
    query,
    sortBy,
  ]);

  const totalCount = useLocalFilter ? filtered.length : serverTotal;
  const totalPages = useLocalFilter
    ? Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE))
    : Math.max(1, serverPages);
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(
    () =>
      useLocalFilter
        ? filtered.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE)
        : serverProducts ?? [],
    [useLocalFilter, filtered, safePage, serverProducts],
  );

  const pageNumbers = useMemo(() => {
    const pages: (number | '...')[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
      return pages;
    }
    pages.push(1);
    if (safePage > 3) pages.push('...');
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (safePage < totalPages - 2) pages.push('...');
    pages.push(totalPages);
    return pages;
  }, [safePage, totalPages]);

  const wishSet = useMemo(() => new Set(wishlist.map((w) => w.productId)), [wishlist]);

  const resetFilters = () => {
    setQuery('');
    setSelectedCats([]);
    setSubChip('All');
    setMaxPrice(15000);
    setMinRating(0);
    setInStockOnly(false);
    setSortBy('featured');
    setPage(1);
  };

  const title =
    mode === 'category'
      ? metaCategory?.name ?? dbCategory?.name ?? (categorySlug ?? 'Category')
      : mode === 'search'
        ? query
          ? `Results for "${query}"`
          : 'Search Products'
        : 'All Products';

  const bannerImage = metaCategory?.image ?? dbCategory?.imageUrl;
  const bannerDesc =
    metaCategory?.description ??
    dbCategory?.description ??
    `${filtered.length} curated items available with fast India-wide delivery.`;
  const chips = metaCategory?.chips ?? ['All'];

  const renderFiltersContent = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between pb-1">
        <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#1F2937] dark:text-[#F1F5F9]">
          Filters
        </h2>
        <button
          type="button"
          onClick={resetFilters}
          className="text-xs font-semibold text-[#F97316] hover:underline cursor-pointer"
        >
          Reset all
        </button>
      </div>

      {/* Category Checkboxes Accordion */}
      {mode !== 'category' && (
        <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#334155]">
          <button
            type="button"
            onClick={() => toggleSection('category')}
            className="w-full flex items-center justify-between text-xs font-bold text-[#1F2937] dark:text-slate-100 cursor-pointer"
          >
            <span>Category</span>
            <ChevronDown
              className={`w-4 h-4 text-[#6B7280] transition-transform duration-200 ${openSections.category ? 'rotate-180' : ''}`}
            />
          </button>
          {openSections.category && (
            <div className="mt-2.5 space-y-2 max-h-56 overflow-y-auto pr-1">
              {uniqueCategoryNames.map((cat) => {
                const checked = selectedCats.includes(cat);
                return (
                  <label
                    key={cat}
                    className="flex items-center gap-2.5 text-xs text-[#6B7280] dark:text-slate-300 cursor-pointer hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9]"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCategory(cat)}
                      className="w-4 h-4 rounded accent-[#1E3A8A]"
                    />
                    <span>{cat}</span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Price Range Slider Accordion */}
      <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#334155]">
        <button
          type="button"
          onClick={() => toggleSection('price')}
          className="w-full flex items-center justify-between text-xs font-bold text-[#1F2937] dark:text-slate-100 cursor-pointer"
        >
          <span>Price Range</span>
          <ChevronDown
            className={`w-4 h-4 text-[#6B7280] transition-transform duration-200 ${openSections.price ? 'rotate-180' : ''}`}
          />
        </button>
        {openSections.price && (
          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#6B7280] dark:text-[#94A3B8]">Max price</span>
              <span className="font-mono font-bold text-[#1E3A8A] dark:text-[#0EA5E9] tabular-nums">
                {formatMoney(maxPrice, currency)}
              </span>
            </div>
            <input
              type="range"
              min={250}
              max={15000}
              step={250}
              value={maxPrice}
              onChange={(e) => {
                setMaxPrice(Number(e.target.value));
                setPage(1);
              }}
              className="w-full accent-[#F97316]"
            />
            <div className="flex justify-between text-[11px] text-[#6B7280] dark:text-[#94A3B8] font-mono tabular-nums">
              <span>{formatMoney(250, currency)}</span>
              <span>{formatMoney(15000, currency)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Customer Rating Accordion */}
      <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#334155]">
        <button
          type="button"
          onClick={() => toggleSection('rating')}
          className="w-full flex items-center justify-between text-xs font-bold text-[#1F2937] dark:text-slate-100 cursor-pointer"
        >
          <span>Customer Rating</span>
          <ChevronDown
            className={`w-4 h-4 text-[#6B7280] transition-transform duration-200 ${openSections.rating ? 'rotate-180' : ''}`}
          />
        </button>
        {openSections.rating && (
          <div className="mt-2.5 space-y-1">
            {[4, 3, 0].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => {
                  setMinRating(r);
                  setPage(1);
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-xs cursor-pointer transition-colors ${
                  minRating === r
                    ? 'bg-[#1E3A8A]/10 text-[#1E3A8A] dark:bg-blue-500/20 dark:text-[#0EA5E9] font-semibold'
                    : 'text-[#6B7280] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {r > 0 ? (
                  <>
                    <span className="flex items-center text-[#F97316]">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3 h-3 ${s <= r ? 'fill-current' : 'text-slate-300 dark:text-slate-600'}`}
                        />
                      ))}
                    </span>
                    <span>{r} &amp; up</span>
                  </>
                ) : (
                  <span>All ratings</span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Availability Accordion */}
      <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#334155]">
        <button
          type="button"
          onClick={() => toggleSection('availability')}
          className="w-full flex items-center justify-between text-xs font-bold text-[#1F2937] dark:text-slate-100 cursor-pointer"
        >
          <span>Availability</span>
          <ChevronDown
            className={`w-4 h-4 text-[#6B7280] transition-transform duration-200 ${openSections.availability ? 'rotate-180' : ''}`}
          />
        </button>
        {openSections.availability && (
          <label className="mt-2.5 flex items-center gap-2.5 text-xs text-[#6B7280] dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => {
                setInStockOnly(e.target.checked);
                setPage(1);
              }}
              className="w-4 h-4 rounded accent-[#16A34A]"
            />
            <span>Exclude out of stock</span>
          </label>
        )}
      </div>
    </div>
  );

  return (
    <div className="bg-transparent min-h-screen pb-14 transition-colors">
      {/* Category Banner */}
      {mode === 'category' && bannerImage && (
        <section className="relative h-44 sm:h-56 w-full overflow-hidden bg-[#0F172A]">
          <img
            src={bannerImage}
            alt={title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0F172A]/90 via-[#1E3A8A]/75 to-transparent" />
          <div className="relative h-full max-w-[1280px] mx-auto px-4 sm:px-6 flex flex-col justify-center">
            <p className="text-xs font-bold uppercase tracking-wider text-[#F97316]">
              Kartx Category Store
            </p>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold text-white">
              {title}
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-200 max-w-lg">{bannerDesc}</p>
          </div>
        </section>
      )}

      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-6">
        <Breadcrumbs
          items={
            mode === 'category'
              ? [{ label: 'Shop', path: '/shop' }, { label: title }]
              : mode === 'search'
                ? [{ label: 'Shop', path: '/shop' }, { label: 'Search' }]
                : [{ label: 'Shop' }]
          }
          onNavigate={navigate}
        />

        {/* Sub-category chips on Category Page */}
        {mode === 'category' && chips.length > 1 && (
          <div className="mb-5 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {chips.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setSubChip(c);
                  setPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                  subChip === c
                    ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                    : 'bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-200 border-gray-300 dark:border-slate-700 hover:border-[#F97316]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        )}

        {/* Heading (for shop / search mode) */}
        {mode !== 'category' && (
          <div className="mb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#1F2937] dark:text-white">
                {title}
              </h1>
              <p className="mt-0.5 text-xs sm:text-sm text-gray-600 dark:text-slate-400">
                Browse curated products with fast delivery and verified checkout.
              </p>
            </div>
            {compareIds.length > 0 && (
              <button
                type="button"
                onClick={() => navigate('/compare')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-lg cursor-pointer shrink-0"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Compare ({compareIds.length}/3)</span>
              </button>
            )}
          </div>
        )}

        {/* Main 2-column layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Desktop Left Sidebar */}
          <aside className="hidden lg:block lg:col-span-3 sticky top-28 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
            {renderFiltersContent()}
          </aside>

          {/* Right Product Area */}
          <div className="lg:col-span-9 space-y-4">
            {/* Top Bar */}
            <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(true)}
                  className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-gray-300 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Filters</span>
                </button>

                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Filter results..."
                    className="w-full pl-9 pr-16 py-2 text-xs sm:text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                  />
                  <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center">
                    {query && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuery('');
                          setPage(1);
                        }}
                        aria-label="Clear search"
                        className="p-1 text-gray-400 hover:text-gray-700 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <VoiceSearchButton
                      onResult={(text) => {
                        setQuery(text);
                        setPage(1);
                        showToast(`Searching for "${text}"`, 'info');
                      }}
                      onError={(err) => showToast(err, 'error')}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-xs font-medium text-gray-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                  {totalCount.toLocaleString('en-IN')} {totalCount === 1 ? 'result' : 'results'}
                </span>

                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Sort products"
                  className="px-3 py-2 text-xs font-medium bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                >
                  <option value="featured">Sort: Featured</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                  <option value="rating">Customer Rating</option>
                  <option value="newest">Newest Arrivals</option>
                </select>

                <div className="inline-flex rounded-lg border border-gray-300 dark:border-slate-700 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-label="Grid view"
                    className={`p-2 cursor-pointer ${
                      viewMode === 'grid'
                        ? 'bg-[#1E3A8A] text-white'
                        : 'bg-white dark:bg-slate-800 text-gray-600 dark:text-slate-300'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-label="List view"
                    className={`p-2 cursor-pointer ${
                      viewMode === 'list'
                        ? 'bg-[#1E3A8A] text-white'
                        : 'bg-white dark:bg-slate-800 text-gray-600 dark:text-slate-300'
                    }`}
                  >
                    <List className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Active filter pills */}
            {(selectedCats.length > 0 || minRating > 0 || inStockOnly || maxPrice < 15000) && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {selectedCats.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-slate-200 hover:border-red-400 cursor-pointer"
                  >
                    <span>{cat}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))}
                {minRating > 0 && (
                  <button
                    type="button"
                    onClick={() => setMinRating(0)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 cursor-pointer"
                  >
                    <span>{minRating}★ &amp; up</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
                {inStockOnly && (
                  <button
                    type="button"
                    onClick={() => setInStockOnly(false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 cursor-pointer"
                  >
                    <span>In stock only</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
                {maxPrice < 15000 && (
                  <button
                    type="button"
                    onClick={() => setMaxPrice(15000)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 cursor-pointer"
                  >
                    <span>Max {formatMoney(maxPrice, currency)}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}

            {/* Products Grid / List */}
            {productsLoading || fetchingPage ? (
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <ShimmerCardSkeleton key={n} />
                ))}
              </div>
            ) : paginated.length === 0 ? (
              <div className="py-16 text-center rounded-2xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <p className="font-display text-lg font-bold text-[#1F2937] dark:text-white">
                  No matching products found
                </p>
                <p className="mt-1 text-sm text-gray-500">
                  Try widening your price slider, clearing filters, or browsing all products.
                </p>
                <div className="mt-5 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="px-4 py-2 text-xs sm:text-sm font-semibold bg-[#1E3A8A] text-white rounded-lg cursor-pointer"
                  >
                    Reset Filters
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/shop')}
                    className="px-4 py-2 text-xs sm:text-sm font-semibold border border-gray-300 dark:border-slate-700 rounded-lg cursor-pointer"
                  >
                    View All Products
                  </button>
                </div>
              </div>
            ) : viewMode === 'list' ? (
              <div className="space-y-3">
                {paginated.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    currency={currency}
                    layout="list"
                    isWishlisted={wishSet.has(product.id)}
                    isCompared={compareIds.includes(product.id)}
                    onOpen={(id) => navigate(`/product/${id}`)}
                    onAddToCart={(p) => addToCart(p, 1)}
                    onToggleWishlist={toggleWishlist}
                    onToggleCompare={toggleCompare}
                  />
                ))}
              </div>
            ) : (
              <StaggerGrid className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5">
                {paginated.map((product) => (
                  <StaggerItem key={product.id}>
                    <ProductCard
                      product={product}
                      currency={currency}
                      layout="grid"
                      isWishlisted={wishSet.has(product.id)}
                      isCompared={compareIds.includes(product.id)}
                      onOpen={(id) => navigate(`/product/${id}`)}
                      onAddToCart={(p) => addToCart(p, 1)}
                      onToggleWishlist={toggleWishlist}
                      onToggleCompare={toggleCompare}
                    />
                  </StaggerItem>
                ))}
              </StaggerGrid>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="pt-4 flex items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => {
                    setPage((p) => Math.max(1, p - 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>
                {pageNumbers.map((num, idx) =>
                  num === '...' ? (
                    <span
                      key={`dots-${idx}`}
                      className="px-2 text-xs font-bold text-gray-400 select-none"
                    >
                      …
                    </span>
                  ) : (
                    <button
                      key={num}
                      type="button"
                      onClick={() => {
                        setPage(num);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className={`min-w-9 h-9 px-2 text-xs font-bold rounded-lg border cursor-pointer tabular-nums ${
                        num === safePage
                          ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                          : 'bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-200 border-gray-300 dark:border-slate-700 hover:border-[#F97316]'
                      }`}
                    >
                      {num}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => {
                    setPage((p) => Math.min(totalPages, p + 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-40 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-black/50 backdrop-blur-xs flex">
          <div className="w-80 max-w-[85vw] bg-white dark:bg-slate-900 h-full overflow-y-auto p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200 dark:border-slate-800">
              <span className="font-display text-base font-bold">Filter Products</span>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="p-1 text-gray-500 hover:text-gray-800 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderFiltersContent()}
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              className="w-full py-2.5 text-sm font-bold text-white bg-[#F97316] rounded-lg cursor-pointer"
            >
              Show {totalCount.toLocaleString('en-IN')} results
            </button>
          </div>
          <div className="flex-1" onClick={() => setMobileFiltersOpen(false)} />
        </div>
      )}
    </div>
  );
}

export function ComparePage() {
  const { allProducts, compareIds, currency, navigate, addToCart, toggleCompare, clearCompare } =
    useApp();

  const items = compareIds
    .map((id) => allProducts.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <Breadcrumbs items={[{ label: 'Shop', path: '/shop' }, { label: 'Compare' }]} onNavigate={navigate} />

      <div className="flex items-end justify-between gap-4 pb-6 border-b border-gray-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#1F2937] dark:text-white">
            Compare Products
          </h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
            Compare up to 3 items side by side on price, rating, stock, and specifications.
          </p>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={clearCompare}
            className="text-sm text-gray-500 hover:text-red-600 cursor-pointer"
          >
            Clear all
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="mt-12 py-16 text-center rounded-2xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <ArrowLeftRight className="w-8 h-8 text-gray-400 mx-auto" />
          <p className="mt-3 font-display text-lg font-semibold">Your comparison list is empty</p>
          <p className="mt-1 text-sm text-gray-500">Click the compare icon on any product card to add up to 3 items.</p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="mt-5 px-5 py-2.5 text-sm font-medium text-white bg-[#1E3A8A] rounded-lg cursor-pointer"
          >
            Browse Products
          </button>
        </div>
      ) : (
        <div className="mt-8 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse bg-white dark:bg-slate-900 rounded-2xl overflow-hidden border border-gray-200 dark:border-slate-800">
            <thead>
              <tr className="border-b border-gray-200 dark:border-slate-800">
                <th className="p-4 text-left text-xs font-medium text-gray-500 w-40">Attribute</th>
                {items.map((p) => (
                  <th key={p.id} className="p-4 text-left align-top">
                    <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#EFF1F3] dark:bg-slate-800 mb-3">
                      <ProductMedia imageUrl={p.imageUrl} alt={p.name} />
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/product/${p.id}`)}
                      className="font-display text-base font-semibold hover:text-[#1E3A8A] cursor-pointer text-left"
                    >
                      {p.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleCompare(p.id)}
                      className="block mt-1 text-xs text-red-600 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-slate-800 text-sm">
              <tr>
                <td className="p-4 font-medium text-gray-500">Price</td>
                {items.map((p) => (
                  <td key={p.id} className="p-4 font-mono font-semibold tabular-nums">
                    {formatMoney(p.price, currency)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-gray-500">Category</td>
                {items.map((p) => <td key={p.id} className="p-4">{p.category}</td>)}
              </tr>
              <tr>
                <td className="p-4 font-medium text-gray-500">Rating</td>
                {items.map((p) => (
                  <td key={p.id} className="p-4 tabular-nums">
                    {p.rating.toFixed(1)} / 5 ({p.reviewCount} reviews)
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-gray-500">Stock</td>
                {items.map((p) => (
                  <td key={p.id} className="p-4 tabular-nums">
                    {p.stock > 0 ? `${p.stock} available` : 'Out of stock'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-gray-500">Specs</td>
                {items.map((p) => <td key={p.id} className="p-4 text-gray-600 dark:text-slate-300">{p.specs}</td>)}
              </tr>
              <tr>
                <td className="p-4 font-medium text-gray-500">Action</td>
                {items.map((p) => (
                  <td key={p.id} className="p-4">
                    <button
                      type="button"
                      disabled={p.stock <= 0}
                      onClick={() => addToCart(p, 1)}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg disabled:bg-gray-300 cursor-pointer"
                    >
                      {p.stock > 0 ? 'Add to Bag' : 'Out of Stock'}
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
