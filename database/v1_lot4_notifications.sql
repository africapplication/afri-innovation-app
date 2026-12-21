-- LOT 4 : prévenir l'équipe d'un paiement mobile en attente. Idempotent.
-- (Nouvelle commande client et changement de statut : déjà gérés par orders_after_write dans schema.sql.)
create or replace function public.payments_notify_pending() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'pending' and new.method in ('airtel_money','flooz','zcash') then
    perform public.notify_staff('Paiement mobile à vérifier',
      coalesce((select number from public.orders where id = new.order_id), 'Commande') || ' : ' || new.amount || ' FCFA', 'payment', '#/payments');
  end if;
  return null;
end $$;
drop trigger if exists payments_notify_pending on public.payments;
create trigger payments_notify_pending after insert on public.payments for each row execute function public.payments_notify_pending();
