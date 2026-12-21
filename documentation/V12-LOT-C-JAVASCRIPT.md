# V12 — LOT C : JavaScript

## Résultat de l'audit

- Client et Admin disposent de points d'entrée ES modules indépendants (`client/js/main.js` et `admin/js/main.js`).
- Le Client possède déjà un script esbuild, mais l'HTML charge encore `js/main.js` : le bundle `client/assets/app.js` présent dans l'archive n'est donc pas activé par `client/index.html`.
- L'Admin n'avait pas de commande de compilation dédiée.
- Les deux applications importent leur copie locale de Supabase ; elles ne doivent pas partager un runtime déployé.
- Les imports dynamiques sont utilisés pour différer certaines pages et fonctionnalités. La compilation mono-fichier les conserve sous forme de chargements différés internes au bundle.

## Changements du LOT C

1. `tools/build-js.mjs` accepte maintenant `--admin` et compile l'application demandée séparément.
2. `npm run build:client` construit `client/assets/app.js`.
3. `npm run build:admin` construit `admin/assets/app.js`.
4. `npm run build:apps` exécute les deux compilations.
5. `npm run check:js` vérifie les imports locaux sans dépendance externe.

## Précaution de déploiement

Les fichiers HTML et service workers continuent volontairement de charger les modules sources. Les bundles générés ne sont pas encore activés dans les HTML : l'installation de dépendances et les tests navigateur ne sont pas disponibles dans cet environnement. Cette décision évite de publier un bundle Admin non construit ou un cache service worker incomplet. Après installation des dépendances, exécuter `npm ci`, `npm run check:js`, `npm run build:apps`, puis les tests fonctionnels et visuels avant de basculer les HTML et les listes CORE des service workers.

Aucune règle Supabase, donnée, migration, facture, devis, reçu ou fonction métier n'a été modifiée dans ce lot.
