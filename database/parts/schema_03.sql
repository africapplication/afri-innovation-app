-- AFRIC INNOVATION — schéma, partie 3/11. À exécuter après la partie 2. Peut être relancée sans risque.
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
