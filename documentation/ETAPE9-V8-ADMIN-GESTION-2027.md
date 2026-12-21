# Étape 9 — V8 : Centre de gestion 2027

## Périmètre
- Modernisation de l'écran de gestion des services, réalisations, produits, commandes et livraisons.
- Ajout d'une recherche instantanée côté interface sur les 50 enregistrements chargés.
- Présentation des enregistrements sous forme de cartes adaptatives, avec statut visuel et actions existantes.
- Mise en page mobile-first et adaptation en deux colonnes sur écran plus large.

## Préservation
- Aucun changement de schéma Supabase.
- Aucun script SQL exécuté ou ajouté à une procédure d'installation.
- Les fonctions existantes de création, modification, activation, changement de statut et facturation restent branchées sur les actions déjà présentes.
- La recherche filtre localement les enregistrements récupérés ; elle ne modifie aucune donnée.

## Vérifications
- `node --check admin/js/pages/module.js` : OK.
- `node --check admin/js/modules.js` : OK.
- `node --check admin/js/actions.js` : OK.
- Le test navigateur Playwright n'a pas pu démarrer : Chromium n'est pas installé dans l'environnement de vérification.
