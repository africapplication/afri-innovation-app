# CORRECTIFS — AFRIC INNOVATION V1.0.0 (4 points)

Aucune modification de la base, aucun SQL exécuté, aucune publication GitHub ni mise en production.
Couleurs, design et fonctions Supabase inchangés. Les `index.html` chargent toujours `js/main.js`.
Prérequis des tests : `npm install` (esbuild), Python + Playwright (Chromium).

## Point 1 — Menu latéral admin
- **Cause** : `initDrawer` (admin/js/components/drawer.js) n'était appelé nulle part ; seule la feuille « Plus » était branchée.
- **Fichiers** : `admin/js/components/shell.js` (bouton `#menuBtn`, premier élément de l'en-tête), `admin/js/main.js` (appel de `initDrawer([menuBtn])`),
  `admin/js/back.js` (le retour se place après le menu ; tiroir pris en compte pour le geste de retour et le bouton retour Android),
  `admin/js/ui.js` (icône `chevd` manquante : le chevron des sections s'affichait comme une grille).
  La feuille « Plus » n'est pas modifiée. Fond : `aside.dr` transparent sur `.scrim` flou 16 px (CSS déjà présent dans lot5-menu.css).
- **Preuve** : `python3 tests/admin-menu.py` → 14 contrôles OK (bouton à gauche, ouverture, fond flou, fermeture par appui dans le vide / fond / Échap / croix, navigation, « Plus » intact).
- **Doublon avec « Plus » : gênant.** Le tiroir liste tous les modules et reprend guide, mode nuit et déconnexion, comme « Plus ».
  Proposition (NON appliquée) : supprimer `drawer.js` (et son entrée dans admin/sw.js) et garder « Plus » seule.

## Point 2 — Bundles
- **Cause** : `client/assets/app.js` et `admin/assets/app.js` n'avaient pas été reconstruits depuis les derniers lots.
- **Action** : aucune édition à la main ; `npm run build:apps` (outil `tools/build-js.mjs`, esbuild) a régénéré les deux fichiers.
- **Preuve** : `npm run build:apps` → `client/assets/app.js` 302 Ko, `admin/assets/app.js` 360 Ko (contient menu-icons et le tiroir) ;
  `node tools/check-js-graph.mjs` → « OK — 95 modules JavaScript analysés, aucun import local manquant ».
- **Sur votre poste** (après modification de js/) : `npm install` puis `npm run build:apps` puis `node tools/check-js-graph.mjs`.

## Point 3 — Tests périmés
- **Cause** : `admin-produits.py` visait `#pe-form`, alors que « Nouveau produit » s'ouvre dans `dialog.sheet > form#dlgform` (`#pe-form` reste la page « Modifier »). `test.py` plantait en ERR_MODULE_NOT_FOUND sans esbuild.
- **Fichiers** : `tests/admin-produits.py` (réécrit), `tests/admin-supabase-stub.js` (insert/select/single, variantes, mouvements de stock),
  `tests/test.py` (vérification d'esbuild avec message clair + contrôle de `#/notification`), `package.json` (`test:admin` inclut admin-menu.py et notifications.py).
- **Preuve** : `python3 tests/admin-produits.py` → 24 OK (ouverture du formulaire, enregistrement, photo compressée et rattachée, échec d'envoi, sans photo, publier/dépublier, variantes, Modifier, diagnostic) ;
  `python3 tests/test.py` → « Pages OK » ; sans `node_modules` → code retour 1 et message « esbuild n'est pas installé… lancez : npm install ».
  `python3 tests/admin-listes.py` → 23 OK, `ERREURS: []`.

## Point 4 — « Invalid Date »
- **Cause** : la page client testait `if (!n)`. Une réponse `{}` (objet sans champs) est « vraie » : la page affichait « Nouveau » et « Invalid Date ».
  Reproduit avec le vrai client Supabase et une réponse simulée `200 {}` ; sans identifiant valide, une requête inutile partait aussi.
- **Fichiers** : `client/js/pages/notification.js` (identifiant UUID requis, notification validée, état vide « Notification introuvable » + bouton « Retour aux notifications » → `#/notifications`),
  `client/js/notif-kit.js` et `admin/js/notif-kit.js` (`UUID`, `validNotif`, bloc date masqué si la date est absente ou invalide).
- **Côté admin** : `#/notification` n'existe pas (repli sur le tableau de bord, sans erreur) ; le détail ne s'ouvre que depuis une ligne de la liste. `admin/js/pages/notifications.js` est inchangé.
- **Preuve** : `python3 tests/notifications.py` → 11 OK (6 scénarios client dont `{}`, `[]`, 400, 406, adresse mal formée ; notification valide ; admin).

## Caches
`admin/sw.js` : afric-admin-v33 → **v34** ; `client/sw.js` : afric-v37 → **v38**. Vider le cache / réinstaller la PWA pour voir les changements.

## Suite
L'ajout des employés est réalisé : voir EMPLOYES-NOTES.md.

## V29 — Menu latéral admin supprimé
Tiroir retiré (bouton, drawer.js, initDrawer, cache du service worker afric-admin-v36) ; la feuille « Plus » est le seul menu. back.js : le bouton retour passe en tête de l'en-tête. tests/admin-menu.py réécrit. Bundle admin reconstruit.
