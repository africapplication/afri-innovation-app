#!/bin/sh
# Tests du LOT 1 sur un PostgreSQL LOCAL jetable. Usage : PGHOST=... PGUSER=postgres sh tests/run_v30_tests.sh
set -e
cd "$(dirname "$0")/.."
DB=afric_v30
dropdb --if-exists $DB; createdb $DB
run() { PGOPTIONS='-c client_min_messages=warning' psql -d $DB -q -v ON_ERROR_STOP=1 -f "$1" >/dev/null; }
for f in tests/sql/stubs.sql database/schema.sql database/policies.sql database/seed.sql database/etape6.sql database/etape9_v6.sql database/etape9_v7.sql database/v10_publications.sql database/v10_6_*.sql database/v10_7_*.sql database/v10_8_*.sql database/v10_9_admin_commercial.sql database/v10_9_3_*.sql database/v1_lot*.sql database/v25_*.sql database/v26_*.sql database/v28_*.sql; do run "$f" || { echo "Échec : $f"; exit 1; }; done
psql -d $DB -q -v ON_ERROR_STOP=1 -f tests/sql/tests_v30.sql
echo "Tous les tests du LOT 1 sont passés."
