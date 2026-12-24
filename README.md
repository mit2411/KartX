# Kartx — Shop Smart. Live Better.

Production-grade full-stack e-commerce storefront with real-time live reviews, automated Email/SMS/WhatsApp workflows, live OpenStreetMap courier tracking, a Help Center with automatic voice-call recording, and a 16-tab Developer/Admin Portal.

## Live Architecture

- **Frontend**: React 19 (Vite) + Tailwind CSS + Framer Motion + Recharts + Leaflet/OSRM + jsPDF
- **Backend**: Node.js + Express (`server.ts`) with Server-Sent Events (SSE) for real-time reviews, tracking, notifications, and admin alerts
- **Database**: PostgreSQL (20 tables via Drizzle ORM on Cloud SQL in live preview; standalone `supabase/schema.sql` with RLS + Realtime included for Supabase)
- **Authentication**: Firebase Auth (`sigma-territory-hn2tx`) — Google Sign-In, Apple Sign-In, Email/Password
- **Payments**: Razorpay INR checkout with HMAC-SHA256 verification
- **Netlify Deliverables**: `netlify.toml` + `netlify/functions/{create-razorpay-order,verify-razorpay-payment,admin-data,notify-order,review-alert}.mjs`

## Setup & Environment Variables

Copy `.env.example` to `.env` and populate your credentials (never commit real secrets):

- `DATABASE_URL` — PostgreSQL connection string
- `VITE_FIREBASE_*` — Firebase Console Web App config ([Open Firebase Console](https://console.firebase.google.com/project/sigma-territory-hn2tx/settings/general))
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `VITE_RAZORPAY_KEY_ID` — Razorpay test/live keys
- `ADMIN_PASSWORD` — Password for unlocking `/admin` via the subtle triple-line (`☰`) icon at the bottom-right of the footer (verified server-side with a 60s lockout after 3 failed attempts)
- `SUPABASE_SERVICE_ROLE_KEY` — Server-side-only Supabase key used by `netlify/functions/admin-data.mjs` to query and manage all 16 tables safely (never expose to client code)
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` — Public Supabase project URL and anon key for client Realtime & catalog reads
- `ADMIN_EMAIL`, `ADMIN_PHONE`, `ADMIN_WHATSAPP` — Admin recipients copied on automated alerts
- `RESEND_API_KEY`, `RESEND_FROM_EMAIL` — Transactional emails via Resend
- `FAST2SMS_API_KEY` or `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_PHONE_NUMBER` — SMS alerts
- `WHATSAPP_CLOUD_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` or `CALLMEBOT_API_KEY` — WhatsApp alerts

## Key Workflows

1. **Real-Time Live Reviews (`/product/:id`)**: Public SSE stream syncs review inserts, edits, and deletes instantly across open tabs with spring animations, live average rating recalculation, duplicate-review prevention, admin alerts, and admin notifications.
2. **Automatic Map Tracking (`/track/:trackingId`)**: 5-second simulated courier progression updates both `order_tracking` and `tracking_sessions` (`courier_lat`, `courier_lng`, `eta_minutes`) and dispatches SMS/Email alerts on `Out for Delivery` and `Delivered`.
3. **Automated Call Support & Help Center (`/help-center`)**: Click **Call Support** to open an in-browser Call Modal with pulsing rings, automatic `MediaRecorder` microphone recording, live timer, mute/speaker/end controls, and a rule-based instant auto-reply assistant (Order Tracking, Refund/Return, Payment/Razorpay, Delivery, Cancel, Help/Agent) with typing dots — zero paid APIs needed. Ending a call automatically saves the recording, creates a `help_tickets` row (`status: "auto-created from call"`), inserts an `admin_alerts` row (`type: "call"`), rings the live Admin bell, and optionally emails/WhatsApps the admin if env vars exist. Past calls appear under **My Calls** and inside **Admin Portal → `call_recordings`**.
4. **Private Database Portal (`/admin`)**: Click the separate **Database** icon (or subtle triple-line `☰` icon) at the bottom-right of the footer. On first launch (when no `ADMIN_PASSWORD` env var is set), set your own custom password right in the modal (encrypted with salted `scrypt` in `app_settings`). Anytime inside `/admin`, click **Password** in the header to change it. Wrong passwords lock for 60 seconds after 3 tries. View and manage all 16 Supabase tables plus Analytics, Q&A, and Site Pages.

## Supabase Call Recordings Bucket & Policies SQL

To store call audio directly in Supabase Storage when deploying on Netlify/Supabase, run this once in **Supabase SQL Editor** (also saved at `supabase/help-call-upgrade.sql`). Note: in the live AI Studio preview, recordings automatically fall back to encrypted database storage if Supabase Storage is not configured.

```sql
ALTER TABLE public.call_recordings ADD COLUMN IF NOT EXISTS transcript_keywords text DEFAULT '';
ALTER TABLE public.call_recordings ADD COLUMN IF NOT EXISTS ticket_id bigint REFERENCES public.help_tickets(id) ON DELETE SET NULL;
ALTER TABLE public.call_recordings ADD COLUMN IF NOT EXISTS recording_url text;
ALTER TABLE public.call_recordings ADD COLUMN IF NOT EXISTS duration_seconds integer DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Create "call-recordings" bucket (public URL or switch public=false for signed URLs)
INSERT INTO storage.buckets (id, name, public)
VALUES ('call-recordings', 'call-recordings', true)
ON CONFLICT (id) DO NOTHING;

-- Allow authenticated users to upload recordings
CREATE POLICY "Allow authenticated call recording uploads"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'call-recordings');

CREATE POLICY "Allow reading call recordings"
ON storage.objects FOR SELECT
TO authenticated, anon
USING (bucket_id = 'call-recordings');
```

## Private Admin Portal & Netlify Env Vars

- In the live **AI Studio** preview, `/admin` reads from the Express backend (`/api/admin/unlock` & `/api/admin/analytics`).
- On **Netlify**, `/netlify/functions/admin-data.mjs` handles password verification and CRUD across all 16 Supabase tables using `SUPABASE_SERVICE_ROLE_KEY` (server-side only, bypassing RLS safely).
- Set these environment variables in **Netlify → Site settings → Environment variables**:
  - `ADMIN_PASSWORD` (strong secret password; never prefixed with `VITE_`)
  - `SUPABASE_SERVICE_ROLE_KEY` (never prefixed with `VITE_`)
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`
  - Optional comms/payments: `RESEND_API_KEY`, `FAST2SMS_API_KEY`, `CALLMEBOT_API_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `VITE_RAZORPAY_KEY_ID`

## Apple Sign-In Setup (Firebase)

Kartx uses Firebase `OAuthProvider("apple.com")` with `signInWithPopup` (scopes: `email`, `name`). Phone OTP login has been completely removed; phone numbers are collected only as optional contact information in user profiles and checkout.

To enable Apple Sign-In:

1. Open [Firebase Console → Authentication → Sign-in method](https://console.firebase.google.com/project/sigma-territory-hn2tx/authentication/providers) and **enable Apple**.
2. In the Apple provider settings, enter your **Service ID**, **Apple Team ID**, **Key ID**, and **Private Key** from your Apple Developer account.
3. Go to **Authentication → Settings → Authorized domains** and add `localhost`, your AI Studio preview domain, and your Netlify production domain (e.g. `your-site.netlify.app`).
4. Note: Configuring Sign in with Apple requires an active **Apple Developer Program** membership ($99/year). Until the provider is enabled in Firebase, clicking **Sign in with Apple** safely displays a toast message (`"Apple Sign-In not configured yet"`) instead of crashing.

## Supabase 45-Product Catalog & Admin Portal SQL

Run this once in your **Supabase SQL Editor** (also saved at `supabase/seed-45-products.sql`). It adds any missing columns (`mrp`, `discount_percent`), ensures `admin_alerts` exists, and seeds all **9 categories** and **45 products** idempotently:

```sql
-- 1. Missing columns / tables check
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS mrp integer;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS discount_percent integer DEFAULT 0;
CREATE TABLE IF NOT EXISTS public.admin_alerts (
  id bigserial PRIMARY KEY,
  type text NOT NULL,
  reference_id bigint,
  message text NOT NULL,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Seed 9 Categories
INSERT INTO public.categories (name, slug, image_url, description) VALUES
  ('Electronics', 'electronics', '/src/assets/images/product_headphones_1798092099610.jpg', 'Headphones, smartwatches, power banks, speakers, and mechanical keyboards.'),
  ('Fashion', 'fashion', '/src/assets/images/product_casual_shirt_1798094396093.jpg', 'Shirts, watches, sneakers, jackets, and everyday Indian wardrobe staples.'),
  ('Home', 'home', '/src/assets/images/product_pressure_cooker_1798094398508.jpg', 'Bottles, pillows, cookware, coffee makers, and smart desk lamps.'),
  ('Books', 'books', '/src/assets/images/product_book_habits_1798094398979.jpg', 'Bestsellers on habits, finance, strategy, and personal growth.'),
  ('Accessories', 'accessories', '/src/assets/images/product_sunglasses_1798096303470.jpg', 'Backpacks, TWS earbuds, polarized sunglasses, wallets, and sleeves.'),
  ('Beauty', 'beauty', '/src/assets/images/product_skincare_set_1798093165144.jpg', 'Daily skincare sets, serums, sunscreen, perfumes, and grooming kits.'),
  ('Sports', 'sports', '/src/assets/images/product_sneakers_1798093164206.jpg', 'Running shoes, yoga mats, dumbbells, cricket gear, and hydration.'),
  ('Toys', 'toys', '/src/assets/images/product_keyboard_1798092098248.jpg', 'Building blocks, RC cars, board games, puzzles, and desk collectibles.'),
  ('Grocery', 'grocery', '/src/assets/images/product_coffee_maker_1798093163834.jpg', 'Artisan coffee, raw honey, almonds, olive oil, and organic pantry staples.')
ON CONFLICT (slug) DO NOTHING;

-- 3. Seed 45 Products
INSERT INTO public.products (slug, name, description, price, original_price, mrp, discount_percent, image_url, stock, category, specs, rating, review_count, is_featured) VALUES
  ('boat-rockerz-450-headphones', 'boAt Rockerz 450 Bluetooth Headphones', 'Wireless on-ear headphones with 40mm dynamic drivers, plush padded ear cushions, up to 15 hours playback, dual connectivity (Bluetooth & AUX), and lightweight foldable build.', 1499, 3990, 3990, 62, '/src/assets/images/product_headphones_1798092099610.jpg', 34, 'Electronics', '40mm drivers · 15 hr playback · Bluetooth 5.0 · AUX · 168 g', 4.5, 128, true),
  ('noise-colorfit-pro-4-smartwatch', 'Noise ColorFit Pro 4 Smartwatch', '1.72-inch TruView display smartwatch with Bluetooth calling, digital crown navigation, 100 sports modes, 24x7 heart-rate & SpO2 monitoring, and IP68 water resistance.', 2999, 5999, 5999, 50, '/src/assets/images/product_smartwatch_1798093164947.jpg', 22, 'Electronics', '1.72" HD Display · BT Calling · 100 Sports Modes · IP68', 4.4, 94, true),
  ('mi-power-bank-20000mah', 'Mi Power Bank 20000mAh', 'High-capacity 20000mAh lithium-polymer power bank featuring 18W fast charging, triple output ports, low-power charging mode for wearables, and 12-layer circuit protection.', 1799, 2799, 2799, 36, '/src/assets/images/product_powerbank_1798094395448.jpg', 41, 'Electronics', '20000mAh · 18W Fast Charge · USB-C + Dual USB-A · 434 g', 4.6, 212, true),
  ('boat-stone-350-speaker', 'boAt Stone 350 Speaker', 'Portable 10W RMS Bluetooth speaker with rich acoustic bass, IPX7 water resistance, TWS stereo pairing, and up to 12 hours of nonstop playback.', 1799, 3490, 3490, 48, '/src/assets/images/product_speaker_1798092100088.jpg', 28, 'Electronics', '10W RMS · IPX7 Waterproof · 12 hr playback · Type-C Charge', 4.6, 164, true),
  ('keychron-k2-mechanical-keyboard', 'Keychron K2 Wireless Mechanical Keyboard', 'Compact 75% hot-swappable mechanical keyboard with tactile brown switches, warm white backlight, dual Bluetooth/wired USB-C connectivity, and Mac/Windows keycaps.', 6999, 9999, 9999, 30, '/src/assets/images/product_keyboard_1798092098248.jpg', 15, 'Electronics', '75% Layout · Hot-Swap Switches · Bluetooth 5.1 · 4000mAh Battery', 4.8, 248, true),
  ('allen-solly-mens-casual-shirt', 'Allen Solly Casual Shirt', 'Slim-fit 100% breathable cotton casual button-down shirt in classic navy check. Finished with a clean spread collar, curved hem, and soft enzyme wash for all-day comfort.', 1299, 2299, 2299, 43, '/src/assets/images/product_casual_shirt_1798094396093.jpg', 29, 'Fashion', '100% Cotton · Slim Fit · Full Sleeve · Machine Wash', 4.3, 76, true),
  ('fastrack-analog-watch', 'Fastrack Analog Watch', 'Modern analog wristwatch combining a deep navy sunray dial, orange second hand, brushed stainless steel case, date window, and supple brown leather strap.', 1995, 3295, 3295, 39, '/src/assets/images/product_analog_watch_1798094398054.jpg', 19, 'Fashion', 'Quartz · 5 ATM Water Resistant · Leather Strap · 2 Yr Warranty', 4.5, 64, true),
  ('puma-running-shoes', 'Puma Running Shoes', 'Lightweight everyday road running shoes engineered with a breathable mesh upper, SoftFoam+ cushioned footbed, and responsive rubber outsole for daily comfort.', 2499, 5499, 5499, 55, '/src/assets/images/product_sneakers_1798093164206.jpg', 18, 'Fashion', 'SoftFoam+ insole · Breathable upper · Anti-slip rubber sole', 4.6, 112, true),
  ('levis-denim-trucker-jacket', 'Levi''s Classic Denim Jacket', 'Iconic indigo mid-wash cotton denim trucker jacket with copper shank buttons, dual chest flap pockets, adjustable waist tabs, and reinforced double stitching.', 3299, 5499, 5499, 40, 'https://images.unsplash.com/photo-1576995853123-5a10305d93c0?w=800', 14, 'Fashion', '100% Heavy Cotton Denim · Regular Fit · Machine Wash Cold', 4.7, 142, false),
  ('us-polo-cotton-hoodie', 'U.S. Polo Assn. Fleece Hoodie', 'Ultra-soft brushed fleece pullover hoodie crafted in rich cotton blend with kangaroo pocket, ribbed cuffs, and subtle embroidered chest crest for cozy layering.', 1899, 3499, 3499, 46, 'https://images.unsplash.com/photo-1556821840-3a63f95609a7?w=800', 31, 'Fashion', 'Cotton Fleece · Drawstring Hood · Regular Fit · Winter Ready', 4.5, 98, false),
  ('milton-thermosteel-bottle', 'Milton Thermosteel Bottle 1L', 'Double-wall vacuum-insulated 1000 ml stainless steel flask with inner copper coating to keep beverages hot or cold for up to 24 hours. Rust-proof and leak-proof.', 899, 1395, 1395, 36, '/src/assets/images/product_steel_bottle_1798094397923.jpg', 52, 'Home', '1000 ml · 24 hr Hot/Cold · 304 Stainless Steel · BPA-free', 4.7, 189, true),
  ('wakefit-orthopedic-pillow', 'Wakefit Orthopedic Memory Foam Pillow', 'Contoured ergonomic memory foam pillow designed to support cervical alignment and relieve neck stiffness, wrapped in a removable breathable quilted cover.', 1499, 2499, 2499, 40, '/src/assets/images/product_ortho_pillow_1798094398676.jpg', 25, 'Home', 'Memory Foam · Cervical Support · Washable Cover · 1 Yr Warranty', 4.6, 87, false),
  ('prestige-pressure-cooker', 'Prestige Svachh Pressure Cooker 5L', 'Induction-compatible polished stainless steel 5-liter pressure cooker with spillage-control lid, metallic safety plug, gasket release system, and stay-cool handles.', 2199, 3695, 3695, 40, '/src/assets/images/product_pressure_cooker_1798094398508.jpg', 16, 'Home', '5 Liters · Induction & Gas · Stainless Steel · 5 Yr Warranty', 4.8, 143, true),
  ('philips-architect-desk-lamp', 'Philips LED EyeCare Desk Lamp', 'Flicker-free minimalist LED study lamp featuring 3 color temperature modes, stepless touch dimming, flexible gooseneck arm, and USB-A charging base.', 1599, 2899, 2899, 45, '/src/assets/images/product_desk_lamp_1798092099269.jpg', 33, 'Home', '9W LED · 3 Color Modes · Touch Dimmer · EyeComfort Certified', 4.6, 174, false),
  ('morphy-richards-coffee-maker', 'Morphy Richards Drip Coffee Maker', '6-cup programmable drip coffee maker with reusable mesh filter, anti-drip carafe valve, keep-warm hot plate, and matte stainless trim for smooth morning brews.', 2499, 4195, 4195, 40, '/src/assets/images/product_coffee_maker_1798093163834.jpg', 19, 'Home', '600W · 6-Cup Carafe · Anti-Drip · 2 Yr Warranty', 4.4, 121, true),
  ('atomic-habits-james-clear', 'Atomic Habits', 'James Clear’s #1 global bestseller revealing a proven framework for building good habits, breaking bad ones, and mastering tiny daily behaviors that compound into remarkable results.', 399, 799, 799, 50, '/src/assets/images/product_book_habits_1798094398979.jpg', 65, 'Books', 'Hardcover · 320 pages · English · Bestseller Edition', 4.9, 412, true),
  ('psychology-of-money-morgan-housel', 'The Psychology of Money', 'Morgan Housel’s timeless lessons on wealth, greed, and happiness told through 19 engaging short stories exploring how people think about money and long-term decisions.', 349, 599, 599, 42, '/src/assets/images/product_book_money_1798094397139.jpg', 72, 'Books', 'Hardcover · 256 pages · English · Jaico Publishing', 4.8, 356, true),
  ('deep-work-cal-newport', 'Deep Work: Rules for Focused Success', 'Cal Newport presents actionable strategies for eliminating distraction, mastering cognitively demanding skills, and doing genuinely meaningful work in a noisy digital world.', 379, 699, 699, 46, 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=800', 48, 'Books', 'Paperback · 304 pages · English · Productivity Classic', 4.7, 289, false),
  ('ikigai-japanese-secret', 'Ikigai: The Japanese Secret', 'Explore the inspiring philosophy of Okinawa’s longest-living residents and learn practical daily habits to uncover purpose, joy, and calm balance in everyday life.', 299, 550, 550, 46, 'https://images.unsplash.com/photo-1512820790803-83ca734da794?w=800', 80, 'Books', 'Hardcover · 208 pages · English · Penguin Edition', 4.6, 514, false),
  ('rich-dad-poor-dad', 'Rich Dad Poor Dad', 'Robert Kiyosaki’s iconic personal finance guide explaining assets vs. liabilities, financial literacy, cash flow, and building long-term independence from scratch.', 329, 599, 599, 45, 'https://images.unsplash.com/photo-1532012197267-da84d127e765?w=800', 59, 'Books', 'Paperback · 336 pages · English · 25th Anniversary Edition', 4.7, 620, false),
  ('wildhorn-laptop-backpack', 'Wildhorn Laptop Backpack 28L', 'Water-resistant structured commuter backpack holding up to 16-inch laptops with padded shoulder straps, luggage pass-through, and anti-theft hidden back pocket.', 1299, 3499, 3499, 63, '/src/assets/images/product_backpack_1798092099925.jpg', 27, 'Accessories', '28 L capacity · Fits 16" laptop · Rain-resistant · USB pass-through', 4.6, 105, true),
  ('boat-airdopes-141', 'boAt Airdopes 141 TWS Earbuds', 'True wireless earbuds delivering up to 42 hours total playback, ENx environmental noise cancellation for clear calls, BEAST low-latency gaming mode, and IPX4 splash resistance.', 1299, 4490, 4490, 71, '/src/assets/images/product_earbuds_1798093164667.jpg', 46, 'Accessories', '42 hr playback · ENx Calls · Low Latency · ASAP Fast Charge', 4.4, 289, true),
  ('wildcraft-sunglasses', 'Wildcraft Polarized Sunglasses', 'UV400 polarized wayfarer sunglasses featuring anti-glare deep blue tinted lenses and a lightweight matte black polycarbonate frame engineered for everyday glare protection.', 799, 1799, 1799, 56, '/src/assets/images/product_sunglasses_1798096303470.jpg', 38, 'Accessories', 'UV400 Polarized · Matte Black Frame · Hard Case Included', 4.5, 91, true),
  ('urban-leather-rfid-wallet', 'Urban Forest RFID Leather Wallet', 'Handcrafted full-grain tan leather bifold wallet equipped with RFID blocking lining, 8 card slots, transparent ID sleeve, dual currency compartments, and coin pocket.', 699, 1999, 1999, 65, 'https://images.unsplash.com/photo-1627123424574-724758594e93?w=800', 44, 'Accessories', 'Full-Grain Leather · RFID Blocking · Gift Box Included', 4.5, 168, false),
  ('anker-100w-gan-charger', 'Anker 100W GaN USB-C Charger', 'Compact Gallium Nitride 3-port fast charger powering laptops, tablets, and smartphones simultaneously with ActiveShield 2.0 temperature protection and foldable plug.', 3499, 5999, 5999, 42, 'svg:charger', 20, 'Accessories', '100W Output · 2x USB-C + 1x USB-A · GaN II Compact Design', 4.8, 154, true),
  ('minimalist-glow-skincare-set', 'Minimalist Daily Glow Skincare Set', 'Dermatologist-formulated 3-step skincare bundle with gentle oat cleanser, 10% niacinamide brightening serum, and barrier-repair ceramide moisturizer.', 1199, 1899, 1899, 37, '/src/assets/images/product_skincare_set_1798093165144.jpg', 36, 'Beauty', 'Fragrance-Free · All Skin Types · Clinically Tested · 3-Piece Set', 4.7, 274, true),
  ('plum-vitamin-c-serum-30ml', 'Plum 15% Vitamin C Face Serum', 'Lightweight quick-absorbing brightening serum enriched with ethyl ascorbic acid, mandarin extract, and kakadu plum to fade dark spots and boost radiance.', 549, 790, 790, 31, 'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=800', 54, 'Beauty', '30 ml · Vegan & Cruelty-Free · pH Balanced · Glass Dropper', 4.5, 318, false),
  ('dot-and-key-sunscreen-spf50', 'Dot & Key Watermelon Sunscreen SPF 50', 'Ultra-light gel sunscreen with hyaluronic acid and vitamin C delivering broad-spectrum UVA/UVB & blue-light protection with zero white cast and cooling finish.', 449, 695, 695, 35, 'https://images.unsplash.com/photo-1556228578-0d85b1a4d571?w=800', 62, 'Beauty', 'SPF 50+ PA++++ · 50 g · Zero White Cast · Non-Sticky', 4.6, 245, false),
  ('bella-vita-luxury-perfume-set', 'Bella Vita Luxury Perfume Gift Set', 'Signature eau de parfum discovery set featuring four long-lasting citrus, woody, and fresh aquatic scents crafted with imported European fragrance oils.', 799, 1499, 1499, 47, 'https://images.unsplash.com/photo-1541643600914-78b084683601?w=800', 41, 'Beauty', '4 x 20 ml · Long-Lasting EDP · Travel Friendly Gift Box', 4.4, 412, true),
  ('philips-grooming-trimmer-pro', 'Philips Beard & Hair Trimmer Series 5000', 'Precision stainless-steel self-sharpening trimmer offering 40 lock-in length settings, DualCut blades, 90-minute cordless runtime, and quick wash head.', 2199, 3495, 3495, 37, 'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?w=800', 23, 'Beauty', '90 min Runtime · 40 Length Settings · USB Fast Charge · 2 Yr Warranty', 4.6, 186, false),
  ('boldfit-tpe-yoga-mat-6mm', 'Boldfit Non-Slip Yoga Mat 6mm', 'Eco-friendly dual-layer TPE exercise mat with laser-engraved alignment lines, sweat-resistant textured grip, and cushioned 6mm joint protection plus carry strap.', 799, 1999, 1999, 60, 'https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=800', 48, 'Sports', '6mm Thick · 183 x 61 cm · Tear-Resistant TPE · Carry Strap', 4.6, 204, true),
  ('kore-hex-dumbbell-pair-10kg', 'Kore Rubber Coated Hex Dumbbells (2x5kg)', 'Durable cast-iron hex dumbbells encased in anti-roll virgin rubber coating with knurled chrome handles for secure grip during home strength training.', 1699, 3299, 3299, 48, 'https://images.unsplash.com/photo-1583454110551-21f2fa2afe61?w=800', 19, 'Sports', '10 kg Total (2 x 5 kg) · Anti-Roll Hex · Knurled Steel Grip', 4.7, 132, false),
  ('nike-revolution-gym-duffel', 'Nike Brasilia Training Duffel Bag', 'Spacious water-repellent gym duffel bag with ventilated shoe tunnel, zippered valuables pocket, reinforced coated bottom, and detachable padded shoulder strap.', 2295, 3695, 3695, 38, 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=800', 21, 'Sports', '41 L Volume · Shoe Compartment · Coated Bottom · Polyester', 4.6, 95, false),
  ('yonex-muscle-power-badminton', 'Yonex Muscle Power Badminton Racquet', 'Lightweight isometric aluminum-graphite badminton racquet with rounded string frame for a larger sweet spot, crisp repulsion, and included full zip cover.', 1499, 2390, 2390, 37, 'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?w=800', 30, 'Sports', 'Weight 88 g · Isometric Head · High Tension Frame · Full Cover', 4.7, 178, true),
  ('nivia-shining-star-football', 'Nivia Shining Star Size 5 Football', 'Match-quality hand-stitched 32-panel rubberized football offering true bounce, rain-resistant synthetic casing, and high-retention butyl bladder.', 649, 1099, 1099, 41, 'https://images.unsplash.com/photo-1575361204480-aadea25e6e68?w=800', 42, 'Sports', 'Size 5 · 32-Panel Hand-Stitched · All-Weather Grip · Butyl Bladder', 4.5, 146, false),
  ('lego-classic-creative-bricks', 'LEGO Classic Creative Bricks Box (484 pcs)', 'Inspire open-ended building fun with 484 colorful LEGO bricks in 35 shades, including windows, eyes, wheels, baseplate, and reusable plastic storage tub.', 2299, 3499, 3499, 34, 'https://images.unsplash.com/photo-1587654780291-39c9404d746b?w=800', 26, 'Toys', '484 Pieces · Ages 4+ · Storage Box Included · ABS Safe Plastic', 4.9, 382, true),
  ('rc-stunt-racing-car-4wd', 'High-Speed 4WD RC Stunt Car', 'Rechargeable 2.4GHz remote-control off-road monster car capable of 360-degree spins, double-sided driving, shock-absorbing rubber tires, and 40 min playtime.', 1599, 2999, 2999, 47, 'https://images.unsplash.com/photo-1594787318286-3d835c1d207f?w=800', 34, 'Toys', '4WD · 2.4GHz Anti-Interference · USB Rechargeable · Ages 6+', 4.4, 118, false),
  ('catan-strategy-board-game', 'Catan Classic Strategy Board Game', 'Award-winning family strategy game where 3–4 players trade resources, build settlements, and compete for dominance on the modular island of Catan.', 2499, 3499, 3499, 29, 'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?w=800', 18, 'Toys', '3–4 Players · 60 min Playtime · Ages 10+ · Original Edition', 4.8, 229, true),
  ('speed-cube-magnetic-3x3', 'Magnetic Speed Cube 3x3 Pro', 'Stickerless competition-grade 3x3 puzzle cube engineered with factory-installed magnets, butter-smooth corner cutting, and adjustable tension screws.', 499, 999, 999, 50, 'https://images.unsplash.com/photo-1591991564021-0662a8573199?w=800', 58, 'Toys', 'Stickerless ABS · Magnetic Core · Tension Adjustable · Display Stand', 4.7, 194, false),
  ('wooden-chess-magnetic-set', 'Folding Wooden Magnetic Chess Set', 'Hand-finished folding wooden chess board with carved Staunton pieces, concealed felt-lined storage compartments, and balanced magnetic bases for travel.', 1199, 2199, 2199, 45, 'https://images.unsplash.com/photo-1529699211952-734e80c4d42b?w=800', 29, 'Toys', '12 x 12 inch · Solid Wood · Magnetic Staunton Pieces · Travel Ready', 4.6, 162, false),
  ('blue-tokai-roasted-coffee-beans', 'Blue Tokai Attikan Estate Coffee (500g)', 'Single-estate medium-dark roasted 100% Arabica coffee beans from Chikmagalur featuring tasting notes of dark chocolate, roasted almonds, and sweet figs.', 899, 1150, 1150, 22, 'https://images.unsplash.com/photo-1559056199-641a0ac8b55e?w=800', 44, 'Grocery', '500 g · 100% Arabica · Medium-Dark Roast · Freshly Packed', 4.8, 276, true),
  ('organic-raw-himalayan-honey-500g', 'Himalayan Multiflora Raw Honey (500g)', 'Unprocessed cold-extracted wild forest honey collected from high-altitude Himalayan blossoms. Rich in natural enzymes, antioxidants, and NMR purity tested.', 499, 750, 750, 33, 'https://images.unsplash.com/photo-1587049352846-4a222e784d38?w=800', 56, 'Grocery', '500 g Glass Jar · Raw & Unfiltered · No Added Sugar · NMR Tested', 4.7, 215, false),
  ('happilo-california-almonds-1kg', 'Happilo Premium California Almonds (1kg)', 'Crunchy, nutrient-dense jumbo California almonds packed in a resealable zip pouch to lock in natural freshness, protein, vitamin E, and healthy fats.', 799, 1299, 1299, 38, 'https://images.unsplash.com/photo-1508061253366-f7da158b6d46?w=800', 68, 'Grocery', '1 kg Resealable Pack · Non-GMO · High Protein · Zero Preservatives', 4.6, 389, true),
  ('borges-extra-virgin-olive-oil-1l', 'Borges Extra Virgin Olive Oil (1L)', 'First cold-pressed Spanish extra virgin olive oil with balanced fruity aroma ideal for salads, roasting, Mediterranean dips, and everyday healthy cooking.', 1149, 1699, 1699, 32, 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=800', 32, 'Grocery', '1 Liter Bottle · Cold-Pressed · Imported from Spain · Low Acidity', 4.7, 198, false),
  ('vahdam-assam-green-tea-tin', 'Vahdam Himalayan Green Tea Loose Leaf', 'Direct-from-garden whole leaf Himalayan green tea packed within 48 hours of harvest for crisp vegetal sweetness, clean caffeine lift, and rich antioxidants.', 599, 899, 899, 33, 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=800', 47, 'Grocery', '100 g Metal Caddy · 50+ Cups · Single Origin · Vacuum Sealed', 4.8, 164, false)
ON CONFLICT (slug) DO NOTHING;
```

## Scripts

```bash
npm install
npm run build
npm start
```
