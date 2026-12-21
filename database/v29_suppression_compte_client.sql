-- AFRIC INNOVATION — suppression du compte client (V1.0.1)
-- À exécuter dans Supabase > SQL Editor avec le rôle postgres.
-- Les documents commerciaux sont conservés ; leurs références client facultatives
-- sont dissociées avant la suppression du profil. Les tables en CASCADE suivent
-- leurs règles de suppression existantes.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v record;
begin
  if v_uid is null then
    raise exception 'Authentification requise.';
  end if;

  -- Un compte du personnel ne peut pas être supprimé depuis l'espace client.
  if exists (select 1 from public.admins a where a.user_id = v_uid) then
    raise exception 'Compte du personnel : suppression réservée à la gestion administrative.';
  end if;

  -- Les références RESTRICT / NO ACTION facultatives sont neutralisées pour
  -- conserver les commandes, factures et documents légalement/comptablement utiles.
  for v in
    select ns.nspname as schema_name,
           rel.relname as table_name,
           att.attname as column_name,
           att.attnotnull as not_null,
           c.conname as constraint_name
      from pg_catalog.pg_constraint c
      join pg_catalog.pg_class rel on rel.oid = c.conrelid
      join pg_catalog.pg_namespace ns on ns.oid = rel.relnamespace
      join lateral unnest(c.conkey) with ordinality as ck(attnum, ord) on true
      join lateral unnest(c.confkey) with ordinality as fk(attnum, ord) on fk.ord = ck.ord
      join pg_catalog.pg_attribute att on att.attrelid = rel.oid and att.attnum = ck.attnum
     where c.contype = 'f'
       and c.confrelid = 'public.profiles'::pg_catalog.regclass
       and c.confdeltype in ('r', 'a')
  loop
    if v.not_null then
      raise exception 'Suppression bloquée par la relation %.% (%). Migration de conservation requise.',
        v.schema_name, v.table_name, v.constraint_name;
    end if;
    execute pg_catalog.format(
      'update %I.%I set %I = null where %I = $1',
      v.schema_name, v.table_name, v.column_name, v.column_name
    ) using v_uid;
  end loop;

  delete from auth.users where id = v_uid;
  if not found then
    raise exception 'Compte introuvable.';
  end if;
end;
$$;

revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;
