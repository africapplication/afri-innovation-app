-- AFRIC INNOVATION V10.6 — Paiement et logistique e-commerce
-- À exécuter après le schéma complet V10.5 et les policies RLS existantes.
-- Migration idempotente. Ne jamais stocker de secrets prestataire dans settings.
alter table public.orders add column if not exists requested_payment_method text not null default 'cash_on_delivery';
alter table public.orders drop constraint if exists orders_requested_payment_method_chk;
alter table public.orders add constraint orders_requested_payment_method_chk check (char_length(requested_payment_method) between 2 and 60);
create index if not exists orders_payment_method_idx on public.orders (requested_payment_method, created_at desc);

-- Les demandes pending ne doivent pas être attribuées au client comme paiements reçus.
-- Seul un paiement déjà validé à l'insertion reçoit un reçu/agent de réception.
create or replace function public.payments_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders%rowtype; v_paid bigint;
begin
 if tg_op='UPDATE' then
   if old.status='validated' and (new.order_id<>old.order_id or new.amount<>old.amount or new.method<>old.method) then
     raise exception 'Un paiement validé ne peut pas être modifié (montant, mode ou commande).';
   end if;
   if old.status='validated' and new.status<>'validated' then
     if new.status<>'rejected' then raise exception 'Un paiement validé ne peut qu’être annulé (rejeté).'; end if;
     if not public.staff_can('payments','delete') then raise exception 'Seul un administrateur peut annuler un paiement validé.'; end if;
   end if;
   if old.status='rejected' and new.status<>'rejected' then
     raise exception 'Un paiement rejeté ne peut plus être rétabli : enregistrez un nouveau paiement.';
   end if;
   new.client_id:=old.client_id; new.received_by:=old.received_by;
 end if;
 select * into v_order from public.orders where id=new.order_id for update;
 if not found then raise exception 'Commande introuvable.'; end if;
 if tg_op='INSERT' then
   new.client_id:=v_order.client_id;
   if new.status='validated' then new.received_by:=coalesce(auth.uid(),new.received_by);
   else new.received_by:=null; end if;
 end if;
 if (tg_op='INSERT' or new.method is distinct from old.method) and not public.payment_method_allowed(new.method) then
   raise exception 'Mode de paiement non activé : « % ».',new.method;
 end if;
 if new.status='validated' and (tg_op='INSERT' or old.status<>'validated') then
   if v_order.status='cancelled' then raise exception 'Cette commande est annulée.'; end if;
   select coalesce(sum(amount),0) into v_paid from public.payments
    where order_id=new.order_id and status='validated' and id<>new.id;
   if v_paid+new.amount>v_order.total then
     raise exception 'Le montant dépasse le reste à payer (% FCFA).',v_order.total-v_paid;
   end if;
 end if;
 return new;
end $$;

create or replace function public.create_order_v106(
 p_items jsonb, p_delivery_mode text default 'pickup', p_address_id uuid default null,
 p_notes text default null, p_promo_code text default null, p_idempotency_key text default null,
 p_payment_method text default 'cash_on_delivery', p_payment_reference text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
 v_uid uuid := auth.uid(); v_order uuid; v_total bigint; v_addr jsonb;
 v_method text := coalesce(nullif(btrim(p_payment_method), ''), 'cash_on_delivery');
 v_delivery_text text; v_phone text;
begin
 if v_uid is null then raise exception 'Connectez-vous pour passer commande.' using errcode = '28000'; end if;
 if v_method = 'cash' then raise exception 'Choisissez le paiement à la réception ou un moyen mobile configuré.'; end if;
 if v_method not in ('cash_on_delivery','cash_pickup') and not exists (
   select 1 from public.settings s,
   jsonb_array_elements(case when jsonb_typeof(s.value)='array' then s.value else '[]'::jsonb end) m
   where s.key='payment_methods' and m->>'id'=v_method and coalesce((m->>'enabled')::boolean,true)
 ) then raise exception 'Ce moyen de paiement mobile n’est pas activé.'; end if;

 v_order := public.create_order(p_items,p_delivery_mode,p_address_id,p_notes,p_promo_code,p_idempotency_key);
 update public.orders set requested_payment_method=v_method where id=v_order and client_id=v_uid;
 select total,delivery_address into v_total,v_addr from public.orders where id=v_order and client_id=v_uid;

 if p_delivery_mode='delivery' then
   v_delivery_text := concat_ws(', ',nullif(v_addr->>'recipient',''),nullif(v_addr->>'phone',''),
     nullif(v_addr->>'neighborhood',''),nullif(v_addr->>'city',''),nullif(v_addr->>'details',''));
   v_phone := nullif(v_addr->>'phone','');
   if not exists (select 1 from public.deliveries where order_id=v_order) then
     insert into public.deliveries(order_id,status,address,phone,fee,notes,created_by)
     values(v_order,'to_prepare',left(v_delivery_text,400),v_phone,
       (select delivery_fee from public.orders where id=v_order),
       'Livraison créée automatiquement à la validation de la commande.',v_uid);
   end if;
 end if;

 if v_method not in ('cash_on_delivery','cash_pickup') and v_total>0 then
   if not exists (select 1 from public.payments where order_id=v_order and method=v_method and status in ('pending','validated')) then
     insert into public.payments(order_id,amount,method,status,reference,note)
     values(v_order,v_total,v_method,'pending',left(nullif(btrim(p_payment_reference),''),120),
       'Demande de paiement mobile créée par le client. À rapprocher et valider par un administrateur.');
   end if;
 end if;
 return v_order;
end $$;
revoke all on function public.create_order_v106(jsonb,text,uuid,text,text,text,text,text) from public,anon;
grant execute on function public.create_order_v106(jsonb,text,uuid,text,text,text,text,text) to authenticated;

insert into public.settings(key,value,is_public)
values('mobile_payment_instructions',
 '{"merchant_name":"AFRIC INNOVATION","phone":"","instructions":"Les paiements mobiles sont vérifiés manuellement. Conservez votre référence de transaction."}'::jsonb,true)
on conflict(key) do nothing;
insert into public.settings(key,value,is_public)
values('checkout_options','{"delivery_enabled":true,"pickup_enabled":true,"pickup_label":"Retrait en boutique"}'::jsonb,true)
on conflict(key) do nothing;

comment on column public.orders.requested_payment_method is
'Moyen choisi au passage de commande; ne constitue pas une preuve de paiement.';

update public.settings set is_public=true where key='payment_methods';
