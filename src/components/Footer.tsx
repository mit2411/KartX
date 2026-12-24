import { useState, type FormEvent } from 'react';
import { Lock, Menu, Moon, Sun, X } from 'lucide-react';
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openDeveloperPrompt = async () => {
    if (isAdmin || adminToken) {
      onNavigate('/admin');
      return;
    }
    setError(null);
    setPassword('');
    try {
      const res = await fetch('/api/admin/status');
      const data = await res.json();
      setMode(data.envConfigured || data.claimed ? 'unlock' : 'claim');
    } catch {
      setMode('unlock');
    }
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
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
        setError(data.error ?? 'Access denied.');
        return;
      }
      setAdminToken(data.adminToken);
      setModalOpen(false);
      setPassword('');
      showToast(
        mode === 'claim'
          ? 'Developer passcode set and admin console unlocked.'
          : 'Developer access granted.',
        'success',
      );
      onNavigate('/admin');
    } catch {
      setError('Unable to reach server.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <footer className="border-t border-gray-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] mt-20 transition-colors">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 pb-10 border-b border-gray-200 dark:border-slate-800">
            <div className="col-span-2 md:col-span-1 space-y-3">
              <p className="font-display text-xl font-extrabold tracking-tight text-[#1E3A8A] dark:text-white">
                Kartx
              </p>
              <p className="text-sm text-gray-600 dark:text-slate-400">
                Shop Smart. Live Better. Curated everyday essentials with live order tracking and
                verified checkout.
              </p>
              <div className="pt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleDarkMode}
                  aria-label="Toggle color theme"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-gray-300 dark:border-slate-700 rounded-lg text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  <span>{darkMode ? 'Light' : 'Dark'}</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleCurrency}
                  className="px-3 py-1.5 text-xs font-mono font-medium border border-gray-300 dark:border-slate-700 rounded-lg text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {currency === 'INR' ? 'INR ₹' : 'USD $'}
                </button>
                <PWAInstallButton />
              </div>
            </div>

            <div className="space-y-2.5 text-sm">
              <p className="font-display font-semibold text-[#1F2937] dark:text-white">Store</p>
              <ul className="space-y-2 text-gray-600 dark:text-slate-400">
                <li><button type="button" onClick={() => onNavigate('/shop')} className="hover:text-[#1E3A8A] dark:hover:text-blue-400 cursor-pointer">All Products</button></li>
                <li><button type="button" onClick={() => onNavigate('/coupons')} className="hover:text-[#1E3A8A] dark:hover:text-blue-400 cursor-pointer">Coupons &amp; Offers</button></li>
                <li><button type="button" onClick={() => onNavigate('/compare')} className="hover:text-[#1E3A8A] dark:hover:text-blue-400 cursor-pointer">Compare Products</button></li>
                <li><button type="button" onClick={() => onNavigate('/reviews')} className="hover:text-[#1E3A8A] dark:hover:text-blue-400 cursor-pointer">Customer Reviews</button></li>
                <li><button type="button" onClick={() => onNavigate('/search')} className="hover:text-[#1E3A8A] dark:hover:text-blue-400 cursor-pointer">Search</button></li>
              </ul>
            </div>

            <div className="space-y-2.5 text-sm">
              <p className="font-display font-semibold text-[#1F2937] dark:text-white">Account</p>
              <ul className="space-y-2 text-gray-600 dark:text-slate-400">
                <li><button type="button" onClick={() => onNavigate('/profile')} className="hover:text-[#1E3A8A] dark:hover:text-blue-400 cursor-pointer">Profile &amp; Rewards</button></li>
                <li><button type="button" onClick={() => onNavigate('/orders')} className="hover:text-[#1E3A8A] dark:hover:text-blue-400 cursor-pointer">My Orders</button></li>
                <li><button type="button" onClick={() => onNavigate('/wishlist')} className="hover:text-[#1E3A8A] dark:hover:text-blue-400 cursor-pointer">Wishlist</button></li>
                <li><button type="button" onClick={() => onNavigate('/addresses')} className="hover:text-[#1E3A8A] dark:hover:text-blue-400 cursor-pointer">Saved Addresses</button></li>
                <li><button type="button" onClick={() => onNavigate('/notifications')} className="hover:text-[#1E3A8A] dark:hover:text-blue-400 cursor-pointer">Notifications</button></li>
                {isAdmin && (
                  <li><button type="button" onClick={() => onNavigate('/admin')} className="text-[#F97316] font-medium hover:underline cursor-pointer">Admin Dashboard</button></li>
                )}
              </ul>
            </div>

            <div className="space-y-2.5 text-sm">
              <p className="font-display font-semibold text-[#1F2937] dark:text-white">Company</p>
              <ul className="space-y-2 text-gray-600 dark:text-slate-400">
                <li><button type="button" onClick={() => onNavigate('/about')} className="hover:text-[#1E3A8A] dark:hover:text-blue-400 cursor-pointer">About Us</button></li>
                <li><button type="button" onClick={() => onNavigate('/help-center')} className="hover:text-[#1E3A8A] dark:hover:text-blue-400 cursor-pointer">Help Center</button></li>
                <li><button type="button" onClick={() => onNavigate('/contact')} className="hover:text-[#1E3A8A] dark:hover:text-blue-400 cursor-pointer">Contact Us</button></li>
                <li><button type="button" onClick={() => onNavigate('/faq')} className="hover:text-[#1E3A8A] dark:hover:text-blue-400 cursor-pointer">FAQ</button></li>
                <li><button type="button" onClick={() => onNavigate('/privacy')} className="hover:text-[#1E3A8A] dark:hover:text-blue-400 cursor-pointer">Privacy Policy</button></li>
                <li><button type="button" onClick={() => onNavigate('/terms')} className="hover:text-[#1E3A8A] dark:hover:text-blue-400 cursor-pointer">Terms &amp; Conditions</button></li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-gray-500 dark:text-slate-400">
            <span>© 2026 Kartx. All rights reserved.</span>
            <span>Payments in INR verified via Razorpay HMAC-SHA256.</span>
          </div>

          {/* Subtle Developer Access trigger */}
          <div className="pt-4 mt-4 border-t border-gray-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-gray-400 dark:text-slate-500">
            <span>Developer Access</span>
            <button
              type="button"
              onClick={openDeveloperPrompt}
              aria-label="Open Developer Access Admin Console"
              title="Developer Access"
              className="p-1.5 rounded-md text-gray-400 hover:text-[#1E3A8A] dark:hover:text-blue-400 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </footer>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#1E3A8A] dark:text-blue-400" />
                <h2 className="font-display text-base font-bold text-[#1F2937] dark:text-white">
                  {mode === 'claim' ? 'Set Developer Passcode' : 'Developer Access'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-gray-600 dark:text-slate-400 leading-relaxed">
              {mode === 'claim'
                ? 'No ADMIN_PASSWORD env var is set yet. Create a one-time passcode (min 6 chars) to unlock /admin in this session.'
                : 'Enter the server-configured developer password to open the Kartx admin console.'}
            </p>
            {error && (
              <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}
            <form onSubmit={handleSubmit} className="space-y-3">
              <input
                type="password"
                required
                minLength={mode === 'claim' ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'claim' ? 'Choose passcode (min 6 chars)' : 'Enter ADMIN_PASSWORD'}
                className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                autoFocus
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
              >
                {busy ? 'Verifying...' : mode === 'claim' ? 'Set Passcode & Open Admin' : 'Unlock Admin Console'}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
