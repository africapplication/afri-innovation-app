# LOT PERFORMANCE ANDROID 2027 — V11

## Modifications
- Lectures Supabase déjà mises en cache servies immédiatement (stale-while-revalidate), puis actualisées en arrière-plan.
- Cache des réponses toujours isolé par utilisateur côté administration.
- Préchargement hors ligne différé jusqu'à une période d'inactivité du navigateur.
- Préchargement massif suspendu sur les connexions `slow-2g`/`2g` et lorsque l'économiseur de données est activé.
- Nombre d'images distantes préchargées réduit à 60 au maximum par cycle.
- Service worker d'administration mis à jour : fichiers locaux servis immédiatement et actualisés en arrière-plan.
- Conservation du chargement différé des images et du décodage asynchrone existants.
- Versions des caches service worker incrémentées pour appliquer les changements.

## Sécurité et périmètre
- Aucune modification du schéma Supabase, des données, des règles RLS, des rôles, des paiements ou de la logique métier.
- Les caches de données d'administration restent séparés par identifiant utilisateur.
- Les écritures ne sont pas mises en cache par le service worker.
- Sur une première ouverture sans cache, une connexion reste nécessaire pour obtenir les données distantes.

## Vérifications nécessaires
- Exécuter `npm test` et `npm run build`.
- Tester sur Android avec réseau normal, 3G/2G simulé et mode avion.
- Vérifier qu'après une modification, le cache se rafraîchit et que les données affichées sont à jour.
- Vérifier les parcours sensibles (connexion, commandes, paiements, factures et stockage des images).
