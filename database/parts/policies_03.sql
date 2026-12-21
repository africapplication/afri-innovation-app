-- AFRIC INNOVATION — sécurité, partie 3/3. À exécuter après la partie 2. Peut être relancée sans risque.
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
