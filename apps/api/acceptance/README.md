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
| — | Cases A, B, C over HTTP on staging | **not run yet** (`stocksense_staging` missing on 2026-11-28) |
| — | Browser check of the page-symbol chip on :5273 | **not run yet** |
