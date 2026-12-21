-- =====================================================================
-- AFRIC INNOVATION — REFONTE PRODUITS + LIAISON BOUTIQUE
-- À exécuter UNE fois dans Supabase > SQL Editor (bouton Run).
-- Sans danger : ne supprime rien, peut être relancé autant de fois que nécessaire.
-- =====================================================================

-- 1) Colonnes nécessaires à la fiche produit (ajoutées seulement si absentes)
alter table public.products
  add column if not exists images           text[] not null default '{}',
  add column if not exists compare_at_price bigint check (compare_at_price is null or compare_at_price >= 0),
  add column if not exists promo_price      bigint check (promo_price is null or promo_price >= 0),
  add column if not exists is_featured      boolean not null default false,
  add column if not exists published_at     timestamptz;

-- Produits déjà actifs : on note qu'ils sont publiés.
update public.products set published_at = coalesce(published_at, created_at) where active and published_at is null;

-- 2) Dossier des photos : public, 3 Mo max, JPG / PNG / WebP
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('public-media', 'public-media', true, 3145728, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 3) Droits sur les photos (lecture publique ; écriture réservée au personnel autorisé)
drop policy if exists ai_media_read on storage.objects;
create policy ai_media_read on storage.objects for select to anon, authenticated using (bucket_id = 'public-media');
drop policy if exists ai_media_insert on storage.objects;
create policy ai_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'public-media' and (select public.staff_can(split_part(name, '/', 1), 'write')));
drop policy if exists ai_media_update on storage.objects;
create policy ai_media_update on storage.objects for update to authenticated
  using (bucket_id = 'public-media' and (select public.staff_can(split_part(name, '/', 1), 'write')))
  with check (bucket_id = 'public-media' and (select public.staff_can(split_part(name, '/', 1), 'write')));
drop policy if exists ai_media_delete on storage.objects;
create policy ai_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'public-media' and (select public.staff_can(split_part(name, '/', 1), 'delete')));

-- 4) La boutique lit les produits, leurs variantes et leurs catégories sans être connectée
grant select on public.products, public.categories to anon;
do $$ begin
  if to_regclass('public.product_variants') is not null then
    execute 'grant select on public.product_variants to anon';
  end if;
end $$;

-- 5) Règle UNIQUE de visibilité en boutique (la même que celle de l'application client) :
--    produit publié ET (stock non suivi, OU stock >= 1, OU une variante active en stock)
create or replace function public.product_is_visible(p_id uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare r public.products; v boolean := false;
begin
  select * into r from public.products where id = p_id;
  if not found or not r.active then return false; end if;
  if not r.track_stock or floor(r.stock_qty) >= 1 then return true; end if;
  if to_regclass('public.product_variants') is not null then
    execute 'select exists (select 1 from public.product_variants where product_id = $1 and active and stock_qty >= 1)' into v using p_id;
  end if;
  return coalesce(v, false);
end $$;

-- 5b) Enregistrer un produit EN UNE SEULE OPÉRATION (création ou modification)
--    Produit + photos + stock de départ : tout réussit ou rien n'est enregistré.
create or replace function public.admin_save_product(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id     uuid := nullif(p->>'id', '')::uuid;
  v_new    boolean := false;
  v_active boolean := coalesce((p->>'active')::boolean, false);
  v_track  boolean := coalesce((p->>'track_stock')::boolean, true);
  v_qty    numeric := coalesce(nullif(p->>'initial_stock', '')::numeric, 0);
  v_delta  numeric := coalesce(nullif(p->>'stock_delta', '')::numeric, 0);
  v_images text[]  := coalesce(array(select jsonb_array_elements_text(coalesce(p->'images', '[]'::jsonb))), '{}');
  v_name   text    := trim(coalesce(p->>'name', ''));
  v_row    public.products;
begin
  if not public.staff_can('products', 'write') then
    raise exception 'Droit insuffisant : votre rôle ne permet pas de modifier les produits.' using errcode = 'P0001';
  end if;
  if char_length(v_name) < 2 then
    raise exception 'Le nom du produit doit contenir au moins 2 caractères.' using errcode = 'P0001';
  end if;
  if coalesce(nullif(p->>'sale_price', '')::numeric, -1) < 0 then
    raise exception 'Indiquez un prix de vente (0 ou plus).' using errcode = 'P0001';
  end if;

  if v_id is null or not exists (select 1 from public.products where id = v_id) then
    v_new := true; v_id := coalesce(v_id, gen_random_uuid());
    insert into public.products (id, name, sku, description, category_id, sale_price, compare_at_price, promo_price, unit,
                                 track_stock, low_stock_threshold, is_featured, active, images, image_path, published_at)
    values (v_id, v_name, nullif(trim(p->>'sku'), ''), nullif(trim(p->>'description'), ''), nullif(p->>'category_id', '')::uuid,
            (p->>'sale_price')::bigint, nullif(p->>'compare_at_price', '')::bigint, nullif(p->>'promo_price', '')::bigint,
            coalesce(nullif(trim(p->>'unit'), ''), 'unité'), v_track, coalesce(nullif(p->>'low_stock_threshold', '')::numeric, 5),
            coalesce((p->>'is_featured')::boolean, false), v_active, v_images, v_images[1], case when v_active then now() end);
  else
    update public.products set
      name = v_name, sku = nullif(trim(p->>'sku'), ''), description = nullif(trim(p->>'description'), ''),
      category_id = nullif(p->>'category_id', '')::uuid, sale_price = (p->>'sale_price')::bigint,
      compare_at_price = nullif(p->>'compare_at_price', '')::bigint, promo_price = nullif(p->>'promo_price', '')::bigint,
      unit = coalesce(nullif(trim(p->>'unit'), ''), 'unité'), track_stock = v_track,
      low_stock_threshold = coalesce(nullif(p->>'low_stock_threshold', '')::numeric, low_stock_threshold),
      is_featured = coalesce((p->>'is_featured')::boolean, false), active = v_active,
      images = v_images, image_path = v_images[1],
      published_at = case when v_active then coalesce(published_at, now()) else published_at end,
      updated_at = now()
    where id = v_id;
  end if;

  -- Stock : le total n'est modifiable que par mouvements (journal conservé)
  if v_new and v_qty > 0 then
    insert into public.stock_movements (product_id, delta, reason, note) values (v_id, v_qty, 'initial', 'Stock initial à la création');
  elsif not v_new and v_delta <> 0 then
    insert into public.stock_movements (product_id, delta, reason, note) values (v_id, v_delta, 'adjustment', 'Ajustement depuis la fiche produit');
  end if;

  select * into v_row from public.products where id = v_id;
  return jsonb_build_object('id', v_id, 'created', v_new, 'active', v_row.active, 'stock_qty', v_row.stock_qty,
    'visible', public.product_is_visible(v_id));
exception when unique_violation then
  raise exception 'Cette référence (SKU) est déjà utilisée par un autre produit.' using errcode = 'P0001';
end $$;

-- 6) Publier / dépublier en un geste
create or replace function public.admin_set_product_active(p_id uuid, p_active boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_row public.products;
begin
  if not public.staff_can('products', 'write') then
    raise exception 'Droit insuffisant : votre rôle ne permet pas de publier les produits.' using errcode = 'P0001';
  end if;
  update public.products set active = p_active, published_at = case when p_active then coalesce(published_at, now()) else published_at end,
         updated_at = now() where id = p_id returning * into v_row;
  if not found then raise exception 'Produit introuvable.' using errcode = 'P0001'; end if;
  return jsonb_build_object('id', p_id, 'active', v_row.active, 'stock_qty', v_row.stock_qty,
    'visible', public.product_is_visible(p_id));
end $$;

-- 7) Diagnostic (bouton « Diagnostic » de la page Produits)
create or replace function public.admin_products_diagnostic() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_bucket record; v_cols text[]; v_exists boolean;
begin
  select public, file_size_limit, allowed_mime_types into v_bucket from storage.buckets where id = 'public-media';
  v_exists := found;
  select array_agg(column_name::text) into v_cols from information_schema.columns
    where table_schema = 'public' and table_name = 'products'
      and column_name in ('images', 'compare_at_price', 'promo_price', 'is_featured', 'published_at', 'category_id');
  return jsonb_build_object(
    'is_staff', public.is_staff(),
    'can_write_products', public.staff_can('products', 'write'),
    'can_write_stock', public.staff_can('stock', 'write'),
    'bucket_exists', v_exists,
    'bucket_public', coalesce(v_exists and v_bucket.public, false),
    'bucket_limit_bytes', v_bucket.file_size_limit,
    'bucket_mimes', v_bucket.allowed_mime_types,
    'columns_found', coalesce(v_cols, '{}'),
    'anon_can_read_products', has_table_privilege('anon', 'public.products', 'select'),
    'anon_can_read_variants', case when to_regclass('public.product_variants') is null then false else has_table_privilege('anon', 'public.product_variants', 'select') end,
    'products_total', (select count(*) from public.products),
    'products_active', (select count(*) from public.products where active),
    'products_visible', (select count(*) from public.products p where public.product_is_visible(p.id))
  );
end $$;

-- 8) Accès aux fonctions : personnel connecté uniquement
revoke all on function public.product_is_visible(uuid), public.admin_save_product(jsonb), public.admin_set_product_active(uuid, boolean), public.admin_products_diagnostic() from public, anon;
grant execute on function public.product_is_visible(uuid), public.admin_save_product(jsonb), public.admin_set_product_active(uuid, boolean), public.admin_products_diagnostic() to authenticated;

-- 9) Recharger le cache de l'API (indispensable après l'ajout de colonnes ou de fonctions)
notify pgrst, 'reload schema';

-- 10) Contrôle : toutes les lignes doivent afficher ok = true
select 'colonne products.' || t.col as controle, (c.column_name is not null) as ok
from (values ('images'), ('compare_at_price'), ('promo_price'), ('is_featured'), ('published_at')) as t(col)
left join information_schema.columns c on c.table_schema = 'public' and c.table_name = 'products' and c.column_name = t.col
union all
select 'dossier photos public-media public', coalesce((select public from storage.buckets where id = 'public-media'), false)
union all
select 'fonction admin_save_product', to_regproc('public.admin_save_product(jsonb)') is not null;
