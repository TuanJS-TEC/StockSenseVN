#!/bin/bash
# Verification harness for coding agents and people: a throwaway PostgreSQL + the real API (+ a fake LLM), scenarios over
# HTTP with assertions, evidence under .verify-runs/<run_id>/. Guide: docs/verification/README.md.
#   bash ci/verify.sh doctor [--json]
#   bash ci/verify.sh list
#   bash ci/verify.sh up [rules|agent|ui|live]
#   bash ci/verify.sh run <scenario> [--json] [--keep] [--negative-control]
#   bash ci/verify.sh down
# Exit: 0 PASS, 1 an assertion failed, 2 blocked (environment or harness error; nothing was proven).
# Never touches the live API (3100) or any non-throwaway database. Only profile live (owner approved 2026-12-08) calls
# LM Studio, and reads exactly LMSTUDIO_API_KEY / LMSTUDIO_URL / LMSTUDIO_MODEL from .env; nothing else of .env is read.
set -euo pipefail
cd "$(dirname "$0")/.."
REPO=$(pwd)
export CI_STATE=/tmp/verify-stocksense-$(id -u)   # own state dir: never cleans the CI smoke's runs
source ci/pg.sh
API_PORT=3998
LLM_PORT=3997
WEB_PORT=5199
PORTS="$API_PORT $LLM_PORT $WEB_PORT"
CURRENT="$CI_STATE/current"
RUNS="$REPO/.verify-runs"

log() { echo "$*" >&2; }
blocked() { log "BLOCKED: $1"; [ -n "${2:-}" ] && log "Cách sửa: $2"; exit 2; }
port_busy() { (: </dev/tcp/127.0.0.1/"$1") 2>/dev/null; }
profile_of() {   # scenario -> profile
  case "$1" in
    chat-rules) echo rules ;;
    chat-agent-fallback) echo agent ;;
    chat-ui|roles|sessions) echo ui ;;
    chat-live) echo live ;;
    *) return 1 ;;
  esac
}
# Only these variables reach migrate, seed, the API and the scenarios: no inherited secret or real database URL.
# An array, not a function: `env` execs node, so $! of a background start is node's own pid (a function would fork a
# subshell, and down would stop the subshell and leave node running).
CLEAN_ENV=(env -i PATH="$PATH" HOME="$HOME" LANG=C.UTF-8 TZ=Asia/Ho_Chi_Minh)
clean_env() { "${CLEAN_ENV[@]}" "$@"; }
env_value() { sed -n "s/^$1=//p" .env 2>/dev/null | tail -n 1 | sed 's/^"\(.*\)"$/\1/'; }   # one named key of .env, never the file
lmstudio_url() { local url; url=$(env_value LMSTUDIO_URL); echo "${url:-http://127.0.0.1:1883}"; }
# LM Studio answers /v1/models with the key; the key goes to curl on stdin, not on its command line.
lmstudio_up() { printf 'header = "Authorization: Bearer %s"\n' "$(env_value LMSTUDIO_API_KEY)" | curl -sf -o /dev/null --max-time 3 -K - "$(lmstudio_url)/v1/models"; }
node_ok() { node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22||(a===22&&b>=12)?0:1)' 2>/dev/null; }

cmd_doctor() {
  local json=${1:-} results=() fails=0
  add() {   # name ok|fail detail fix
    case "$2" in ok|warn) ;; *) fails=$((fails + 1)) ;; esac
    results+=("$1"$'\t'"$2"$'\t'"$3"$'\t'"${4:-}")
    [ -n "$json" ] || log "$(case "$2" in ok) echo 'ok  ' ;; warn) echo 'warn' ;; *) echo 'FAIL' ;; esac) $1: $3${4:+ → $4}"
  }
  if node_ok; then add node ok "$(node --version)"; else add node fail "$(node --version 2>/dev/null || echo 'không có')" 'cần Node >= 22.12: export PATH=~/.nvm/versions/node/v22.23.5/bin:$PATH'; fi
  if [ -d node_modules/pg ] && [ -d node_modules/fastify ]; then add node_modules ok 'pg, fastify có'; else add node_modules fail 'thiếu thư viện' 'npm ci (Node 22)'; fi
  if [ -x "$PGBIN/initdb" ] && [ -x "$PGBIN/pg_ctl" ]; then add postgres ok "$("$PGBIN/postgres" --version)"; else add postgres fail "không thấy $PGBIN/initdb" 'cài PostgreSQL 18 server binaries hoặc đặt PGBIN'; fi
  for tool in psql createdb curl flock git; do
    if command -v "$tool" >/dev/null; then add "$tool" ok "$(command -v "$tool")"; else add "$tool" fail 'không có trên PATH' "cài $tool"; fi
  done
  if node -e "require('fs').accessSync(require('playwright').chromium.executablePath())" 2>/dev/null; then add playwright ok "$(node -p "require('playwright/package.json').version") + chromium có sẵn"
  else add playwright warn 'thiếu package hoặc chromium: chỉ chat-ui cần' 'npm ci; npx playwright install chromium (cần mạng)'; fi
  if lmstudio_up; then add lmstudio ok "$(lmstudio_url) trả lời với key trong .env"
  else add lmstudio warn "$(lmstudio_url) không trả lời hoặc thiếu LMSTUDIO_API_KEY trong .env: chỉ chat-live cần" 'bật LM Studio server (lms server start)'; fi
  for port in $PORTS; do
    if [ -f "$CURRENT" ]; then add "port $port" ok 'do môi trường harness hiện tại dùng'
    elif port_busy "$port"; then add "port $port" fail 'đang có chương trình khác dùng' "giải phóng cổng $port (không phải tiến trình của harness)"
    else add "port $port" ok 'trống'; fi
  done
  if [ -L "$CI_STATE" ] || { [ -e "$CI_STATE" ] && [ ! -O "$CI_STATE" ]; }; then add state fail "$CI_STATE là symlink hoặc của user khác" "xoá $CI_STATE nếu đúng là của bạn"
  else add state ok "$CI_STATE"; fi
  if [ -f "$CURRENT" ]; then add environment ok "đang chạy: $(tr '\n' ' ' < "$CURRENT")"; else add environment ok 'chưa có môi trường nào (run sẽ tự up/down)'; fi
  # node, not jq: the CI agent is only known to have node.
  if [ -n "$json" ]; then printf '%s\n' "${results[@]}" | node -e '
    const checks = require("fs").readFileSync(0, "utf8").trim().split("\n").map((line) => { const [check, status, detail, fix] = line.split("\t"); return { check, status, detail, fix: fix || null }; });
    console.log(JSON.stringify({ schema: "stocksense-verify-doctor/v1", status: process.argv[1] === "0" ? "PASS" : "FAIL", checks }, null, 2));' "$fails"; fi
  [ "$fails" = 0 ] || exit 2
}

do_up() {   # profile; caller holds the lock
  local profile=$1 user actual
  node_ok || blocked "Node $(node --version 2>/dev/null) < 22.12" 'export PATH=~/.nvm/versions/node/v22.23.5/bin:$PATH'
  [ -f "$CURRENT" ] && blocked "đã có môi trường: $(tr '\n' ' ' < "$CURRENT")" 'bash ci/verify.sh down'
  for port in $PORTS; do port_busy "$port" && blocked "cổng $port đang bị dùng" 'bash ci/verify.sh doctor'; done
  ci_cleanup_stale
  log "--- PostgreSQL tạm ($CI_STATE)"
  ci_pg_start
  user=$(id -un)
  "$PGBIN/createdb" -h "$CI_PG_DIR" verify_staging   # the _staging suffix lets CHAT_AGENT=staging run without CHAT_AGENT_LIVE
  export DATABASE_URL="postgresql://$user@localhost/verify_staging?host=$CI_PG_DIR"
  actual=$(psql -X -v ON_ERROR_STOP=1 "$DATABASE_URL" -Atc "select current_database() || '|' || current_setting('data_directory')")
  [ "$actual" = "verify_staging|$CI_PG_DIR/data" ] || blocked "psql nối nhầm database: $actual"
  log '--- migrate + seed (fixture: db/seed-demo.js, mocks/market.js)'
  clean_env DATABASE_URL="$DATABASE_URL" node db/migrate.js > "$CI_PG_DIR/migrate.log" 2>&1 || { tail -n 20 "$CI_PG_DIR/migrate.log" >&2; blocked 'migrate lỗi'; }
  # Demo password: random per environment, kept in the run dir (removed by down), passed only to seed and scenarios.
  (umask 077; printf 'Vf-%s' "$(od -An -N12 -tx1 /dev/urandom | tr -d ' \n')" > "$CI_PG_DIR/seed-password")
  clean_env DATABASE_URL="$DATABASE_URL" SEED_DEMO_PASSWORD="$(cat "$CI_PG_DIR/seed-password")" node db/seed-demo.js > "$CI_PG_DIR/seed.log" 2>&1 || { tail -n 20 "$CI_PG_DIR/seed.log" >&2; blocked 'seed lỗi'; }
  local api_env=(API_HOST=127.0.0.1 API_PORT=$API_PORT DATABASE_URL="$DATABASE_URL" PRICE_CATCHUP=off LIVE_BOARD_INTERVAL_MS=0 DNSE_CHART_ENABLED=false
    PUBLIC_APP_URL="http://127.0.0.1:$WEB_PORT" REPORT_FONT_PATH="$PWD/apps/api/assets/fonts/NotoSans-Regular.ttf")
  # Registration needs PUBLIC_APP_URL and a rate-limit secret (random per environment; no email provider, nothing is sent).
  local secret_env=(AUTH_RATE_LIMIT_SECRET="$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')")
  if [ "$profile" = live ]; then
    lmstudio_up || blocked "LM Studio $(lmstudio_url) không trả lời với LMSTUDIO_API_KEY trong .env" 'bash ci/verify.sh doctor'
    local model; model=$(env_value LMSTUDIO_MODEL)
    # Production budgets (defaults); the key is kept out of api-env.txt.
    api_env+=(CHAT_AGENT=staging LMSTUDIO_URL="$(lmstudio_url)" LMSTUDIO_MODEL="${model:-qwen/qwen3.5-9b}")
    secret_env+=(LMSTUDIO_API_KEY="$(env_value LMSTUDIO_API_KEY)")
  fi
  if [ "$profile" = agent ]; then
    "${CLEAN_ENV[@]}" node ci/verify/fake-llm.mjs "$LLM_PORT" > "$CI_PG_DIR/fake-llm.log" 2>&1 9>&- &
    ci_record_pid fake-llm $!
    for _ in $(seq 1 50); do curl -sf -o /dev/null --max-time 1 "http://127.0.0.1:$LLM_PORT/__stats" && break; sleep 0.1; done
    curl -sf -o /dev/null --max-time 1 "http://127.0.0.1:$LLM_PORT/__stats" || blocked 'fake LLM không khởi động'
    # Short budgets so the hang case ends quickly; the scenario checks the API keeps to them.
    api_env+=(CHAT_AGENT=staging LMSTUDIO_URL=http://127.0.0.1:$LLM_PORT LMSTUDIO_MODEL=fake-llm CHAT_AGENT_BUDGET_MS=4000 CHAT_LLM_BUDGET_MS=3000)
  fi
  printf '%s\n' "${api_env[@]}" "${secret_env[@]%%=*}" | sed '/^[A-Z_]*$/s/$/=<redacted>/' > "$CI_PG_DIR/api-env.txt"
  log "--- API 127.0.0.1:$API_PORT (profile $profile)"
  "${CLEAN_ENV[@]}" "${api_env[@]}" "${secret_env[@]}" node apps/api/src/server.js > "$CI_PG_DIR/api.log" 2>&1 9>&- &
  local api_pid=$!
  ci_record_pid api "$api_pid"
  local code=''
  for _ in $(seq 1 60); do   # readiness: up to 30 s
    code=$(curl -s -o /dev/null --max-time 2 -w '%{http_code}' "http://127.0.0.1:$API_PORT/api/v1/me" || true)
    [ "$code" = 401 ] && break
    kill -0 "$api_pid" 2>/dev/null || break
    sleep 0.5
  done
  [ "$code" = 401 ] || { tail -n 30 "$CI_PG_DIR/api.log" >&2; blocked "API không sẵn sàng (GET /me = $code, mong đợi 401)"; }
  grep -q 'auth source: postgres' "$CI_PG_DIR/api.log" || blocked 'API không dùng PostgreSQL tạm'
  if [ "$profile" = ui ]; then
    log "--- web 127.0.0.1:$WEB_PORT (vite dev, apps/web; không build, không đụng dist)"
    "${CLEAN_ENV[@]}" VITE_API_MODE=real VERIFY_RUN_DIR="$CI_PG_DIR" VERIFY_API_PORT=$API_PORT VERIFY_WEB_PORT=$WEB_PORT \
      node node_modules/vite/bin/vite.js --config ci/verify/vite.config.mjs > "$CI_PG_DIR/web.log" 2>&1 9>&- &
    local web_pid=$!
    ci_record_pid web "$web_pid"
    code=''
    for _ in $(seq 1 60); do   # readiness: the page and the proxied API, up to 30 s
      code=$(curl -s -o /dev/null --max-time 2 -w '%{http_code}' "http://127.0.0.1:$WEB_PORT/api/v1/me" || true)
      [ "$code" = 401 ] && curl -sf -o /dev/null --max-time 2 "http://127.0.0.1:$WEB_PORT/" && break
      kill -0 "$web_pid" 2>/dev/null || break
      sleep 0.5
    done
    [ "$code" = 401 ] || { tail -n 30 "$CI_PG_DIR/web.log" >&2; blocked "web không sẵn sàng (GET :$WEB_PORT/api/v1/me = $code)"; }
  fi
  printf 'run_dir=%s\nprofile=%s\nbase=http://127.0.0.1:%s\nfake_llm=%s\nweb=%s\n' "$CI_PG_DIR" "$profile" "$API_PORT" \
    "$([ "$profile" = agent ] && echo "http://127.0.0.1:$LLM_PORT")" "$([ "$profile" = ui ] && echo "http://127.0.0.1:$WEB_PORT")" > "$CURRENT"
  log "--- sẵn sàng: http://127.0.0.1:$API_PORT (dừng bằng: bash ci/verify.sh down)"
}

do_down() {   # caller holds the lock; stops only processes recorded by do_up, removes only its run dir
  [ -f "$CURRENT" ] || { log 'không có môi trường harness nào đang chạy'; return 0; }
  local run_dir
  run_dir=$(sed -n 's/^run_dir=//p' "$CURRENT")
  case "$run_dir" in "$CI_STATE"/run.*) ;; *) blocked "run_dir lạ trong $CURRENT: '$run_dir'; không dọn gì" "kiểm tra tay $CURRENT" ;; esac
  ci_remove_run "$run_dir" || blocked "không dọn được $run_dir" 'xem ci/pg.sh: PostgreSQL chưa xác nhận đã dừng'
  rm -f -- "$CURRENT"
  for port in $PORTS; do port_busy "$port" && blocked "sau down cổng $port vẫn có tiến trình nghe" "ss -ltnp | grep :$port; dừng tay đúng PID đó"; done
  log "--- đã dừng và xoá $run_dir (evidence trong .verify-runs/ được giữ)"
}

cmd_run() {
  local scenario=${1:-} json='' keep='' tamper='' profile auto=''
  shift || true
  for arg in "$@"; do case "$arg" in --json) json=1 ;; --keep) keep=1 ;; --negative-control) tamper=1 ;; *) blocked "tham số lạ: $arg" ;; esac; done
  profile=$(profile_of "$scenario") || blocked "scenario lạ: '$scenario'" 'bash ci/verify.sh list'
  case "${tamper:+$scenario}" in ''|chat-rules|chat-ui) ;; *) blocked "--negative-control chỉ có cho chat-rules và chat-ui" ;; esac
  ci_lock || exit 2
  if [ -f "$CURRENT" ]; then
    local running; running=$(sed -n 's/^profile=//p' "$CURRENT")
    [ "$running" = "$profile" ] || blocked "môi trường đang chạy profile $running, $scenario cần $profile" 'bash ci/verify.sh down'
    [ -z "$tamper" ] || blocked '--negative-control chỉ chạy trên môi trường mới do run tự tạo' 'bash ci/verify.sh down'
  else
    auto=1
    [ -n "$keep" ] || trap 'do_down' EXIT
    do_up "$profile"
  fi
  local run_dir base llm web run_id evidence rc=0
  run_dir=$(sed -n 's/^run_dir=//p' "$CURRENT"); base=$(sed -n 's/^base=//p' "$CURRENT"); llm=$(sed -n 's/^fake_llm=//p' "$CURRENT"); web=$(sed -n 's/^web=//p' "$CURRENT")
  run_id="$(date -u +%Y%m%dT%H%M%SZ)-$scenario${tamper:+-negative}-$(od -An -N2 -tx2 /dev/urandom | tr -d ' ')"
  evidence="$RUNS/$run_id"
  mkdir -p "$evidence"
  cp "$run_dir/api-env.txt" "$evidence/"
  log "--- scenario $scenario (run_id $run_id, môi trường $([ -n "$auto" ] && echo 'mới' || echo 'có sẵn'))"
  clean_env BASE="$base" DATABASE_URL="$(sed -n 's/^DATABASE_URL=//p' "$run_dir/api-env.txt")" EVIDENCE_DIR="$evidence" RUN_ID="$run_id" \
    SCENARIO="$scenario" PROFILE="$profile" API_LOG="$run_dir/api.log" FAKE_LLM_URL="$llm" WEB_URL="$web" PG_VERSION="$("$PGBIN/postgres" --version)" \
    VERIFY_TAMPER="${tamper:+fpt-close}" VERIFY_COMMAND="bash ci/verify.sh run $scenario $*" SEED_DEMO_PASSWORD="$(cat "$run_dir/seed-password")" \
    node "ci/verify/scenarios/$scenario.mjs" >&2 || rc=$?
  [ -f "$evidence/result.json" ] || blocked "scenario không ghi result.json (exit $rc): lỗi harness hoặc môi trường, xem log ở trên"
  if [ "$profile" = live ]; then   # the LM Studio key must not be in any evidence file
    local leaked=0 key; key=$(env_value LMSTUDIO_API_KEY)
    [ -n "$key" ] && grep -rqF -- "$key" "$evidence" && leaked=1
    node -e '
      const fs = require("fs"); const [file, leaked] = process.argv.slice(1); const r = JSON.parse(fs.readFileSync(file, "utf8"));
      r.assertions.push({ criterion: "AC-EV-02", label: "evidence không chứa LMSTUDIO_API_KEY", status: leaked === "0" ? "PASS" : "FAIL", expected: false, actual: leaked === "1" });
      r.status = r.assertions.every((a) => a.status === "PASS") ? "PASS" : "FAIL"; r.exit_code = r.status === "PASS" ? 0 : 1;
      fs.writeFileSync(file, `${JSON.stringify(r, null, 2)}\n`);' "$evidence/result.json" "$leaked"
    [ "$leaked" = 0 ] || { log 'FAIL AC-EV-02 key LM Studio nằm trong evidence: xoá thư mục evidence này'; rc=1; }
  fi
  ln -sfn "$run_id" "$RUNS/latest"
  [ -z "$json" ] || cat "$evidence/result.json"
  log "--- kết quả: $(node -p "require('$evidence/result.json').status") (exit $rc); evidence: .verify-runs/$run_id/"
  return "$rc"
}

case "${1:-}" in
  doctor) cmd_doctor "${2:-}" ;;
  list) printf '%s\n' 'chat-rules	rules	Chat qua HTTP, engine rule-based-1, dữ liệu fixture' \
    'chat-agent-fallback	agent	CHAT_AGENT=staging + LLM giả lập: lỗi, treo, bịa số, trả đúng' \
    'chat-ui	ui	Trình duyệt (Playwright): đăng nhập, trang Chat, câu trả lời hiển thị' \
    'chat-live	live	CHAT_AGENT=staging + LM Studio thật (key trong .env); dùng chung với production' \
    'roles	ui	Phân quyền sau khi gộp vai trò: API + trình duyệt (nhà đầu tư, admin; giai đoạn đọc từ roles.js)' \
    'sessions	ui	1 máy tính + 1 điện thoại mỗi tài khoản: phiên cũ bị đăng xuất và hiện lý do' ;;
  up) profile=${2:-rules}; case "$profile" in rules|agent|ui|live) ;; *) blocked "profile lạ: $profile (rules|agent|ui|live)" ;; esac; ci_lock || exit 2; do_up "$profile" ;;
  run) shift; cmd_run "$@" ;;
  down) ci_lock || exit 2; do_down ;;
  *) sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//' >&2; exit 2 ;;
esac
