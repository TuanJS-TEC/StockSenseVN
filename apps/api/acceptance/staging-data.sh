#!/usr/bin/env bash
# Reload the market tables of the staging database from a source database (read only on the source).
# No user, chat or portfolio table is copied.
# Use: SOURCE_DATABASE_URL=postgresql://... bash apps/api/acceptance/staging-data.sh
set -euo pipefail
cd "$(dirname "$0")/../../.."
: "${SOURCE_DATABASE_URL:?SOURCE_DATABASE_URL is required}"
TARGET="$(sed -n 's/^DATABASE_URL=//p' .env | tr -d '"')"
name="${TARGET%%\?*}"; name="${name##*/}"
case "$name" in
  *_staging) ;;
  *) echo "refusing: target database '$name' does not end with _staging" >&2; exit 1 ;;
esac
TABLES=(symbols daily_prices market_batches forecast_ranges market_summary market_holidays market_index_daily index_memberships)
args=(); for t in "${TABLES[@]}"; do args+=(-t "public.$t"); done
# One transaction: a failed load leaves the staging tables as they were.
{
  echo 'TRUNCATE symbols, market_batches, market_holidays, market_index_daily CASCADE;'
  pg_dump "$SOURCE_DATABASE_URL" --data-only "${args[@]}"
} | psql "$TARGET" -v ON_ERROR_STOP=1 --single-transaction -q -o /dev/null
for t in "${TABLES[@]}"; do echo "$t: $(psql "$TARGET" -At -c "select count(*) from $t")"; done
