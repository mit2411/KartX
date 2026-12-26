import type { CurrencyCode } from '../types.ts';

const USD_RATE = 84; // Static INR -> USD display conversion rate

export function formatMoney(amountInINR: number, currency: CurrencyCode = 'INR'): string {
  if (currency === 'USD') {
    const usd = amountInINR / USD_RATE;
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 2,
    }).format(usd);
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amountInINR);
}

export function formatINR(amount: number): string {
  return formatMoney(amount, 'INR');
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatAuthError(error: unknown, provider?: 'apple' | 'google' | 'email'): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed before completing login.';
    case 'auth/cancelled-popup-request':
      return 'Another sign-in popup is already open. Please finish or close it and try again.';
    case 'auth/popup-blocked':
      return 'Popup blocked by browser. Allow popups for this site and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method. Please sign in with that provider instead.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in Firebase Authentication. Add it under Settings -> Authorized domains.';
    case 'auth/operation-not-allowed':
      return provider === 'apple'
        ? 'Apple Sign-In not configured yet. Enable it in Firebase Authentication or use Google/Email.'
        : 'This sign-in method is not configured yet in Firebase Authentication.';
    case 'auth/email-already-in-use':
      return 'An account already exists with this email. Please sign in instead.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts from this device. Please wait a few minutes before retrying.';
    default:
      return error instanceof Error ? error.message : 'Authentication failed. Please try again.';
  }
}

export function resolveAssetUrl(url: string): string {
  if (!url || !url.startsWith('/') || url.startsWith('//')) return url;
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  if (!base || base === '.') return url;
  return url.startsWith(`${base}/`) ? url : `${base}${url}`;
}

