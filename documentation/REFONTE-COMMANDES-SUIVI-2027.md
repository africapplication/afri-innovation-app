# Refonte Commandes & Suivi — 2027

- Nouvelle présentation mobile des commandes client, dans la palette existante AFRIC INNOVATION (bleu nuit, or, ivoire).
- Recherche par référence et filtres Toutes / En cours / Livrées / Annulées avec compteurs.
- Cartes avec référence, total, date, état et progression.
- Détail avec étapes de suivi, historique, articles, récapitulatif financier, paiements et informations de livraison.
- Actualisation temps réel via les événements Supabase déjà utilisés par l'application.
- Impression du récapitulatif depuis le détail.
- Aucun changement du schéma Supabase et aucun script SQL à exécuter.

## Notes techniques
Le client charge désormais ses modules ES depuis `client/js/main.js` afin que la page Commandes puisse être mise à jour sans dépendre d'un bundle JavaScript généré séparément. Le service worker a été versionné et les modules client sont pré-mis en cache.
