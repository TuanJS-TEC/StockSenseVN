#!/bin/bash
# Starts the beta API from the worktree on 3001 against the STAGING database. Extra env (e.g. LMSTUDIO_URL=...) may be passed in.
W=$(cd "$(dirname "$0")/../../../../.." && pwd)
E=${STAGING_ENV:?path of the staging .env}
A=${E2E_ACCOUNTS:?path of accounts.json from seed-users.mjs}
get() { grep -h "^$1=" "$E" | cut -d= -f2-; }
IDS=$(node -e 'const a=require(process.argv[1]); console.log(process.argv[2].split(",").map(k=>a[k].id).join(","))' "$A" "${BETA_ACCOUNTS:-beta1,beta2,load1,load2,load3,load4}")
UNTIL=${BETA_UNTIL:-$(date -u -d '+6 hours' +%Y-%m-%dT%H:%M:%SZ)}
cd "$W/apps/api"
exec env -i PATH="$PATH" HOME="$HOME" API_PORT=3001 API_HOST=127.0.0.1 FORECAST_MODEL_VERSION=rangecast-v2 \
  PRICE_CATCHUP=off LIVE_BOARD_INTERVAL_MS=0 DNSE_CHART_ENABLED=false PUBLIC_APP_URL="$(get PUBLIC_APP_URL)" \
  DATABASE_URL="$(get DATABASE_URL)" CHAT_MARKET_DATABASE_URL="${MARKET_URL:-$(get CHAT_MARKET_DATABASE_URL)}" LMSTUDIO_API_KEY="$(get LMSTUDIO_API_KEY)" \
  LMSTUDIO_URL="${LMSTUDIO_URL:-http://127.0.0.1:1883}" CHAT_PLANNER=primary CHAT_EVIDENCE="${CHAT_EVIDENCE:-beta}" CHAT_WRITER="${CHAT_WRITER:-off}" CHAT_KB_DRAFTS="${CHAT_KB_DRAFTS:-off}" CHAT_GOLD_SOURCE="${CHAT_GOLD_SOURCE:-off}" CHAT_FX_SOURCE="${CHAT_FX_SOURCE:-off}" CHAT_TOOLS_OFF="${CHAT_TOOLS_OFF:-}" ${CHAT_LLM_BUDGET_MS:+CHAT_LLM_BUDGET_MS=$CHAT_LLM_BUDGET_MS} \
  CHAT_EVIDENCE_BETA_USERS="$IDS" CHAT_EVIDENCE_BETA_UNTIL="$UNTIL" ${CHAT_ADAPTER_TIMEOUT_MS:+CHAT_ADAPTER_TIMEOUT_MS=$CHAT_ADAPTER_TIMEOUT_MS} \
  node src/server.js
