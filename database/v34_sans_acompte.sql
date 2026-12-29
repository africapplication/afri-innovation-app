-- V34 : plus d'acompte sur les services. Exécuter après v33.
begin;
create or replace function public.orders_payment_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'pending' and new.status not in ('pending','cancelled') then
    if new.delivery_mode = 'delivery' and new.delivery_fee <= 0 then
      raise exception 'Fixez d’abord les frais de livraison (bouton Livraison).';
    end if;
    if new.circuit = 'shop' and new.delivery_mode = 'delivery' and new.amount_paid < new.total then
      raise exception 'Produits à livrer : paiement total requis (% FCFA).', new.total;
    end if;
  end if;
  return new;
end $$;
create or replace function public.declare_payment(p_order_id uuid, p_method text, p_reference text)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders%rowtype; v_due bigint;
begin
  select * into o from public.orders where id = p_order_id and client_id = auth.uid() for update;
  if not found or o.status = 'cancelled' then raise exception 'Commande introuvable.'; end if;
  if p_method in ('cash','cash_on_delivery','cash_pickup') then raise exception 'Choisissez un paiement mobile.'; end if;
  if length(btrim(coalesce(p_reference,''))) < 4 then raise exception 'Indiquez la référence de la transaction.'; end if;
  if o.delivery_mode = 'delivery' and o.delivery_fee <= 0 then raise exception 'Frais de livraison pas encore fixés.'; end if;
  if exists (select 1 from public.payments where order_id = o.id and status = 'pending') then
    raise exception 'Un paiement est déjà en cours de vérification.'; end if;
  v_due := o.total - o.amount_paid;
  if v_due <= 0 then raise exception 'Rien à payer.'; end if;
  insert into public.payments(order_id, amount, method, status, reference, note)
  values (o.id, v_due, p_method, 'pending', left(btrim(p_reference),120), 'Paiement déclaré depuis le suivi.');
end $$;
drop trigger if exists zz_payments_deposit on public.payments;
drop function if exists public.payments_deposit();
commit;
