import { useEffect, useState, type ReactNode } from 'react';
import { animate, motion } from 'framer-motion';
import { formatMoney } from '../lib/format.ts';
import type { CurrencyCode } from '../types.ts';

export function PageTransition({ routeKey, children }: { routeKey: string; children: ReactNode }) {
  return (
    <motion.div
      key={routeKey}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function AnimatedMoney({
  amountInr,
  currency,
  className = '',
}: {
  amountInr: number;
  currency: CurrencyCode;
  className?: string;
}) {
  const [display, setDisplay] = useState(amountInr);

  useEffect(() => {
    const controls = animate(display, amountInr, {
      duration: 0.45,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amountInr]);

  return <span className={`tabular-nums ${className}`}>{formatMoney(display, currency)}</span>;
}

export function ShimmerCardSkeleton() {
  return (
    <div className="space-y-3">
      <div className="aspect-[4/3] rounded-2xl skeleton-shimmer" />
      <div className="h-3.5 w-24 rounded skeleton-shimmer" />
      <div className="h-5 w-48 rounded skeleton-shimmer" />
      <div className="h-8 w-full rounded skeleton-shimmer" />
    </div>
  );
}

export function KartxLogoSpinner({ label = 'Loading Kartx…' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12">
      <div className="relative flex h-12 w-12 items-center justify-center">
        <motion.span
          className="absolute inset-0 rounded-full border-2 border-[#1E3A8A]/20 border-t-[#F97316]"
          animate={{ rotate: 360 }}
          transition={{ duration: 0.9, repeat: Infinity, ease: 'linear' }}
        />
        <span className="font-display text-sm font-extrabold tracking-tight text-[#1E3A8A] dark:text-blue-400">
          K<span className="text-[#F97316]">x</span>
        </span>
      </div>
      {label && <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{label}</p>}
    </div>
  );
}
