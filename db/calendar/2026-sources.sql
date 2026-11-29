-- Source-backed calendar rows for 2026. Run only after the project owner has put the official URL on every row and
-- checked the 14 holidays of 2026 in market_holidays against both annual calendars and their supplements (02/01, 24/11).
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v hose_2026_url=<URL> -v vnx_halt_url=<URL> -f db/calendar/2026-sources.sql
-- Until both a HOSE and an HNX row exist, no weekday counts as a confirmed session (the overlap is empty).
BEGIN;
INSERT INTO market_calendar_coverage (exchange, covers_from, covers_to, source_url, note) VALUES
  ('HNX', '2026-01-01', '2026-12-31', 'https://hnx.vn/vi-vn/chi-tiet-lich-nghi-gd-60021971.html', 'Lịch nghỉ giao dịch năm 2026 (HNX)'),
  ('HOSE', '2026-01-01', '2026-12-31', :'hose_2026_url', 'Lịch nghỉ giao dịch năm 2026 (HOSE)')
ON CONFLICT DO NOTHING;
-- Halts before the move from HNX to HOSE (first HOSE session expected 28/12/2026).
INSERT INTO symbol_session_exceptions (symbol, halt_from, halt_to, reason, source_url)
SELECT s, '2026-12-24', '2026-12-25', 'Tạm ngừng giao dịch trước khi chuyển sang HOSE', :'vnx_halt_url'
FROM unnest(ARRAY['IDC', 'PVS', 'SHS']) s
ON CONFLICT DO NOTHING;
COMMIT;
