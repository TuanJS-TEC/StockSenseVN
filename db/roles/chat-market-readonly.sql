-- Read-only role for chat market reads (spec 2026-11-30 §5; plan 1b Task 8). Run as a superuser, once per database,
-- feeding the file on stdin (postgres cannot read files under the owner's home, so -f fails):
--   sudo -u postgres psql -d <database> -v ON_ERROR_STOP=1 -v password="$PW" < db/roles/chat-market-readonly.sql
-- The role is cluster-wide: staging and live on one server share it, so reuse the same password or the other .env breaks.
-- The password is a psql variable and is never stored here. Rerunning resets the grants to exactly this list.
-- 2026-12-04: investor_netflows and interbank_rates (migrations 036/037) added; without them the chat's market reads of
-- net flows and the interbank light fail with "permission denied" (found on staging; live not yet regranted).
-- 2026-12-13: annual_financials and symbol_valuations (migrations 044/045) added; without them the chat says ROE, EPS, P/E and P/B are unavailable.
SELECT format('CREATE ROLE stocksense_chat_market_ro LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD %L', :'password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'stocksense_chat_market_ro') \gexec
ALTER ROLE stocksense_chat_market_ro LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD :'password';

GRANT CONNECT ON DATABASE :"DBNAME" TO stocksense_chat_market_ro;
GRANT USAGE ON SCHEMA public TO stocksense_chat_market_ro;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM stocksense_chat_market_ro;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM stocksense_chat_market_ro;
GRANT SELECT ON
  symbols, daily_prices, market_batches, forecast_ranges, market_holidays,
  market_index_daily, market_indices, market_summary, index_memberships,
  news_items, news_item_symbols, nlp_news, symbol_session_profile,
  market_calendar_coverage, symbol_session_exceptions,
  investor_netflows, interbank_rates, annual_financials, symbol_valuations
TO stocksense_chat_market_ro;
