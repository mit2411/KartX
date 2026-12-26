import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Coins,
  CreditCard,
  ExternalLink,
  MapPin,
  Minus,
  Plus,
  Receipt,
  ShieldCheck,
  ShoppingCart,
  Star,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import { findNearestBranch, type StoreBranch } from '../lib/branches.ts';
import { useApp } from '../lib/context.tsx';
import { formatMoney } from '../lib/format.ts';
import { getProductGstInfo } from '../lib/pricing.ts';
import type { Product } from '../types.ts';
import { ProductMedia } from './ProductMedia.tsx';

interface QuickViewModalProps {
  product: Product | null;
  onClose: () => void;
}

export function QuickViewModal({ product, onClose }: QuickViewModalProps) {
  const { currency, firebaseUser, addToCart, navigate, showToast } = useApp();
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [pincode, setPincode] = useState('380009');
  const [branch, setBranch] = useState<StoreBranch | null>(() => findNearestBranch('380009'));

  useEffect(() => {
    setQuantity(1);
    setAdded(false);
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, onClose]);

  if (!product) return null;

  const gst = getProductGstInfo(product.category, product.price, product.name);
  const coins = Math.max(5, Math.floor(product.price / 100) * 2);
  const hasDiscount = product.originalPrice !== null && product.originalPrice > product.price;
  const discountPct = hasDiscount
    ? Math.round(((product.originalPrice! - product.price) / product.originalPrice!) * 100)
    : 0;
  const outOfStock = product.stock <= 0;

  const handleCheckPincode = () => {
    const clean = pincode.trim();
    if (!/^\d{6}$/.test(clean)) {
      showToast('Enter a valid 6-digit Indian pincode.', 'error');
      return;
    }
    setBranch(findNearestBranch(clean));
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        role="dialog"
        aria-modal="true"
        aria-label={`Quick view: ${product.name}`}
        onClick={onClose}
        className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 18 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 12 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-3xl my-auto bg-white dark:bg-[#1E293B] border border-[#E5E7EB] dark:border-[#334155] rounded-2xl shadow-2xl overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-[#E5E7EB] dark:border-[#334155] flex items-center justify-between bg-slate-50/80 dark:bg-slate-900/60">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold uppercase tracking-wider text-[#0EA5E9]">
                {product.category}
              </span>
              {product.rating >= 4.4 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950/60 text-[#1E3A8A] dark:text-blue-300 font-bold">
                  <ShieldCheck className="w-3 h-3" />
                  <span>Kartx Assured</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                <Receipt className="w-3 h-3" />
                <span>GST {gst.rate}% · HSN {gst.hsn}</span>
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close quick view"
              className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-200/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-5 space-y-3">
              <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800">
                <ProductMedia imageUrl={product.imageUrl} alt={product.name} />
                {discountPct > 0 && (
                  <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded bg-gradient-to-r from-[#F97316] to-red-600 text-white text-[11px] font-bold">
                    {discountPct}% OFF
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate(`/product/${product.id}`);
                }}
                className="w-full py-2 px-3 rounded-lg border border-gray-200 dark:border-slate-700 text-xs font-semibold text-[#1E3A8A] dark:text-[#0EA5E9] hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>View Full Product Details</span>
              </button>
            </div>

            <div className="md:col-span-7 space-y-4">
              <div>
                <h2 className="font-display text-xl font-extrabold text-[#1F2937] dark:text-white leading-snug">
                  {product.name}
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#16A34A] text-white font-bold">
                    <span>{product.rating.toFixed(1)}</span>
                    <Star className="w-3 h-3 fill-current" />
                  </span>
                  <span className="text-gray-500 dark:text-slate-400">
                    {product.reviewCount.toLocaleString('en-IN')} Ratings &amp; Reviews
                  </span>
                  <span className={outOfStock ? 'text-red-600 font-semibold' : 'text-[#16A34A] font-semibold'}>
                    {outOfStock ? 'Out of stock' : `${product.stock} left in stock`}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="font-display text-2xl font-extrabold text-[#1E3A8A] dark:text-[#0EA5E9] tabular-nums">
                  {formatMoney(product.price, currency)}
                </span>
                {hasDiscount && (
                  <>
                    <span className="text-sm text-gray-400 line-through tabular-nums">
                      {formatMoney(product.originalPrice!, currency)}
                    </span>
                    <span className="text-xs font-bold text-[#16A34A]">
                      Save {formatMoney(product.originalPrice! - product.price, currency)}
                    </span>
                  </>
                )}
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-[11px] font-semibold">
                  <Coins className="w-3 h-3 text-[#F97316]" />
                  <span>Earn +{coins} Kartx Coins</span>
                </span>
              </div>

              <p className="text-xs text-gray-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                {product.description}
              </p>

              <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900/50 text-[11px] space-y-1 text-[#1E3A8A] dark:text-blue-200">
                <p className="font-bold flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Bank &amp; EMI Offers</span>
                </p>
                <p>10% Instant Discount via UPI · 5% Unlimited Cashback on Kartx Axis Card</p>
                {product.price >= 999 && (
                  <p className="font-medium">
                    No-Cost EMI from {formatMoney(Math.round(product.price / 6), currency)}/mo · {gst.label}
                  </p>
                )}
              </div>

              {/* Quick Pincode Check */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <MapPin className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <input
                  type="text"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Pincode"
                  className="w-24 px-2.5 py-1.5 text-xs font-mono bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleCheckPincode}
                  className="px-2.5 py-1.5 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer"
                >
                  Check
                </button>
                {branch && (
                  <span className="text-[11px] text-[#16A34A] font-medium flex items-center gap-1">
                    <Truck className="w-3.5 h-3.5" />
                    1–2 days via {branch.city} Hub
                  </span>
                )}
              </div>

              {!outOfStock && (
                <div className="pt-2 border-t border-gray-200 dark:border-slate-700 flex flex-wrap items-center gap-3">
                  <div className="inline-flex items-center border border-gray-300 dark:border-slate-700 rounded-lg bg-gray-50 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="p-2 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-3 text-xs font-bold tabular-nums">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))}
                      className="p-2 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await addToCart(product, quantity);
                      if (ok) {
                        setAdded(true);
                        window.setTimeout(() => setAdded(false), 1200);
                      }
                    }}
                    className="kartx-btn-primary flex-1 py-2.5 px-4 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {added ? <Check className="w-3.5 h-3.5" /> : <ShoppingCart className="w-3.5 h-3.5" />}
                    <span>{added ? 'Added!' : 'Add to Bag'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await addToCart(product, quantity);
                      if (ok) {
                        onClose();
                        navigate(firebaseUser ? '/checkout' : '/cart');
                      }
                    }}
                    className="kartx-btn-accent flex-1 py-2.5 px-4 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Buy Now</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
