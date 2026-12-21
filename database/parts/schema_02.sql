-- AFRIC INNOVATION — schéma, partie 2/11. À exécuter après la partie 1. Peut être relancée sans risque.
-- ---------------------------------------------------------------------
-- 2. CATALOGUE
-- ---------------------------------------------------------------------
create table if not exists public.categories (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('product','service')),
  name       text not null check (char_length(name) between 2 and 120),
  slug       text not null check (slug ~ '^[a-z0-9-]+$'),
  sort_order int not null default 0,
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  unique (kind, slug)
);

create table if not exists public.suppliers (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(name) between 2 and 160),
  contact_name text check (char_length(contact_name) <= 120),
  phone        text check (phone is null or phone ~ '^[0-9+ ().-]{6,20}$'),
  email        text check (char_length(email) <= 254),
  address      text check (char_length(address) <= 300),
  notes        text check (char_length(notes) <= 1000),
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- base_price NULL = service « sur devis » (aucun prix inventé).
create table if not exists public.services (
  id          uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  name        text not null check (char_length(name) between 2 and 160),
  slug        text not null unique check (slug ~ '^[a-z0-9-]+$'),
  description text check (char_length(description) <= 2000),
  base_price  bigint check (base_price is null or base_price >= 0),
  price_unit  text check (char_length(price_unit) <= 40),
  image_path  text,
  active      boolean not null default true,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists services_category_idx on public.services (category_id);

-- stock_qty est maintenu UNIQUEMENT par les mouvements de stock (voir plus bas).
create table if not exists public.products (
  id          uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  sku         text unique check (char_length(sku) <= 60),
  name        text not null check (char_length(name) between 2 and 160),
  description text check (char_length(description) <= 2000),
  sale_price  bigint not null default 0 check (sale_price >= 0),
  unit        text not null default 'unité' check (char_length(unit) <= 40),
  track_stock boolean not null default true,
  stock_qty   numeric(12,2) not null default 0 check (stock_qty >= 0),
  low_stock_threshold numeric(12,2) not null default 5 check (low_stock_threshold >= 0),
  customizable boolean not null default false,
  image_path  text,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists products_category_idx on public.products (category_id);
create index if not exists products_active_idx on public.products (active);

-- Prix d'achat : table séparée, réservée au personnel autorisé (module « costs »).
-- Les clients lisent « products » : le prix d'achat ne doit jamais s'y trouver.
create table if not exists public.product_costs (
  product_id     uuid primary key references public.products(id) on delete cascade,
  purchase_price bigint not null default 0 check (purchase_price >= 0),
  supplier_id    uuid references public.suppliers(id) on delete set null,
  updated_at     timestamptz not null default now()
);

create or replace function public.products_guard() returns trigger
language plpgsql as $$
begin
  if pg_trigger_depth() = 1 then   -- modification directe : le stock n'est pas modifiable à la main
    if tg_op = 'INSERT' then new.stock_qty := 0; else new.stock_qty := old.stock_qty; end if;
  end if;
  return new;
end $$;
drop trigger if exists products_guard on public.products;
create trigger products_guard before insert or update on public.products for each row execute function public.products_guard();

create table if not exists public.promotions (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique check (code = upper(code) and code ~ '^[A-Z0-9_-]{3,30}$'),
  label            text not null check (char_length(label) between 2 and 160),
  kind             text not null check (kind in ('percent','fixed')),
  value            bigint not null check (value > 0),
  min_order_amount bigint not null default 0 check (min_order_amount >= 0),
  starts_at        timestamptz,
  ends_at          timestamptz,
  max_uses         int check (max_uses is null or max_uses > 0),
  used_count       int not null default 0 check (used_count >= 0),
  active           boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (kind <> 'percent' or value <= 100),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create table if not exists public.achievements (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 2 and 160),
  description text check (char_length(description) <= 2000),
  category    text check (char_length(category) <= 80),
  image_path  text,
  images      text[] not null default '{}',
  published   boolean not null default false,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.partners (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 2 and 160),
  logo_path  text,
  url        text check (url is null or url ~ '^https?://'),
  sort_order int not null default 0,
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 3. STUDIO CRÉATIF
-- ---------------------------------------------------------------------
create table if not exists public.creative_projects (
  id           uuid primary key default gen_random_uuid(),
  client_id    uuid not null references public.profiles(id) on delete cascade,
  title        text not null default 'Mon projet' check (char_length(title) between 1 and 120),
  kind         text not null default 'tshirt' check (kind in ('tshirt','mug','gadget','other')),
  design       jsonb not null default '{}'::jsonb check (octet_length(design::text) <= 200000),
  preview_path text,
  status       text not null default 'draft' check (status in ('draft','submitted','in_review','accepted','rejected')),
  admin_notes  text check (char_length(admin_notes) <= 1000),
  submitted_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists creative_projects_client_idx on public.creative_projects (client_id, created_at desc);

-- ---------------------------------------------------------------------
-- 4. NUMÉROTATION DES DOCUMENTS (CMD / DEV / FAC / REC / ACH — année — n°)
-- ---------------------------------------------------------------------
create table if not exists public.document_counters (
  kind       text not null,
  year       int  not null,
  last_value int  not null default 0,
  primary key (kind, year)
);

create or replace function public.next_doc_number(p_kind text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_year int := extract(year from (now() at time zone 'Africa/Niamey'))::int;
  v_n int; v_prefix text;
begin
  v_prefix := case p_kind when 'order' then 'CMD' when 'quote' then 'DEV' when 'invoice' then 'FAC'
                          when 'receipt' then 'REC' when 'purchase' then 'ACH' else null end;
  if v_prefix is null then raise exception 'Type de document inconnu : %', p_kind; end if;
  insert into public.document_counters (kind, year, last_value) values (p_kind, v_year, 1)
  on conflict (kind, year) do update set last_value = public.document_counters.last_value + 1
  returning last_value into v_n;
  return v_prefix || '-' || v_year || '-' || lpad(v_n::text, 4, '0');
end $$;

-- Attribution du numéro à l'insertion ; le numéro n'est jamais modifiable ensuite.
create or replace function public.assign_doc_number() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.number := public.next_doc_number(tg_argv[0]);
  else new.number := old.number; end if;
  return new;
end $$;
