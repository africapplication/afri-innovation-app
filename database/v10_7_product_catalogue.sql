-- AFRIC INNOVATION V10.7 — galerie, prix promotionnels, variantes et stock détaillé
begin;
alter table public.products
  add column if not exists images text[] not null default '{}',
  add column if not exists compare_at_price bigint check (compare_at_price is null or compare_at_price >= 0),
  add column if not exists promo_price bigint check (promo_price is null or promo_price >= 0),
  add column if not exists is_featured boolean not null default false;

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  sku text unique check (sku is null or char_length(sku) <= 60),
  label text not null check (char_length(label) between 1 and 120),
  attributes jsonb not null default '{}'::jsonb,
  sale_price bigint check (sale_price is null or sale_price >= 0),
  stock_qty numeric(12,2) not null default 0 check (stock_qty >= 0),
  low_stock_threshold numeric(12,2) not null default 2 check (low_stock_threshold >= 0),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists product_variants_product_idx on public.product_variants(product_id, sort_order);

create table if not exists public.product_variant_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  delta numeric(12,2) not null check (delta <> 0),
  reason text not null check (reason in ('initial','purchase','sale','return','adjustment','loss')),
  note text check (char_length(note) <= 500),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists product_variant_movements_variant_idx on public.product_variant_movements(variant_id, created_at desc);

alter table public.order_items add column if not exists variant_id uuid references public.product_variants(id) on delete set null;

create or replace function public.product_variant_movement_apply() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.product_variants set stock_qty = stock_qty + new.delta, updated_at = now() where id = new.variant_id and stock_qty + new.delta >= 0;
  if not found then raise exception 'Variante introuvable ou stock insuffisant pour ce mouvement.'; end if;
  return new;
end $$;
drop trigger if exists product_variant_movement_apply on public.product_variant_movements;
create trigger product_variant_movement_apply before insert on public.product_variant_movements for each row execute function public.product_variant_movement_apply();

alter table public.product_variants enable row level security;
alter table public.product_variant_movements enable row level security;
drop policy if exists product_variants_public_read on public.product_variants;
create policy product_variants_public_read on public.product_variants for select to anon, authenticated using (active and exists(select 1 from public.products p where p.id=product_id and p.active));
drop policy if exists product_variants_staff_all on public.product_variants;
create policy product_variants_staff_all on public.product_variants for all to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists product_variant_movements_staff_read on public.product_variant_movements;
create policy product_variant_movements_staff_read on public.product_variant_movements for select to authenticated using (public.is_staff());
drop policy if exists product_variant_movements_staff_insert on public.product_variant_movements;
create policy product_variant_movements_staff_insert on public.product_variant_movements for insert to authenticated with check (public.is_staff());

comment on column public.products.images is 'Chemins des images de la galerie produit dans le bucket public-media.';
comment on column public.products.promo_price is 'Prix promotionnel unitaire facultatif, calculé côté serveur lors de la commande uniquement après déploiement du RPC V10.7.';
comment on table public.product_variants is 'Déclinaisons du catalogue avec attributs JSON (taille, couleur, modèle) et stock indépendant.';
commit;
