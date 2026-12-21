# NOTIFICATIONS — DIAGNOSTIC ET CORRECTIFS (v34-notifs)

## À faire pour activer les corrections
1. Supabase > SQL Editor : exécuter `database/v26_notifications.sql` (une fois ; relançable).
2. APK Android : `npm install` puis `npx cap sync android` (nouveau plugin `@capacitor/local-notifications`), puis reconstruire l'APK.
3. Dans l'application : Notifications > roue dentée > « Alertes sur l'appareil » > Activer.

## Corrigé
- Cloche du client : pastille de non-lus sur toutes les pages (même règle que le profil et la liste, préférences de catégories comprises).
- Alertes en direct hors de la page Notifications : message à l'écran si l'app est ouverte, alerte de l'appareil si elle est en arrière-plan.
- Demande d'autorisation : bouton « Activer » dans les réglages (client et admin), sans popup automatique.
- Android (APK) : alertes locales via Capacitor LocalNotifications ; navigateur/PWA : via le service worker. Toucher l'alerte ouvre le bon écran.
- Service workers : gestionnaires `push` et `notificationclick` ajoutés (prêts pour un vrai push serveur).
- Liens : `#/studio` (inexistant côté client) remplacé par `#/orders` ; tout lien inconnu retombe sur l'écran par défaut de la catégorie.
- Suppression côté client : politique `own_delete` ajoutée à `policies.sql` (et `parts/policies_03.sql`).
- Nouveaux événements : livraison en cours / incident, paiement refusé, stock faible (équipe), réalisation à la une ou promotion publiée (tous les clients).
- Liste : bouton « Afficher plus » (60 par 60) ; fonction `purge_old_notifications(jours)` pour nettoyer les notifications lues.

## Limites connues
- Pas encore de vrai push serveur : l'appareil n'est prévenu que tant que l'application tourne (même en arrière-plan) ; app fermée ou téléphone en économie d'énergie = pas d'alerte. Il faut pour cela Firebase Cloud Messaging : projet Firebase, `google-services.json`, plugin `@capacitor/push-notifications`, table des jetons d'appareils et fonction serveur (Edge Function) qui envoie au moment de l'insertion dans `notifications`. Ne pas appeler `PushNotifications.register()` sans `google-services.json` (plantage de l'app).
- Préférences de catégories : toujours stockées sur l'appareil (non synchronisées entre appareils).
- Publication programmée dans le futur : aucune notification n'est envoyée à la date prévue.
- Non testé ici : exécution réelle du SQL sur Supabase et alertes sur un vrai téléphone Android.
