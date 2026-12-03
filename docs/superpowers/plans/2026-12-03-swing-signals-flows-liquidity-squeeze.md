# Swing Signals, Slice 2: Net Flows, Interbank Liquidity Light, Volatility Squeeze Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show swing traders three new facts:
- Each symbol's foreign and proprietary net flows: 5/20-session net, flow ratio, streak, and price divergence.
- The SBV overnight interbank rate as a liquidity light on the market overview.
- A "volatility squeeze/expansion" chip from the σ̂ percentile.

**Architecture:**
- AI_Core already syncs the flows and rates daily (`ai_core/fusion/finhay.py`, cron 15:40). It already computes the σ̂ percentile inside `rangecast.risk_level`, but never stores it.
- AI_Core gains three things:
  - a stored `sigma_pct`;
  - a new push module, `ai_core/fusion/stocksense_flows.py`, chained after the Finhay cron;
  - a `sigma_pct` column in `push_ranges`.
- StockSenseVN gains:
  - migrations 035–037;
  - two pure functions, `flowSignals` and `interbankLight`, each in its own file;
  - fail-soft repository wiring (pattern of `rsMap()` in plan 1);
  - UI in `SymbolQuickView`, `ScreenerPage` and `OverviewPage`.

**Tech Stack:**
- AI_Core: Python 3 (`.venv`), pandas, psycopg 3, pytest.
- StockSenseVN: Node 22, Fastify, `pg`, Vitest, React (Vite).

**Spec:** The swing-trader feature list pasted on 2026-12-03 (groups 1–3). Plan 1 deferred these items here: `docs/superpowers/plans/2026-12-03-swing-signals-rs-news-pulse.md`, see its "Scope" table. There is no design doc. The decisions are recorded in the table below.

| Item | Decision |
|---|---|
| Volatility regime / squeeze | `sigma_pct` = `100 * share of the previous ≤249 σ̂ values below today's` (the number `risk_level` already uses, cuts 30/70). Chip "Biến động đang nén" when `≤ 15` and "Biến động giãn mạnh" when `≥ 85`. A descriptive statistic, not a probability claim, so it needs no R-evaluation. |
| Foreign/prop flow ratio | Ratio = `net20 / (buy20 + sell20) × 100`, in %, one decimal. |
| Net-flow streak | Consecutive newest sessions with the same non-zero sign of `net_value`. |
| Flow divergence (foreign only) | All three must hold: `|price change 20 sessions| ≥ 2%`; foreign `|ratio20| ≥ 5`; the signs are opposite. |
| Interbank light | The overnight rate's percentile against its previous ≤249 valid sessions: `≥ 80` → `tight`, `≤ 40` → `easy`, otherwise `normal`. Needs ≥ 60 previous values, else no light. |
| Not in this plan | Touch probability (needs an AI_Core evaluation first); events and fundamental tags (plan 3); TCBS active buy/sell share (its cron has collected only since 2026-12-03). |

## Global Constraints

- UI copy is in Vietnamese and never uses "MUA" / "BÁN" as labels (PRD §325, RK-06). "mua ròng" / "bán ròng" only describe past flows, in lower case, inside a sentence.
- No copy implies a direction or a target. Every new block shows its data date and its source ("Finhay", "NHNN qua Finhay").
- AI_Core never rewrites a stored `range_forecast` row. `sigma_pct` is filled for new rows only; old rows stay NULL.
- The pushes upsert flows and rates (`ON CONFLICT … DO UPDATE`), because Finhay revises recent sessions. Forecasts are the exception and are never upserted.
- Every new StockSenseVN read fails soft: a failing query logs `[StockSense API] <feature> unavailable` and returns null/empty. The symbol detail, screener and summary keep working.
- StockSenseVN: run tests with `PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH npx vitest run <file>`. `npm run build:web` in this tree is a **live deploy**. Check builds use `npx vite build --outDir <scratch>`.
- AI_Core: work in a new worktree `../AI_Core-flows` on branch `swing-flows` off `multimodal-decision`. Test with `.venv/bin/python -m pytest -q …`. Postgres tests need `STOCKSENSE_TEST_DATABASE_URL=<…>/stocksense_test`. They create their own schema; the app role cannot CREATE DATABASE.
- Stage only the files each task names. Never `git add -A`. StockSenseVN has unrelated uncommitted edits (`Jenkinsfile`, `news-hub.js`, `server.js`, `sse.js`); AI_Core has one (`ai_core/news/annotate.py`).

## Review Focus

1. **Proprietary flows have gaps** (1,935 rows against 2,461 foreign rows). If an investor's newest row is older than the newest date of any symbol, that investor gets `null` for this symbol. A missing session never stretches a streak (Task 4 test `nulls an investor whose newest row is stale`).
2. **The newest interbank row is partial** (2026-12-02 has NaN volumes and Fed rate). Use the newest row with a non-null overnight rate, and show that row's date (Task 5 test `skips rows without an overnight rate`).
3. **Finhay revises a past session.** The second push must update the stored value, not keep the first one (Task 2 test `push_netflows updates a revised session`).
4. **Netflows hold a symbol StockSenseVN does not know** (31 against 30 symbols). That symbol is skipped, and the push does not fail on the foreign key (Task 2 test `push_netflows skips symbols the web does not have`).
5. **An old SQLite database has no `sigma_pct` column, or the web has no column yet.** `storage.connect` adds the column. `push_ranges` pushes without it, as it does for `level_pcts` (Task 1 test `connect adds sigma_pct to an old range_forecast`, Task 2 test `push_ranges skips sigma_pct when the web column is missing`).

---

### Task 1: AI_Core stores the σ̂ percentile

**Files:**
- Modify: `ai_core/models/rangecast/rangecast.py` (`risk_level` at line 123, `predict_rows` at 293, `write_rows` at 316)
- Modify: `ai_core/news/storage.py` (the `range_forecast` DDL at line 51)
- Test: `tests/models/rangecast/test_rangecast.py`, `tests/news/test_storage.py` (create the file if absent)

**Interfaces:**
- Produces:
  - `sigma_percentile(sig_hist) -> float | None`: `100 * (past < last).mean()` over the same `past` as `risk_level`. Returns `None` below `RISK_MIN - 1` finite past values.
  - `risk_level` now calls it, and its behaviour is unchanged.
  - `predict_rows` tuples get an 11th item, `sigma_pct`, after `created_at`.
  - The SQLite column is `range_forecast.sigma_pct REAL` (nullable, last column).

- [ ] **Step 1: Write the failing tests**

```python
def test_sigma_percentile_matches_risk_level_cuts():
    hist = list(range(1, 101)) + [50.5]            # 50 of the 100 previous values are below 50.5
    assert R.sigma_percentile(hist) == 50.0
    assert R.risk_level(hist) == "normal"
    assert R.sigma_percentile([1.0] * 10) is None   # under RISK_MIN - 1 past values
    assert R.risk_level([1.0] * 10) == "normal"

def test_predict_rows_carry_sigma_pct():
    fr = _frames(n=421)                             # same helpers as test_predict_uses_the_newest_stored_session…
    rows = R.predict_rows(fr, R.train_bundle(_cut(fr, 400)))
    assert all(len(r) == 11 for r in rows)
    assert all(r[10] is None or 0 <= r[10] <= 100 for r in rows)
```

```python
def test_connect_adds_sigma_pct_to_an_old_range_forecast(tmp_path):
    db = tmp_path / "old.db"
    old = sqlite3.connect(db)                       # the pre-plan DDL, without sigma_pct
    old.executescript(OLD_RANGE_FORECAST_DDL); old.close()   # the CREATE TABLE range_forecast of storage.py:51-56 today, copied verbatim
    c = storage.connect(db)
    assert "sigma_pct" in [r[1] for r in c.execute("PRAGMA table_info(range_forecast)")]
```

- [ ] **Step 2: Run, expect FAIL** — `.venv/bin/python -m pytest -q tests/models/rangecast/test_rangecast.py tests/news/test_storage.py -k "sigma"`. Expected: `AttributeError: … sigma_percentile` and the missing column.

- [ ] **Step 3: Implement.**
  - `storage.connect`: add `sigma_pct REAL` to the `CREATE TABLE`. Then add it with `ALTER TABLE range_forecast ADD COLUMN sigma_pct REAL` when `PRAGMA table_info` lacks it.
  - `write_rows`: use 11 placeholders.
  - `predict_rows`: append `sigma_percentile(sig)`.
  - Then grep every reader of `range_forecast` (`grep -rn "range_forecast" ai_core jobs data/rangecast/*/shadow`). No reader may use `SELECT *` positionally. Fix any that does.

- [ ] **Step 4: Run the rangecast, news and fusion tests** — `.venv/bin/python -m pytest -q tests/models/rangecast tests/news tests/fusion/test_stocksense.py`. Expected: all pass.

- [ ] **Step 5: Commit** `rangecast: store the sigma percentile behind risk_level (sigma_pct)`.

### Task 2: AI_Core pushes `sigma_pct`, net flows and interbank rates

**Files:**
- Modify: `ai_core/fusion/stocksense.py` (`push_ranges`)
- Create: `ai_core/fusion/stocksense_flows.py`
- Test: `tests/fusion/test_stocksense.py`, `tests/fusion/test_stocksense_flows.py`
- Modify: `CLAUDE.md`. Document the new push and the cron chain. Also mark the events 15:50 and TCBS 15:45 crons as installed (2026-12-03).

**Interfaces:**
- Consumes: `range_forecast.sigma_pct` from Task 1.
- Produces (web tables from Task 3):
  - `push_ranges` fills `forecast_ranges.sigma_pct` when that numeric column exists. It checks `information_schema` exactly like `level_pcts`.
  - `push_netflows(pg, frame, since: str) -> int` upserts `investor_netflows` rows with `date >= since` for symbols in the web's `symbols`.
  - `push_interbank(pg, frame, since: str) -> int` upserts `interbank_rates`.
  - `main()` reads `data/finhay/*.parquet` and pushes the last 45 days of flows and the last 400 days of rates. It skips when `STOCKSENSE_DATABASE_URL` is unset, like `stocksense.main`.
- Column mapping:
  - netflows: `date → trade_date`, `buyValue/sellValue/netValue → buy_value/sell_value/net_value`, `investor` as is.
  - interbank: `lai_suat_lien_nh_on/1w/1m → on_rate/w1_rate/m1_rate`, `doanh_so_lien_nh_on → on_volume`. NaN becomes NULL.

- [ ] **Step 1: Write the failing tests.** The Postgres fixture copies the DDL of migrations 036/037 the way `test_stocksense.py` copies 001.

```python
def test_push_netflows_updates_a_revised_session(pg):
    F.push_netflows(pg, frame([("FPT", "foreign", "2026-12-02", 10, 4, 6)]), "2026-11-01")
    F.push_netflows(pg, frame([("FPT", "foreign", "2026-12-02", 10, 7, 3)]), "2026-11-01")
    assert pg.execute("SELECT net_value FROM investor_netflows").fetchall() == [(3,)]

def test_push_netflows_skips_symbols_the_web_does_not_have(pg):
    assert F.push_netflows(pg, frame([("ZZZ", "foreign", "2026-12-02", 1, 1, 0)]), "2026-11-01") == 0

def test_push_interbank_stores_nan_as_null(pg):
    F.push_interbank(pg, rates([("2026-12-02", 4.0, 4.65, 6.8, float("nan"))]), "2026-01-01")
    assert pg.execute("SELECT on_rate, on_volume FROM interbank_rates").fetchone() == (4.0, None)

def test_push_ranges_fills_sigma_pct(pg): ...            # one range row with sigma_pct 12.5 -> forecast_ranges.sigma_pct == 12.5
def test_push_ranges_skips_sigma_pct_when_the_web_column_is_missing(pg): ...  # drop the column -> push still inserts the band
```

- [ ] **Step 2: Run, expect FAIL** — `STOCKSENSE_TEST_DATABASE_URL=… .venv/bin/python -m pytest -q tests/fusion/test_stocksense.py tests/fusion/test_stocksense_flows.py -k "sigma or netflows or interbank"`.

- [ ] **Step 3: Implement.**
  - `stocksense_flows.py` uses `INSERT … SELECT … WHERE EXISTS (SELECT 1 FROM symbols WHERE symbol = %s) ON CONFLICT (symbol, trade_date, investor) DO UPDATE`.
  - `push_ranges` adds `sigma_pct` next to `level_pcts`. Both optional columns are built from one list, so the INSERT is assembled once.
  - `tests/test_architecture.py` must still pass: `fusion` may import `prices`, not the other way round.

- [ ] **Step 4: Run the full main-venv suite** (the command in `CLAUDE.md`, plus `tests/fusion/test_stocksense_flows.py`). Expected: all pass, 0 skipped with the Postgres URL set.

- [ ] **Step 5: Commit** `fusion: push net flows, interbank rates and sigma_pct to StockSenseVN`.

### Task 3: StockSenseVN migrations and `sigma_pct` on the forecast

**Files:**
- Create: `db/migrations/035_forecast_sigma_pct.sql`, `036_investor_netflows.sql`, `037_interbank_rates.sql`
- Modify: `apps/api/src/market/repository.js` (`forecastJoin`, `FORECAST_COLS`, `forecastOf`)
- Modify: `packages/core/src/labels/forecast.js`
- Test: `apps/api/src/market/forecast-range.test.js`, `packages/core/src/labels/forecast.test.js`

**Interfaces:**
- Produces:
  - SQL:
    - `forecast_ranges.sigma_pct double precision CHECK (sigma_pct BETWEEN 0 AND 100)`.
    - `investor_netflows(symbol text REFERENCES symbols ON DELETE CASCADE, trade_date date, investor text CHECK (investor IN ('foreign','proprietary')), buy_value bigint NOT NULL, sell_value bigint NOT NULL, net_value bigint NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (symbol, trade_date, investor))`.
    - `interbank_rates(trade_date date PRIMARY KEY, on_rate numeric, w1_rate numeric, m1_rate numeric, on_volume numeric, updated_at timestamptz NOT NULL DEFAULT now())`.
  - `forecastOf(row, h).sigmaPct: number | null`.
  - `volatilityRegime(pct: number | null) -> { key: 'squeeze' | 'expansion', text: string } | null` in core labels. `≤ 15` gives `{ key: 'squeeze', text: 'Biến động đang nén' }`, `≥ 85` gives `{ key: 'expansion', text: 'Biến động giãn mạnh' }`, anything else gives null.

- [ ] **Step 1: Write the failing tests**

```js
expect(forecastOf({ ...row, t5_sigma_pct: '12.5' }, 't5').sigmaPct).toBe(12.5);
expect(forecastOf(row, 't5').sigmaPct).toBeNull();
expect(volatilityRegime(15)).toEqual({ key: 'squeeze', text: 'Biến động đang nén' });
expect(volatilityRegime(85).key).toBe('expansion');
expect(volatilityRegime(50)).toBeNull();
expect(volatilityRegime(null)).toBeNull();
```

- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** Write the migrations as specified. Map the column `${h}_sigma_pct` through `number()`. Update the `toEqual` of the existing `maps a forecast_ranges row…` test to carry `sigmaPct: null`.
- [ ] **Step 4: Check the migrations.** Run every migration into a scratch schema. Run the files directly with `psql` and `-c "SET search_path=…"`, or pass `?options=-c%20search_path%3D…` to `db/migrate.js`. The target is `stocksense_test`, schema `e2e_plan2`, which you drop afterwards. Then run the full suite. Expected: migrations apply; suite green.
- [ ] **Step 5: Commit** `feat: migrations for sigma_pct, investor net flows and interbank rates`.

### Task 4: Net-flow signals on the symbol detail and screener

**Files:**
- Create: `apps/api/src/market/netflows.js`, `apps/api/src/market/netflows.test.js`
- Modify: `apps/api/src/market/repository.js` (`readSymbol`, `screener`, `SCREENER_SORTS`, `sortScreener`), `apps/api/src/screener/repository.js` (sort allow-list), `openapi.yaml`
- Test: `apps/api/src/market/netflows-repo.test.js`

**Interfaces:**
- Produces `flowSignals(rows, closes, asOf) -> { asOf, foreign: Investor | null, proprietary: Investor | null, divergence: 'price_up_foreign_net_sell' | 'price_down_foreign_net_buy' | null }`.
  - Inputs, newest first:
    - `rows`: `{ trade_date, investor, buy_value, sell_value, net_value }`, at most 25 per investor;
    - `closes`: `{ trade_date, close }`, at least 21 rows;
    - `asOf`: the newest `trade_date` in `investor_netflows`.
  - `Investor = { net5: number | null, net20: number | null, ratio20: number | null, streak: { side: 'buy' | 'sell', sessions: number } | null }`. Values are in VND.
  - An investor is null when its newest row's date is not `asOf`.
  - `net5` needs 5 rows and `net20` needs 20, else null. `ratio20` is null when the 20-row gross is 0.
  - A zero net ends the streak, and a zero newest net gives `streak: null`.
  - Divergence follows the rule in the decisions table and uses the close 20 bars back.
- The detail gets `flows: flowSignals(...) | null`. Screener items get `foreignNet20: number | null`, and the sort key is `foreignNet20`, nulls last. All of it is loaded once per 300 s through `createTtlCache`, in parallel and fail-soft, exactly like `rsMap()`.

- [ ] **Step 1: Write the failing tests** (`netflows.test.js`):
  - `sums net5/net20 and the 20-session ratio`;
  - `counts a buy streak and stops at the first sign change`;
  - `ends the streak at a zero net`;
  - `nulls an investor whose newest row is stale`;
  - `nulls net20 with fewer than 20 rows`;
  - `flags price up with foreign net selling only past 2% and 5% ratio` (cases: 1.9% → null, 2% with ratio −5 → flag, 2% with ratio −4.9 → null).

  In `netflows-repo.test.js`:
  - `attaches flows on the detail with one load per cache window`;
  - `keeps detail and screener working when the flows query fails`;
  - `sorts null foreignNet20 last in both directions`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** One query feeds the cache:
  - `row_number() OVER (PARTITION BY symbol, investor ORDER BY trade_date DESC) <= 25` over `investor_netflows`;
  - `max(trade_date)` as `asOf`;
  - closes from `daily_prices` with `row_number() <= 21`, enabled symbols only.

  Document `flows` and `foreignNet20` in `openapi.yaml`.
- [ ] **Step 4: Run the full suite.** Expected: green.
- [ ] **Step 5: Commit** `feat(api): foreign and proprietary net-flow signals on symbol detail and screener`.

### Task 5: Interbank liquidity light on the market summary

**Files:**
- Create: `apps/api/src/market/interbank.js`, `apps/api/src/market/interbank.test.js`
- Modify: `apps/api/src/market/repository.js` (`summary()` at line 258), `openapi.yaml`

**Interfaces:**
- Produces `interbankLight(rows) -> { date, onRate, w1Rate, change, percentile, light: 'easy' | 'normal' | 'tight' | null } | null`.
  - Input `rows`: `{ trade_date, on_rate, w1_rate }`, newest first, at most 300.
  - Rows with a null `on_rate` are skipped. The first remaining row is "latest".
  - `change` is `latest - previous valid`, rounded to 2 decimals.
  - `percentile` is computed against at most 249 earlier valid rows and rounded.
  - The light is null below 60 earlier rows. With no valid row at all, the function returns null.
- `summary()` returns `interbank: interbankLight(...) | null`. The query is cached for 300 s and fail-soft.

- [ ] **Step 1: Write the failing tests**:
  - `skips rows without an overnight rate`;
  - `lights tight at the 80th percentile and easy at the 40th`;
  - `has no light under 60 earlier rows`;
  - `returns null with no valid row`;
  - `summary keeps working when the rates query fails` (repo-level, fake pool).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the full suite.** Expected: green.
- [ ] **Step 5: Commit** `feat(api): interbank liquidity light on the market summary`.

### Task 6: Web UI

**Files:**
- Modify: `apps/web/src/features/symbol-detail/SymbolQuickView.jsx`, `apps/web/src/components/forecast.jsx`, `apps/web/src/features/screener/ScreenerPage.jsx`, `apps/web/src/features/market-overview/OverviewPage.jsx`, `apps/web/src/styles/prototype.css`
- Modify: `packages/core/src/labels/forecast.js` for the copy constants, with tests in `forecast.test.js`.

**Interfaces:**
- Consumes `forecast.sigmaPct` and `volatilityRegime` (Task 3), `detail.flows` and `item.foreignNet20` (Task 4), and `summary.interbank` (Task 5).

**Copy (fixed):**
- **Squeeze chip** on `ForecastCard`, next to the volatility level:
  - text `volatilityRegime(...).text`;
  - title `σ̂ ở phân vị {pct} so với 250 phiên gần nhất của chính mã`.
- **Stats tab, "Dòng tiền" block:**
  - Placement: full width, below the RS block.
  - Rows: "Khối ngoại" and "Tự doanh".
  - Columns: "Ròng 5 phiên", "Ròng 20 phiên" (in tỷ đồng, one decimal, signed), "Tỷ lệ ròng 20 phiên" (%), and "Chuỗi" ("mua ròng 4 phiên liên tiếp" / "bán ròng 2 phiên liên tiếp" / "—").
  - Divergence note: "Giá tăng {x}% trong 20 phiên trong khi khối ngoại bán ròng" or "Giá giảm {x}% trong 20 phiên trong khi khối ngoại mua ròng".
  - Visible caption: `Nguồn: Finhay, đến phiên {asOf}. Tỷ lệ ròng = giá trị ròng / tổng giá trị mua và bán 20 phiên. Chỉ mô tả dòng tiền đã qua.`
- **Screener:** sortable column "KN ròng 20p (tỷ)". Add this sentence to the disclaimer: "KN ròng 20p là giá trị khối ngoại mua trừ bán 20 phiên gần nhất (nguồn Finhay)."
- **Overview card "Thanh khoản liên ngân hàng":**
  - a dot coloured by `light`;
  - `Lãi suất qua đêm {onRate}% ({change:+} điểm %) · 1 tuần {w1Rate}%`;
  - a light text:
    - `easy`: "Thấp so với 1 năm qua — thanh khoản hệ thống dồi dào";
    - `normal`: "Ở mức thường gặp trong 1 năm qua";
    - `tight`: "Cao so với 1 năm qua — thanh khoản hệ thống đang căng";
    - `null`: "Chưa đủ lịch sử để so sánh";
  - caption `Nguồn: NHNN qua Finhay, ngày {date}; phân vị {percentile} trong 250 phiên gần nhất.`
- Every block hides when its data is null.

- [ ] **Step 1: Write the failing test** for the copy constants (`FLOW_CAPTION`, `LIQUIDITY_TEXT`). It asserts the exact strings above and `not.toMatch(/MUA|BÁN/)`.
- [ ] **Step 2: Run, expect FAIL. Step 3: implement constants and components.**
- [ ] **Step 4: Run the full suite and do a check build.** Run `npx vite build --outDir <scratchpad>/webcheck` from `apps/web`. Expected: green, and the build succeeds.
- [ ] **Step 5: Commit** `feat(web): net flows, squeeze chip, interbank liquidity light`.

### Task 7: End-to-end check and deploy (owner OK required at handoff)

- [ ] **Step 1: End-to-end.**
  - Migrate the scratch schema `e2e_plan2` in `stocksense_test`, and seed `symbols` and recent `daily_prices` from prod.
  - From `AI_Core-flows`, run `stocksense_flows.main`-equivalent pushes and one `push_ranges` into the scratch schema.
  - Read them back through `createPostgresMarketRepository` (detail `FPT`, screener sorted by `foreignNet20`, summary). Script it inside `apps/api` and delete the script afterwards.
  - Expected:
    - FPT `flows.foreign.net20` equals the sum of the parquet's last 20 FPT foreign `netValue`;
    - `summary.interbank.date` is the newest parquet date with an overnight rate.
  - Drop the scratch schema.
- [ ] **Step 2: Deploy AI_Core.**
  - Back up the prod DB (`pg_dump -Fc` into `~/backups/stocksense-daily/stocksense-pre035-<time>.dump`).
  - Fast-forward `multimodal-decision` to `swing-flows` under `flock data/news/live.lock`.
  - Change the 15:40 Finhay cron line to `… -m ai_core.fusion.finhay && .venv/bin/python -m ai_core.fusion.stocksense_flows`, with output to the same log. Keep a crontab backup.
- [ ] **Step 3: Deploy StockSenseVN.**
  - Run `npm run db:migrate`, then run `stocksense_flows` once by hand.
  - Run `npm run build:web` and `systemctl --user restart stocksense-api`.
  - Verify with a read-only repository script against prod.
  - `sigma_pct` appears from the next forecast push (15:00–16:00 on a weekday). Old rows stay NULL, by the never-rewrite rule.
- [ ] **Step 4:** Update memory `production-stocksense-id-vn.md`, and report.
