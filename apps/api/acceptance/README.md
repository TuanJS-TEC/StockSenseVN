# Chat forecast cards: staging and acceptance

Staging is this worktree with its own `node_modules`, its own `.env` (git-ignored, API 3200, no outbound jobs) and the
database `stocksense_staging`. Never point it at `stocksense`: the scripts here refuse a target not ending in `_staging`.

```bash
sudo -u postgres createdb -O stocksense stocksense_staging   # once; the app role cannot create databases
npm run db:migrate && npm run db:seed:demo                   # demo accounts (db/seed-demo.js)
SOURCE_DATABASE_URL=… bash apps/api/acceptance/staging-data.sh   # market tables only, source is only read
npm run dev:api
(cd apps/web && npx vite --config vite.config.staging.js)     # http://localhost:5273, no --host
BASE=http://127.0.0.1:3200 CHAT_EMAIL=… CHAT_PASSWORD=… CASE=A node --env-file=.env apps/api/acceptance/chat-cards.mjs
```

Cases (staging data only):

- **A** data as served live (`FORECAST_MODEL_VERSION=rangecast-v2`).
- **B** older T+5: set `FORECAST_MODEL_VERSION=rangecast-v1` (v2 has one session only), restart, delete FPT's `t5` row of
  the newest v1 batch. T+5 then comes from an earlier batch, tagged stale.
- **C** missing T+5: delete every FPT `t5` row of `rangecast-v1`.

Afterwards reload the data, set `rangecast-v2` again and rerun A.

## Results

| Date | Check | Result |
|---|---|---|
| 2026-11-28 | Cards on real market data through `createPostgresMarketRepository`, read-only session, in process (no HTTP): 23 symbols x T+2/T+5 x rangecast-v2 and v1, plus FPT/HPG T+5 comparison | 92 cards, 0 errors; comparison correct on both. The checker rejected 5 tampered inputs |
| 2026-11-28 | Cases A, B, C over HTTP on `stocksense_staging`, Node 22.23.5, final code (add14e3) | all passed. B: one question gave T+2 from batch 190 (27/11, close 44,600) and a stale T+5 from batch 153 (26/11, close 44,500). C data asked as B failed, as it must |
| 2026-11-28 | Page-symbol context and invalid bodies over HTTP | as specified; 3 malformed `context` bodies got 422 (run before the review fixes); review-finding questions rechecked after them |
| — | Browser check of the page-symbol chip on :5273 | **not run**: left to a person (steps below) |

Use Node >= 22.12 (`package.json` engines).

## Browser check (manual)

Log in at `http://localhost:5273` as `trader@stocksense.vn` (password in `db/seed-demo.js`).

1. Select FPT, press "Mở Chat hỏi đáp" in the right column: a chip "Đang hỏi về FPT" appears.
2. Ask "Dự báo T+2 và T+5": two cards, on separate lines, starting "Mã FPT lấy từ trang đang xem."
3. Press "Bỏ", ask "Dự báo T+5?": the chat asks which symbol.
4. While on the chat page select HPG and press the button again: the chip changes to HPG.

`staging-data.sh` truncates with CASCADE: watchlists, plans and portfolio rows of the staging accounts are removed on reload.

## Calendar coverage (plan 2026-11-29-market-calendar-coverage)

`calendar.mjs` checks that the symbol page target, the chat card and the Trade Plan band give the same due date and status
for FPT (one calendar version), the SHS settlement status (SHS has no forecast), that 24–25/12/2026 are not in
`market_holidays`, and that chat answers come from `rule-based-1`.

```bash
# every psql line below reads the staging .env and refuses any other database
set -a; . ./.env; set +a; case "$DATABASE_URL" in *_staging) ;; *) echo 'refusing: not a _staging database'; exit 1 ;; esac
npm run db:migrate
# staging only: placeholder sources; on a real database the owner supplies both URLs
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v hose_2026_url='staging test only' -v vnx_halt_url='staging test only' -f db/calendar/2026-sources.sql
CHAT_EMAIL=trader@stocksense.vn CHAT_PASSWORD=… CASE=A node --env-file=.env apps/api/acceptance/calendar.mjs
```

Cases (restart the API after each data change: the calendar is cached for 10 minutes):

- **A** coverage 2026-01-01..2026-12-31 for HOSE and HNX.
- **B** (after the guard line above) `UPDATE market_calendar_coverage SET covers_to = '2026-11-30' WHERE covers_from = '2026-01-01'`: every target and the SHS settlement are
  `calendar_incomplete`, first unknown day 01/12/2026. Set `covers_to` back to `2026-12-31` afterwards.
- **C** add a halt on 30/11/2026 for FPT and SHS (`reason = 'staging case C'`): FPT targets and the SHS settlement are
  `symbol_exception`. Delete those rows afterwards and rerun A.

| Date | Check | Result |
|---|---|---|
| 2026-11-29 | Cases A, B, C, then A again, over HTTP on `stocksense_staging` (data date 27/11/2026, rangecast-v2) | all passed. A: FPT T+2 01/12/2026, T+5 04/12/2026 confirmed on every channel |
| 2026-11-29 | No model call path (`grep -rnE "1883\|chat/completions\|v1/responses\|bonsai"` over apps, packages, mobile) | no match; the shared LM Studio was left running |
| 2026-11-29 | Live instance (port 3100) | not touched: no migration, no restart |

The plan's case C used a copied batch dated 22/12/2026 for SHS; SHS, PVS and IDC are display-only (no forecast), so case C
uses a staging halt on 30/11 instead, which runs the same code path.

**Deploying to the live instance:** run `npm run db:migrate`, then `db/calendar/2026-sources.sql` with the owner's HOSE 2026
and VNX halt URLs, then restart the API on port 3100. Without the coverage rows every due date shows "chưa xác nhận".

## Chat 1b (plan `docs/superpowers/plans/2026-11-29-stocksense-chat-1b.md`, spec 2026-11-30)

```bash
BASE=http://127.0.0.1:3200 node --env-file=.env apps/api/acceptance/chat-quota.mjs    # quota and clientMessageId
BASE=http://127.0.0.1:3200 node --env-file=.env apps/api/acceptance/chat-access.mjs   # read-only role, two accounts
BASE=http://127.0.0.1:3200 node --env-file=.env apps/api/acceptance/chat-1b.mjs       # answer items, spec §8 table
```

Each refuses a database not ending in `_staging` and a port other than `API_PORT`, and removes the quota rows (and the
synthetic holdings of `chat-access.mjs`) it creates. `chat-access.mjs` exits 2 when `CHAT_MARKET_DATABASE_URL` is not set.

| Date | Check | Result |
|---|---|---|
| 2026-11-30 | `chat-cards.mjs` A, `calendar.mjs` A after the 1b changes, Node 22.23.5 | both passed |
| 2026-11-30 | `chat-quota.mjs`: sliding 60 s boundary (10 at hh:00:59, 11th at hh:01:00.5 → 429; admitted at hh:01:59.05), Vietnam day boundary (16:59:59Z → 429, 17:00Z → admitted), 10×200 then 429 over HTTP, two at once with one left (200 + 429), resend same id (same message, not counted), other payload (409), deleting the chat keeps the count | all passed |
| 2026-11-30 | `chat-access.mjs` without the role: analyst gets 404 reading, posting, replaying and deleting trader's chat; "Danh mục của tôi" shows only one's own synthetic holding; 7 kinds of data question answer | passed; **role checks not run** (role not created yet) |
| 2026-11-30 | `chat-access.mjs` with role `stocksense_chat_market_ro` on `stocksense_staging`, API restarted with `CHAT_MARKET_DATABASE_URL` | exit 0, all passed: role not superuser, no RLS bypass; denied `users`, `chat_messages`, `chat_admissions`, `portfolio_transactions` and writes (42501); reads the 15 market tables; account checks as before; the API holds connections as the role |
| 2026-11-30 | `chat-1b.mjs`: FPT T+2, HPG T+5 → 2 items; invalid symbol with page FPT; mixed advice blocked with the lookup note; bare FPT asks; unanswered part stored; news = first 3 of `/symbols/FPT/nlp-news`; admin log without content; in process on staging data: HPG T+5 missing → 4 items, no T+5 comparison; news read timed out → price kept, news `unavailable`; stale bands with unconfirmed calendar → own dates, no due session, no comparison | all passed. Staging `nlp_news` is empty, so the news case compared 0 = 0 |
| 2026-11-30 | Canary: one valid question, one 422 (too long), one 422 (bad context), each with its own `CANARY-<uuid>` | not found in the staging API log nor in `/var/log/postgresql/*.log` (`log_statement=none`, `log_parameter_max_length_on_error=0`). **Not checked:** proxy, APM, LM Studio, journald, backups |
| 2026-11-30 | TTL: a message at 90 days 1 minute is not returned by `GET …/messages` before the purge; `npm --workspace @stocksense/worker run chat:retention` deletes only it | passed |
| — | Browser check of the admin chat log and chat 429/409 messages on :5273 | **not run** |

### Putting 1b live (not done; for the project owner)

1. `npm run db:migrate` on the live database (029 parts, 030 request id and latency, 031 admissions, 032 retention job).
2. Read-only role: **done 2026-11-30** on `stocksense` (grants checked: reads the 15 market tables, denied `users`,
   `chat_messages`, `portfolio_transactions`, `journal_entries` and writes). The role is shared with staging (same
   cluster, same password), so at deploy only set
   `CHAT_MARKET_DATABASE_URL=postgresql://stocksense_chat_market_ro:<staging password>@127.0.0.1:5432/stocksense` in the
   live `.env` (`chmod 600`). To redo the grants: `sudo -u postgres psql -d stocksense -v ON_ERROR_STOP=1 -v password="$PW"
   < db/roles/chat-market-readonly.sql` (stdin, not `-f`).
3. Restart the API on 3100 and the admin job worker (`npm --workspace @stocksense/worker run admin-jobs:watch`).
4. Check that `chat.retention` is listed on the Jobs page and is queued on a non-trading day as well.
