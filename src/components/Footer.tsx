import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Database, Lock, Mail, Menu, Moon, Sun, X } from 'lucide-react';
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
  const { setAdminToken, showToast, adminToken } = useApp();
  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState<'unlock' | 'claim'>('unlock');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockSeconds, setLockSeconds] = useState(0);
  const [newsletterEmail, setNewsletterEmail] = useState('');

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const t = window.setInterval(() => {
      setLockSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [lockSeconds]);

  const handleNewsletter = (e: FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    showToast(`Subscribed ${newsletterEmail.trim()} for Kartx drops and offers.`, 'success');
    setNewsletterEmail('');
  };

  const openDeveloperPrompt = async () => {
    if (isAdmin || adminToken) {
      onNavigate('/admin');
      return;
    }
    setError(null);
    setPassword('');
    setConfirmPassword('');
    try {
      const res = await fetch('/api/admin/status');
      const data = await res.json();
      setMode(data.envConfigured || data.claimed || data.hasCustomPassword ? 'unlock' : 'claim');
    } catch {
      setMode('unlock');
    }
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (lockSeconds > 0) return;
    setError(null);
    if (mode === 'claim' && password !== confirmPassword) {
      const msg = 'Passwords do not match.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    setBusy(true);
    try {
      const endpoint = mode === 'claim' ? '/api/admin/claim' : '/api/admin/unlock';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.needsSetup) {
          setMode('claim');
          setError('No password set yet. Choose your custom database password below.');
          return;
        }
        const msg = data.error ?? 'Access denied.';
        setError(msg);
        showToast(msg, 'error');
        if (res.status === 429 && typeof data.retryAfterSec === 'number') {
          setLockSeconds(data.retryAfterSec);
        }
        return;
      }
      setAdminToken(data.adminToken);
      setLockSeconds(0);
      setModalOpen(false);
      setPassword('');
      setConfirmPassword('');
      showToast(
        mode === 'claim'
          ? 'Custom database password saved and portal unlocked!'
          : 'Private database portal unlocked.',
        'success',
      );
      onNavigate('/admin');
    } catch {
      const msg = 'Unable to reach server.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setBusy(false);
    }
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
                className="font-display text-2xl font-extrabold tracking-tight text-[#1E3A8A] dark:text-white cursor-pointer"
              >
                Kart<span className="text-[#F97316]">x</span>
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
                {isAdmin && (
                  <li><button type="button" onClick={() => onNavigate('/admin')} className="text-[#F97316] font-semibold hover:underline cursor-pointer">Admin Dashboard</button></li>
                )}
              </ul>
            </div>

            <div className="space-y-3 text-sm">
              <p className="font-display font-bold text-[#1F2937] dark:text-[#F1F5F9]">Company</p>
              <ul className="space-y-2.5 text-[#6B7280] dark:text-[#94A3B8]">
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

          {/* Database Portal button on the left side */}
          <div className="pt-4 mt-4 border-t border-[#E5E7EB]/60 dark:border-[#334155]/60 flex items-center justify-start gap-2">
            <button
              type="button"
              onClick={openDeveloperPrompt}
              aria-label="Open Database Portal"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[10px] border border-[#E5E7EB] dark:border-[#334155] text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8] hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] hover:border-[#1E3A8A]/40 dark:hover:border-[#0EA5E9]/40 bg-white/70 dark:bg-slate-900/60 transition-all cursor-pointer"
            >
              <Database className="w-3.5 h-3.5" />
              <span>Database</span>
            </button>
            <button
              type="button"
              onClick={openDeveloperPrompt}
              aria-label="Open private portal"
              className="p-1.5 rounded-md opacity-30 hover:opacity-80 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-opacity cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </footer>

      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm kartx-card p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-[10px] bg-gradient-to-br from-[#1E3A8A] to-indigo-600 text-white flex items-center justify-center">
                    {mode === 'claim' ? <Database className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                  </div>
                  <h2 className="font-display text-base font-bold text-[#1F2937] dark:text-[#F1F5F9]">
                    {mode === 'claim' ? 'Set Your Database Password' : 'Database Portal Access'}
                  </h2>
                </div>
                <motion.button
                  whileHover={{ rotate: 90 }}
                  transition={{ duration: 0.18 }}
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#1F2937] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </motion.button>
              </div>
              <p className="text-xs text-[#6B7280] dark:text-[#94A3B8] leading-relaxed">
                {mode === 'claim'
                  ? 'Set your own custom password (min 6 characters). It will be encrypted on the server and required every time you open your database.'
                  : 'Enter your database password to view and manage all Kartx tables and records. You can change your password anytime inside the portal.'}
              </p>
              {error && (
                <div className="px-3 py-2 rounded-[10px] bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-[#DC2626] dark:text-red-400 font-medium">
                  {error}
                </div>
              )}
              <form onSubmit={handleSubmit} className="space-y-3">
                <input
                  type="password"
                  required
                  disabled={lockSeconds > 0 || busy}
                  minLength={mode === 'claim' ? 6 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    lockSeconds > 0
                      ? `Locked for ${lockSeconds}s...`
                      : mode === 'claim'
                        ? 'Create password (min 6 chars)'
                        : 'Enter database password'
                  }
                  className="kartx-input w-full px-3.5 py-2.5 text-sm disabled:opacity-60"
                  autoFocus
                />
                {mode === 'claim' && (
                  <input
                    type="password"
                    required
                    disabled={busy}
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm password"
                    className="kartx-input w-full px-3.5 py-2.5 text-sm disabled:opacity-60"
                  />
                )}
                <button
                  type="submit"
                  disabled={busy || lockSeconds > 0}
                  className="kartx-btn-primary w-full py-2.5 text-sm font-semibold disabled:opacity-60"
                >
                  {lockSeconds > 0
                    ? `Locked (${lockSeconds}s)`
                    : busy
                      ? 'Verifying...'
                      : mode === 'claim'
                        ? 'Save Password & Open Database'
                        : 'Unlock Database Portal'}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
