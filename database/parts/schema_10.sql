-- AFRIC INNOVATION — schéma, partie 10/11. À exécuter après la partie 9. Peut être relancée sans risque.
-- Transforme un devis validé en commande (par le personnel, ou par le client propriétaire).
create or replace function public.convert_quote_to_order(p_quote_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_q public.quotes%rowtype; v_order uuid; v_staff boolean;
begin
  if v_uid is null then raise exception 'Connexion requise.' using errcode = '28000'; end if;
  select * into v_q from public.quotes where id = p_quote_id for update;
  if not found then raise exception 'Devis introuvable.'; end if;
  v_staff := public.staff_can('quotes', 'write') and public.staff_can('orders', 'write');
  if not v_staff and v_q.client_id is distinct from v_uid then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  if v_q.status <> 'validated' then raise exception 'Seul un devis validé peut devenir une commande.'; end if;
  if v_q.valid_until is not null and v_q.valid_until < current_date then raise exception 'Ce devis a expiré.'; end if;
  if not exists (select 1 from public.quote_items where quote_id = p_quote_id) then raise exception 'Ce devis ne contient aucune ligne.'; end if;
  insert into public.orders (client_id, customer_name, customer_phone, quote_id, discount, delivery_fee, notes, created_by)
  values (v_q.client_id, v_q.customer_name, v_q.customer_phone, v_q.id, v_q.discount, v_q.delivery_fee, left(v_q.description, 1000), v_uid)
  returning id into v_order;
  insert into public.order_items (order_id, product_id, service_id, label, unit_price, quantity, note)
  select v_order, product_id, service_id, label, unit_price, quantity, description from public.quote_items where quote_id = p_quote_id;
  update public.quotes set status = 'converted', converted_order_id = v_order where id = p_quote_id;
  return v_order;
end $$;

-- Annulation par le client tant que la commande est « en attente » et sans paiement.
create or replace function public.cancel_my_order(p_order_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_o public.orders%rowtype;
begin
  select * into v_o from public.orders where id = p_order_id and client_id = auth.uid() for update;
  if not found then raise exception 'Commande introuvable.'; end if;
  if v_o.status <> 'pending' or v_o.amount_paid > 0 then
    raise exception 'Cette commande ne peut plus être annulée en ligne. Contactez-nous.';
  end if;
  update public.orders set status = 'cancelled' where id = p_order_id;
end $$;

-- Génère la facture d'une commande (lignes figées). Le PDF est produit côté application (étape 6).
create or replace function public.create_invoice_from_order(p_order_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_o public.orders%rowtype; v_id uuid; v_lines jsonb; v_snap jsonb;
begin
  if not public.staff_can('invoices', 'write') then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  select * into v_o from public.orders where id = p_order_id for update;
  if not found then raise exception 'Commande introuvable.'; end if;
  if v_o.status = 'cancelled' then raise exception 'Impossible de facturer une commande annulée.'; end if;
  if v_o.total <= 0 then raise exception 'Le total de la commande est nul.'; end if;
  if exists (select 1 from public.invoices where order_id = p_order_id and status <> 'cancelled') then
    raise exception 'Une facture existe déjà pour cette commande.';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('label', label, 'quantity', quantity, 'unit_price', unit_price, 'line_total', line_total) order by created_at), '[]'::jsonb)
    into v_lines from public.order_items where order_id = p_order_id;
  select jsonb_build_object('name', coalesce(nullif(p.full_name, ''), v_o.customer_name), 'phone', coalesce(p.phone, v_o.customer_phone), 'email', p.email)
    into v_snap from (select 1) x left join public.profiles p on p.id = v_o.client_id;
  insert into public.invoices (order_id, client_id, status, subtotal, discount, delivery_fee, total, lines, client_snapshot, created_by)
  values (p_order_id, v_o.client_id, case when v_o.amount_paid >= v_o.total then 'paid' else 'issued' end,
          v_o.subtotal, v_o.discount, v_o.delivery_fee, v_o.total, v_lines, coalesce(v_snap, '{}'::jsonb), auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- Réception d'un achat : entrées en stock + dernier prix d'achat.
create or replace function public.receive_purchase(p_purchase_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_p public.purchases%rowtype; r record;
begin
  if not public.staff_can('purchases', 'write') then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  select * into v_p from public.purchases where id = p_purchase_id for update;
  if not found then raise exception 'Achat introuvable.'; end if;
  if v_p.status <> 'ordered' then raise exception 'Cet achat est déjà clôturé.'; end if;
  if not exists (select 1 from public.purchase_items where purchase_id = p_purchase_id) then raise exception 'Cet achat ne contient aucune ligne.'; end if;
  for r in select product_id, quantity, unit_cost from public.purchase_items where purchase_id = p_purchase_id loop
    insert into public.stock_movements (product_id, delta, reason, reference_type, reference_id, unit_cost, note)
    values (r.product_id, r.quantity, 'purchase', 'purchases', p_purchase_id, r.unit_cost, v_p.number);
    insert into public.product_costs (product_id, purchase_price, supplier_id)
    values (r.product_id, r.unit_cost, v_p.supplier_id)
    on conflict (product_id) do update set purchase_price = excluded.purchase_price, supplier_id = excluded.supplier_id;
  end loop;
  update public.purchases set status = 'received', received_at = now() where id = p_purchase_id;
end $$;

-- Super administrateur : donne un rôle de personnel à une personne déjà inscrite (e-mail).
-- Aucun mot de passe n'est jamais créé ou stocké ici.
create or replace function public.promote_to_staff(p_email text, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid;
begin
  if public.staff_role() is distinct from 'super_admin' then raise exception 'Réservé au super administrateur.' using errcode = '42501'; end if;
  if p_role not in ('super_admin','admin','employee') then raise exception 'Rôle invalide.'; end if;
  select id into v_uid from auth.users where lower(email) = lower(btrim(p_email));
  if v_uid is null then raise exception 'Aucun compte avec cet e-mail : la personne doit d’abord créer son compte.'; end if;
  insert into public.admins (user_id, role, active, created_by) values (v_uid, p_role, true, auth.uid())
  on conflict (user_id) do update set role = excluded.role, active = true;
end $$;

-- AMORÇAGE (une seule fois, depuis le SQL Editor) : premier super administrateur.
-- Refuse de s'exécuter si un super administrateur actif existe déjà.
create or replace function public.bootstrap_super_admin(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid;
begin
  if exists (select 1 from public.admins where role = 'super_admin' and active) then
    raise exception 'Un super administrateur existe déjà. Utilisez promote_to_staff depuis l’administration.';
  end if;
  select id into v_uid from auth.users where lower(email) = lower(btrim(p_email));
  if v_uid is null then raise exception 'Aucun compte Auth avec cet e-mail. Créez-le d’abord dans Authentication > Users.'; end if;
  insert into public.admins (user_id, role, active, created_by) values (v_uid, 'super_admin', true, v_uid)
  on conflict (user_id) do update set role = 'super_admin', active = true;
end $$;
