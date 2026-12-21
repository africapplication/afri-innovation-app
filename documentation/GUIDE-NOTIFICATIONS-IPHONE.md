# Notifications iPhone avec Firebase — guide pas à pas (AFRIC INNOVATION)

Deux applications séparées, deux Bundle IDs, un seul projet Firebase (`afric-innovation-d1140`) :
- Client : `com.africinnovation.app`
- Administration : `com.africinnovation.admin`
Son : standard du téléphone (`sound: default` côté serveur, `sound` dans `presentationOptions` côté application).

## Ce que le code fait déjà (V1.0.4 + cette mise à jour)
- `send-push` envoie le message FCM avec un bloc `apns` (priorité 10, son par défaut) : rien à changer côté Supabase.
- **Nouveau** `tools/ios-firebase-messaging.py` (appelé par `ios.yml`) : ajoute Firebase Messaging au projet iOS, initialise Firebase et renvoie le jeton **FCM** (pas APNs) à l'application. Sans cela, l'iPhone s'enregistrait avec un jeton APNs que Firebase refuse, puis `send-push` le supprimait.
- **Nouveau** `plugins.PushNotifications.presentationOptions` dans les deux `capacitor.config.json` : alerte + son standard + pastille même application ouverte.
- Correctif du chemin des scripts dans `ios.yml` pour l'application admin.

## À faire par vous (une seule fois)
### 1. Compte Apple Developer
1. Developer > Certificates, Identifiers & Profiles > Identifiers : créer les deux App IDs ci-dessus et cocher **Push Notifications** sur chacun.
2. Keys > « + » : créer une clé avec **Apple Push Notifications service (APNs)**, télécharger le `.p8` (une seule fois !), noter le **Key ID**. Noter aussi l'**Team ID**.
3. Créer un certificat « Apple Distribution » (.p12) et deux profils **App Store** (un par Bundle ID, avec Push).

### 2. Firebase
1. Console Firebase > Paramètres du projet > Général > « Ajouter une application » > iOS, deux fois, avec les Bundle IDs exacts. Télécharger les deux `GoogleService-Info.plist` (ne pas les mélanger).
2. Paramètres du projet > **Cloud Messaging** > Configuration de l'application iOS : téléverser la clé `.p8` + Key ID + Team ID (pour chacune des deux applications iOS).

### 3. Secrets GitHub (Settings > Secrets and variables > Actions)
`base64 -i GoogleService-Info.plist | tr -d '\n'` puis coller :
- `IOS_CLIENT_GOOGLE_SERVICE_INFO_PLIST_BASE64`, `IOS_ADMIN_GOOGLE_SERVICE_INFO_PLIST_BASE64`
- `IOS_CERTIFICATE_P12_BASE64`, `IOS_CERTIFICATE_PASSWORD`
- `IOS_CLIENT_PROFILE_BASE64`, `IOS_ADMIN_PROFILE_BASE64`
- `APPLE_TEAM_ID`, `APPSTORE_API_KEY_ID`, `APPSTORE_API_ISSUER_ID`, `APPSTORE_API_KEY_P8`

### 4. Compiler et tester
1. GitHub > Actions > iOS > Run workflow > `client`, puis `admin`.
2. Installer via TestFlight sur un vrai iPhone (le simulateur ne reçoit pas de push APNs réel).
3. Ouvrir l'app, se connecter, Notifications > roue dentée > Alertes sur l'appareil > Activer > accepter la demande iOS.
4. Vérifier dans Supabase (table `device_tokens`) qu'une ligne existe pour l'iPhone. Un jeton FCM est long (~160 caractères avec « : » au milieu) ; un jeton de 64 caractères hexadécimaux est un jeton APNs = le correctif n'est pas appliqué.
5. Générer une notification (changer le statut d'une commande) : tester application ouverte, en arrière-plan, puis fermée.

## Dépannage
- Journaux : Supabase > Edge Functions > send-push > Logs. `no device` = aucun jeton enregistré pour ce compte/cette app.
- Pas d'alerte, journal `FCM 401/403` : clé APNs absente ou mauvais Team ID/Key ID dans Firebase.
- `Le profil doit autoriser les notifications Push` : activer Push sur l'App ID puis régénérer le profil.
- Pas de son : vérifier Mode silencieux / Concentration de l'iPhone ; le son est celui du téléphone.
- `pod install` échoue sur la version minimale : dans `ios-firebase-messaging.py`, remplacer `pod 'FirebaseMessaging'` par `pod 'FirebaseMessaging', '~> 11.0'` et la plateforme par 14.0.

## Limites
Cette mise à jour n'a pas pu être compilée ici (pas de macOS, ni de comptes Apple/Firebase). Le script a été testé sur un faux projet Capacitor 7 ; le premier build GitHub Actions est le vrai test.

## Sans compte Apple pour l'instant : ce qui est possible
- **Faisable maintenant (gratuit)** : étapes Supabase (SQL v26/v27, fonction `send-push`, webhook), ajout des deux applications iOS dans Firebase et téléchargement des deux `GoogleService-Info.plist`, compilation Android, et le workflow **« iOS vérification (sans compte Apple) »** qui prouve que les deux apps iPhone compilent.
- **Impossible sans compte Apple Developer (99 USD/an)** : clé APNs `.p8`, certificat, profils, IPA signé, TestFlight, et donc réception réelle d'une notification sur iPhone.
