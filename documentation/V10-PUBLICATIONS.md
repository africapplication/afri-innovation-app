# V10 — Publications professionnelles

- Gestion des publications : création, modification, suppression, plusieurs photos, titres, descriptions et catégories.
- Programmation date/heure, brouillons, publication immédiate et dépublication.
- Mise à la une, recherche, filtres, prévisualisation et partage par lien.
- Galerie publique filtrable avec partage mobile.

## Installation
1. Remplacer les dossiers de l'application par ceux de ce paquet.
2. Exécuter `database/v10_publications.sql` une seule fois dans Supabase SQL Editor.
3. Conserver le bucket `public-media` et les politiques RLS/Storage de V9.
4. Déployer les dossiers `client/` et `admin/`.
5. Accorder les droits nécessaires sur le module `achievements`.

## Programmation
Les publications programmées ont `published=true` et une valeur future dans `scheduled_at`. La galerie ne les montre qu'à la date prévue. Le contrôle est fait à la lecture du site public, sans tâche cron. L'heure locale saisie est convertie en UTC.

## Limites
La programmation concerne la vitrine AFRIC INNOVATION, pas la publication automatique sur Facebook/Instagram. Aucune clé service_role n'est ajoutée.
