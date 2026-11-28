# Chat thẻ dự báo (lát cắt Giai đoạn 1a) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trên staging, chat trả thẻ dự báo T+2/T+5 khớp đúng bản ghi website phục vụ, so sánh được hai mã, giải thích dải giá từ FAQ, hoàn toàn không gọi LLM.

**Architecture:** Giữ chat theo luật trong `apps/api`. Thêm ba module thuần (đọc câu hỏi, thẻ dự báo, FAQ) và một nhánh định tuyến trong `assistant.js`. Dữ liệu đọc bằng `market.symbol` và `market.calendar`, đúng đường trang mã dùng.

**Tech Stack:** Node 22 (ESM), Fastify 5, PostgreSQL 18, React/Vite, vitest 5. Không thêm dependency.

**Spec:** `docs/superpowers/specs/2026-11-28-stocksense-chat-llm-design.md` (trong repo AI_Core). Đọc cả hai trước khi làm.

**Thư mục làm việc:** mọi đường dẫn mã bên dưới tính từ `/home/administrator/TLS/tuanhm@linux/StockSenseVN-chat` (tạo ở Task 1).

## Global Constraints

- **Không sửa bất cứ gì trong `../StockSenseVN`.** API ở đó chạy `node --watch`, web chạy dev server: sửa file là đổi bản đang chạy. Không ghi vào database `stocksense`.
- Không đổi pipeline Rangecast/AI_Core. Không thêm dịch vụ, `pgvector`, tóm tắt tin.
- Không có mã gọi LLM trong lát này (cả hai cờ LLM coi như tắt).
- Mọi số trên thẻ lấy từ bản ghi của chính dải đó: `dataDate`, `batchId`, `modelVersion`, `baseClose`.
- Độ rộng dải = `(highPct − lowPct) × 100`, điểm phần trăm, tính từ số thô, làm tròn 0,1.
- Mức biến động ghi kèm "so với lịch sử của chính mã này"; **không bao giờ** xuất hiện trong câu so sánh.
- Câu 80% nguyên văn: `Dải này được thiết kế với mức bao phủ mục tiêu 80%; đây không phải tỷ lệ đã quan sát hay bảo đảm cho dự báo này.`
- Không đưa số đo 74,3% / 56,7% vào chat trong lát này.
- Câu trộn dữ liệu và xin lời khuyên: **giữ chặn cả câu**. Không sửa `ORDER_PATTERNS`, `REFUSAL`, nhánh dữ liệu cá nhân.
- Ca nghiệm thu: một lượt hỏi nhiều cặp mã–kỳ hạn trả một mục cho mỗi cặp, kể cả cặp thiếu.
- Test: `npx vitest run`. Mốc hiện tại ở bản đang chạy: 32 tệp, 207 test đạt.
- Bước commit chỉ chạy khi chủ dự án đã cho phép commit trên nhánh `feature/chat-cards`. Không push.

## Review Focus

1. Đang ở ngữ cảnh FPT, gõ câu không có từ khóa dữ liệu ("giảm vậy bắt đáy được chưa?"): không được trả thẻ hay giá FPT (Task 5).
2. Đang ở ngữ cảnh FPT, hỏi "Danh mục của tôi", "VN-Index hôm nay?", "T+5 là gì?": không bị ngữ cảnh kéo sang FPT (Task 5).
3. Mã viết thường không nhận ra được khi có ngữ cảnh: câu trả lời phải nói rõ đã lấy mã từ trang đang xem (Task 5).
4. Một mã nhắc hai lần ("FPT T+2 và FPT T+5"): không nhân đôi thẻ (Task 3).
5. Đòi so sánh nhưng chỉ có một mã: hiện thẻ và nói cần hai mã, không tự chọn mã thứ hai (Task 5).

## File Structure

| Tệp | Trách nhiệm |
|---|---|
| `apps/api/src/chat/forecast-cards.js` (mới) | Dựng, so sánh và viết thẻ dự báo; hàm thuần |
| `apps/api/src/chat/question.js` (mới) | Lấy mã và kỳ hạn từ câu hỏi; hàm thuần |
| `apps/api/src/chat/faq.js` (mới) | Kho FAQ và cổng duyệt |
| `apps/api/src/chat/assistant.js` | Định tuyến; thay hàm `forecast()` cũ |
| `apps/api/src/chat/repository.js`, `apps/api/src/server.js`, `openapi.yaml` | Nhận `context.symbol` |
| `packages/core/src/labels/forecast.js`, `apps/web/src/components/forecast.jsx` | Dùng chung cách viết phần trăm |
| `apps/web/src/features/chat/context.js` (mới), `ChatPage.jsx`, `FocusShell.jsx`, `realApi.js`, `mockApi.js` | Truyền ngữ cảnh mã |
| `apps/api/acceptance/` (mới) | Nạp dữ liệu staging, chạy nghiệm thu. Không đặt tên `scripts/` vì `.gitignore` bỏ qua tên đó |

---

### Task 1: Dựng staging tách khỏi bản đang chạy

**Files:** Create `../StockSenseVN-chat/` (worktree), `.env`, `apps/web/vite.config.staging.js`, `apps/api/acceptance/staging-data.sh`

**Interfaces:** Produces: API `http://127.0.0.1:3200`, web `http://localhost:5273`, database `stocksense_staging`; `apps/api/acceptance/staging-data.sh` chạy lại được để nạp lại bảng thị trường.

- [ ] **Step 1: Ghi dấu bản đang chạy.** Trong `../StockSenseVN`: lưu đầu ra `git status --short`, `git diff HEAD | sha256sum` và PID của `src/server.js` vào scratchpad.
- [ ] **Step 2: Tạo worktree và mang theo phần chưa commit.** Bản đang chạy cần các thay đổi chưa commit (có migration 026, 027).

```bash
cd "/home/administrator/TLS/tuanhm@linux/StockSenseVN"
git worktree add ../StockSenseVN-chat -b feature/chat-cards HEAD
git diff --binary HEAD | git -C ../StockSenseVN-chat apply --binary
git ls-files --others --exclude-standard -z | grep -zv '^\.vscode/' | xargs -0 -I{} cp --parents "{}" ../StockSenseVN-chat/
```

- [ ] **Step 3: Cài gói riêng và chạy test mốc.** Run trong worktree: `npm ci && npx vitest run`. Expected: `32 passed`, `207 passed`. Không dùng chung `node_modules` (liên kết workspace sẽ trỏ về bản đang chạy). Kiểm: `readlink -f node_modules/@stocksense/core` phải nằm trong `StockSenseVN-chat`.
- [ ] **Step 4: Commit mốc (cần phép riêng).** Phần này là công việc chưa commit **không thuộc tính năng này**: commit riêng, thông điệp `chore: baseline of uncommitted live work (not part of chat cards)`. Nếu không được phép, bỏ qua và ở các task sau chỉ `git add` đúng tệp của tính năng; riêng `packages/core/src/labels/forecast.js` khi đó sẽ lẫn hai phần, phải báo lại.
- [ ] **Step 5: Chủ dự án tạo database** (role ứng dụng không có `CREATEDB`). Nhờ gõ trong phiên: `! sudo -u postgres createdb -O stocksense stocksense_staging`
- [ ] **Step 6: Viết `.env` của worktree từ đầu**, không chép `.env` đang chạy. Chỉ gồm: `DATABASE_URL` (URL đang chạy, đổi tên database thành `stocksense_staging`; không in ra màn hình), `API_PORT=3200`, `API_HOST=127.0.0.1`, `PUBLIC_APP_URL=http://localhost:5273`, `PRICE_CATCHUP=off`, `LIVE_BOARD_INTERVAL_MS=0`, `DNSE_CHART_ENABLED=false`, `FORECAST_MODEL_VERSION=rangecast-v2`, `CHAT_FAQ_DRAFTS=on`, `VITE_UI_THEME=focus`. Không có SMTP, Telegram. Sau đó `chmod 600 .env`.
- [ ] **Step 7: `vite.config.staging.js`:** lấy `vite.config.js` làm gốc, `server.port` 5273, `strictPort: true`, proxy `/api` → `http://127.0.0.1:3200`. Không dùng `--host`.
- [ ] **Step 8: Viết `apps/api/acceptance/staging-data.sh`.** `set -euo pipefail`; đọc URL staging từ `.env` của worktree và URL nguồn từ biến `SOURCE_DATABASE_URL`. **Từ chối chạy nếu tên database đích không kết thúc bằng `_staging`.** Việc: `TRUNCATE symbols, market_batches, market_holidays, market_index_daily CASCADE` trên đích, rồi

```bash
pg_dump "$SOURCE_DATABASE_URL" --data-only -t symbols -t daily_prices -t market_batches -t forecast_ranges \
  -t market_summary -t market_holidays -t market_index_daily -t index_memberships \
  | psql "$TARGET" -v ON_ERROR_STOP=1 --single-transaction -q
```

Không chép bảng người dùng, chat, danh mục.
- [ ] **Step 9: Migrate, tạo tài khoản demo, nạp dữ liệu.** `npm run db:migrate && npm run db:seed:demo && SOURCE_DATABASE_URL=… bash apps/api/acceptance/staging-data.sh`. Kiểm: số dòng `forecast_ranges` bằng nguồn; `chat_messages` bằng 0. Nếu migrate lỗi, dừng và báo; không sửa migration đã áp dụng.
- [ ] **Step 10: Chạy và kiểm.** `npm run dev:api` và `cd apps/web && npx vite --config vite.config.staging.js`. Đọc log khởi động: không có tác vụ gọi SSI, DNSE, email, Telegram. Đăng nhập `trader@stocksense.vn` (mật khẩu theo `db/seed-demo.js`), `GET /api/v1/symbols/FPT` có `forecasts.t2.batchId`.
- [ ] **Step 11: Xác nhận bản đang chạy không đổi:** ba giá trị ở Step 1 giữ nguyên.
- [ ] **Step 12: Commit** `apps/api/acceptance/staging-data.sh`, `apps/web/vite.config.staging.js` — `chore: staging setup for chat work`.

---

### Task 2: Thẻ dự báo

**Files:** Create `apps/api/src/chat/forecast-cards.js`, `apps/api/src/chat/forecast-cards.test.js`; Modify `packages/core/src/labels/forecast.js` (thêm export), `apps/web/src/components/forecast.jsx:7-9` (dùng export đó)

**Interfaces:**
- Produces trong `@stocksense/core/labels`: `signedPct(fraction: number): string` (chuyển nguyên hàm `signed` của `forecast.jsx`).
- Produces trong `forecast-cards.js`:
  - `BAND_NOTE: string`
  - `buildCard({ symbol, horizon: 't2'|'t5', detail, holidays: string[] }): Card`. `detail` là kết quả `market.symbol`.
  - `Card = { symbol, horizon, status: 'ok'|'stale'|'missing'|'not_modelled', dataDate, dueDate, baseClose, prices: {low,high}|null, lowPct, highPct, widthPp, coverage, riskLevel, batchId, modelVersion }`, trường không có giá trị là `null`.
  - `renderCard(card): string`, `cardCitation(card): {type:'forecast', label, date, path, ref} | null`

- [ ] **Step 1: Viết test thất bại**

```js
import { describe, it, expect } from 'vitest';
import { BAND_NOTE, buildCard, renderCard, cardCitation } from './forecast-cards.js';

const HOLIDAYS = ['2026-11-24'];
const band = (lowPct, highPct, extra = {}) => ({ riskLevel: 'high', range: { lowPct, highPct, coverage: 0.8 },
  dataDate: '2026-11-27', baseClose: 44600, stale: false, batchId: 205, modelVersion: 'rangecast-v2', ...extra });
const FPT = { symbol: 'FPT', analysisEnabled: true, forecasts: { t2: band(-0.046293, 0.042878), t5: band(-0.075127, 0.065002) } };
const card = (horizon, detail = FPT, holidays = HOLIDAYS) => buildCard({ symbol: 'FPT', horizon, detail, holidays });

describe('forecast card', () => {
  it('shows every field from that band', () => {
    const c = card('t2');
    expect(c).toMatchObject({ status: 'ok', dataDate: '2026-11-27', dueDate: '2026-12-01', baseClose: 44600, widthPp: 8.9, batchId: 205, modelVersion: 'rangecast-v2' });
    const text = renderCard(c);
    for (const part of ['FPT T+2: Biến động cao', 'so với lịch sử của chính mã này', '−4,6% đến +4,3%', '8,9 điểm %',
      '42.535', '46.512', '44.600', '27/11/2026', '1/12/2026']) expect(text).toContain(part);
    expect(text).not.toContain('\n\n');
    expect(cardCitation(c)).toMatchObject({ type: 'forecast', ref: 'forecast:205/FPT/t2', date: '2026-11-27', path: '/symbols/FPT' });
  });
  it('keeps an older band with its own metadata', () => {
    const old = { ...FPT, forecasts: { t2: FPT.forecasts.t2, t5: band(-0.07, 0.06, { dataDate: '2026-11-26', batchId: 153, baseClose: 44500, stale: true }) } };
    const c = card('t5', old);
    expect(c).toMatchObject({ status: 'stale', dataDate: '2026-11-26', batchId: 153, baseClose: 44500 });
    expect(renderCard(c)).toContain('dự báo cũ ngày 26/11/2026');
    expect(renderCard(c)).not.toContain('27/11/2026');
    expect(cardCitation(c).ref).toBe('forecast:153/FPT/t5');
  });
  it('reports a missing horizon without borrowing the other one', () => {
    const c = card('t5', { ...FPT, forecasts: { t2: FPT.forecasts.t2, t5: null } });
    expect(c).toMatchObject({ status: 'missing', widthPp: null });
    expect(renderCard(c)).toBe('FPT T+5: chưa có dự báo.');
    expect(cardCitation(c)).toBeNull();
  });
  it('treats an unknown detail as missing and a display-only symbol as not modelled', () => {
    expect(card('t2', null).status).toBe('missing');
    const c = card('t2', { symbol: 'FPT', analysisEnabled: false, forecasts: null });
    expect(c.status).toBe('not_modelled');
    expect(renderCard(c)).toContain('chưa hỗ trợ phân tích sâu mã này');
  });
  it('shows percentages only when the base close is missing', () => {
    const c = card('t2', { ...FPT, forecasts: { t2: band(-0.046293, 0.042878, { baseClose: null }) } });
    expect(c.prices).toBeNull();
    expect(renderCard(c)).toContain('−4,6% đến +4,3%');
    expect(renderCard(c)).not.toContain('44.600');
  });
  it('does not guess the due date when the calendar lacks that year', () => {
    const c = card('t5', { ...FPT, forecasts: { t5: band(-0.07, 0.06, { dataDate: '2026-12-29' }) } });
    expect(c.dueDate).toBeNull();
    expect(renderCard(c)).toContain('chưa xác định được phiên đáo hạn');
    expect(card('t2', FPT, []).dueDate).toBeNull();
  });
  it('fixes the 80% sentence', () => {
    expect(BAND_NOTE).toBe('Dải này được thiết kế với mức bao phủ mục tiêu 80%; đây không phải tỷ lệ đã quan sát hay bảo đảm cho dự báo này.');
  });
});
```

- [ ] **Step 2: Chạy, thấy lỗi.** `npx vitest run apps/api/src/chat/forecast-cards.test.js` → FAIL (không tìm thấy module).
- [ ] **Step 3: Cài đặt** theo Interfaces. Dùng `getVolatilityLabel`, `rangePrices`, `signedPct` (`@stocksense/core/labels`), `addTradingDays` (`/calendar`), `calendarComplete` (`/settlement`). `dueDate` chỉ có khi `calendarComplete` đúng cho **cả** `dataDate` và ngày tính ra (t2 = 2, t5 = 5 phiên). Ngày viết bằng `toLocaleDateString('vi-VN', {timeZone:'UTC'})`; giá bằng `Intl.NumberFormat('vi-VN', {maximumFractionDigits:0})`. Thẻ không chứa dòng trống (nghiệm thu tách thẻ theo dòng trống). `BAND_NOTE` không nằm trong thẻ.
- [ ] **Step 4: Chạy lại** cả `npx vitest run` → toàn bộ đạt.
- [ ] **Step 5: Commit** — `feat(chat): forecast card built from the served record`.

---

### Task 3: So sánh và ghép nhiều cặp

**Files:** Modify `apps/api/src/chat/forecast-cards.js`; Test: `forecast-cards.test.js`

**Interfaces:**
- Consumes: `Card`, `renderCard`.
- Produces:
  - `compareCards(a: Card, b: Card): { comparable: boolean, text: string }`
  - `buildCards({ symbols: string[], horizons: ('t2'|'t5')[], details: Map<string, detail>, holidays }): Card[]`, thứ tự: theo mã (bỏ trùng), trong mỗi mã T+2 rồi T+5.

- [ ] **Step 1: Thêm test thất bại** (thêm `buildCards`, `compareCards` vào import)

```js
const HPG = { symbol: 'HPG', analysisEnabled: true, forecasts: {
  t2: band(-0.030903, 0.028195, { baseClose: 24000 }), t5: band(-0.050828, 0.042962, { baseClose: 24000, riskLevel: 'low' }) } };
const pair = (a = FPT, b = HPG, horizon = 't2') => compareCards(buildCard({ symbol: 'FPT', horizon, detail: a, holidays: HOLIDAYS }),
  buildCard({ symbol: 'HPG', horizon, detail: b, holidays: HOLIDAYS }));
const withT2 = (detail, extra) => ({ ...detail, forecasts: { ...detail.forecasts, t2: { ...detail.forecasts.t2, ...extra } } });

describe('compare and combine', () => {
  it('compares band width only, whatever the levels say', () => {
    const out = pair(FPT, HPG, 't5');
    expect(out.comparable).toBe(true);
    expect(out.text).toContain('dải của FPT rộng hơn dải của HPG (14,0 so với 9,4 điểm %)');
    expect(out.text).not.toMatch(/biến động (cao|thấp|bình thường)/i);
    const swapped = compareCards(buildCard({ symbol: 'HPG', horizon: 't2', detail: HPG, holidays: HOLIDAYS }),
      buildCard({ symbol: 'FPT', horizon: 't2', detail: FPT, holidays: HOLIDAYS }));
    expect(swapped.text).toContain('dải của FPT rộng hơn dải của HPG (8,9 so với 5,9 điểm %)');
  });
  it('calls widths equal at 0.1 point rounding', () => {
    const near = withT2(HPG, { range: { lowPct: -0.0463, highPct: 0.0429, coverage: 0.8 } });
    expect(pair(FPT, near).text).toContain('rộng bằng nhau ở mức làm tròn 0,1 điểm %');
  });
  it.each([
    ['missing', { ...HPG, forecasts: { t2: null, t5: HPG.forecasts.t5 } }, 'HPG chưa có dải'],
    ['stale', withT2(HPG, { stale: true }), 'dự báo cũ'],
    ['another date', withT2(HPG, { dataDate: '2026-11-26' }), 'khác ngày dữ liệu'],
    ['another model', withT2(HPG, { modelVersion: 'rangecast-v1' }), 'khác phiên bản mô hình'],
  ])('refuses to compare when %s', (_name, other, reason) => {
    const out = pair(FPT, other);
    expect(out.comparable).toBe(false);
    expect(out.text).toContain('Không so được T+2 giữa FPT và HPG');
    expect(out.text).toContain(reason);
    expect(out.text).not.toContain('rộng hơn');
  });
  it('never compares across horizons', () => {
    const out = compareCards(card('t2'), card('t5'));
    expect(out.comparable).toBe(false);
    expect(out.text).toContain('khác kỳ hạn');
  });
  it('returns one card per symbol and horizon, missing ones included, no duplicates', () => {
    const details = new Map([['FPT', FPT], ['HPG', { ...HPG, forecasts: { t2: HPG.forecasts.t2, t5: null } }]]);
    const cards = buildCards({ symbols: ['FPT', 'HPG', 'FPT'], horizons: ['t5', 't2'], details, holidays: HOLIDAYS });
    expect(cards.map((c) => `${c.symbol}:${c.horizon}:${c.status}`)).toEqual(['FPT:t2:ok', 'FPT:t5:ok', 'HPG:t2:ok', 'HPG:t5:missing']);
  });
});
```

- [ ] **Step 2: Chạy, thấy lỗi** (`compareCards is not a function`).
- [ ] **Step 3: Cài đặt.** Xét lý do theo thứ tự: khác kỳ hạn, thiếu dải, `stale`, khác `dataDate`, khác `modelVersion`. So `widthPp` đã làm tròn; mã rộng hơn đứng trước trong câu; số viết một chữ số thập phân, dấu phẩy (`14,0`).
- [ ] **Step 4: Chạy lại** → đạt.
- [ ] **Step 5: Commit** — `feat(chat): band comparison and symbol-horizon matrix`.

---

### Task 4: Đọc mã, kỳ hạn và FAQ

**Files:** Create `apps/api/src/chat/question.js`, `question.test.js`, `faq.js`, `faq.test.js`

**Interfaces:**
- `question.js`:
  - `resolveSymbols({ text: string, contextSymbol: string|null, known: Set<string> }): { symbols: string[], unknown: string[], fromContext: boolean }`
  - `parseHorizons(norm: string): { horizons: ('t2'|'t5')[], unsupported: string[] }`. `norm` là kết quả `normalize()` sẵn có.
  - Chuyển hằng `ACRONYMS` từ `assistant.js` sang đây.
- `faq.js`:
  - `FAQ: {id, title, text, approvedBy: string|null, updatedAt}[]`
  - `findFaq(norm: string): entry|null`
  - `answerFaq(entry, { allowDrafts: boolean }): { served: boolean, text: string, citation: {type:'faq', label, ref} | null }`

- [ ] **Step 1: Test thất bại**

```js
// question.test.js
const known = new Set(['FPT', 'HPG', 'VCB', 'NGH']);
const r = (text, contextSymbol = null) => resolveSymbols({ text, contextSymbol, known });
it('takes named symbols in order, once each, over the context', () => {
  expect(r('So sánh HPG với fpt, HPG trước', 'VCB')).toEqual({ symbols: ['HPG', 'FPT'], unknown: [], fromContext: false });
});
it('falls back to the context only when no symbol is named', () => {
  expect(r('Dự báo T+5?', 'FPT')).toEqual({ symbols: ['FPT'], unknown: [], fromContext: true });
  expect(r('Dự báo T+5?')).toEqual({ symbols: [], unknown: [], fromContext: false });
});
it('never replaces an invalid named symbol with the context', () => {
  for (const q of ['Dự báo XYZ T+5', 'dự báo mã xyz t+5']) expect(r(q, 'FPT')).toEqual({ symbols: [], unknown: ['XYZ'], fromContext: false });
  expect(r('Dự báo FPT và XYZ')).toEqual({ symbols: ['FPT'], unknown: ['XYZ'], fromContext: false });
  expect(r('Dự báo T+5', 'ZZZ')).toEqual({ symbols: [], unknown: ['ZZZ'], fromContext: true });
});
it('does not read part of a Vietnamese word as a ticker', () => {
  expect(r('dải giá nghĩa là gì').symbols).toEqual([]);
});
it.each([
  ['du bao fpt', ['t2', 't5'], []], ['t+5 cua fpt', ['t5'], []], ['fpt t+2/t+5', ['t2', 't5'], []],
  ['du bao t + 3', [], ['T+3']], ['t+2 va t+10', ['t2'], ['T+10']], ['tuan sau fpt the nao', [], ['tuần sau']],
])('parses horizons of "%s"', (norm, horizons, unsupported) => {
  expect(parseHorizons(norm)).toEqual({ horizons, unsupported });
});
```

```js
// faq.test.js  (normalize import từ './assistant.js')
it.each(['Dải giá 80% nghĩa là gì?', 'So sánh FPT với HPG ở T+5 và giải thích khoảng dự báo', 'khoảng dự báo là gì'])('finds the band entry for "%s"', (q) => {
  expect(findFaq(normalize(q))?.id).toBe('band-80');
});
it.each(['Dự báo T+5 của FPT', 'R:R là gì?', 'Vì sao dải giá của FPT rộng?'])('does not match "%s"', (q) => {
  expect(findFaq(normalize(q))).toBeNull();
});
it('serves an unapproved entry only on staging, labelled', () => {
  const entry = findFaq(normalize('khoảng dự báo là gì'));
  expect(entry.approvedBy).toBeNull();
  expect(answerFaq(entry, { allowDrafts: false })).toEqual({ served: false, text: 'Hệ thống chưa có nội dung đã duyệt cho câu hỏi này.', citation: null });
  const draft = answerFaq(entry, { allowDrafts: true });
  expect(draft.text.startsWith('[Bản nháp chưa duyệt]')).toBe(true);
  expect(draft.citation).toMatchObject({ type: 'faq', ref: 'faq:band-80' });
  expect(answerFaq({ ...entry, approvedBy: 'owner' }, { allowDrafts: false }).text).toBe(entry.text);
});
```

- [ ] **Step 2: Chạy, thấy lỗi.**
- [ ] **Step 3: Cài đặt.**
  - Tìm mã trên `text.normalize('NFC')` bằng ranh giới Unicode `(?<![\p{L}\p{N}])[A-Z0-9]{3}(?![\p{L}\p{N}])` (cờ `gu`): `\b` cũ đọc "nghĩa" thành `NGH`. Mã không hợp lệ: mọi chuỗi 3 chữ hoa không thuộc `known` và `ACRONYMS`, cộng mọi `mã/ma <chuỗi 3–5 ký tự ASCII>`.
  - Kỳ hạn: `t\s*\+\s*(\d+)`; cụm `tuan sau|tuan toi` → `tuần sau`, `thang sau|thang toi` → `tháng sau`, `ngay mai` → `ngày mai`. Không có gì thì `['t2','t5']`.
  - FAQ khớp khi có cả cụm chủ đề `dai gia|dai du bao|khoang du bao|khoang gia du bao|dai 80` và cụm hỏi nghĩa `la gi|nghia la|nghia gi|y nghia|giai thich|hieu the nao`, và **không** có `vi sao|tai sao`.
  - Mục duy nhất `band-80`, `approvedBy: null`, `updatedAt: '2026-11-28'`, nội dung (bản nháp chờ chủ dự án duyệt), nối `BAND_NOTE` từ Task 2 chứ không chép lại: "Dải giá dự báo là khoảng ước lượng cho giá đóng cửa sau 2 hoặc 5 phiên giao dịch, tính theo phần trăm so với giá đóng cửa của phiên dữ liệu. " + `BAND_NOTE` + " Mô hình ước lượng giá có thể đi xa bao nhiêu, không dự báo chiều tăng giảm. Mức biến động (thấp, bình thường, cao) được xếp theo lịch sử của chính mã, nên không dùng để so giữa hai mã."
- [ ] **Step 4: Chạy lại** → đạt.
- [ ] **Step 5: Commit** — `feat(chat): symbol and horizon parsing, band FAQ`.

---

### Task 5: Định tuyến trong trợ lý

**Files:** Modify `apps/api/src/chat/assistant.js` (`answer`, `forecast`, `ACRONYMS`), `assistant.test.js`

**Interfaces:**
- Consumes: Task 2–4.
- Produces: `createChatAssistant(deps)` nhận thêm `deps.faqDrafts?: boolean`; `deps.market` cần thêm `calendar(): Promise<{days: string[]}>`. `answer({ user, question, contextSymbol = null })` giữ nguyên dạng kết quả.

Thứ tự định tuyến (giữ hai bộ chặn đứng đầu):
1. `ORDER_PATTERNS`, `OTHER_USER_PATTERNS`, trợ giúp, dữ liệu cá nhân: như cũ, **không dùng ngữ cảnh**. Thị trường: như cũ (chỉ khi câu không nêu mã), không dùng ngữ cảnh.
2. `forecast_reason`, `forecast_history`: như cũ, **trừ khi `findFaq` khớp**. Nếu không có ngoại lệ này, câu "so sánh … và giải thích khoảng dự báo" bị nhánh này bắt trước.
3. FAQ và/hoặc dự báo. Dự báo khi khớp `du bao|xu huong|t\+?2|t\+?5|nhan|tang hay giam|se tang|se giam|dai gia` (kể cả câu `so sanh` có các từ này) và có mã nêu rõ, mã không hợp lệ, hoặc mã ngữ cảnh. **Ngữ cảnh không áp dụng cho câu hỏi định nghĩa** (`la gi|nghia la|…`). Một câu có thể trả cả thẻ lẫn FAQ.
4. Câu hỏi định nghĩa (`la gi|nghia la|…`) không nêu mã: thuật ngữ như cũ, không dùng ngữ cảnh.
5. Hỏi dự báo mà không có mã: intent `clarify`, "Bạn muốn xem dự báo của mã nào?".
6. Ngữ cảnh cho giá/tin/chỉ báo chỉ áp dụng khi câu có từ khóa tương ứng, **khớp nguyên từ** (`\b(gia|bien dong|khoi luong)\b`, nếu không thì "giam" khớp "gia"; từ khóa tin; từ khóa chỉ báo đang có). Không có từ khóa thì ngữ cảnh bị bỏ qua.

Bố cục câu trả lời dự báo, các khối cách nhau một dòng trống: dòng "Mã {X} lấy từ trang đang xem." (khi `fromContext`) → thẻ → câu so sánh từng kỳ hạn (chỉ khi câu có `so sanh` và đúng hai mã) → FAQ → `BAND_NOTE` (một lần, khi có thẻ có dải và FAQ chưa chứa) → ghi chú mẫu/thử nghiệm như cũ + "Mô hình ước lượng giá có thể đi xa bao nhiêu, không dự báo chiều tăng giảm. Dự báo chỉ mang tính tham khảo, không phải khuyến nghị đầu tư." → các dòng phần chưa trả lời.

- Không thẻ nào có dải: nội dung bắt đầu bằng `NO_DATA`.
- Mã không hợp lệ đi cùng mã hợp lệ: "Không có dữ liệu cho mã XYZ.". Chỉ có mã không hợp lệ: intent `unknown_symbol` như cũ.
- Hơn 3 mã: không đọc dữ liệu, đề nghị tách câu.
- Kỳ hạn không hỗ trợ: "Hệ thống chỉ có dự báo T+2 và T+5, không có {kỳ hạn}."; nếu không còn kỳ hạn hợp lệ thì không hiện thẻ.
- `so sanh` với một mã: thẻ + "Cần hai mã để so sánh."
- Nhiều mã ở ý ngoài dự báo (giá, tin, chỉ báo): trả mã đầu như cũ + "Chưa trả lời cho: HPG (lát này chỉ xử lý nhiều mã cho dự báo T+2/T+5)."
- `citations`: một cho mỗi thẻ có dải, thêm của FAQ.

- [ ] **Step 1: Sửa dữ liệu giả và test cũ.** `FORECASTS.FPT` thêm cho mỗi dải `dataDate: '2026-10-07', baseClose: 52700, stale: false, batchId: 7, modelVersion: 'demo-0.0.1'`; thêm `HPG` (cùng dạng, `t2` −3,1/+2,8, `t5` −5,1/+4,3) vào `FORECASTS`, `PRICES`, `BOARD`; `market.calendar: async () => ({ days: ['2026-09-02'] })`. Ca "Dự báo T+5 của FPT" đổi kỳ vọng thành `['FPT T+5: Biến động cao', '−5,6% đến +5,7%', 'mức bao phủ mục tiêu 80%', 'không dự báo chiều tăng giảm', 'dữ liệu dự báo mẫu']`; ca "FPT xu hướng thế nào" thành `['FPT T+2: Biến động thấp', '−2,1% đến +2,0%']`. Không thêm `STB`, `VPB` vào dữ liệu giả (các ca `noData` cần chúng là mã lạ).
- [ ] **Step 2: Thêm test thất bại**

```js
describe('forecast cards in chat', () => {
  const withContext = (question, contextSymbol = 'FPT') => assistant.answer({ user: trader, question, contextSymbol });

  it('answers T+2 and T+5 for two symbols as four entries', async () => {
    const reply = await ask('Dự báo FPT và HPG T+2/T+5');
    for (const head of ['FPT T+2', 'FPT T+5', 'HPG T+2', 'HPG T+5']) expect(reply.content).toContain(head);
    expect(reply.citations.map((c) => c.ref)).toEqual(['forecast:7/FPT/t2', 'forecast:7/FPT/t5', 'forecast:7/HPG/t2', 'forecast:7/HPG/t5']);
    expect(reply.content).not.toContain('rộng hơn');
  });
  it('compares two symbols and explains the band in one turn', async () => {
    const reply = await createChatAssistant({ ...deps, faqDrafts: true })
      .answer({ user: trader, question: 'So sánh FPT với HPG ở T+5 và giải thích khoảng dự báo' });
    expect(reply.content).toContain('dải của FPT rộng hơn dải của HPG');
    expect(reply.content).toContain('[Bản nháp chưa duyệt]');
    expect(reply.content).not.toContain('T+2:');
    expect(reply.content.split('mức bao phủ mục tiêu 80%')).toHaveLength(2);
  });
  it('uses the page symbol and says so', async () => {
    const reply = await withContext('Dự báo T+5?');
    expect(reply.content).toContain('Mã FPT lấy từ trang đang xem.');
    expect(reply.citations[0].ref).toBe('forecast:7/FPT/t5');
    expect((await withContext('du bao xyzz t+5')).content).toContain('Mã FPT lấy từ trang đang xem.');
  });
  it('does not let the page symbol capture other questions', async () => {
    for (const [question, intent] of [['giảm vậy bắt đáy được chưa?', 'no_data'], ['Danh mục của tôi', 'portfolio'],
      ['VN-Index hôm nay thế nào?', 'market'], ['T+5 là gì?', 'glossary'], ['R:R là gì?', 'glossary']]) {
      const reply = await withContext(question);
      expect(reply.intent, question).toBe(intent);
      expect(reply.content, question).not.toContain('lấy từ trang đang xem');
    }
  });
  it('still blocks a mixed data and advice question whole', async () => {
    const reply = await ask('FPT T+5 bao nhiêu, có nên bán không?');
    expect(reply).toMatchObject({ status: 'blocked', filterResult: 'input_blocked', content: REFUSAL });
  });
  it('names what it did not answer', async () => {
    expect((await ask('So sánh dự báo của FPT')).content).toContain('Cần hai mã để so sánh.');
    expect((await ask('Dự báo FPT T+3')).content).toContain('không có T+3');
    expect((await ask('Dự báo FPT T+3')).citations).toHaveLength(0);
    expect((await ask('Dự báo FPT và XYZ')).content).toContain('Không có dữ liệu cho mã XYZ.');
    expect((await ask('Giá FPT và HPG hôm nay')).content).toContain('Chưa trả lời cho: HPG');
    expect((await ask('Dự báo T+5?')).intent).toBe('clarify');
  });
});
```

Thêm vào bộ "stale": `experimental` với dải `{ dataDate: '2026-11-11', stale: true }` trong khi `status().dataDate` là `'2026-11-12'` → nội dung và `citations[].label/date` không chứa `12/11/2026` hay `2026-11-12` (lỗi H3).

- [ ] **Step 3: Chạy, thấy lỗi.** `npx vitest run apps/api/src/chat`
- [ ] **Step 4: Cài đặt** thứ tự và bố cục trên; xóa hàm `forecast()` cũ.
- [ ] **Step 5: Chạy toàn bộ** `npx vitest run` → đạt.
- [ ] **Step 6: Commit** — `feat(chat): route forecast, comparison and band FAQ through cards`.

---

### Task 6: API nhận ngữ cảnh mã

**Files:** Modify `apps/api/src/chat/repository.js` (cạnh `validateChatSession`), `apps/api/src/server.js` (route POST messages và dòng `createChatAssistant`), `openapi.yaml` (`ChatMessageInput`); Create `apps/api/src/chat/validate.test.js`

**Interfaces:** Produces `validateChatMessage(body): { content: string, contextSymbol: string|null }`, ném `ApiError(422, 'VALIDATION_ERROR', …)`. HTTP body: `{ content, context?: { symbol } }`.

- [ ] **Step 1: Test thất bại**

```js
it('accepts content with or without a page symbol', () => {
  expect(validateChatMessage({ content: '  Dự báo? ' })).toEqual({ content: 'Dự báo?', contextSymbol: null });
  expect(validateChatMessage({ content: 'a', context: { symbol: 'FPT' } }).contextSymbol).toBe('FPT');
});
it.each([null, {}, { content: '  ' }, { content: 'a'.repeat(8001) }, { content: 'a', context: 'FPT' },
  { content: 'a', context: {} }, { content: 'a', context: { symbol: 'fpt' } }, { content: 'a', context: { symbol: "F'; --" } },
  { content: 'a', context: { symbol: 'FPT', userId: 'x' } }])('rejects %j', (body) => {
  expect(() => validateChatMessage(body)).toThrow(expect.objectContaining({ statusCode: 422 }));
});
```

Kiểm tên thuộc tính mã trạng thái trong `apps/api/src/errors.js`; nếu khác `statusCode` thì sửa test theo đó.

- [ ] **Step 2: Chạy, thấy lỗi.**
- [ ] **Step 3: Cài đặt:** mã khớp `^[A-Z0-9]{3,5}$`; route dùng hàm này và truyền `contextSymbol`; `createChatAssistant` thêm `faqDrafts: process.env.CHAT_FAQ_DRAFTS === 'on'`. `openapi.yaml`: thêm `context` (object tùy chọn, `required: [symbol]`, `additionalProperties: false`). Thêm `# CHAT_FAQ_DRAFTS=off` kèm một dòng giải thích vào `.env.example`.
- [ ] **Step 4: Chạy toàn bộ test** → đạt.
- [ ] **Step 5: Commit** — `feat(chat): accept the page symbol with a message`.

---

### Task 7: Web truyền ngữ cảnh mã

**Files:** Create `apps/web/src/features/chat/context.js`, `context.test.js`; Modify `ChatPage.jsx`, `apps/web/src/app/FocusShell.jsx:250`, `apps/web/src/api/realApi.js:100`, `apps/web/src/api/mockApi.js` (`chat.sendMessage`)

**Interfaces:** Produces `contextFromSearch(search: string): string|null`; `api.chat.sendMessage(sessionId, content, contextSymbol = null)`.

- [ ] **Step 1: Test thất bại**

```js
it.each([['?symbol=FPT', 'FPT'], ['?symbol=fpt', 'FPT'], ['', null], ['?symbol=', null], ['?symbol=<x>', null], ['?symbol=TOOLONG', null]])
('reads %j', (search, expected) => expect(contextFromSearch(search)).toBe(expected));
```

- [ ] **Step 2: Chạy, thấy lỗi.**
- [ ] **Step 3: Cài đặt.** `ChatPage`: state lấy từ `contextFromSearch(window.location.search)`, **tự nghe `popstate`** (bấm nút khi đang ở `/chat` không đổi `pathname` nên trang không được dựng lại); chip "Đang hỏi về {mã}" kèm nút bỏ (`aria-label="Bỏ ngữ cảnh mã"`) ngay trên ô nhập; truyền mã khi gửi, kể cả nút gợi ý. `realApi` chỉ gửi `context` khi có mã. `FocusShell`: `navigate(`/chat?symbol=${encodeURIComponent(selected)}`)`.
- [ ] **Step 4: Chạy toàn bộ test và `npm run build:web`** → đạt.
- [ ] **Step 5: Kiểm trên trình duyệt ở `http://localhost:5273`:** từ cột xem nhanh của FPT bấm "Mở Chat hỏi đáp" → có chip FPT; hỏi "Dự báo T+2 và T+5" → hai thẻ; bỏ chip rồi hỏi lại → chat hỏi mã; đang ở chat, chọn HPG và bấm lại nút → chip đổi. Không có trình duyệt thì ghi rõ bước này **chưa kiểm**.
- [ ] **Step 6: Commit** — `feat(web): pass the viewed symbol to chat`.

---

### Task 8: Nghiệm thu trên staging

**Files:** Create `apps/api/acceptance/chat-cards.mjs`, `apps/api/acceptance/README.md`

**Interfaces:** Consumes: staging Task 1, API Task 6. Chạy: `BASE=http://127.0.0.1:3200 CHAT_EMAIL=… CHAT_PASSWORD=… node --env-file=.env apps/api/acceptance/chat-cards.mjs`; mã thoát 0 khi mọi kiểm đạt, in từng cặp mã–kỳ hạn đạt/lỗi.

- [ ] **Step 1: Viết script.** Đăng nhập, tạo phiên, hỏi `Dự báo T+2 và T+5 của FPT` một lượt. Với mỗi kỳ hạn, tách đúng khối của thẻ theo dòng trống rồi so với **hai nguồn**:
  (a) `GET /api/v1/symbols/FPT` (đường trang mã dùng): trạng thái cũ/thiếu, ngày, phần trăm, giá tham chiếu, `modelVersion`;
  (b) truy vấn thẳng database staging theo `batchId` trong `citations[].ref`: `data_date`, `low_pct`, `high_pct`, `model_version` của đúng `(batch, FPT, kỳ hạn)`.
  Script **tự định dạng số**, không import `forecast-cards.js` (tránh kiểm vòng tròn). Thiếu dải thì đòi dòng `FPT T+n: chưa có dự báo.` và không có trích dẫn cho kỳ hạn đó. Thêm câu `So sánh FPT và HPG ở T+5`: từ hai phản hồi GET quyết định có được so hay không; được thì mã rộng hơn phải đúng, không được thì phải có "Không so được". Script từ chối chạy nếu tên database không kết thúc bằng `_staging`.
- [ ] **Step 2: Ca A (dữ liệu như bản đang chạy, `rangecast-v2`).** Chạy → exit 0. Dữ liệu chụp càng cũ thì dải càng bị đánh dấu `stale`; khi đó câu "Không so được" là đúng.
- [ ] **Step 3: Ca B (lệch ngày, dải cũ).** Đổi `.env` staging thành `FORECAST_MODEL_VERSION=rangecast-v1` (v2 chỉ có một ngày nên không có bản cũ để lùi), khởi động lại API. Trên **staging**: xóa dòng `FPT`/`t5` ở batch v1 mới nhất. Expected: `GET` trả `t5.dataDate` sớm hơn `t2.dataDate` và `stale: true`; script đạt; thẻ T+5 ghi ngày và batch cũ.
- [ ] **Step 4: Ca C (thiếu kỳ hạn).** Xóa mọi dòng `FPT`/`t5` của `rangecast-v1` trên staging. Expected: thẻ T+5 ghi chưa có, thẻ T+2 không đổi.
- [ ] **Step 5: Nạp lại dữ liệu** bằng `staging-data.sh`, đặt lại `rangecast-v2`, chạy lại ca A.
- [ ] **Step 6: Chứng minh không phụ thuộc LLM:** `grep -rnE "1883|chat/completions|v1/responses|bonsai" apps/api/src apps/web/src packages` → không có kết quả. Vì lát này không có mã gọi model, trạng thái LM Studio không ảnh hưởng; **không tắt LM Studio dùng chung** để thử. Chủ dự án muốn tắt thật thì tự tắt và chạy lại ca A.
- [ ] **Step 7: Kiểm cuối:** `npx vitest run` đạt hết; ba giá trị "bản đang chạy" ở Task 1 Step 1 không đổi.
- [ ] **Step 8: README ngắn** (cách dựng, ba ca, kết quả từng ca kèm ngày chạy) và commit — `test(chat): staging acceptance for forecast cards`.

---

## Không nằm trong plan này (Giai đoạn 1b trở đi, plan riêng)

H4 (thuật ngữ lỗi thời, **đang hiển thị trên bản chạy**), H5 (đường đọc tin), H6 ngoài phạm vi ngữ cảnh, H8 (nhật ký quản trị), lưu kết quả theo từng phần, nhận diện phần thừa chưa trả lời, hạn mức 30/10, job xóa 90 ngày, role chỉ đọc, RLS, mọi việc LLM, hành vi mới cho câu trộn (chờ sửa FR-M12-03/AC-22), cập nhật AC-21, `RANGE_CAPTION` trên trang mã, đưa lên bản đang chạy.

**Khoảng trống đã biết của lát này:** câu có thêm nội dung ngoài phần nhận ra được (ví dụ "Dự báo FPT, bắt đáy được chưa?") trả thẻ mà chưa nêu phần chưa trả lời. Phần này không tạo lời khuyên, nhưng chưa đạt mục 5.3 của spec.
