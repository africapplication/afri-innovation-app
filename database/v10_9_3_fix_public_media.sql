-- AFRIC INNOVATION V10.9.3 — rend le bucket des photos lisible par l'application client.
-- À exécuter une seule fois dans Supabase > SQL Editor. Sans danger si déjà appliqué.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('public-media', 'public-media', true, 3145728, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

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

-- Le catalogue doit rester lisible publiquement (produits actifs).
grant select on public.products to anon;
