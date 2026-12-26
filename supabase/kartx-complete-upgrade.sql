-- ============================================================================
-- KartX Complete Non-Destructive Supabase Upgrade Script (UUID-Compatible)
-- ============================================================================
-- Safe to run on your existing Kartly / KartX Supabase database.
-- * Keeps ALL existing data (users, categories, products, cart, orders, etc.)
-- * Matches your existing UUID primary keys (no type-mismatch errors)
-- * Idempotent: safe to run multiple times using IF NOT EXISTS / ON CONFLICT
--
-- How to run:
--   1. Open Supabase Dashboard -> SQL Editor -> New Query
--   2. Paste this entire file and click "Run"
-- ============================================================================

create extension if not exists pgcrypto;

-- ============================================================================
-- 1. Safely upgrade your 11 existing tables (adds missing columns only)
-- ============================================================================

-- users
alter table if exists public.users
  add column if not exists role text default 'customer',
  add column if not exists loyalty_points integer default 100,
  add column if not exists referral_code text,
  add column if not exists referred_by text,
  add column if not exists referral_count integer default 0;

-- categories
alter table if exists public.categories
  add column if not exists description text default '';

-- products
alter table if exists public.products
  add column if not exists slug text,
  add column if not exists original_price numeric,
  add column if not exists specs text default '',
  add column if not exists review_count integer default 0,
  add column if not exists is_featured boolean default false;

-- cart
alter table if exists public.cart
  add column if not exists updated_at timestamptz default now();

-- orders
alter table if exists public.orders
  add column if not exists subtotal_amount numeric default 0,
  add column if not exists discount_amount numeric default 0,
  add column if not exists gift_wrap_fee numeric default 0,
  add column if not exists delivery_fee numeric default 0,
  add column if not exists platform_fee numeric default 9,
  add column if not exists gst_amount numeric default 0,
  add column if not exists loyalty_points_used integer default 0,
  add column if not exists loyalty_points_earned integer default 0,
  add column if not exists coupon_code text,
  add column if not exists gift_wrap boolean default false,
  add column if not exists gift_message text,
  add column if not exists delivery_slot text,
  add column if not exists shipping_address jsonb default '{}'::jsonb,
  add column if not exists razorpay_signature text,
  add column if not exists warehouse_lat numeric default 23.0225,
  add column if not exists warehouse_lng numeric default 72.5714,
  add column if not exists delivery_lat numeric,
  add column if not exists delivery_lng numeric,
  add column if not exists payment_mode text default 'razorpay';

-- wishlist
alter table if exists public.wishlist
  add column if not exists saved_price numeric default 0;

-- reviews
alter table if exists public.reviews
  add column if not exists user_name text default 'Customer',
  add column if not exists user_avatar text,
  add column if not exists updated_at timestamptz default now();

-- addresses
alter table if exists public.addresses
  add column if not exists full_name text default '',
  add column if not exists lat numeric,
  add column if not exists lng numeric,
  add column if not exists is_default boolean default false;

-- coupons
alter table if exists public.coupons
  add column if not exists description text default '',
  add column if not exists min_order numeric default 0,
  add column if not exists active boolean default true;

-- notifications
alter table if exists public.notifications
  add column if not exists type text default 'info',
  add column if not exists link text;

-- ============================================================================
-- 2. Create all new KartX tables (UUID foreign keys matching existing schema)
-- ============================================================================

-- Product Q&A
create table if not exists public.product_questions (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete cascade,
  user_uid text,
  user_name text default 'Customer',
  question text not null,
  answer text,
  created_at timestamptz default now()
);

-- Help & Support Tickets
create table if not exists public.help_tickets (
  id uuid primary key default gen_random_uuid(),
  user_uid text,
  subject text not null,
  message text not null,
  status text default 'open',
  created_at timestamptz default now()
);

-- Support Call Recordings
create table if not exists public.call_recordings (
  id uuid primary key default gen_random_uuid(),
  user_uid text,
  ticket_id uuid references public.help_tickets(id) on delete set null,
  recording_url text,
  duration integer default 0,
  mime_type text default 'audio/webm',
  transcript_keywords text,
  created_at timestamptz default now()
);

-- Outbound Message Logs (WhatsApp / Email / SMS)
create table if not exists public.message_logs (
  id uuid primary key default gen_random_uuid(),
  user_uid text,
  channel text not null,
  recipient text,
  content text not null,
  status text default 'sent',
  sent_at timestamptz default now()
);

-- Live Courier Tracking Sessions
create table if not exists public.tracking_sessions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  courier_lat numeric,
  courier_lng numeric,
  eta_minutes integer default 0,
  updated_at timestamptz default now()
);

-- Admin Alerts
create table if not exists public.admin_alerts (
  id uuid primary key default gen_random_uuid(),
  type text not null,
  reference_id text,
  message text not null,
  read boolean default false,
  created_at timestamptz default now()
);

-- Editable CMS Site Pages
create table if not exists public.site_pages (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  content_html text default '',
  updated_at timestamptz default now()
);

-- Store Settings (Key-Value JSON)
create table if not exists public.store_settings (
  key text primary key,
  value jsonb,
  updated_at timestamptz default now()
);

-- Multi-Account Reseller Seller Shop Accounts
create table if not exists public.resell_shops (
  id uuid primary key default gen_random_uuid(),
  user_uid text unique not null,
  handle text unique not null,
  shop_name text not null,
  tagline text default '',
  city text default '',
  whatsapp text default '',
  logo_url text default '',
  banner_color text default 'navy',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Multi-Account Reseller Marketplace Listings
-- Note: product_id is TEXT so it works for both UUID Supabase products and 10,000+ catalog IDs
create table if not exists public.resell_listings (
  id uuid primary key default gen_random_uuid(),
  user_uid text not null,
  seller_name text default 'Kartx Reseller',
  seller_handle text default '',
  shop_name text default '',
  resell_code text unique not null,
  is_published boolean default true,
  product_id text not null,
  product_name text not null,
  product_image text default '',
  category text default 'General',
  base_price numeric not null,
  resell_price numeric not null,
  profit_per_unit numeric not null,
  sold_count integer default 0,
  total_earned numeric default 0,
  note text default '',
  description text default '',
  stock integer default 50,
  is_custom boolean default false,
  is_external boolean default false,
  source_url text default '',
  source_domain text default '',
  created_at timestamptz default now()
);

-- Safely upgrade existing resell_listings table if already created earlier
alter table if exists public.resell_listings
  add column if not exists seller_handle text default '',
  add column if not exists shop_name text default '',
  add column if not exists description text default '',
  add column if not exists stock integer default 50,
  add column if not exists is_custom boolean default false,
  add column if not exists is_external boolean default false,
  add column if not exists source_url text default '',
  add column if not exists source_domain text default '';

-- KartX Store Branches & Pickup Hubs (14 Indian cities)
create table if not exists public.store_branches (
  code text primary key,
  city text not null,
  state text not null,
  name text not null,
  address text not null,
  pincode text not null,
  lat numeric,
  lng numeric,
  phone text,
  hours text,
  same_day_cutoff text,
  services text[]
);

-- Contact Form Messages
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text,
  email text,
  subject text,
  message text,
  created_at timestamptz default now()
);

-- Helpful indexes for fast mobile queries
create index if not exists idx_resell_shops_handle on public.resell_shops (handle);
create index if not exists idx_resell_listings_published on public.resell_listings (is_published, created_at desc);
create index if not exists idx_resell_listings_user_uid on public.resell_listings (user_uid);
create index if not exists idx_resell_listings_handle on public.resell_listings (seller_handle);
create index if not exists idx_product_questions_product on public.product_questions (product_id);
create index if not exists idx_tracking_sessions_order on public.tracking_sessions (order_id);
create index if not exists idx_store_branches_pincode on public.store_branches (pincode);

-- ============================================================================
-- 3. Enable Row Level Security (RLS) on all new tables + idempotent policies
-- ============================================================================
alter table public.product_questions enable row level security;
alter table public.help_tickets enable row level security;
alter table public.call_recordings enable row level security;
alter table public.message_logs enable row level security;
alter table public.tracking_sessions enable row level security;
alter table public.admin_alerts enable row level security;
alter table public.site_pages enable row level security;
alter table public.store_settings enable row level security;
alter table public.resell_shops enable row level security;
alter table public.resell_listings enable row level security;
alter table public.store_branches enable row level security;
alter table public.contact_messages enable row level security;

-- Public read policies (safe to drop & recreate)
drop policy if exists "Public read product questions" on public.product_questions;
create policy "Public read product questions" on public.product_questions
  for select using (true);

drop policy if exists "Public read site pages" on public.site_pages;
create policy "Public read site pages" on public.site_pages
  for select using (true);

drop policy if exists "Public read resell shops" on public.resell_shops;
create policy "Public read resell shops" on public.resell_shops
  for select using (true);

drop policy if exists "Public read published resell listings" on public.resell_listings;
create policy "Public read published resell listings" on public.resell_listings
  for select using (is_published = true);

drop policy if exists "Public read store branches" on public.store_branches;
create policy "Public read store branches" on public.store_branches
  for select using (true);

-- Owner policies for Firebase / Supabase auth users (server service_role bypasses RLS automatically)
drop policy if exists "Users view own help tickets" on public.help_tickets;
create policy "Users view own help tickets" on public.help_tickets
  for select using (auth.uid()::text = user_uid);

drop policy if exists "Users create own help tickets" on public.help_tickets;
create policy "Users create own help tickets" on public.help_tickets
  for insert with check (auth.uid()::text = user_uid);

drop policy if exists "Users view own call recordings" on public.call_recordings;
create policy "Users view own call recordings" on public.call_recordings
  for select using (auth.uid()::text = user_uid);

drop policy if exists "Users view own resell listings" on public.resell_listings;
create policy "Users view own resell listings" on public.resell_listings
  for select using (auth.uid()::text = user_uid);

drop policy if exists "Users view own tracking sessions" on public.tracking_sessions;
create policy "Users view own tracking sessions" on public.tracking_sessions
  for select using (
    order_id in (select id from public.orders where user_uid = auth.uid()::text)
  );

-- ============================================================================
-- 3B. Explicit Privileges (fixes PostgreSQL 42501 "permission denied" errors)
-- ============================================================================
grant usage on schema public to service_role, anon, authenticated;

-- Backend server role (service_role) gets full CRUD access to all app tables & sequences
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Future tables created by postgres in public schema also grant to service_role automatically
alter default privileges in schema public grant all privileges on tables to service_role;
alter default privileges in schema public grant all privileges on sequences to service_role;

-- Public read-only access for storefront catalog & published reseller pages (RLS still applies)
grant select on table public.resell_shops to anon, authenticated;
grant select on table public.resell_listings to anon, authenticated;
grant select on table public.store_branches to anon, authenticated;
grant select on table public.site_pages to anon, authenticated;
grant select on table public.product_questions to anon, authenticated;

-- Refresh PostgREST API schema cache immediately
notify pgrst, 'reload schema';

-- ============================================================================
-- 4. Seed Coupons (existing coupons stay untouched)
-- ============================================================================
insert into public.coupons (code, discount_percent, max_discount, min_order, description, active)
values
  ('KARTX10', 10, 750, 1000, '10% off on orders above ₹1,000 (max ₹750 discount)', true),
  ('WELCOME20', 20, 1200, 2000, '20% welcome discount on orders above ₹2,000 (max ₹1,200 off)', true)
on conflict (code) do nothing;

-- ============================================================================
-- 5. Seed All 14 KartX Indian Store Branches & Pickup Hubs
-- ============================================================================
insert into public.store_branches (
  code, city, state, name, address, pincode, lat, lng, phone, hours, same_day_cutoff, services
)
values
  (
    'KRT-AMD-01', 'Ahmedabad', 'Gujarat',
    'Kartx HQ & Central Fulfillment Hub',
    '4th Floor, Navrangpura Tech Plaza, CG Road, Ahmedabad, Gujarat 380009',
    '380009', 23.0225, 72.5714, '+91 79 4000 1001',
    'Mon–Sun · 9:00 AM – 9:30 PM', '5:00 PM',
    ARRAY['Same-Day Pickup', 'Returns Drop-off', 'Warranty Center', 'Reseller Hub', 'Express Dispatch']
  ),
  (
    'KRT-SRT-02', 'Surat', 'Gujarat',
    'Kartx Surat Ring Road Hub',
    'Unit 12, Textile & Tech Arcade, Ring Road, Surat, Gujarat 395002',
    '395002', 21.1702, 72.8311, '+91 261 400 2201',
    'Mon–Sun · 9:30 AM – 9:00 PM', '4:30 PM',
    ARRAY['Same-Day Pickup', 'Returns Drop-off', 'Reseller Hub', 'Express Dispatch']
  ),
  (
    'KRT-BOM-03', 'Mumbai', 'Maharashtra',
    'Kartx Mumbai Experience Store & Hub',
    'Plot 28, Link Road, Andheri West, Mumbai, Maharashtra 400053',
    '400053', 19.1364, 72.8296, '+91 22 4000 3301',
    'Mon–Sun · 10:00 AM – 10:00 PM', '6:00 PM',
    ARRAY['Same-Day Pickup', 'Returns Drop-off', 'Warranty Center', 'Reseller Hub', 'Live Demo Desk']
  ),
  (
    'KRT-PNQ-04', 'Pune', 'Maharashtra',
    'Kartx Pune Hinjewadi Pickup Hub',
    'Tower B, Ground Level, Phase 1 IT Park, Hinjewadi, Pune, Maharashtra 411057',
    '411057', 18.5913, 73.7389, '+91 20 4000 4401',
    'Mon–Sun · 9:30 AM – 9:00 PM', '4:00 PM',
    ARRAY['Same-Day Pickup', 'Returns Drop-off', 'Express Dispatch']
  ),
  (
    'KRT-DEL-05', 'New Delhi', 'Delhi',
    'Kartx Delhi NCR Mega Hub',
    'Block C-14, Nehru Place Commercial Complex, New Delhi 110019',
    '110019', 28.5494, 77.2519, '+91 11 4000 5501',
    'Mon–Sun · 9:30 AM – 9:30 PM', '6:00 PM',
    ARRAY['Same-Day Pickup', 'Returns Drop-off', 'Warranty Center', 'Reseller Hub', 'Live Demo Desk']
  ),
  (
    'KRT-GGN-06', 'Gurugram', 'Haryana',
    'Kartx Gurugram CyberHub Express',
    'Shop 7, DLF Phase 2 Boulevard, MG Road, Gurugram, Haryana 122002',
    '122002', 28.4817, 77.0815, '+91 124 400 6601',
    'Mon–Sun · 10:00 AM – 9:30 PM', '5:00 PM',
    ARRAY['Same-Day Pickup', 'Returns Drop-off', 'Express Dispatch']
  ),
  (
    'KRT-BLR-07', 'Bengaluru', 'Karnataka',
    'Kartx Bengaluru Indiranagar Store',
    '742, 100 Feet Road, Indiranagar, Bengaluru, Karnataka 560038',
    '560038', 12.9716, 77.6412, '+91 80 4000 7701',
    'Mon–Sun · 10:00 AM – 10:00 PM', '6:00 PM',
    ARRAY['Same-Day Pickup', 'Returns Drop-off', 'Warranty Center', 'Reseller Hub', 'Live Demo Desk']
  ),
  (
    'KRT-HYD-08', 'Hyderabad', 'Telangana',
    'Kartx Hyderabad HITEC City Hub',
    'Plot 19, Madhapur Main Road, HITEC City, Hyderabad, Telangana 500081',
    '500081', 17.4435, 78.3772, '+91 40 4000 8801',
    'Mon–Sun · 9:30 AM – 9:30 PM', '5:00 PM',
    ARRAY['Same-Day Pickup', 'Returns Drop-off', 'Warranty Center', 'Express Dispatch']
  ),
  (
    'KRT-MAA-09', 'Chennai', 'Tamil Nadu',
    'Kartx Chennai T. Nagar Hub',
    '88, North Usman Road, T. Nagar, Chennai, Tamil Nadu 600017',
    '600017', 13.0418, 80.2341, '+91 44 4000 9901',
    'Mon–Sun · 9:30 AM – 9:00 PM', '4:30 PM',
    ARRAY['Same-Day Pickup', 'Returns Drop-off', 'Warranty Center', 'Reseller Hub']
  ),
  (
    'KRT-CCU-10', 'Kolkata', 'West Bengal',
    'Kartx Kolkata Park Street Hub',
    '21, Park Street Mansion, Kolkata, West Bengal 700016',
    '700016', 22.5535, 88.3521, '+91 33 4000 1010',
    'Mon–Sun · 10:00 AM – 9:00 PM', '4:00 PM',
    ARRAY['Same-Day Pickup', 'Returns Drop-off', 'Reseller Hub', 'Express Dispatch']
  ),
  (
    'KRT-JAI-11', 'Jaipur', 'Rajasthan',
    'Kartx Jaipur Malviya Nagar Center',
    'G-5, Gaurav Tower Marg, Malviya Nagar, Jaipur, Rajasthan 302017',
    '302017', 26.8549, 75.8056, '+91 141 400 1111',
    'Mon–Sat · 9:30 AM – 8:30 PM', '4:00 PM',
    ARRAY['Same-Day Pickup', 'Returns Drop-off', 'Reseller Hub']
  ),
  (
    'KRT-LKO-12', 'Lucknow', 'Uttar Pradesh',
    'Kartx Lucknow Gomti Nagar Hub',
    'Plot 9, Vibhuti Khand, Gomti Nagar, Lucknow, Uttar Pradesh 226010',
    '226010', 26.8682, 81.0056, '+91 522 400 1212',
    'Mon–Sat · 10:00 AM – 8:30 PM', '3:30 PM',
    ARRAY['Same-Day Pickup', 'Returns Drop-off', 'Express Dispatch']
  ),
  (
    'KRT-IDR-13', 'Indore', 'Madhya Pradesh',
    'Kartx Indore Vijay Nagar Hub',
    'PU-4, Scheme 54, AB Road, Vijay Nagar, Indore, Madhya Pradesh 452010',
    '452010', 22.7533, 75.8937, '+91 731 400 1313',
    'Mon–Sat · 10:00 AM – 8:30 PM', '3:30 PM',
    ARRAY['Same-Day Pickup', 'Returns Drop-off', 'Reseller Hub']
  ),
  (
    'KRT-COK-14', 'Kochi', 'Kerala',
    'Kartx Kochi Edappally Hub',
    'NH 66 Bypass Junction, Edappally, Kochi, Kerala 682024',
    '682024', 10.0261, 76.3125, '+91 484 400 1414',
    'Mon–Sun · 10:00 AM – 9:00 PM', '4:00 PM',
    ARRAY['Same-Day Pickup', 'Returns Drop-off', 'Warranty Center']
  )
on conflict (code) do nothing;

-- Done! Verify row counts:
select 'coupons' as table_name, count(*) from public.coupons
union all
select 'store_branches', count(*) from public.store_branches
union all
select 'resell_listings', count(*) from public.resell_listings;
