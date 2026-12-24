import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { motion, useScroll, useSpring } from 'framer-motion';
import {
  ArrowRight,
  Calendar,
  Cookie,
  FileText,
  RotateCcw,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { useApp } from '../lib/context.tsx';
import { formatShortDate } from '../lib/format.ts';
import {
  extractPolicyToc,
  getDefaultSitePage,
  sanitizePolicyHtml,
  type PolicySlug,
} from '../lib/sitePages.ts';
import { supabase } from '../lib/supabase.ts';

const POLICY_NAV: Array<{
  slug: PolicySlug;
  path: string;
  label: string;
  icon: typeof ShieldCheck;
  accent: string;
}> = [
  {
    slug: 'privacy-policy',
    path: '/privacy-policy',
    label: 'Privacy Policy',
    icon: ShieldCheck,
    accent: 'text-[#1E3A8A] dark:text-blue-400',
  },
  {
    slug: 'terms',
    path: '/terms',
    label: 'Terms & Conditions',
    icon: FileText,
    accent: 'text-[#F97316]',
  },
  {
    slug: 'shipping-policy',
    path: '/shipping-policy',
    label: 'Shipping Policy',
    icon: Truck,
    accent: 'text-[#16A34A]',
  },
  {
    slug: 'refund-policy',
    path: '/refund-policy',
    label: 'Return & Refund',
    icon: RotateCcw,
    accent: 'text-purple-600 dark:text-purple-400',
  },
  {
    slug: 'cookie-policy',
    path: '/cookie-policy',
    label: 'Cookie Policy',
    icon: Cookie,
    accent: 'text-amber-600 dark:text-amber-400',
  },
];

interface LoadedPolicy {
  title: string;
  contentHtml: string;
  updatedAt: string;
}

export function PolicyPage({ slug }: { slug: PolicySlug }) {
  const { navigate } = useApp();
  const fallback = getDefaultSitePage(slug);

  const [policy, setPolicy] = useState<LoadedPolicy>(() => ({
    title: fallback?.title ?? 'Policy',
    contentHtml: fallback?.contentHtml ?? '<p>Policy content is being prepared.</p>',
    updatedAt: new Date().toISOString(),
  }));
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string>('');

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    const loadPage = async () => {
      try {
        if (supabase) {
          const { data, error } = await supabase
            .from('site_pages')
            .select('title, content_html, updated_at')
            .eq('slug', slug)
            .maybeSingle();
          if (!cancelled && !error && data) {
            setPolicy({
              title: String(data.title ?? fallback?.title ?? 'Policy'),
              contentHtml: String(data.content_html ?? fallback?.contentHtml ?? ''),
              updatedAt: String(data.updated_at ?? new Date().toISOString()),
            });
            setLoading(false);
            return;
          }
        }

        const res = await fetch(`/api/site-pages/${slug}`);
        if (res.ok) {
          const payload = await res.json();
          if (!cancelled && payload.page) {
            setPolicy({
              title: payload.page.title,
              contentHtml: payload.page.contentHtml,
              updatedAt: payload.page.updatedAt ?? new Date().toISOString(),
            });
            setLoading(false);
            return;
          }
        }
      } catch {
        // Fallback to bundled default content
      }
      if (!cancelled && fallback) {
        setPolicy({
          title: fallback.title,
          contentHtml: fallback.contentHtml,
          updatedAt: new Date().toISOString(),
        });
      }
      if (!cancelled) setLoading(false);
    };

    loadPage();
    return () => {
      cancelled = true;
    };
  }, [slug, fallback]);

  const sanitizedHtml = useMemo(
    () => sanitizePolicyHtml(policy.contentHtml),
    [policy.contentHtml],
  );
  const tocItems = useMemo(() => extractPolicyToc(sanitizedHtml), [sanitizedHtml]);

  useEffect(() => {
    if (tocItems.length === 0) return;
    setActiveId(tocItems[0].id);

    const onScroll = () => {
      let current = tocItems[0].id;
      for (const item of tocItems) {
        const el = document.getElementById(item.id);
        if (el && el.getBoundingClientRect().top <= 160) {
          current = item.id;
        }
      }
      setActiveId(current);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [tocItems]);

  const handleContentClick = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const anchor = target?.closest('a');
    if (!anchor) return;
    const href = anchor.getAttribute('href') ?? '';
    if (href.startsWith('/') && !href.startsWith('//')) {
      e.preventDefault();
      navigate(href);
    }
  };

  const meta = POLICY_NAV.find((p) => p.slug === slug) ?? POLICY_NAV[0];
  const HeroIcon = meta.icon;

  return (
    <div className="bg-[#F9FAFB] dark:bg-[#0B1220] min-h-screen pb-16 transition-colors">
      {/* Scroll progress bar at top of viewport */}
      <motion.div
        style={{ scaleX }}
        className="fixed top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#1E3A8A] via-[#F97316] to-[#16A34A] origin-left z-50 pointer-events-none"
      />

      {/* Policy Header Banner */}
      <section className="border-b border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
          <Breadcrumbs
            items={[{ label: 'Legal' }, { label: policy.title }]}
            onNavigate={navigate}
          />
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F97316]">
                <HeroIcon className="w-4 h-4" />
                <span>Kartx Legal &amp; Trust Center</span>
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1F2937] dark:text-white">
                {policy.title}
              </h1>
              {fallback?.subtitle && (
                <p className="text-sm sm:text-base text-gray-600 dark:text-slate-300 leading-relaxed">
                  {fallback.subtitle}
                </p>
              )}
            </div>

            <div className="shrink-0 flex flex-col sm:items-end gap-1.5 text-xs text-gray-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-slate-800 font-medium tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-blue-400" />
                <span>Last updated: {formatShortDate(policy.updatedAt)}</span>
              </span>
              <span className="text-[11px]">Applies across Kartx India</span>
            </div>
          </motion.div>

          {/* Horizontal switcher across all 5 legal pages */}
          <div className="mt-7 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {POLICY_NAV.map((item) => {
              const Icon = item.icon;
              const active = item.slug === slug;
              return (
                <button
                  key={item.slug}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                      : 'bg-gray-50 dark:bg-slate-800/70 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-slate-700 hover:border-[#F97316]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Content + Sticky Desktop TOC */}
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-8 sm:pt-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Sticky Desktop Table of Contents */}
          {tocItems.length > 0 && (
            <aside className="hidden lg:block lg:col-span-3 sticky top-28">
              <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
                <p className="font-display text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  On this page
                </p>
                <nav className="space-y-1">
                  {tocItems.map((item) => (
                    <a
                      key={item.id}
                      href={`#${item.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        const el = document.getElementById(item.id);
                        if (el) {
                          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          setActiveId(item.id);
                        }
                      }}
                      className={`block px-2.5 py-1.5 rounded-lg text-xs leading-snug transition-colors ${
                        activeId === item.id
                          ? 'bg-[#1E3A8A]/10 dark:bg-blue-900/40 text-[#1E3A8A] dark:text-blue-300 font-semibold border-l-2 border-[#F97316]'
                          : 'text-gray-600 dark:text-slate-400 hover:bg-gray-50 dark:hover:bg-slate-800 hover:text-[#1F2937] dark:hover:text-white'
                      }`}
                    >
                      {item.label}
                    </a>
                  ))}
                </nav>
                <div className="pt-3 border-t border-gray-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => navigate('/help-center')}
                    className="w-full inline-flex items-center justify-between px-3 py-2 text-xs font-semibold text-[#1E3A8A] dark:text-blue-400 bg-blue-50/70 dark:bg-blue-950/30 hover:bg-blue-100/70 rounded-lg cursor-pointer transition-colors"
                  >
                    <span>Need help?</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </aside>
          )}

          {/* Policy Document Body */}
          <motion.article
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className={`${tocItems.length > 0 ? 'lg:col-span-9' : 'lg:col-span-12'} bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10 shadow-xs`}
          >
            {loading ? (
              <div className="space-y-4">
                <div className="h-6 w-1/3 rounded skeleton-shimmer" />
                <div className="h-4 w-full rounded skeleton-shimmer" />
                <div className="h-4 w-5/6 rounded skeleton-shimmer" />
                <div className="h-24 w-full rounded-xl skeleton-shimmer" />
                <div className="h-6 w-2/5 rounded skeleton-shimmer" />
                <div className="h-4 w-full rounded skeleton-shimmer" />
              </div>
            ) : (
              <div
                onClick={handleContentClick}
                className="kartx-policy"
                dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
              />
            )}

            {/* Support CTA Footer inside document */}
            <div className="mt-10 pt-6 border-t border-gray-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-xs text-gray-500 dark:text-slate-400">
                <p className="font-semibold text-[#1F2937] dark:text-white">
                  Questions about this policy?
                </p>
                <p>Reach out to our team via Help Center or email support@kartx.store.</p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => navigate('/help-center')}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
                >
                  Open Help Center
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/contact')}
                  className="px-4 py-2 text-xs font-semibold border border-gray-300 dark:border-slate-700 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Contact Us
                </button>
              </div>
            </div>
          </motion.article>
        </div>
      </div>
    </div>
  );
}
