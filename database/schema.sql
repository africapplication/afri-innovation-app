-- =====================================================================
-- AFRIC INNOVATION — database/schema.sql  (étape 4 / 3 sur 3 scripts)
-- Ordre d'exécution : 1) schema.sql  2) policies.sql  3) seed.sql
-- Script idempotent : peut être relancé sans erreur ni perte de données.
-- À exécuter dans Supabase > SQL Editor (rôle postgres).
-- Montants : FCFA, entiers (bigint). Quantités : numeric(12,2).
-- Aucune donnée n'est insérée ici (voir seed.sql).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. UTILITAIRES
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

-- ---------------------------------------------------------------------
-- 1. COMPTES ET RÔLES
-- Un client = un compte Auth SANS ligne dans « admins ».
-- Le rôle n'est JAMAIS lu depuis les métadonnées modifiables par l'utilisateur.
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '' check (char_length(full_name) <= 120),
  phone       text check (phone is null or phone ~ '^[0-9+ ().-]{6,20}$'),
  email       text check (email is null or char_length(email) <= 254),
  avatar_path text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists profiles_email_key on public.profiles (lower(email)) where email is not null;

create table if not exists public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  role       text not null check (role in ('super_admin','admin','employee')),
  active     boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Matrice des permissions par rôle (modifiable par le super administrateur).
create table if not exists public.role_permissions (
  role       text not null check (role in ('super_admin','admin','employee')),
  module     text not null,
  can_read   boolean not null default false,
  can_write  boolean not null default false,
  can_delete boolean not null default false,
  primary key (role, module)
);

-- Rôle du personnel connecté (null pour un client ou un visiteur).
create or replace function public.staff_role() returns text
language sql stable security definer set search_path = '' as $$
  select a.role from public.admins a where a.user_id = (select auth.uid()) and a.active limit 1
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins a where a.user_id = (select auth.uid()) and a.active)
$$;

-- Le personnel connecté a-t-il le droit « read | write | delete » sur un module ?
create or replace function public.staff_can(p_module text, p_action text default 'read') returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when a.role = 'super_admin' then true
      else exists (
        select 1 from public.role_permissions rp
        where rp.role = a.role and rp.module = p_module
          and case p_action when 'read' then rp.can_read when 'write' then rp.can_write when 'delete' then rp.can_delete else false end
      ) end
    from public.admins a where a.user_id = (select auth.uid()) and a.active
  ), false)
$$;

-- 'anon' | 'client' | 'super_admin' | 'admin' | 'employee'
create or replace function public.current_user_role() returns text
language sql stable security definer set search_path = '' as $$
  select case when (select auth.uid()) is null then 'anon' else coalesce(public.staff_role(), 'client') end
$$;

-- Permissions de l'utilisateur connecté, pour construire le menu de l'administration.
create or replace function public.my_permissions() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(rp.module, jsonb_build_object('read', rp.can_read, 'write', rp.can_write, 'delete', rp.can_delete)), '{}'::jsonb)
  from public.role_permissions rp where rp.role = public.staff_role()
$$;

-- Garde-fou : on ne peut pas supprimer / désactiver le dernier super administrateur.
create or replace function public.admins_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE','DELETE') and old.role = 'super_admin' and old.active
     and (tg_op = 'DELETE' or new.role <> 'super_admin' or not new.active)
     and not exists (select 1 from public.admins a where a.role = 'super_admin' and a.active and a.user_id <> old.user_id) then
    raise exception 'Impossible : il doit toujours rester au moins un super administrateur actif.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists admins_guard on public.admins;
create trigger admins_guard before update or delete on public.admins for each row execute function public.admins_guard();

-- Création automatique du profil à l'inscription (aucun rôle n'est lu des métadonnées).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_phone text := new.raw_user_meta_data->>'phone';
begin
  insert into public.profiles (id, email, full_name, phone)
  values (new.id, lower(new.email),
          left(coalesce(new.raw_user_meta_data->>'full_name', ''), 120),
          case when v_phone ~ '^[0-9+ ().-]{6,20}$' then v_phone else null end)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.handle_user_email_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = lower(new.email) where id = new.id;
  return new;
end $$;
drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed after update of email on auth.users for each row
  when (old.email is distinct from new.email) execute function public.handle_user_email_change();

-- Le client ne peut ni changer son identifiant ni son e-mail (synchronisé depuis Auth).
create or replace function public.profiles_guard() returns trigger
language plpgsql as $$
begin
  if pg_trigger_depth() = 1 then new.id := old.id; new.email := old.email; end if;
  return new;
end $$;
drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles for each row execute function public.profiles_guard();

create table if not exists public.addresses (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  label      text not null default 'Domicile' check (char_length(label) <= 60),
  recipient  text check (char_length(recipient) <= 120),
  phone      text check (phone is null or phone ~ '^[0-9+ ().-]{6,20}$'),
  city       text not null default 'Niamey' check (char_length(city) <= 80),
  neighborhood text check (char_length(neighborhood) <= 120),
  details    text not null check (char_length(details) between 3 and 300),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists addresses_user_idx on public.addresses (user_id);

create or replace function public.addresses_single_default() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.is_default then
    update public.addresses set is_default = false where user_id = new.user_id and id <> new.id and is_default;
  end if;
  return new;
end $$;
drop trigger if exists addresses_single_default on public.addresses;
create trigger addresses_single_default after insert or update of is_default on public.addresses
  for each row when (new.is_default) execute function public.addresses_single_default();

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

-- ---------------------------------------------------------------------
-- 5. DEVIS, COMMANDES
-- client_id NULL autorisé : vente au comptoir saisie par le personnel
-- (customer_name obligatoire dans ce cas).
-- ---------------------------------------------------------------------
create table if not exists public.quotes (
  id             uuid primary key default gen_random_uuid(),
  number         text not null unique,
  client_id      uuid references public.profiles(id) on delete restrict,
  customer_name  text check (char_length(customer_name) <= 160),
  customer_phone text check (customer_phone is null or customer_phone ~ '^[0-9+ ().-]{6,20}$'),
  status         text not null default 'requested' check (status in ('requested','validated','rejected','converted','expired')),
  description    text check (char_length(description) <= 2000),
  subtotal       bigint not null default 0 check (subtotal >= 0),
  discount       bigint not null default 0 check (discount >= 0),
  delivery_fee   bigint not null default 0 check (delivery_fee >= 0),
  total          bigint not null default 0 check (total >= 0),
  valid_until    date,
  admin_notes    text check (char_length(admin_notes) <= 1000),
  idempotency_key text check (char_length(idempotency_key) <= 100),
  validated_at   timestamptz,
  validated_by   uuid references auth.users(id) on delete set null,
  created_by     uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint quotes_customer_chk check (client_id is not null or coalesce(btrim(customer_name), '') <> '')
);
create unique index if not exists quotes_idem_key on public.quotes (client_id, idempotency_key) where idempotency_key is not null;
create index if not exists quotes_client_idx on public.quotes (client_id, created_at desc);
create index if not exists quotes_status_idx on public.quotes (status);

create table if not exists public.orders (
  id              uuid primary key default gen_random_uuid(),
  number          text not null unique,
  client_id       uuid references public.profiles(id) on delete restrict,
  customer_name   text check (char_length(customer_name) <= 160),
  customer_phone  text check (customer_phone is null or customer_phone ~ '^[0-9+ ().-]{6,20}$'),
  status          text not null default 'pending' check (status in ('pending','confirmed','in_production','ready','delivered','cancelled')),
  delivery_mode   text not null default 'pickup' check (delivery_mode in ('pickup','delivery')),
  delivery_address jsonb,
  subtotal        bigint not null default 0 check (subtotal >= 0),
  discount        bigint not null default 0 check (discount >= 0),
  delivery_fee    bigint not null default 0 check (delivery_fee >= 0),
  total           bigint not null default 0 check (total >= 0),
  amount_paid     bigint not null default 0 check (amount_paid >= 0),
  balance_due     bigint generated always as (greatest(total - amount_paid, 0)) stored,
  payment_status  text generated always as (case when amount_paid <= 0 then 'unpaid' when amount_paid < total then 'partial' else 'paid' end) stored,
  promotion_id    uuid references public.promotions(id) on delete set null,
  quote_id        uuid references public.quotes(id) on delete set null,
  notes           text check (char_length(notes) <= 1000),
  idempotency_key text check (char_length(idempotency_key) <= 100),
  stock_deducted  boolean not null default false,
  created_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint orders_customer_chk check (client_id is not null or coalesce(btrim(customer_name), '') <> '')
);
create unique index if not exists orders_idem_key on public.orders (client_id, idempotency_key) where idempotency_key is not null;
create index if not exists orders_client_idx on public.orders (client_id, created_at desc);
create index if not exists orders_status_idx on public.orders (status);
create index if not exists orders_created_idx on public.orders (created_at desc);

alter table public.quotes add column if not exists converted_order_id uuid references public.orders(id) on delete set null;

create table if not exists public.quote_items (
  id          uuid primary key default gen_random_uuid(),
  quote_id    uuid not null references public.quotes(id) on delete cascade,
  product_id  uuid references public.products(id) on delete set null,
  service_id  uuid references public.services(id) on delete set null,
  label       text not null check (char_length(label) between 1 and 200),
  description text check (char_length(description) <= 500),
  unit_price  bigint not null default 0 check (unit_price >= 0),
  quantity    numeric(12,2) not null default 1 check (quantity > 0),
  line_total  bigint generated always as (round(quantity * unit_price)::bigint) stored,
  created_at  timestamptz not null default now(),
  check (product_id is null or service_id is null)
);
create index if not exists quote_items_quote_idx on public.quote_items (quote_id);

create table if not exists public.order_items (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders(id) on delete cascade,
  product_id  uuid references public.products(id) on delete set null,
  service_id  uuid references public.services(id) on delete set null,
  creative_project_id uuid references public.creative_projects(id) on delete set null,
  label       text not null check (char_length(label) between 1 and 200),
  note        text check (char_length(note) <= 500),
  unit_price  bigint not null check (unit_price >= 0),
  quantity    numeric(12,2) not null check (quantity > 0),
  line_total  bigint generated always as (round(quantity * unit_price)::bigint) stored,
  created_at  timestamptz not null default now(),
  check (product_id is null or service_id is null)
);
create index if not exists order_items_order_idx on public.order_items (order_id);

create table if not exists public.order_status_history (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders(id) on delete cascade,
  from_status text,
  to_status   text not null,
  changed_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists order_status_history_order_idx on public.order_status_history (order_id, created_at);

-- ---------------------------------------------------------------------
-- 6. FACTURES, PAIEMENTS, REÇUS
-- ---------------------------------------------------------------------
create table if not exists public.invoices (
  id              uuid primary key default gen_random_uuid(),
  number          text not null unique,
  order_id        uuid not null references public.orders(id) on delete restrict,
  client_id       uuid references public.profiles(id) on delete restrict,
  status          text not null default 'issued' check (status in ('issued','paid','cancelled')),
  issue_date      date not null default current_date,
  due_date        date,
  subtotal        bigint not null default 0 check (subtotal >= 0),
  discount        bigint not null default 0 check (discount >= 0),
  delivery_fee    bigint not null default 0 check (delivery_fee >= 0),
  total           bigint not null default 0 check (total >= 0),
  lines           jsonb not null default '[]'::jsonb,
  client_snapshot jsonb not null default '{}'::jsonb,
  pdf_path        text,
  notes           text check (char_length(notes) <= 1000),
  created_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create unique index if not exists invoices_one_active_per_order on public.invoices (order_id) where status <> 'cancelled';
create index if not exists invoices_client_idx on public.invoices (client_id, created_at desc);

create table if not exists public.payments (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders(id) on delete restrict,
  client_id   uuid references public.profiles(id) on delete restrict,
  amount      bigint not null check (amount > 0),
  method      text not null check (char_length(method) between 2 and 40),
  status      text not null default 'validated' check (status in ('pending','validated','rejected')),
  reference   text check (char_length(reference) <= 120),
  note        text check (char_length(note) <= 500),
  paid_at     timestamptz not null default now(),
  received_by uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists payments_order_idx on public.payments (order_id);
create index if not exists payments_paid_at_idx on public.payments (paid_at desc);

create table if not exists public.receipts (
  id         uuid primary key default gen_random_uuid(),
  number     text not null unique,
  payment_id uuid not null unique references public.payments(id) on delete restrict,
  order_id   uuid not null references public.orders(id) on delete restrict,
  client_id  uuid references public.profiles(id) on delete restrict,
  amount     bigint not null check (amount > 0),
  status     text not null default 'issued' check (status in ('issued','void')),
  issued_at  timestamptz not null default now(),
  pdf_path   text,
  created_at timestamptz not null default now()
);
create index if not exists receipts_client_idx on public.receipts (client_id, issued_at desc);

-- ---------------------------------------------------------------------
-- 7. STOCK, ACHATS, DÉPENSES, LIVRAISONS
-- ---------------------------------------------------------------------
create table if not exists public.stock_movements (
  id             uuid primary key default gen_random_uuid(),
  product_id     uuid not null references public.products(id) on delete restrict,
  delta          numeric(12,2) not null check (delta <> 0),
  reason         text not null check (reason in ('initial','purchase','sale','return','adjustment','loss')),
  reference_type text,
  reference_id   uuid,
  unit_cost      bigint check (unit_cost is null or unit_cost >= 0),
  note           text check (char_length(note) <= 300),
  created_by     uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now()
);
create index if not exists stock_movements_product_idx on public.stock_movements (product_id, created_at desc);

create table if not exists public.purchases (
  id            uuid primary key default gen_random_uuid(),
  number        text not null unique,
  supplier_id   uuid not null references public.suppliers(id) on delete restrict,
  status        text not null default 'ordered' check (status in ('ordered','received','cancelled')),
  purchase_date date not null default current_date,
  total         bigint not null default 0 check (total >= 0),
  amount_paid   bigint not null default 0 check (amount_paid >= 0),
  notes         text check (char_length(notes) <= 1000),
  received_at   timestamptz,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists purchases_supplier_idx on public.purchases (supplier_id);

create table if not exists public.purchase_items (
  id          uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  product_id  uuid not null references public.products(id) on delete restrict,
  quantity    numeric(12,2) not null check (quantity > 0),
  unit_cost   bigint not null check (unit_cost >= 0),
  line_total  bigint generated always as (round(quantity * unit_cost)::bigint) stored
);
create index if not exists purchase_items_purchase_idx on public.purchase_items (purchase_id);

create table if not exists public.expenses (
  id           uuid primary key default gen_random_uuid(),
  category     text not null check (char_length(category) between 2 and 80),
  label        text not null check (char_length(label) between 2 and 200),
  amount       bigint not null check (amount > 0),
  expense_date date not null default current_date,
  supplier_id  uuid references public.suppliers(id) on delete set null,
  receipt_path text,
  notes        text check (char_length(notes) <= 1000),
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists expenses_date_idx on public.expenses (expense_date desc);

create table if not exists public.deliveries (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders(id) on delete cascade,
  status       text not null default 'to_prepare' check (status in ('to_prepare','in_transit','delivered','failed')),
  address      text check (char_length(address) <= 400),
  phone        text check (phone is null or phone ~ '^[0-9+ ().-]{6,20}$'),
  courier_name text check (char_length(courier_name) <= 120),
  fee          bigint not null default 0 check (fee >= 0),
  scheduled_at timestamptz,
  delivered_at timestamptz,
  notes        text check (char_length(notes) <= 500),
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists deliveries_order_idx on public.deliveries (order_id);

-- ---------------------------------------------------------------------
-- 8. NOTIFICATIONS, PARAMÈTRES, JOURNAL
-- audience 'user'  : destinataire = user_id
-- audience 'staff' : visible par tout le personnel autorisé (user_id NULL)
-- ---------------------------------------------------------------------
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  audience   text not null default 'user' check (audience in ('user','staff')),
  user_id    uuid references public.profiles(id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 160),
  body       text check (char_length(body) <= 1000),
  kind       text not null default 'info' check (char_length(kind) <= 40),
  link       text check (char_length(link) <= 200),
  read_at    timestamptz,
  created_at timestamptz not null default now(),
  check ((audience = 'user' and user_id is not null) or (audience = 'staff' and user_id is null))
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_staff_idx on public.notifications (created_at desc) where audience = 'staff';

create table if not exists public.settings (
  key        text primary key check (key ~ '^[a-z0-9_]{2,60}$'),
  value      jsonb not null,
  is_public  boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.activity_logs (
  id         bigint generated always as identity primary key,
  actor_id   uuid,
  action     text not null,
  entity     text not null,
  entity_id  text,
  details    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists activity_logs_created_idx on public.activity_logs (created_at desc);
create index if not exists activity_logs_entity_idx on public.activity_logs (entity, created_at desc);

-- ---------------------------------------------------------------------
-- 9. NOTIFICATIONS AUTOMATIQUES (fonction interne)
-- ---------------------------------------------------------------------
create or replace function public.notify_user(p_user uuid, p_title text, p_body text, p_kind text, p_link text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null then return; end if;
  insert into public.notifications (audience, user_id, title, body, kind, link) values ('user', p_user, p_title, p_body, p_kind, p_link);
end $$;

create or replace function public.notify_staff(p_title text, p_body text, p_kind text, p_link text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (audience, user_id, title, body, kind, link) values ('staff', null, p_title, p_body, p_kind, p_link);
end $$;

create or replace function public.notifications_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.staff_can('notifications', 'write') then   -- un client ne peut que marquer « lu »
    new.audience := old.audience; new.user_id := old.user_id; new.title := old.title;
    new.body := old.body; new.kind := old.kind; new.link := old.link; new.created_at := old.created_at;
  end if;
  return new;
end $$;
drop trigger if exists notifications_guard on public.notifications;
create trigger notifications_guard before update on public.notifications for each row execute function public.notifications_guard();

-- ---------------------------------------------------------------------
-- 10. STOCK : mouvements → quantité en stock
-- ---------------------------------------------------------------------
create or replace function public.stock_movements_apply() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_name text; v_qty numeric; v_new numeric;
begin
  select name, stock_qty into v_name, v_qty from public.products where id = new.product_id for update;
  if not found then raise exception 'Produit introuvable.'; end if;
  v_new := v_qty + new.delta;
  if v_new < 0 then raise exception 'Stock insuffisant pour « % » (disponible : %).', v_name, v_qty; end if;
  update public.products set stock_qty = v_new where id = new.product_id;
  new.created_by := coalesce(auth.uid(), new.created_by);
  return new;
end $$;
drop trigger if exists stock_movements_apply on public.stock_movements;
create trigger stock_movements_apply before insert on public.stock_movements for each row execute function public.stock_movements_apply();

-- ---------------------------------------------------------------------
-- 11. DEVIS : calcul des totaux, statuts, notifications
-- ---------------------------------------------------------------------
create or replace function public.quotes_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.number := public.next_doc_number('quote');
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.converted_order_id := null; new.validated_at := null; new.validated_by := null;
  else
    new.number := old.number; new.client_id := old.client_id; new.created_at := old.created_at;
    if new.status is distinct from old.status then
      if old.status in ('converted','rejected','expired') then raise exception 'Ce devis est clôturé : son statut ne peut plus changer.'; end if;
      if new.status = 'requested' then raise exception 'Un devis ne peut pas revenir au statut « demandé ».'; end if;
      if new.status = 'converted' and new.converted_order_id is null then raise exception 'Utilisez la conversion en commande.'; end if;
    end if;
  end if;
  new.total := greatest(new.subtotal - new.discount + new.delivery_fee, 0);
  if new.status = 'validated' and (tg_op = 'INSERT' or old.status is distinct from 'validated') then
    if new.total <= 0 then raise exception 'Renseignez les prix avant de valider le devis.'; end if;
    new.validated_at := now(); new.validated_by := auth.uid();
  end if;
  return new;
end $$;
drop trigger if exists quotes_before_write on public.quotes;
create trigger quotes_before_write before insert or update on public.quotes for each row execute function public.quotes_before_write();

create or replace function public.quotes_after_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.client_id is not null and auth.uid() = new.client_id then
      perform public.notify_staff('Nouvelle demande de devis', new.number, 'quote', '#/quotes');
    end if;
  elsif new.status is distinct from old.status and new.client_id is not null then
    if new.status = 'validated' then
      perform public.notify_user(new.client_id, 'Votre devis est prêt', 'Le devis ' || new.number || ' a été validé. Vous pouvez le confirmer.', 'quote', '#/orders');
    elsif new.status = 'rejected' then
      perform public.notify_user(new.client_id, 'Devis refusé', 'Le devis ' || new.number || ' n’a pas pu être accepté. Contactez-nous pour en discuter.', 'quote', '#/orders');
    end if;
  end if;
  return null;
end $$;
drop trigger if exists quotes_after_write on public.quotes;
create trigger quotes_after_write after insert or update on public.quotes for each row execute function public.quotes_after_write();

create or replace function public.quote_items_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_status text;
begin
  v_id := case when tg_op = 'DELETE' then old.quote_id else new.quote_id end;
  select status into v_status from public.quotes where id = v_id;
  if v_status is not null and v_status not in ('requested','validated') then
    raise exception 'Les lignes d’un devis clôturé ne peuvent plus être modifiées.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists quote_items_guard on public.quote_items;
create trigger quote_items_guard before insert or update or delete on public.quote_items for each row execute function public.quote_items_guard();

create or replace function public.quote_items_recalc() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  v_id := case when tg_op = 'DELETE' then old.quote_id else new.quote_id end;
  update public.quotes q set subtotal = (select coalesce(sum(line_total), 0) from public.quote_items where quote_id = v_id) where q.id = v_id;
  return null;
end $$;
drop trigger if exists quote_items_recalc on public.quote_items;
create trigger quote_items_recalc after insert or update or delete on public.quote_items for each row execute function public.quote_items_recalc();

-- ---------------------------------------------------------------------
-- 12. COMMANDES : statuts, stock, totaux, historique, notifications
-- ---------------------------------------------------------------------
create or replace function public.order_status_rank(s text) returns int
language sql immutable as $$
  select case s when 'pending' then 1 when 'confirmed' then 2 when 'in_production' then 3 when 'ready' then 4 when 'delivered' then 5 else 0 end
$$;

create or replace function public.order_status_label(s text) returns text
language sql immutable as $$
  select case s when 'pending' then 'en attente' when 'confirmed' then 'confirmée' when 'in_production' then 'en production'
                when 'ready' then 'prête' when 'delivered' then 'livrée' when 'cancelled' then 'annulée' else s end
$$;

create or replace function public.orders_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if tg_op = 'INSERT' then
    new.number := public.next_doc_number('order');
    new.status := 'pending'; new.amount_paid := 0; new.stock_deducted := false;
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.total := greatest(new.subtotal - new.discount + new.delivery_fee, 0);
    return new;
  end if;

  new.number := old.number; new.client_id := old.client_id; new.created_at := old.created_at;
  if pg_trigger_depth() = 1 then   -- modification directe : champs réservés au système
    new.amount_paid := old.amount_paid; new.stock_deducted := old.stock_deducted;
  end if;

  if new.status is distinct from old.status then
    if old.status in ('delivered','cancelled') then
      raise exception 'Une commande % ne peut plus changer de statut.', public.order_status_label(old.status);
    end if;
    if new.status <> 'cancelled' and public.order_status_rank(new.status) <= public.order_status_rank(old.status) then
      raise exception 'Changement de statut impossible : % → %.', public.order_status_label(old.status), public.order_status_label(new.status);
    end if;
    -- Sortie de stock à la confirmation (une seule fois), retour de stock en cas d'annulation.
    if new.status <> 'cancelled' and public.order_status_rank(new.status) >= 2 and not old.stock_deducted then
      for r in select oi.product_id, oi.quantity from public.order_items oi
               join public.products p on p.id = oi.product_id
               where oi.order_id = new.id and p.track_stock loop
        insert into public.stock_movements (product_id, delta, reason, reference_type, reference_id, note)
        values (r.product_id, -r.quantity, 'sale', 'orders', new.id, old.number);
      end loop;
      new.stock_deducted := true;
    elsif new.status = 'cancelled' and old.stock_deducted then
      for r in select oi.product_id, oi.quantity from public.order_items oi
               join public.products p on p.id = oi.product_id
               where oi.order_id = new.id and p.track_stock loop
        insert into public.stock_movements (product_id, delta, reason, reference_type, reference_id, note)
        values (r.product_id, r.quantity, 'return', 'orders', new.id, 'Annulation ' || old.number);
      end loop;
      new.stock_deducted := false;
    end if;
  end if;
  new.total := greatest(new.subtotal - new.discount + new.delivery_fee, 0);
  return new;
end $$;
drop trigger if exists orders_before_write on public.orders;
create trigger orders_before_write before insert or update on public.orders for each row execute function public.orders_before_write();

create or replace function public.orders_after_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.order_status_history (order_id, from_status, to_status, changed_by) values (new.id, null, new.status, auth.uid());
    if new.client_id is not null and auth.uid() = new.client_id then
      perform public.notify_staff('Nouvelle commande', new.number, 'order', '#/orders');
    end if;
  elsif new.status is distinct from old.status then
    insert into public.order_status_history (order_id, from_status, to_status, changed_by) values (new.id, old.status, new.status, auth.uid());
    perform public.notify_user(new.client_id, 'Commande ' || new.number,
      'Votre commande est maintenant ' || public.order_status_label(new.status) || '.', 'order', '#/tracking');
  end if;
  return null;
end $$;
drop trigger if exists orders_after_write on public.orders;
create trigger orders_after_write after insert or update on public.orders for each row execute function public.orders_after_write();

-- Lignes figées si la commande est livrée/annulée ou déjà facturée.
create or replace function public.order_items_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_status text;
begin
  v_id := case when tg_op = 'DELETE' then old.order_id else new.order_id end;
  select status into v_status from public.orders where id = v_id;
  if v_status is not null then
    if v_status in ('delivered','cancelled') then
      raise exception 'Les lignes d’une commande livrée ou annulée ne peuvent pas être modifiées.';
    end if;
    if exists (select 1 from public.invoices where order_id = v_id and status <> 'cancelled') then
      raise exception 'Une facture existe pour cette commande : annulez-la avant de modifier les lignes.';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists order_items_guard on public.order_items;
create trigger order_items_guard before insert or update or delete on public.order_items for each row execute function public.order_items_guard();

create or replace function public.order_items_recalc() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  v_id := case when tg_op = 'DELETE' then old.order_id else new.order_id end;
  update public.orders o set subtotal = (select coalesce(sum(line_total), 0) from public.order_items where order_id = v_id) where o.id = v_id;
  return null;
end $$;
drop trigger if exists order_items_recalc on public.order_items;
create trigger order_items_recalc after insert or update or delete on public.order_items for each row execute function public.order_items_recalc();

-- ---------------------------------------------------------------------
-- 13. PAIEMENTS, REÇUS, FACTURES
-- ---------------------------------------------------------------------
create or replace function public.payment_method_allowed(p_method text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_method = 'cash' or exists (
    select 1 from public.settings s, jsonb_array_elements(case when jsonb_typeof(s.value) = 'array' then s.value else '[]'::jsonb end) m
    where s.key = 'payment_methods' and m->>'id' = p_method and coalesce((m->>'enabled')::boolean, true)
  )
$$;

create or replace function public.payments_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders%rowtype; v_paid bigint;
begin
  if tg_op = 'UPDATE' then
    if old.status = 'validated' and (new.order_id <> old.order_id or new.amount <> old.amount or new.method <> old.method) then
      raise exception 'Un paiement validé ne peut pas être modifié (montant, mode ou commande).';
    end if;
    if old.status = 'validated' and new.status <> 'validated' then
      if new.status <> 'rejected' then raise exception 'Un paiement validé ne peut qu’être annulé (rejeté).'; end if;
      if not public.staff_can('payments', 'delete') then raise exception 'Seul un administrateur peut annuler un paiement validé.'; end if;
    end if;
    if old.status = 'rejected' and new.status <> 'rejected' then
      raise exception 'Un paiement rejeté ne peut plus être rétabli : enregistrez un nouveau paiement.';
    end if;
    new.client_id := old.client_id; new.received_by := old.received_by;
  end if;

  select * into v_order from public.orders where id = new.order_id for update;
  if not found then raise exception 'Commande introuvable.'; end if;
  if tg_op = 'INSERT' then
    new.client_id := v_order.client_id;
    new.received_by := coalesce(auth.uid(), new.received_by);
  end if;
  if (tg_op = 'INSERT' or new.method is distinct from old.method) and not public.payment_method_allowed(new.method) then
    raise exception 'Mode de paiement non activé : « % ».', new.method;
  end if;
  if new.status = 'validated' and (tg_op = 'INSERT' or old.status <> 'validated') then
    if v_order.status = 'cancelled' then raise exception 'Cette commande est annulée.'; end if;
    select coalesce(sum(amount), 0) into v_paid from public.payments where order_id = new.order_id and status = 'validated' and id <> new.id;
    if v_paid + new.amount > v_order.total then
      raise exception 'Le montant dépasse le reste à payer (% FCFA).', v_order.total - v_paid;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists payments_before_write on public.payments;
create trigger payments_before_write before insert or update on public.payments for each row execute function public.payments_before_write();

create or replace function public.payments_after_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_total bigint;
begin
  select coalesce(sum(amount), 0) into v_total from public.payments where order_id = new.order_id and status = 'validated';
  update public.orders set amount_paid = v_total where id = new.order_id;
  update public.invoices set status = case when v_total >= total and total > 0 then 'paid' else 'issued' end
   where order_id = new.order_id and status in ('issued','paid');
  if new.status = 'validated' then
    if not exists (select 1 from public.receipts where payment_id = new.id) then
      insert into public.receipts (payment_id, order_id, client_id, amount) values (new.id, new.order_id, new.client_id, new.amount);
      perform public.notify_user(new.client_id, 'Paiement reçu', 'Nous avons bien reçu votre paiement de ' || new.amount || ' FCFA.', 'payment', '#/orders');
    end if;
  elsif new.status = 'rejected' then
    update public.receipts set status = 'void' where payment_id = new.id and status <> 'void';
  end if;
  return null;
end $$;
drop trigger if exists payments_after_write on public.payments;
create trigger payments_after_write after insert or update on public.payments for each row execute function public.payments_after_write();

create or replace function public.receipts_guard() returns trigger
language plpgsql as $$
begin
  new.number := old.number; new.payment_id := old.payment_id; new.order_id := old.order_id;
  new.client_id := old.client_id; new.amount := old.amount; new.issued_at := old.issued_at;
  if pg_trigger_depth() = 1 then new.status := old.status; end if;
  return new;
end $$;
drop trigger if exists receipts_guard on public.receipts;
create trigger receipts_guard before update on public.receipts for each row execute function public.receipts_guard();

create or replace function public.invoices_guard() returns trigger
language plpgsql as $$
begin
  new.number := old.number; new.order_id := old.order_id; new.client_id := old.client_id;
  new.subtotal := old.subtotal; new.discount := old.discount; new.delivery_fee := old.delivery_fee;
  new.total := old.total; new.lines := old.lines; new.client_snapshot := old.client_snapshot; new.issue_date := old.issue_date;
  if old.status = 'cancelled' then new.status := 'cancelled'; end if;
  if pg_trigger_depth() = 1 and new.status <> 'cancelled' then new.status := old.status; end if;
  return new;
end $$;
drop trigger if exists invoices_guard on public.invoices;
create trigger invoices_guard before update on public.invoices for each row execute function public.invoices_guard();

-- ---------------------------------------------------------------------
-- 14. NUMÉROS AUTOMATIQUES : factures, reçus, achats
-- ---------------------------------------------------------------------
drop trigger if exists invoices_number on public.invoices;
create trigger invoices_number before insert on public.invoices for each row execute function public.assign_doc_number('invoice');
drop trigger if exists receipts_number on public.receipts;
create trigger receipts_number before insert on public.receipts for each row execute function public.assign_doc_number('receipt');
drop trigger if exists purchases_number on public.purchases;
create trigger purchases_number before insert or update on public.purchases for each row execute function public.assign_doc_number('purchase');

-- Total d'un achat = somme des lignes.
create or replace function public.purchase_items_recalc() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  v_id := case when tg_op = 'DELETE' then old.purchase_id else new.purchase_id end;
  if exists (select 1 from public.purchases where id = v_id and status <> 'ordered') then
    raise exception 'Un achat reçu ou annulé ne peut plus être modifié.';
  end if;
  update public.purchases p set total = (select coalesce(sum(line_total), 0) from public.purchase_items where purchase_id = v_id) where p.id = v_id;
  return null;
end $$;
drop trigger if exists purchase_items_recalc on public.purchase_items;
create trigger purchase_items_recalc after insert or update or delete on public.purchase_items for each row execute function public.purchase_items_recalc();

-- ---------------------------------------------------------------------
-- 15. CRÉATIONS DU STUDIO
-- ---------------------------------------------------------------------
create or replace function public.creative_projects_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_staff boolean := public.staff_can('creative', 'write');
begin
  if tg_op = 'INSERT' then
    if not v_staff then new.status := 'draft'; new.admin_notes := null; new.submitted_at := null; end if;
    return new;
  end if;
  new.client_id := old.client_id;
  if not v_staff then
    new.admin_notes := old.admin_notes; new.submitted_at := old.submitted_at;
    if old.status <> 'draft' then raise exception 'Ce projet a déjà été envoyé : il ne peut plus être modifié.'; end if;
    if new.status not in ('draft','submitted') then raise exception 'Statut non autorisé.'; end if;
    if new.status = 'submitted' then new.submitted_at := now(); end if;
  end if;
  return new;
end $$;
drop trigger if exists creative_projects_guard on public.creative_projects;
create trigger creative_projects_guard before insert or update on public.creative_projects for each row execute function public.creative_projects_guard();

create or replace function public.creative_projects_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'submitted' then
      perform public.notify_staff('Nouveau projet créatif', new.title, 'creative', '#/achievements');
    elsif new.status in ('accepted','rejected','in_review') then
      perform public.notify_user(new.client_id, 'Votre projet « ' || new.title || ' »',
        case new.status when 'accepted' then 'Votre projet a été accepté.' when 'rejected' then 'Votre projet n’a pas pu être accepté.' else 'Votre projet est en cours d’examen.' end,
        'creative', '#/orders');
    end if;
  end if;
  return null;
end $$;
drop trigger if exists creative_projects_after on public.creative_projects;
create trigger creative_projects_after after update on public.creative_projects for each row execute function public.creative_projects_after();

-- ---------------------------------------------------------------------
-- 16. PARAMÈTRES : validation des clés connues
-- ---------------------------------------------------------------------
create or replace function public.settings_validate() returns trigger
language plpgsql as $$
begin
  if new.key = 'delivery_fee' and not coalesce(jsonb_typeof(new.value) = 'object' and (new.value->>'amount') ~ '^[0-9]{1,9}$', false) then
    raise exception 'delivery_fee doit être de la forme {"amount": nombre entier}.';
  end if;
  if new.key = 'payment_methods' and jsonb_typeof(new.value) <> 'array' then
    raise exception 'payment_methods doit être une liste.';
  end if;
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists settings_validate on public.settings;
create trigger settings_validate before insert or update on public.settings for each row execute function public.settings_validate();

-- ---------------------------------------------------------------------
-- 17. JOURNAL D'ACTIVITÉ (sans montants ni données personnelles)
-- ---------------------------------------------------------------------
create or replace function public.log_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_new jsonb; v_old jsonb; v_row jsonb; v_keys jsonb;
begin
  v_row := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  if tg_op = 'UPDATE' then
    v_new := to_jsonb(new); v_old := to_jsonb(old);
    select coalesce(jsonb_agg(k), '[]'::jsonb) into v_keys
    from jsonb_object_keys(v_new) k where k <> 'updated_at' and v_new->k is distinct from v_old->k;
  else v_keys := '[]'::jsonb; end if;
  insert into public.activity_logs (actor_id, action, entity, entity_id, details)
  values (auth.uid(), lower(tg_op), tg_table_name, v_row->>coalesce(tg_argv[0], 'id'),
          jsonb_build_object('label', coalesce(v_row->>'number', v_row->>'name', v_row->>'title', v_row->>'key'), 'changed', v_keys));
  return null;
end $$;

do $$
declare t record;
begin
  for t in select * from (values
    ('orders','id'),('quotes','id'),('invoices','id'),('payments','id'),('products','id'),('services','id'),
    ('stock_movements','id'),('purchases','id'),('expenses','id'),('deliveries','id'),('promotions','id'),
    ('creative_projects','id'),('admins','user_id'),('settings','key')
  ) as v(tbl, pk) loop
    execute format('drop trigger if exists z_log_activity on public.%I', t.tbl);
    execute format('create trigger z_log_activity after insert or update or delete on public.%I for each row execute function public.log_activity(%L)', t.tbl, t.pk);
  end loop;
end $$;

-- Module de permission associé à une entité du journal.
create or replace function public.activity_module(p_entity text) returns text
language sql immutable as $$
  select case p_entity
    when 'orders' then 'orders' when 'quotes' then 'quotes' when 'invoices' then 'invoices' when 'payments' then 'payments'
    when 'products' then 'products' when 'services' then 'services' when 'stock_movements' then 'stock'
    when 'purchases' then 'purchases' when 'expenses' then 'expenses' when 'deliveries' then 'deliveries'
    when 'promotions' then 'promotions' when 'creative_projects' then 'creative' when 'admins' then 'admins'
    when 'settings' then 'settings' else 'reports' end
$$;

-- ---------------------------------------------------------------------
-- 18. updated_at AUTOMATIQUE
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','admins','addresses','suppliers','services','products','product_costs','promotions',
    'achievements','partners','creative_projects','quotes','orders','invoices','payments','purchases','expenses','deliveries'] loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 19. FONCTIONS MÉTIER (appelées par l'application avec supabase.rpc)
-- Les prix sont TOUJOURS lus en base : le client n'envoie jamais un prix.
-- ---------------------------------------------------------------------

-- Crée une commande pour le client connecté. p_items = [{"type":"product|service","id":"uuid","quantity":2,"note":"…","creative_project_id":"uuid"}]
create or replace function public.create_order(
  p_items jsonb, p_delivery_mode text default 'pickup', p_address_id uuid default null,
  p_notes text default null, p_promo_code text default null, p_idempotency_key text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_order uuid; v_item jsonb; v_type text; v_id uuid; v_qty numeric; v_name text; v_price bigint; v_active boolean;
  v_track boolean; v_stock numeric; v_cp uuid;
  v_fee bigint := 0; v_addr jsonb; v_subtotal bigint; v_discount bigint := 0; v_promo public.promotions%rowtype;
begin
  if v_uid is null then raise exception 'Connectez-vous pour passer commande.' using errcode = '28000'; end if;
  if not exists (select 1 from public.profiles where id = v_uid) then raise exception 'Profil introuvable.'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Votre panier est vide.'; end if;
  if jsonb_array_length(p_items) > 50 then raise exception 'Le panier contient trop de lignes (maximum 50).'; end if;
  if p_delivery_mode not in ('pickup','delivery') then raise exception 'Mode de livraison invalide.'; end if;

  if p_idempotency_key is not null then   -- évite les doubles commandes
    select id into v_order from public.orders where client_id = v_uid and idempotency_key = p_idempotency_key;
    if found then return v_order; end if;
  end if;
  if (select count(*) from public.orders where client_id = v_uid and status = 'pending') >= 20 then
    raise exception 'Vous avez déjà beaucoup de commandes en attente. Contactez-nous.';
  end if;

  if p_delivery_mode = 'delivery' then
    if p_address_id is null then raise exception 'Choisissez une adresse de livraison.'; end if;
    select to_jsonb(a) - 'user_id' - 'created_at' - 'updated_at' into v_addr from public.addresses a where a.id = p_address_id and a.user_id = v_uid;
    if v_addr is null then raise exception 'Adresse de livraison introuvable.'; end if;
    select coalesce((value->>'amount')::bigint, 0) into v_fee from public.settings where key = 'delivery_fee';
    v_fee := coalesce(v_fee, 0);
  end if;

  begin
    insert into public.orders (client_id, delivery_mode, delivery_address, delivery_fee, notes, idempotency_key, created_by)
    values (v_uid, p_delivery_mode, v_addr, v_fee, left(p_notes, 1000), p_idempotency_key, v_uid)
    returning id into v_order;
  exception when unique_violation then   -- double clic simultané
    select id into v_order from public.orders where client_id = v_uid and idempotency_key = p_idempotency_key;
    if found then return v_order; end if;
    raise;
  end;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_type := v_item->>'type';
    begin v_id := (v_item->>'id')::uuid; exception when others then raise exception 'Article invalide dans le panier.'; end;
    begin v_qty := (v_item->>'quantity')::numeric; exception when others then raise exception 'Quantité invalide.'; end;
    if v_qty is null or v_qty <= 0 or v_qty > 100000 then raise exception 'Quantité invalide.'; end if;
    v_cp := null;
    if v_item->>'creative_project_id' is not null then
      begin v_cp := (v_item->>'creative_project_id')::uuid; exception when others then raise exception 'Projet créatif invalide.'; end;
      if not exists (select 1 from public.creative_projects where id = v_cp and client_id = v_uid) then raise exception 'Projet créatif introuvable.'; end if;
    end if;

    if v_type = 'product' then
      select name, sale_price, active, track_stock, stock_qty into v_name, v_price, v_active, v_track, v_stock from public.products where id = v_id;
      if not found or not v_active then raise exception 'Un produit du panier n’est plus disponible.'; end if;
      if v_track and v_stock < v_qty then raise exception 'Stock insuffisant pour « % » (disponible : %).', v_name, v_stock; end if;
      insert into public.order_items (order_id, product_id, creative_project_id, label, unit_price, quantity, note)
      values (v_order, v_id, v_cp, v_name, v_price, v_qty, left(v_item->>'note', 500));
    elsif v_type = 'service' then
      select name, base_price, active into v_name, v_price, v_active from public.services where id = v_id;
      if not found or not v_active then raise exception 'Un service du panier n’est plus disponible.'; end if;
      if v_price is null then raise exception 'Le service « % » est sur devis : utilisez la demande de devis.', v_name; end if;
      insert into public.order_items (order_id, service_id, creative_project_id, label, unit_price, quantity, note)
      values (v_order, v_id, v_cp, v_name, v_price, v_qty, left(v_item->>'note', 500));
    else
      raise exception 'Type d’article invalide.';
    end if;
  end loop;

  select coalesce(sum(line_total), 0) into v_subtotal from public.order_items where order_id = v_order;

  if p_promo_code is not null and btrim(p_promo_code) <> '' then
    select * into v_promo from public.promotions
     where code = upper(btrim(p_promo_code)) and active
       and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at >= now())
       and (max_uses is null or used_count < max_uses)
     for update;
    if not found then raise exception 'Code promotionnel invalide ou expiré.'; end if;
    if v_subtotal < v_promo.min_order_amount then raise exception 'Ce code exige un minimum de % FCFA.', v_promo.min_order_amount; end if;
    v_discount := case v_promo.kind when 'percent' then round(v_subtotal * v_promo.value / 100.0)::bigint else v_promo.value end;
    v_discount := least(v_discount, v_subtotal);
    update public.promotions set used_count = used_count + 1 where id = v_promo.id;
    update public.orders set discount = v_discount, promotion_id = v_promo.id where id = v_order;
  end if;
  return v_order;
end $$;

-- Demande de devis par un client (les prix seront saisis par l'administration).
-- p_items = [{"label":"Affiche A1","quantity":10,"description":"…","service_id":"uuid"}]
create or replace function public.request_quote(p_description text, p_items jsonb, p_idempotency_key text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_quote uuid; v_item jsonb; v_label text; v_qty numeric; v_svc uuid;
begin
  if v_uid is null then raise exception 'Connectez-vous pour demander un devis.' using errcode = '28000'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Ajoutez au moins une ligne à votre demande.'; end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'Trop de lignes (maximum 30).'; end if;
  if p_idempotency_key is not null then
    select id into v_quote from public.quotes where client_id = v_uid and idempotency_key = p_idempotency_key;
    if found then return v_quote; end if;
  end if;
  if (select count(*) from public.quotes where client_id = v_uid and status = 'requested') >= 20 then
    raise exception 'Vous avez déjà beaucoup de demandes en attente. Contactez-nous.';
  end if;
  begin
    insert into public.quotes (client_id, description, idempotency_key, created_by)
    values (v_uid, left(p_description, 2000), p_idempotency_key, v_uid) returning id into v_quote;
  exception when unique_violation then
    select id into v_quote from public.quotes where client_id = v_uid and idempotency_key = p_idempotency_key;
    if found then return v_quote; end if;
    raise;
  end;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_label := left(btrim(coalesce(v_item->>'label', '')), 200);
    if v_label = '' then raise exception 'Chaque ligne doit avoir un intitulé.'; end if;
    begin v_qty := coalesce((v_item->>'quantity')::numeric, 1); exception when others then raise exception 'Quantité invalide.'; end;
    if v_qty <= 0 or v_qty > 100000 then raise exception 'Quantité invalide.'; end if;
    v_svc := null;
    begin v_svc := (v_item->>'service_id')::uuid; exception when others then v_svc := null; end;
    if v_svc is not null and not exists (select 1 from public.services where id = v_svc) then v_svc := null; end if;
    insert into public.quote_items (quote_id, service_id, label, description, unit_price, quantity)
    values (v_quote, v_svc, v_label, left(v_item->>'description', 500), 0, v_qty);
  end loop;
  return v_quote;
end $$;

-- Transforme un devis validé en commande (par le personnel, ou par le client propriétaire).
create or replace function public.convert_quote_to_order(p_quote_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_q public.quotes%rowtype; v_order uuid; v_staff boolean;
begin
  if v_uid is null then raise exception 'Connexion requise.' using errcode = '28000'; end if;
  select * into v_q from public.quotes where id = p_quote_id for update;
  if not found then raise exception 'Devis introuvable.'; end if;
  v_staff := public.staff_can('quotes', 'write') and public.staff_can('orders', 'write');
  if not v_staff and v_q.client_id is distinct from v_uid then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  if v_q.status <> 'validated' then raise exception 'Seul un devis validé peut devenir une commande.'; end if;
  if v_q.valid_until is not null and v_q.valid_until < current_date then raise exception 'Ce devis a expiré.'; end if;
  if not exists (select 1 from public.quote_items where quote_id = p_quote_id) then raise exception 'Ce devis ne contient aucune ligne.'; end if;
  insert into public.orders (client_id, customer_name, customer_phone, quote_id, discount, delivery_fee, notes, created_by)
  values (v_q.client_id, v_q.customer_name, v_q.customer_phone, v_q.id, v_q.discount, v_q.delivery_fee, left(v_q.description, 1000), v_uid)
  returning id into v_order;
  insert into public.order_items (order_id, product_id, service_id, label, unit_price, quantity, note)
  select v_order, product_id, service_id, label, unit_price, quantity, description from public.quote_items where quote_id = p_quote_id;
  update public.quotes set status = 'converted', converted_order_id = v_order where id = p_quote_id;
  return v_order;
end $$;

-- Annulation par le client tant que la commande est « en attente » et sans paiement.
create or replace function public.cancel_my_order(p_order_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_o public.orders%rowtype;
begin
  select * into v_o from public.orders where id = p_order_id and client_id = auth.uid() for update;
  if not found then raise exception 'Commande introuvable.'; end if;
  if v_o.status <> 'pending' or v_o.amount_paid > 0 then
    raise exception 'Cette commande ne peut plus être annulée en ligne. Contactez-nous.';
  end if;
  update public.orders set status = 'cancelled' where id = p_order_id;
end $$;

-- Génère la facture d'une commande (lignes figées). Le PDF est produit côté application (étape 6).
create or replace function public.create_invoice_from_order(p_order_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_o public.orders%rowtype; v_id uuid; v_lines jsonb; v_snap jsonb;
begin
  if not public.staff_can('invoices', 'write') then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  select * into v_o from public.orders where id = p_order_id for update;
  if not found then raise exception 'Commande introuvable.'; end if;
  if v_o.status = 'cancelled' then raise exception 'Impossible de facturer une commande annulée.'; end if;
  if v_o.total <= 0 then raise exception 'Le total de la commande est nul.'; end if;
  if exists (select 1 from public.invoices where order_id = p_order_id and status <> 'cancelled') then
    raise exception 'Une facture existe déjà pour cette commande.';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('label', label, 'quantity', quantity, 'unit_price', unit_price, 'line_total', line_total) order by created_at), '[]'::jsonb)
    into v_lines from public.order_items where order_id = p_order_id;
  select jsonb_build_object('name', coalesce(nullif(p.full_name, ''), v_o.customer_name), 'phone', coalesce(p.phone, v_o.customer_phone), 'email', p.email)
    into v_snap from (select 1) x left join public.profiles p on p.id = v_o.client_id;
  insert into public.invoices (order_id, client_id, status, subtotal, discount, delivery_fee, total, lines, client_snapshot, created_by)
  values (p_order_id, v_o.client_id, case when v_o.amount_paid >= v_o.total then 'paid' else 'issued' end,
          v_o.subtotal, v_o.discount, v_o.delivery_fee, v_o.total, v_lines, coalesce(v_snap, '{}'::jsonb), auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- Réception d'un achat : entrées en stock + dernier prix d'achat.
create or replace function public.receive_purchase(p_purchase_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_p public.purchases%rowtype; r record;
begin
  if not public.staff_can('purchases', 'write') then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  select * into v_p from public.purchases where id = p_purchase_id for update;
  if not found then raise exception 'Achat introuvable.'; end if;
  if v_p.status <> 'ordered' then raise exception 'Cet achat est déjà clôturé.'; end if;
  if not exists (select 1 from public.purchase_items where purchase_id = p_purchase_id) then raise exception 'Cet achat ne contient aucune ligne.'; end if;
  for r in select product_id, quantity, unit_cost from public.purchase_items where purchase_id = p_purchase_id loop
    insert into public.stock_movements (product_id, delta, reason, reference_type, reference_id, unit_cost, note)
    values (r.product_id, r.quantity, 'purchase', 'purchases', p_purchase_id, r.unit_cost, v_p.number);
    insert into public.product_costs (product_id, purchase_price, supplier_id)
    values (r.product_id, r.unit_cost, v_p.supplier_id)
    on conflict (product_id) do update set purchase_price = excluded.purchase_price, supplier_id = excluded.supplier_id;
  end loop;
  update public.purchases set status = 'received', received_at = now() where id = p_purchase_id;
end $$;

-- Super administrateur : donne un rôle de personnel à une personne déjà inscrite (e-mail).
-- Aucun mot de passe n'est jamais créé ou stocké ici.
create or replace function public.promote_to_staff(p_email text, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid;
begin
  if public.staff_role() is distinct from 'super_admin' then raise exception 'Réservé au super administrateur.' using errcode = '42501'; end if;
  if p_role not in ('super_admin','admin','employee') then raise exception 'Rôle invalide.'; end if;
  select id into v_uid from auth.users where lower(email) = lower(btrim(p_email));
  if v_uid is null then raise exception 'Aucun compte avec cet e-mail : la personne doit d’abord créer son compte.'; end if;
  insert into public.admins (user_id, role, active, created_by) values (v_uid, p_role, true, auth.uid())
  on conflict (user_id) do update set role = excluded.role, active = true;
end $$;

-- AMORÇAGE (une seule fois, depuis le SQL Editor) : premier super administrateur.
-- Refuse de s'exécuter si un super administrateur actif existe déjà.
create or replace function public.bootstrap_super_admin(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid;
begin
  if exists (select 1 from public.admins where role = 'super_admin' and active) then
    raise exception 'Un super administrateur existe déjà. Utilisez promote_to_staff depuis l’administration.';
  end if;
  select id into v_uid from auth.users where lower(email) = lower(btrim(p_email));
  if v_uid is null then raise exception 'Aucun compte Auth avec cet e-mail. Créez-le d’abord dans Authentication > Users.'; end if;
  insert into public.admins (user_id, role, active, created_by) values (v_uid, 'super_admin', true, v_uid)
  on conflict (user_id) do update set role = 'super_admin', active = true;
end $$;

-- Indicateurs du tableau de bord (null si le rôle n'a pas accès à la donnée).
create or replace function public.admin_dashboard() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_start timestamptz := date_trunc('day', now() at time zone 'Africa/Niamey') at time zone 'Africa/Niamey';
        v_month timestamptz := date_trunc('month', now() at time zone 'Africa/Niamey') at time zone 'Africa/Niamey';
begin
  if not public.staff_can('dashboard') then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'revenue_total', case when public.staff_can('payments') then (select coalesce(sum(amount), 0) from public.payments where status = 'validated') end,
    'revenue_month', case when public.staff_can('payments') then (select coalesce(sum(amount), 0) from public.payments where status = 'validated' and paid_at >= v_month) end,
    'sales_30d', case when public.staff_can('payments') then (
        select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'total', d.total) order by d.day), '[]'::jsonb)
        from (select (paid_at at time zone 'Africa/Niamey')::date as day, sum(amount) as total from public.payments
              where status = 'validated' and paid_at >= now() - interval '30 days' group by 1) d) end,
    'orders_today',   case when public.staff_can('orders') then (select count(*) from public.orders where created_at >= v_start and status <> 'cancelled') end,
    'orders_pending', case when public.staff_can('orders') then (select count(*) from public.orders where status = 'pending') end,
    'orders_done',    case when public.staff_can('orders') then (select count(*) from public.orders where status = 'delivered') end,
    'clients',        case when public.staff_can('clients') then (select count(*) from public.profiles p where not exists (select 1 from public.admins a where a.user_id = p.id)) end,
    'products_available', case when public.staff_can('products') then (select count(*) from public.products where active and (not track_stock or stock_qty > 0)) end,
    'low_stock',      case when public.staff_can('stock') then (select count(*) from public.products where active and track_stock and stock_qty <= low_stock_threshold) end,
    'recent_activity', (select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb) from (
        select id, action, entity, entity_id, details, created_at from public.activity_logs
        where public.staff_can(public.activity_module(entity)) order by created_at desc limit 10) l)
  );
end $$;

-- Recherche globale de l'administration (5 résultats max par catégorie, selon les droits).
create or replace function public.admin_search(p_q text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := btrim(coalesce(p_q, '')); v_like text; r jsonb := '{}'::jsonb;
begin
  if not public.is_staff() then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  if char_length(v_q) < 2 then return r; end if;
  v_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  if public.staff_can('clients') then
    r := r || jsonb_build_object('clients', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id', p.id, 'label', coalesce(nullif(p.full_name, ''), p.email), 'sub', coalesce(p.phone, p.email)) x
      from public.profiles p where p.full_name ilike v_like or p.phone ilike v_like or p.email ilike v_like order by p.full_name limit 5) s), '[]'::jsonb));
  end if;
  if public.staff_can('orders') then
    r := r || jsonb_build_object('orders', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id', o.id, 'label', o.number, 'sub', coalesce(nullif(p.full_name, ''), o.customer_name)) x
      from public.orders o left join public.profiles p on p.id = o.client_id
      where o.number ilike v_like or o.customer_name ilike v_like or p.full_name ilike v_like order by o.created_at desc limit 5) s), '[]'::jsonb));
  end if;
  if public.staff_can('quotes') then
    r := r || jsonb_build_object('quotes', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id', q.id, 'label', q.number, 'sub', coalesce(nullif(p.full_name, ''), q.customer_name)) x
      from public.quotes q left join public.profiles p on p.id = q.client_id
      where q.number ilike v_like or q.customer_name ilike v_like or p.full_name ilike v_like order by q.created_at desc limit 5) s), '[]'::jsonb));
  end if;
  if public.staff_can('invoices') then
    r := r || jsonb_build_object('invoices', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id', i.id, 'label', i.number, 'sub', i.status) x
      from public.invoices i where i.number ilike v_like order by i.created_at desc limit 5) s), '[]'::jsonb));
  end if;
  if public.staff_can('products') then
    r := r || jsonb_build_object('products', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id', pr.id, 'label', pr.name, 'sub', pr.sku) x
      from public.products pr where pr.name ilike v_like or pr.sku ilike v_like order by pr.name limit 5) s), '[]'::jsonb));
  end if;
  if public.staff_can('services') then
    r := r || jsonb_build_object('services', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id', sv.id, 'label', sv.name) x
      from public.services sv where sv.name ilike v_like order by sv.name limit 5) s), '[]'::jsonb));
  end if;
  return r;
end $$;

-- ---------------------------------------------------------------------
-- 20. TEMPS RÉEL (Supabase Realtime) — soumis aux politiques RLS
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['orders','order_status_history','quotes','payments','notifications','creative_projects','deliveries','products'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
