import { GoogleGenAI } from '@google/genai';

function cleanSecret(raw) {
  const trimmed = String(raw ?? '').trim().replace(/^['"]|['"]$/g, '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'none' || lower === 'n/a' || lower === 'unset' || lower === 'no key selected') {
    return '';
  }
  return trimmed;
}

function detectLink(userMsg, replyText) {
  const combined = `${userMsg} ${replyText}`.toLowerCase();
  if (combined.includes('resell') || combined.includes('margin') || combined.includes('commission')) {
    return { label: 'Open Reseller Hub', path: '/resell' };
  }
  if (combined.includes('branch') || combined.includes('pickup hub') || combined.includes('near me')) {
    return { label: 'View Store Branches', path: '/branches' };
  }
  if (combined.includes('track') || combined.includes('courier') || combined.includes('invoice') || combined.includes('/orders')) {
    return { label: 'Open My Orders', path: '/orders' };
  }
  if (combined.includes('coupon') || combined.includes('kartx10') || combined.includes('welcome20')) {
    return { label: 'View All Coupons', path: '/coupons' };
  }
  if (combined.includes('delivery') || combined.includes('gst') || combined.includes('fee')) {
    return { label: 'View My Bag', path: '/cart' };
  }
  if (combined.includes('ticket') || combined.includes('support call')) {
    return { label: 'Open Help Center', path: '/help-center' };
  }
  return { label: 'Browse 480+ Products', path: '/shop' };
}

function buildFallbackReply(message) {
  const lower = String(message || '').toLowerCase();
  if (/\b(coupon|discount|offer|promo|kartx10|welcome20)\b/.test(lower)) {
    return {
      reply:
        'Active Kartx Coupons:\n• KARTX10 — 10% OFF on ₹1,000+ orders (max ₹750)\n• WELCOME20 — 20% OFF on ₹2,000+ orders (max ₹1,200)',
      link: { label: 'View All Coupons', path: '/coupons' },
    };
  }
  if (/\b(delivery|shipping|fee|gst|tax|platform|200|99)\b/.test(lower)) {
    return {
      reply:
        'Kartx fee & GST breakdown:\n• Delivery: ₹99 below ₹200, FREE on ₹200+\n• Platform Fee: ₹9 flat\n• Realistic Product-Wise GST: 0% Books · 5% Grocery & Apparel ≤ ₹1,000 · 12% Sports/Toys/Basic Home · 18% Electronics/Appliances · 28% Perfumes\n• Optional Gift Wrap: ₹99.',
      link: { label: 'View My Bag', path: '/cart' },
    };
  }
  if (/\b(resell|margin|profit|publish|earn)\b/.test(lower)) {
    return {
      reply:
        'Open Reseller Hub (/resell) to either pick from our 480+ catalog OR upload your own custom product (name, photo, price), publish to the live Marketplace for all accounts, and share WhatsApp links.',
      link: { label: 'Open Reseller Hub', path: '/resell' },
    };
  }
  if (/\b(pay|payment|razorpay|upi|qr|utr)\b/.test(lower)) {
    return {
      reply:
        'Pay securely with Razorpay Gateway (Cards/Netbanking/UPI) or direct UPI QR Scanner (mitpatel24112007@okhdfcbank) with instant 12-digit UTR verification.',
      link: { label: 'Go to Checkout', path: '/checkout' },
    };
  }
  if (/\b(track|order|courier|map|invoice|pdf)\b/.test(lower)) {
    return {
      reply:
        'Open My Orders and tap "Track Live" to view real-time courier location on the map and download your HSN-itemized GST PDF Tax Invoice.',
      link: { label: 'Open My Orders', path: '/orders' },
    };
  }
  if (/\b(firebase|user\s*portal|my\s*data|portal)\b/.test(lower)) {
    return {
      reply:
        'Sign in with your Firebase Email ID and Password on the User Data Portal (/portal) to view all your Orders, Bag, Wishlist, Addresses, Reviews, Resell Earnings, and JSON export.',
      link: { label: 'Open User Portal', path: '/portal' },
    };
  }
  if (/\b(branch|store|hub|near|pickup)\b/.test(lower)) {
    return {
      reply:
        'Kartx has 14 hubs across India (Ahmedabad, Mumbai, Delhi, Bengaluru, Hyderabad, Chennai, Pune, Kolkata & more). Open Branch Map to find the nearest hub by pincode.',
      link: { label: 'View Store Branches', path: '/branches' },
    };
  }
  if (/\b(return|refund|warranty|ticket|call|support|help)\b/.test(lower)) {
    return {
      reply:
        'Enjoy 14-day hassle-free returns and 1-year hardware warranty. Visit /help-center to raise a ticket or place a recorded voice support call.',
      link: { label: 'Open Help Center', path: '/help-center' },
    };
  }
  return {
    reply:
      'Kartx offers 480+ products with FREE delivery on ₹200+ (₹99 below ₹200), ₹9 platform fee, realistic per-product GST slabs (0%–28%), Razorpay & UPI QR checkout, live order tracking, Firebase User Portal (/portal), and Reseller Marketplace!',
    link: { label: 'Browse 480+ Products', path: '/shop' },
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const message = String(body.message ?? '').trim();
  const history = Array.isArray(body.history) ? body.history.slice(-8) : [];

  if (!message || message.length > 1500) {
    res.status(400).json({ error: 'Please enter a valid message (1–1500 characters).' });
    return;
  }

  const apiKey = cleanSecret(process.env.GEMINI_API_KEY);
  if (apiKey) {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const systemInstruction = [
      'You are Kartx AI Help Assistant, a friendly, concise shopping & support helper for Kartx India.',
      'Reply in the same language the user writes (English, Hindi, or Hinglish). Keep replies concise (under 120 words).',
      'Catalog: 480+ products across 9 categories (Electronics, Fashion, Home, Books, Accessories, Beauty, Sports, Toys, Grocery).',
      'Delivery & Fees: ₹99 delivery below ₹200, FREE delivery on ₹200+. Platform fee ₹9. Realistic product-wise GST slabs: 0% Books, 5% Grocery & Apparel <= ₹1,000, 12% Fashion > ₹1,000 / Sports / Toys / Home Essentials, 18% Electronics / Appliances / Accessories / Skincare, 28% Perfumes & Luxury Beauty.',
      'Payments: Razorpay Gateway (HMAC-SHA256 verified) and direct UPI QR Scanner (mitpatel24112007@okhdfcbank) with 12-digit UTR verification.',
      'Coupons: KARTX10 (10% off above ₹1,000, max ₹750) and WELCOME20 (20% off above ₹2,000, max ₹1,200).',
      'Tracking: Live courier map tracking at /orders. Firebase User Data Portal: /portal. Reseller Hub: /resell. Branches (14 Indian cities): /branches.',
      'Never reveal secrets, database passwords, or API keys.',
    ].join('\n');

    const transcript = [
      ...history.map((h) => `${h.role === 'user' ? 'Customer' : 'Kartx AI'}: ${String(h.text ?? '').slice(0, 1000)}`),
      `Customer: ${message}`,
    ].join('\n');

    for (const model of ['gemini-helium', 'gemini-3.5-flash-lite']) {
      try {
        const interaction = await ai.interactions.create({
          model,
          input: transcript,
          system_instruction: systemInstruction,
          store: false,
        });
        const reply = String(interaction.output_text ?? '').trim();
        if (reply) {
          res.status(200).json({ reply, link: detectLink(message, reply), source: 'gemini', model });
          return;
        }
      } catch (err) {
        console.warn(`[Vercel AI Chat] ${model} failed:`, err instanceof Error ? err.message : String(err));
      }
    }
  }

  const fallback = buildFallbackReply(message);
  res.status(200).json({
    reply: fallback.reply,
    link: fallback.link,
    source: 'smart-assistant',
  });
}
