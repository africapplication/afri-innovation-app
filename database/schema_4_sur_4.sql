-- AFRIC INNOVATION — schema, PARTIE 4 SUR 4 (à exécuter dans l'ordre 1, 2, 3, 4)
-- Contient : 19. FONCTIONS MÉTIER (appelées par l'application avec supabase.rpc) … 20. TEMPS RÉEL (Supabase Realtime) — soumis aux politiques RLS
-- Idempotent : en cas d'erreur, corrigez puis relancez cette partie.

-- ---------------------------------------------------------------------
-- 19. FONCTIONS MÉTIER (appelées par l'application avec supabase.rpc)
-- Les prix sont TOUJOURS lus en base : le client n'envoie jamais un prix.
-- ---------------------------------------------------------------------

-- Crée une commande pour le client connecté. p_items = [{"type":"product|service","id":"uuid","quantity":2,"note":"…","creative_project_id":"uuid"}]
create or replace function public.create_order(
  p_items jsonb, p_delivery_mode text default 'pickup', p_address_id uuid default null,
  p_notes text default null, p_promo_code text default null, p_idempotency_key text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_order uuid; v_item jsonb; v_type text; v_id uuid; v_qty numeric; v_name text; v_price bigint; v_active boolean;
  v_track boolean; v_stock numeric; v_cp uuid;
  v_fee bigint := 0; v_addr jsonb; v_subtotal bigint; v_discount bigint := 0; v_promo public.promotions%rowtype;
begin
  if v_uid is null then raise exception 'Connectez-vous pour passer commande.' using errcode = '28000'; end if;
  if not exists (select 1 from public.profiles where id = v_uid) then raise exception 'Profil introuvable.'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Votre panier est vide.'; end if;
  if jsonb_array_length(p_items) > 50 then raise exception 'Le panier contient trop de lignes (maximum 50).'; end if;
  if p_delivery_mode not in ('pickup','delivery') then raise exception 'Mode de livraison invalide.'; end if;

  if p_idempotency_key is not null then   -- évite les doubles commandes
    select id into v_order from public.orders where client_id = v_uid and idempotency_key = p_idempotency_key;
    if found then return v_order; end if;
  end if;
  if (select count(*) from public.orders where client_id = v_uid and status = 'pending') >= 20 then
    raise exception 'Vous avez déjà beaucoup de commandes en attente. Contactez-nous.';
  end if;

  if p_delivery_mode = 'delivery' then
    if p_address_id is null then raise exception 'Choisissez une adresse de livraison.'; end if;
    select to_jsonb(a) - 'user_id' - 'created_at' - 'updated_at' into v_addr from public.addresses a where a.id = p_address_id and a.user_id = v_uid;
    if v_addr is null then raise exception 'Adresse de livraison introuvable.'; end if;
    select coalesce((value->>'amount')::bigint, 0) into v_fee from public.settings where key = 'delivery_fee';
    v_fee := coalesce(v_fee, 0);
  end if;

  begin
    insert into public.orders (client_id, delivery_mode, delivery_address, delivery_fee, notes, idempotency_key, created_by)
    values (v_uid, p_delivery_mode, v_addr, v_fee, left(p_notes, 1000), p_idempotency_key, v_uid)
    returning id into v_order;
  exception when unique_violation then   -- double clic simultané
    select id into v_order from public.orders where client_id = v_uid and idempotency_key = p_idempotency_key;
    if found then return v_order; end if;
    raise;
  end;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_type := v_item->>'type';
    begin v_id := (v_item->>'id')::uuid; exception when others then raise exception 'Article invalide dans le panier.'; end;
    begin v_qty := (v_item->>'quantity')::numeric; exception when others then raise exception 'Quantité invalide.'; end;
    if v_qty is null or v_qty <= 0 or v_qty > 100000 then raise exception 'Quantité invalide.'; end if;
    v_cp := null;
    if v_item->>'creative_project_id' is not null then
      begin v_cp := (v_item->>'creative_project_id')::uuid; exception when others then raise exception 'Projet créatif invalide.'; end;
      if not exists (select 1 from public.creative_projects where id = v_cp and client_id = v_uid) then raise exception 'Projet créatif introuvable.'; end if;
    end if;

    if v_type = 'product' then
      select name, sale_price, active, track_stock, stock_qty into v_name, v_price, v_active, v_track, v_stock from public.products where id = v_id;
      if not found or not v_active then raise exception 'Un produit du panier n’est plus disponible.'; end if;
      if v_track and v_stock < v_qty then raise exception 'Stock insuffisant pour « % » (disponible : %).', v_name, v_stock; end if;
      insert into public.order_items (order_id, product_id, creative_project_id, label, unit_price, quantity, note)
      values (v_order, v_id, v_cp, v_name, v_price, v_qty, left(v_item->>'note', 500));
    elsif v_type = 'service' then
      select name, base_price, active into v_name, v_price, v_active from public.services where id = v_id;
      if not found or not v_active then raise exception 'Un service du panier n’est plus disponible.'; end if;
      if v_price is null then raise exception 'Le service « % » est sur devis : utilisez la demande de devis.', v_name; end if;
      insert into public.order_items (order_id, service_id, creative_project_id, label, unit_price, quantity, note)
      values (v_order, v_id, v_cp, v_name, v_price, v_qty, left(v_item->>'note', 500));
    else
      raise exception 'Type d’article invalide.';
    end if;
  end loop;

  select coalesce(sum(line_total), 0) into v_subtotal from public.order_items where order_id = v_order;

  if p_promo_code is not null and btrim(p_promo_code) <> '' then
    select * into v_promo from public.promotions
     where code = upper(btrim(p_promo_code)) and active
       and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at >= now())
       and (max_uses is null or used_count < max_uses)
     for update;
    if not found then raise exception 'Code promotionnel invalide ou expiré.'; end if;
    if v_subtotal < v_promo.min_order_amount then raise exception 'Ce code exige un minimum de % FCFA.', v_promo.min_order_amount; end if;
    v_discount := case v_promo.kind when 'percent' then round(v_subtotal * v_promo.value / 100.0)::bigint else v_promo.value end;
    v_discount := least(v_discount, v_subtotal);
    update public.promotions set used_count = used_count + 1 where id = v_promo.id;
    update public.orders set discount = v_discount, promotion_id = v_promo.id where id = v_order;
  end if;
  return v_order;
end $$;

-- Demande de devis par un client (les prix seront saisis par l'administration).
-- p_items = [{"label":"Affiche A1","quantity":10,"description":"…","service_id":"uuid"}]
create or replace function public.request_quote(p_description text, p_items jsonb, p_idempotency_key text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_quote uuid; v_item jsonb; v_label text; v_qty numeric; v_svc uuid;
begin
  if v_uid is null then raise exception 'Connectez-vous pour demander un devis.' using errcode = '28000'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Ajoutez au moins une ligne à votre demande.'; end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'Trop de lignes (maximum 30).'; end if;
  if p_idempotency_key is not null then
    select id into v_quote from public.quotes where client_id = v_uid and idempotency_key = p_idempotency_key;
    if found then return v_quote; end if;
  end if;
  if (select count(*) from public.quotes where client_id = v_uid and status = 'requested') >= 20 then
    raise exception 'Vous avez déjà beaucoup de demandes en attente. Contactez-nous.';
  end if;
  begin
    insert into public.quotes (client_id, description, idempotency_key, created_by)
    values (v_uid, left(p_description, 2000), p_idempotency_key, v_uid) returning id into v_quote;
  exception when unique_violation then
    select id into v_quote from public.quotes where client_id = v_uid and idempotency_key = p_idempotency_key;
    if found then return v_quote; end if;
    raise;
  end;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_label := left(btrim(coalesce(v_item->>'label', '')), 200);
    if v_label = '' then raise exception 'Chaque ligne doit avoir un intitulé.'; end if;
    begin v_qty := coalesce((v_item->>'quantity')::numeric, 1); exception when others then raise exception 'Quantité invalide.'; end;
    if v_qty <= 0 or v_qty > 100000 then raise exception 'Quantité invalide.'; end if;
    v_svc := null;
    begin v_svc := (v_item->>'service_id')::uuid; exception when others then v_svc := null; end;
    if v_svc is not null and not exists (select 1 from public.services where id = v_svc) then v_svc := null; end if;
    insert into public.quote_items (quote_id, service_id, label, description, unit_price, quantity)
    values (v_quote, v_svc, v_label, left(v_item->>'description', 500), 0, v_qty);
  end loop;
  return v_quote;
end $$;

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

-- Indicateurs du tableau de bord (null si le rôle n'a pas accès à la donnée).
create or replace function public.admin_dashboard() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_start timestamptz := date_trunc('day', now() at time zone 'Africa/Niamey') at time zone 'Africa/Niamey';
        v_month timestamptz := date_trunc('month', now() at time zone 'Africa/Niamey') at time zone 'Africa/Niamey';
begin
  if not public.staff_can('dashboard') then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'revenue_total', case when public.staff_can('payments') then (select coalesce(sum(amount), 0) from public.payments where status = 'validated') end,
    'revenue_month', case when public.staff_can('payments') then (select coalesce(sum(amount), 0) from public.payments where status = 'validated' and paid_at >= v_month) end,
    'sales_30d', case when public.staff_can('payments') then (
        select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'total', d.total) order by d.day), '[]'::jsonb)
        from (select (paid_at at time zone 'Africa/Niamey')::date as day, sum(amount) as total from public.payments
              where status = 'validated' and paid_at >= now() - interval '30 days' group by 1) d) end,
    'orders_today',   case when public.staff_can('orders') then (select count(*) from public.orders where created_at >= v_start and status <> 'cancelled') end,
    'orders_pending', case when public.staff_can('orders') then (select count(*) from public.orders where status = 'pending') end,
    'orders_done',    case when public.staff_can('orders') then (select count(*) from public.orders where status = 'delivered') end,
    'clients',        case when public.staff_can('clients') then (select count(*) from public.profiles p where not exists (select 1 from public.admins a where a.user_id = p.id)) end,
    'products_available', case when public.staff_can('products') then (select count(*) from public.products where active and (not track_stock or stock_qty > 0)) end,
    'low_stock',      case when public.staff_can('stock') then (select count(*) from public.products where active and track_stock and stock_qty <= low_stock_threshold) end,
    'recent_activity', (select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb) from (
        select id, action, entity, entity_id, details, created_at from public.activity_logs
        where public.staff_can(public.activity_module(entity)) order by created_at desc limit 10) l)
  );
end $$;

-- Recherche globale de l'administration (5 résultats max par catégorie, selon les droits).
create or replace function public.admin_search(p_q text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := btrim(coalesce(p_q, '')); v_like text; r jsonb := '{}'::jsonb;
begin
  if not public.is_staff() then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  if char_length(v_q) < 2 then return r; end if;
  v_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  if public.staff_can('clients') then
    r := r || jsonb_build_object('clients', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id', p.id, 'label', coalesce(nullif(p.full_name, ''), p.email), 'sub', coalesce(p.phone, p.email)) x
      from public.profiles p where p.full_name ilike v_like or p.phone ilike v_like or p.email ilike v_like order by p.full_name limit 5) s), '[]'::jsonb));
  end if;
  if public.staff_can('orders') then
    r := r || jsonb_build_object('orders', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id', o.id, 'label', o.number, 'sub', coalesce(nullif(p.full_name, ''), o.customer_name)) x
      from public.orders o left join public.profiles p on p.id = o.client_id
      where o.number ilike v_like or o.customer_name ilike v_like or p.full_name ilike v_like order by o.created_at desc limit 5) s), '[]'::jsonb));
  end if;
  if public.staff_can('quotes') then
    r := r || jsonb_build_object('quotes', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id', q.id, 'label', q.number, 'sub', coalesce(nullif(p.full_name, ''), q.customer_name)) x
      from public.quotes q left join public.profiles p on p.id = q.client_id
      where q.number ilike v_like or q.customer_name ilike v_like or p.full_name ilike v_like order by q.created_at desc limit 5) s), '[]'::jsonb));
  end if;
  if public.staff_can('invoices') then
    r := r || jsonb_build_object('invoices', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id', i.id, 'label', i.number, 'sub', i.status) x
      from public.invoices i where i.number ilike v_like order by i.created_at desc limit 5) s), '[]'::jsonb));
  end if;
  if public.staff_can('products') then
    r := r || jsonb_build_object('products', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id', pr.id, 'label', pr.name, 'sub', pr.sku) x
      from public.products pr where pr.name ilike v_like or pr.sku ilike v_like order by pr.name limit 5) s), '[]'::jsonb));
  end if;
  if public.staff_can('services') then
    r := r || jsonb_build_object('services', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id', sv.id, 'label', sv.name) x
      from public.services sv where sv.name ilike v_like order by sv.name limit 5) s), '[]'::jsonb));
  end if;
  return r;
end $$;

-- ---------------------------------------------------------------------
-- 20. TEMPS RÉEL (Supabase Realtime) — soumis aux politiques RLS
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['orders','order_status_history','quotes','payments','notifications','creative_projects','deliveries','products'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
