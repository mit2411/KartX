import { useEffect, useState, type ReactNode } from 'react';
import { animate, motion } from 'framer-motion';
import { formatMoney } from '../lib/format.ts';
import type { CurrencyCode } from '../types.ts';

export function PageTransition({ routeKey, children }: { routeKey: string; children: ReactNode }) {
  return (
    <motion.div
      key={routeKey}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function StaggerGrid({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.05 }}
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: 0.05 } },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 16, scale: 0.98 },
        visible: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] },
        },
      }}
      className={className}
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

export function AnimatedNumber({ value, className = '' }: { value: number; className?: string }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const controls = animate(0, value, {
      duration: 0.65,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [value]);

  return <span className={`tabular-nums ${className}`}>{display.toLocaleString('en-IN')}</span>;
}

export function ShimmerCardSkeleton() {
  return (
    <div className="rounded-2xl border border-[#E5E7EB] dark:border-[#334155] bg-white dark:bg-[#1E293B] p-3.5 space-y-3">
      <div className="aspect-[4/3] rounded-xl skeleton-shimmer" />
      <div className="h-3 w-20 rounded skeleton-shimmer" />
      <div className="h-4 w-4/5 rounded skeleton-shimmer" />
      <div className="h-3.5 w-24 rounded skeleton-shimmer" />
      <div className="h-5 w-28 rounded skeleton-shimmer" />
      <div className="h-9 w-full rounded-[10px] skeleton-shimmer" />
    </div>
  );
}

export function AudioWaveform({ active }: { active: boolean }) {
  const heights = [0.35, 0.7, 0.95, 0.55, 0.85, 0.45, 1, 0.6, 0.75, 0.4];
  return (
    <div className="flex items-center justify-center gap-1 h-8" aria-hidden="true">
      {heights.map((h, i) => (
        <span
          key={i}
          className={`w-1 rounded-full transition-colors ${
            active
              ? 'bg-[#F97316] kartx-wave-bar'
              : 'bg-gray-300 dark:bg-slate-600'
          }`}
          style={{
            height: `${Math.round(h * 28)}px`,
            animationDelay: active ? `${i * 0.08}s` : undefined,
          }}
        />
      ))}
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
        <span className="font-display text-sm font-extrabold tracking-tight text-[#1E3A8A] dark:text-sky-400">
          K<span className="text-[#F97316]">x</span>
        </span>
      </div>
      {label && <p className="text-xs font-medium text-[#6B7280] dark:text-[#94A3B8]">{label}</p>}
    </div>
  );
}
