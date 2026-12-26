-- ============================================================================
-- KartX Reseller Shops + Listings + Permissions Fix (Safe & Idempotent)
-- Paste this ENTIRE script in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Create Seller Shop Accounts table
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

-- 2. Create or upgrade Resell Listings table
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

alter table if exists public.resell_listings
  add column if not exists seller_handle text default '',
  add column if not exists shop_name text default '',
  add column if not exists description text default '',
  add column if not exists stock integer default 50,
  add column if not exists is_custom boolean default false,
  add column if not exists is_external boolean default false,
  add column if not exists source_url text default '',
  add column if not exists source_domain text default '';

-- 3. Indexes
create index if not exists idx_resell_shops_handle on public.resell_shops (handle);
create index if not exists idx_resell_listings_published on public.resell_listings (is_published, created_at desc);
create index if not exists idx_resell_listings_user_uid on public.resell_listings (user_uid);
create index if not exists idx_resell_listings_handle on public.resell_listings (seller_handle);

-- 4. Row Level Security + Idempotent Policies
alter table public.resell_shops enable row level security;
alter table public.resell_listings enable row level security;

drop policy if exists "Public read resell shops" on public.resell_shops;
create policy "Public read resell shops" on public.resell_shops
  for select using (true);

drop policy if exists "Public read published resell listings" on public.resell_listings;
create policy "Public read published resell listings" on public.resell_listings
  for select using (is_published = true);

drop policy if exists "Users view own resell listings" on public.resell_listings;
create policy "Users view own resell listings" on public.resell_listings
  for select using (auth.uid()::text = user_uid);

-- 5. Privileges (fixes PostgreSQL 42501 permission denied errors)
grant usage on schema public to service_role, anon, authenticated;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

alter default privileges in schema public grant all privileges on tables to service_role;
alter default privileges in schema public grant all privileges on sequences to service_role;

grant select on table public.resell_shops to anon, authenticated;
grant select on table public.resell_listings to anon, authenticated;

-- 6. Refresh PostgREST schema cache immediately
notify pgrst, 'reload schema';

select 'resell_shops' as table_name, count(*) from public.resell_shops
union all
select 'resell_listings', count(*) from public.resell_listings;
