-- V32 : paiement depuis l'application et livraison reprise du devis. Exécuter après v31.
begin;
create or replace function public.declare_payment(p_order_id uuid, p_method text, p_reference text)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders%rowtype; v_dep bigint := 0; v_due bigint;
begin
  select * into o from public.orders where id = p_order_id and client_id = auth.uid() for update;
  if not found or o.status = 'cancelled' then raise exception 'Commande introuvable.'; end if;
  if p_method in ('cash','cash_on_delivery','cash_pickup') then raise exception 'Choisissez un paiement mobile.'; end if;
  if length(btrim(coalesce(p_reference,''))) < 4 then raise exception 'Indiquez la référence de la transaction.'; end if;
  if o.delivery_mode = 'delivery' and o.delivery_fee <= 0 then raise exception 'Frais de livraison pas encore fixés.'; end if;
  if exists (select 1 from public.payments where order_id = o.id and status = 'pending') then
    raise exception 'Un paiement est déjà en cours de vérification.'; end if;
  if o.circuit = 'service' then v_dep := ceil(o.total / 2.0); end if;
  v_due := case when o.amount_paid < v_dep then v_dep else o.total end - o.amount_paid;
  if v_due <= 0 then raise exception 'Rien à payer.'; end if;
  insert into public.payments(order_id, amount, method, status, reference, note)
  values (o.id, v_due, p_method, 'pending', left(btrim(p_reference),120), 'Paiement déclaré depuis le suivi.');
end $$;
revoke all on function public.declare_payment(uuid,text,text) from public, anon;
grant execute on function public.declare_payment(uuid,text,text) to authenticated;

create or replace function public.orders_from_quote() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_line text;
begin
  select split_part(description, chr(10), 1) into v_line from public.quotes where id = new.quote_id;
  if v_line like 'Réception : Livraison%' or new.delivery_fee > 0 then
    new.delivery_mode := 'delivery';
    new.delivery_address := jsonb_build_object('details', nullif(split_part(v_line, ' — ', 2), ''));
  end if;
  return new;
end $$;
drop trigger if exists orders_from_quote on public.orders;
create trigger orders_from_quote before insert on public.orders for each row
  when (new.quote_id is not null) execute function public.orders_from_quote();

create or replace function public.orders_from_quote_delivery() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.deliveries(order_id, status, address, fee, created_by)
  values (new.id, 'to_prepare', left(new.delivery_address->>'details',400), new.delivery_fee, auth.uid());
  return null;
end $$;
drop trigger if exists orders_from_quote_delivery on public.orders;
create trigger orders_from_quote_delivery after insert on public.orders for each row
  when (new.quote_id is not null and new.delivery_mode = 'delivery') execute function public.orders_from_quote_delivery();
commit;
