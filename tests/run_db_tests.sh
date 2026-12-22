#!/bin/sh
# Usage : PGHOST=... PGUSER=postgres sh tests/run_db_tests.sh   (PostgreSQL LOCAL, base recréée à chaque fois)
set -e
cd "$(dirname "$0")/.."
DB=afric_test
dropdb --if-exists $DB; createdb $DB
run() { PGOPTIONS='-c client_min_messages=warning' psql -d $DB -q -v ON_ERROR_STOP=1 -f "$1" >/dev/null; }
for f in tests/sql/stubs.sql database/schema.sql database/policies.sql database/seed.sql database/etape6.sql database/etape9_v6.sql database/etape9_v7.sql database/v10_publications.sql database/v10_6_*.sql database/v10_7_*.sql database/v10_8_*.sql database/v10_9_admin_commercial.sql database/v10_9_3_*.sql database/v1_lot*.sql database/v28_*.sql database/v26_notifications.sql database/v30_circuit_boutique.sql; do run "$f" || { echo "Échec : $f"; exit 1; }; done
psql -d $DB -q -v ON_ERROR_STOP=1 -f tests/sql/tests.sql
echo "Tous les tests SQL sont passés."
