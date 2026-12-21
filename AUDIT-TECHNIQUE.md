# AFRIC INNOVATION — Audit technique préliminaire 2027

## Périmètre
Audit statique de l'archive de la version 1.
Aucune modification du schéma Supabase, aucune exécution SQL et aucune suppression de données.

## Résultats vérifiables
- Archive source valide (test ZIP sans erreur), 260 entrées.
- Fichiers JavaScript applicatifs hors vendor contrôlés avec `node --check` : 86.
- Erreurs de syntaxe JavaScript détectées : 0.
- Le projet contient un harnais de test navigateur (`tests/test.py`) et un stub Supabase.

## Blocage des tests fonctionnels
L'exécution de `python3 tests/test.py` s'arrête avant le lancement du navigateur : `ERR_MODULE_NOT_FOUND: Cannot find package 'esbuild'`.
La dépendance est déclarée dans `package.json` (`esbuild ^0.25.0`) mais elle n'est pas installée dans l'environnement d'audit. Aucun résultat de test navigateur, de parcours utilisateur ou de connexion Supabase ne peut donc être revendiqué.

## Vérifications restantes avant publication
1. Installer les dépendances avec la version de Node compatible, puis relancer `npm test`.
2. Tester chaque route client et les parcours admin dans un navigateur et sur Android.
3. Tester les commandes, paiements, factures, publications et médias avec un projet Supabase de test.
4. Vérifier les politiques RLS en environnement de test, sans appliquer de migration non validée.
5. Compiler et installer séparément les APK client et admin, puis vérifier défilement, retour Android, notifications et mode hors ligne.

## Recommandation
Ne pas considérer cette archive comme validée pour la production tant que les tests fonctionnels, Supabase et Android ne sont pas terminés.
