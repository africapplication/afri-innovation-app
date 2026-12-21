# AJOUT DES EMPLOYÉS — V28

## Ce qui change
Le module « Administrateurs » devient **« Équipe et employés »** (menu Plus / tiroir, route `#/admins` inchangée).
- Liste de l'équipe avec **nom, e-mail, téléphone, rôle et statut** (avant : un rôle seul, sans nom), recherche, filtres par rôle.
- **Ajouter un employé** : saisir son e-mail et choisir Employé ou Administrateur.
- Par membre : **Changer le rôle**, **Activer / désactiver** (coupe l'accès immédiatement), **Retirer de l'équipe** (le compte et les commandes sont conservés, la personne redevient cliente).
- Réservé au **super administrateur** (les autres rôles voient la liste en lecture seule). La base revérifie chaque droit ; on ne peut pas modifier son propre compte, et le dernier super administrateur reste protégé.

## Fonctionnement (aucun mot de passe créé par l'application)
1. L'employé crée son compte normalement (application client, même e-mail).
2. Le super administrateur l'ajoute par e-mail dans « Équipe et employés ».
3. L'employé se connecte à l'administration : il ne voit que les modules autorisés à son rôle (matrice `role_permissions`, voir database/seed.sql : commandes, devis, stock, livraisons, paiements en écriture ; le reste en lecture ; pas de coûts, achats, dépenses, rapports, équipe, paramètres).

## À faire pour mettre en service
1. Supabase > SQL Editor : exécuter **database/v28_employes.sql** (idempotent, aucune donnée modifiée).
2. Publier les fichiers `admin/` (bundle `admin/assets/app.js` déjà reconstruit ; service worker afric-admin-v35). Vider le cache / réinstaller la PWA admin.
3. Build Android admin : `npm run build:apps` puis `npm run android:sync`.

## Fichiers
database/v28_employes.sql (vue `staff_members`, fonctions `set_staff_role`, `set_staff_active`, `remove_staff`) · admin/js/modules.js · admin/js/actions.js · admin/js/pages/module.js (libellés des filtres) · admin/js/config.js · admin/js/components/shell.js · admin/js/pages/products.js (libellé) · admin/sw.js · admin/assets/app.js (reconstruit) · tests/sql/tests.sql · tests/run_db_tests.sh · tests/admin-equipe.py · package.json.

## Preuves
- `sh tests/run_db_tests.sh` : tous les tests SQL passent (employé et client refusés, ajout par e-mail, rôle, désactivation, retrait, protections).
- `python3 tests/admin-equipe.py` : 18 contrôles OK ; `npm test` : tous verts ; `node tools/check-js-graph.mjs` : OK.

## Limite connue
Le compte de l'employé doit exister avant l'ajout. Créer le compte directement depuis l'administration (e-mail + mot de passe provisoire) demanderait une fonction Supabase Edge avec la clé « service role » : non faite ici, à valider avant.
