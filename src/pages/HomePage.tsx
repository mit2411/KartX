import { motion } from 'framer-motion';
import { ArrowRight, Star } from 'lucide-react';
import { ShimmerCardSkeleton } from '../components/MotionPrimitives.tsx';
import { ProductCard } from '../components/ProductCard.tsx';
import { useApp } from '../lib/context.tsx';

const HERO_IMAGE = '/src/assets/images/hero_desk_essentials_1798092098865.jpg';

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

export function HomePage() {
  const {
    categories,
    allProducts,
    currency,
    wishlist,
    compareIds,
    recentlyViewed,
    navigate,
    addToCart,
    toggleWishlist,
    toggleCompare,
  } = useApp();

  const featured = allProducts.filter((p) => p.isFeatured).slice(0, 6);
  const recentProducts = recentlyViewed
    .map((id) => allProducts.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .slice(0, 3);

  const wishSet = new Set(wishlist.map((w) => w.productId));

  return (
    <div className="space-y-16 sm:space-y-20">
      {/* 1. Split Campaign Hero */}
      <section className="relative overflow-hidden kartx-hero-glow border-b border-gray-200/70 dark:border-slate-800/70">
      <div className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-[#1E3A8A]/15 blur-3xl kartx-blob" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-[#F97316]/15 blur-3xl kartx-blob-delayed" />
      <div className="relative max-w-[1200px] mx-auto px-4 sm:px-6 pt-8 pb-12 sm:pt-12 sm:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5 flex flex-col justify-center py-2 lg:py-6"
          >
            <p className="text-sm font-semibold text-[#F97316]">Shop Smart. Live Better.</p>
            <h1 className="mt-2.5 font-display text-[clamp(2.25rem,4vw,3.5rem)] font-extrabold tracking-tight leading-[1.08] text-[#1F2937] dark:text-white text-balance">
              Everyday essentials, tracked to your door.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-gray-600 dark:text-slate-300 max-w-[44ch]">
              Discover curated electronics, fashion, home gear, books, and accessories with
              verified Razorpay checkout and real-time OpenStreetMap courier tracking.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Shop All Products</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/coupons')}
                className="px-2 py-3 text-sm font-semibold text-[#1E3A8A] dark:text-blue-400 underline underline-offset-4 decoration-[#F97316] decoration-2 cursor-pointer"
              >
                View Offers
              </button>
            </div>
            <p className="mt-8 text-xs text-gray-500 dark:text-slate-400 tabular-nums">
              Free delivery over ₹1,999 · 100 welcome loyalty points · Live route tracking
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-7"
          >
            <div className="w-full h-full min-h-[260px] sm:min-h-[380px] rounded-2xl overflow-hidden bg-[#EFF1F3] dark:bg-slate-800 shadow-sm">
              <img
                src={HERO_IMAGE}
                alt="Kartx desk essentials showcase with headphones, mechanical keyboard, and desk lamp"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-700"
              />
            </div>
          </motion.div>
        </div>
      </div>
      </section>

      {/* 2. Shop by Category */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div className="flex items-end justify-between gap-4 pb-6 border-b border-gray-200 dark:border-slate-800">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1F2937] dark:text-white">
              Shop by Category
            </h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
              Five curated collections designed for everyday utility.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="text-sm font-medium text-[#1E3A8A] dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            View all →
          </button>
        </div>

        <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {categories.map((cat) => (
            <button
              key={cat.slug}
              type="button"
              onClick={() => navigate(`/category/${cat.slug}`)}
              className="group text-left cursor-pointer focus:outline-none"
            >
              <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#EFF1F3] dark:bg-slate-800">
                <img
                  src={cat.imageUrl}
                  alt={cat.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <p className="mt-2.5 font-display text-sm font-semibold text-[#1F2937] dark:text-white group-hover:text-[#1E3A8A] dark:group-hover:text-blue-400">
                {cat.name}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* 3. Featured Collection */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div className="flex items-end justify-between gap-4 pb-6 border-b border-gray-200 dark:border-slate-800">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1F2937] dark:text-white">
              Featured Products
            </h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
              Hand-picked bestsellers rated highest by our community.
            </p>
          </div>
          {compareIds.length > 0 && (
            <button
              type="button"
              onClick={() => navigate('/compare')}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              Compare ({compareIds.length}/3)
            </button>
          )}
        </div>

        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
          {featured.length === 0
            ? [1, 2, 3, 4, 5, 6].map((n) => <ShimmerCardSkeleton key={n} />)
            : featured.map((product) => (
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
      </section>

      {/* Recently Viewed (if user has viewed items) */}
      {recentProducts.length > 0 && (
        <section className="max-w-[1200px] mx-auto px-4 sm:px-6">
          <div className="pb-5 border-b border-gray-200 dark:border-slate-800">
            <h2 className="font-display text-xl font-bold text-[#1F2937] dark:text-white">
              Recently Viewed
            </h2>
          </div>
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {recentProducts.map((product) => (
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
        </section>
      )}

      {/* 4. Customer Testimonials */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div className="border-t border-gray-200 dark:border-slate-800 pt-12">
          <h2 className="font-display text-2xl font-bold text-[#1F2937] dark:text-white">
            Trusted by shoppers across India
          </h2>
          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-8">
            {TESTIMONIALS.map((t) => (
              <blockquote key={t.name} className="space-y-3">
                <div className="flex gap-0.5 text-[#F97316]" aria-label="5 out of 5 stars">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star key={s} className="w-4 h-4 fill-current" />
                  ))}
                </div>
                <p className="text-sm leading-relaxed text-gray-700 dark:text-slate-300">
                  "{t.quote}"
                </p>
                <footer className="text-xs text-gray-500 dark:text-slate-400">
                  <strong className="text-[#1F2937] dark:text-white font-semibold">{t.name}</strong>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  {t.role}
                </footer>
              </blockquote>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
