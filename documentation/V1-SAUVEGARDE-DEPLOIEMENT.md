# V1 : sauvegarde et déploiement

## Scripts SQL de la V1 (SQL Editor, dans cet ordre)
`v1_lot2_journal.sql`, `v1_lot4_notifications.sql`, `v1_lot5_rubriques.sql`, puis `v1_lot7_securite.sql` en dernier. Si vous relancez un ancien script, relancez ceux-ci ensuite. Faites une sauvegarde avant.

## Sauvegarde automatique (ordinateur avec les outils PostgreSQL)
1. `pg_dump` doit être de version égale ou supérieure à celle de votre base.
2. Copiez la chaîne de connexion depuis Supabase (bouton « Connect », mode Session).
3. Ajoutez avec `crontab -e` (chaque jour à 20 h) :
   `0 20 * * * SUPABASE_DB_URL='…' sh /chemin/tools/sauvegarde.sh`
   L’ordinateur doit être allumé à cette heure. Sous Windows, lancez le script avec le Planificateur de tâches (Git Bash).
4. Copiez régulièrement les fichiers hors de l’ordinateur. Ils contiennent les données des clients.
5. Les images et PDF du Storage ne sont PAS inclus : téléchargez-les à part.
6. Vérifiez dans Supabase les sauvegardes incluses dans votre offre.

Restauration : essayez d’abord sur un projet de test avec `pg_restore --no-owner -d "URL_DE_TEST" fichier.dump`.

## Hébergement en ligne
1. Publiez `client/` et `admin/` comme deux sites statiques HTTPS (Netlify, Cloudflare Pages…).
2. Vérifiez `js/env.js` des deux dossiers (URL et clé publique uniquement, jamais la clé `service_role`) et `PUBLIC_SITE_URL` dans l’administration.
3. Supabase > Authentication > URL Configuration : ajoutez les deux adresses.

## APK Android (Capacitor 7, application client)
Prévoir Node.js et Android Studio.
1. `npm install`
2. `npm run android:init` (la première fois seulement)
3. `npm run android:sync`
4. `npx cap open android`, puis Build > Generate Signed App Bundle / APK.
Conservez la clé de signature et son mot de passe en lieu sûr : sans eux, pas de mise à jour.

## Tests
- SQL (PostgreSQL local jetable, jamais Supabase) : `PGHOST=localhost PGUSER=postgres sh tests/run_db_tests.sh`
- Application client (Playwright) : `python3 tests/test.py`
