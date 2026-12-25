import { STORE_BRANCHES, findNearestBranch } from './branches.ts';
import {
  DELIVERY_FEE_UNDER_THRESHOLD,
  FREE_DELIVERY_THRESHOLD,
  GST_RATE,
  PLATFORM_FEE,
} from './pricing.ts';

export interface SmartChatProduct {
  id: number;
  name: string;
  category: string;
  price: number;
  originalPrice?: number | null;
  rating: number;
  stock: number;
}

export interface SmartChatLink {
  label: string;
  path: string;
}

export interface SmartChatResponse {
  reply: string;
  link?: SmartChatLink;
}

function isHindiOrHinglish(text: string): boolean {
  const lower = text.toLowerCase();
  if (/[\u0900-\u097F]/.test(text)) return true;
  return /\b(kya|kaise|kaisa|batao|bata|hai|hain|mera|meri|mere|chahiye|milega|dijiye|kitna|kitne|kaun|kahan|nahi|karo|karen|sakta|sakte|wala|wali|ke|ki|ka|se|me|mein|par|pe|bhi|aur|accha|best\s+batao|sasta)\b/i.test(
    lower,
  );
}

function parseBudget(text: string): number | null {
  const m = text.match(/(?:under|below|less\s+than|within|se\s*kam|se\s*niche|max|upto|up\s*to)\s*[₹rs.\s]*(\d[\d,]*)/i);
  if (!m) return null;
  const val = Number(m[1].replace(/,/g, ''));
  return Number.isFinite(val) && val > 0 ? val : null;
}

function extractPincode(text: string): string | null {
  const m = text.match(/\b([1-9]\d{5})\b/);
  return m ? m[1] : null;
}

export function buildSmartCatalogReply(
  rawMessage: string,
  matchingProducts: SmartChatProduct[] = [],
  publishedResellCount = 0,
): SmartChatResponse {
  const msg = rawMessage.trim();
  const lower = msg.toLowerCase();
  const hi = isHindiOrHinglish(msg);
  const pincode = extractPincode(msg);
  const budget = parseBudget(msg);

  // 1. Greetings
  if (/^(hi|hello|hey|namaste|namaskar|hii+|helo|good\s*(morning|afternoon|evening))\b[!.\s]*$/i.test(lower)) {
    return {
      reply: hi
        ? 'Namaste! Main Kartx Smart Assistant hoon. Aap mujhse 10,000+ products, delivery/GST charges, coupons, order tracking, reseller marketplace, ya nearest branch ke baare me kuch bhi puch sakte hain!'
        : 'Hello! I am Kartx Smart Assistant. Ask me about our 10,000+ products, delivery/GST fees, active coupons, live order tracking, reseller marketplace, or nearest store branch!',
      link: { label: 'Browse 10,000+ Products', path: '/shop' },
    };
  }

  // 2. Pincode / Branch / Store locator
  if (pincode || /\b(branch|branches|store|hub|pickup|near\s*me|city|location|address|kahan)\b/i.test(lower)) {
    if (pincode) {
      const nearest = findNearestBranch(pincode);
      return {
        reply: hi
          ? `Pincode ${pincode} ke liye aapka nearest Kartx hub hai: ${nearest.city} Hub (${nearest.code}) — ${nearest.address}. Same-day pickup cutoff: ${nearest.sameDayCutoff}. Phone: ${nearest.phone}.`
          : `For pincode ${pincode}, your nearest Kartx hub is ${nearest.city} Hub (${nearest.code}) at ${nearest.address}. Same-day pickup cutoff: ${nearest.sameDayCutoff}. Contact: ${nearest.phone}.`,
        link: { label: 'Open Branch Map', path: '/branches' },
      };
    }
    const cities = STORE_BRANCHES.slice(0, 8).map((b) => b.city).join(', ');
    return {
      reply: hi
        ? `Kartx ke India bhar me ${STORE_BRANCHES.length} hubs hain (${cities}, aur bhi). Apna 6-digit pincode bhejein ya map par nearest branch dekhein!`
        : `Kartx operates ${STORE_BRANCHES.length} hubs across India (${cities}, and more). Share your 6-digit pincode here or open the interactive branch map to find your nearest hub.`,
      link: { label: 'View Store Branches', path: '/branches' },
    };
  }

  // 3. Reseller Hub & Published Marketplace
  if (/\b(resell|reseller|reselling|margin|profit|commission|earn|wholesale|publish|bech)\b/i.test(lower)) {
    const liveNote =
      publishedResellCount > 0
        ? ` Abhi marketplace me ${publishedResellCount} published resell product(s) live hain!`
        : '';
    return {
      reply: hi
        ? `Kartx Reseller Hub (/resell) bilkul zero-investment hai:\n1. 10,000+ catalog se product choose karein YA apna khud ka custom product (photo + price) upload karein.\n2. Apna selling price / profit margin set karein.\n3. "Publish to Marketplace" ON karke publish karein — dusre accounts turant dekh aur kharid sakte hain!\n4. WhatsApp share link se order lein aur profit track karein.${liveNote}`
        : `Kartx Reseller Hub (/resell) lets sellers earn with zero hassle:\n1. Pick any product from our 10,000+ catalog OR upload your own custom product (name, photo, price).\n2. Set your selling price and profit margin.\n3. Publish to Marketplace so other accounts can immediately browse & order it.\n4. Share WhatsApp links and track sales & earnings.${liveNote}`,
      link: { label: 'Open Reseller Hub', path: '/resell' },
    };
  }

  // 4. Delivery Fee, Platform Fee, GST, Shipping
  if (/\b(delivery|shipping|fee|fees|charge|charges|gst|tax|platform|free\s*delivery|200|99)\b/i.test(lower)) {
    const gstPct = Math.round(GST_RATE * 100);
    return {
      reply: hi
        ? `Kartx ke transparent pricing rules:\n• Delivery Fee: ₹${FREE_DELIVERY_THRESHOLD} se niche ₹${DELIVERY_FEE_UNDER_THRESHOLD}, ₹${FREE_DELIVERY_THRESHOLD} ya usse upar FREE!\n• Platform Fee: ₹${PLATFORM_FEE} flat per order.\n• GST: ${gstPct}% (minimum ₹15, maximum ₹50 per order).\n• Gift Wrap (optional): ₹99. Cart aur Checkout me poora breakdown live dikhta hai.`
        : `Here is Kartx's transparent fee breakdown:\n• Delivery Fee: ₹${DELIVERY_FEE_UNDER_THRESHOLD} on orders below ₹${FREE_DELIVERY_THRESHOLD}, FREE on ₹${FREE_DELIVERY_THRESHOLD}+!\n• Platform Fee: ₹${PLATFORM_FEE} flat per order.\n• GST: ${gstPct}% capped strictly between ₹15 and ₹50 per order.\n• Optional Gift Wrap: ₹99. Full breakdown is shown live in Cart, Checkout, and PDF invoices.`,
      link: { label: 'View My Bag', path: '/cart' },
    };
  }

  // 5. Coupons & Discounts
  if (/\b(coupon|coupons|discount|offer|offers|promo|code|kartx10|welcome20|save)\b/i.test(lower)) {
    return {
      reply: hi
        ? `Active Kartx Coupons:\n• KARTX10 — 10% OFF (₹1,000+ orders, max ₹750 discount)\n• WELCOME20 — 20% OFF (₹2,000+ orders, max ₹1,200 discount)\nTip: Cart page par "Apply" button se best coupon 1-click me lag jata hai!`
        : `Active Kartx Coupons:\n• KARTX10 — 10% OFF on ₹1,000+ orders (max ₹750)\n• WELCOME20 — 20% OFF on ₹2,000+ orders (max ₹1,200)\nTip: Open your Bag to apply the best eligible coupon in one click.`,
      link: { label: 'View All Coupons', path: '/coupons' },
    };
  }

  // 6. Payment (Razorpay + UPI QR)
  if (/\b(pay|payment|razorpay|upi|qr|utr|gpay|phonepe|paytm|card|netbanking|cod)\b/i.test(lower)) {
    return {
      reply: hi
        ? `Kartx par 2 secure payment options active hain:\n1. Razorpay Gateway — Cards, Netbanking & UPI (HMAC-SHA256 verified).\n2. Direct UPI QR Scanner (mitpatel24112007@okhdfcbank) — GPay, PhonePe ya Paytm se scan karke 12-digit UTR number se instant verify karein.`
        : `Kartx supports two verified checkout methods:\n1. Razorpay Gateway — Cards, Netbanking & UPI (HMAC-SHA256 verified).\n2. Direct UPI QR Scanner (mitpatel24112007@okhdfcbank) — Pay via GPay/PhonePe/Paytm and verify instantly with your 12-digit UTR.`,
      link: { label: 'Go to Checkout', path: '/checkout' },
    };
  }

  // 7. Order Tracking / Invoice
  if (/\b(track|tracking|order|orders|status|courier|map|invoice|bill|pdf|where\s+is)\b/i.test(lower)) {
    return {
      reply: hi
        ? `Apna order live map par track karne ke liye My Orders kholein aur "Track Live" par click karein — real-time courier location aur ETA dikhega. Wahin se GST PDF Tax Invoice bhi download kar sakte hain!`
        : `To track your order on a live map, open My Orders and click "Track Live" for real-time courier route updates and ETA. You can also download your GST PDF Tax Invoice from any order.`,
      link: { label: 'Open My Orders', path: '/orders' },
    };
  }

  // 8. Returns, Refunds, Warranty, Help
  if (/\b(return|refund|replace|replacement|warranty|broken|damage|ticket|call|support|help|complaint)\b/i.test(lower)) {
    return {
      reply: hi
        ? `Returns & Support Policy:\n• 14-day easy returns & replacement.\n• Hardware items par 1-year warranty.\n• Help Center (/help-center) par support ticket raise karein ya recorded voice call karein.`
        : `Returns & Support Policy:\n• 14-day hassle-free returns and replacements.\n• 1-year warranty on hardware products.\n• Visit the Help Center (/help-center) to raise a ticket or place a recorded voice support call.`,
      link: { label: 'Open Help Center', path: '/help-center' },
    };
  }

  // 9. Loyalty & Referrals
  if (/\b(loyalty|points|point|pts|referral|refer|reward|rewards|signup|bonus)\b/i.test(lower)) {
    return {
      reply: hi
        ? `Kartx Loyalty Rewards:\n• Signup par 100 bonus points.\n• Har ₹100 spend par 2 points.\n• Har successful referral par 150 points.\n• Checkout par subtotal ke 25% tak points redeem kar sakte hain (1 pt = ₹1).`
        : `Kartx Loyalty Rewards:\n• 100 bonus points on signup.\n• 2 points per ₹100 spent.\n• 150 points per referral.\n• Redeem up to 25% of your subtotal at checkout (1 pt = ₹1).`,
      link: { label: 'Open Profile & Rewards', path: '/profile' },
    };
  }

  // 10. Database / Admin Portal help (never leak secrets)
  if (/\b(admin|database|portal|password|unlock)\b/i.test(lower)) {
    return {
      reply: hi
        ? `Database Portal (/admin) aapke server par configured database ya admin password se unlock hota hai. Main security ki wajah se passwords ya API keys show nahi kar sakta. Agar aap first time open kar rahe hain aur koi env password set nahi hai, toh aap apna password wahin create kar sakte hain.`
        : `The Database Portal (/admin) unlocks using your configured server database or admin password. For security I cannot display passwords or API keys.`,
      link: { label: 'Open Database Portal', path: '/admin' },
    };
  }

  // 11. Real catalog product search recommendations (with optional budget!)
  const filtered = budget
    ? matchingProducts.filter((p) => p.price <= budget)
    : matchingProducts;

  if (filtered.length > 0) {
    const top = filtered.slice(0, 4);
    const lines = top.map(
      (p) =>
        `• ${p.name} — ₹${p.price.toLocaleString('en-IN')}${
          p.originalPrice && p.originalPrice > p.price
            ? ` (MRP ₹${p.originalPrice.toLocaleString('en-IN')})`
            : ''
        } · ${p.rating}★`,
    );
    const first = top[0];
    return {
      reply: hi
        ? `${budget ? `₹${budget.toLocaleString('en-IN')} ke andar ` : ''}yeh top Kartx products match hue hain:\n${lines.join('\n')}\n\nNote: ₹200+ orders par FREE delivery hai! Kisi bhi product par click karke details dekhein.`
        : `Top matching products from our 10,000+ catalog${budget ? ` under ₹${budget.toLocaleString('en-IN')}` : ''}:\n${lines.join('\n')}\n\nOrders ₹200+ get FREE delivery!`,
      link:
        top.length === 1
          ? { label: `View ${first.name.slice(0, 28)}`, path: `/product/${first.id}` }
          : { label: 'Browse All Matching Products', path: `/shop?search=${encodeURIComponent(msg.slice(0, 40))}` },
    };
  }

  // 12. Friendly general fallback
  return {
    reply: hi
      ? `Kartx par 10,000+ products (Electronics, Fashion, Home, Beauty, Sports, Books, Toys, Grocery, Accessories) available hain! Aap mujhe kisi product ka naam ya budget (jaise "headphones under 2000"), order tracking, coupons, delivery/GST fees, reseller hub, ya apna 6-digit pincode bhej sakte hain.`
      : `Kartx has 10,000+ products across 9 categories (Electronics, Fashion, Home, Beauty, Sports, Books, Toys, Grocery & Accessories). Try asking for a product & budget (e.g., "headphones under 2000"), delivery/GST fees, coupons, order tracking, reselling, or your 6-digit pincode!`,
    link: { label: 'Explore 10,000+ Products', path: '/shop' },
  };
}
