import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeftRight, Check, Coins, Eye, Heart, ShieldCheck, ShoppingCart, Star, Truck } from 'lucide-react';
import { formatMoney } from '../lib/format.ts';
import { getProductGstInfo } from '../lib/pricing.ts';
import type { CurrencyCode, Product } from '../types.ts';
import { ProductMedia } from './ProductMedia.tsx';

interface ProductCardProps {
  product: Product;
  currency: CurrencyCode;
  isWishlisted: boolean;
  isCompared: boolean;
  busy?: boolean;
  layout?: 'grid' | 'list';
  onOpen: (productId: number) => void;
  onQuickView?: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onToggleWishlist: (productId: number) => void;
  onToggleCompare: (productId: number) => void;
}

function RatingStars({ rating }: { rating: number }) {
  const clamped = Math.min(5, Math.max(0, rating));
  return (
    <div className="flex items-center gap-0.5" aria-label={`Rated ${clamped.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map((index) => {
        const fill = Math.max(0, Math.min(1, clamped - (index - 1)));
        return (
          <span key={index} className="relative inline-block w-3.5 h-3.5 shrink-0">
            <Star className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600" />
            {fill > 0 && (
              <span
                className="absolute inset-0 overflow-hidden"
                style={{ width: `${Math.round(fill * 100)}%` }}
              >
                <Star className="w-3.5 h-3.5 text-[#F97316] fill-[#F97316]" />
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}

export function ProductCard({
  product,
  currency,
  isWishlisted,
  isCompared,
  busy,
  layout = 'grid',
  onOpen,
  onQuickView,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
}: ProductCardProps) {
  const hasDiscount = product.originalPrice !== null && product.originalPrice > product.price;
  const discountPct = hasDiscount
    ? Math.round(((product.originalPrice! - product.price) / product.originalPrice!) * 100)
    : 0;
  const outOfStock = product.stock <= 0;
  const [added, setAdded] = useState(false);
  const gst = getProductGstInfo(product.category, product.price, product.name);
  const gstColor =
    gst.rate <= 5
      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
      : gst.rate === 12
        ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300'
        : gst.rate === 18
          ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300';
  const coins = Math.max(5, Math.floor(product.price / 100) * 2);
  const isAssured = product.rating >= 4.4;

  const handleAdd = () => {
    if (outOfStock || busy) return;
    onAddToCart(product);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1100);
  };

  if (layout === 'list') {
    return (
      <motion.article
        initial={{ opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.1 }}
        transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
        className="group kartx-card flex flex-col sm:flex-row gap-4 sm:gap-6 p-4"
      >
        <div className="relative w-full sm:w-56 aspect-[4/3] rounded-xl overflow-hidden bg-gradient-to-br from-slate-100 to-slate-200/70 dark:from-slate-800 dark:to-slate-900 shrink-0">
          <button
            type="button"
            onClick={() => onOpen(product.id)}
            className="w-full h-full block cursor-pointer"
          >
            <ProductMedia
              imageUrl={product.imageUrl}
              alt={product.name}
              className="transition-transform duration-500 ease-out group-hover:scale-[1.06]"
            />
          </button>
          {outOfStock ? (
            <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-[6px] bg-slate-900/90 text-white text-[10px] font-bold uppercase tracking-wide">
              Out of Stock
            </span>
          ) : product.price === 1 ? (
            <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-[6px] bg-gradient-to-r from-emerald-600 to-teal-500 text-white text-[10px] font-extrabold tracking-wide shadow-sm">
              ₹1 FLASH STEAL
            </span>
          ) : discountPct > 0 ? (
            <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-[6px] bg-gradient-to-r from-[#F97316] to-red-600 text-white text-[10px] font-bold tabular-nums shadow-sm">
              {discountPct}% OFF
            </span>
          ) : null}
        </div>

        <div className="flex-1 flex flex-col justify-between min-w-0">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0EA5E9]">
                {product.category}
              </p>
              {isAssured && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-[#1E3A8A] dark:text-blue-300 text-[10px] font-bold">
                  <ShieldCheck className="w-3 h-3" />
                  <span>Assured</span>
                </span>
              )}
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${gstColor}`}>
                GST {gst.rate}%
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpen(product.id)}
              className="text-left font-display text-lg font-bold tracking-tight text-[#1F2937] dark:text-[#F1F5F9] hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] line-clamp-2 cursor-pointer transition-colors"
            >
              {product.name}
            </button>
            <div className="flex items-center gap-2">
              <RatingStars rating={product.rating} />
              <span className="text-xs font-semibold text-[#1F2937] dark:text-slate-200 tabular-nums">
                {product.rating.toFixed(1)}
              </span>
              <span className="text-xs text-[#6B7280] dark:text-[#94A3B8] tabular-nums">
                ({product.reviewCount})
              </span>
            </div>
            <p className="text-sm text-[#6B7280] dark:text-[#94A3B8] line-clamp-2 leading-relaxed">
              {product.description}
            </p>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E5E7EB] dark:border-[#334155]">
            <div className="space-y-0.5">
              <div className="flex items-baseline gap-2.5 tabular-nums">
                <span className="font-display text-xl font-extrabold text-[#1F2937] dark:text-[#F1F5F9]">
                  {formatMoney(product.price, currency)}
                </span>
                {hasDiscount && (
                  <>
                    <span className="text-xs text-[#6B7280] dark:text-[#94A3B8] line-through">
                      {formatMoney(product.originalPrice!, currency)}
                    </span>
                    <span className="text-xs font-bold text-[#16A34A]">
                      Save {discountPct}%
                    </span>
                  </>
                )}
              </div>
              <p className="inline-flex items-center gap-1.5 text-[11px] text-[#16A34A] font-semibold">
                <Truck className="w-3.5 h-3.5" />
                <span>{outOfStock ? 'Restocking soon' : 'Free delivery on eligible orders'}</span>
              </p>
            </div>

            <div className="flex items-center gap-2">
              {onQuickView && (
                <button
                  type="button"
                  onClick={() => onQuickView(product)}
                  aria-label="Quick view product"
                  title="Quick View"
                  className="p-2.5 rounded-[10px] border border-[#E5E7EB] dark:border-[#334155] text-[#6B7280] dark:text-[#94A3B8] hover:border-[#0EA5E9] hover:text-[#0EA5E9] cursor-pointer transition-colors"
                >
                  <Eye className="w-4 h-4" />
                </button>
              )}
              <motion.button
                whileTap={{ scale: 0.85 }}
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                className={`p-2.5 rounded-[10px] border cursor-pointer transition-colors ${
                  isWishlisted
                    ? 'border-[#F97316] bg-[#F97316] text-white'
                    : 'border-[#E5E7EB] dark:border-[#334155] text-[#6B7280] dark:text-[#94A3B8] hover:border-[#F97316] hover:text-[#F97316]'
                }`}
              >
                <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.85 }}
                type="button"
                onClick={() => onToggleCompare(product.id)}
                aria-label={isCompared ? 'Remove from compare' : 'Add to compare'}
                className={`p-2.5 rounded-[10px] border cursor-pointer transition-colors ${
                  isCompared
                    ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                    : 'border-[#E5E7EB] dark:border-[#334155] text-[#6B7280] dark:text-[#94A3B8] hover:border-[#1E3A8A] hover:text-[#1E3A8A]'
                }`}
              >
                <ArrowLeftRight className="w-4 h-4" />
              </motion.button>
              <button
                type="button"
                disabled={outOfStock || busy}
                onClick={(e) => {
                  e.stopPropagation();
                  handleAdd();
                }}
                className={`${added ? 'kartx-btn-success' : 'kartx-btn-accent'} inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold whitespace-nowrap cursor-pointer`}
              >
                {added ? <Check className="w-3.5 h-3.5" /> : <ShoppingCart className="w-3.5 h-3.5" />}
                <span>{outOfStock ? 'Out of Stock' : added ? 'Added!' : busy ? 'Adding…' : 'Add to Cart'}</span>
              </button>
            </div>
          </div>
        </div>
      </motion.article>
    );
  }

  return (
    <article
      className="group kartx-card kartx-card-hover flex flex-col p-3 h-full"
    >
      {/* Image Container with subtle gradient backdrop */}
      <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-gradient-to-br from-slate-100 to-slate-200/70 dark:from-slate-800 dark:to-slate-900">
        <button
          type="button"
          onClick={() => onOpen(product.id)}
          className="w-full h-full block cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]"
        >
          <ProductMedia
            imageUrl={product.imageUrl}
            alt={product.name}
            className="transition-transform duration-500 ease-out group-hover:scale-[1.06]"
          />
        </button>

        {/* Top-left gradient discount, ₹1 Flash, or out-of-stock badge */}
        {outOfStock ? (
          <span className="absolute top-2 left-2 sm:top-2.5 sm:left-2.5 px-2 py-0.5 rounded-[6px] bg-slate-900/90 text-white text-[10px] font-bold uppercase tracking-wide">
            Out of Stock
          </span>
        ) : product.price === 1 ? (
          <span className="absolute top-2 left-2 sm:top-2.5 sm:left-2.5 px-2 py-0.5 rounded-[6px] bg-gradient-to-r from-emerald-600 to-teal-500 text-white text-[10px] font-extrabold tracking-wide shadow-sm">
            ₹1 FLASH
          </span>
        ) : product.price <= 200 ? (
          <span className="absolute top-2 left-2 sm:top-2.5 sm:left-2.5 px-2 py-0.5 rounded-[6px] bg-gradient-to-r from-[#1E3A8A] to-sky-600 text-white text-[10px] font-bold tabular-nums shadow-sm">
            UNDER ₹200
          </span>
        ) : discountPct > 0 ? (
          <span className="absolute top-2 left-2 sm:top-2.5 sm:left-2.5 px-2 py-0.5 rounded-[6px] bg-gradient-to-r from-[#F97316] to-red-600 text-white text-[10px] font-bold tabular-nums shadow-sm">
            -{discountPct}%
          </span>
        ) : null}

        {/* Top-right wishlist & compare actions */}
        <div className="absolute top-2 right-2 sm:top-2.5 sm:right-2.5 flex flex-col gap-1 sm:gap-1.5">
          <motion.button
            whileTap={{ scale: 0.78 }}
            animate={isWishlisted ? { scale: [1, 1.25, 1] } : { scale: 1 }}
            transition={{ duration: 0.25 }}
            type="button"
            onClick={() => onToggleWishlist(product.id)}
            aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
            className={`w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center rounded-lg backdrop-blur-md border transition-colors cursor-pointer shadow-sm ${
              isWishlisted
                ? 'bg-[#F97316] border-[#F97316] text-white'
                : 'bg-white/90 dark:bg-slate-900/85 border-white/50 dark:border-slate-700/70 text-[#6B7280] dark:text-slate-200 hover:text-[#F97316]'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-current' : ''}`} />
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.85 }}
            type="button"
            onClick={() => onToggleCompare(product.id)}
            aria-label={isCompared ? 'Remove from compare' : 'Add to compare'}
            title="Compare"
            className={`w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center rounded-lg backdrop-blur-md border transition-colors cursor-pointer shadow-sm ${
              isCompared
                ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                : 'bg-white/90 dark:bg-slate-900/85 border-white/50 dark:border-slate-700/70 text-[#6B7280] dark:text-slate-200 hover:text-[#1E3A8A]'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
          </motion.button>
          {onQuickView && (
            <motion.button
              whileTap={{ scale: 0.85 }}
              type="button"
              onClick={() => onQuickView(product)}
              aria-label="Quick view"
              title="Quick View"
              className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center rounded-lg backdrop-blur-md border bg-white/90 dark:bg-slate-900/85 border-white/50 dark:border-slate-700/70 text-[#6B7280] dark:text-slate-200 hover:text-[#0EA5E9] transition-colors cursor-pointer shadow-sm"
            >
              <Eye className="w-3.5 h-3.5" />
            </motion.button>
          )}
        </div>

        {/* Desktop slide-up quick-add overlay */}
        {!outOfStock && (
          <div className="hidden md:flex absolute inset-x-2.5 bottom-2.5 translate-y-3 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-200 ease-out pointer-events-none group-hover:pointer-events-auto">
            <button
              type="button"
              disabled={busy}
              onClick={handleAdd}
              className={`w-full py-2 px-3 rounded-[10px] backdrop-blur-md text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-lg ${
                added
                  ? 'bg-emerald-600'
                  : 'bg-slate-900/90 hover:bg-[#F97316]'
              }`}
            >
              {added ? <Check className="w-3.5 h-3.5" /> : <ShoppingCart className="w-3.5 h-3.5" />}
              <span>{added ? 'Added!' : busy ? 'Adding…' : 'Quick Add'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Details */}
      <div className="mt-3 flex flex-col flex-1 px-0.5">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#94A3B8] truncate">
            {product.category}
          </p>
          <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${gstColor}`}>
            GST {gst.rate}%
          </span>
        </div>

        <button
          type="button"
          onClick={() => onOpen(product.id)}
          className="mt-1 text-left font-display text-sm font-bold tracking-tight text-[#1F2937] dark:text-[#F1F5F9] group-hover:text-[#1E3A8A] dark:group-hover:text-[#0EA5E9] transition-colors cursor-pointer line-clamp-2 min-h-[2.5rem]"
        >
          {product.name}
        </button>

        {/* Stars + review count + Assured */}
        <div className="mt-1.5 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            <RatingStars rating={product.rating} />
            <span className="text-xs font-medium text-[#6B7280] dark:text-[#94A3B8] tabular-nums">
              ({product.reviewCount})
            </span>
          </div>
          {isAssured && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-[#1E3A8A] dark:text-blue-300 text-[10px] font-bold">
              <ShieldCheck className="w-3 h-3" />
              <span>Assured</span>
            </span>
          )}
        </div>

        {/* Bold Price + MRP + Green discount % */}
        <div className="mt-2.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums">
          <span className="font-display text-lg font-extrabold tracking-tight text-[#1F2937] dark:text-[#F1F5F9]">
            {formatMoney(product.price, currency)}
          </span>
          {hasDiscount && (
            <>
              <span className="text-xs text-[#6B7280] dark:text-[#94A3B8] line-through">
                {formatMoney(product.originalPrice!, currency)}
              </span>
              <span className="text-xs font-bold text-[#16A34A]">
                {discountPct}% off
              </span>
            </>
          )}
        </div>

        <div className="mt-1 flex items-center justify-between gap-1.5 text-[11px]">
          <p className="inline-flex items-center gap-1 font-medium text-[#16A34A]">
            <Truck className="w-3 h-3" />
            <span>{outOfStock ? 'Restocking soon' : 'Free delivery'}</span>
          </p>
          <span className="inline-flex items-center gap-0.5 font-semibold text-amber-700 dark:text-amber-300">
            <Coins className="w-3 h-3 text-[#F97316]" />
            <span>+{coins}</span>
          </span>
        </div>

        {/* Bottom CTA */}
        <div className="mt-auto pt-3">
          <button
            type="button"
            disabled={outOfStock || busy}
            onClick={(e) => {
              e.stopPropagation();
              handleAdd();
            }}
            className={`${added ? 'kartx-btn-success' : 'kartx-btn-primary'} w-full min-h-10 py-2.5 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer`}
          >
            {added ? <Check className="w-3.5 h-3.5 shrink-0" /> : <ShoppingCart className="w-3.5 h-3.5 shrink-0" />}
            <span>{outOfStock ? 'Out of Stock' : added ? 'Added!' : busy ? 'Adding…' : 'Add to Cart'}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
