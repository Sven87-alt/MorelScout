#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."
image=postgis/postgis:17-3.5@sha256:01a6a70e41e6c4467c8f55f6063555ed72db2d6662cd0d571040d42eadaeb6f6
container=$(docker run --detach --rm --network none -e POSTGRES_PASSWORD=isolated-test-only "$image")
trap 'docker stop "$container" >/dev/null' EXIT
for attempt in {1..60}; do
  if docker exec "$container" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then break; fi
  sleep 1
done
docker exec "$container" createdb -U postgres -T template0 morelscout_test
for file in supabase/tests/platform-fixture.sql supabase/migrations/*.sql supabase/tests/account-and-roles.sql supabase/tests/contact-delivery.sql; do
  echo "Checking $file"
  docker exec -i "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d morelscout_test < "$file"
done
