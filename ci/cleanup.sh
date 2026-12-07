#!/bin/bash
# Post-build cleanup (Jenkinsfile `post { always }`): whatever the result (SUCCESS, FAILURE, ABORTED, timeout), stop and
# remove every run this user left under CI_STATE: API, PostgreSQL, run.* directory. Idempotent: nothing left = no-op.
# Fails loudly if anything stays behind. Run from anywhere: bash ci/cleanup.sh
set -euo pipefail
cd "$(dirname "$0")/.."
source ci/pg.sh

[ -d "$CI_STATE" ] || { echo "--- Dọn dẹp: không có $CI_STATE"; exit 0; }
CI_LOCK_WAIT=${CI_LOCK_WAIT:-30} ci_lock
ci_cleanup_stale
if compgen -G "$CI_STATE/run.*" >/dev/null; then echo "Lỗi: vẫn còn thư mục run.* sau khi dọn" >&2; ls -d "$CI_STATE"/run.* >&2; exit 1; fi
echo "--- Dọn dẹp: không còn run.*"
