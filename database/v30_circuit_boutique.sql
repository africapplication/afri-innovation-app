-- =====================================================================
-- V30 — LOT 1 : circuit de suivi propre à la boutique
-- Où l'exécuter : Supabase > SQL Editor > New query > coller TOUT ce fichier > Run.
-- Prérequis : schema.sql, policies.sql, v10_6, v10_8 (et v26 pour les notifications) déjà appliqués.
-- Idempotent (peut être relancé). Aucune donnée n'est supprimée, aucune politique RLS n'est modifiée.
--
-- Principe :
--   * orders.circuit = 'shop'    : la commande ne contient que des produits de la boutique
--   * orders.circuit = 'service' : au moins un service, un projet personnalisé ou une ligne libre
--   * nouveau statut 'shipping' (En cours de livraison), réservé à la boutique avec livraison
--   * « Récupérée à la boutique » = statut 'delivered' d'une commande boutique en retrait
--     (les rapports et le tableau de bord continuent donc de fonctionner sans changement)
-- =====================================================================
begin;

-- 1) Colonne « circuit » -------------------------------------------------
alter table public.orders add column if not exists circuit text not null default 'service';
alter table public.orders drop constraint if exists orders_circuit_check;
alter table public.orders add constraint orders_circuit_check check (circuit in ('shop','service'));

-- 2) Nouveau statut -------------------------------------------------------
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('pending','confirmed','in_production','ready','shipping','delivered','cancelled'));

-- 3) Classement des commandes existantes. Les déclencheurs sont suspendus le temps de cette seule
--    mise à jour : ni la date « mis à jour » ni le journal d'activité ne doivent bouger.
alter table public.orders disable trigger user;
update public.orders o set circuit = 'shop'
 where o.circuit <> 'shop'
   and exists (select 1 from public.order_items i where i.order_id = o.id)
   and not exists (select 1 from public.order_items i where i.order_id = o.id
                    and (i.product_id is null or i.creative_project_id is not null));
alter table public.orders enable trigger user;

-- 4) Ordre et libellés des statuts ---------------------------------------
create or replace function public.order_status_rank(s text) returns int
language sql immutable as $$
  select case s when 'pending' then 1 when 'confirmed' then 2 when 'in_production' then 3
                when 'ready' then 4 when 'shipping' then 5 when 'delivered' then 6 else 0 end
$$;

create or replace function public.order_status_label(s text) returns text
language sql immutable as $$
  select case s when 'pending' then 'en attente' when 'confirmed' then 'confirmée' when 'in_production' then 'en production'
                when 'ready' then 'prête' when 'shipping' then 'en cours de livraison'
                when 'delivered' then 'livrée' when 'cancelled' then 'annulée' else s end
$$;

create or replace function public.order_flow_label(s text, p_circuit text, p_mode text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_circuit = 'shop' and s = 'pending' then 'reçue'
    when p_circuit = 'shop' and s = 'in_production' then 'en préparation'
    when p_circuit = 'shop' and s = 'ready' and p_mode = 'pickup' then 'prête à être récupérée'
    when p_circuit = 'shop' and s = 'delivered' and p_mode = 'pickup' then 'récupérée à la boutique'
    else public.order_status_label(s) end
$$;
revoke all on function public.order_flow_label(text, text, text) from public, anon, authenticated;

-- 5) Contrôle des changements de statut (stock inchangé : sortie à la confirmation, retour à l'annulation)
create or replace function public.orders_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if tg_op = 'INSERT' then
    new.number := public.next_doc_number('order');
    new.status := 'pending'; new.amount_paid := 0; new.stock_deducted := false;
    new.circuit := 'service';   -- recalculé dès que les lignes sont ajoutées
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.total := greatest(new.subtotal - new.discount + new.delivery_fee, 0);
    return new;
  end if;

  new.number := old.number; new.client_id := old.client_id; new.created_at := old.created_at;
  if pg_trigger_depth() = 1 then   -- modification directe : champs réservés au système
    new.amount_paid := old.amount_paid; new.stock_deducted := old.stock_deducted; new.circuit := old.circuit;
  end if;

  if new.status is distinct from old.status then
    if old.status in ('delivered','cancelled') then
      raise exception 'Une commande % ne peut plus changer de statut.', public.order_flow_label(old.status, old.circuit, old.delivery_mode);
    end if;
    if new.status <> 'cancelled' and public.order_status_rank(new.status) <= public.order_status_rank(old.status) then
      raise exception 'Changement de statut impossible : % → %.',
        public.order_flow_label(old.status, old.circuit, old.delivery_mode), public.order_flow_label(new.status, new.circuit, new.delivery_mode);
    end if;
    if new.status = 'shipping' and not (new.circuit = 'shop' and new.delivery_mode = 'delivery') then
      raise exception 'Le statut « En cours de livraison » est réservé aux commandes boutique avec livraison.';
    end if;
    if new.status = 'ready' and new.circuit = 'shop' and new.delivery_mode = 'delivery' then
      raise exception 'Commande à livrer : passez au statut « En cours de livraison ».';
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

-- 6) Historique et notification client avec le bon libellé ---------------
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
      'Votre commande est maintenant ' || public.order_flow_label(new.status, new.circuit, new.delivery_mode) || '.', 'order', '#/tracking');
  end if;
  return null;
end $$;

-- 7) Le circuit est déduit des lignes tant que la commande est « reçue », puis figé.
create or replace function public.order_items_recalc() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  v_id := case when tg_op = 'DELETE' then old.order_id else new.order_id end;
  update public.orders o set
    subtotal = (select coalesce(sum(line_total), 0) from public.order_items where order_id = v_id),
    circuit = case
      when o.status <> 'pending' then o.circuit
      when exists (select 1 from public.order_items i where i.order_id = v_id)
       and not exists (select 1 from public.order_items i where i.order_id = v_id
                        and (i.product_id is null or i.creative_project_id is not null)) then 'shop'
      else 'service' end
  where o.id = v_id;
  return null;
end $$;

-- 8) Une seule vérité entre « Commandes » et « Livraisons » (boutique avec livraison uniquement)
create or replace function public.orders_sync_delivery() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status and new.circuit = 'shop' and new.delivery_mode = 'delivery' then
    if new.status = 'shipping' then
      update public.deliveries set status = 'in_transit' where order_id = new.id and status not in ('in_transit','delivered');
    elsif new.status = 'delivered' then
      update public.deliveries set status = 'delivered', delivered_at = coalesce(delivered_at, now())
       where order_id = new.id and status <> 'delivered';
    end if;
  end if;
  return null;
end $$;
drop trigger if exists orders_sync_delivery on public.orders;
create trigger orders_sync_delivery after update on public.orders for each row execute function public.orders_sync_delivery();

create or replace function public.deliveries_sync_order() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_o public.orders%rowtype;
begin
  if new.status is not distinct from old.status or new.status not in ('in_transit','delivered') then return null; end if;
  select * into v_o from public.orders where id = new.order_id;
  if not found or v_o.circuit <> 'shop' or v_o.delivery_mode <> 'delivery' then return null; end if;
  if v_o.status in ('pending','cancelled') then
    raise exception 'Confirmez d’abord la commande % avant de mettre à jour sa livraison.', v_o.number;
  end if;
  if new.status = 'in_transit' and v_o.status in ('confirmed','in_production','ready') then
    update public.orders set status = 'shipping' where id = v_o.id;
  elsif new.status = 'delivered' and v_o.status in ('confirmed','in_production','ready','shipping') then
    update public.orders set status = 'delivered' where id = v_o.id;
  end if;
  return null;
end $$;
drop trigger if exists deliveries_sync_order on public.deliveries;
create trigger deliveries_sync_order after update on public.deliveries for each row execute function public.deliveries_sync_order();

-- Évite la double notification « en cours de livraison » (la commande prévient déjà le client).
create or replace function public.deliveries_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_o public.orders%rowtype;
begin
  if new.status is distinct from old.status and new.status in ('in_transit','failed') then
    select * into v_o from public.orders where id = new.order_id;
    if new.status = 'in_transit' and v_o.circuit = 'shop' and v_o.delivery_mode = 'delivery' then return null; end if;
    perform public.notify_user(v_o.client_id, 'Livraison ' || coalesce(v_o.number, ''),
      case new.status when 'in_transit' then 'Votre commande est en cours de livraison.' else 'La livraison a rencontré un incident. Nous vous contactons.' end,
      'order', '#/tracking');
  end if;
  return null;
end $$;
drop trigger if exists deliveries_notify on public.deliveries;
create trigger deliveries_notify after update on public.deliveries for each row execute function public.deliveries_notify();

revoke all on function public.orders_sync_delivery(), public.deliveries_sync_order(), public.deliveries_notify() from public, anon, authenticated;

commit;

-- Contrôle (lecture seule) : répartition des commandes après migration.
select circuit, delivery_mode, status, count(*) from public.orders group by 1,2,3 order by 1,2,3;
