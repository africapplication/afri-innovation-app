-- AFRIC INNOVATION — sécurité, partie 2/3. À exécuter après la partie 1. Peut être relancée sans risque.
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
