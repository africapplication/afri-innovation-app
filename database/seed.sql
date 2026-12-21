-- =====================================================================
-- AFRIC INNOVATION — database/seed.sql  (à exécuter APRÈS policies.sql)
-- Données de départ : UNIQUEMENT les informations officielles fournies.
-- Aucun produit, prix, client, commande ou compte administrateur n'est inventé.
-- Idempotent : ne remplace jamais ce que l'administration a déjà modifié.
-- =====================================================================

-- 1. Matrice des permissions (modifiable ensuite dans la table role_permissions)
do $$
declare v_modules text[] := array[
  'dashboard','reports','orders','quotes','invoices','receipts','payments','deliveries','clients',
  'services','products','costs','stock','achievements','promotions','suppliers','purchases','expenses',
  'users','admins','notifications','settings','creative'];
begin
  -- Super administrateur : tout.
  insert into public.role_permissions (role, module, can_read, can_write, can_delete)
  select 'super_admin', m, true, true, true from unnest(v_modules) m
  on conflict (role, module) do nothing;
  -- Administrateur : tout, sauf gestion des administrateurs (lecture seule) ; pas de suppression d'utilisateurs.
  insert into public.role_permissions (role, module, can_read, can_write, can_delete)
  select 'admin', m, true, m <> 'admins', m not in ('admins','users') from unnest(v_modules) m
  on conflict (role, module) do nothing;
end $$;

-- Employé : accès limité au travail quotidien (pas de coûts, achats, dépenses, rapports, équipe, paramètres).
insert into public.role_permissions (role, module, can_read, can_write, can_delete) values
  ('employee', 'dashboard',     true, false, false),
  ('employee', 'orders',        true, true,  false),
  ('employee', 'quotes',        true, true,  false),
  ('employee', 'clients',       true, false, false),
  ('employee', 'services',      true, false, false),
  ('employee', 'products',      true, false, false),
  ('employee', 'stock',         true, true,  false),
  ('employee', 'achievements',  true, false, false),
  ('employee', 'deliveries',    true, true,  false),
  ('employee', 'payments',      true, true,  false),
  ('employee', 'receipts',      true, false, false),
  ('employee', 'invoices',      true, false, false),
  ('employee', 'creative',      true, true,  false),
  ('employee', 'notifications', true, false, false)
on conflict (role, module) do nothing;

-- 2. Paramètres de l'entreprise (informations officielles uniquement)
insert into public.settings (key, value, is_public) values
  ('company', jsonb_build_object(
      'name', 'AFRIC INNOVATION',
      'slogan', 'Votre partenaire pour tous vos besoins informatiques et de communication !',
      'phones', jsonb_build_array('90 74 51 58', '88 80 00 05'),
      'whatsapp', 'https://wa.me/22790745158',
      'email', 'africinnovation@yahoo.com',
      'address', 'Quartier Dar Es Salam, Ancien Pavé, Niamey, Niger',
      'rccm', 'NE-NIM-01-2023-A10-03889',
      'nif', '70869/P',
      'activities', jsonb_build_array('Infographie', 'Impression', 'Gadgets publicitaires', 'Commerce général')), true),
  ('currency', to_jsonb('FCFA'::text), true),
  -- Frais de livraison : 0 tant que l'administration n'a pas fixé le tarif.
  ('delivery_fee', jsonb_build_object('amount', 0), true),
  -- Espèces toujours accepté ; l'administration ajoute les autres modes (ex. mobile money) elle-même.
  ('payment_methods', jsonb_build_array(jsonb_build_object('id', 'cash', 'label', 'Espèces', 'enabled', true)), true),
  ('hero_photos', '[]'::jsonb, true),
  ('tile_images', '{}'::jsonb, true)
on conflict (key) do nothing;

-- 3. Catégories de services = les 4 activités officielles
insert into public.categories (kind, name, slug, sort_order) values
  ('service', 'Infographie',           'infographie',           1),
  ('service', 'Impression',            'impression',            2),
  ('service', 'Gadgets publicitaires', 'gadgets-publicitaires', 3),
  ('service', 'Commerce général',      'commerce-general',      4)
on conflict (kind, slug) do nothing;

-- 4. Services officiels (sans prix : « sur devis » tant que l'administration n'a pas fixé un tarif)
insert into public.services (category_id, name, slug, sort_order)
select (select id from public.categories where kind = 'service' and slug = v.cat), v.name, v.slug, v.ord
from (values
  ('infographie',           'Création graphique et infographie',            'creation-graphique-infographie', 1),
  ('impression',            'Impression de documents',                      'impression-documents',           2),
  ('impression',            'Photocopie',                                   'photocopie',                     3),
  ('impression',            'Saisie de documents',                          'saisie-documents',               4),
  ('impression',            'Scannage',                                     'scannage',                       5),
  ('impression',            'Reproduction',                                 'reproduction',                   6),
  ('impression',            'Sérigraphie',                                  'serigraphie',                    7),
  ('gadgets-publicitaires', 'Impression sur T-shirts',                      'impression-tshirts',             8),
  ('gadgets-publicitaires', 'Personnalisation de mugs, bols et porte-clés', 'personnalisation-mugs-bols-porte-cles', 9),
  ('impression',            'Cartes de visite',                             'cartes-de-visite',               10),
  ('impression',            'Affiches publicitaires',                       'affiches-publicitaires',         11),
  ('impression',            'Bâches et vinyles',                            'baches-vinyles',                 12),
  ('commerce-general',      'Fournitures scolaires',                        'fournitures-scolaires',          13),
  ('gadgets-publicitaires', 'Gadgets publicitaires',                        'gadgets-publicitaires',          14),
  ('commerce-general',      'Autres prestations personnalisées',            'autres-prestations',             15)
) as v(cat, name, slug, ord)
on conflict (slug) do nothing;
