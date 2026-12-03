# Swing Signals, Slice 1: Relative Strength vs VN30 and News Pulse Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show each symbol's 5- and 20-session strength against VN30 (rank 1–99) and a news-volume spike flag (24 h direct articles vs the symbol's own 30-day average, with the sentiment shift), in the symbol pop-up and the screener.

**Architecture:** Both features read only tables StockSense already has (`daily_prices`, `market_index_daily`, `nlp_news`). The SQL in `apps/api/src/market/repository.js` fetches raw rows. Two pure functions do the maths: `relativeStrength` in a new `relative-strength.js`, and `newsPulse` in the existing `nlp-news.js`. The repository attaches the results to the symbol detail and screener items. The web shows them in `SymbolQuickView` and `ScreenerPage`. No migration and no AI_Core change.

**Tech Stack:** Node 22, Fastify, `pg`, Vitest (root `vitest.config.js`), React (Vite).

**Spec:** The swing-trader feature list pasted on 2026-12-03 (groups 1–5). There is no design doc. This plan covers only the items in "Scope" below, and records why the others wait or are dropped.

## Scope

| Pasted item | Here? | Why |
|---|---|---|
| 3. Relative strength vs VN30 (5 & 20 sessions, rank 1–99) | **Yes** | `daily_prices` + `market_index_daily` (code `VN30`) are already synced |
| 4. News volume spike (24 h vs own 30-day mean + sentiment shift) | **Yes** | `nlp_news` is already pushed |
| 1. Position sizing from capital + risk % | Already exists | `calculateRiskReward` (`packages/core/src/calc/riskReward.js`, FR-M10-04) gives `max_quantity`, rounded to a 100-share lot |
| 1. Suggested SL/TP zones | **Dropped** | PRD RK-06: "hệ thống không điền sẵn vùng vào, cắt lỗ, mục tiêu"; `PlanBandPanel` already sets the user's own stop/target beside the T+2/T+5 bands (BR-M16-04) |
| 1. Touch probability | Not a dev task | A new probability claim needs an AI_Core evaluation first (the rangecast eval rules apply); then it gets its own plan |
| 1. Volatility regime / squeeze (<15th / >85th pct) | Plan 2 | AI_Core already computes the σ̂ percentile in `rangecast.risk_level` (cuts 30/70) but does not push it: needs a `forecast_ranges` column + `push_ranges` change |
| 2. Foreign/prop flow ratio, streaks, divergence | Plan 2 | Data is only in `AI_Core/data/finhay/netflows.parquet`: needs a table + push |
| 3. Interbank liquidity light | Plan 2 | Data is only in `AI_Core/data/finhay/interbank_vn.parquet`: same push |
| 4. Event risk flag (GDKHQ, ĐHCĐ, upcoming BCTC) | Plan 3 | `ai_core.prices.events` cron is not installed (2 snapshots only); quarterly publish dates are in `data/reference/bctc_quarter_vci*.parquet` |
| 5. Fundamental quick tags (YoY, margin, P/E-P/B band) | Plan 3 | Statements use VCI codes (`bsa1…`), so the fields must be mapped first; the `financial_reports` table is designed but not migrated |

## Global Constraints

- Node `>=22.12.0`; run tests with the root `npx vitest run <file>`.
- UI copy is Vietnamese and never uses "MUA" / "BÁN" (PRD §325, RK-06). RS is a ranking of past moves, not a recommendation.
- The rank universe is every `is_enabled` symbol with prices, VN30-listed or not. The UI caption says so.
- Benchmark: the VN30 index close from `market_index_daily WHERE code = 'VN30'`, not an average of member stocks.
- News pulse counts only `relation = 'direct'` articles. Sentiment = mean of `p_pos - p_neg` over articles with `uncertain = false`.
- The branch `feature/tuanhm-work` has unrelated uncommitted changes (`Jenkinsfile`, `news-hub.js`, `server.js`, `sse.js`). Stage only the files each task names. Never use `git add -A`.
- API dev server: test on port 3001 and web on 5174 (3100/5173 are the owner's running instances).

## Review Focus

1. **A dividend or split inside the window.** A stock dividend shows as a fake 20–30% drop. Use `adj_close` when both endpoint rows have it, and `close` otherwise (Task 1 test `uses adjusted closes only when both ends have them`).
2. **Stale symbol.** If a symbol's newest bar is older than VN30's newest date, it gets all-null RS and is left out of every rank (Task 1 test `nulls a symbol whose newest bar is older than VN30`).
3. **VN30 missing one of the symbol's dates** (index sync gap). Excess for that horizon is null, never measured against a different date (Task 1 test `nulls the horizon when VN30 lacks an endpoint date`).
4. **Null RS in the screener sort.** It must sort last in both directions, not count as 0 (Task 2 test `sorts null rs20 last in both directions`).
5. **A quiet symbol with no news in 30 days gets 3 articles.** Expect spike = true, ratio = null, and no division by zero. With 2 articles, no spike (Task 3 tests).

---

### Task 1: Pure relative-strength computation

**Files:**
- Create: `apps/api/src/market/relative-strength.js`
- Test: `apps/api/src/market/relative-strength.test.js`

**Interfaces:**
- Produces:
  - `percentileRank(value: number, values: number[]) -> number | null`: `null` when `values.length < 2`, else `1 + Math.round(98 * values.filter((x) => x < value).length / (values.length - 1))`.
  - `relativeStrength(bars: Row[], vn30: Row[]) -> Map<string, { asOf: string, excess5: number|null, excess20: number|null, rs5: number|null, rs20: number|null }>`
    - `bars` rows: `{ symbol, n, trade_date: 'YYYY-MM-DD', close, adj_close }`. `n` is the 1-based bar index, newest first; only `n ∈ {1, 6, 21}` are passed. Numerics may be strings (pg) and go through `Number`.
    - `vn30` rows: `{ trade_date, close }`.
    - Horizon h ∈ {5, 20}: end = row n=1, start = row n=h+1. Price = `adj_close` if both endpoints have it, else `close`. Symbol return minus VN30 return over the same two dates, × 100, rounded to 2 decimals.
    - A symbol with no n=1 row gets no map entry, and rows with a missing `trade_date` or `n` are ignored. It must not throw.
    - Null excess when the start row is missing, or VN30 lacks either date. All four values are null when the symbol's n=1 date < newest VN30 date. `asOf` is the symbol's n=1 date.
    - `rs5` / `rs20` = `percentileRank` among that horizon's non-null excesses.

- [ ] **Step 1: Write the failing tests**

```js
import { describe, expect, it } from 'vitest';
import { percentileRank, relativeStrength } from './relative-strength.js';

const D1 = '2026-12-02', D6 = '2026-11-25', D21 = '2026-11-04';
const bar = (symbol, n, trade_date, close, adj_close = null) => ({ symbol, n, trade_date, close: String(close), adj_close: adj_close == null ? null : String(adj_close) });
const vn30 = [{ trade_date: D1, close: '1050' }, { trade_date: D6, close: '1000' }, { trade_date: D21, close: '1000' }];

describe('percentileRank', () => {
  it('spreads 1..99 and gives ties the same rank', () => {
    expect([1, 2, 3].map((v) => percentileRank(v, [1, 2, 3]))).toEqual([1, 50, 99]);
    expect([5, 5, 9].map((v) => percentileRank(v, [5, 5, 9]))).toEqual([1, 1, 99]);
    expect(percentileRank(4, [4])).toBeNull();
  });
});

describe('relativeStrength', () => {
  const bars = [
    bar('A', 1, D1, 110), bar('A', 6, D6, 100), bar('A', 21, D21, 100),
    bar('B', 1, D1, 100), bar('B', 6, D6, 100), bar('B', 21, D21, 100),
    bar('C', 1, D1, 120), bar('C', 6, D6, 100), bar('C', 21, D21, 80),
    bar('D', 1, D6, 100), bar('D', 6, '2026-11-18', 90), bar('D', 21, '2026-10-28', 90),
  ];
  it('measures excess return over VN30 and ranks it', () => {
    const rs = relativeStrength(bars, vn30);
    expect(rs.get('A')).toEqual({ asOf: D1, excess5: 5, excess20: 5, rs5: 50, rs20: 50 });
    expect(rs.get('B')).toMatchObject({ excess5: -5, excess20: -5, rs5: 1, rs20: 1 });
    expect(rs.get('C')).toMatchObject({ excess5: 15, excess20: 45, rs5: 99, rs20: 99 });
  });
  it('nulls a symbol whose newest bar is older than VN30', () => {
    expect(relativeStrength(bars, vn30).get('D')).toEqual({ asOf: D6, excess5: null, excess20: null, rs5: null, rs20: null });
  });
  it('uses adjusted closes only when both ends have them', () => {
    const rs = relativeStrength([bar('E', 1, D1, 90, 108), bar('E', 6, D6, 100, 100), bar('E', 21, D21, 100)], vn30);
    expect(rs.get('E')).toMatchObject({ excess5: 3, excess20: -15 });
  });
  it('nulls the horizon when VN30 lacks an endpoint date', () => {
    const rs = relativeStrength([bar('F', 1, D1, 110), bar('F', 6, D6, 100), bar('F', 21, '2026-11-03', 100)], vn30);
    expect(rs.get('F')).toMatchObject({ excess5: 5, excess20: null, rs20: null });
  });
  it('nulls a horizon without enough history', () => {
    expect(relativeStrength([bar('G', 1, D1, 110), bar('G', 6, D6, 100)], vn30).get('G')).toMatchObject({ excess20: null });
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run apps/api/src/market/relative-strength.test.js`
Expected: FAIL, "Failed to resolve import ./relative-strength.js"

- [ ] **Step 3: Implement `percentileRank` and `relativeStrength` in `apps/api/src/market/relative-strength.js`**

Group bars by symbol into `{1: row, 6: row, 21: row}`, and build a `Map(date → Number(close))` from `vn30`. The newest VN30 date is the max `trade_date` string (ISO dates compare as strings). Rank in a second pass, after all excesses are known.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run apps/api/src/market/relative-strength.test.js`
Expected: PASS (6 tests)

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/market/relative-strength.js apps/api/src/market/relative-strength.test.js
git commit -m "feat(api): relative strength vs VN30, 5 and 20 sessions, rank 1-99"
```

---

### Task 2: Relative strength in symbol detail and screener

**Files:**
- Modify: `apps/api/src/market/repository.js` (`createPostgresMarketRepository`: `readSymbol` ~L165, `screener` ~L270; `SCREENER_SORTS` / `sortScreener` ~L502)
- Modify: `apps/api/src/screener/repository.js:62` (sort allow-list)
- Modify: `openapi.yaml:463` (sort enum) and the symbol schema near `:1865`
- Test: `apps/api/src/market/relative-strength-repo.test.js` (new)

**Interfaces:**
- Consumes: `relativeStrength(bars, vn30)` from Task 1; `createTtlCache` from `./ttl-cache.js`.
- Produces:
  - Symbol detail field `relativeStrength: { asOf, excess5, excess20, rs5, rs20 } | null`. Null when the symbol is not in the map.
  - Screener item field `rs20: number | null`; the screener `sort` accepts `'rs20'`.
  - `export function sortScreener(items, { sort, direction })`, now exported for the test.

- [ ] **Step 1: Write the failing tests**

```js
import { describe, expect, it } from 'vitest';
import { createPostgresMarketRepository, sortScreener } from './repository.js';
import { validateScreenerFilters } from '../screener/repository.js';

describe('rs20 in the screener', () => {
  const items = [{ symbol: 'A', rs20: 40 }, { symbol: 'B', rs20: null }, { symbol: 'C', rs20: 90 }];
  it('sorts null rs20 last in both directions', () => {
    expect(sortScreener(items, { sort: 'rs20', direction: 'desc' }).map((i) => i.symbol)).toEqual(['C', 'A', 'B']);
    expect(sortScreener(items, { sort: 'rs20', direction: 'asc' }).map((i) => i.symbol)).toEqual(['A', 'C', 'B']);
  });
  it('accepts rs20 as a sort key', () => {
    expect(validateScreenerFilters({ sort: 'rs20' }).sort).toBe('rs20');
  });
});

describe('relativeStrength on the symbol detail', () => {
  it('attaches the symbol entry and loads the price rows once per cache window', async () => {
    let rsLoads = 0;
    const symbolRow = { symbol: 'A', name: 'x', exchange: 'HOSE', industry: null, analysis_enabled: false, indices: [], close_price: 110, price_date: '2026-12-02', price_source: 'ssi', change_percent: 0 };
    const pool = { query: async (sql) => {
      if (sql.includes('rs_bars')) { rsLoads += 1; return { rows: [
        { symbol: 'A', n: 1, trade_date: '2026-12-02', close: '110', adj_close: null },
        { symbol: 'A', n: 6, trade_date: '2026-11-25', close: '100', adj_close: null }] }; }
      if (sql.includes("code = 'VN30'")) return { rows: [{ trade_date: '2026-12-02', close: '1050' }, { trade_date: '2026-11-25', close: '1000' }] };
      if (sql.includes('recent_news')) return { rows: [{ market_date: '2026-12-02', recent_news: 0, news_tracked: false }] };
      return { rows: [symbolRow] };
    } };
    const repo = createPostgresMarketRepository(pool, { modelVersion: null });
    expect((await repo.symbol('A')).relativeStrength).toMatchObject({ excess5: 5, rs5: null });
    await repo.symbol('A');
    expect(rsLoads).toBe(1);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run apps/api/src/market/relative-strength-repo.test.js`
Expected: FAIL, "sortScreener is not exported" / "Invalid sort."

- [ ] **Step 3: Implement**

- In `createPostgresMarketRepository`, add `const rsCache = createTtlCache({ maxEntries: 1 })` and `const rsMap = () => rsCache.get('rs', loadRs, 300_000)`. `loadRs` runs these two queries in parallel and returns `relativeStrength(bars, vn30)`:

```sql
-- rs_bars: newest-first bar index per enabled symbol; 90 calendar days covers 21 sessions across Tết
WITH rs_bars AS (SELECT p.symbol, p.trade_date::text AS trade_date, p.close, p.adj_close,
    row_number() OVER (PARTITION BY p.symbol ORDER BY p.trade_date DESC)::int AS n
  FROM daily_prices p JOIN symbols s ON s.symbol = p.symbol AND s.is_enabled
  WHERE p.trade_date > timezone('Asia/Ho_Chi_Minh', now())::date - 90)
SELECT * FROM rs_bars WHERE n IN (1, 6, 21)
```
```sql
SELECT trade_date::text AS trade_date, close FROM market_index_daily
WHERE code = 'VN30' AND trade_date > timezone('Asia/Ho_Chi_Minh', now())::date - 90
```

- `readSymbol` returns `{ ...item, relativeStrength: (await rsMap()).get(item.symbol) ?? null, dataFlags, dataStatus }`. `screener` adds `rs20: map.get(row.symbol)?.rs20 ?? null` to each item.
- `SCREENER_SORTS.rs20 = 'rs20'`. `sortScreener`: when either value is null, the null goes last regardless of `factor`. Export it.
- Add `'rs20'` to the sort allow-list in `validateScreenerFilters`, and to the `openapi.yaml` sort enum. Add `relativeStrength` and `rs20` to the symbol/screener schemas, with the description "Excess % vs VN30 index over 5/20 sessions; rs = rank 1–99 among enabled StockSense symbols".

- [ ] **Step 4: Run the tests to verify they pass, then the whole API suite**

Run: `npx vitest run apps/api/src/market/relative-strength-repo.test.js && npx vitest run apps/api`
Expected: PASS. The existing `news-flags.test.js` still passes: its fake pool answers the rs queries with `[symbolRow]`, which have no `n`, so they yield an empty map.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/market/repository.js apps/api/src/market/relative-strength-repo.test.js apps/api/src/screener/repository.js openapi.yaml
git commit -m "feat(api): relative strength on symbol detail and rs20 screener column"
```

---

### Task 3: News pulse on the symbol detail

**Files:**
- Modify: `apps/api/src/market/nlp-news.js` (add `newsPulse`)
- Modify: `apps/api/src/market/repository.js` (`readSymbol` flags query ~L171)
- Modify: `openapi.yaml` (symbol schema `dataFlags` neighbour)
- Test: `apps/api/src/market/nlp-news.test.js`, `apps/api/src/market/news-flags.test.js`

**Interfaces:**
- Produces:
  - `newsPulse(row: { count_24h, count_30d, sentiment_24h, sentiment_30d }) -> { count24h: number, dailyMean30d: number, ratio: number|null, sentimentShift: number|null, spike: boolean } | null`
    - `null` when `count_24h == null`.
    - `dailyMean30d = round2(count_30d / 30)`. `ratio = dailyMean30d > 0 ? round1(count24h / dailyMean30d) : null`.
    - `sentimentShift = both sentiments non-null ? round2(sentiment_24h - sentiment_30d) : null`.
    - `spike = count24h >= 3 && (dailyMean30d === 0 || count24h >= 3 * dailyMean30d)`.
  - Symbol detail field `newsPulse` (above shape, or `null` when the symbol's news is not tracked).

- [ ] **Step 1: Write the failing tests** (append to `nlp-news.test.js`)

```js
import { newsPulse } from './nlp-news.js';

describe('newsPulse', () => {
  it('flags a quiet symbol that suddenly has 3 articles', () => {
    expect(newsPulse({ count_24h: 3, count_30d: 1, sentiment_24h: 0.4, sentiment_30d: 0.1 }))
      .toEqual({ count24h: 3, dailyMean30d: 0.03, ratio: 100, sentimentShift: 0.3, spike: true });
  });
  it('does not flag a busy symbol at its usual pace', () => {
    expect(newsPulse({ count_24h: 10, count_30d: 180, sentiment_24h: null, sentiment_30d: 0.2 }))
      .toEqual({ count24h: 10, dailyMean30d: 6, ratio: 1.7, sentimentShift: null, spike: false });
  });
  it('flags 3 articles after a silent month without dividing by zero', () => {
    expect(newsPulse({ count_24h: 3, count_30d: 0, sentiment_24h: null, sentiment_30d: null })).toMatchObject({ ratio: null, spike: true });
  });
  it('needs at least 3 articles for a spike', () => {
    expect(newsPulse({ count_24h: 2, count_30d: 0, sentiment_24h: null, sentiment_30d: null }).spike).toBe(false);
  });
  it('is null without counts', () => { expect(newsPulse({})).toBeNull(); });
});
```

Append to `news-flags.test.js`:

```js
it('carries the news pulse for a tracked symbol and null for an untracked one', async () => {
  const tracked = await detail({ latest_session: null, recent_news: 4, news_tracked: true, count_24h: 3, count_30d: 0, sentiment_24h: null, sentiment_30d: null });
  expect(tracked.newsPulse).toMatchObject({ count24h: 3, spike: true });
  const untracked = await detail({ latest_session: null, recent_news: 0, news_tracked: false, count_24h: 3, count_30d: 0 });
  expect(untracked.newsPulse).toBeNull();
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run apps/api/src/market/nlp-news.test.js apps/api/src/market/news-flags.test.js`
Expected: FAIL, "newsPulse is not a function" / `newsPulse` undefined

- [ ] **Step 3: Implement**

- `newsPulse` in `nlp-news.js`, as in Interfaces.
- In `readSymbol`, turn the flags query into `SELECT <existing three scalar subselects>, pulse.* FROM (<pulse>) pulse`, where `<pulse>` is:

```sql
SELECT count(*) FILTER (WHERE published_at >= now() - interval '24 hours')::int AS count_24h,
  count(*) FILTER (WHERE published_at < now() - interval '24 hours')::int AS count_30d,
  avg(p_pos - p_neg) FILTER (WHERE published_at >= now() - interval '24 hours' AND NOT uncertain) AS sentiment_24h,
  avg(p_pos - p_neg) FILTER (WHERE published_at < now() - interval '24 hours' AND NOT uncertain) AS sentiment_30d
FROM nlp_news WHERE symbol = $1 AND relation = 'direct' AND published_at >= now() - interval '31 days'
```

- Return `newsPulse: newsTracked ? newsPulse(flags[0]) : null` beside `dataFlags`. Add it to `openapi.yaml`.

- [ ] **Step 4: Run the tests to verify they pass, then the whole API suite**

Run: `npx vitest run apps/api`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/market/nlp-news.js apps/api/src/market/nlp-news.test.js apps/api/src/market/repository.js apps/api/src/market/news-flags.test.js openapi.yaml
git commit -m "feat(api): news pulse, 24h direct articles vs own 30-day mean with sentiment shift"
```

---

### Task 4: Show RS and news pulse in the web

**Files:**
- Modify: `apps/web/src/features/symbol-detail/SymbolQuickView.jsx` (stats tab ~L284, news tab ~L313)
- Modify: `apps/web/src/features/screener/ScreenerPage.jsx` (header ~L121, row ~L127, sort select ~L106, empty-row `colSpan`)

**Interfaces:**
- Consumes: `detail.relativeStrength`, `detail.newsPulse` (Tasks 2–3), screener `item.rs20`, sort key `'rs20'`. All may be `null` or absent (fixture mode), so read them with `?.`.

- [ ] **Step 1: Stats tab.** Add a fourth `<dl className="kv">`, shown only when `detail.relativeStrength`, with the exact copy:
  - `<dt title="Xếp hạng 1–99 mức tăng/giảm so với chỉ số VN30 trong các mã StockSense theo dõi; 99 = mạnh nhất">RS 5 phiên</dt><dd className="num">{rs5 ?? '—'} · {formatPercent(excess5)} so với VN30</dd>`
  - the same row for `RS 20 phiên` with `rs20` / `excess20`
  - `<dt>Tính đến</dt><dd className="num">{formatDate(asOf)}</dd>`

  Use the file's existing `signClass` on the excess.

- [ ] **Step 2: News tab.** Above the list, when `detail.newsPulse`, add:
  `<p className="small">24 giờ qua: {count24h} tin trực tiếp · TB 30 ngày {dailyMean30d}/ngày{ratio != null && ` (gấp ${ratio} lần)`}{sentimentShift != null && ` · cảm xúc ${sentimentShift > 0 ? 'tích cực hơn' : 'tiêu cực hơn'} ${Math.abs(sentimentShift)}`} {spike && <span className="chip hold">Tin đột biến</span>}</p>`

  Skip the sentiment clause when `sentimentShift === 0`.

- [ ] **Step 3: Screener.** Add a sortable header `<th className="r hide-sm"><button … onClick={() => sortBy('rs20')}>RS 20{sortMark('rs20')}</button></th>` after `GTGD TB20`. The cell shows `item.rs20 ?? '—'`. Add `RS 20 phiên cao → thấp` (`rs20:desc`) to the sort `<select>`. Raise the empty-row `colSpan` from 7 to 8.

- [ ] **Step 4: Verify in the app**

Run: `npm run build:web`. Expected: build succeeds.
Start the API on 3001 and vite on 5174 against the dev DB, then check:
- Open the quick view for FPT → Thống kê: RS rows show numbers 1–99 and a date.
- Tin tức: the pulse line is shown.
- A display-only symbol shows no RS block, or "—" values, and no error.
- Screener → click "RS 20" twice: nulls stay at the bottom both times.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/symbol-detail/SymbolQuickView.jsx apps/web/src/features/screener/ScreenerPage.jsx
git commit -m "feat(web): RS vs VN30 in the symbol pop-up and screener, news pulse line"
```
