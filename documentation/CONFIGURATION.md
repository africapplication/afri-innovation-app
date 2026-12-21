# Configuration de Supabase (étape 4)

À faire **une seule fois**, dans l'ordre. Tout se fait depuis un navigateur (téléphone possible).

## 1. Créer le projet
1. https://supabase.com → **New project** (nom : `afric-innovation`, région la plus proche, mot de passe de base de données **long et unique** — conservez-le dans un gestionnaire, il ne va jamais dans l'application).
2. Attendez la fin de l'initialisation.

## 2. Exécuter les scripts SQL (ordre obligatoire)
Menu **SQL Editor** → *New query* → collez, puis **Run**. Sur téléphone, utilisez les **petites parties** du dossier `database/parts/` (≈ 9 Ko chacune), **dans cet ordre exact** :
1. `schema_01.sql` … `schema_11.sql` (tables, fonctions, déclencheurs)
2. `policies_01.sql` … `policies_03.sql` (sécurité RLS, droits, stockage)
3. `seed.sql` (permissions, informations officielles, 15 services)

Si une partie échoue, corrigez/relancez **cette partie seulement** : chaque partie est idempotente. Les fichiers entiers `schema.sql` et `policies.sql` contiennent exactement les mêmes instructions pour un ordinateur.

Puis collez `database/verify.sql` : les 5 premières requêtes doivent renvoyer **0 ligne**, la dernière **15 lignes**. Après toute nouvelle table, relancez la partie de `policies` correspondante (ou `policies.sql`).

## 3. Authentification
**Authentication → Providers → Email** : activé. Recommandé : *Confirm email* activé.
**Authentication → URL Configuration** : *Site URL* = adresse publique du client ; ajoutez en *Redirect URLs* celle du client **et** de l'administration (nécessaire à la réinitialisation du mot de passe).
**Authentication → Rate Limits** : laissez les limites par défaut (protection contre les abus).

## 4. Clés (copier dans l'application à l'étape 5)
**Project Settings → API** :
- `Project URL` et clé `anon` / *publishable* → **seules** valeurs autorisées dans le code des applications.
- La clé `service_role` / *secret* ne doit **jamais** apparaître dans un fichier de l'application, un dépôt GitHub, une capture ou un message.

## 5. Créer le premier super administrateur (sans mot de passe dans le code)
1. Créez votre compte : **Authentication → Users → Add user** (e-mail + mot de passe de votre choix, *Auto Confirm User* coché).
2. Dans **SQL Editor**, exécutez en remplaçant l'e-mail :
   ```sql
   select public.bootstrap_super_admin('votre-email@exemple.com');
   ```
   Cette commande refuse de fonctionner dès qu'un super administrateur existe : elle ne sert qu'une fois.
3. Ensuite, les autres membres du personnel créent leur compte normalement dans l'application, puis le super administrateur leur donne un rôle (module « Équipe et employés » de l'administration, bouton « Ajouter un employé » ; voir EMPLOYES-NOTES.md).

## 6. Stockage (créé automatiquement par `policies.sql`)
| Bucket | Accès | Contenu | Limite |
|---|---|---|---|
| `public-media` | lecture publique | images services, produits, réalisations, partenaires, album d'accueil | 3 Mo, png/jpeg/webp |
| `creative-assets` | privé (propriétaire + personnel) | images importées dans le Studio | 5 Mo, png/jpeg/webp |
| `documents` | privé | PDF factures/reçus (`{client_id}/…`, `guests/…`), justificatifs (`expenses/…`) | 5 Mo |

Convention de dossiers de `public-media` : `services/`, `products/`, `achievements/`, `settings/` (partenaires : `settings/partners/…`). Le dossier doit porter le nom du module : c'est ce qui décide qui peut téléverser.

## 7. Paramètres à renseigner depuis l'administration (étape 5/6)
- `delivery_fee` : frais de livraison (0 tant que non fixé).
- `payment_methods` : espèces est toujours actif ; ajoutez les autres modes réellement acceptés. **Aucun service de paiement externe n'est connecté** : les modes ajoutés sont des modes *manuels* validés par le personnel.
- `hero_photos`, `tile_images` : images de l'accueil.

## 8. Connexion des applications (étape 5)
- Les deux applications lisent `js/env.js` : **Project URL** (`https://xxxx.supabase.co`, sans `/rest/v1/`) et clé **publishable/anon**. Aucun autre secret.
- **Authentication → URL Configuration** : *Site URL* = adresse publique du client ; *Redirect URLs* = adresses du client **et** de l'administration (ex. `https://mon-site.exemple/client/**` et `https://mon-site.exemple/admin/**`). Sans cela, les liens de confirmation et de réinitialisation ne fonctionnent pas.
- Pour **tester sans e-mail** : Authentication → Providers → Email → désactiver *Confirm email* (à réactiver avant l'ouverture au public).
- Le client enregistre le nom et le téléphone saisis à l'inscription ; le profil est créé automatiquement par la base.
- L'administration vérifie le rôle côté base (`current_user_role`, `my_permissions`) : un compte client est refusé, un employé ne voit que les modules autorisés.
- La bibliothèque `supabase-js` est chargée depuis jsDelivr (version fixée 2.58.0). Pour l'application Android (étape 9), elle sera copiée dans le projet afin de fonctionner hors ligne.
