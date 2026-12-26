import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { Award, Camera, CheckCircle2, Copy, Database, LogOut, Mail, Shield, ShoppingBag, Trash2, Truck, Upload } from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { compressAvatarFile } from '../lib/avatar.ts';
import { useApp } from '../lib/context.tsx';
import {
  authFetch,
  logOut,
  resetPassword,
  signInWithApple,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../lib/firebase.ts';
import { formatAuthError, formatShortDate } from '../lib/format.ts';
import type { UserProfile } from '../types.ts';

export function LoginPage({ isLanding = false }: { isLanding?: boolean }) {
  const { firebaseUser, navigate, setProfile, refreshCart, showToast, continueAsGuest } = useApp();
  const [busyProvider, setBusyProvider] = useState<'google' | 'apple' | 'email' | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Extra signup fields — ALL saved to database (phone is optional contact info only)
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneExtra, setPhoneExtra] = useState('');
  const [addressExtra, setAddressExtra] = useState('');
  const [referralExtra, setReferralExtra] = useState('');
  const [signupAvatar, setSignupAvatar] = useState<string>('');
  const [avatarBusy, setAvatarBusy] = useState(false);
  const signupFileRef = useRef<HTMLInputElement | null>(null);

  const handleSignupPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setAvatarBusy(true);
    try {
      const compressed = await compressAvatarFile(file);
      setSignupAvatar(compressed);
      showToast('Profile photo ready!', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not load photo.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setAvatarBusy(false);
      e.target.value = '';
    }
  };

  useEffect(() => {
    if (firebaseUser) navigate('/profile');
  }, [firebaseUser, navigate]);

  const busy = busyProvider !== null;

  const syncAllUserDetails = async (extras: {
    displayName?: string;
    phone?: string;
    email?: string;
    address?: string;
    avatarUrl?: string;
    referredByCode?: string;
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
      await syncAllUserDetails({
        displayName: cred.user.displayName ?? undefined,
        email: cred.user.email ?? undefined,
        avatarUrl: cred.user.photoURL ?? undefined,
        referredByCode: referralExtra.trim() || undefined,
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
      await syncAllUserDetails({
        displayName: cred.user.displayName ?? undefined,
        email: cred.user.email ?? undefined,
        avatarUrl: cred.user.photoURL ?? undefined,
        referredByCode: referralExtra.trim() || undefined,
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

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusyProvider('email');
    try {
      if (isSignUp) {
        const cred = await signUpWithEmail(email.trim(), password, fullName.trim());
        await syncAllUserDetails({
          displayName: fullName.trim(),
          email: cred.user.email ?? email.trim(),
          phone: phoneExtra.trim() || undefined,
          address: addressExtra.trim() || undefined,
          avatarUrl: signupAvatar || undefined,
          referredByCode: referralExtra.trim() || undefined,
        });
        showToast('Account created & saved with profile photo!', 'success');
      } else {
        const cred = await signInWithEmail(email.trim(), password);
        await syncAllUserDetails({
          email: cred.user.email ?? email.trim(),
          displayName: cred.user.displayName ?? undefined,
          avatarUrl: cred.user.photoURL ?? undefined,
        });
        showToast('Welcome back to Kartx!', 'success');
      }
      navigate('/');
    } catch (err) {
      const msg = formatAuthError(err, 'email');
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setBusyProvider(null);
    }
  };

  return (
    <div
      className={
        isLanding
          ? 'min-h-screen flex items-center justify-center px-4 py-8 sm:py-12 bg-transparent transition-colors duration-300'
          : 'max-w-[1040px] mx-auto px-4 sm:px-6 py-8 sm:py-12'
      }
    >
      <div className="w-full max-w-[1000px]">
        {!isLanding && (
          <Breadcrumbs items={[{ label: isSignUp ? 'Create Account' : 'Sign In' }]} onNavigate={navigate} />
        )}

        <div className="kartx-card overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-[0_12px_40px_rgba(15,23,42,0.1)]">
          {/* Left Brand Showcase */}
          <div className="relative lg:col-span-5 bg-gradient-to-br from-[#0F172A] via-[#1E3A8A] to-indigo-800 text-white p-8 sm:p-10 flex flex-col justify-between overflow-hidden">
            {/* Decorative ambient blobs */}
            <motion.div
              animate={{ x: [0, 18, 0], y: [0, -14, 0] }}
              transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute -top-20 -right-16 w-64 h-64 rounded-full bg-[#F97316]/25 blur-3xl"
            />
            <motion.div
              animate={{ x: [0, -14, 0], y: [0, 16, 0] }}
              transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-[#0EA5E9]/25 blur-3xl"
            />

            <div className="relative space-y-6">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F97316] to-amber-500 flex items-center justify-center shadow-lg shadow-orange-500/30">
                  <ShoppingBag className="w-5 h-5 text-white" />
                </span>
                <div>
                  <p className="font-display text-2xl font-extrabold tracking-tight leading-none">
                    Kart<span className="text-[#F97316]">x</span>
                  </p>
                  <p className="text-[11px] font-medium text-blue-200 tracking-wide mt-0.5">
                    Shop Smart. Live Better.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 pt-2">
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                  Everything you love, delivered smarter.
                </h2>
                <p className="text-sm text-blue-100/85 leading-relaxed">
                  Curated electronics, fashion, home essentials, and more with live courier tracking and verified checkout.
                </p>
              </div>
            </div>

            <div className="relative mt-8 space-y-3.5 text-sm">
              {[
                { icon: Shield, title: 'Verified Checkout', desc: 'Protected INR payments via Razorpay' },
                { icon: Truck, title: 'Live Courier Map', desc: 'Track your order route in real time' },
                { icon: CheckCircle2, title: 'Rewards & Coupons', desc: 'Sync bag, wishlist & savings anywhere' },
              ].map(({ icon: Icon, title, desc }) => (
                <div key={title} className="flex items-start gap-3">
                  <span className="w-8 h-8 rounded-[10px] bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-[#F97316]" />
                  </span>
                  <div>
                    <p className="font-semibold text-white text-xs sm:text-sm leading-tight">{title}</p>
                    <p className="text-xs text-blue-200/80 mt-0.5">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Form Card */}
          <div className="lg:col-span-7 p-6 sm:p-10 space-y-6 bg-white dark:bg-[#1E293B]">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1F2937] dark:text-[#F1F5F9]">
                {isSignUp ? 'Create your account' : isLanding ? 'Welcome to Kartx' : 'Sign in to Kartx'}
              </h1>
              <p className="mt-1.5 text-sm text-[#6B7280] dark:text-[#94A3B8]">
                {isLanding
                  ? 'Sign in to unlock bag, checkout, wishlist, rewards, and live tracking — or browse freely as a guest.'
                  : 'All account details are saved securely so your bag, wishlist, rewards, and orders sync everywhere.'}
              </p>
            </div>

            {error && (
              <div className="px-4 py-3 rounded-[10px] bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs font-medium text-[#DC2626] dark:text-red-400">
                {error}
              </div>
            )}

            {/* Social Sign-In Options: Google + Apple */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={busy}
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
                disabled={busy}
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

            <div className="relative flex items-center py-0.5">
              <div className="flex-grow border-t border-[#E5E7EB] dark:border-[#334155]" />
              <span className="shrink mx-3 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#94A3B8]">
                Or continue with email
              </span>
              <div className="flex-grow border-t border-[#E5E7EB] dark:border-[#334155]" />
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-3">
              {isSignUp && (
                <>
                  {/* Profile Photo Upload Picker */}
                  <div className="flex items-center gap-4 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-[#E5E7EB] dark:border-[#334155]">
                    <div className="relative shrink-0">
                      {signupAvatar ? (
                        <img
                          src={signupAvatar}
                          alt="Profile preview"
                          className="w-16 h-16 rounded-full object-cover ring-2 ring-[#F97316]"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#1E3A8A] to-indigo-600 text-white flex items-center justify-center font-display text-xl font-bold">
                          {(fullName.trim() || email.trim() || 'K').charAt(0).toUpperCase()}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => signupFileRef.current?.click()}
                        disabled={avatarBusy}
                        aria-label="Upload profile photo"
                        className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#F97316] hover:bg-orange-600 text-white flex items-center justify-center shadow-md cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-xs font-bold text-[#1F2937] dark:text-[#F1F5F9]">
                        Profile Photo (Optional)
                      </p>
                      <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                        JPG, PNG, or WebP · Auto-compressed for fast sync
                      </p>
                      <div className="flex items-center gap-2">
                        <input
                          ref={signupFileRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleSignupPhoto}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => signupFileRef.current?.click()}
                          disabled={avatarBusy}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-semibold bg-[#1E3A8A] text-white hover:bg-[#1E40AF] cursor-pointer disabled:opacity-60"
                        >
                          <Upload className="w-3 h-3" />
                          <span>{avatarBusy ? 'Processing...' : signupAvatar ? 'Change Photo' : 'Upload Photo'}</span>
                        </button>
                        {signupAvatar && (
                          <button
                            type="button"
                            onClick={() => setSignupAvatar('')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full Name"
                    className="kartx-input w-full px-3.5 py-2.5 text-sm"
                  />
                  <input
                    type="tel"
                    value={phoneExtra}
                    onChange={(e) => setPhoneExtra(e.target.value)}
                    placeholder="Phone Number (optional contact)"
                    className="kartx-input w-full px-3.5 py-2.5 text-sm"
                  />
                  <input
                    type="text"
                    value={addressExtra}
                    onChange={(e) => setAddressExtra(e.target.value)}
                    placeholder="Address (City / Street, optional)"
                    className="kartx-input w-full px-3.5 py-2.5 text-sm"
                  />
                  <input
                    type="text"
                    value={referralExtra}
                    onChange={(e) => setReferralExtra(e.target.value.toUpperCase())}
                    placeholder="Referral Code (optional)"
                    className="kartx-input w-full px-3.5 py-2.5 text-sm font-mono uppercase"
                  />
                </>
              )}
              <div className="relative">
                <Mail className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="kartx-input w-full pl-10 pr-3.5 py-2.5 text-sm"
                />
              </div>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 6 characters)"
                className="kartx-input w-full px-3.5 py-2.5 text-sm"
              />
              {!isSignUp && (
                <input
                  type="text"
                  value={referralExtra}
                  onChange={(e) => setReferralExtra(e.target.value.toUpperCase())}
                  placeholder="Referral code (optional, KRT-XXXX-XXXX)"
                  className="kartx-input w-full px-3.5 py-2 text-xs font-mono uppercase"
                />
              )}
              <button
                type="submit"
                disabled={busy}
                className="kartx-btn-primary w-full py-3 text-sm font-semibold disabled:opacity-60"
              >
                {busyProvider === 'email' ? 'Please wait...' : isSignUp ? 'Create Account' : 'Sign In'}
              </button>
              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsSignUp((v) => !v);
                    setError(null);
                  }}
                  className="text-[#1E3A8A] dark:text-[#0EA5E9] font-semibold hover:underline cursor-pointer"
                >
                  {isSignUp ? 'Already have an account? Sign in' : 'Create new account'}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/forgot-password')}
                  className="text-[#6B7280] dark:text-[#94A3B8] hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
            </form>

            <div className="pt-4 border-t border-[#E5E7EB] dark:border-[#334155] space-y-2 text-center">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={continueAsGuest}
                  className="kartx-btn-secondary w-full py-2.5 text-sm font-semibold"
                >
                  Continue as Guest
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/portal')}
                  className="kartx-btn-secondary w-full py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-1.5 text-[#1E3A8A] dark:text-[#0EA5E9]"
                >
                  <Database className="w-4 h-4" />
                  <span>Firebase Data Portal</span>
                </button>
              </div>
              <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                Guest mode lets you browse Home, Shop, Product Details, About, FAQ, and Contact.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const { navigate } = useApp();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await resetPassword(email.trim());
      setSent(true);
    } catch (err) {
      setError(formatAuthError(err));
    }
  };

  return (
    <div className="max-w-[460px] mx-auto px-4 py-14">
      <Breadcrumbs items={[{ label: 'Sign In', path: '/login' }, { label: 'Forgot Password' }]} onNavigate={navigate} />
      <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-8 space-y-5">
        <h1 className="font-display text-2xl font-bold">Reset Password</h1>
        <p className="text-sm text-gray-600 dark:text-slate-400">
          Enter your email and we will send a password reset link.
        </p>
        {sent ? (
          <div className="p-4 rounded-xl bg-green-50 text-green-800 text-sm">
            Reset email sent to <strong>{email}</strong>. Check your inbox.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <p className="text-xs text-red-600">{error}</p>}
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg"
            />
            <button
              type="submit"
              className="w-full py-3 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer"
            >
              Send Reset Link
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function ProfilePage() {
  const { firebaseUser, profile, setProfile, unreadCount, navigate, showToast } = useApp();
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [address, setAddress] = useState(profile?.address ?? '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl ?? '');
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const profileFileRef = useRef<HTMLInputElement | null>(null);

  const handleProfilePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoBusy(true);
    try {
      const compressed = await compressAvatarFile(file);
      setAvatarUrl(compressed);
      showToast('Photo ready — click Save Profile to keep it.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not process image.', 'error');
    } finally {
      setPhotoBusy(false);
      e.target.value = '';
    }
  };

  useEffect(() => {
    setDisplayName(profile?.displayName ?? firebaseUser?.displayName ?? '');
    setPhone(profile?.phone ?? firebaseUser?.phoneNumber ?? '');
    setAddress(profile?.address ?? '');
    setAvatarUrl(profile?.avatarUrl ?? firebaseUser?.photoURL ?? '');
  }, [profile, firebaseUser]);

  if (!firebaseUser) {
    return (
      <div className="max-w-[720px] mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold">Sign in to view your profile</h1>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: displayName.trim(),
          phone: phone.trim() || null,
          address: address.trim() || null,
          avatarUrl: avatarUrl.trim() || null,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setProfile(data.user);
        showToast('Profile saved to database!', 'success');
      } else {
        showToast(data.error ?? 'Could not update profile.', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const copyReferral = () => {
    if (!profile?.referralCode) return;
    navigator.clipboard?.writeText(profile.referralCode);
    showToast(`Copied ${profile.referralCode}`, 'success');
  };

  return (
    <div className="max-w-[1000px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <Breadcrumbs items={[{ label: 'Profile' }]} onNavigate={navigate} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-4 pb-5 border-b border-gray-200 dark:border-slate-800">
            <div className="flex items-center gap-4">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName || 'Profile'}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-full object-cover bg-gray-100"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center font-display text-xl font-bold">
                  {(displayName || firebaseUser.email || 'K').charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <h1 className="font-display text-2xl font-bold">{displayName || 'Kartx Member'}</h1>
                <p className="text-sm text-gray-500">{profile?.email || firebaseUser.email}</p>
                {profile?.createdAt && (
                  <p className="text-xs text-gray-400">Joined {formatShortDate(profile.createdAt)}</p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                await logOut();
                navigate('/');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-gray-300 dark:border-slate-700 rounded-lg cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-gray-600 dark:text-slate-300">Full Name</span>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-gray-600 dark:text-slate-300">Phone Number</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 9876543210"
                  className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-gray-600 dark:text-slate-300">Primary Address</span>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street, City, State, PIN"
                className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg"
              />
            </label>
            <div className="space-y-2">
              <span className="text-xs font-medium text-gray-600 dark:text-slate-300">Profile Photo</span>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={profileFileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleProfilePhotoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={photoBusy}
                  onClick={() => profileFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#1E3A8A] text-white hover:bg-[#1E40AF] cursor-pointer disabled:opacity-60"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{photoBusy ? 'Compressing...' : 'Upload From Device'}</span>
                </button>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setAvatarUrl('')}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg border border-red-200 text-[#DC2626] hover:bg-red-50 dark:border-red-900/50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove Photo</span>
                  </button>
                )}
              </div>
              <input
                type="text"
                value={avatarUrl.startsWith('data:') ? '' : avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder={avatarUrl.startsWith('data:') ? 'Custom uploaded photo active' : 'Or paste image URL (https://...)'}
                className="w-full px-3.5 py-2 text-xs bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg hover:bg-[#1E40AF] cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-4 space-y-5">
          {/* Loyalty & Referral Card */}
          <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#F97316]">
              <Award className="w-5 h-5" />
              <h2 className="font-display font-semibold">Rewards &amp; Referrals</h2>
            </div>
            <div>
              <p className="text-xs text-gray-500">Loyalty Points Balance</p>
              <p className="font-mono text-3xl font-bold text-[#1E3A8A] dark:text-blue-400 tabular-nums">
                {profile?.loyaltyPoints ?? 0}
              </p>
              <p className="text-xs text-gray-500 mt-0.5">1 pt = ₹1 off at checkout (max 25%)</p>
            </div>
            <div className="pt-3 border-t border-gray-200 dark:border-slate-800 space-y-2">
              <p className="text-xs text-gray-500">Your Referral Code (earn 150 pts/friend)</p>
              <div className="flex items-center gap-2">
                <span className="flex-1 px-3 py-2 text-xs font-mono font-semibold bg-gray-100 dark:bg-slate-800 rounded-lg">
                  {profile?.referralCode ?? 'Generating...'}
                </span>
                <button
                  type="button"
                  onClick={copyReferral}
                  className="p-2 border border-gray-300 dark:border-slate-700 rounded-lg cursor-pointer"
                  aria-label="Copy referral code"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-gray-500 tabular-nums">
                Successful referrals: {profile?.referralCount ?? 0}
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 space-y-2 text-sm">
            <button
              type="button"
              onClick={() => navigate('/portal')}
              className="flex items-center gap-2 w-full text-left py-1.5 font-semibold text-[#1E3A8A] dark:text-[#0EA5E9] hover:underline cursor-pointer"
            >
              <Database className="w-4 h-4" />
              <span>Open Firebase User Data Portal</span>
            </button>
            <button type="button" onClick={() => navigate('/orders')} className="block w-full text-left py-1.5 hover:text-[#1E3A8A] cursor-pointer">My Orders</button>
            <button type="button" onClick={() => navigate('/wishlist')} className="block w-full text-left py-1.5 hover:text-[#1E3A8A] cursor-pointer">Wishlist</button>
            <button type="button" onClick={() => navigate('/addresses')} className="block w-full text-left py-1.5 hover:text-[#1E3A8A] cursor-pointer">Saved Addresses</button>
            <button type="button" onClick={() => navigate('/notifications')} className="block w-full text-left py-1.5 hover:text-[#1E3A8A] cursor-pointer">
              Notifications {unreadCount > 0 ? `(${unreadCount} unread)` : ''}
            </button>
            {profile?.role === 'admin' && (
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="flex items-center gap-2 w-full text-left py-1.5 text-[#F97316] font-semibold cursor-pointer"
              >
                <Shield className="w-4 h-4" />
                <span>Open Admin Dashboard</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
