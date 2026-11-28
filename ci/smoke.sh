#!/bin/bash
# CI: migrate an empty database twice, then prove the API reads from that database. Uses no .env and no real database.
# Run from anywhere after `npm ci`: bash ci/smoke.sh
set -euo pipefail
cd "$(dirname "$0")/.."
source ci/pg.sh

PORT=3999
BASE="http://127.0.0.1:$PORT/api/v1"
API_PID=""

fail() {
  echo "Lỗi: $*" >&2
  if [ -f "${CI_PG_DIR:-}/api.log" ]; then echo "--- log API" >&2; tail -n 50 "$CI_PG_DIR/api.log" >&2; fi
  exit 1
}
cleanup() {
  local rc=$?
  if [ -n "$API_PID" ]; then kill "$API_PID" 2>/dev/null || true; wait "$API_PID" 2>/dev/null || true; fi
  ci_pg_stop || rc=1
  exit "$rc"
}
sql() { psql -X -q -v ON_ERROR_STOP=1 "$DATABASE_URL" -At "$@"; }
migrations() { sql -c 'select version, checksum, applied_at from schema_migrations order by version'; }

# Without DATABASE_URL the API does not stop: it silently serves mock data. So refuse to start it.
start_api() {
  : "${DATABASE_URL:?thiếu DATABASE_URL, không khởi động API}"
  API_HOST=127.0.0.1 API_PORT=$PORT PRICE_CATCHUP=off LIVE_BOARD_INTERVAL_MS=0 DNSE_CHART_ENABLED=false \
    node apps/api/src/server.js > "$CI_PG_DIR/api.log" 2>&1 9>&- &
  API_PID=$!
  ci_record_pid api "$API_PID"
}

ci_lock
ci_cleanup_stale
if (: </dev/tcp/127.0.0.1/$PORT) 2>/dev/null; then fail "cổng $PORT đang có chương trình khác dùng"; fi
trap cleanup EXIT

echo "--- PostgreSQL tạm"
ci_pg_start
# psql reaching the right server says nothing about the Node client that migrate and the API use.
node --input-type=module -e '
import pg from "pg";
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const { rows } = await client.query("select current_database() || $1 || current_setting($2) as v", ["|", "data_directory"]);
await client.end();
if (rows[0].v !== process.argv[1]) { console.error(`Lỗi: Node nối nhầm database: ${rows[0].v}`); process.exit(1); }
' "ci_test|$CI_PG_DIR/data"

echo "--- Migrate database trống, rồi chạy lại"
node db/migrate.js
first=$(migrations)
[ -n "$first" ] || fail "schema_migrations trống sau lần migrate đầu"
node db/migrate.js > "$CI_PG_DIR/migrate2.log"
[ "$(migrations)" = "$first" ] || fail "lần migrate thứ hai đã thay đổi schema_migrations"

echo "--- Nạp seed và giá trị nhận diện riêng của build"
node db/seed-demo.js
sentinel="CI-${BUILD_NUMBER:-local}-$(od -An -N4 -tx4 /dev/urandom | tr -d ' ')"
updated=$(sql -v s="$sentinel" <<<"update symbols set name = :'s' where symbol = 'FPT' returning symbol;")
[ "$updated" = FPT ] || fail "câu UPDATE giá trị nhận diện không đổi đúng một dòng: '$updated'"
if grep -rqF "$sentinel" mocks db; then fail "giá trị nhận diện trùng dữ liệu mock hoặc seed"; fi

echo "--- Chạy thử API"
start_api
for _ in $(seq 1 30); do
  if curl -s -o /dev/null --max-time 3 "$BASE/me"; then break; fi
  kill -0 "$API_PID" 2>/dev/null || break
  sleep 1
done
code=$(curl -s -o /dev/null --max-time 10 -w '%{http_code}' "$BASE/me" || true)
[ "$code" = 401 ] || fail "GET /me khi chưa đăng nhập trả $code, mong đợi 401"
grep -q 'auth source: postgres' "$CI_PG_DIR/api.log" || fail "API không dùng PostgreSQL"

# Demo account from db/seed-demo.js; it exists only in this throwaway database.
code=$(curl -s -o /dev/null --max-time 10 -c "$CI_PG_DIR/cookies" -w '%{http_code}' -H 'content-type: application/json' \
  -d '{"email":"retail@stocksense.vn","password":"retail12345678"}' "$BASE/auth/login" || true)
[ "$code" = 200 ] || fail "đăng nhập tài khoản seed trả $code"
code=$(curl -s -o "$CI_PG_DIR/symbols.json" --max-time 10 -b "$CI_PG_DIR/cookies" -w '%{http_code}' "$BASE/symbols?q=FPT" || true)
[ "$code" = 200 ] || fail "GET /symbols trả $code"
node -e '
const { data } = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
const name = data.items.find((item) => item.symbol === "FPT")?.name;
if (name !== process.argv[2]) { console.error(`Lỗi: API trả tên FPT là "${name}", database có "${process.argv[2]}"`); process.exit(1); }
' "$CI_PG_DIR/symbols.json" "$sentinel" || fail "response không phải dữ liệu từ database tạm"
kill -0 "$API_PID" 2>/dev/null || fail "API đã dừng"
echo "--- Đạt"
