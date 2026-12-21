-- AFRIC INNOVATION V10.9 — administration commerciale et droits des variantes
-- À exécuter dans Supabase SQL Editor après V10.7 et V10.8.
begin;

-- Garde-fous de compatibilité pour les bases ayant reçu les migrations précédentes partiellement.
alter table public.products
  add column if not exists images text[] not null default '{}',
  add column if not exists compare_at_price bigint,
  add column if not exists promo_price bigint,
  add column if not exists is_featured boolean not null default false;
alter table public.achievements
  add column if not exists images text[] not null default '{}',
  add column if not exists scheduled_at timestamptz,
  add column if not exists is_featured boolean not null default false;

-- Bucket photo public utilisé par les services, produits et réalisations.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('public-media','public-media',true,3145728,array['image/png','image/jpeg','image/webp'])
on conflict(id) do update set public=true,file_size_limit=3145728,allowed_mime_types=excluded.allowed_mime_types;

-- Les dossiers sont strictement nommés par module : services/, products/, achievements/.
drop policy if exists ai_media_read on storage.objects;
create policy ai_media_read on storage.objects for select to anon,authenticated
using(bucket_id='public-media');
drop policy if exists ai_media_insert on storage.objects;
create policy ai_media_insert on storage.objects for insert to authenticated
with check(bucket_id='public-media' and public.staff_can(split_part(name,'/',1),'write'));
drop policy if exists ai_media_update on storage.objects;
create policy ai_media_update on storage.objects for update to authenticated
using(bucket_id='public-media' and public.staff_can(split_part(name,'/',1),'write'))
with check(bucket_id='public-media' and public.staff_can(split_part(name,'/',1),'write'));
drop policy if exists ai_media_delete on storage.objects;
create policy ai_media_delete on storage.objects for delete to authenticated
using(bucket_id='public-media' and public.staff_can(split_part(name,'/',1),'delete'));

-- Ne pas accorder implicitement les droits de modification des variantes à tous les employés.
alter table public.product_variants enable row level security;
alter table public.product_variant_movements enable row level security;
drop policy if exists product_variants_staff_all on public.product_variants;
drop policy if exists product_variants_staff_read on public.product_variants;
create policy product_variants_staff_read on public.product_variants for select to authenticated
using(public.staff_can('products','read'));
drop policy if exists product_variants_staff_insert on public.product_variants;
create policy product_variants_staff_insert on public.product_variants for insert to authenticated
with check(public.staff_can('products','write'));
drop policy if exists product_variants_staff_update on public.product_variants;
create policy product_variants_staff_update on public.product_variants for update to authenticated
using(public.staff_can('products','write')) with check(public.staff_can('products','write'));
drop policy if exists product_variants_staff_delete on public.product_variants;
create policy product_variants_staff_delete on public.product_variants for delete to authenticated
using(public.staff_can('products','write'));

drop policy if exists product_variant_movements_staff_read on public.product_variant_movements;
create policy product_variant_movements_staff_read on public.product_variant_movements for select to authenticated
using(public.staff_can('products','read') or public.staff_can('stock','read'));
drop policy if exists product_variant_movements_staff_insert on public.product_variant_movements;
create policy product_variant_movements_staff_insert on public.product_variant_movements for insert to authenticated
with check(public.staff_can('products','write') or public.staff_can('stock','write'));

comment on table public.product_variants is 'V10.9 : variantes commerciales avec permissions granulaires et stock indépendant.';
commit;
