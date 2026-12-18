#!/bin/sh
# Applies pending database migrations, then starts the API.
set -e

if [ -z "$DATABASE_URL" ]; then
  echo "DATABASE_URL is not set. See .env.example." >&2
  exit 1
fi

tries=0
until npx prisma migrate deploy >/tmp/migrate.log 2>&1; do
  tries=$((tries + 1))
  if [ "$tries" -ge 30 ]; then
    cat /tmp/migrate.log >&2
    echo "Database migrations failed or the database was unreachable for 60 seconds." >&2
    exit 1
  fi
  echo "Waiting for the database ($tries/30)..."
  sleep 2
done
echo "Database migrations applied."

exec "$@"
