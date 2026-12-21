-- AFRIC INNOVATION — schéma, partie 1/11. Exécuter les parties 1 à 11 dans l'ordre. Peut être relancée sans risque.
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
