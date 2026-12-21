# NOTIFICATIONS PUSH (Firebase) — MISE EN ROUTE

Projet Firebase : `afric-innovation-d1140`. Applications Android : client `com.africinnovation.app`, admin `com.africinnovation.admin`.
Le fichier `firebase/google-services.json` (les deux applications) est copié automatiquement dans chaque projet Android par `android:sync`.

## 1. Base de données (Supabase > SQL Editor)
Exécuter `database/v26_notifications.sql` (si ce n'est pas déjà fait) puis `database/v27_push_tokens.sql`.

## 2. Clé du serveur (Firebase > Paramètres du projet > Comptes de service)
Générer une nouvelle clé privée (fichier .json). Ne jamais la mettre dans le projet ni la partager : elle va uniquement dans les secrets Supabase.

## 3. Fonction serveur `send-push`
Avec la CLI Supabase (Cloud Shell) :
    npx supabase login
    npx supabase link --project-ref <référence-du-projet>
    npx supabase secrets set PUSH_WEBHOOK_SECRET=<un-mot-de-passe-long-au-choix>
    npx supabase secrets set FIREBASE_SERVICE_ACCOUNT="$(cat chemin/vers/la-cle.json)"
    npx supabase functions deploy send-push --no-verify-jwt
(Sans CLI : Supabase > Edge Functions > créer `send-push`, coller `supabase/functions/send-push/index.ts`, désactiver « Verify JWT », puis ajouter les deux secrets dans Edge Functions > Secrets.)

## 4. Déclencheur (Supabase > Database > Webhooks > Create)
- Table : `public.notifications` — événement : Insert
- Type : Supabase Edge Functions — fonction : `send-push` — méthode POST
- En-tête HTTP à ajouter : `x-webhook-secret` = le même mot de passe que `PUSH_WEBHOOK_SECRET`

## 5. APK
Client (racine du projet) : `npm install`, `npm run android:init` (1re fois), `npm run android:sync`, puis Android Studio > générer l'APK.
Admin : `cd android-admin`, `npm install`, `npm run android:init` (1re fois), `npm run android:sync`, puis `npx cap open android`.
Ne jamais construire un APK sans `google-services.json` dans `android/app/` : l'application planterait à l'activation du push.

## 6. Utilisation
Se connecter dans l'APK, ouvrir Notifications > roue dentée > Alertes sur l'appareil > Activer. Le téléphone s'enregistre ; chaque nouvelle notification est ensuite envoyée même application fermée. Les catégories désactivées dans les réglages sont respectées. Se déconnecter retire le téléphone du compte.

## Vérifier
Passer une commande de test (ou changer un statut) : le client reçoit l'alerte sur le téléphone. Journaux : Supabase > Edge Functions > send-push > Logs. Réponse « no device » = aucun téléphone enregistré pour ce compte.

## 7. iPhone / iOS
1. Dans Apple Developer > Identifiers, activer **Push Notifications** sur les deux Bundle IDs : `com.africinnovation.app` et `com.africinnovation.admin`.
2. Créer une clé APNs (.p8), puis la téléverser dans Firebase > Paramètres du projet > Cloud Messaging avec le Key ID et l'Apple Team ID.
3. Ajouter les deux applications iOS dans Firebase, chacune avec son Bundle ID exact, et télécharger le fichier `GoogleService-Info.plist` de chacune.
4. Convertir chaque plist en Base64 sans retour à la ligne (`base64 -i GoogleService-Info.plist | tr -d '\\n'`) et enregistrer dans GitHub Actions > Secrets :
   - `IOS_CLIENT_GOOGLE_SERVICE_INFO_PLIST_BASE64`
   - `IOS_ADMIN_GOOGLE_SERVICE_INFO_PLIST_BASE64`
5. Les profils App Store doivent inclure l'entitlement `aps-environment`. Le workflow `.github/workflows/ios.yml` prépare l'entitlement production, injecte le plist Firebase dans l'app archivée, puis exporte l'IPA.
6. Lancer le workflow iOS avec `client`, puis `admin`. Tester les deux apps sur iPhone via TestFlight, permission acceptée, en premier plan, arrière-plan et application fermée.

La fonction `send-push` envoie le même événement FCM aux appareils Android et iOS ; le payload APNs demande une alerte sonore standard.

## Limites
- Non testé de bout en bout ici (pas de téléphone, ni de compte Firebase/Supabase accessibles) : à essayer sur un vrai appareil Android.
- Navigateur/PWA : pas de push serveur (l'alerte ne marche que tant que la page est ouverte) ; seul l'APK reçoit les push.
- iOS préparé dans le workflow ; activation APNs/Firebase, secrets Apple et tests sur iPhone restent indispensables.
