-- LOT 2 : journal détaillé et alertes de l'accueil.
-- Idempotent (create or replace). À exécuter APRÈS schema.sql et les scripts précédents.
-- Les détails sont calculés à la lecture : l'ancien journal est enrichi lui aussi.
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
    'low_stock_items', case when public.staff_can('stock') then (
        select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) from (
          select name, stock_qty as qty from public.products
          where active and track_stock and stock_qty <= low_stock_threshold order by stock_qty, name limit 3) s) end,
    'payments_waiting', case when public.staff_can('payments') then (
        select jsonb_build_object('count', count(*), 'total', coalesce(sum(amount), 0)) from public.payments where status = 'pending') end,
    'orders_todo', case when public.staff_can('orders') then (select count(*) from public.orders where status in ('pending','confirmed')) end,
    'recent_activity', (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc, r.id desc), '[]'::jsonb) from (
      select l.id, l.action, l.entity, l.entity_id, l.details, l.created_at,
             i.name, i.qty, i.amount,
             coalesce(nullif(a.full_name, ''), a.email, case when l.actor_id is null then 'Système' else 'Compte supprimé' end) as author
      from (select * from public.activity_logs
            where public.staff_can(public.activity_module(entity))
            order by created_at desc, id desc limit 10) l
      left join public.profiles a on a.id = l.actor_id
      left join lateral (
        select p.name, m.delta as qty, null::bigint as amount
          from public.stock_movements m join public.products p on p.id = m.product_id
          where l.entity = 'stock_movements' and m.id::text = l.entity_id
        union all
        select coalesce(nullif(c.full_name, ''), o.customer_name, 'Client comptoir'),
               (select sum(t.quantity) from public.order_items t where t.order_id = o.id), o.total
          from public.orders o left join public.profiles c on c.id = o.client_id
          where l.entity = 'orders' and o.id::text = l.entity_id
        union all
        select coalesce(nullif(c.full_name, ''), q.customer_name, 'Client comptoir'),
               (select sum(t.quantity) from public.quote_items t where t.quote_id = q.id), q.total
          from public.quotes q left join public.profiles c on c.id = q.client_id
          where l.entity = 'quotes' and q.id::text = l.entity_id
        union all
        select coalesce(v.client_snapshot->>'name', 'Client comptoir'), null, v.total
          from public.invoices v where l.entity = 'invoices' and v.id::text = l.entity_id
        union all
        select coalesce(nullif(c.full_name, ''), o.customer_name, 'Client comptoir'), null, y.amount
          from public.payments y join public.orders o on o.id = y.order_id
          left join public.profiles c on c.id = o.client_id
          where l.entity = 'payments' and y.id::text = l.entity_id
        union all
        select coalesce(nullif(c.full_name, ''), o.customer_name, 'Client comptoir'), null, null
          from public.deliveries d join public.orders o on o.id = d.order_id
          left join public.profiles c on c.id = o.client_id
          where l.entity = 'deliveries' and d.id::text = l.entity_id
        union all
        select s.name, (select sum(t.quantity) from public.purchase_items t where t.purchase_id = u.id), u.total
          from public.purchases u join public.suppliers s on s.id = u.supplier_id
          where l.entity = 'purchases' and u.id::text = l.entity_id
        union all
        select e.label, null, e.amount from public.expenses e where l.entity = 'expenses' and e.id::text = l.entity_id
      ) i on true
    ) r)
  );
end $$;
