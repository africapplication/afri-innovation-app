-- AFRIC INNOVATION — schéma, partie 11/11. À exécuter après la partie 10. Peut être relancée sans risque.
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
