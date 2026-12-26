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

function detectSupportTopic(userMsg, replyText) {
  const combined = `${userMsg} ${replyText}`.toLowerCase();
  if (/(refund|return|exchange|money\s*back)/.test(combined)) {
    return { issue: 'Refund & Return', keyword: 'refund' };
  }
  if (/(razorpay|payment|utr|upi|deduct|failed|paid)/.test(combined)) {
    return { issue: 'Payment Issue', keyword: 'payment' };
  }
  if (/(cancel|cancellation)/.test(combined)) {
    return { issue: 'Order Cancellation', keyword: 'cancel' };
  }
  if (/(track|status|courier|where is my order|dispatch)/.test(combined)) {
    return { issue: 'Order Tracking', keyword: 'track' };
  }
  if (/(deliver|shipping|eta|days|pincode|slot)/.test(combined)) {
    return { issue: 'Delivery Timeline', keyword: 'delivery' };
  }
  if (/(resell|margin|commission|marketplace)/.test(combined)) {
    return { issue: 'Reseller Support', keyword: 'resell' };
  }
  if (/(agent|human|callback|call\s*back|escalate)/.test(combined)) {
    return { issue: 'Support Agent Request', keyword: 'agent' };
  }
  return { issue: 'General Support', keyword: 'support' };
}

function cleanTextForSpeech(text) {
  return String(text || '')
    .replace(/[*_`#>-]+/g, ' ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 600);
}

let cachedKey = '';
let cachedAi = null;
let cachedAudioAi = null;

function getClients(apiKey) {
  if (!cachedAi || !cachedAudioAi || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return { ai: cachedAi, audioAi: cachedAudioAi };
}

async function synthesizeVoice(audioAi, text) {
  const spoken = cleanTextForSpeech(text);
  if (!spoken) return null;
  try {
    const tts = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: spoken,
          annotations: [
            {
              type: 'speech_metadata',
              style: 'Warm, clear, helpful Indian customer support voice agent',
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: { speech_config: [{ voice: 'Kore' }] },
      store: false,
    });
    const audio = tts.output_audio;
    if (audio?.data) {
      return {
        audioBase64: audio.data,
        audioMimeType: audio.mime_type || 'audio/wav',
      };
    }
  } catch (err) {
    console.warn('[Vercel AI Voice TTS] Unavailable:', err instanceof Error ? err.message : String(err));
  }
  return null;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const message = String(body.message ?? '').trim();
  const mode = body.mode === 'voice-support' ? 'voice-support' : 'chat';
  const wantAudio = Boolean(body.wantAudio);
  const history = Array.isArray(body.history) ? body.history.slice(-8) : [];

  if (!message || message.length > 1500) {
    res.status(400).json({ error: 'Please enter a valid message (1–1500 characters).' });
    return;
  }

  const isVoiceMode = mode === 'voice-support';
  const isGreeting = isVoiceMode && message === '__VOICE_GREETING__';

  const apiKey = cleanSecret(process.env.GEMINI_API_KEY);
  if (apiKey) {
    const { ai, audioAi } = getClients(apiKey);

    const systemInstruction = [
      isVoiceMode
        ? 'You are Kartx AI Helpline Voice Agent speaking live on a phone support call with a Kartx India customer.'
        : 'You are Kartx AI Help Assistant, a friendly, concise shopping & support helper for Kartx India.',
      isVoiceMode
        ? 'Speak naturally in short, conversational sentences (1 to 3 sentences, under 55 words). Do NOT use markdown bullets, asterisks, emojis, or slash paths. Match the customer language (English, Hindi, or Hinglish).'
        : 'Reply in the same language the user writes (English, Hindi, or Hinglish). Keep replies concise (under 120 words).',
      'Catalog: 480+ products across 9 categories (Electronics, Fashion, Home, Books, Accessories, Beauty, Sports, Toys, Grocery).',
      'Delivery & Fees: ₹99 delivery below ₹200, FREE delivery on ₹200+. Standard delivery is 3-5 business days (1-2 days in metro cities). Platform fee ₹9. Realistic product-wise GST slabs: 0% Books, 5% Grocery & Apparel <= ₹1,000, 12% Fashion > ₹1,000 / Sports / Toys / Home Essentials, 18% Electronics / Appliances / Accessories / Skincare, 28% Perfumes & Luxury Beauty.',
      'Payments: Razorpay Gateway (HMAC-SHA256 verified) and direct UPI QR Scanner (mitpatel24112007@okhdfcbank) with 12-digit UTR verification. Pending payments reconcile in 15 minutes or auto-refund in 3-5 business days.',
      'Returns & Cancellations: 14-day hassle-free returns (refunds in 5-7 business days), cancel anytime before dispatch in My Orders, and 1-year hardware warranty.',
      'Coupons: KARTX10 (10% off above ₹1,000, max ₹750) and WELCOME20 (20% off above ₹2,000, max ₹1,200).',
      'Tracking: Live courier map tracking at My Orders. Firebase User Data Portal: /portal. Reseller Hub: /resell. Branches (14 Indian cities): /branches.',
      'Never reveal secrets, database passwords, or API keys.',
    ].join('\n');

    const promptMessage = isGreeting
      ? 'Customer just connected to the Kartx Helpline Voice Call. Greet them warmly in 1 short polite sentence in English/Hinglish and ask how you can help with their order, payment, refund, or delivery.'
      : message;

    const transcript = [
      ...history.map((h) => `${h.role === 'user' ? 'Customer' : 'Kartx AI'}: ${String(h.text ?? '').slice(0, 1000)}`),
      `Customer: ${promptMessage}`,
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
          const topic = detectSupportTopic(message, reply);
          const audioResult = wantAudio ? await synthesizeVoice(audioAi, reply) : null;
          res.status(200).json({
            reply,
            link: detectLink(message, reply),
            source: 'gemini',
            model,
            issue: topic.issue,
            keyword: topic.keyword,
            audioBase64: audioResult?.audioBase64 ?? null,
            audioMimeType: audioResult?.audioMimeType ?? null,
          });
          return;
        }
      } catch (err) {
        console.warn(`[Vercel AI Chat] ${model} failed:`, err instanceof Error ? err.message : String(err));
      }
    }
  }

  const fallback = isGreeting
    ? {
        reply: 'Namaste! Welcome to Kartx AI Helpline Support. Please tell me how I can help with your order, refund, payment, or delivery.',
        link: undefined,
      }
    : buildFallbackReply(message);
  const topic = detectSupportTopic(message, fallback.reply);
  res.status(200).json({
    reply: fallback.reply,
    link: fallback.link,
    source: 'smart-assistant',
    issue: topic.issue,
    keyword: topic.keyword,
    audioBase64: null,
    audioMimeType: null,
  });
}
