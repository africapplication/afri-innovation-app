-- =====================================================================
-- AFRIC INNOVATION — database/policies.sql  (à exécuter APRÈS schema.sql)
-- Row Level Security, droits d'accès, buckets Storage.
-- Idempotent : peut être relancé (à refaire après chaque nouvelle table).
-- Principe : tout est refusé par défaut ; on n'ouvre que ce qui est listé ici.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. RLS ACTIVÉ SUR TOUTES LES TABLES DU SCHÉMA PUBLIC
-- ---------------------------------------------------------------------
do $$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', r.tablename);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 2. DROITS SQL (en plus de la RLS : double barrière)
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

-- Visiteurs non connectés : lecture du catalogue public uniquement (lignes filtrées par la RLS).
grant select on public.categories, public.services, public.products, public.achievements, public.partners, public.settings to anon;

-- Utilisateurs connectés : la RLS décide des lignes ; ici on retire ce qui ne doit jamais être direct.
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, delete on public.invoices from authenticated;           -- créées via create_invoice_from_order
revoke insert, delete on public.receipts from authenticated;           -- créés automatiquement
revoke update, delete on public.stock_movements from authenticated;    -- journal immuable
revoke delete on public.payments from authenticated;                   -- jamais supprimés : rejetés
revoke insert, update, delete on public.order_status_history from authenticated;
revoke insert, update, delete on public.activity_logs from authenticated;
revoke all on public.document_counters from authenticated;

-- Fonctions utilisables dans les politiques / par l'application.
grant execute on function public.staff_role(), public.is_staff(), public.staff_can(text, text), public.current_user_role() to anon, authenticated;
grant execute on function public.my_permissions() to authenticated;
grant execute on function public.activity_module(text) to authenticated;   -- utilisée par la politique du journal
grant execute on function public.create_order(jsonb, text, uuid, text, text, text) to authenticated;
grant execute on function public.request_quote(text, jsonb, text) to authenticated;
grant execute on function public.convert_quote_to_order(uuid) to authenticated;
grant execute on function public.cancel_my_order(uuid) to authenticated;
grant execute on function public.create_invoice_from_order(uuid) to authenticated;
grant execute on function public.receive_purchase(uuid) to authenticated;
grant execute on function public.promote_to_staff(text, text) to authenticated;
grant execute on function public.admin_dashboard() to authenticated;
grant execute on function public.admin_search(text) to authenticated;
-- Volontairement NON accessibles depuis l'API : bootstrap_super_admin, next_doc_number, notify_*.

-- ---------------------------------------------------------------------
-- 3. LECTURE PUBLIQUE DU CATALOGUE (visiteurs + clients)
-- ---------------------------------------------------------------------
drop policy if exists public_read on public.categories;
create policy public_read on public.categories for select to anon, authenticated using (active);
drop policy if exists public_read on public.services;
create policy public_read on public.services for select to anon, authenticated using (active);
drop policy if exists public_read on public.products;
create policy public_read on public.products for select to anon, authenticated using (active);
drop policy if exists public_read on public.achievements;
create policy public_read on public.achievements for select to anon, authenticated using (published);
drop policy if exists public_read on public.partners;
create policy public_read on public.partners for select to anon, authenticated using (active);
drop policy if exists public_read on public.settings;
create policy public_read on public.settings for select to anon, authenticated using (is_public);

-- ---------------------------------------------------------------------
-- 4. PERSONNEL : politiques générées selon la matrice de permissions
-- (tableau, module, insert, update, delete)
-- ---------------------------------------------------------------------
do $$
declare t record;
begin
  for t in select * from (values
    ('profiles',            'clients',       false, true,  false),
    ('addresses',           'clients',       true,  true,  true),
    ('services',            'services',      true,  true,  true),
    ('products',            'products',      true,  true,  true),
    ('product_costs',       'costs',         true,  true,  true),
    ('suppliers',           'suppliers',     true,  true,  true),
    ('promotions',          'promotions',    true,  true,  true),
    ('achievements',        'achievements',  true,  true,  true),
    ('partners',            'settings',      true,  true,  true),
    ('settings',            'settings',      true,  true,  true),
    ('orders',              'orders',        true,  true,  true),
    ('order_items',         'orders',        true,  true,  true),
    ('order_status_history','orders',        false, false, false),
    ('quotes',              'quotes',        true,  true,  true),
    ('quote_items',         'quotes',        true,  true,  true),
    ('invoices',            'invoices',      false, true,  false),
    ('payments',            'payments',      true,  true,  false),
    ('receipts',            'receipts',      false, true,  false),
    ('stock_movements',     'stock',         true,  false, false),
    ('purchases',           'purchases',     true,  true,  true),
    ('purchase_items',      'purchases',     true,  true,  true),
    ('expenses',            'expenses',      true,  true,  true),
    ('deliveries',          'deliveries',    true,  true,  true),
    ('creative_projects',   'creative',      false, true,  true),
    ('notifications',       'notifications', true,  true,  true)
  ) as v(tbl, module, ins, upd, del) loop
    execute format('drop policy if exists staff_select on public.%I', t.tbl);
    execute format('create policy staff_select on public.%I for select to authenticated using ((select public.staff_can(%L, ''read'')))', t.tbl, t.module);
    execute format('drop policy if exists staff_insert on public.%I', t.tbl);
    if t.ins then
      execute format('create policy staff_insert on public.%I for insert to authenticated with check ((select public.staff_can(%L, ''write'')))', t.tbl, t.module);
    end if;
    execute format('drop policy if exists staff_update on public.%I', t.tbl);
    if t.upd then
      execute format('create policy staff_update on public.%I for update to authenticated using ((select public.staff_can(%L, ''write''))) with check ((select public.staff_can(%L, ''write'')))', t.tbl, t.module, t.module);
    end if;
    execute format('drop policy if exists staff_delete on public.%I', t.tbl);
    if t.del then
      execute format('create policy staff_delete on public.%I for delete to authenticated using ((select public.staff_can(%L, ''delete'')))', t.tbl, t.module);
    end if;
  end loop;
end $$;

-- Catégories : gérées par qui gère les produits OU les services.
drop policy if exists staff_select on public.categories;
create policy staff_select on public.categories for select to authenticated
  using ((select public.staff_can('products', 'read')) or (select public.staff_can('services', 'read')));
drop policy if exists staff_insert on public.categories;
create policy staff_insert on public.categories for insert to authenticated
  with check ((select public.staff_can('products', 'write')) or (select public.staff_can('services', 'write')));
drop policy if exists staff_update on public.categories;
create policy staff_update on public.categories for update to authenticated
  using ((select public.staff_can('products', 'write')) or (select public.staff_can('services', 'write')))
  with check ((select public.staff_can('products', 'write')) or (select public.staff_can('services', 'write')));
drop policy if exists staff_delete on public.categories;
create policy staff_delete on public.categories for delete to authenticated
  using ((select public.staff_can('products', 'delete')) or (select public.staff_can('services', 'delete')));

-- Journal d'activité : lecture seule, filtrée selon le module concerné.
drop policy if exists staff_select on public.activity_logs;
create policy staff_select on public.activity_logs for select to authenticated
  using ((select public.staff_can(public.activity_module(entity), 'read')));

-- Équipe : le personnel lit les rôles ; seul le super administrateur modifie.
drop policy if exists staff_select on public.role_permissions;
create policy staff_select on public.role_permissions for select to authenticated using ((select public.is_staff()));
drop policy if exists super_write on public.role_permissions;
create policy super_write on public.role_permissions for all to authenticated
  using ((select public.staff_role()) = 'super_admin') with check ((select public.staff_role()) = 'super_admin');

drop policy if exists select_admins on public.admins;
create policy select_admins on public.admins for select to authenticated
  using ((select public.staff_can('admins', 'read')) or user_id = (select auth.uid()));
drop policy if exists super_update on public.admins;
create policy super_update on public.admins for update to authenticated
  using ((select public.staff_role()) = 'super_admin') with check ((select public.staff_role()) = 'super_admin');
drop policy if exists super_delete on public.admins;
create policy super_delete on public.admins for delete to authenticated
  using ((select public.staff_role()) = 'super_admin');
-- Pas de politique INSERT sur « admins » : l'ajout passe par promote_to_staff().

-- ---------------------------------------------------------------------
-- 5. CLIENTS : uniquement leurs propres données
-- ---------------------------------------------------------------------
drop policy if exists own_select on public.profiles;
create policy own_select on public.profiles for select to authenticated using (id = (select auth.uid()));
drop policy if exists own_update on public.profiles;
create policy own_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Pas d'INSERT : le profil est créé par le déclencheur d'inscription.

drop policy if exists own_all on public.addresses;
create policy own_all on public.addresses for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Commandes, devis, factures, paiements, reçus : lecture seule de ses propres lignes.
-- Les écritures passent par les fonctions create_order / request_quote / cancel_my_order…
drop policy if exists own_select on public.orders;
create policy own_select on public.orders for select to authenticated using (client_id = (select auth.uid()));
drop policy if exists own_select on public.order_items;
create policy own_select on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.client_id = (select auth.uid())));
drop policy if exists own_select on public.order_status_history;
create policy own_select on public.order_status_history for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.client_id = (select auth.uid())));
drop policy if exists own_select on public.quotes;
create policy own_select on public.quotes for select to authenticated using (client_id = (select auth.uid()));
drop policy if exists own_select on public.quote_items;
create policy own_select on public.quote_items for select to authenticated
  using (exists (select 1 from public.quotes q where q.id = quote_id and q.client_id = (select auth.uid())));
drop policy if exists own_select on public.invoices;
create policy own_select on public.invoices for select to authenticated using (client_id = (select auth.uid()));
drop policy if exists own_select on public.payments;
create policy own_select on public.payments for select to authenticated using (client_id = (select auth.uid()));
drop policy if exists own_select on public.receipts;
create policy own_select on public.receipts for select to authenticated using (client_id = (select auth.uid()));
drop policy if exists own_select on public.deliveries;
create policy own_select on public.deliveries for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.client_id = (select auth.uid())));

-- Notifications : lire et marquer « lu » (le déclencheur interdit toute autre modification).
drop policy if exists own_select on public.notifications;
create policy own_select on public.notifications for select to authenticated
  using (audience = 'user' and user_id = (select auth.uid()));
drop policy if exists own_update on public.notifications;
create policy own_update on public.notifications for update to authenticated
  using (audience = 'user' and user_id = (select auth.uid())) with check (audience = 'user' and user_id = (select auth.uid()));

drop policy if exists own_delete on public.notifications;
create policy own_delete on public.notifications for delete to authenticated
  using (audience = 'user' and user_id = (select auth.uid()));

-- Studio créatif : le client gère ses brouillons ; envoi = passage au statut « submitted ».
drop policy if exists own_select on public.creative_projects;
create policy own_select on public.creative_projects for select to authenticated using (client_id = (select auth.uid()));
drop policy if exists own_insert on public.creative_projects;
create policy own_insert on public.creative_projects for insert to authenticated
  with check (client_id = (select auth.uid()) and status = 'draft');
drop policy if exists own_update on public.creative_projects;
create policy own_update on public.creative_projects for update to authenticated
  using (client_id = (select auth.uid()) and status = 'draft') with check (client_id = (select auth.uid()));
drop policy if exists own_delete on public.creative_projects;
create policy own_delete on public.creative_projects for delete to authenticated
  using (client_id = (select auth.uid()) and status = 'draft');

-- ---------------------------------------------------------------------
-- 6. STORAGE : buckets et politiques
--   public-media    (public)  : images du catalogue, réalisations, partenaires.
--                               Dossier = module (services/, products/, achievements/, settings/).
--   creative-assets (privé)   : images importées dans le Studio. Dossier = {user_id}/…
--   documents       (privé)   : PDF factures/reçus. Dossier = {client_id}/… ou « guests/ » ;
--                               dossier « expenses/ » = justificatifs de dépenses (personnel).
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('public-media',    'public-media',    true,  3145728, array['image/png','image/jpeg','image/webp']),
  ('creative-assets', 'creative-assets', false, 5242880, array['image/png','image/jpeg','image/webp']),
  ('documents',       'documents',       false, 5242880, array['application/pdf','image/png','image/jpeg','image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- public-media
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

-- creative-assets
drop policy if exists ai_creative_own on storage.objects;
create policy ai_creative_own on storage.objects for all to authenticated
  using (bucket_id = 'creative-assets' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'creative-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists ai_creative_staff on storage.objects;
create policy ai_creative_staff on storage.objects for select to authenticated
  using (bucket_id = 'creative-assets' and (select public.staff_can('creative', 'read')));

-- documents
drop policy if exists ai_documents_own on storage.objects;
create policy ai_documents_own on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists ai_documents_staff_read on storage.objects;
create policy ai_documents_staff_read on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (select public.staff_can(case when split_part(name, '/', 1) = 'expenses' then 'expenses' else 'invoices' end, 'read')));
drop policy if exists ai_documents_staff_insert on storage.objects;
create policy ai_documents_staff_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (select public.staff_can(case when split_part(name, '/', 1) = 'expenses' then 'expenses' else 'invoices' end, 'write')));
drop policy if exists ai_documents_staff_update on storage.objects;
create policy ai_documents_staff_update on storage.objects for update to authenticated
  using (bucket_id = 'documents' and (select public.staff_can(case when split_part(name, '/', 1) = 'expenses' then 'expenses' else 'invoices' end, 'write')))
  with check (bucket_id = 'documents' and (select public.staff_can(case when split_part(name, '/', 1) = 'expenses' then 'expenses' else 'invoices' end, 'write')));
drop policy if exists ai_documents_staff_delete on storage.objects;
create policy ai_documents_staff_delete on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and (select public.staff_can(case when split_part(name, '/', 1) = 'expenses' then 'expenses' else 'invoices' end, 'delete')));
