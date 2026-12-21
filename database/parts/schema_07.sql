-- AFRIC INNOVATION — schéma, partie 7/11. À exécuter après la partie 6. Peut être relancée sans risque.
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
