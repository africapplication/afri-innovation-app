-- AFRIC INNOVATION — schéma, partie 9/11. À exécuter après la partie 8. Peut être relancée sans risque.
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
