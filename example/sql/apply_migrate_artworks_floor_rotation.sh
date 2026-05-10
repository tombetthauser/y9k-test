#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose exec -T db mysql -uroot -prootsecret room_app < sql/migrate_artworks_floor_rotation.sql
echo "Migration applied."
