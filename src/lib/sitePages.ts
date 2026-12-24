export interface PolicyPageDefault {
  slug: PolicySlug;
  title: string;
  subtitle: string;
  contentHtml: string;
}

export type PolicySlug =
  | 'privacy-policy'
  | 'terms'
  | 'shipping-policy'
  | 'refund-policy'
  | 'cookie-policy';

export const POLICY_SLUGS: PolicySlug[] = [
  'privacy-policy',
  'terms',
  'shipping-policy',
  'refund-policy',
  'cookie-policy',
];

export const DEFAULT_SITE_PAGES: PolicyPageDefault[] = [
  {
    slug: 'privacy-policy',
    title: 'Privacy Policy',
    subtitle: 'How Kartx collects, uses, stores, and protects your personal information.',
    contentHtml: `
<section id="information-we-collect">
  <h2>1. Information We Collect</h2>
  <p>When you browse, sign in, or place an order on Kartx, we collect only the information required to deliver a smooth and secure shopping experience:</p>
  <ul>
    <li><strong>Account &amp; Profile Details:</strong> Full name, email address, optional contact phone number, and profile photo if provided via Google Sign-In or Apple Sign-In.</li>
    <li><strong>Delivery Information:</strong> Shipping addresses, landmark instructions, PIN codes, city/state, and optional pinned map coordinates used strictly for accurate delivery routing.</li>
    <li><strong>Order &amp; Activity Records:</strong> Items in your cart, wishlist, loyalty points balance, referral codes, product reviews, support tickets, and optional Help Center call recordings you explicitly submit.</li>
    <li><strong>Payment Metadata:</strong> Razorpay order ID, payment ID, verification status, and total INR amount.</li>
  </ul>
  <div class="callout">
    <strong>Payment Security Guarantee:</strong> All card numbers, UPI IDs, net banking credentials, and wallet details are processed directly by <strong>Razorpay</strong>. Kartx servers <strong>never see, collect, or store</strong> your sensitive payment instrument details.
  </div>
</section>

<section id="how-we-use-information">
  <h2>2. How We Use Your Information</h2>
  <p>We use the information you share strictly for legitimate storefront operations:</p>
  <ul>
    <li>Authenticate your account, sync your shopping cart and wishlist across devices, and manage loyalty rewards.</li>
    <li>Verify Razorpay payments using server-side HMAC-SHA256 signatures before marking orders as paid.</li>
    <li>Dispatch order confirmations, shipping updates, Out for Delivery alerts, and GST-style PDF invoices.</li>
    <li>Respond to customer support requests raised via the Help Center or Contact page.</li>
    <li>Prevent fraud, duplicate review abuse, and unauthorized access to user-scoped records.</li>
  </ul>
</section>

<section id="data-storage">
  <h2>3. Data Storage &amp; Protection</h2>
  <p>Your account and order records are stored using industry-standard cloud infrastructure:</p>
  <ul>
    <li><strong>Database Storage:</strong> Structured records (users, cart, orders, reviews, addresses, help tickets, and policy pages) are stored in PostgreSQL / <strong>Supabase</strong> with Row Level Security (RLS) so customers can only read and modify their own private data.</li>
    <li><strong>Authentication:</strong> Identity management, Google Sign-In, Apple Sign-In, and Email/Password sign-in are securely handled by <strong>Firebase Authentication</strong>.</li>
    <li><strong>Call Recordings:</strong> Audio submitted during Help Center support calls is stored privately and accessible only to the submitting customer and authorized administrators.</li>
  </ul>
</section>

<section id="cookies-storage">
  <h2>4. Cookies &amp; Local Storage</h2>
  <p>Kartx uses lightweight cookies and browser <code>localStorage</code> to remember your dark mode preference, currency selection (INR/USD), recently viewed products, compare list, and active guest browsing session. For full details, visit our <a href="/cookie-policy">Cookie Policy</a>.</p>
</section>

<section id="third-party-services">
  <h2>5. Third-Party Services</h2>
  <p>To automate payments, notifications, and live delivery maps, Kartx integrates with carefully selected third-party providers:</p>
  <ul>
    <li><strong>Razorpay:</strong> PCI-DSS compliant payment processing and signature verification in INR.</li>
    <li><strong>Resend:</strong> Automated transactional email confirmations and status alerts.</li>
    <li><strong>Fast2SMS (and Twilio fallback):</strong> Transactional SMS updates for order placement and delivery milestones.</li>
    <li><strong>CallMeBot (and WhatsApp Cloud API):</strong> Optional WhatsApp order notification alerts.</li>
    <li><strong>OpenStreetMap &amp; OSRM:</strong> Free, key-less map tiles and driving-route calculations for live courier tracking.</li>
  </ul>
</section>

<section id="your-rights">
  <h2>6. Your Rights &amp; Data Control</h2>
  <p>You retain full control over your Kartx personal data:</p>
  <ul>
    <li>View and edit your name, phone number, address, and avatar anytime from your <a href="/profile">Profile page</a>.</li>
    <li>Edit or delete your product reviews directly from the product page.</li>
    <li>Request account data export or deletion by raising a ticket in the <a href="/help-center">Help Center</a>.</li>
    <li>Opt out of promotional messages while continuing to receive essential order/payment receipts.</li>
  </ul>
</section>

<section id="contact-us">
  <h2>7. Contact Us</h2>
  <p>If you have questions about this Privacy Policy or how your data is handled, reach our privacy team at <strong>support@kartx.store</strong> or submit a request via <a href="/contact">Contact Us</a>.</p>
  <p>Kartx Fulfillment Hub · Navrangpura Tech Corridor, Ahmedabad, Gujarat 380009, India.</p>
</section>
`.trim(),
  },
  {
    slug: 'terms',
    title: 'Terms & Conditions',
    subtitle: 'Clear rules governing your access to and purchases from Kartx.',
    contentHtml: `
<section id="acceptance-of-terms">
  <h2>1. Acceptance of Terms</h2>
  <p>By accessing, browsing, or placing an order on <strong>Kartx</strong> ("Shop Smart. Live Better."), you agree to be bound by these Terms &amp; Conditions, our Privacy Policy, Shipping Policy, and Return &amp; Refund Policy. If you do not agree with any part of these terms, please refrain from using the storefront.</p>
  <div class="callout">
    <strong>Key Summary:</strong> All prices are displayed in INR (with optional USD display conversion), orders enter fulfillment only after server-verified Razorpay payment, and disputes are governed by the laws of India.
  </div>
</section>

<section id="account-registration">
  <h2>2. Account Registration &amp; Security</h2>
  <p>You may browse Kartx as a guest, but creating an account (via Google Sign-In, Apple Sign-In, or Email/Password) is required to place orders, save wishlists, write reviews, or earn loyalty points. You are responsible for maintaining the confidentiality of your account credentials and for all activity conducted under your login.</p>
</section>

<section id="order-and-payment">
  <h2>3. Orders &amp; Payment Verification</h2>
  <p>Placing an item in your cart does not reserve inventory. An order is formally accepted only when:</p>
  <ul>
    <li>Stock availability is verified on the server at checkout.</li>
    <li>Razorpay completes the transaction and Kartx verifies the cryptographic <strong>HMAC-SHA256 payment signature</strong>.</li>
    <li>You receive an Order Confirmation ID and live Tracking ID.</li>
  </ul>
  <div class="callout">
    <strong>Failed or Cancelled Payments:</strong> If a payment fails or is cancelled in the Razorpay modal, your order stays marked as pending/failed and no items are dispatched. Any debited funds are automatically reversed by Razorpay per bank timelines.
  </div>
</section>

<section id="pricing-and-availability">
  <h2>4. Pricing, Coupons &amp; Availability</h2>
  <p>All product prices include applicable Indian taxes unless explicitly noted. Cart totals, coupon discounts (such as minimum cart limits and expiry dates), gift wrap charges, and loyalty point redemptions (up to 25% of subtotal) are always recomputed securely on our server. Kartx reserves the right to correct genuine pricing errors or cancel orders affected by sudden stock depletion with a full refund.</p>
</section>

<section id="delivery">
  <h2>5. Delivery &amp; Live Tracking</h2>
  <p>Once dispatched, orders receive a unique tracking ID linked to our OpenStreetMap + OSRM live route view. Estimated delivery timelines vary by Indian PIN code and selected delivery slot. Refer to our <a href="/shipping-policy">Shipping Policy</a> for complete charges and free-delivery thresholds.</p>
</section>

<section id="returns-and-refunds">
  <h2>6. Returns &amp; Refunds</h2>
  <p>Eligible unused products in original packaging may be returned within 14 days of delivery. Refunds are credited exclusively back to the original Razorpay payment method after quality inspection. See our <a href="/refund-policy">Return &amp; Refund Policy</a> for complete rules.</p>
</section>

<section id="prohibited-conduct">
  <h2>7. Prohibited Conduct</h2>
  <p>Users agree not to engage in any of the following activities on Kartx:</p>
  <ul>
    <li>Manipulating referral codes, coupons, loyalty points, or product reviews.</li>
    <li>Submitting false, abusive, defamatory, or spam content in reviews, Q&amp;A, or support calls.</li>
    <li>Attempting to bypass authentication, Row Level Security, rate limits, or server-side payment checks.</li>
    <li>Using automated scrapers or bots to disrupt storefront availability.</li>
  </ul>
</section>

<section id="intellectual-property">
  <h2>8. Intellectual Property</h2>
  <p>All Kartx branding, logos, interface designs, copy, graphics, and software code are protected by applicable copyright and trademark laws. Product brand names and trademarks belong to their respective owners and are used purely for identification.</p>
</section>

<section id="limitation-of-liability">
  <h2>9. Limitation of Liability</h2>
  <p>To the fullest extent permitted by law, Kartx shall not be liable for indirect, incidental, or consequential damages arising from courier delays outside our control, temporary third-party outages (e.g. SMS/WhatsApp gateways or map tile servers), or misuse of purchased products. Our maximum aggregate liability for any order shall not exceed the amount actually paid for that order.</p>
</section>

<section id="governing-law">
  <h2>10. Governing Law &amp; Jurisdiction</h2>
  <div class="callout">
    <strong>Governing Law (India):</strong> These Terms &amp; Conditions are governed by and construed in accordance with the laws of <strong>India</strong>. Any disputes arising in connection with Kartx shall be subject to the exclusive jurisdiction of the courts in Ahmedabad, Gujarat, India.
  </div>
</section>

<section id="contact">
  <h2>11. Contact</h2>
  <p>For legal notices or policy questions, email <strong>support@kartx.store</strong> or write to us through the <a href="/contact">Contact Us</a> page.</p>
</section>
`.trim(),
  },
  {
    slug: 'shipping-policy',
    title: 'Shipping Policy',
    subtitle: 'Delivery timelines, free delivery threshold, live map tracking, and gift wrap options.',
    contentHtml: `
<section id="free-delivery">
  <h2>1. Free Delivery Threshold &amp; Shipping Charges</h2>
  <div class="callout">
    <strong>Free Standard Delivery:</strong> Enjoy <strong>FREE delivery</strong> across India on all orders of <strong>₹999 or more</strong>.
  </div>
  <ul>
    <li><strong>Orders ₹999 &amp; above:</strong> ₹0 (Free Standard Shipping)</li>
    <li><strong>Orders below ₹999:</strong> Flat ₹49 standard shipping fee (shown clearly at checkout before payment).</li>
    <li><strong>Optional Gift Wrap:</strong> Premium protective gift wrapping with a personalized message card is available at checkout for a nominal fee (displayed live in your cart summary).</li>
  </ul>
</section>

<section id="delivery-timelines">
  <h2>2. Estimated Delivery Timelines</h2>
  <p>Orders placed before 2:00 PM IST are typically packed the same business day from our Ahmedabad fulfillment hub:</p>
  <ul>
    <li><strong>Metro Cities (Mumbai, Delhi NCR, Bengaluru, Hyderabad, Chennai, Pune, Ahmedabad, Kolkata):</strong> 2–4 business days.</li>
    <li><strong>Tier-2 &amp; Tier-3 Cities:</strong> 4–6 business days.</li>
    <li><strong>Remote / North-East / Island PIN Codes:</strong> 5–8 business days depending on courier connectivity.</li>
  </ul>
</section>

<section id="delivery-slots">
  <h2>3. Preferred Delivery Slots</h2>
  <p>During checkout, you can pick a preferred delivery window where supported:</p>
  <ul>
    <li><strong>Morning Slot:</strong> 9:00 AM – 12:00 PM</li>
    <li><strong>Afternoon Slot:</strong> 12:00 PM – 4:00 PM</li>
    <li><strong>Evening Slot:</strong> 4:00 PM – 8:00 PM</li>
    <li><strong>Standard All-Day Delivery:</strong> Fastest available courier arrival.</li>
  </ul>
</section>

<section id="live-tracking">
  <h2>4. Live Map Tracking</h2>
  <p>Every confirmed order automatically receives a unique <strong>Tracking ID</strong> (format: <code>KRT-XXXXXXXX</code>). Open it from <a href="/orders">My Orders</a> to watch:</p>
  <ul>
    <li>Real-time courier progression along the actual road route powered by <strong>OpenStreetMap + OSRM</strong>.</li>
    <li>Dynamic ETA updates in minutes and pulsing live courier marker.</li>
    <li>Automated Email, SMS, and WhatsApp alerts when your package moves to <em>Out for Delivery</em> and <em>Delivered</em>.</li>
  </ul>
</section>

<section id="gift-wrap">
  <h2>5. Gift Wrap &amp; Safe Packaging</h2>
  <p>When you toggle <strong>Gift Wrap</strong> at checkout, our team encloses your items in signature Kartx matte wrap with shock-absorbent cushioning and prints your custom gift message. Price tags are omitted from the gift slip inside the box.</p>
</section>

<section id="delays-and-support">
  <h2>6. Failed Attempts &amp; Delays</h2>
  <p>If a delivery attempt is missed, our courier partner makes up to two additional attempts over the next 48 hours. Weather events, public holidays, or incomplete PIN codes may extend transit slightly. Need help with a shipment? Raise a ticket in the <a href="/help-center">Help Center</a>.</p>
</section>
`.trim(),
  },
  {
    slug: 'refund-policy',
    title: 'Return & Refund Policy',
    subtitle: 'Hassle-free returns, eligibility rules, Razorpay refunds, and support process.',
    contentHtml: `
<section id="return-window">
  <h2>1. Return Window</h2>
  <div class="callout">
    <strong>14-Day Return Window:</strong> Most unused products delivered by Kartx can be returned or replaced within <strong>14 calendar days</strong> of the delivery date.
  </div>
  <p>To initiate a return smoothly, please ensure the item is kept in its original condition with tags, manuals, warranty cards, and manufacturer packaging intact.</p>
</section>

<section id="eligible-items">
  <h2>2. Eligible Items</h2>
  <ul>
    <li>Defective, damaged-in-transit, or dead-on-arrival electronics and accessories.</li>
    <li>Wrong product, size, or color received compared to your confirmed order.</li>
    <li>Unopened, unused fashion, home &amp; kitchen, and accessory products within 14 days.</li>
    <li>Missing parts or accessories reported within 48 hours of delivery.</li>
  </ul>
</section>

<section id="ineligible-items">
  <h2>3. Non-Returnable / Ineligible Items</h2>
  <ul>
    <li>Personal care, skincare, and hygiene products once unsealed or opened.</li>
    <li>Physical damage, liquid spills, or tampering caused after delivery.</li>
    <li>Books showing heavy creases, markings, or missing pages.</li>
    <li>Orders marked as final clearance or custom gift-wrapped notes/add-on wrap fees.</li>
  </ul>
</section>

<section id="refund-method">
  <h2>4. Refund Method</h2>
  <div class="callout">
    <strong>Original Payment Method via Razorpay:</strong> All approved refunds are initiated strictly back to the <strong>original payment source via Razorpay</strong> (UPI, credit/debit card, net banking, or wallet). Cash refunds are not issued for online payments.
  </div>
  <p>Loyalty points redeemed on a refunded order are restored to your Kartx Rewards balance once the return passes inspection.</p>
</section>

<section id="refund-timeline">
  <h2>5. Refund Timeline</h2>
  <ul>
    <li><strong>Pickup &amp; Quality Check:</strong> 2–4 business days after your return request is approved.</li>
    <li><strong>Refund Initiation:</strong> Within 24 hours after quality verification passes.</li>
    <li><strong>Bank / UPI Credit:</strong> 5–7 business days for credit/debit cards and net banking; 1–3 business days for most UPI apps (subject to your bank).</li>
  </ul>
</section>

<section id="how-to-request">
  <h2>6. How to Raise a Return or Refund Request</h2>
  <ol>
    <li>Open the <a href="/help-center">Help Center</a> while signed in to your Kartx account.</li>
    <li>Submit a support ticket with your <strong>Order ID</strong>, reason for return, and photos (if damaged/wrong item).</li>
    <li>Alternatively, use the Help Center's live call feature to speak with our support team—calls are auto-recorded so your request is safely documented.</li>
    <li>Our operations team reviews requests within 24 hours and sends confirmation via Email and SMS.</li>
  </ol>
</section>
`.trim(),
  },
  {
    slug: 'cookie-policy',
    title: 'Cookie Policy',
    subtitle: 'Transparency on cookies, localStorage, and third-party scripts used by Kartx.',
    contentHtml: `
<section id="what-are-cookies">
  <h2>1. What Are Cookies &amp; Browser Storage?</h2>
  <p>Cookies are small text files stored by your browser when you visit a website. Alongside cookies, modern web apps like Kartx also use browser <code>localStorage</code> and Service Worker caches to deliver fast performance, offline reliability, and personalized preferences.</p>
</section>

<section id="types-of-cookies">
  <h2>2. Types of Cookies We Use</h2>
  <ul>
    <li><strong>Strictly Necessary / Auth Storage:</strong> Keeps you securely signed in with Firebase Authentication and protects against unauthorized session tampering.</li>
    <li><strong>Functional Preferences:</strong> Remembers UI choices like Dark/Light theme and INR/USD currency display so you don't have to reset them on every visit.</li>
    <li><strong>Shopping &amp; Personalization:</strong> Tracks your recently viewed products and side-by-side comparison list locally on your device.</li>
    <li><strong>Security &amp; Verification:</strong> Temporary session tokens used by Google and Apple OAuth providers during sign-in to prevent unauthorized requests.</li>
  </ul>
</section>

<section id="local-storage">
  <h2>3. How Kartx Uses localStorage</h2>
  <div class="callout">
    <strong>Zero Invasive Ad Tracking:</strong> Kartx does <strong>not</strong> sell your browsing history or deploy third-party advertising trackers. All client-side storage serves core storefront usability.
  </div>
  <ul>
    <li><code>kartx-theme</code> — Persists your Dark Mode or Light Mode preference.</li>
    <li><code>kartx-currency</code> — Stores your preferred display currency (INR or USD).</li>
    <li><code>kartx-compare</code> — Saves up to 3 product IDs selected for side-by-side comparison.</li>
    <li><code>kartx-recent</code> — Stores your last 6 recently viewed products for the Home page row.</li>
    <li><code>kartx-guest</code> — Remembers when you choose "Continue as Guest" to browse without signing in.</li>
  </ul>
  <p>Note: Your actual <strong>shopping cart</strong>, wishlist, addresses, and orders are stored securely in our server database tied to your authenticated account—never solely in local cookies.</p>
</section>

<section id="third-party-cookies">
  <h2>4. Third-Party Cookies</h2>
  <p>Some integrated services may set their own functional cookies when you interact with them:</p>
  <ul>
    <li><strong>Firebase Auth, Google Sign-In &amp; Apple Sign-In:</strong> OAuth session verification and account security during login.</li>
    <li><strong>Razorpay Checkout:</strong> Fraud prevention and payment session integrity inside the checkout modal.</li>
    <li><strong>OpenStreetMap / OSRM:</strong> Tile caching for smooth map panning on the live order tracking page.</li>
  </ul>
</section>

<section id="how-to-disable">
  <h2>5. How to Disable or Clear Cookies</h2>
  <p>You can manage or delete cookies and site data anytime through your browser settings (Chrome, Firefox, Safari, or Edge → Settings → Privacy &amp; Security → Clear browsing data). Please note that disabling strictly necessary cookies or local storage may prevent Firebase sign-in (Google, Apple, or Email) or theme persistence from working properly.</p>
</section>
`.trim(),
  },
];

export function getDefaultSitePage(slug: string): PolicyPageDefault | undefined {
  return DEFAULT_SITE_PAGES.find((p) => p.slug === slug);
}

const ALLOWED_TAGS = new Set([
  'section',
  'div',
  'h2',
  'h3',
  'h4',
  'p',
  'ul',
  'ol',
  'li',
  'strong',
  'em',
  'b',
  'i',
  'code',
  'a',
  'br',
  'hr',
  'blockquote',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
]);

function isSafeHref(raw: string): boolean {
  const v = raw.trim();
  if (!v) return false;
  if (v.startsWith('/') || v.startsWith('#')) return true;
  try {
    const parsed = new URL(v);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

/**
 * Strict client-side DOMParser HTML allowlist sanitizer for admin-editable policy content.
 * Strips scripts, iframes, styles, event handlers, and unsafe URLs before rendering.
 */
export function sanitizePolicyHtml(rawHtml: string): string {
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return rawHtml.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+="[^"]*"/gi, '');
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');

  const cleanNode = (node: Element) => {
    const children = Array.from(node.children);
    for (const el of children) {
      const tag = el.tagName.toLowerCase();
      if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'object' || tag === 'embed') {
        el.remove();
        continue;
      }
      if (!ALLOWED_TAGS.has(tag)) {
        const text = doc.createTextNode(el.textContent ?? '');
        el.replaceWith(text);
        continue;
      }
      // Strip all attributes except safe allowlist
      const attrs = Array.from(el.attributes);
      for (const attr of attrs) {
        const name = attr.name.toLowerCase();
        if (name === 'id' && /^[-a-z0-9_]+$/i.test(attr.value)) continue;
        if (name === 'class' && attr.value.trim() === 'callout') continue;
        if (tag === 'a' && name === 'href' && isSafeHref(attr.value)) continue;
        el.removeAttribute(attr.name);
      }
      if (tag === 'a' && el.getAttribute('href')?.startsWith('http')) {
        el.setAttribute('rel', 'noopener noreferrer');
        el.setAttribute('target', '_blank');
      }
      cleanNode(el);
    }
  };

  cleanNode(doc.body);
  return doc.body.innerHTML;
}

export interface PolicyTocItem {
  id: string;
  label: string;
}

export function extractPolicyToc(sanitizedHtml: string): PolicyTocItem[] {
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') return [];
  const doc = new DOMParser().parseFromString(sanitizedHtml, 'text/html');
  const items: PolicyTocItem[] = [];
  const headings = Array.from(doc.querySelectorAll('h2, h3'));
  headings.forEach((h, idx) => {
    const parentSection = h.closest('section');
    const id = h.id || parentSection?.id || `section-${idx + 1}`;
    const label = (h.textContent ?? '').trim();
    if (label) items.push({ id, label });
  });
  return items;
}
