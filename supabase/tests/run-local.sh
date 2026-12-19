#!/usr/bin/env bash
# Runs every migration, the seed and the SQL tests against a disposable PostgreSQL database.
# Usage: PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/run-local.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB="${TEST_DB:-melodix_test}"
psql -q -v ON_ERROR_STOP=1 -d postgres -c "drop database if exists $DB" -c "create database $DB"
run() { psql -q -X -v ON_ERROR_STOP=1 -d "$DB" -f "$1" >/dev/null && echo "ok  $1"; }
run tests/supabase-stub.sql
for f in migrations/*.sql; do run "$f"; done
run seed.sql
for f in tests/*_test.sql tests/*_smoke.sql; do [ -e "$f" ] && run "$f"; done
echo "All SQL tests passed"
