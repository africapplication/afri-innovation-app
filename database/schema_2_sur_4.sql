-- AFRIC INNOVATION — schema, PARTIE 2 SUR 4 (à exécuter dans l'ordre 1, 2, 3, 4)
-- Contient : 5. DEVIS, COMMANDES … 11. DEVIS : calcul des totaux, statuts, notifications
-- Idempotent : en cas d'erreur, corrigez puis relancez cette partie.

-- ---------------------------------------------------------------------
-- 5. DEVIS, COMMANDES
-- client_id NULL autorisé : vente au comptoir saisie par le personnel
-- (customer_name obligatoire dans ce cas).
-- ---------------------------------------------------------------------
create table if not exists public.quotes (
  id             uuid primary key default gen_random_uuid(),
  number         text not null unique,
  client_id      uuid references public.profiles(id) on delete restrict,
  customer_name  text check (char_length(customer_name) <= 160),
  customer_phone text check (customer_phone is null or customer_phone ~ '^[0-9+ ().-]{6,20}$'),
  status         text not null default 'requested' check (status in ('requested','validated','rejected','converted','expired')),
  description    text check (char_length(description) <= 2000),
  subtotal       bigint not null default 0 check (subtotal >= 0),
  discount       bigint not null default 0 check (discount >= 0),
  delivery_fee   bigint not null default 0 check (delivery_fee >= 0),
  total          bigint not null default 0 check (total >= 0),
  valid_until    date,
  admin_notes    text check (char_length(admin_notes) <= 1000),
  idempotency_key text check (char_length(idempotency_key) <= 100),
  validated_at   timestamptz,
  validated_by   uuid references auth.users(id) on delete set null,
  created_by     uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint quotes_customer_chk check (client_id is not null or coalesce(btrim(customer_name), '') <> '')
);
create unique index if not exists quotes_idem_key on public.quotes (client_id, idempotency_key) where idempotency_key is not null;
create index if not exists quotes_client_idx on public.quotes (client_id, created_at desc);
create index if not exists quotes_status_idx on public.quotes (status);

create table if not exists public.orders (
  id              uuid primary key default gen_random_uuid(),
  number          text not null unique,
  client_id       uuid references public.profiles(id) on delete restrict,
  customer_name   text check (char_length(customer_name) <= 160),
  customer_phone  text check (customer_phone is null or customer_phone ~ '^[0-9+ ().-]{6,20}$'),
  status          text not null default 'pending' check (status in ('pending','confirmed','in_production','ready','delivered','cancelled')),
  delivery_mode   text not null default 'pickup' check (delivery_mode in ('pickup','delivery')),
  delivery_address jsonb,
  subtotal        bigint not null default 0 check (subtotal >= 0),
  discount        bigint not null default 0 check (discount >= 0),
  delivery_fee    bigint not null default 0 check (delivery_fee >= 0),
  total           bigint not null default 0 check (total >= 0),
  amount_paid     bigint not null default 0 check (amount_paid >= 0),
  balance_due     bigint generated always as (greatest(total - amount_paid, 0)) stored,
  payment_status  text generated always as (case when amount_paid <= 0 then 'unpaid' when amount_paid < total then 'partial' else 'paid' end) stored,
  promotion_id    uuid references public.promotions(id) on delete set null,
  quote_id        uuid references public.quotes(id) on delete set null,
  notes           text check (char_length(notes) <= 1000),
  idempotency_key text check (char_length(idempotency_key) <= 100),
  stock_deducted  boolean not null default false,
  created_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint orders_customer_chk check (client_id is not null or coalesce(btrim(customer_name), '') <> '')
);
create unique index if not exists orders_idem_key on public.orders (client_id, idempotency_key) where idempotency_key is not null;
create index if not exists orders_client_idx on public.orders (client_id, created_at desc);
create index if not exists orders_status_idx on public.orders (status);
create index if not exists orders_created_idx on public.orders (created_at desc);

alter table public.quotes add column if not exists converted_order_id uuid references public.orders(id) on delete set null;

create table if not exists public.quote_items (
  id          uuid primary key default gen_random_uuid(),
  quote_id    uuid not null references public.quotes(id) on delete cascade,
  product_id  uuid references public.products(id) on delete set null,
  service_id  uuid references public.services(id) on delete set null,
  label       text not null check (char_length(label) between 1 and 200),
  description text check (char_length(description) <= 500),
  unit_price  bigint not null default 0 check (unit_price >= 0),
  quantity    numeric(12,2) not null default 1 check (quantity > 0),
  line_total  bigint generated always as (round(quantity * unit_price)::bigint) stored,
  created_at  timestamptz not null default now(),
  check (product_id is null or service_id is null)
);
create index if not exists quote_items_quote_idx on public.quote_items (quote_id);

create table if not exists public.order_items (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders(id) on delete cascade,
  product_id  uuid references public.products(id) on delete set null,
  service_id  uuid references public.services(id) on delete set null,
  creative_project_id uuid references public.creative_projects(id) on delete set null,
  label       text not null check (char_length(label) between 1 and 200),
  note        text check (char_length(note) <= 500),
  unit_price  bigint not null check (unit_price >= 0),
  quantity    numeric(12,2) not null check (quantity > 0),
  line_total  bigint generated always as (round(quantity * unit_price)::bigint) stored,
  created_at  timestamptz not null default now(),
  check (product_id is null or service_id is null)
);
create index if not exists order_items_order_idx on public.order_items (order_id);

create table if not exists public.order_status_history (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders(id) on delete cascade,
  from_status text,
  to_status   text not null,
  changed_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists order_status_history_order_idx on public.order_status_history (order_id, created_at);

-- ---------------------------------------------------------------------
-- 6. FACTURES, PAIEMENTS, REÇUS
-- ---------------------------------------------------------------------
create table if not exists public.invoices (
  id              uuid primary key default gen_random_uuid(),
  number          text not null unique,
  order_id        uuid not null references public.orders(id) on delete restrict,
  client_id       uuid references public.profiles(id) on delete restrict,
  status          text not null default 'issued' check (status in ('issued','paid','cancelled')),
  issue_date      date not null default current_date,
  due_date        date,
  subtotal        bigint not null default 0 check (subtotal >= 0),
  discount        bigint not null default 0 check (discount >= 0),
  delivery_fee    bigint not null default 0 check (delivery_fee >= 0),
  total           bigint not null default 0 check (total >= 0),
  lines           jsonb not null default '[]'::jsonb,
  client_snapshot jsonb not null default '{}'::jsonb,
  pdf_path        text,
  notes           text check (char_length(notes) <= 1000),
  created_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create unique index if not exists invoices_one_active_per_order on public.invoices (order_id) where status <> 'cancelled';
create index if not exists invoices_client_idx on public.invoices (client_id, created_at desc);

create table if not exists public.payments (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders(id) on delete restrict,
  client_id   uuid references public.profiles(id) on delete restrict,
  amount      bigint not null check (amount > 0),
  method      text not null check (char_length(method) between 2 and 40),
  status      text not null default 'validated' check (status in ('pending','validated','rejected')),
  reference   text check (char_length(reference) <= 120),
  note        text check (char_length(note) <= 500),
  paid_at     timestamptz not null default now(),
  received_by uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists payments_order_idx on public.payments (order_id);
create index if not exists payments_paid_at_idx on public.payments (paid_at desc);

create table if not exists public.receipts (
  id         uuid primary key default gen_random_uuid(),
  number     text not null unique,
  payment_id uuid not null unique references public.payments(id) on delete restrict,
  order_id   uuid not null references public.orders(id) on delete restrict,
  client_id  uuid references public.profiles(id) on delete restrict,
  amount     bigint not null check (amount > 0),
  status     text not null default 'issued' check (status in ('issued','void')),
  issued_at  timestamptz not null default now(),
  pdf_path   text,
  created_at timestamptz not null default now()
);
create index if not exists receipts_client_idx on public.receipts (client_id, issued_at desc);

-- ---------------------------------------------------------------------
-- 7. STOCK, ACHATS, DÉPENSES, LIVRAISONS
-- ---------------------------------------------------------------------
create table if not exists public.stock_movements (
  id             uuid primary key default gen_random_uuid(),
  product_id     uuid not null references public.products(id) on delete restrict,
  delta          numeric(12,2) not null check (delta <> 0),
  reason         text not null check (reason in ('initial','purchase','sale','return','adjustment','loss')),
  reference_type text,
  reference_id   uuid,
  unit_cost      bigint check (unit_cost is null or unit_cost >= 0),
  note           text check (char_length(note) <= 300),
  created_by     uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now()
);
create index if not exists stock_movements_product_idx on public.stock_movements (product_id, created_at desc);

create table if not exists public.purchases (
  id            uuid primary key default gen_random_uuid(),
  number        text not null unique,
  supplier_id   uuid not null references public.suppliers(id) on delete restrict,
  status        text not null default 'ordered' check (status in ('ordered','received','cancelled')),
  purchase_date date not null default current_date,
  total         bigint not null default 0 check (total >= 0),
  amount_paid   bigint not null default 0 check (amount_paid >= 0),
  notes         text check (char_length(notes) <= 1000),
  received_at   timestamptz,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists purchases_supplier_idx on public.purchases (supplier_id);

create table if not exists public.purchase_items (
  id          uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  product_id  uuid not null references public.products(id) on delete restrict,
  quantity    numeric(12,2) not null check (quantity > 0),
  unit_cost   bigint not null check (unit_cost >= 0),
  line_total  bigint generated always as (round(quantity * unit_cost)::bigint) stored
);
create index if not exists purchase_items_purchase_idx on public.purchase_items (purchase_id);

create table if not exists public.expenses (
  id           uuid primary key default gen_random_uuid(),
  category     text not null check (char_length(category) between 2 and 80),
  label        text not null check (char_length(label) between 2 and 200),
  amount       bigint not null check (amount > 0),
  expense_date date not null default current_date,
  supplier_id  uuid references public.suppliers(id) on delete set null,
  receipt_path text,
  notes        text check (char_length(notes) <= 1000),
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists expenses_date_idx on public.expenses (expense_date desc);

create table if not exists public.deliveries (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders(id) on delete cascade,
  status       text not null default 'to_prepare' check (status in ('to_prepare','in_transit','delivered','failed')),
  address      text check (char_length(address) <= 400),
  phone        text check (phone is null or phone ~ '^[0-9+ ().-]{6,20}$'),
  courier_name text check (char_length(courier_name) <= 120),
  fee          bigint not null default 0 check (fee >= 0),
  scheduled_at timestamptz,
  delivered_at timestamptz,
  notes        text check (char_length(notes) <= 500),
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists deliveries_order_idx on public.deliveries (order_id);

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
