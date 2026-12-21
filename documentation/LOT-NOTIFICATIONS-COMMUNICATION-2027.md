# LOT NOTIFICATIONS & COMMUNICATION 2027

## Améliorations
- Notifications système côté client et administration lorsque l'autorisation du navigateur a déjà été accordée.
- Aucune demande automatique de permission : l'application ne déclenche pas de popup intrusive.
- Les notifications temps réel existantes continuent d'alimenter les centres de notifications.
- Vibration légère sur appareil compatible lors d'une nouvelle notification.
- Lien de notification ouvert au clic lorsque le navigateur le permet.
- Version des caches Service Worker incrémentée pour forcer la mise à jour des ressources.

## Déploiement et vérifications indispensables
- Aucun SQL n'a été exécuté ou ajouté à appliquer.
- Aucune table, politique RLS ou donnée n'a été supprimée ou modifiée.
- Les événements automatiques de nouvelle commande, paiement et devis dépendent toujours des insertions réalisées par les flux métier et des politiques Supabase existantes.
- Les notifications système nécessitent HTTPS (ou localhost) et une autorisation accordée par l'utilisateur.
- Vérifier les politiques RLS de `notifications`, les abonnements Realtime et les insertions réelles avec un compte client et un compte administrateur avant publication.
