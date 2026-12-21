-- À exécuter une fois dans le SQL Editor de Supabase.
create or replace function public.has_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where role = 'super_admin' and active) $$;

create or replace function public.claim_first_admin() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  lock table public.admins in exclusive mode;  -- un seul « premier » possible
  if public.has_admin() then raise exception 'Un administrateur existe déjà.'; end if;
  insert into public.admins (user_id, role, active, created_by) values (auth.uid(), 'super_admin', true, auth.uid())
  on conflict (user_id) do update set role = 'super_admin', active = true;
end $$;
revoke all on function public.claim_first_admin() from public, anon;
grant execute on function public.claim_first_admin() to authenticated;
grant execute on function public.has_admin() to anon, authenticated;
