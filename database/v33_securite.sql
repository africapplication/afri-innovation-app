-- V33 : correctif de suppression de compte. Exécuter après v32.
begin;
create or replace function public.profiles_unlink() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v record;
begin
  perform set_config('afric.purge', old.id::text, true);
  -- Un document doit garder un nom de client une fois détaché du compte.
  update public.orders set customer_name = 'Compte supprimé' where client_id = old.id and coalesce(customer_name, '') = '';
  update public.quotes set customer_name = 'Compte supprimé' where client_id = old.id and coalesce(customer_name, '') = '';
  for v in select c.conrelid::regclass as t, a.attname as col from pg_catalog.pg_constraint c
    join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'public.profiles'::regclass and c.confdeltype in ('r','a') and not a.attnotnull
  loop
    execute format('update %s set %I = null where %I = $1', v.t, v.col, v.col) using old.id;
  end loop;
  return old;
end $$;
commit;
