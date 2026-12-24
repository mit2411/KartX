import { useState, type FormEvent } from 'react';
import { ChevronDown } from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { StoreHubMap } from '../components/MapComponents.tsx';
import { useApp } from '../lib/context.tsx';

export function ContactPage() {
  const { navigate, showToast } = useApp();
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (res.ok) {
        setSent(true);
        setForm({ name: '', email: '', subject: '', message: '' });
        showToast('Message received! We will respond within 24 hours.', 'success');
      } else {
        showToast('Please check all fields and try again.', 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <div>
        <Breadcrumbs items={[{ label: 'Contact Us' }]} onNavigate={navigate} />
        <h1 className="font-display text-3xl font-bold">Contact Us</h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
          Questions about orders, bulk gifting, or partnerships? Reach our Ahmedabad fulfillment team.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form onSubmit={handleSubmit} className="lg:col-span-6 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          {sent && (
            <p className="p-3 rounded-lg bg-green-50 text-green-700 text-sm">
              Thank you! Your message has been saved and routed to support.
            </p>
          )}
          <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your Name" className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg" />
          <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Email Address" className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg" />
          <input required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Subject" className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg" />
          <textarea required rows={4} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="How can we help?" className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg" />
          <button type="submit" disabled={busy} className="w-full py-3 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer">
            {busy ? 'Sending...' : 'Send Message'}
          </button>
        </form>

        <div className="lg:col-span-6 space-y-4">
          <StoreHubMap />
          <div className="text-sm text-gray-600 dark:text-slate-300 space-y-1">
            <p className="font-display font-semibold text-[#1F2937] dark:text-white">Kartx Fulfillment Hub</p>
            <p>Navrangpura Tech Corridor, Ahmedabad, Gujarat 380009</p>
            <p>support@kartx.store · Mon–Sat, 9:30 AM – 7:00 PM IST</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AboutPage() {
  const { navigate } = useApp();
  return (
    <div className="max-w-[820px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <Breadcrumbs items={[{ label: 'About Us' }]} onNavigate={navigate} />
      <h1 className="font-display text-3xl sm:text-4xl font-bold">About Kartx</h1>
      <p className="text-base leading-relaxed text-gray-600 dark:text-slate-300">
        Kartx was built around a simple promise: <strong>Shop Smart. Live Better.</strong>. We pair
        thoughtfully engineered everyday gear with transparent pricing, real-time delivery tracking,
        and cryptographic payment verification on every single order.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4 border-t border-gray-200 dark:border-slate-800">
        <div>
          <p className="font-display text-2xl font-bold text-[#1E3A8A] dark:text-blue-400">14+</p>
          <p className="text-sm text-gray-600 dark:text-slate-400 mt-1">Curated products across 5 everyday categories</p>
        </div>
        <div>
          <p className="font-display text-2xl font-bold text-[#F97316]">100%</p>
          <p className="text-sm text-gray-600 dark:text-slate-400 mt-1">Server-side Razorpay HMAC signature verification</p>
        </div>
        <div>
          <p className="font-display text-2xl font-bold text-[#16A34A]">Live</p>
          <p className="text-sm text-gray-600 dark:text-slate-400 mt-1">OpenStreetMap + OSRM real-time courier tracking</p>
        </div>
      </div>
    </div>
  );
}

const FAQS = [
  { q: 'How does live courier tracking work?', a: 'After payment verification, each order receives a unique Tracking ID. Open it from My Orders to view the OSRM driving route on OpenStreetMap, estimated arrival time, and live status updates.' },
  { q: 'Are payments secure?', a: 'Yes. Totals are always recalculated on our server from live catalog prices, and orders are marked paid only after HMAC-SHA256 verification of the Razorpay payment signature.' },
  { q: 'How do loyalty points and referrals work?', a: 'New members receive 100 points. Share your personal referral code to earn 150 points per friend who signs up, and earn 2 points for every ₹100 spent. Redeem up to 25% of your subtotal at checkout.' },
  { q: 'What is your return policy?', a: 'Unused items in original packaging can be returned within 14 days of delivery. All hardware includes a 1-year Kartx warranty.' },
  { q: 'Can I download a GST/tax invoice?', a: 'Yes. Open My Orders and click Invoice PDF on any order to generate and download a formatted invoice instantly.' },
];

export function FaqPage() {
  const { navigate } = useApp();
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  return (
    <div className="max-w-[820px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <Breadcrumbs items={[{ label: 'FAQ' }]} onNavigate={navigate} />
      <h1 className="font-display text-3xl font-bold">Frequently Asked Questions</h1>
      <div className="divide-y divide-gray-200 dark:divide-slate-800 border-y border-gray-200 dark:border-slate-800">
        {FAQS.map((item, i) => (
          <div key={item.q} className="py-4">
            <button
              type="button"
              onClick={() => setOpenIdx(openIdx === i ? null : i)}
              className="w-full flex items-center justify-between text-left font-display font-semibold cursor-pointer"
            >
              <span>{item.q}</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${openIdx === i ? 'rotate-180' : ''}`} />
            </button>
            {openIdx === i && (
              <p className="mt-2 text-sm text-gray-600 dark:text-slate-300 leading-relaxed">{item.a}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function PrivacyPage() {
  const { navigate } = useApp();
  return (
    <div className="max-w-[820px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-4 text-sm leading-relaxed text-gray-600 dark:text-slate-300">
      <Breadcrumbs items={[{ label: 'Privacy Policy' }]} onNavigate={navigate} />
      <h1 className="font-display text-3xl font-bold text-[#1F2937] dark:text-white">Privacy Policy</h1>
      <p>Kartx collects only the information needed to fulfill orders, verify payments, maintain loyalty rewards, and send delivery updates.</p>
      <p>Authentication is handled via Firebase Auth. Payment card and UPI details are processed directly by Razorpay and are never stored on Kartx servers.</p>
      <p>Every cart, address, wishlist, notification, and order record is strictly scoped to your authenticated account ID.</p>
    </div>
  );
}

export function TermsPage() {
  const { navigate } = useApp();
  return (
    <div className="max-w-[820px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-4 text-sm leading-relaxed text-gray-600 dark:text-slate-300">
      <Breadcrumbs items={[{ label: 'Terms & Conditions' }]} onNavigate={navigate} />
      <h1 className="font-display text-3xl font-bold text-[#1F2937] dark:text-white">Terms &amp; Conditions</h1>
      <p>All listed prices include applicable Indian taxes unless otherwise noted. Coupons are subject to minimum cart thresholds and expiration dates.</p>
      <p>Orders enter fulfillment once payment signature verification completes on our backend. Abusive referral or promo manipulation may result in forfeited loyalty points.</p>
    </div>
  );
}

export function NotFoundPage() {
  const { navigate } = useApp();
  return (
    <div className="max-w-[640px] mx-auto px-4 py-24 text-center space-y-4">
      <p className="font-mono text-sm font-semibold text-[#F97316]">404</p>
      <h1 className="font-display text-3xl font-bold">Page not found</h1>
      <p className="text-sm text-gray-600 dark:text-slate-400">
        The page you are looking for does not exist or has moved.
      </p>
      <button
        type="button"
        onClick={() => navigate('/')}
        className="mt-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer"
      >
        Return Home
      </button>
    </div>
  );
}
