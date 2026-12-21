-- AFRIC INNOVATION — schéma, partie 4/11. À exécuter après la partie 3. Peut être relancée sans risque.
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
