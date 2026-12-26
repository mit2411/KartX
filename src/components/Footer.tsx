import { useState, type FormEvent } from 'react';
import { ArrowRight, Database, Mail, MapPin, Moon, ShoppingBag, Sun, UserCheck } from 'lucide-react';
import { useApp } from '../lib/context.tsx';
import { PWAInstallButton } from '../lib/pwa.tsx';
import type { CurrencyCode } from '../types.ts';

interface FooterProps {
  currency: CurrencyCode;
  darkMode: boolean;
  isAdmin: boolean;
  onToggleCurrency: () => void;
  onToggleDarkMode: () => void;
  onNavigate: (path: string) => void;
}

export function Footer({
  currency,
  darkMode,
  isAdmin,
  onToggleCurrency,
  onToggleDarkMode,
  onNavigate,
}: FooterProps) {
  const { showToast, adminToken } = useApp();
  const [newsletterEmail, setNewsletterEmail] = useState('');

  const handleNewsletter = (e: FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    showToast(`Subscribed ${newsletterEmail.trim()} for Kartx drops and offers.`, 'success');
    setNewsletterEmail('');
  };

  const openDatabaseConsole = () => {
    onNavigate('/database');
  };

  return (
    <>
      <footer className="border-t border-[#E5E7EB]/80 dark:border-[#334155]/80 bg-white/90 dark:bg-[#0F172A]/88 backdrop-blur-md mt-20 transition-colors duration-300">
        {/* Newsletter band */}
        <div className="border-b border-[#E5E7EB] dark:border-[#334155] bg-gradient-to-r from-[#1E3A8A]/[0.04] via-transparent to-[#F97316]/[0.05] dark:from-[#1E3A8A]/20 dark:to-[#F97316]/10">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-1">
              <p className="font-display text-lg font-bold tracking-tight text-[#1F2937] dark:text-[#F1F5F9]">
                Get early access to Kartx flash drops
              </p>
              <p className="text-sm text-[#6B7280] dark:text-[#94A3B8]">
                Weekly offers, new launches, and exclusive coupon codes straight to your inbox.
              </p>
            </div>
            <form onSubmit={handleNewsletter} className="flex w-full md:w-auto max-w-md gap-2">
              <div className="relative flex-1 min-w-0">
                <Mail className="w-4 h-4 text-[#6B7280] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder="Enter your email address"
                  className="kartx-input w-full pl-9 pr-3 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                className="kartx-btn-accent px-5 py-2.5 text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <span>Subscribe</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>

        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-8 pb-10 border-b border-[#E5E7EB] dark:border-[#334155]">
            <div className="col-span-2 md:col-span-1 space-y-3">
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="inline-flex items-center gap-2 font-display text-2xl font-extrabold tracking-tight text-[#1E3A8A] dark:text-white cursor-pointer"
              >
                <span className="w-8 h-8 rounded-[9px] bg-gradient-to-br from-[#F97316] to-amber-500 flex items-center justify-center shadow-sm shadow-orange-500/25">
                  <ShoppingBag className="w-4 h-4 text-white" />
                </span>
                <span>
                  Kart<span className="text-[#F97316]">x</span>
                </span>
              </button>
              <p className="text-sm text-[#6B7280] dark:text-[#94A3B8] leading-relaxed">
                Shop Smart. Live Better. Curated everyday essentials with live order tracking and
                verified checkout.
              </p>
              <div className="pt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleDarkMode}
                  aria-label="Toggle color theme"
                  className="kartx-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
                >
                  {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-[#1E3A8A]" />}
                  <span>{darkMode ? 'Light' : 'Dark'}</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleCurrency}
                  className="kartx-btn-secondary px-3 py-1.5 text-xs font-mono font-semibold"
                >
                  {currency === 'INR' ? 'INR ₹' : 'USD $'}
                </button>
                <PWAInstallButton />
              </div>
            </div>

            <div className="space-y-3 text-sm">
              <p className="font-display font-bold text-[#1F2937] dark:text-[#F1F5F9]">Store</p>
              <ul className="space-y-2.5 text-[#6B7280] dark:text-[#94A3B8]">
                <li><button type="button" onClick={() => onNavigate('/shop')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">All Products</button></li>
                <li><button type="button" onClick={() => onNavigate('/coupons')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">Coupons &amp; Offers</button></li>
                <li><button type="button" onClick={() => onNavigate('/compare')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">Compare Products</button></li>
                <li><button type="button" onClick={() => onNavigate('/reviews')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">Customer Reviews</button></li>
                <li><button type="button" onClick={() => onNavigate('/search')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">Search</button></li>
              </ul>
            </div>

            <div className="space-y-3 text-sm">
              <p className="font-display font-bold text-[#1F2937] dark:text-[#F1F5F9]">Account</p>
              <ul className="space-y-2.5 text-[#6B7280] dark:text-[#94A3B8]">
                <li><button type="button" onClick={() => onNavigate('/profile')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">Profile &amp; Rewards</button></li>
                <li><button type="button" onClick={() => onNavigate('/orders')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">My Orders</button></li>
                <li><button type="button" onClick={() => onNavigate('/wishlist')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">Wishlist</button></li>
                <li><button type="button" onClick={() => onNavigate('/addresses')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">Saved Addresses</button></li>
                <li><button type="button" onClick={() => onNavigate('/notifications')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">Notifications</button></li>
                {(isAdmin && adminToken) && (
                  <li><button type="button" onClick={() => onNavigate('/admin')} className="text-[#F97316] font-semibold hover:underline cursor-pointer">Database Portal</button></li>
                )}
              </ul>
            </div>

            <div className="space-y-3 text-sm">
              <p className="font-display font-bold text-[#1F2937] dark:text-[#F1F5F9]">Company</p>
              <ul className="space-y-2.5 text-[#6B7280] dark:text-[#94A3B8]">
                <li><button type="button" onClick={() => onNavigate('/resell')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">Resell &amp; Earn</button></li>
                <li><button type="button" onClick={() => onNavigate('/branches')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">Store Branches</button></li>
                <li><button type="button" onClick={() => onNavigate('/about')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">About Us</button></li>
                <li><button type="button" onClick={() => onNavigate('/help-center')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">Help Center</button></li>
                <li><button type="button" onClick={() => onNavigate('/contact')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">Contact Us</button></li>
                <li><button type="button" onClick={() => onNavigate('/faq')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">FAQ</button></li>
              </ul>
            </div>

            <div className="space-y-3 text-sm">
              <p className="font-display font-bold text-[#1F2937] dark:text-[#F1F5F9]">Legal</p>
              <ul className="space-y-2.5 text-[#6B7280] dark:text-[#94A3B8]">
                <li><button type="button" onClick={() => onNavigate('/privacy-policy')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">Privacy Policy</button></li>
                <li><button type="button" onClick={() => onNavigate('/terms')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">Terms &amp; Conditions</button></li>
                <li><button type="button" onClick={() => onNavigate('/shipping-policy')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">Shipping Policy</button></li>
                <li><button type="button" onClick={() => onNavigate('/refund-policy')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">Return &amp; Refund</button></li>
                <li><button type="button" onClick={() => onNavigate('/cookie-policy')} className="hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer">Cookie Policy</button></li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#6B7280] dark:text-[#94A3B8]">
            <div className="space-y-1">
              <p>© 2026 Kartx. All rights reserved.</p>
              <p>Payments in INR verified via Razorpay HMAC-SHA256.</p>
            </div>
            <div className="flex items-center gap-2" aria-label="Social media">
              <a
                href="https://instagram.com"
                target="_blank"
                rel="noreferrer"
                aria-label="Kartx on Instagram"
                className="w-9 h-9 rounded-[10px] border border-[#E5E7EB] dark:border-[#334155] flex items-center justify-center text-[#6B7280] dark:text-[#94A3B8] hover:text-white hover:bg-gradient-to-tr hover:from-[#F97316] hover:to-pink-600 hover:border-transparent transition-all duration-200"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                  <circle cx="12" cy="12" r="4" />
                  <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                </svg>
              </a>
              <a
                href="https://x.com"
                target="_blank"
                rel="noreferrer"
                aria-label="Kartx on X"
                className="w-9 h-9 rounded-[10px] border border-[#E5E7EB] dark:border-[#334155] flex items-center justify-center text-[#6B7280] dark:text-[#94A3B8] hover:text-white hover:bg-slate-900 dark:hover:bg-slate-700 hover:border-transparent transition-all duration-200"
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </a>
              <a
                href="https://youtube.com"
                target="_blank"
                rel="noreferrer"
                aria-label="Kartx on YouTube"
                className="w-9 h-9 rounded-[10px] border border-[#E5E7EB] dark:border-[#334155] flex items-center justify-center text-[#6B7280] dark:text-[#94A3B8] hover:text-white hover:bg-red-600 hover:border-transparent transition-all duration-200"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17" />
                  <path d="m10 15 5-3-5-3z" />
                </svg>
              </a>
              <a
                href="https://facebook.com"
                target="_blank"
                rel="noreferrer"
                aria-label="Kartx on Facebook"
                className="w-9 h-9 rounded-[10px] border border-[#E5E7EB] dark:border-[#334155] flex items-center justify-center text-[#6B7280] dark:text-[#94A3B8] hover:text-white hover:bg-[#1E3A8A] hover:border-transparent transition-all duration-200"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
                </svg>
              </a>
            </div>
          </div>

          {/* Bottom utility links */}
          <div className="pt-4 mt-4 border-t border-[#E5E7EB]/60 dark:border-[#334155]/60 flex flex-wrap items-center justify-start gap-2.5">
            <button
              type="button"
              onClick={openDatabaseConsole}
              aria-label="Open Supabase Database Console"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[10px] border border-[#E5E7EB] dark:border-[#334155] text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8] hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] hover:border-[#1E3A8A]/40 dark:hover:border-[#0EA5E9]/40 bg-white/70 dark:bg-slate-900/60 transition-all cursor-pointer whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
              <span>Supabase Database</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/portal')}
              aria-label="Open Firebase User Portal"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[10px] border border-[#E5E7EB] dark:border-[#334155] text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8] hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] hover:border-[#1E3A8A]/40 dark:hover:border-[#0EA5E9]/40 bg-white/70 dark:bg-slate-900/60 transition-all cursor-pointer whitespace-nowrap"
            >
              <UserCheck className="w-3.5 h-3.5 text-indigo-600 dark:text-sky-400 shrink-0" />
              <span>Firebase User Portal</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/branches')}
              aria-label="View 14 Store Branches across India"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[10px] border border-[#E5E7EB] dark:border-[#334155] text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8] hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] hover:border-[#1E3A8A]/40 dark:hover:border-[#0EA5E9]/40 bg-white/70 dark:bg-slate-900/60 transition-all cursor-pointer whitespace-nowrap"
            >
              <MapPin className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
              <span>14 Store Branches</span>
            </button>
          </div>
        </div>
      </footer>
    </>
  );
}
