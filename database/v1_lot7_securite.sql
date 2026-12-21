-- LOT 7 : durcissement. Idempotent. À exécuter en DERNIER (et à relancer après tout ancien script).

-- 1. Premier administrateur : verrou définitif, même si le super administrateur est ensuite désactivé.
create table if not exists public.first_admin_lock (done boolean primary key default true check (done));
alter table public.first_admin_lock enable row level security;
revoke all on public.first_admin_lock from anon, authenticated;
insert into public.first_admin_lock select true where exists (select 1 from public.admins) on conflict do nothing;
create or replace function public.lock_first_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin insert into public.first_admin_lock values (true) on conflict do nothing; return null; end $$;
drop trigger if exists lock_first_admin on public.admins;
create trigger lock_first_admin after insert on public.admins for each statement execute function public.lock_first_admin();
create or replace function public.has_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.first_admin_lock) or exists (select 1 from public.admins) $$;
grant execute on function public.has_admin() to anon, authenticated;

-- 2. Variantes : l'ancienne politique « tout le personnel » ne doit pas revenir (droits du module produits seuls).
drop policy if exists product_variants_staff_all on public.product_variants;
