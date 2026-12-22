-- =====================================================================
-- V30 — ANNULATION (retour arrière), à n'utiliser qu'en cas de problème.
-- Supabase > SQL Editor. Les commandes « en cours de livraison » repassent à « prête ».
-- La colonne orders.circuit est conservée (sans effet sur l'ancienne application).
-- =====================================================================
begin;
drop trigger if exists orders_sync_delivery on public.orders;
drop trigger if exists deliveries_sync_order on public.deliveries;

alter table public.orders disable trigger user;
update public.orders set status = 'ready' where status = 'shipping';
alter table public.orders enable trigger user;
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('pending','confirmed','in_production','ready','delivered','cancelled'));

create or replace function public.order_status_rank(s text) returns int
language sql immutable as $$
  select case s when 'pending' then 1 when 'confirmed' then 2 when 'in_production' then 3 when 'ready' then 4 when 'delivered' then 5 else 0 end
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
  if pg_trigger_depth() = 1 then
    new.amount_paid := old.amount_paid; new.stock_deducted := old.stock_deducted;
  end if;
  if new.status is distinct from old.status then
    if old.status in ('delivered','cancelled') then
      raise exception 'Une commande % ne peut plus changer de statut.', public.order_status_label(old.status);
    end if;
    if new.status <> 'cancelled' and public.order_status_rank(new.status) <= public.order_status_rank(old.status) then
      raise exception 'Changement de statut impossible : % → %.', public.order_status_label(old.status), public.order_status_label(new.status);
    end if;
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

create or replace function public.order_items_recalc() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  v_id := case when tg_op = 'DELETE' then old.order_id else new.order_id end;
  update public.orders o set subtotal = (select coalesce(sum(line_total), 0) from public.order_items where order_id = v_id) where o.id = v_id;
  return null;
end $$;

create or replace function public.deliveries_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_client uuid; v_num text;
begin
  if new.status is distinct from old.status and new.status in ('in_transit','failed') then
    select client_id, number into v_client, v_num from public.orders where id = new.order_id;
    perform public.notify_user(v_client, 'Livraison ' || coalesce(v_num, ''),
      case new.status when 'in_transit' then 'Votre commande est en cours de livraison.' else 'La livraison a rencontré un incident. Nous vous contactons.' end,
      'order', '#/tracking');
  end if;
  return null;
end $$;

drop function if exists public.orders_sync_delivery();
drop function if exists public.deliveries_sync_order();
drop function if exists public.order_flow_label(text, text, text);
commit;
