#!/usr/bin/env bash
# Local Supabase-compatible stack for environments where `supabase start`
# cannot pull the supabase/postgres image. Uses a host PostgreSQL 16 plus the
# GoTrue and PostgREST containers, behind a small gateway on :54321.
#
#   scripts/local-stack.sh up      start everything, apply migrations and seed
#   scripts/local-stack.sh reset   drop and recreate the database, then `up`
#   scripts/local-stack.sh down    stop containers and gateway
#
# Where Docker can pull every image, prefer `npx supabase start`.
set -euo pipefail
cd "$(dirname "$0")/.."

DB=markets_monitor
SECRET="local-dev-jwt-secret-with-at-least-32-characters"
GOTRUE_IMAGE=supabase/gotrue:v2.197.0
POSTGREST_IMAGE=postgrest/postgrest:v16.5
psql_admin() { su postgres -c "psql -v ON_ERROR_STOP=1 -q $*"; }

down() {
  docker rm -f mm-gotrue mm-postgrest >/dev/null 2>&1 || true
  pkill -f scripts/local-stack/gateway.mjs 2>/dev/null || true
}

up() {
  pg_ctlcluster 16 main start 2>/dev/null || true
  until su postgres -c "pg_isready -q"; do sleep 0.5; done
  psql_admin "-c \"alter role postgres password 'postgres'\""
  su postgres -c "psql -tAc \"select 1 from pg_database where datname='$DB'\"" | grep -q 1 ||
    su postgres -c "createdb $DB"
  psql_admin "-d $DB -f $PWD/scripts/local-stack/bootstrap.sql"

  down
  docker run -d --name mm-gotrue --network host \
    -e GOTRUE_API_HOST=127.0.0.1 -e GOTRUE_API_PORT=9999 -e API_EXTERNAL_URL=http://127.0.0.1:54321/auth/v1 \
    -e GOTRUE_DB_DRIVER=postgres \
    -e GOTRUE_DB_DATABASE_URL="postgres://supabase_auth_admin:postgres@127.0.0.1:5432/$DB?sslmode=disable" \
    -e GOTRUE_SITE_URL=http://127.0.0.1:3000 -e GOTRUE_URI_ALLOW_LIST="http://127.0.0.1:3000/**,http://localhost:3000/**" \
    -e GOTRUE_JWT_SECRET="$SECRET" -e GOTRUE_JWT_EXP=3600 -e GOTRUE_JWT_AUD=authenticated \
    -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated -e GOTRUE_JWT_ADMIN_ROLES=service_role \
    -e GOTRUE_DISABLE_SIGNUP=false -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_MAILER_AUTOCONFIRM=true \
    -e GOTRUE_PASSWORD_MIN_LENGTH=8 -e GOTRUE_RATE_LIMIT_EMAIL_SENT=1000 \
    "$GOTRUE_IMAGE" >/dev/null
  until curl -sf http://127.0.0.1:9999/health >/dev/null; do sleep 0.5; done

  psql_admin "-d $DB -c \"create table if not exists public._migrations (name text primary key)\""
  for f in supabase/migrations/*.sql; do
    [ -e "$f" ] || continue
    name=$(basename "$f")
    if ! su postgres -c "psql -d $DB -tAc \"select 1 from public._migrations where name='$name'\"" | grep -q 1; then
      psql_admin "-d $DB -f $PWD/$f"
      psql_admin "-d $DB -c \"insert into public._migrations values ('$name')\""
    fi
  done
  psql_admin "-d $DB -c \"revoke all on public._migrations from anon, authenticated\""
  [ -f supabase/seed.sql ] && psql_admin "-d $DB -f $PWD/supabase/seed.sql"

  docker run -d --name mm-postgrest --network host \
    -e PGRST_DB_URI="postgres://authenticator:postgres@127.0.0.1:5432/$DB" \
    -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET="$SECRET" \
    -e PGRST_SERVER_HOST=127.0.0.1 -e PGRST_SERVER_PORT=3001 \
    "$POSTGREST_IMAGE" >/dev/null
  until curl -sf http://127.0.0.1:3001/ >/dev/null; do sleep 0.5; done

  nohup node scripts/local-stack/gateway.mjs >/dev/null 2>&1 &

  eval "$(node scripts/local-stack/keys.mjs "$SECRET")"
  touch .env.local
  grep -v -E '^(NEXT_PUBLIC_SUPABASE_URL|NEXT_PUBLIC_SUPABASE_ANON_KEY|SUPABASE_SERVICE_ROLE_KEY)=' .env.local > .env.local.tmp || true
  {
    cat .env.local.tmp
    echo "NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321"
    echo "NEXT_PUBLIC_SUPABASE_ANON_KEY=$anon"
    echo "SUPABASE_SERVICE_ROLE_KEY=$service_role"
  } > .env.local
  rm -f .env.local.tmp
  echo "local stack up: http://127.0.0.1:54321 (keys written to .env.local)"
}

case "${1:-up}" in
  up) up ;;
  down) down ;;
  reset)
    down
    pg_ctlcluster 16 main start 2>/dev/null || true
    until su postgres -c "pg_isready -q"; do sleep 0.5; done
    su postgres -c "dropdb --if-exists --force $DB"
    up
    ;;
  *) echo "usage: $0 up|down|reset" >&2; exit 1 ;;
esac
