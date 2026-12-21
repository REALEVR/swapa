#!/usr/bin/env bash
# Runs the migration and the rule checks on a fresh database.
# Needs a Postgres server you can create databases on; set PGHOST/PGPORT/PGUSER as usual.
set -euo pipefail
export PGOPTIONS="--client-min-messages=warning"
cd "$(dirname "$0")/.."
DB=swapa_rules_test
psql -q -v ON_ERROR_STOP=1 -d postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null
psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/tests/supabase_stub.sql >/dev/null
for f in supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -d $DB -f "$f" >/dev/null; done
psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/tests/rules_test.sql >/dev/null
echo "All database rule checks passed ($(grep -cE '^select tests\.' supabase/tests/rules_test.sql) checks)."
psql -q -d postgres -c "drop database $DB" >/dev/null
