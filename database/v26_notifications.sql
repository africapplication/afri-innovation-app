-- V26 : notifications — suppression côté client, liens corrects, nouveaux événements, nettoyage.
-- À exécuter une fois dans Supabase > SQL Editor. Peut être relancé sans risque.
-- Prérequis : schema.sql, policies.sql, v10_publications.sql et v25_promotions.sql déjà appliqués.

-- 1) Le client peut supprimer SES notifications (corbeille du détail).
drop policy if exists own_delete on public.notifications;
create policy own_delete on public.notifications for delete to authenticated
  using (audience = 'user' and user_id = (select auth.uid()));

-- 2) Projet créatif : l'écran « studio » n'existe pas côté client → le lien mène à « Suivi ».
update public.notifications set link = '#/orders' where link = '#/studio';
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

-- 3) Livraison : le client est prévenu quand elle part ou en cas d'incident.
create or replace function public.deliveries_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_client uuid; v_num text;
begin
  if new.status is distinct from old.status and new.status in ('in_transit','failed') then
    select client_id, number into v_client, v_num from public.orders where id = new.order_id;
    perform public.notify_user(v_client, 'Livraison ' || coalesce(v_num, ''),
      case new.status when 'in_transit' then 'Votre commande est en cours de livraison.' else 'La livraison a rencontré un incident. Nous vous contactons.' end,
      'order', '#/tracking');
  end if;
  return null;
end $$;
drop trigger if exists deliveries_notify on public.deliveries;
create trigger deliveries_notify after update on public.deliveries for each row execute function public.deliveries_notify();

-- 4) Paiement refusé : le client est prévenu.
create or replace function public.payments_notify_rejected() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'rejected' and old.status is distinct from 'rejected' then
    perform public.notify_user(new.client_id, 'Paiement non validé',
      'Votre paiement de ' || new.amount || ' FCFA n’a pas pu être validé. Contactez-nous.', 'payment', '#/orders');
  end if;
  return null;
end $$;
drop trigger if exists payments_notify_rejected on public.payments;
create trigger payments_notify_rejected after update on public.payments for each row execute function public.payments_notify_rejected();

-- 5) Stock faible : l'équipe est prévenue au moment où le seuil est franchi.
create or replace function public.products_notify_low_stock() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.active and new.track_stock and new.stock_qty <= new.low_stock_threshold and old.stock_qty > old.low_stock_threshold then
    perform public.notify_staff('Stock faible', new.name || ' : ' || new.stock_qty || ' restant(s)', 'stock', '#/products');
  end if;
  return null;
end $$;
drop trigger if exists products_notify_low_stock on public.products;
create trigger products_notify_low_stock after update of stock_qty on public.products for each row execute function public.products_notify_low_stock();

-- 6) Réalisation à la une ou promotion publiée : tous les clients (pas le personnel) sont prévenus.
--    Une publication programmée dans le futur ne déclenche rien (limite connue).
create or replace function public.achievements_notify_clients() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_promo boolean := coalesce((to_jsonb(new)->>'is_promotion')::boolean, false);
        v_feat  boolean := coalesce((to_jsonb(new)->>'is_featured')::boolean, false);
        v_sched timestamptz := (to_jsonb(new)->>'scheduled_at')::timestamptz;
begin
  if not new.published or (v_sched is not null and v_sched > now()) or not (v_promo or v_feat) then return null; end if;
  if tg_op = 'UPDATE' and old.published
     and (coalesce((to_jsonb(old)->>'is_promotion')::boolean, false) or coalesce((to_jsonb(old)->>'is_featured')::boolean, false)) then
    return null;   -- déjà annoncée
  end if;
  insert into public.notifications (audience, user_id, title, body, kind, link)
  select 'user', p.id, case when v_promo then 'Nouvelle promotion' else 'Réalisation à la une' end, new.title, 'promo',
         case when v_promo then '#/home' else '#/gallery' end
    from public.profiles p
   where not exists (select 1 from public.admins a where a.user_id = p.id);
  return null;
end $$;
drop trigger if exists achievements_notify_clients on public.achievements;
create trigger achievements_notify_clients after insert or update on public.achievements for each row execute function public.achievements_notify_clients();

-- 7) Nettoyage : supprime les notifications lues de plus de N jours (à lancer à la main ou par planification Supabase).
create or replace function public.purge_old_notifications(p_days int default 90) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  delete from public.notifications where read_at is not null and created_at < now() - make_interval(days => greatest(p_days, 7));
  get diagnostics v = row_count;
  return v;
end $$;
revoke all on function public.purge_old_notifications(int) from public, anon, authenticated;
