-- Confirmed calendar (spec 2026-11-29-market-calendar-coverage). market_holidays says which days are known to be closed;
-- this table says over which days "no holiday row" is enough to call a weekday a session, per exchange, from a full
-- published calendar. The common calendar is the overlap of the HOSE and HNX ranges. No rows here: they need a source
-- the project owner confirmed (db/calendar/2026-sources.sql).
CREATE TABLE market_calendar_coverage (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  exchange text NOT NULL CHECK (exchange IN ('HOSE', 'HNX')),
  covers_from date NOT NULL,
  covers_to date NOT NULL CHECK (covers_to >= covers_from),
  source_url text NOT NULL,
  document_no text,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (exchange, covers_from, covers_to)
);

-- Confirmed halts of single symbols (e.g. before moving exchange). Never written to market_holidays: the price sync
-- reads that table and would skip the session of every other symbol.
CREATE TABLE symbol_session_exceptions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  symbol varchar(12) NOT NULL REFERENCES symbols(symbol) ON DELETE CASCADE,
  halt_from date NOT NULL,
  halt_to date NOT NULL CHECK (halt_to >= halt_from),
  reason text NOT NULL,
  source_url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (symbol, halt_from)
);
