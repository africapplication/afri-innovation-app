# AFRIC INNOVATION — Application client (étape 2)
Lancer en local : `cd client && python3 -m http.server 8080`, puis ouvrir http://localhost:8080 (les modules ES exigent un serveur, pas un double-clic).
- `js/config.js` : informations officielles et liste des services.
- `js/router.js` : routes `#/nom` chargées à la demande depuis `js/pages/`.
- `js/components/` : en-tête, menu fixe, états vides.
- `assets/css/tokens.css` : palette et thèmes clair/sombre.
Étape 5 : les pages « à connecter » liront Supabase. Étape 3 : dossier `/admin`.

## Images des boutons de l'accueil
Copiez vos images dans `client/assets/img/tiles/`, puis renseignez `TILE_IMAGES` dans `client/js/config.js` (ex. `services: 'assets/img/tiles/services.jpg'`). Sans image, l'icône s'affiche.

## Album photo de l'accueil
Copiez vos photos dans `client/assets/img/album/`, puis listez-les dans `HERO_PHOTOS` (`client/js/config.js`). Elles défilent toutes les 5 secondes sur la grande carte ; on peut aussi balayer ou toucher les points. Sans photo, la carte bleu nuit reste affichée.

## Menu latéral
Bouton en haut à gauche : Profil, Paramètres, Contact, Partenaires, À propos et bascule mode nuit / mode clair. Les partenaires se renseignent dans `PARTNERS` (`client/js/config.js`).

# Administration (étape 3)
Lancer : `cd admin && python3 -m http.server 8081` puis http://localhost:8081.
- Interface d'application : menu fixe du bas (Tableau, Commandes, Clients, Produits, Plus), feuille « Plus » avec les autres modules et le mode nuit / clair, recherche globale (bouton ou Ctrl K).
- `js/config.js` : liste des modules et indicateurs. `js/pages/module.js` : page générique de chaque module.
- **Sécurité : aucune authentification avant l'étape 5. Ne publiez pas /admin tant que la connexion administrateur et les règles RLS ne sont pas en place.**

# Base de données (étape 4)
Dossier `database/` : `schema.sql` → `policies.sql` → `seed.sql` (puis `verify.sql`). Mode d'emploi : `documentation/CONFIGURATION.md` ; description complète : `documentation/DATABASE.md`.


# Connexion à Supabase (étape 5)
- Client : inscription, connexion, mot de passe oublié/réinitialisation, profil modifiable, déconnexion ; services, boutique, réalisations, partenaires, notifications (temps réel) et paramètres lus depuis la base. Hors ligne : la liste officielle des services reste affichée.
- Administration : connexion réservée au personnel (rôle vérifié par la base), menu filtré selon les droits, tableau de bord réel (`admin_dashboard`), 19 modules en **lecture**, recherche globale (`admin_search`), déconnexion.
- Création / modification (commandes, devis, paiements, stock, documents…) : étape 6.
- Clé et URL : `client/js/env.js` et `admin/js/env.js` (clé publique uniquement).


## Version 10.5 — Boutique e-commerce
Voir `V10.5-BOUTIQUE-COMMERCE.md` pour les fiches produits, les quantités, les personnalisations simples et le parcours de commande.

## Version 10.9 — Administration commerciale avancée
Voir `V10.9-ADMINISTRATION-COMMERCIALE.md`. La version ajoute la gestion des photos depuis la Médiathèque, l'affichage des photos de services sur le site client, la publication complète des produits avec stock initial, les variantes, les rapports d'encaissement et une navigation mobile améliorée. Migration Supabase : `database/v10_9_admin_commercial.sql`.
