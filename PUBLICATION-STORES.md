# Publication Google Play et App Store (via GitHub Actions)

Deux applications : **client** (`com.africinnovation.app`) et **admin** (`com.africinnovation.admin`).
Les dossiers natifs `android/` et `ios/` sont générés à chaque compilation par Capacitor (rien à versionner).

## 1. Mettre le projet sur GitHub
Créez un dépôt **privé**, puis depuis le dossier du projet : `git init`, `git add .`, `git commit -m "V1.0.0"`, `git remote add origin <url>`, `git push -u origin main`.
Ne mettez JAMAIS de clés (keystore, .p8, .p12) dans le dépôt : elles vont dans *Settings > Secrets and variables > Actions*.
Remarque : `firebase/google-services.json` est déjà dans le projet (nécessaire aux notifications Android).

## 2. Android / Google Play
Prérequis : compte **Google Play Console** (25 USD, une fois), application créée pour chaque identifiant ci-dessus.
1. Créer la clé de signature (une seule fois, à sauvegarder précieusement) :
   `keytool -genkeypair -v -keystore afric.jks -alias afric -keyalg RSA -keysize 2048 -validity 10000`
2. Secrets GitHub : `ANDROID_KEYSTORE_BASE64` (`base64 -w0 afric.jks`), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
3. Actions > **Android** > Run workflow : produit `afric-client.aab` et `afric-admin.aab` (onglet Artifacts).
4. Première publication : à faire à la main dans Play Console (envoyer le .aab, fiche, captures, politique de confidentialité, questionnaire « Sécurité des données »). Activez *Play App Signing*.
5. Publication automatique ensuite : secret `PLAY_SERVICE_ACCOUNT_JSON` (compte de service Google Cloud autorisé dans Play Console), puis cochez « publish » : envoi en piste interne, en brouillon.


## 2 bis. Suppression de compte client (obligatoire avant App Store)
1. Dans Supabase > SQL Editor, exécuter `database/v29_suppression_compte_client.sql` avec le rôle `postgres`.
2. Dans l’application client, ouvrir Profil > Supprimer mon compte et confirmer.
3. Vérifier avec un compte client de test que la session est fermée et que le profil disparaît.
4. Vérifier qu’un compte du personnel est refusé depuis l’espace client et que les commandes/factures historiques restent présentes sans référence personnelle.
5. Ne jamais exécuter ce test sur un compte réel de production.

La fonction SQL supprime le compte Auth du client. Les données dépendantes configurées en cascade suivent leur règle existante ; les références facultatives bloquantes vers `profiles` sont dissociées afin de préserver les documents commerciaux. Si une référence obligatoire bloque l’opération, la transaction échoue sans suppression partielle et la contrainte doit être auditée avant publication.

## 3. iPhone / App Store
Prérequis : compte **Apple Developer Program** (99 USD/an). Compilation sur le Mac cloud de GitHub (facturé plus cher sur dépôt privé).
1. App Store Connect : créer les deux apps avec les identifiants ci-dessus.
2. Certificats Apple : un certificat **Apple Distribution** (.p12) et, par app, un profil **App Store** (.mobileprovision) pour son identifiant.
3. Secrets GitHub : `IOS_CERTIFICATE_P12_BASE64`, `IOS_CERTIFICATE_PASSWORD`, `IOS_CLIENT_PROFILE_BASE64`, `IOS_ADMIN_PROFILE_BASE64`, `APPLE_TEAM_ID`, `APPSTORE_API_KEY_ID`, `APPSTORE_API_ISSUER_ID`, `APPSTORE_API_KEY_P8` (clé API App Store Connect, rôle App Manager).
4. Actions > **iOS** > Run workflow (choisir client ou admin) : envoie le build sur **TestFlight**. Ensuite, dans App Store Connect : fiche, captures, confidentialité, puis « Soumettre à la revue ».
5. Notifications push iPhone :
   - Dans Apple Developer > Identifiers, activer **Push Notifications** pour `com.africinnovation.app` et `com.africinnovation.admin`.
   - Créer une clé **APNs** (.p8) dans Apple Developer. Dans Firebase > Project settings > Cloud Messaging, ajouter la clé APNs, son Key ID et le Team ID.
   - Dans Firebase, enregistrer une application iOS pour chacun des deux Bundle IDs et télécharger les deux fichiers `GoogleService-Info.plist`.
   - Ajouter les secrets GitHub Actions (Base64 sans retour à la ligne) : `IOS_CLIENT_GOOGLE_SERVICE_INFO_PLIST_BASE64` et `IOS_ADMIN_GOOGLE_SERVICE_INFO_PLIST_BASE64`. Chaque fichier doit correspondre exactement au Bundle ID choisi.
   - Les profils App Store client/admin doivent autoriser la capacité Push (entitlement `aps-environment`). Le workflow iOS ajoute cet entitlement de production et intègre le plist Firebase au bundle.
   - Exécuter le workflow iOS séparément avec `app=client`, puis `app=admin`. Installer les builds TestFlight sur de vrais iPhone, accepter la permission, puis tester une notification reçue application en arrière-plan et fermée.
   - La clé APNs `.p8` reste dans Firebase/Apple : ne pas la placer dans GitHub ou l'archive. Les deux secrets plist sont des configurations publiques d'application Firebase, mais doivent tout de même être conservés dans les secrets du dépôt.

## À savoir
- Ces workflows n'ont **pas pu être exécutés ici** : premier essai probable avec de petits ajustements (noms de secrets, version de Xcode).
- Apple refuse les apps qui ne sont qu'un site emballé : l'app doit offrir une vraie valeur (boutique, commandes, suivi : c'est le cas) ; prévoir un compte de démonstration pour les relecteurs, y compris pour l'admin, et la suppression de compte dans l'app client (obligatoire Apple).
- Délais : Google Play 1 à 7 jours (les nouveaux comptes personnels exigent un test fermé de 12 testeurs pendant 14 jours) ; Apple 1 à 3 jours.
