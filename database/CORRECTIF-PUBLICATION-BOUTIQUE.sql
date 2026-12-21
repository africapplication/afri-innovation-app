-- AFRIC INNOVATION — correctif Publications + Boutique (photos et colonnes manquantes)
-- À exécuter UNE fois dans Supabase > SQL Editor. Sans danger si déjà appliqué.

-- 1) Publications (table achievements)
alter table public.achievements
  add column if not exists images text[] not null default '{}',
  add column if not exists scheduled_at timestamptz,
  add column if not exists is_featured boolean not null default false,
  add column if not exists is_promotion boolean not null default false,
  add column if not exists promo_ends_at timestamptz,
  add column if not exists promo_details text;

-- 2) Boutique (table products)
alter table public.products
  add column if not exists images text[] not null default '{}',
  add column if not exists compare_at_price bigint check (compare_at_price is null or compare_at_price >= 0),
  add column if not exists promo_price bigint check (promo_price is null or promo_price >= 0),
  add column if not exists is_featured boolean not null default false;

-- 3) Dossier des photos (public, 3 Mo max, JPG/PNG/WebP)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('public-media', 'public-media', true, 3145728, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 4) Recharger le cache de l'API (indispensable après l'ajout de colonnes)
notify pgrst, 'reload schema';

-- 5) Contrôle : doit afficher 8 lignes avec ok = true
select t.tbl, t.col, (c.column_name is not null) as ok
from (values ('achievements','images'),('achievements','scheduled_at'),('achievements','is_promotion'),('achievements','promo_details'),
             ('products','images'),('products','compare_at_price'),('products','promo_price'),('products','is_featured')) as t(tbl, col)
left join information_schema.columns c on c.table_schema='public' and c.table_name=t.tbl and c.column_name=t.col
order by 1, 2;
