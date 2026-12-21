-- AFRIC INNOVATION — schéma, partie 5/11. À exécuter après la partie 4. Peut être relancée sans risque.
-- ---------------------------------------------------------------------
-- 8. NOTIFICATIONS, PARAMÈTRES, JOURNAL
-- audience 'user'  : destinataire = user_id
-- audience 'staff' : visible par tout le personnel autorisé (user_id NULL)
-- ---------------------------------------------------------------------
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  audience   text not null default 'user' check (audience in ('user','staff')),
  user_id    uuid references public.profiles(id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 160),
  body       text check (char_length(body) <= 1000),
  kind       text not null default 'info' check (char_length(kind) <= 40),
  link       text check (char_length(link) <= 200),
  read_at    timestamptz,
  created_at timestamptz not null default now(),
  check ((audience = 'user' and user_id is not null) or (audience = 'staff' and user_id is null))
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_staff_idx on public.notifications (created_at desc) where audience = 'staff';

create table if not exists public.settings (
  key        text primary key check (key ~ '^[a-z0-9_]{2,60}$'),
  value      jsonb not null,
  is_public  boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.activity_logs (
  id         bigint generated always as identity primary key,
  actor_id   uuid,
  action     text not null,
  entity     text not null,
  entity_id  text,
  details    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists activity_logs_created_idx on public.activity_logs (created_at desc);
create index if not exists activity_logs_entity_idx on public.activity_logs (entity, created_at desc);

-- ---------------------------------------------------------------------
-- 9. NOTIFICATIONS AUTOMATIQUES (fonction interne)
-- ---------------------------------------------------------------------
create or replace function public.notify_user(p_user uuid, p_title text, p_body text, p_kind text, p_link text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null then return; end if;
  insert into public.notifications (audience, user_id, title, body, kind, link) values ('user', p_user, p_title, p_body, p_kind, p_link);
end $$;

create or replace function public.notify_staff(p_title text, p_body text, p_kind text, p_link text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (audience, user_id, title, body, kind, link) values ('staff', null, p_title, p_body, p_kind, p_link);
end $$;

create or replace function public.notifications_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.staff_can('notifications', 'write') then   -- un client ne peut que marquer « lu »
    new.audience := old.audience; new.user_id := old.user_id; new.title := old.title;
    new.body := old.body; new.kind := old.kind; new.link := old.link; new.created_at := old.created_at;
  end if;
  return new;
end $$;
drop trigger if exists notifications_guard on public.notifications;
create trigger notifications_guard before update on public.notifications for each row execute function public.notifications_guard();

-- ---------------------------------------------------------------------
-- 10. STOCK : mouvements → quantité en stock
-- ---------------------------------------------------------------------
create or replace function public.stock_movements_apply() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_name text; v_qty numeric; v_new numeric;
begin
  select name, stock_qty into v_name, v_qty from public.products where id = new.product_id for update;
  if not found then raise exception 'Produit introuvable.'; end if;
  v_new := v_qty + new.delta;
  if v_new < 0 then raise exception 'Stock insuffisant pour « % » (disponible : %).', v_name, v_qty; end if;
  update public.products set stock_qty = v_new where id = new.product_id;
  new.created_by := coalesce(auth.uid(), new.created_by);
  return new;
end $$;
drop trigger if exists stock_movements_apply on public.stock_movements;
create trigger stock_movements_apply before insert on public.stock_movements for each row execute function public.stock_movements_apply();

-- ---------------------------------------------------------------------
-- 11. DEVIS : calcul des totaux, statuts, notifications
-- ---------------------------------------------------------------------
create or replace function public.quotes_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.number := public.next_doc_number('quote');
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.converted_order_id := null; new.validated_at := null; new.validated_by := null;
  else
    new.number := old.number; new.client_id := old.client_id; new.created_at := old.created_at;
    if new.status is distinct from old.status then
      if old.status in ('converted','rejected','expired') then raise exception 'Ce devis est clôturé : son statut ne peut plus changer.'; end if;
      if new.status = 'requested' then raise exception 'Un devis ne peut pas revenir au statut « demandé ».'; end if;
      if new.status = 'converted' and new.converted_order_id is null then raise exception 'Utilisez la conversion en commande.'; end if;
    end if;
  end if;
  new.total := greatest(new.subtotal - new.discount + new.delivery_fee, 0);
  if new.status = 'validated' and (tg_op = 'INSERT' or old.status is distinct from 'validated') then
    if new.total <= 0 then raise exception 'Renseignez les prix avant de valider le devis.'; end if;
    new.validated_at := now(); new.validated_by := auth.uid();
  end if;
  return new;
end $$;
drop trigger if exists quotes_before_write on public.quotes;
create trigger quotes_before_write before insert or update on public.quotes for each row execute function public.quotes_before_write();

create or replace function public.quotes_after_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.client_id is not null and auth.uid() = new.client_id then
      perform public.notify_staff('Nouvelle demande de devis', new.number, 'quote', '#/quotes');
    end if;
  elsif new.status is distinct from old.status and new.client_id is not null then
    if new.status = 'validated' then
      perform public.notify_user(new.client_id, 'Votre devis est prêt', 'Le devis ' || new.number || ' a été validé. Vous pouvez le confirmer.', 'quote', '#/orders');
    elsif new.status = 'rejected' then
      perform public.notify_user(new.client_id, 'Devis refusé', 'Le devis ' || new.number || ' n’a pas pu être accepté. Contactez-nous pour en discuter.', 'quote', '#/orders');
    end if;
  end if;
  return null;
end $$;
drop trigger if exists quotes_after_write on public.quotes;
create trigger quotes_after_write after insert or update on public.quotes for each row execute function public.quotes_after_write();

create or replace function public.quote_items_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_status text;
begin
  v_id := case when tg_op = 'DELETE' then old.quote_id else new.quote_id end;
  select status into v_status from public.quotes where id = v_id;
  if v_status is not null and v_status not in ('requested','validated') then
    raise exception 'Les lignes d’un devis clôturé ne peuvent plus être modifiées.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists quote_items_guard on public.quote_items;
create trigger quote_items_guard before insert or update or delete on public.quote_items for each row execute function public.quote_items_guard();

create or replace function public.quote_items_recalc() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  v_id := case when tg_op = 'DELETE' then old.quote_id else new.quote_id end;
  update public.quotes q set subtotal = (select coalesce(sum(line_total), 0) from public.quote_items where quote_id = v_id) where q.id = v_id;
  return null;
end $$;
drop trigger if exists quote_items_recalc on public.quote_items;
create trigger quote_items_recalc after insert or update or delete on public.quote_items for each row execute function public.quote_items_recalc();
