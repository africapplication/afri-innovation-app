# Prépublication Android et iOS — AFRIC INNOVATION

## Ce qui est présent dans l'archive
- Deux applications web distinctes : client et administration.
- Configuration Capacitor client (`com.africinnovation.app`) et administration (`com.africinnovation.admin`).
- Workflows GitHub Actions de compilation Android et iOS.
- Configuration Firebase Android et icônes PWA. Le workflow iOS prépare l'intégration Firebase/APNs à partir de secrets séparés pour le client et l'administration.
- Scripts de construction JavaScript/CSS et tests automatisés du projet.

## Corrections ajoutées dans cette livraison
- `.gitignore` pour ne pas versionner les dépendances, projets natifs générés, certificats, clés de signature et fichiers `.env`.
- `tools/store-preflight.py` : contrôle local en lecture seule de la structure nécessaire à la préparation des stores.
- `npm run store:check` : raccourci pour exécuter ce contrôle.
- Modèle de politique de confidentialité à compléter avant publication.

## Blocages / tâches externes non réalisables depuis l'archive seule
1. **Suppression du compte iOS :** le profil client contient actuellement un lien e-mail « Supprimer mon compte ». Il faut un parcours de suppression initié dans l'application et un traitement serveur sécurisé qui supprime/anonymise réellement les données associées. Ne pas confondre suppression de session et suppression du compte.
2. **Confidentialité :** compléter le modèle selon les données réellement collectées, publier une URL HTTPS accessible sans connexion et renseigner les formulaires de confidentialité des deux stores.
3. **iOS :** fournir l'équipe Apple, certificat de distribution, profils de provisioning autorisant Push pour les deux Bundle IDs, clé App Store Connect, clé APNs dans Firebase et les deux `GoogleService-Info.plist` via les secrets GitHub documentés.
4. **Android :** fournir un keystore durable, les secrets GitHub et l'accès Play Console. Ne jamais régénérer/perdre la clé de signature de production.
5. **Fiches stores :** fournir les captures d'écran aux tailles demandées, icônes natives, descriptions, catégories, coordonnées de support, URL de confidentialité et compte de démonstration pour la revue.
6. **Validation :** exécuter les tests, compiler les paquets signés et tester sur appareils physiques. Les workflows ne garantissent pas l'acceptation par Google ou Apple.

## Nettoyage des fichiers
Aucun fichier JavaScript, CSS, SQL, image ou historique n'a été supprimé automatiquement : les sources et migrations sont interconnectées, et une suppression basée uniquement sur le nom ou l'absence d'import direct pourrait casser des écrans, des migrations ou la construction. Les répertoires natifs Android/iOS générés et `node_modules` sont ignorés par Git et ne sont pas nécessaires dans l'archive source. Les notes historiques et tests sont conservés comme références et outils de validation.

## Contrôles locaux
Depuis la racine du projet :
```bash
npm ci
npm run build
npm test
npm run store:check
```
Le contrôle `store:check` est statique. Il ne remplace ni les tests de parcours, ni la compilation signée, ni la revue des politiques Supabase/RLS.

## Compléments V1.0.4
- `tools/native-preflight.py` vérifie les deux Bundle IDs Capacitor, les deux applications Android déclarées dans Firebase et les dépendances Capacitor Push.
- Les workflows Android contrôlent la présence des secrets de signature avant de signer.
- Le workflow iOS vérifie que le profil de provisioning correspond au Bundle ID et autorise `aps-environment=production`.
- Ces contrôles ne remplacent pas les compilations et essais sur appareils réels.
