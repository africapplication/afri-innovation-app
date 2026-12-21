-- AFRIC INNOVATION — schéma, partie 8/11. À exécuter après la partie 7. Peut être relancée sans risque.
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
