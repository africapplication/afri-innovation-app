-- AFRIC INNOVATION — schema, PARTIE 3 SUR 4 (à exécuter dans l'ordre 1, 2, 3, 4)
-- Contient : 12. COMMANDES : statuts, stock, totaux, historique, notifications … 18. updated_at AUTOMATIQUE
-- Idempotent : en cas d'erreur, corrigez puis relancez cette partie.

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

-- ---------------------------------------------------------------------
-- 13. PAIEMENTS, REÇUS, FACTURES
-- ---------------------------------------------------------------------
create or replace function public.payment_method_allowed(p_method text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_method = 'cash' or exists (
    select 1 from public.settings s, jsonb_array_elements(case when jsonb_typeof(s.value) = 'array' then s.value else '[]'::jsonb end) m
    where s.key = 'payment_methods' and m->>'id' = p_method and coalesce((m->>'enabled')::boolean, true)
  )
$$;

create or replace function public.payments_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders%rowtype; v_paid bigint;
begin
  if tg_op = 'UPDATE' then
    if old.status = 'validated' and (new.order_id <> old.order_id or new.amount <> old.amount or new.method <> old.method) then
      raise exception 'Un paiement validé ne peut pas être modifié (montant, mode ou commande).';
    end if;
    if old.status = 'validated' and new.status <> 'validated' then
      if new.status <> 'rejected' then raise exception 'Un paiement validé ne peut qu’être annulé (rejeté).'; end if;
      if not public.staff_can('payments', 'delete') then raise exception 'Seul un administrateur peut annuler un paiement validé.'; end if;
    end if;
    if old.status = 'rejected' and new.status <> 'rejected' then
      raise exception 'Un paiement rejeté ne peut plus être rétabli : enregistrez un nouveau paiement.';
    end if;
    new.client_id := old.client_id; new.received_by := old.received_by;
  end if;

  select * into v_order from public.orders where id = new.order_id for update;
  if not found then raise exception 'Commande introuvable.'; end if;
  if tg_op = 'INSERT' then
    new.client_id := v_order.client_id;
    new.received_by := coalesce(auth.uid(), new.received_by);
  end if;
  if (tg_op = 'INSERT' or new.method is distinct from old.method) and not public.payment_method_allowed(new.method) then
    raise exception 'Mode de paiement non activé : « % ».', new.method;
  end if;
  if new.status = 'validated' and (tg_op = 'INSERT' or old.status <> 'validated') then
    if v_order.status = 'cancelled' then raise exception 'Cette commande est annulée.'; end if;
    select coalesce(sum(amount), 0) into v_paid from public.payments where order_id = new.order_id and status = 'validated' and id <> new.id;
    if v_paid + new.amount > v_order.total then
      raise exception 'Le montant dépasse le reste à payer (% FCFA).', v_order.total - v_paid;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists payments_before_write on public.payments;
create trigger payments_before_write before insert or update on public.payments for each row execute function public.payments_before_write();

create or replace function public.payments_after_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_total bigint;
begin
  select coalesce(sum(amount), 0) into v_total from public.payments where order_id = new.order_id and status = 'validated';
  update public.orders set amount_paid = v_total where id = new.order_id;
  update public.invoices set status = case when v_total >= total and total > 0 then 'paid' else 'issued' end
   where order_id = new.order_id and status in ('issued','paid');
  if new.status = 'validated' then
    if not exists (select 1 from public.receipts where payment_id = new.id) then
      insert into public.receipts (payment_id, order_id, client_id, amount) values (new.id, new.order_id, new.client_id, new.amount);
      perform public.notify_user(new.client_id, 'Paiement reçu', 'Nous avons bien reçu votre paiement de ' || new.amount || ' FCFA.', 'payment', '#/orders');
    end if;
  elsif new.status = 'rejected' then
    update public.receipts set status = 'void' where payment_id = new.id and status <> 'void';
  end if;
  return null;
end $$;
drop trigger if exists payments_after_write on public.payments;
create trigger payments_after_write after insert or update on public.payments for each row execute function public.payments_after_write();

create or replace function public.receipts_guard() returns trigger
language plpgsql as $$
begin
  new.number := old.number; new.payment_id := old.payment_id; new.order_id := old.order_id;
  new.client_id := old.client_id; new.amount := old.amount; new.issued_at := old.issued_at;
  if pg_trigger_depth() = 1 then new.status := old.status; end if;
  return new;
end $$;
drop trigger if exists receipts_guard on public.receipts;
create trigger receipts_guard before update on public.receipts for each row execute function public.receipts_guard();

create or replace function public.invoices_guard() returns trigger
language plpgsql as $$
begin
  new.number := old.number; new.order_id := old.order_id; new.client_id := old.client_id;
  new.subtotal := old.subtotal; new.discount := old.discount; new.delivery_fee := old.delivery_fee;
  new.total := old.total; new.lines := old.lines; new.client_snapshot := old.client_snapshot; new.issue_date := old.issue_date;
  if old.status = 'cancelled' then new.status := 'cancelled'; end if;
  if pg_trigger_depth() = 1 and new.status <> 'cancelled' then new.status := old.status; end if;
  return new;
end $$;
drop trigger if exists invoices_guard on public.invoices;
create trigger invoices_guard before update on public.invoices for each row execute function public.invoices_guard();

-- ---------------------------------------------------------------------
-- 14. NUMÉROS AUTOMATIQUES : factures, reçus, achats
-- ---------------------------------------------------------------------
drop trigger if exists invoices_number on public.invoices;
create trigger invoices_number before insert on public.invoices for each row execute function public.assign_doc_number('invoice');
drop trigger if exists receipts_number on public.receipts;
create trigger receipts_number before insert on public.receipts for each row execute function public.assign_doc_number('receipt');
drop trigger if exists purchases_number on public.purchases;
create trigger purchases_number before insert or update on public.purchases for each row execute function public.assign_doc_number('purchase');

-- Total d'un achat = somme des lignes.
create or replace function public.purchase_items_recalc() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  v_id := case when tg_op = 'DELETE' then old.purchase_id else new.purchase_id end;
  if exists (select 1 from public.purchases where id = v_id and status <> 'ordered') then
    raise exception 'Un achat reçu ou annulé ne peut plus être modifié.';
  end if;
  update public.purchases p set total = (select coalesce(sum(line_total), 0) from public.purchase_items where purchase_id = v_id) where p.id = v_id;
  return null;
end $$;
drop trigger if exists purchase_items_recalc on public.purchase_items;
create trigger purchase_items_recalc after insert or update or delete on public.purchase_items for each row execute function public.purchase_items_recalc();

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
