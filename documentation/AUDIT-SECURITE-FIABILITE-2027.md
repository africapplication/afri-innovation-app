# AFRIC INNOVATION — LOT Sécurité & fiabilité 2027

## Périmètre de cette livraison

Audit statique du projet fourni dans `AFRIC-INNOVATION-V3-LOT-NOTIFICATIONS-2027.zip`. Cette livraison ne modifie pas le schéma Supabase, les données, les rôles, les politiques RLS ni les clés de configuration.

## Contrôles observés

- Les deux applications utilisent une clé Supabase `sb_publishable_…` et l'URL du projet. Aucune clé `service_role` ou clé `sb_secret_…` n'a été trouvée dans les sources inspectées. La clé publishable est destinée à être présente côté client ; la sécurité dépend des politiques RLS.
- `database/policies.sql` révoque les droits généraux initiaux et définit des politiques séparées pour les données publiques, le personnel et les données propres au client.
- Les commandes, lignes de commande, devis, factures, paiements et reçus sont en lecture limitée au propriétaire côté client ; les écritures sont prévues via des fonctions SQL dédiées.
- Les notifications client sont limitées aux lignes dont `audience = 'user'` et `user_id = auth.uid()`.
- Les documents et médias privés disposent de règles de stockage séparées ; les images publiques sont dans `public-media`.
- L'accès administrateur passe par `current_user_role()` et `my_permissions()` ; un compte client est refusé par la garde de l'application.

## Points à vérifier dans le tableau de bord Supabase avant publication

1. Confirmer que RLS est activé sur toutes les tables contenant des données personnelles, commandes, paiements, documents et données administratives.
2. Comparer les politiques réellement déployées avec `database/policies.sql` et les migrations déjà appliquées. Le contenu local ne prouve pas l'état distant.
3. Vérifier que les fonctions `SECURITY DEFINER` utilisent un `search_path` fixé et que leurs droits `EXECUTE` sont limités aux rôles attendus.
4. Vérifier les politiques du bucket `documents` avec deux comptes clients distincts : chaque client ne doit jamais pouvoir lire les fichiers de l'autre.
5. Vérifier les rôles d'un administrateur et d'un employé avec permissions réduites ; tester aussi un compte client sur les écrans et les RPC d'administration.
6. Activer et contrôler les protections d'authentification disponibles dans le projet Supabase : confirmation e-mail, limites de tentatives et politique de mot de passe.
7. Faire une sauvegarde Supabase vérifiée avant toute future migration ou modification de politique.

## Tests et limites

- Archive source ouverte et inventaire des fichiers effectué.
- Recherche statique des clés secrètes effectuée : aucune clé `service_role` / `sb_secret_` trouvée dans les sources inspectées.
- La suite automatisée `python3 tests/test.py` n'a pas pu démarrer : le paquet de développement `esbuild` est absent de cet environnement (`ERR_MODULE_NOT_FOUND`).
- Aucun test de connexion au projet Supabase distant, aucune tentative d'accès avec des comptes réels et aucun test Android n'ont été effectués.

## Règle de sécurité de cette livraison

Aucun SQL n'a été exécuté ou ajouté comme migration à lancer. Ne pas exécuter les fichiers SQL du projet « pour tester ». Les vérifications distantes doivent être faites en lecture seule et toute correction RLS devra être préparée séparément, expliquée et approuvée avant application.
