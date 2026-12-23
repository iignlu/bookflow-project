#!/usr/bin/env bash
# Tests supabase/schema.sql on a throwaway Postgres, which is removed at the end.
#
#   npm run test:db
#
# Needs the PostgreSQL server binaries (initdb, pg_ctl) and psql.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
bin="$(command -v initdb >/dev/null && dirname "$(command -v initdb)" || ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)"
[ -n "$bin" ] || { echo "PostgreSQL server binaries not found (initdb)." >&2; exit 1; }

work="$(mktemp -d /tmp/bookflow-db.XXXXXX)"
# Postgres refuses to run as root.
as_pg() { "$@"; }
if [ "$(id -u)" = 0 ]; then
  chown postgres "$work"
  as_pg() { runuser -u postgres -- "$@"; }
fi
cd "$work"
cleanup() {
  as_pg "$bin/pg_ctl" -D "$work/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

as_pg "$bin/initdb" -D "$work/data" -U postgres -A trust >/dev/null 2>&1
as_pg "$bin/pg_ctl" -D "$work/data" -w -l "$work/log" \
  -o "-k $work -c listen_addresses='' -c wal_level=logical -c fsync=off" start >/dev/null

sql() { psql -X -q -v ON_ERROR_STOP=1 -h "$work" -U postgres "$@"; }
export PGOPTIONS='-c client_min_messages=warning'

echo "== New project"
sql -c 'CREATE DATABASE fresh'
sql -d fresh < "$here/supabase_stub.sql"
sql -d fresh < "$here/../schema.sql"
sql -d fresh < "$here/../schema.sql" # running it again must work
sql -d fresh < "$here/rls_test.sql"

echo "== Two people book the same slot at the same moment"
sql -d fresh <<'SQL'
INSERT INTO auth.users VALUES
  ('00000000-0000-0000-0000-000000000001', 'one@race.test', '{}'),
  ('00000000-0000-0000-0000-000000000002', 'two@race.test', '{}');
INSERT INTO public.time_slots (id, date, time)
  VALUES ('00000000-0000-0000-0000-00000000000a', '2032-01-01', '09:00 AM');
SQL
book() {
  sql -d fresh <<SQL
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000$1"}', TRUE) \g /dev/null
INSERT INTO public.appointments (user_id, time_slot_id)
  VALUES ('00000000-0000-0000-0000-00000000000$1', '00000000-0000-0000-0000-00000000000a');
SELECT pg_sleep(1) \g /dev/null
COMMIT;
SQL
}
book 1 2>"$work/race1" & first=$!
book 2 2>"$work/race2" & second=$!
won=0
wait $first && won=$((won + 1)) || true
wait $second && won=$((won + 1)) || true
grep -hq 'no longer available' "$work/race1" "$work/race2" || { cat "$work"/race*; exit 1; }
[ "$won" = 1 ] || { echo "FAIL: $won bookings succeeded" >&2; exit 1; }
echo "ok - exactly one booking succeeds"

echo "== Upgrade of a project that has the older schema"
sql -c 'CREATE DATABASE legacy'
sed '/^CREATE ROLE/d' "$here/supabase_stub.sql" | sql -d legacy
sql -d legacy < "$here/legacy_schema.sql"
sql -d legacy < "$here/legacy_data.sql"
sql -d legacy < "$here/../schema.sql"
sql -d legacy < "$here/legacy_check.sql"
echo "ok - data kept, bucket private, old policies and grants gone"
sql -d legacy < "$here/rls_test.sql" | grep -c '^ok' | sed 's/$/ security tests pass after the upgrade/'

echo "All database tests passed."
