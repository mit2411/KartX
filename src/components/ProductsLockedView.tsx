import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  FileText,
  HelpCircle,
  Info,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import { useApp } from '../lib/context.tsx';
import { authFetch, signInWithApple, signInWithGoogle } from '../lib/firebase.ts';
import { formatAuthError } from '../lib/format.ts';
import type { UserProfile } from '../types.ts';

export function ProductsLockedView() {
  const { navigate, setProfile, refreshCart, showToast, guestMode, continueAsGuest } = useApp();
  const [busyProvider, setBusyProvider] = useState<'google' | 'apple' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const syncUser = async (extras: {
    displayName?: string;
    email?: string;
    avatarUrl?: string;
  }) => {
    const res = await authFetch('/api/auth/sync', {
      method: 'POST',
      body: JSON.stringify(extras),
    });
    if (res.ok) {
      const data = await res.json();
      setProfile(data.user as UserProfile);
    }
    await refreshCart();
  };

  const handleGoogle = async () => {
    setError(null);
    setBusyProvider('google');
    try {
      const cred = await signInWithGoogle();
      await syncUser({
        displayName: cred.user.displayName ?? undefined,
        email: cred.user.email ?? undefined,
        avatarUrl: cred.user.photoURL ?? undefined,
      });
      showToast('Signed in with Google!', 'success');
      navigate('/');
    } catch (err) {
      const msg = formatAuthError(err, 'google');
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setBusyProvider(null);
    }
  };

  const handleApple = async () => {
    setError(null);
    setBusyProvider('apple');
    try {
      const cred = await signInWithApple();
      await syncUser({
        displayName: cred.user.displayName ?? undefined,
        email: cred.user.email ?? undefined,
        avatarUrl: cred.user.photoURL ?? undefined,
      });
      showToast('Signed in with Apple!', 'success');
      navigate('/');
    } catch (err) {
      const msg = formatAuthError(err, 'apple');
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setBusyProvider(null);
    }
  };

  const infoLinks = [
    { label: 'About Kartx', path: '/about', icon: Info },
    { label: 'FAQ', path: '/faq', icon: HelpCircle },
    { label: 'Contact Us', path: '/contact', icon: Phone },
    { label: 'Policies', path: '/privacy-policy', icon: FileText },
  ];

  return (
    <div className="max-w-[780px] mx-auto px-4 sm:px-6 py-14 sm:py-20">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="kartx-card p-8 sm:p-12 text-center space-y-6 shadow-[0_12px_40px_rgba(15,23,42,0.09)]"
      >
        <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-[#1E3A8A] to-indigo-700 text-white flex items-center justify-center shadow-lg shadow-blue-900/25">
          <Lock className="w-7 h-7 text-[#F97316]" />
        </div>

        <div className="space-y-2.5 max-w-lg mx-auto">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1E3A8A]/10 dark:bg-blue-500/15 text-[#1E3A8A] dark:text-[#0EA5E9] text-xs font-semibold">
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Members-Only Catalog</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1F2937] dark:text-[#F1F5F9]">
            Login to explore products
          </h1>
          <p className="text-sm sm:text-base text-[#6B7280] dark:text-[#94A3B8] leading-relaxed">
            Sign in to unlock our full curated catalog, exclusive daily deals, live pricing, wishlist, and real-time order tracking.
          </p>
        </div>

        {error && (
          <div className="max-w-md mx-auto px-4 py-3 rounded-[10px] bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs font-medium text-[#DC2626] dark:text-red-400">
            {error}
          </div>
        )}

        <div className="max-w-md mx-auto space-y-3 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={busyProvider !== null}
              onClick={handleGoogle}
              className="kartx-btn-secondary w-full flex items-center justify-center gap-2.5 py-3 px-4 text-sm font-semibold disabled:opacity-60"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              <span>{busyProvider === 'google' ? 'Opening...' : 'Google Sign-In'}</span>
            </button>

            <motion.button
              type="button"
              disabled={busyProvider !== null}
              onClick={handleApple}
              whileHover={{ scale: 1.015 }}
              whileTap={{ scale: 0.985 }}
              className="w-full flex items-center justify-center gap-2.5 py-3 px-4 rounded-[10px] text-sm font-semibold bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-slate-100 border border-neutral-900 dark:border-white/80 shadow-[0_4px_14px_rgba(15,23,42,0.18)] transition-colors cursor-pointer disabled:opacity-60"
            >
              <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
              </svg>
              <span>{busyProvider === 'apple' ? 'Opening...' : 'Sign in with Apple'}</span>
            </motion.button>
          </div>

          <button
            type="button"
            onClick={() => navigate('/login')}
            className="kartx-btn-primary w-full py-3 px-4 text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <Mail className="w-4 h-4" />
            <span>Continue with Email / Sign Up</span>
          </button>

          {!guestMode && (
            <button
              type="button"
              onClick={continueAsGuest}
              className="w-full py-2.5 px-4 text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8] hover:text-[#1E3A8A] dark:hover:text-[#0EA5E9] transition-colors cursor-pointer"
            >
              Continue as Guest (About, FAQ, Contact &amp; Policies only)
            </button>
          )}
        </div>

        <div className="pt-6 border-t border-[#E5E7EB] dark:border-[#334155] space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#94A3B8] inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" />
            <span>Public guest pages available without login</span>
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {infoLinks.map(({ label, path, icon: Icon }) => (
              <button
                key={path}
                type="button"
                onClick={() => navigate(path)}
                className="kartx-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
              >
                <Icon className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-[#0EA5E9]" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
