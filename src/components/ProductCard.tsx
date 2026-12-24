import { motion } from 'framer-motion';
import { ArrowLeftRight, Heart, Star } from 'lucide-react';
import { formatMoney } from '../lib/format.ts';
import type { CurrencyCode, Product } from '../types.ts';
import { ProductMedia } from './ProductMedia.tsx';

interface ProductCardProps {
  product: Product;
  currency: CurrencyCode;
  isWishlisted: boolean;
  isCompared: boolean;
  busy?: boolean;
  onOpen: (productId: number) => void;
  onAddToCart: (product: Product) => void;
  onToggleWishlist: (productId: number) => void;
  onToggleCompare: (productId: number) => void;
}

export function ProductCard({
  product,
  currency,
  isWishlisted,
  isCompared,
  busy,
  onOpen,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
}: ProductCardProps) {
  const hasDiscount = product.originalPrice !== null && product.originalPrice > product.price;

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -3 }}
      className="group flex flex-col rounded-xl transition-shadow duration-200 hover:shadow-lg/5"
    >
      <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#EFF1F3] dark:bg-slate-800">
        <button
          type="button"
          onClick={() => onOpen(product.id)}
          className="w-full h-full block cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A]"
        >
          <ProductMedia
            imageUrl={product.imageUrl}
            alt={product.name}
            className="transition-transform duration-300 group-hover:scale-[1.04]"
          />
        </button>
        <div className="absolute top-2.5 right-2.5 flex flex-col gap-1.5">
          <motion.button
            whileTap={{ scale: 0.88 }}
            type="button"
            onClick={() => onToggleWishlist(product.id)}
            aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
            className={`p-2 rounded-lg backdrop-blur-sm transition-colors cursor-pointer ${
              isWishlisted
                ? 'bg-[#F97316] text-white'
                : 'bg-white/90 dark:bg-slate-900/90 text-gray-700 dark:text-slate-200 hover:text-[#F97316]'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-current' : ''}`} />
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.88 }}
            type="button"
            onClick={() => onToggleCompare(product.id)}
            aria-label={isCompared ? 'Remove from compare' : 'Add to compare'}
            title="Compare"
            className={`p-2 rounded-lg backdrop-blur-sm transition-colors cursor-pointer ${
              isCompared
                ? 'bg-[#1E3A8A] text-white'
                : 'bg-white/90 dark:bg-slate-900/90 text-gray-700 dark:text-slate-200 hover:text-[#1E3A8A]'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
          </motion.button>
        </div>
      </div>

      <div className="mt-3.5 flex flex-col flex-1">
        <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-slate-400">
          <span>{product.category}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-0.5 tabular-nums">
            <Star className="w-3 h-3 fill-[#F97316] text-[#F97316]" />
            {product.rating.toFixed(1)}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {product.stock > 0 ? `${product.stock} left` : 'Out of stock'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onOpen(product.id)}
          className="mt-1 text-left font-display text-base font-semibold text-[#1F2937] dark:text-white group-hover:text-[#1E3A8A] dark:group-hover:text-blue-400 transition-colors cursor-pointer line-clamp-1"
        >
          {product.name}
        </button>

        <div className="mt-3 pt-3 border-t border-gray-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2 tabular-nums">
            <span className="font-mono text-[15px] font-medium text-[#1F2937] dark:text-white">
              {formatMoney(product.price, currency)}
            </span>
            {hasDiscount && (
              <span className="font-mono text-xs text-gray-400 line-through">
                {formatMoney(product.originalPrice!, currency)}
              </span>
            )}
          </div>
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.95 }}
            type="button"
            disabled={product.stock <= 0 || busy}
            onClick={() => onAddToCart(product)}
            className="px-3 py-1.5 text-xs font-medium text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:bg-gray-300 dark:disabled:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
          >
            {product.stock <= 0 ? 'Notify Me' : busy ? 'Adding...' : 'Add to Bag'}
          </motion.button>
        </div>
      </div>
    </motion.article>
  );
}
