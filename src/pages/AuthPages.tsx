import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Award, Copy, LogOut, Mail, Phone, Shield } from 'lucide-react';
import type { ConfirmationResult, RecaptchaVerifier } from 'firebase/auth';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { useApp } from '../lib/context.tsx';
import {
  authFetch,
  createPhoneRecaptcha,
  logOut,
  resetPassword,
  sendPhoneOtp,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../lib/firebase.ts';
import { formatAuthError, formatShortDate } from '../lib/format.ts';
import type { UserProfile } from '../types.ts';

export function LoginPage({ isLanding = false }: { isLanding?: boolean }) {
  const { firebaseUser, navigate, setProfile, refreshCart, showToast, continueAsGuest } = useApp();
  const [tab, setTab] = useState<'google' | 'phone' | 'email'>('google');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Extra signup fields — ALL saved to database
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneExtra, setPhoneExtra] = useState('');
  const [addressExtra, setAddressExtra] = useState('');
  const [referralExtra, setReferralExtra] = useState('');

  // Phone OTP
  const [phoneInput, setPhoneInput] = useState('+91');
  const [otpCode, setOtpCode] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    if (firebaseUser) navigate('/profile');
  }, [firebaseUser, navigate]);

  useEffect(() => {
    return () => {
      recaptchaRef.current?.clear();
      recaptchaRef.current = null;
    };
  }, []);

  const syncAllUserDetails = async (extras: {
    displayName?: string;
    phone?: string;
    email?: string;
    address?: string;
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
    setBusy(true);
    try {
      const cred = await signInWithGoogle();
      await syncAllUserDetails({
        displayName: cred.user.displayName ?? undefined,
        email: cred.user.email ?? undefined,
        phone: cred.user.phoneNumber ?? undefined,
        referredByCode: referralExtra.trim() || undefined,
      });
      showToast('Signed in with Google!', 'success');
      navigate('/');
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      if (!recaptchaRef.current) {
        recaptchaRef.current = createPhoneRecaptcha('kartx-recaptcha');
      }
      const clean = phoneInput.trim().replace(/\s+/g, '');
      const result = await sendPhoneOtp(clean, recaptchaRef.current);
      setConfirmation(result);
      setMessage(`OTP sent to ${clean}`);
    } catch (err) {
      setError(formatAuthError(err));
      recaptchaRef.current?.clear();
      recaptchaRef.current = null;
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (!confirmation) return;
    setError(null);
    setBusy(true);
    try {
      const cred = await confirmation.confirm(otpCode.trim());
      await syncAllUserDetails({
        displayName: fullName.trim() || cred.user.displayName || undefined,
        phone: cred.user.phoneNumber ?? phoneInput.trim(),
        email: email.trim() || cred.user.email || undefined,
        address: addressExtra.trim() || undefined,
        referredByCode: referralExtra.trim() || undefined,
      });
      showToast('Phone verified! Account details saved.', 'success');
      navigate('/');
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (isSignUp) {
        const cred = await signUpWithEmail(email.trim(), password, fullName.trim());
        await syncAllUserDetails({
          displayName: fullName.trim(),
          email: cred.user.email ?? email.trim(),
          phone: phoneExtra.trim() || undefined,
          address: addressExtra.trim() || undefined,
          referredByCode: referralExtra.trim() || undefined,
        });
        showToast('Account created & saved to database!', 'success');
      } else {
        const cred = await signInWithEmail(email.trim(), password);
        await syncAllUserDetails({
          email: cred.user.email ?? email.trim(),
          displayName: cred.user.displayName ?? undefined,
        });
        showToast('Welcome back to Kartx!', 'success');
      }
      navigate('/');
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={isLanding ? 'min-h-screen flex flex-col justify-center items-center px-4 py-12 kartx-hero-glow bg-[#F9FAFB] dark:bg-[#0B1220]' : 'max-w-[480px] mx-auto px-4 sm:px-6 py-10 sm:py-14'}>
      {!isLanding ? (
        <Breadcrumbs items={[{ label: isSignUp ? 'Create Account' : 'Sign In' }]} onNavigate={navigate} />
      ) : (
        <div className="text-center mb-6 space-y-1.5">
          <p className="font-display text-4xl font-extrabold tracking-tight text-[#1E3A8A] dark:text-white">
            Kartx
          </p>
          <p className="text-sm font-semibold text-[#F97316]">Shop Smart. Live Better.</p>
        </div>
      )}

      <div className={`w-full ${isLanding ? 'max-w-[460px]' : ''} bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6 shadow-sm`}>
        <div>
          <h1 className="font-display text-2xl font-bold text-[#1F2937] dark:text-white">
            {isSignUp ? 'Create your Kartx account' : isLanding ? 'Welcome to Kartx' : 'Sign in to Kartx'}
          </h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
            {isLanding
              ? 'Sign in to unlock bag, checkout, wishlist, rewards, and live tracking — or browse freely as a guest.'
              : 'All account details are saved securely so your bag, wishlist, rewards, and orders sync everywhere.'}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 bg-gray-100 dark:bg-slate-800 rounded-lg">
          {(['google', 'phone', 'email'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTab(t);
                setError(null);
                setMessage(null);
              }}
              className={`py-2 text-xs font-medium rounded-md cursor-pointer ${
                tab === t
                  ? 'bg-white dark:bg-slate-900 text-[#1E3A8A] dark:text-white shadow-sm'
                  : 'text-gray-600 dark:text-slate-400'
              }`}
            >
              {t === 'google' ? 'Google' : t === 'phone' ? 'Phone OTP' : 'Email'}
            </button>
          ))}
        </div>

        {error && (
          <div className="px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}
        {message && (
          <div className="px-4 py-3 rounded-lg bg-green-50 border border-green-200 text-xs text-green-700">
            {message}
          </div>
        )}

        {tab === 'google' && (
          <div className="space-y-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-gray-600 dark:text-slate-300">
                Referral code (optional)
              </span>
              <input
                type="text"
                value={referralExtra}
                onChange={(e) => setReferralExtra(e.target.value.toUpperCase())}
                placeholder="KRT-XXXX-XXXX"
                className="w-full px-3.5 py-2 text-sm font-mono uppercase bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg"
              />
            </label>
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogle}
              className="w-full flex items-center justify-center gap-3 py-3 px-4 text-sm font-semibold border border-gray-300 dark:border-slate-700 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              <span>{busy ? 'Opening Google...' : 'Continue with Google'}</span>
            </button>
          </div>
        )}

        {tab === 'phone' && (
          <div className="space-y-4">
            {!confirmation ? (
              <form onSubmit={handleSendOtp} className="space-y-3">
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full Name (saved to profile)"
                  className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg"
                />
                <div className="relative">
                  <Phone className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="+919876543210"
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg tabular-nums"
                  />
                </div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email (optional, saved to profile)"
                  className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg"
                />
                <div id="kartx-recaptcha" />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer"
                >
                  {busy ? 'Sending OTP...' : 'Send OTP'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-3">
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit OTP"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tracking-widest bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 text-sm font-semibold text-white bg-[#16A34A] rounded-lg cursor-pointer"
                >
                  Verify &amp; Sign In
                </button>
              </form>
            )}
          </div>
        )}

        {tab === 'email' && (
          <form onSubmit={handleEmailSubmit} className="space-y-3">
            {isSignUp && (
              <>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="tel"
                  required
                  value={phoneExtra}
                  onChange={(e) => setPhoneExtra(e.target.value)}
                  placeholder="Phone Number (+919876543210)"
                  className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="text"
                  value={addressExtra}
                  onChange={(e) => setAddressExtra(e.target.value)}
                  placeholder="Address (City / Street)"
                  className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="text"
                  value={referralExtra}
                  onChange={(e) => setReferralExtra(e.target.value.toUpperCase())}
                  placeholder="Referral Code (optional)"
                  className="w-full px-3.5 py-2.5 text-sm font-mono uppercase bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg"
                />
              </>
            )}
            <div className="relative">
              <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="w-full pl-9 pr-3 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg"
              />
            </div>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 6 characters)"
              className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer"
            >
              {busy ? 'Please wait...' : isSignUp ? 'Create Account' : 'Sign In'}
            </button>
            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={() => setIsSignUp((v) => !v)}
                className="text-[#1E3A8A] dark:text-blue-400 hover:underline cursor-pointer"
              >
                {isSignUp ? 'Already have an account? Sign in' : 'Create new account'}
              </button>
              <button
                type="button"
                onClick={() => navigate('/forgot-password')}
                className="text-gray-500 hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
          </form>
        )}

        <div className="pt-4 border-t border-gray-200 dark:border-slate-800 space-y-2 text-center">
          <button
            type="button"
            onClick={continueAsGuest}
            className="w-full py-2.5 text-sm font-medium text-gray-700 dark:text-slate-200 border border-gray-300 dark:border-slate-700 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Continue as Guest
          </button>
          <p className="text-[11px] text-gray-500 dark:text-slate-400">
            Guest mode lets you browse Home, Shop, Product Details, About, FAQ, and Contact.
          </p>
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
            <label className="block space-y-1">
              <span className="text-xs font-medium text-gray-600 dark:text-slate-300">Avatar Image URL (optional)</span>
              <input
                type="url"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg"
              />
            </label>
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
