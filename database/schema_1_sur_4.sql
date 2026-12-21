-- AFRIC INNOVATION — schema, PARTIE 1 SUR 4 (à exécuter dans l'ordre 1, 2, 3, 4)
-- Contient : 0. UTILITAIRES … 4. NUMÉROTATION DES DOCUMENTS (CMD / DEV / FAC / REC / ACH — année — n°)
-- Idempotent : en cas d'erreur, corrigez puis relancez cette partie.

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
