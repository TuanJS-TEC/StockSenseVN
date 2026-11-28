// CI backend StockSenseVN (apps/api, apps/worker, packages/core, db): test, migrate, chạy thử API. KHÔNG deploy.
// Không cần .env hay mật khẩu. Mỗi build tự dựng một PostgreSQL tạm (chỉ mở Unix socket trong thư mục
// riêng của build) rồi xoá, nên không nối vào database thật.
pipeline {
  agent any

  options {
    timeout(time: 15, unit: 'MINUTES')
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '20'))
  }

  // Jenkins nằm trong mạng nội bộ nên không nhận webhook: hỏi thay đổi khoảng 5 phút một lần.
  // Có hiệu lực sau lần Build Now đầu tiên.
  triggers { pollSCM('H/5 * * * *') }

  environment {
    CI = 'true'
    TZ = 'Asia/Ho_Chi_Minh'
  }

  stages {
    stage('Lấy code') {
      steps {
        git branch: 'feature/tuanhm-work', url: 'https://github.com/TuanJS-TEC/StockSenseVN.git'
      }
    }
    stage('Cài thư viện') {
      steps { sh 'node --version && npm ci' }
    }
    stage('Test backend') {
      steps {
        sh 'npx vitest run packages/core apps/api apps/worker --reporter=default --reporter=junit --outputFile.junit=reports/junit.xml'
      }
      post {
        always { junit testResults: 'reports/junit.xml', allowEmptyResults: true }
      }
    }
    stage('Migrate và chạy thử API') {
      steps {
        sh '''#!/bin/bash
set -euo pipefail
PGBIN=/usr/lib/postgresql/18/bin
API_PORT_CI=3999
TMP=$(mktemp -d /tmp/ssci.XXXXXX)
API_PID=""
cleanup() {
  if [ -n "$API_PID" ]; then kill "$API_PID" 2>/dev/null || true; wait "$API_PID" 2>/dev/null || true; fi
  "$PGBIN/pg_ctl" -D "$TMP/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf -- "${TMP:?}"
}
trap cleanup EXIT

echo "--- PostgreSQL tạm"
"$PGBIN/initdb" -D "$TMP/data" -U ci --auth=trust --encoding=UTF8 --locale=C.UTF-8 >/dev/null
"$PGBIN/pg_ctl" -D "$TMP/data" -l "$TMP/pg.log" -o "-k $TMP -c listen_addresses=''" -w start >/dev/null
"$PGBIN/createdb" -h "$TMP" -U ci ci
export DATABASE_URL="postgresql://ci@localhost/ci?host=$TMP"

echo "--- Migrate database trống, rồi chạy lại để chắc lần hai không đổi gì"
node db/migrate.js
node db/migrate.js > "$TMP/migrate2.log"
if grep -q '^Applied:' "$TMP/migrate2.log"; then echo "Lỗi: lần migrate thứ hai vẫn áp dụng thay đổi"; exit 1; fi

echo "--- Chạy thử API"
BASE="http://127.0.0.1:$API_PORT_CI/api/v1"
if curl -s -o /dev/null --max-time 3 "$BASE/me"; then echo "Lỗi: cổng $API_PORT_CI đang có chương trình khác dùng"; exit 1; fi
API_HOST=127.0.0.1 API_PORT=$API_PORT_CI PRICE_CATCHUP=off LIVE_BOARD_INTERVAL_MS=0 DNSE_CHART_ENABLED=false node apps/api/src/server.js > "$TMP/api.log" 2>&1 &
API_PID=$!
for i in $(seq 1 30); do
  if curl -s -o /dev/null --max-time 3 "$BASE/me"; then break; fi
  if ! kill -0 "$API_PID" 2>/dev/null; then break; fi
  sleep 1
done
fail() { echo "Lỗi: $1"; echo "--- log API"; tail -n 50 "$TMP/api.log"; exit 1; }
grep -q 'auth source: postgres' "$TMP/api.log" || fail "API không dùng PostgreSQL"
code=$(curl -s -o /dev/null --max-time 10 -w '%{http_code}' "$BASE/me" || true)
echo "GET /me khi chưa đăng nhập -> $code (mong đợi 401)"
[ "$code" = 401 ] || fail "GET /me trả $code"
# Tài khoản không tồn tại: API phải đọc bảng người dùng rồi mới trả 401. Database hỏng thì không ra 401.
code=$(curl -s -o /dev/null --max-time 10 -w '%{http_code}' -H 'content-type: application/json' -d '{"email":"ci-khong-ton-tai@example.invalid","password":"khong-ton-tai-123"}' "$BASE/auth/login" || true)
echo "POST /auth/login tài khoản không tồn tại -> $code (mong đợi 401)"
[ "$code" = 401 ] || fail "POST /auth/login trả $code"
kill -0 "$API_PID" || fail "API đã dừng"
echo "--- Đạt"
'''
      }
    }
  }
}
