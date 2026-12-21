-- AFRIC INNOVATION — schéma, partie 6/11. À exécuter après la partie 5. Peut être relancée sans risque.
-- ---------------------------------------------------------------------
-- 12. COMMANDES : statuts, stock, totaux, historique, notifications
-- ---------------------------------------------------------------------
create or replace function public.order_status_rank(s text) returns int
language sql immutable as $$
  select case s when 'pending' then 1 when 'confirmed' then 2 when 'in_production' then 3 when 'ready' then 4 when 'delivered' then 5 else 0 end
$$;

create or replace function public.order_status_label(s text) returns text
language sql immutable as $$
  select case s when 'pending' then 'en attente' when 'confirmed' then 'confirmée' when 'in_production' then 'en production'
                when 'ready' then 'prête' when 'delivered' then 'livrée' when 'cancelled' then 'annulée' else s end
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
  if pg_trigger_depth() = 1 then   -- modification directe : champs réservés au système
    new.amount_paid := old.amount_paid; new.stock_deducted := old.stock_deducted;
  end if;

  if new.status is distinct from old.status then
    if old.status in ('delivered','cancelled') then
      raise exception 'Une commande % ne peut plus changer de statut.', public.order_status_label(old.status);
    end if;
    if new.status <> 'cancelled' and public.order_status_rank(new.status) <= public.order_status_rank(old.status) then
      raise exception 'Changement de statut impossible : % → %.', public.order_status_label(old.status), public.order_status_label(new.status);
    end if;
    -- Sortie de stock à la confirmation (une seule fois), retour de stock en cas d'annulation.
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
drop trigger if exists orders_before_write on public.orders;
create trigger orders_before_write before insert or update on public.orders for each row execute function public.orders_before_write();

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
drop trigger if exists orders_after_write on public.orders;
create trigger orders_after_write after insert or update on public.orders for each row execute function public.orders_after_write();

-- Lignes figées si la commande est livrée/annulée ou déjà facturée.
create or replace function public.order_items_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_status text;
begin
  v_id := case when tg_op = 'DELETE' then old.order_id else new.order_id end;
  select status into v_status from public.orders where id = v_id;
  if v_status is not null then
    if v_status in ('delivered','cancelled') then
      raise exception 'Les lignes d’une commande livrée ou annulée ne peuvent pas être modifiées.';
    end if;
    if exists (select 1 from public.invoices where order_id = v_id and status <> 'cancelled') then
      raise exception 'Une facture existe pour cette commande : annulez-la avant de modifier les lignes.';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists order_items_guard on public.order_items;
create trigger order_items_guard before insert or update or delete on public.order_items for each row execute function public.order_items_guard();

create or replace function public.order_items_recalc() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  v_id := case when tg_op = 'DELETE' then old.order_id else new.order_id end;
  update public.orders o set subtotal = (select coalesce(sum(line_total), 0) from public.order_items where order_id = v_id) where o.id = v_id;
  return null;
end $$;
drop trigger if exists order_items_recalc on public.order_items;
create trigger order_items_recalc after insert or update or delete on public.order_items for each row execute function public.order_items_recalc();
