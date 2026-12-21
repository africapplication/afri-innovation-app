-- AFRIC INNOVATION — sécurité, partie 1/3. Exécuter après TOUTES les parties du schéma. Peut être relancée sans risque.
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
