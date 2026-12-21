-- =====================================================================
-- AFRIC INNOVATION — database/verify.sql
-- Contrôles à lancer dans le SQL Editor après les 3 scripts. Chaque requête
-- doit renvoyer 0 ligne (sauf la dernière, qui doit en renvoyer 15).
-- =====================================================================

-- 1. Tables sans RLS (attendu : aucune ligne)
select tablename from pg_tables where schemaname = 'public' and not rowsecurity;

-- 2. Fonctions du schéma public exécutables par un visiteur non connecté, hors fonctions de lecture
--    des droits (attendu : aucune ligne)
select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
  and p.proname not in ('staff_role','is_staff','staff_can','current_user_role');

-- 3. Fonctions sensibles accessibles depuis l'API (attendu : aucune ligne)
select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in ('bootstrap_super_admin','next_doc_number','notify_user','notify_staff')
  and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'));

-- 4. Le visiteur ne peut lire aucune table privée (attendu : aucune ligne)
select table_name from information_schema.role_table_grants
where grantee = 'anon' and table_schema = 'public' and privilege_type <> 'SELECT';

-- 5. Colonne de coût absente du catalogue public (attendu : aucune ligne)
select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'products' and column_name ilike '%purchase%';

-- 6. Services officiels chargés (attendu : 15 lignes)
select name from public.services order by sort_order;
