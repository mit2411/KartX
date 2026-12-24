import { useMemo, useState } from 'react';
import { ArrowLeftRight, Search, X } from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { ProductCard } from '../components/ProductCard.tsx';
import { ProductMedia } from '../components/ProductMedia.tsx';
import { VoiceSearchButton } from '../components/VoiceSearchButton.tsx';
import { useApp } from '../lib/context.tsx';
import { formatMoney } from '../lib/format.ts';

interface CatalogPageProps {
  mode: 'shop' | 'category' | 'search';
  categorySlug?: string;
}

export function CatalogPage({ mode, categorySlug }: CatalogPageProps) {
  const {
    allProducts,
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

  const initialQ = searchParams.get('q') ?? '';
  const [query, setQuery] = useState(initialQ);
  const [selectedCat, setSelectedCat] = useState<string>('All');
  const [maxPrice, setMaxPrice] = useState<number>(10000);
  const [sortBy, setSortBy] = useState<string>('featured');
  const [inStockOnly, setInStockOnly] = useState(false);

  const matchedCategory = useMemo(
    () =>
      categorySlug
        ? categories.find((c) => c.slug.toLowerCase() === categorySlug.toLowerCase())
        : null,
    [categories, categorySlug],
  );

  const activeCategoryName = mode === 'category' && matchedCategory ? matchedCategory.name : selectedCat;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = allProducts.filter((p) => {
      if (activeCategoryName !== 'All' && p.category.toLowerCase() !== activeCategoryName.toLowerCase()) {
        return false;
      }
      if (p.price > maxPrice) return false;
      if (inStockOnly && p.stock <= 0) return false;
      if (
        q &&
        !(
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.specs.toLowerCase().includes(q)
        )
      ) {
        return false;
      }
      return true;
    });

    if (sortBy === 'price_asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price_desc') return [...list].sort((a, b) => b.price - a.price);
    if (sortBy === 'rating') return [...list].sort((a, b) => b.rating - a.rating);
    return list;
  }, [allProducts, activeCategoryName, maxPrice, inStockOnly, query, sortBy]);

  const wishSet = new Set(wishlist.map((w) => w.productId));

  const title =
    mode === 'category' && matchedCategory
      ? matchedCategory.name
      : mode === 'search'
        ? query
          ? `Search: "${query}"`
          : 'Search Products'
        : 'All Products';

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <Breadcrumbs
        items={
          mode === 'category' && matchedCategory
            ? [{ label: 'Shop', path: '/shop' }, { label: matchedCategory.name }]
            : mode === 'search'
              ? [{ label: 'Search' }]
              : [{ label: 'Shop' }]
        }
        onNavigate={navigate}
      />

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-gray-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#1F2937] dark:text-white">
            {title}
          </h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-slate-400 tabular-nums">
            {matchedCategory?.description
              ? matchedCategory.description
              : `${filtered.length} ${filtered.length === 1 ? 'product' : 'products'} available`}
          </p>
        </div>

        {compareIds.length > 0 && (
          <button
            type="button"
            onClick={() => navigate('/compare')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#F97316] rounded-lg hover:bg-[#EA580C] cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Compare ({compareIds.length}/3)</span>
          </button>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="mt-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        <div className="md:col-span-5 relative flex items-center">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, category, or specs..."
            className="w-full pl-10 pr-20 py-2.5 text-sm bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#1E3A8A]"
          />
          <div className="absolute right-1.5 flex items-center">
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="p-1.5 text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <VoiceSearchButton
              onResult={(text) => {
                setQuery(text);
                showToast(`Searching for "${text}"`, 'info');
              }}
              onError={(err) => showToast(err, 'error')}
            />
          </div>
        </div>

        <div className="md:col-span-3">
          {mode !== 'category' && (
            <select
              value={selectedCat}
              onChange={(e) => setSelectedCat(e.target.value)}
              aria-label="Filter by category"
              className="w-full px-3 py-2.5 text-sm bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#1E3A8A]"
            >
              <option value="All">All Categories</option>
              {categories.map((c) => (
                <option key={c.slug} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="md:col-span-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort products"
            className="w-full px-3 py-2.5 text-sm bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#1E3A8A]"
          >
            <option value="featured">Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Top Rated</option>
          </select>
        </div>

        <div className="md:col-span-2 flex items-center justify-end gap-2 text-xs text-gray-600 dark:text-slate-300">
          <label className="inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
              className="accent-[#1E3A8A]"
            />
            <span>In stock only</span>
          </label>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-4 text-xs text-gray-600 dark:text-slate-400">
        <span className="tabular-nums whitespace-nowrap">
          Max price: {formatMoney(maxPrice, currency)}
        </span>
        <input
          type="range"
          min={1500}
          max={10000}
          step={500}
          value={maxPrice}
          onChange={(e) => setMaxPrice(Number(e.target.value))}
          className="flex-1 max-w-xs accent-[#1E3A8A]"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="mt-12 py-16 text-center rounded-2xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="font-display text-lg font-semibold">No matching products found</p>
          <p className="mt-1 text-sm text-gray-500">Try clearing your search or widening the price filter.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSelectedCat('All');
              setMaxPrice(10000);
              setInStockOnly(false);
            }}
            className="mt-5 px-4 py-2 text-sm font-medium bg-[#1E3A8A] text-white rounded-lg cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
          {filtered.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              currency={currency}
              isWishlisted={wishSet.has(product.id)}
              isCompared={compareIds.includes(product.id)}
              onOpen={(id) => navigate(`/product/${id}`)}
              onAddToCart={(p) => addToCart(p, 1)}
              onToggleWishlist={toggleWishlist}
              onToggleCompare={toggleCompare}
            />
          ))}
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
