# AFRIC INNOVATION V12 — Rapport LOT A / LOT B

## Périmètre réalisé

- Travail effectué sur une copie extraite de l'archive V11.
- Consolidation CSS conservatrice du Client : les 3 feuilles chargées par `client/index.html` sont concaténées dans leur ordre d'origine dans `client/assets/css/app-consolidated.css`.
- Consolidation CSS conservatrice de l'Admin : les 17 feuilles chargées par `admin/index.html` sont concaténées dans leur ordre d'origine dans `admin/assets/css/admin-consolidated.css`.
- Les deux pages HTML ne chargent désormais qu'une feuille CSS chacune.
- Toutes les feuilles CSS sources sont conservées ; aucune règle, déclaration ou sélecteur n'est purgé ou dédupliqué.
- Les modules JavaScript Client et Admin restent séparés et inchangés.
- Aucun fichier Supabase, aucune politique RLS, aucune migration SQL, aucun document PDF, ni configuration Android n'a été modifié.

## Contrôles exécutés

- Références locales `href` / `src` des deux pages : aucune référence manquante.
- Références CSS : une par application.
- Équilibrage des accolades des deux feuilles consolidées : OK.
- Ordre des feuilles sources : conservé et documenté dans les commentaires du bundle.
- Sources CSS originales : conservées pour retour arrière.

## Tests non validés dans cet environnement

- `npm test` ne démarre pas : le paquet `esbuild` n'est pas installé. La tentative d'installation via `npm ci --ignore-scripts --no-audit --no-fund` a dépassé le délai disponible.
- Les deux tests Playwright Admin (`tests/admin-produits.py` et `tests/admin-listes.py`) ne démarrent pas : le navigateur Chromium attendu par Playwright n'est pas installé à l'emplacement configuré.
- Par conséquent, aucune validation visuelle navigateur, aucun test fonctionnel complet, aucune validation de connexion Supabase ni test Android ne sont revendiqués.

## Décision

Cette étape est une consolidation CSS réversible, pas une optimisation/minification finale. Les fichiers sources sont volontairement conservés. Le JavaScript n'est pas regroupé tant que les dépendances de build et les tests ne sont pas opérationnels.

## Reproduction

Depuis la racine du projet :

```bash
python3 tools/build-css-consolidated.py
```

Le script concatène uniquement les feuilles CSS définies, dans leur ordre V11, sans purge ni déduplication.
