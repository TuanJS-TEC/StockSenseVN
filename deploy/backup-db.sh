#!/usr/bin/env bash
# Sao lưu DB production mỗi đêm (cron), giữ 14 bản gần nhất.
# Khôi phục: pg_restore --clean --if-exists -d "$DATABASE_URL" <file.dump>
set -euo pipefail
cd "$(dirname "$0")/.."
DIR="${BACKUP_DIR:-$HOME/backups/stocksense-daily}"
URL=$(grep -h '^DATABASE_URL=' .env | cut -d= -f2-)
mkdir -p "$DIR" && chmod 700 "$DIR"
OUT="$DIR/stocksense-$(date +%F).dump"
pg_dump -Fc -f "$OUT.tmp" "$URL"
pg_restore -l "$OUT.tmp" > /dev/null   # file hỏng thì dừng ở đây, không xoá bản cũ
mv "$OUT.tmp" "$OUT" && chmod 600 "$OUT"
ls -1t "$DIR"/stocksense-*.dump | tail -n +15 | xargs -r rm --
echo "$(date '+%F %T') ok $OUT $(du -h "$OUT" | cut -f1)"
