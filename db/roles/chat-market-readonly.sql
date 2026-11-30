-- Read-only role for chat market reads (spec 2026-11-30 §5; plan 1b Task 8). Run as a superuser, once per database:
--   sudo -u postgres psql -d <database> -v password='…' -f db/roles/chat-market-readonly.sql
-- The password is a psql variable and is never stored here. Rerunning resets the grants to exactly this list.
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
  market_calendar_coverage, symbol_session_exceptions
TO stocksense_chat_market_ro;
