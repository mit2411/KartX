-- Kartx — Complete Supabase PostgreSQL Schema with RLS, Realtime, Storage Note, and 15 Products
-- Paste and run this file in the Supabase SQL Editor.

create extension if not exists "pgcrypto";

-- 1. Users
create table if not exists public.users (
  uid text primary key,
  email text not null default '',
  phone text,
  display_name text,
  avatar_url text,
  address text,
  role text not null default 'customer',
  loyalty_points integer not null default 100,
  referral_code text unique,
  referred_by text,
  created_at timestamptz not null default now()
);

-- 2. Categories
create table if not exists public.categories (
  id bigint generated always as identity primary key,
  name text not null,
  slug text not null unique,
  image_url text not null,
  description text default ''
);

-- 3. Products
create table if not exists public.products (
  id bigint generated always as identity primary key,
  slug text not null unique,
  name text not null,
  description text not null,
  price integer not null,
  original_price integer,
  image_url text not null,
  stock integer not null default 0,
  category text not null,
  rating numeric(3,2) not null default 4.5,
  review_count integer not null default 0,
  specs text default '',
  is_featured boolean not null default false,
  created_at timestamptz not null default now()
);

-- 4. Cart
create table if not exists public.cart (
  id bigint generated always as identity primary key,
  user_uid text not null references public.users(uid) on delete cascade,
  product_id bigint not null references public.products(id) on delete cascade,
  quantity integer not null check (quantity > 0),
  unique (user_uid, product_id)
);

-- 5. Orders
create table if not exists public.orders (
  id bigint generated always as identity primary key,
  user_uid text not null references public.users(uid) on delete cascade,
  items jsonb not null,
  total_amount integer not null,
  payment_status text not null default 'pending',
  razorpay_order_id text,
  razorpay_payment_id text,
  delivery_status text not null default 'Order Placed',
  tracking_id text unique,
  shipping_address jsonb,
  delivery_slot text,
  gift_wrap boolean not null default false,
  gift_message text,
  coupon_code text,
  discount_amount integer not null default 0,
  points_redeemed integer not null default 0,
  created_at timestamptz not null default now()
);

-- 6. Order Tracking
create table if not exists public.order_tracking (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders(id) on delete cascade,
  status text not null,
  location_lat double precision not null,
  location_lng double precision not null,
  note text not null default '',
  timestamp timestamptz not null default now()
);

-- 7. Wishlist
create table if not exists public.wishlist (
  id bigint generated always as identity primary key,
  user_uid text not null references public.users(uid) on delete cascade,
  product_id bigint not null references public.products(id) on delete cascade,
  saved_price integer not null,
  unique (user_uid, product_id)
);

-- 8. Reviews (Real-time enabled, 1 review per user per product)
create table if not exists public.reviews (
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products(id) on delete cascade,
  user_uid text not null references public.users(uid) on delete cascade,
  user_name text not null default 'Verified Shopper',
  user_avatar text,
  rating integer not null check (rating between 1 and 5),
  comment text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, user_uid)
);

-- 9. Addresses
create table if not exists public.addresses (
  id bigint generated always as identity primary key,
  user_uid text not null references public.users(uid) on delete cascade,
  label text not null,
  line1 text not null,
  city text not null,
  state text not null,
  pincode text not null,
  phone text not null,
  lat double precision,
  lng double precision
);

-- 10. Coupons
create table if not exists public.coupons (
  id bigint generated always as identity primary key,
  code text not null unique,
  description text default '',
  discount_percent integer not null,
  max_discount integer not null,
  min_order integer not null default 0,
  expires_at timestamptz not null,
  active boolean not null default true
);

-- 11. Notifications
create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_uid text not null references public.users(uid) on delete cascade,
  title text not null,
  message text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

-- 12. Help Tickets (New Kartx)
create table if not exists public.help_tickets (
  id bigint generated always as identity primary key,
  user_uid text not null references public.users(uid) on delete cascade,
  subject text not null,
  message text not null,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

-- 13. Call Recordings (New Kartx — create private Supabase Storage bucket "call-recordings")
create table if not exists public.call_recordings (
  id bigint generated always as identity primary key,
  user_uid text not null references public.users(uid) on delete cascade,
  ticket_id bigint references public.help_tickets(id) on delete set null,
  recording_url text not null,
  duration integer not null default 0,
  mime_type text not null default 'audio/webm',
  audio_data text,
  created_at timestamptz not null default now()
);

-- 14. Automated Message Logs (New Kartx)
create table if not exists public.message_logs (
  id bigint generated always as identity primary key,
  user_uid text,
  channel text not null,
  recipient text not null,
  content text not null,
  status text not null default 'queued',
  sent_at timestamptz not null default now()
);

-- 15. Tracking Sessions (New Kartx)
create table if not exists public.tracking_sessions (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders(id) on delete cascade,
  courier_lat double precision not null,
  courier_lng double precision not null,
  eta_minutes integer not null default 20,
  updated_at timestamptz not null default now()
);

-- 16. Web Push Subscriptions (New Kartx)
create table if not exists public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_uid text not null references public.users(uid) on delete cascade,
  endpoint text not null,
  keys jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 17. Admin Alerts (New Kartx)
create table if not exists public.admin_alerts (
  id bigint generated always as identity primary key,
  type text not null,
  reference_id integer not null,
  message text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security (RLS) on ALL tables
alter table public.users enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.cart enable row level security;
alter table public.orders enable row level security;
alter table public.order_tracking enable row level security;
alter table public.wishlist enable row level security;
alter table public.reviews enable row level security;
alter table public.addresses enable row level security;
alter table public.coupons enable row level security;
alter table public.notifications enable row level security;
alter table public.help_tickets enable row level security;
alter table public.call_recordings enable row level security;
alter table public.message_logs enable row level security;
alter table public.tracking_sessions enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.admin_alerts enable row level security;

-- Public read access for catalog, coupons & reviews (safe to re-run)
drop policy if exists "Public read categories" on public.categories;
create policy "Public read categories" on public.categories for select using (true);
drop policy if exists "Public read products" on public.products;
create policy "Public read products" on public.products for select using (true);
drop policy if exists "Public read coupons" on public.coupons;
create policy "Public read coupons" on public.coupons for select using (active = true);
drop policy if exists "Public read reviews" on public.reviews;
create policy "Public read reviews" on public.reviews for select using (true);

-- Owner-scoped policies (uses JWT sub claim matching Firebase UID)
drop policy if exists "Users can view own profile" on public.users;
drop policy if exists "Users can insert own profile" on public.users;
drop policy if exists "Users can update own profile" on public.users;
drop policy if exists "Own user profile" on public.users;
create policy "Own user profile" on public.users for all using (auth.jwt()->>'sub' = uid) with check (auth.jwt()->>'sub' = uid);

drop policy if exists "Own cart" on public.cart;
create policy "Own cart" on public.cart for all using (auth.jwt()->>'sub' = user_uid) with check (auth.jwt()->>'sub' = user_uid);
drop policy if exists "Own orders" on public.orders;
create policy "Own orders" on public.orders for all using (auth.jwt()->>'sub' = user_uid) with check (auth.jwt()->>'sub' = user_uid);
drop policy if exists "Own tracking read" on public.order_tracking;
create policy "Own tracking read" on public.order_tracking for select using (
  exists (select 1 from public.orders o where o.id = order_id and o.user_uid = auth.jwt()->>'sub')
);
drop policy if exists "Own tracking session read" on public.tracking_sessions;
create policy "Own tracking session read" on public.tracking_sessions for select using (
  exists (select 1 from public.orders o where o.id = order_id and o.user_uid = auth.jwt()->>'sub')
);
drop policy if exists "Own wishlist" on public.wishlist;
create policy "Own wishlist" on public.wishlist for all using (auth.jwt()->>'sub' = user_uid) with check (auth.jwt()->>'sub' = user_uid);
drop policy if exists "Own reviews insert" on public.reviews;
create policy "Own reviews insert" on public.reviews for insert with check (auth.jwt()->>'sub' = user_uid);
drop policy if exists "Own reviews update" on public.reviews;
create policy "Own reviews update" on public.reviews for update using (auth.jwt()->>'sub' = user_uid);
drop policy if exists "Own reviews delete" on public.reviews;
create policy "Own reviews delete" on public.reviews for delete using (auth.jwt()->>'sub' = user_uid);
drop policy if exists "Own addresses" on public.addresses;
create policy "Own addresses" on public.addresses for all using (auth.jwt()->>'sub' = user_uid) with check (auth.jwt()->>'sub' = user_uid);
drop policy if exists "Own notifications" on public.notifications;
create policy "Own notifications" on public.notifications for all using (auth.jwt()->>'sub' = user_uid) with check (auth.jwt()->>'sub' = user_uid);
drop policy if exists "Own help tickets" on public.help_tickets;
create policy "Own help tickets" on public.help_tickets for all using (auth.jwt()->>'sub' = user_uid) with check (auth.jwt()->>'sub' = user_uid);
drop policy if exists "Own call recordings" on public.call_recordings;
create policy "Own call recordings" on public.call_recordings for all using (auth.jwt()->>'sub' = user_uid) with check (auth.jwt()->>'sub' = user_uid);
drop policy if exists "Own push subscriptions" on public.push_subscriptions;
create policy "Own push subscriptions" on public.push_subscriptions for all using (auth.jwt()->>'sub' = user_uid) with check (auth.jwt()->>'sub' = user_uid);

-- Service-role only tables (message_logs, admin_alerts) deny direct anon access by default.

-- Enable Realtime on live tables (safe to re-run)
do $$
begin
  alter publication supabase_realtime add table public.orders;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.order_tracking;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.reviews;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.admin_alerts;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.tracking_sessions;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.help_tickets;
exception when duplicate_object then null;
end $$;

-- Supabase Storage bucket note:
-- Create a private bucket named "call-recordings" for Help Center audio uploads when deploying standalone on Supabase.

-- Seed 5 Categories
insert into public.categories (name, slug, image_url, description) values
  ('Electronics', 'electronics', 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800', 'Headphones, smartwatches, speakers, and power banks.'),
  ('Fashion', 'fashion', 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=800', 'Men''s casual shirts, analog watches, and running shoes.'),
  ('Home', 'home', 'https://images.unsplash.com/photo-1556911220-bff31c812dba?w=800', 'Insulated bottles, orthopedic pillows, and kitchen essentials.'),
  ('Books', 'books', 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=800', 'Bestselling books on habits, finance, and personal growth.'),
  ('Accessories', 'accessories', 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=800', 'Laptop backpacks, earbuds, and sunglasses.')
on conflict (slug) do nothing;

-- Seed 15 Exact Kartx Products
insert into public.products (slug, name, description, price, original_price, image_url, stock, category, rating, is_featured) values
  ('boat-rockerz-450-headphones', 'boAt Rockerz 450 Bluetooth Headphones', 'Wireless on-ear headphones with 40mm drivers and 15-hour playback.', 1499, 3990, 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800', 34, 'Electronics', 4.5, true),
  ('noise-colorfit-pro-4-smartwatch', 'Noise ColorFit Pro 4 Smartwatch', '1.72-inch HD display smartwatch with BT calling and 100 sports modes.', 2999, 5999, 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800', 22, 'Electronics', 4.4, true),
  ('mi-power-bank-20000mah', 'Mi Power Bank 20000mAh', '18W fast charging lithium-polymer power bank with triple output.', 1799, 2799, 'https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?w=800', 41, 'Electronics', 4.6, true),
  ('allen-solly-shirt', 'Allen Solly Shirt', 'Slim-fit 100% cotton navy check casual shirt.', 1299, 2299, 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=800', 29, 'Fashion', 4.3, true),
  ('fastrack-watch', 'Fastrack Watch', 'Deep navy dial analog watch with stainless steel case and leather strap.', 1995, 3295, 'https://images.unsplash.com/photo-1524592094714-0f0654e20314?w=800', 19, 'Fashion', 4.5, true),
  ('puma-running-shoes', 'Puma Running Shoes', 'Lightweight road running shoes with SoftFoam+ cushioned footbed.', 2499, 4999, 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=800', 18, 'Fashion', 4.6, true),
  ('milton-bottle-1l', 'Milton Bottle 1L', 'Double-wall vacuum-insulated 24 hr hot/cold stainless steel flask.', 899, 1395, 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=800', 52, 'Home', 4.7, true),
  ('wakefit-pillow', 'Wakefit Pillow', 'Contoured ergonomic memory foam pillow for cervical support.', 1499, 2499, 'https://images.unsplash.com/photo-1584100936595-c0654b55a2e2?w=800', 25, 'Home', 4.6, false),
  ('prestige-cooker-5l', 'Prestige Cooker 5L', 'Induction-compatible stainless steel pressure cooker with safety valve.', 2199, 3695, 'https://images.unsplash.com/photo-1584990347449-39b4f854d632?w=800', 16, 'Home', 4.8, true),
  ('atomic-habits', 'Atomic Habits', 'Proven framework for building good habits and breaking bad ones.', 399, 799, 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=800', 65, 'Books', 4.9, true),
  ('the-psychology-of-money', 'The Psychology of Money', 'Timeless lessons on wealth, greed, and happiness.', 349, 599, 'https://images.unsplash.com/photo-1512820790803-83ca734da794?w=800', 72, 'Books', 4.8, true),
  ('wildhorn-backpack', 'Wildhorn Backpack', 'Water-resistant 28L commuter backpack fitting 16-inch laptops.', 1299, 3499, 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=800', 27, 'Accessories', 4.6, true),
  ('boat-airdopes-141', 'boAt Airdopes 141', '42 hr playback true wireless earbuds with ENx call cancellation.', 1299, 4490, 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=800', 46, 'Accessories', 4.4, true),
  ('wildcraft-sunglasses', 'Wildcraft Sunglasses', 'Polarized UV400 matte-frame wayfarer sunglasses.', 799, 1599, 'https://images.unsplash.com/photo-1511499767150-a48a237f0083?w=800', 38, 'Accessories', 4.5, false),
  ('boat-stone-350-speaker', 'boAt Stone 350 Speaker', '10W portable IPX7 Bluetooth speaker with 12-hour playtime.', 1799, 3490, 'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=800', 30, 'Electronics', 4.6, true)
on conflict (slug) do nothing;

-- Seed 2 Coupons
insert into public.coupons (code, description, discount_percent, max_discount, min_order, expires_at, active) values
  ('KARTX10', '10% off orders above ₹1,500 (up to ₹750 off).', 10, 750, 1500, '2027-12-31T23:59:59Z', true),
  ('WELCOME20', '20% off orders above ₹2,500 (up to ₹1,200 off).', 20, 1200, 2500, '2027-12-31T23:59:59Z', true)
on conflict (code) do nothing;

-- 18. Legal & Policy Site Pages (admin-editable CMS table)
create table if not exists public.site_pages (
  id bigint generated always as identity primary key,
  slug text not null unique,
  title text not null,
  content_html text not null,
  updated_at timestamptz not null default now()
);

alter table public.site_pages enable row level security;

drop policy if exists "Public read site_pages" on public.site_pages;
create policy "Public read site_pages" on public.site_pages
  for select using (true);

drop policy if exists "Admin manage site_pages" on public.site_pages;
create policy "Admin manage site_pages" on public.site_pages
  for all using (
    exists (
      select 1 from public.users u
      where u.uid = auth.jwt()->>'sub' and u.role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.users u
      where u.uid = auth.jwt()->>'sub' and u.role = 'admin'
    )
  );

-- Seed 5 Legal & Policy Pages (editable from /admin -> Site Pages)
insert into public.site_pages (slug, title, content_html) values
  ('privacy-policy', 'Privacy Policy', '<section id="overview"><h2>1. Information We Collect</h2><p>Kartx collects your name, email, phone, address, and Razorpay payment metadata solely to fulfill orders. Sensitive card and UPI details are handled by Razorpay and never stored on Kartx servers.</p></section>'),
  ('terms', 'Terms & Conditions', '<section id="overview"><h2>1. Acceptance of Terms</h2><p>By using Kartx, you agree to these terms governed by the laws of India.</p></section>'),
  ('shipping-policy', 'Shipping Policy', '<section id="overview"><h2>1. Free Delivery Threshold</h2><p>Enjoy FREE standard delivery across India on orders of ₹999 or more, with live OpenStreetMap + OSRM courier tracking.</p></section>'),
  ('refund-policy', 'Return & Refund Policy', '<section id="overview"><h2>1. Return Window</h2><p>Unused eligible items may be returned within 14 days of delivery. Refunds are credited to the original Razorpay payment method.</p></section>'),
  ('cookie-policy', 'Cookie Policy', '<section id="overview"><h2>1. Cookies &amp; localStorage</h2><p>Kartx uses cookies and localStorage for authentication, dark mode, currency preferences, and recently viewed products.</p></section>')
on conflict (slug) do nothing;

