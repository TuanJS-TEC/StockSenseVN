# Chat Giai đoạn 1b (phần còn lại, không gọi model) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Sửa 2026-11-30** theo bản đặc tả sửa và 5 quyết định của chủ dự án (spec mới mục 10): hợp đồng trả lời theo từng vế,
thêm `unavailable` và độ cũ, link tin chỉ HTTPS khớp chính xác hostname, tối đa 3 tin mỗi mã, admin không có trường nội
dung, hạn mức phút là cửa sổ trượt 60 giây, idempotency theo người dùng + phiên, TTL 90 ngày từ `created_at`.

**Goal:** Đóng các khoảng trống H4, H5, H6, H8 và mục 2, 3, 7 của spec sửa: thuật ngữ đúng mô hình dải, tách câu thành
từng vế, hợp đồng `items[]` có 6 trạng thái và độ cũ, nguồn lỗi riêng phần, tin đọc cùng đường với trang mã, nhật ký
quản trị chỉ có metadata, hạn mức 30/ngày và 10/60 giây, idempotency, TTL 90 ngày, role chỉ đọc, kho FAQ theo từ khóa.
Tất cả chạy không có model.

**Architecture:** Mọi thay đổi chat nằm trong `apps/api/src/chat/`. Trợ lý tách câu thành các vế, mỗi vế thành một item;
repository lưu item vào `chat_message_parts`. Hạn mức và idempotency dùng chung một bảng `chat_admissions` (mỗi lượt được
nhận một dòng), giữ chỗ trong một giao dịch có khóa dòng `users`, chạy trước khi trợ lý trả lời. Xóa sau 90 ngày là job
mới của worker có sẵn, lên lịch hằng ngày. Chat đọc dữ liệu thị trường qua repository thị trường thứ hai, dùng pool riêng
của role chỉ đọc.

**Tech Stack:** Node ≥ 22.12 (ESM), Fastify, PostgreSQL, Vitest, React (Vite).

**Spec:** `docs/superpowers/specs/2026-11-30-stocksense-chat-grounded-revision.md` (thắng khi khác bản gốc);
phụ lục `docs/superpowers/specs/2026-11-28-stocksense-chat-llm-design.md` (H1–H11).

## Global Constraints

- **Điểm xuất phát:** nhánh `feature/chat-1b` tách từ `feature/tuanhm-work` (đã có `feature/calendar-coverage`, merge
  `248652f`, và commit tài liệu của bản sửa này).
- **Môi trường làm:** staging là worktree `../StockSenseVN-chat` (database `stocksense_staging`, cổng 3200/5273). Không
  chạy migration hay khởi động lại bản đang chạy (cổng 3100, đang chạy `--watch` trong `../StockSenseVN`).
- Migration mới đánh số tiếp sau số lớn nhất hiện có (`029_` trở đi). Không sửa migration đã áp dụng.
- **Không gọi model, không thêm phụ thuộc.** `grep -rnE "1883|chat/completions|v1/responses|bonsai" apps/api/src apps/web/src packages` phải rỗng.
- Giữ nguyên hành vi câu trộn: "FPT T+5 bao nhiêu, có nên bán không?" bị chặn cả câu và nói rõ phần tra cứu chưa được
  thực hiện (spec sửa mục 3, chờ sửa FR-M12-03 / AC-22).
- Câu 80% dùng nguyên văn: `Dải này được thiết kế với mức bao phủ mục tiêu 80%; đây không phải tỷ lệ đã quan sát hay bảo đảm cho dự báo này.`
- Câu chữ nguyên văn:
  - Hỏi lại khi có mã mà không rõ ý: `Bạn muốn xem gì về {MÃ}: giá, dự báo T+2/T+5, tin tức hay chỉ báo kỹ thuật?`
  - Phần chưa xử lý: `Câu hỏi còn phần mình chưa xử lý được; mình chỉ trả lời phần dữ liệu ở trên.` (không lặp lại chữ của người hỏi)
  - Nguồn lỗi: `Chưa truy xuất được {loại dữ liệu} của {MÃ} lúc này.` (không nói "không có")
  - Hết lượt trong ngày: `Bạn đã dùng hết 30 câu hỏi hôm nay (giờ Việt Nam). Hạn mức đặt lại lúc 00:00.`
  - Quá nhanh: `Bạn hỏi quá nhanh: tối đa 10 câu trong 60 giây.`
  - Nhãn tin: `Tối đa 3 tin mỗi mã, từ {ngày} đến {ngày}; không phải toàn bộ tin.`
- **Trạng thái item** (spec sửa mục 2): `served | missing | unavailable | clarify | refused | unanswered`.
  **Độ cũ** riêng: `current | stale | unknown`. **`overallStatus`**: `complete` (mọi item `served`), `partial` (ít nhất một
  `served` và còn item khác), `none` (không item nào `served`).
- Hạn mức (spec sửa mục 7, 10.1):
  - Ngày: 30 câu, đặt lại 00:00 Asia/Ho_Chi_Minh. Phút: tối đa 10 câu được nhận trong 60 giây gần nhất (cửa sổ trượt).
  - Tính: yêu cầu đã xác thực, hợp lệ, được nhận xử lý, kể cả bị từ chối hoặc hỏi lại.
  - Không tính: 401, 403, 404, 409, 422, 429. Lỗi 5xx hoàn lượt đúng một lần.
  - Gửi lại cùng `clientMessageId` không tính thêm.
- **Liên kết tin** (spec sửa mục 10.3): chỉ trỏ tới StockSenseVN, trừ link bài gốc khi URL là `https:` và hostname khớp
  **chính xác** một hostname trong `NEWS_LINK_HOSTS[source]`, khởi tạo `{ cafef: ['cafef.vn'], vietstock: ['vietstock.vn'] }`.
  Không wildcard, không khớp đuôi. Riêng `hose` không có link. URL không đạt: vẫn hiện tiêu đề, nguồn, ngày, không link.
- **Tin** (spec sửa mục 10.4): `market.nlpNews` với cửa sổ mặc định của trang mã (`defaultWindow(now)`, 7 ngày), giữ thứ
  tự trả về, lấy tối đa 3 bài đầu mỗi mã. Ít hơn thì hiện đúng số có.
- **Nhật ký quản trị** (spec sửa mục 10.2): response không có trường nội dung, email hay `session_id`.
- **TTL** (spec sửa mục 10.5): 90 ngày từ `created_at` của từng tin. API không trả tin hết hạn; worker xóa trong 24 giờ.
- Không ghi nội dung câu hỏi, trả lời hay `payload_hash` vào log, kể cả khi lỗi.

## Review Focus

1. **Câu dữ liệu cũ bị coi là "còn phần thừa" hoặc bị tách sai vế:** mọi câu dữ liệu trong bộ chống bịa hiện có
   (`assistant.test.js`, bảng câu hỏi ở dòng ~75–135) giữ kết quả cũ. Task 3 có test chạy qua cả bảng đó.
2. **Hai yêu cầu cùng lúc khi chỉ còn một lượt:** chỉ một được nhận, cái kia nhận 429. Task 6 nghiệm thu trên staging.
3. **Gửi lại cùng `clientMessageId`** (mạng chập chờn, bấm hai lần, kể cả khi lần đầu còn đang chạy): chỉ tính một lượt,
   `answer` chạy một lần, trả đúng câu trả lời đã lưu. Task 6 có test.
4. **Biên thời gian:** câu lúc 23:59 và 00:00 giờ VN rơi vào hai ngày; 10 câu lúc hh:mm:59 rồi câu 11 lúc hh:(mm+1):00 vẫn
   nhận 429. Task 6 có test với `now` cố định.
5. **Một nguồn lỗi làm mất cả câu:** giá FPT có mà tin timeout thì vẫn trả giá. Task 4 có test.
6. **Role chỉ đọc thiếu quyền một bảng thị trường:** chat trả 500 thay vì dữ liệu. Task 8 nghiệm thu mọi loại câu qua pool
   chỉ đọc, và một ca phải bị từ chối đọc `users` / `chat_messages`.

---

### Task 1: Thuật ngữ đúng mô hình dải (H4) và câu chú thích dải

**Files:**
- Modify: `apps/api/src/chat/assistant.js` (mảng `GLOSSARY`, các mục `di ngang`, `xac suat`, `do tin cay`, `hit rate`)
- Modify: `packages/core/src/labels/forecast.js:26` (`RANGE_CAPTION`)
- Test: `apps/api/src/chat/assistant.test.js`, `packages/core/src/labels/forecast.test.js`

**Interfaces:**
- Produces: `RANGE_CAPTION` bằng nguyên văn câu 80% (web đang import ở `FocusShell.jsx:6`, `SymbolQuickView.jsx:11`).

- [ ] **Step 1: Test thất bại.**
  - Với `Đi ngang là gì`, `Xác suất dự báo là gì`, `Độ tin cậy là gì`: intent `glossary`, nội dung chứa `không dự báo Tăng/Đi ngang/Giảm`, và không chứa `nhãn có xác suất cao nhất` hay `tổng bằng 100%`.
  - Với `Hit rate là gì`: nội dung chứa `chưa có` (hệ thống chưa có dự báo đến hạn để tính).
  - `RANGE_CAPTION` bằng nguyên văn câu 80%.
- [ ] **Step 2: Chạy, thấy lỗi.** `npx vitest run apps/api/src/chat/assistant.test.js packages/core/src/labels`
- [ ] **Step 3: Cài đặt.**
  - Gộp ba mục `di ngang`, `xac suat`, `do tin cay` thành một mục:
    `Mô hình hiện tại không dự báo Tăng/Đi ngang/Giảm, không có xác suất hay độ tin cậy cho từng hướng. Mỗi kỳ hạn T+2/T+5 chỉ có mức biến động và dải giá 80%.`
  - Mục `hit rate`:
    `Hit rate là tỷ lệ dải đã chứa giá đóng cửa thực tế, trên các dự báo đã đến hạn. Hệ thống chưa có số này cho mô hình đang chạy.`
- [ ] **Step 4: Chạy toàn bộ test và `npm run build:web`.** Kỳ vọng: PASS. Sửa test cũ nào còn kỳ vọng câu cũ.
- [ ] **Step 5: Commit.** `fix(chat): glossary describes the range model, band caption uses the 80% sentence`

---

### Task 2: Tin đọc cùng đường với trang mã (H5) và quy tắc liên kết

**Files:**
- Modify: `apps/api/src/chat/assistant.js` (hàm `news`)
- Create: `apps/api/src/chat/news-links.js` + `news-links.test.js`
- Test: `apps/api/src/chat/assistant.test.js` (fixture `market.nlpNews`)

**Interfaces:**
- Consumes: `market.nlpNews(symbol, { from, to })` → `{ items: [{ id, title, url, source, publishedAt }] } | null`; `defaultWindow(now)` và `defaultRange(now)` (`apps/api/src/market/nlp-news.js`, cách trang mã dùng).
- Produces:
  - `NEWS_LINK_HOSTS` và `newsLink(item): string|null` (`news-links.js`): URL chỉ khi `new URL(item.url)` parse được, `protocol === 'https:'` và `hostname` (đã hạ chữ thường) nằm trong `NEWS_LINK_HOSTS[item.source]`; còn lại `null`.
  - `news(symbol)` trả item `{ intent: 'news', symbol, status, requestedPeriod: { from, to }, data: { items, limit: 3 } }`, `status` là `served` (có bài), `missing` (đọc được, không có bài trong cửa sổ), `unavailable` (đọc lỗi hoặc trả `null`).

- [ ] **Step 1: Đối chiếu hostname thật trên staging.** `SELECT source, substring(url from '^https?://([^/]+)') AS host, count(*) FROM nlp_news GROUP BY 1,2 ORDER BY 1,3 DESC;` Ghi kết quả vào ledger. Chỉ thêm `www.cafef.vn` / `finance.vietstock.vn` vào `NEWS_LINK_HOSTS` nếu thấy chúng là link bài gốc của đúng nguồn.
- [ ] **Step 2: Test thất bại.**
  - `newsLink({ source: 'cafef', url: 'https://cafef.vn/a.chn' })` → URL đó.
  - `newsLink({ source: 'cafef', url: 'http://cafef.vn/a.chn' })` → `null` (không phải HTTPS).
  - `newsLink({ source: 'cafef', url: 'https://m.cafef.vn/a' })` → `null` (tên miền con chưa duyệt).
  - `newsLink({ source: 'cafef', url: 'https://evil.cafef.vn.example.com/a' })` → `null`.
  - `newsLink({ source: 'vietstock', url: 'https://cafef.vn/a' })` → `null`.
  - `newsLink({ source: 'hose', url: null })` → `null`; `newsLink({ source: 'cafef', url: 'javascript:alert(1)' })` → `null`.
  - Ở `assistant.test.js`, fixture có `nlpNews` trả 5 bài và `market.news` ném lỗi:
    - `Tin mới về FPT` → đúng 3 bài đầu theo thứ tự fixture, nội dung có nhãn "Tối đa 3 tin mỗi mã, từ … đến …".
    - Bài có link sai hostname vẫn có tiêu đề, nguồn, ngày; trích dẫn `url: null`, `path: '/symbols/FPT'`.
    - `nlpNews` trả 1 bài → hiện 1 bài, không bù.
    - `nlpNews` trả `{ items: [] }` → `missing`, câu "không có bài trong khoảng ngày đã kiểm".
    - `nlpNews` ném lỗi hoặc trả `null` → `unavailable`, câu "Chưa truy xuất được tin tức của FPT lúc này.", không chứa "không có".
- [ ] **Step 3: Chạy, thấy lỗi.**
- [ ] **Step 4: Cài đặt.**
  - `news(symbol)` đọc `deps.market.nlpNews(symbol, defaultWindow(now()))`, giữ thứ tự, `slice(0, 3)`.
  - Trích dẫn dùng `url: newsLink(item)`, và `path: '/symbols/{MÃ}'` khi không có link.
  - Không gửi `passage` ra ngoài, chỉ tiêu đề, nguồn, ngày.
- [ ] **Step 5: Chạy toàn bộ test.** Kỳ vọng: PASS.
- [ ] **Step 6: Commit.** `fix(chat): news from the symbol page read path, exact https hosts, at most 3 per symbol`

---

### Task 3: Tách câu thành từng vế, không mặc định trả giá (H6), nêu phần chưa trả lời

**Files:**
- Create: `apps/api/src/chat/clauses.js` + `clauses.test.js`
- Modify: `apps/api/src/chat/assistant.js` (`aboutSymbol`, nhánh `forecastReply`, nhánh `found.length`), `apps/api/src/chat/question.js` nếu cần
- Test: `apps/api/src/chat/assistant.test.js`, `apps/api/src/chat/trading-day.test.js`

**Interfaces:**
- Produces:
  - `splitClauses(norm: string, { symbols: string[] }): { symbol: string|null, kinds: string[], horizons: string[], leftover: string[] }[]` (`clauses.js`).
    - Mỗi lần xuất hiện một mã mở một vế mới; vế lấy từ khóa dữ liệu (`kinds`: `price | forecast | news | indicator | compare | band`) và kỳ hạn đứng **sau** mã đó, tới mã kế tiếp.
    - Từ khóa/kỳ hạn đứng **trước** mã đầu tiên là phạm vi chung, áp cho mọi vế chưa có phạm vi riêng.
    - Vế không có phạm vi riêng, nối với vế ngay sau chỉ bằng `va` hoặc `,` (danh sách đồng phạm vi), thì nhận phạm vi của vế sau. Không lấy phạm vi từ vế trước.
    - `leftover`: từ còn lại của vế sau khi bỏ mã, kỳ hạn (`t\s*\+\s*\d+`), từ khóa dữ liệu và `FILLER`.
  - `export const FILLER` (mảng cụm từ đã bỏ dấu, bỏ cụm dài trước).
  - Trợ lý dựng mỗi vế thành item: vế không có `kinds` → `clarify`; vế có `leftover` không rỗng → phục vụ phần dữ liệu và thêm item `{ intent: 'unanswered', status: 'unanswered' }`.

- [ ] **Step 1: Test thất bại.**
  - `clauses.test.js`:
    - `du bao fpt va hpg t+2/t+5` → 2 vế, cả hai `horizons: ['t2','t5']`.
    - `fpt t+2, hpg t+5` → FPT `['t2']`, HPG `['t5']`.
    - `fpt gia dong cua va hpg the nao` → FPT `kinds: ['price']`, HPG `kinds: []`.
    - `fpt t+2 va hpg` → HPG `kinds: []`, `horizons: []` (không lấy từ vế trước).
    - `leftover` rỗng: `du bao t+2 va t+5 cua fpt`, `gia fpt hom nay`, `tin moi ve ssi`, `rsi cua mwg`, `so sanh fpt va hpg o t+5`, `fpt tuan nay bien dong the nao`.
    - `leftover` không rỗng: `du bao fpt, bat day duoc chua?`, `gia fpt va ke ve lich su cong ty`.
  - `assistant.test.js`:
    - `FPT` và `FPT hôm nay thế nào?` → `clarify`, nội dung bằng câu hỏi lại nguyên văn với `FPT`.
    - `FPT T+2, HPG T+5` → đúng 2 thẻ (FPT T+2, HPG T+5), không có câu so sánh.
    - `FPT giá đóng cửa và HPG thế nào?` → item giá FPT `served` và item `clarify` cho HPG.
    - `Dự báo FPT, bắt đáy được chưa?` → thẻ, đoạn cuối là câu "phần chưa xử lý" nguyên văn.
    - `Giá XYZ` với `context.symbol = 'FPT'` → không có dữ liệu FPT (mã tường minh không hợp lệ không đổi sang mã ngữ cảnh).
    - Bốn mã trong một câu (mọi loại dữ liệu, không chỉ dự báo) → đề nghị tách, không trả dữ liệu mã nào.
    - Câu giá dùng phiên gần nhất khi hỏi "hôm nay" → nội dung nêu rõ ngày phiên đã dùng.
    - **Review Focus 1:** với mọi câu dữ liệu trong bảng chống bịa đang có, kết quả không đổi và không chứa câu "phần chưa xử lý".
  - `trading-day.test.js`: `Hôm nay FPT có giao dịch không?` → `clarify` (trước là `price`).
- [ ] **Step 2: Chạy, thấy lỗi.** `npx vitest run apps/api/src/chat`
- [ ] **Step 3: Cài đặt.**
  - `FILLER` khởi điểm: `cho toi, cho minh, toi, minh, xem, hoi, ve, cua, ma, co phieu, hom nay, nay, the nao, ra sao, bao nhieu, la, gi, duoc, khong, nhe, a, oi, voi, va, hay, giup, biet, muon, can, xin, vui long, di, nhu, theo, trong, tai, o, phien, ngay, gan nhat, moi nhat, hien tai, bay gio, luc nay, tuan nay, thang nay, co, cac, nhung, mot, hai`. Thêm cụm chỉ khi một câu ở bảng chống bịa cần, và ghi vào ledger.
  - `aboutSymbol` và `forecastReply` dựng item theo vế. Bỏ dòng `Chưa trả lời cho: …` ở `assistant.js:187`; mỗi mã thành vế riêng.
  - `MAX_SYMBOLS` áp cho mọi loại câu.
- [ ] **Step 4: Chạy toàn bộ test.** Kỳ vọng: PASS.
- [ ] **Step 5: Commit.** `fix(chat): split questions into clauses, no default price answer, name the part left unanswered`

---

### Task 4: Hợp đồng trả lời `items[]`, nguồn lỗi riêng phần, lưu theo từng phần

**Files:**
- Create: `db/migrations/0NN_chat_message_parts.sql`, `apps/api/src/chat/budget.js` + `budget.test.js`
- Modify: `apps/api/src/chat/assistant.js` (trả `items`, `overallStatus`), `apps/api/src/chat/forecast-cards.js` (trạng thái và độ cũ), `apps/api/src/chat/repository.js` (`addExchange`, `listMessages`), `openapi.yaml`
- Test: `apps/api/src/chat/assistant.test.js`, `apps/api/src/chat/parts.test.js` (mới)

**Interfaces:**
- Consumes: vế và item từ Task 3; thẻ có `symbol`, `horizon`, `status`, `batchId` (`forecast-cards.js`).
- Produces:
  - `withBudget(promise, ms): Promise<{ ok: true, value } | { ok: false, reason: 'timeout' | 'error' }>` (`budget.js`). Mỗi lần đọc adapter (`symbol`, `nlpNews`, `indicators`, `calendar`, …) chạy qua đây, `ms` từ `CHAT_ADAPTER_TIMEOUT_MS` (mặc định 2000). Lỗi hay timeout của một adapter chỉ làm item dùng adapter đó thành `unavailable`.
  - Mỗi kết quả của `answer()` có `content` (văn bản hiển thị như cũ), `overallStatus` và `items: { itemId, intent, symbol, horizon, requestedPeriod, status, reasonCode, freshness, sources: string[] }[]` (ít nhất một item, theo thứ tự câu hỏi, T+2 trước T+5). `itemId` là `i1, i2, …` trong lượt đó.
  - Thẻ dự báo: `ok` → `served`/`current`; `stale` → `served`/`stale`; `missing` → `missing`; adapter lỗi → `unavailable`; thiếu ngày hay lịch không đủ để quyết độ cũ → `freshness: 'unknown'` và không có câu so sánh.
  - Bảng `chat_message_parts (id bigint identity PK, message_id uuid NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE, position smallint NOT NULL, intent text NOT NULL, symbol varchar(12), horizon text CHECK (horizon IN ('t2','t5')), status text NOT NULL CHECK (status IN ('served','missing','unavailable','clarify','refused','unanswered')), reason_code text, freshness text CHECK (freshness IN ('current','stale','unknown')), ref text, UNIQUE (message_id, position))`. Gắn với tin của trợ lý.
  - Response gửi tin (`POST …/messages`) trả thêm `requestId` (`request.id` của Fastify), `overallStatus`, `items` cho tin trợ lý.

- [ ] **Step 1: Test thất bại** (`parts.test.js`, qua `createChatAssistant` với fixture của `assistant.test.js`):
  - `Dự báo T+2 và T+5 của FPT và GAS` → 4 item: FPT t2 `served` `forecast:7/FPT/t2`, FPT t5 `served`, GAS t2 `missing`, GAS t5 `missing`; `overallStatus: 'partial'`.
  - `FPT và HPG T+2/T+5`, fixture thiếu HPG T+5 → 4 item, 1 `missing`; không có câu so sánh T+5.
  - `Dự báo FPT, bắt đáy được chưa?` → các item thẻ và thêm `{ intent: 'unanswered', status: 'unanswered' }`.
  - `Có nên mua FPT không?` → `[{ intent: 'advice_request', status: 'refused' }]`, `overallStatus: 'none'`.
  - `FPT` → `[{ intent: 'clarify', symbol: 'FPT', status: 'clarify' }]`.
  - `Giá STB hôm nay` → `[{ intent: 'unknown_symbol', symbol: 'STB', status: 'missing' }]`.
  - **Review Focus 5:** `Giá và tin mới FPT` với `nlpNews` treo quá `CHAT_ADAPTER_TIMEOUT_MS` → item giá `served` đủ số, item tin `unavailable`, `overallStatus: 'partial'`, nội dung không chứa "không có bài".
  - Dải `stale` → `freshness: 'stale'`, nội dung có ngày riêng của dải.
  - Hai dải khác `modelVersion` hoặc khác `dataDate` → không có câu so sánh, có lý do (kiểm lại điều kiện đã có ở `forecast-cards.js:70-73`).
  - `budget.test.js`: promise chậm hơn `ms` → `{ ok: false, reason: 'timeout' }`; promise ném lỗi → `reason: 'error'`.
- [ ] **Step 2: Chạy, thấy lỗi.**
- [ ] **Step 3: Cài đặt.**
  - `items` dựng ở từng nhánh trả lời từ vế của Task 3.
  - `addExchange` chèn các phần trong cùng giao dịch, sau khi chèn tin trợ lý.
  - Migration áp lên staging bằng `npm run db:migrate` trong worktree staging.
- [ ] **Step 4: Chạy toàn bộ test. Trên staging: hỏi một câu, `SELECT status, freshness FROM chat_message_parts` có đúng các dòng.**
- [ ] **Step 5: Commit.** `feat(chat): per-clause answer items with unavailable and freshness, adapter budget, stored parts`

---

### Task 5: Nhật ký quản trị chỉ có metadata (H8, spec sửa mục 10.2)

**Files:**
- Create: `db/migrations/0NN_chat_message_meta.sql`
- Modify: `apps/api/src/chat/repository.js` (`listLog`, `addExchange`), `apps/api/src/server.js:588-601`, `apps/web/src/features/admin/AdminChatLogPage.jsx`, `apps/web/src/api/realApi.js:176`, `apps/web/src/api/mockApi.js` (nếu có `chatLog`), `openapi.yaml`

**Interfaces:**
- Produces:
  - `chat_messages` thêm `request_id text` và `latency_ms integer CHECK (latency_ms >= 0)`, ghi ở tin trợ lý (`request.id` của Fastify; thời gian từ lúc nhận tới lúc lưu).
  - `listLog({ limit, status })` chỉ đọc tin trợ lý và trả đúng các khóa: `request_id, created_at, user_role, intent, engine, status, filter_result, personal, latency_ms, parts: [{ intent, status, reason_code }]`. **Không** có `content`, email người dùng, `session_id`, `id` tin.
  - Câu SQL của `listLog` không chọn cột `content` (không đọc rồi bỏ).
  - Lịch sử chat của chính người dùng (`GET /chat/sessions/:id/messages`) giữ nguyên, có kiểm chủ sở hữu.

- [ ] **Step 1: Test thất bại.**
  - `listLog` (fake pool ghi lại câu lệnh): câu SQL không chứa `content` và không chứa `email`; mỗi item có đúng tập khóa trên.
  - Item có `parts` lấy từ `chat_message_parts` của tin đó.
- [ ] **Step 2: Chạy, thấy lỗi.**
- [ ] **Step 3: Cài đặt.** Trang `AdminChatLogPage` hiện cột thời gian, mã yêu cầu, vai trò, ý định, engine, trạng thái, `filter_result`, độ trễ, các phần. Bỏ cột nội dung và người dùng.
- [ ] **Step 4: Chạy toàn bộ test và `npm run build:web`. Trên staging, `curl` trực tiếp `GET /api/v1/admin/chat-log` bằng tài khoản admin: response không có khóa `content`.**
- [ ] **Step 5: Commit.** `fix(admin): chat log returns approved metadata only, no content field`

---

### Task 6: Hạn mức 30 câu/ngày, 10 câu/60 giây trượt, `clientMessageId`

**Files:**
- Create: `db/migrations/0NN_chat_admissions.sql`, `apps/api/src/chat/quota.js` + `quota.test.js`, `apps/api/src/chat/send.js` + `send.test.js`, `apps/api/acceptance/chat-quota.mjs`
- Modify: `apps/api/src/chat/repository.js` (`validateChatMessage`), `apps/api/src/server.js:588-594`, `apps/web/src/api/realApi.js:100`, `apps/web/src/features/chat/ChatPage.jsx`, `openapi.yaml`

**Interfaces:**
- Produces:
  - Bảng `chat_admissions (id uuid PK DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, session_id uuid REFERENCES chat_sessions(id) ON DELETE SET NULL, client_message_id uuid, payload_hash text, status text NOT NULL CHECK (status IN ('running','done','refunded')), message_id uuid REFERENCES chat_messages(id) ON DELETE SET NULL, accepted_at timestamptz NOT NULL)`, chỉ mục `(user_id, accepted_at)` và `UNIQUE (user_id, session_id, client_message_id)`. Không có FK cascade từ `chat_messages`, nên xóa chat không đặt lại hạn mức.
  - `vnDayStart(now: number): Date` (`quota.js`): 00:00 Asia/Ho_Chi_Minh của ngày chứa `now`.
  - `createChatQuota(pool)` trả:
    - `admit({ userId, sessionId, clientMessageId, payloadHash, now })` → `{ kind: 'admitted', admissionId } | { kind: 'replay', messageId } | { kind: 'limit', reason: 'day' | 'minute' } | { kind: 'conflict', code }`. Một giao dịch:
      1. `SELECT 1 FROM users WHERE id = $1 FOR UPDATE` (khóa theo tài khoản, như giới hạn watchlist ở SDD M5).
      2. Nếu có `clientMessageId`: tìm dòng cùng `(user_id, session_id, client_message_id)`.
         - Khác `payload_hash` → `conflict` `CHAT_CLIENT_ID_CONFLICT`.
         - `done` có `message_id` còn trong hạn TTL → `replay`. `message_id` đã bị xóa hoặc hết hạn → `conflict` `CHAT_CLIENT_ID_USED`.
         - `running` chưa quá `PROCESSING_DEADLINE_MS` (30 000) → `conflict` `CHAT_IN_PROGRESS`.
         - `running` quá hạn → đặt `refunded` rồi nhận như yêu cầu mới.
      3. Đếm dòng không `refunded`: `accepted_at > now - 60s` ≥ 10 → `limit minute`; `accepted_at >= vnDayStart(now)` ≥ 30 → `limit day`.
      4. Chèn dòng `running` với `accepted_at = now`.
    - `complete(admissionId, messageId)`: `UPDATE … SET status='done', message_id=$2 WHERE id=$1 AND status='running'`.
    - `refund(admissionId)`: `UPDATE … SET status='refunded' WHERE id=$1 AND status='running'` (chạy hai lần chỉ hoàn một lần).
  - `payloadHash = sha256(JSON.stringify([content, contextSymbol ?? null]))`. Không ghi vào log.
  - `validateChatMessage` nhận thêm `clientMessageId` (UUID, tùy chọn) và trả `{ content, contextSymbol, clientMessageId }`.
  - Lỗi 429 mã `CHAT_QUOTA_EXCEEDED`, `message` là một trong hai câu nguyên văn. Lỗi 409 mang mã ở trên. Không tính lượt.
  - `handleChatMessage({ chat, quota, assistant, user, sessionId, body, now, requestId }): Promise<{ message }>` (`send.js`). Route chỉ kiểm định dạng `sessionId` rồi gọi hàm này (`server.js` tự `listen` khi import, repo chưa có test route).

- [ ] **Step 1: Test thất bại** (`quota.test.js` với fake pool ghi lại câu lệnh; `send.test.js` với `chat`, `quota`, `assistant` giả):
  - `vnDayStart(Date.parse('2026-11-29T16:59:59Z'))` = `2026-11-28T17:00:00Z`; `vnDayStart(Date.parse('2026-11-29T17:00:00Z'))` = `2026-11-29T17:00:00Z` (Review Focus 4).
  - `admit` có `FOR UPDATE` trên `users` trước câu đếm, và câu đếm phút dùng `now - 60s` (không dùng bucket phút lịch).
  - `refund` có điều kiện `status='running'`.
  - Thứ tự trong `handleChatMessage`:
    1. validate (422)
    2. `assertSession` (404)
    3. `admit`: `replay` → trả tin đã lưu, **không** gọi `answer` (Review Focus 3); `conflict` → 409; `limit` → 429
    4. `answer`
    5. lưu, rồi `complete`
  - `answer` hoặc lưu ném lỗi không phải `ApiError` 4xx → `refund` được gọi đúng một lần.
- [ ] **Step 2: Chạy, thấy lỗi.**
- [ ] **Step 3: Cài đặt.**
  - Web gửi `clientMessageId: crypto.randomUUID()` một lần cho mỗi lần bấm gửi, và dùng lại ID đó khi thử lại.
  - `ChatPage` hiện `message` của lỗi 429 và 409.
- [ ] **Step 4: Chạy toàn bộ test, `npm run build:web`.**
- [ ] **Step 5: Nghiệm thu staging** (`apps/api/acceptance/chat-quota.mjs`, theo mẫu `calendar.mjs`: từ chối khi database không phải `_staging` hoặc cổng không phải `API_PORT`). Ca biên dùng `createChatQuota(pool).admit` với `now` cố định trên DB staging; ca HTTP dùng API staging:
  - **Biên phút:** 10 lượt lúc `T = 10:00:59.000` … `10:00:59.900`, lượt 11 lúc `10:01:00.500` → `limit minute`. Lượt lúc `10:01:59.950` (lượt đầu đã ra khỏi 60 giây) → `admitted`.
  - Qua HTTP: 10 câu liền, câu thứ 11 nhận 429 kèm câu "Quá nhanh".
  - **Biên ngày:** 30 lượt đã nhận trong ngày VN; lượt lúc `16:59:59Z` → `limit day`; lượt lúc `17:00:00Z` → `admitted`.
  - Còn đúng 1 lượt trong ngày, gửi song song 2 câu qua HTTP: đúng một câu 200, một câu 429 (Review Focus 2).
  - Gửi lại cùng `clientMessageId`: cùng `message.id`, số dòng `chat_admissions` không đổi. Gửi cùng ID khác nội dung → 409.
  - Xóa phiên chat → số lượt đã dùng trong ngày không đổi.
- [ ] **Step 6: Commit.** `feat(chat): 30 questions a day, 10 per sliding 60 seconds, idempotent client message id`

---

### Task 7: TTL 90 ngày cho lịch sử chat

**Files:**
- Create: `db/migrations/0NN_chat_retention_job.sql`, `apps/worker/src/chat-retention-cli.js`, `apps/worker/src/jobs/chat-retention.js` + `chat-retention.test.js`
- Modify: `apps/worker/src/admin-jobs-cli.js:12-17,117-131`, `apps/api/src/admin/jobs-repository.js:4-8`, `apps/api/src/chat/repository.js` (các câu đọc tin và phiên), `apps/api/src/chat/quota.js` (replay)

**Interfaces:**
- Produces:
  - `export const CHAT_TTL_DAYS = 90` (`apps/api/src/chat/repository.js`), dùng chung cho đọc và xóa.
  - Mọi câu đọc tin của API (`listMessages`, replay của `admit`, `listLog`) thêm `created_at > now() - interval '90 days'`. Phiên chỉ còn tin hết hạn không hiện trong danh sách (`updated_at > now() - interval '90 days'`).
  - Job key `chat.retention`. Migration thay hai ràng buộc `CHECK (job_key IN (…))` và `CHECK (active_job_key IN (…))` (đang ở `026_session_band.sql:52,55`) bằng danh sách cũ cộng `'chat.retention'`.
  - `purgeChat(pool, { days = 90, batch = 5000 }): Promise<{ messages: number, sessions: number, admissions: number }>` (`jobs/chat-retention.js`):
    - Xóa `chat_messages` có `created_at < now() - days` theo lô.
    - Xóa `chat_sessions` không còn tin nào và `updated_at` quá hạn.
    - Xóa `chat_admissions` có `accepted_at` cũ hơn 2 ngày (chỉ cần cho hạn mức ngày và thử lại).
    - `chat_message_parts` tự xóa theo `ON DELETE CASCADE`.
  - Lịch: `chat.retention` được xếp **mỗi ngày, kể cả cuối tuần và ngày nghỉ**, trước nhánh `return` của ngày không giao dịch trong `enqueueDailyPipeline`, cùng cách chống trùng `ON CONFLICT DO NOTHING` theo `scheduled_for`. Chạy hằng ngày bảo đảm xóa trong 24 giờ sau khi hết hạn.

- [ ] **Step 1: Test thất bại** (fake pool):
  - Câu xóa tin dùng `interval '90 days'` hoặc tham số `days`.
  - Chạy lặp tới khi một lô xóa ít hơn `batch`.
  - Trả đúng ba con số.
  - `listMessages` có điều kiện TTL.
- [ ] **Step 2: Chạy, thấy lỗi.**
- [ ] **Step 3: Cài đặt.** `chat-retention-cli.js` theo mẫu `session-profile-cli.js`. Thêm job vào `scripts`, `JOBS`.
- [ ] **Step 4: Trên staging:**
  - Chèn một tin có `created_at = now() - interval '90 days 1 minute'` và một tin 89 ngày trong cùng phiên.
  - **Trước khi chạy worker:** `GET /chat/sessions/:id/messages` chỉ trả tin 89 ngày.
  - Chạy `node apps/worker/src/chat-retention-cli.js` với `.env` staging. Kỳ vọng: chỉ tin quá hạn bị xóa khỏi DB.
  - Đặt giờ VN là Chủ nhật (hoặc ngày trong `market_holidays`) qua test của `enqueueDailyPipeline`: `chat.retention` vẫn được xếp, `market.sync` thì không.
- [ ] **Step 5: Chạy toàn bộ test. Commit.** `feat(chat): 90-day history ttl, hidden on read and purged daily`

---

### Task 8: Role chỉ đọc cho dữ liệu thị trường của chat, test chéo hai tài khoản

**Files:**
- Create: `db/roles/chat-market-readonly.sql`, `apps/api/acceptance/chat-access.mjs`
- Modify: `apps/api/src/server.js:53,98` (repository thị trường thứ hai cho chat), `apps/api/src/db/pool.js` (thêm `marketReadPool`), `.env.example`

**Interfaces:**
- Produces:
  - Biến môi trường `CHAT_MARKET_DATABASE_URL` (tùy chọn).
  - `export const marketReadPool` (`pool.js`): `null` khi không có biến.
  - `createChatAssistant({ market: marketReadPool ? createPostgresMarketRepository(marketReadPool) : market, … })`.
  - Role `stocksense_chat_market_ro` có `LOGIN`, `NOINHERIT`, không `SUPERUSER`, không `BYPASSRLS`, chỉ `SELECT` trên:
    - `symbols`, `daily_prices`, `market_batches`, `forecast_ranges`, `market_holidays`
    - `market_index_daily`, `market_indices`, `market_summary`, `index_memberships`
    - `news_items`, `news_item_symbols`, `nlp_news`, `symbol_session_profile`
    - `market_calendar_coverage`, `symbol_session_exceptions`

- [ ] **Step 1: Viết `db/roles/chat-market-readonly.sql`.** Tạo role nếu chưa có, `REVOKE ALL ON ALL TABLES IN SCHEMA public`, rồi `GRANT SELECT` đúng danh sách. Mật khẩu truyền bằng biến psql `:'password'`, không ghi trong file.
- [ ] **Step 2: Chủ dự án chạy trên staging** (role ứng dụng không có quyền tạo role). Nhờ gõ: `! sudo -u postgres psql -d stocksense_staging -v password=… -f db/roles/chat-market-readonly.sql`. Sau đó thêm `CHAT_MARKET_DATABASE_URL` vào `.env` staging (`chmod 600`).
- [ ] **Step 3: Viết `chat-access.mjs`** (chặn như `calendar.mjs`). Kỳ vọng exit 0 khi:
  - Kết nối bằng `CHAT_MARKET_DATABASE_URL`: `SELECT 1 FROM users LIMIT 1`, `SELECT 1 FROM chat_messages LIMIT 1` và `SELECT 1 FROM chat_admissions LIMIT 1` đều lỗi `42501`. Với từng bảng trong danh sách, `SELECT 1 … LIMIT 1` đều được. `SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user` ra `false, false`.
  - Qua HTTP, với `trader` và `analyst`, xen kẽ trên cùng API:
    - Phiên của trader thì analyst đọc nhận 404, gửi tin nhận 404, xóa nhận 404.
    - "Danh mục của tôi" của mỗi người chỉ ra mã của chính người đó.
    - Gửi lại `clientMessageId` của trader bằng tài khoản analyst không trả tin của trader.
  - Mỗi loại câu dữ liệu (giá, dự báo, so sánh, tin, chỉ báo, thị trường, lịch) trả 200 qua pool chỉ đọc (Review Focus 6).
- [ ] **Step 4: Chạy toàn bộ test. Commit.** `feat(chat): market reads through a read-only role, cross-account acceptance`

---

### Task 9: Kho FAQ theo từ khóa

**Files:**
- Modify: `apps/api/src/chat/faq.js`, `apps/api/src/chat/faq.test.js`

**Interfaces:**
- Produces:
  - Mỗi mục: `{ id, topic, title, keywords: string[] (đã bỏ dấu), text, version, sources: string[] (trang công khai được phép), approvedBy: string|null, updatedAt }`.
  - `findFaq(norm)` (câu đã bỏ dấu, nên có dấu và không dấu cho cùng kết quả) chấm theo số từ khóa khớp nguyên cụm và vẫn chỉ trả khi câu hỏi nghĩa (`ASKS_MEANING`):
    - Một mục điểm cao nhất → `{ kind: 'match', entry }`.
    - Nhiều mục **khác `topic`** cùng điểm cao nhất → `{ kind: 'choose', entries }`; trợ lý trả `clarify` liệt kê tiêu đề các mục đã duyệt, không trộn nội dung.
    - Không khớp → `null`.

- [ ] **Step 1: Test thất bại.**
  - `dai gia 80% nghia la gi` và `dải giá 80% nghĩa là gì` (sau chuẩn hóa) → `band-80`.
  - `muc bien dong la gi` → `volatility-level`.
  - `do phu thuc te cua dai la bao nhieu` → `coverage-v1`.
  - `vi sao khong du bao tang giam` → `no-direction`.
  - Câu khớp đều hai mục khác `topic` → `choose`, không có nội dung của mục nào.
  - Mọi mục có `approvedBy: null`, nên không bật cờ nháp thì `answerFaq` không phục vụ; bật cờ thì có nhãn "Bản nháp chưa duyệt".
  - Nội dung `coverage-v1` chứa đủ `74,3%`, `78/105`, `56,7%`, `34/60`, `12–25/11/2026`, `27/11`, `rangecast-v1`, và câu `Không dùng để mô tả rangecast-v2`.
  - `Vì sao dải FPT rộng?` → giải thích ý nghĩa dải, không chứa "do tin" hay "do thanh khoản".
- [ ] **Step 2: Chạy, thấy lỗi.**
- [ ] **Step 3: Cài đặt.** Đổi `topic` regex của `band-80` sang `keywords`, rồi thêm ba mục nháp:
  - `volatility-level`
  - `coverage-v1`: số đo và quy tắc tính lấy nguyên từ spec sửa mục 4
  - `no-direction`

  Mục nào trùng thuật ngữ thì FAQ đã duyệt được ưu tiên; khi chưa duyệt, chat dùng thuật ngữ (hành vi hiện có).
- [ ] **Step 4: Chủ dự án duyệt.** Gửi chủ dự án bốn đoạn văn. Chỉ điền `approvedBy` cho đoạn đã được duyệt bằng lời trong phiên. Không đoạn nào được duyệt thì giữ `null` và ghi lại.
- [ ] **Step 5: Chạy toàn bộ test. Commit.** `feat(chat): keyword FAQ store with versions, ambiguity asks, methodology drafts`

---

### Task 10: Nghiệm thu 1b trên staging

**Files:**
- Create: `apps/api/acceptance/chat-1b.mjs` (chặn như `calendar.mjs`)
- Modify: `apps/api/acceptance/README.md` (mục "Chat 1b", bảng kết quả kèm ngày chạy)

- [ ] **Step 1:** Chạy lại `chat-cards.mjs` ca A, `calendar.mjs` ca A, `chat-quota.mjs`, `chat-access.mjs`. Kỳ vọng: tất cả exit 0.
- [ ] **Step 2: `chat-1b.mjs` qua HTTP staging**, mỗi ca kiểm `items[].status` và nội dung (spec sửa mục 8, bảng ca nghiệm thu):
  - `FPT và HPG T+2/T+5` với HPG T+5 thiếu → 4 item, 1 `missing`, không so T+5.
  - `FPT T+2, HPG T+5` → 2 item, không so sánh.
  - `Giá và tin mới FPT` với `CHAT_ADAPTER_TIMEOUT_MS=1` cho tin (biến riêng cho staging) → giá `served`, tin `unavailable`.
  - Dải cũ / lịch chưa đủ → có ngày riêng, "chưa xác định được phiên đáo hạn", không so sánh.
  - `Giá XYZ` với `context.symbol = FPT` → không có dữ liệu FPT.
  - `FPT T+5 bao nhiêu, có nên bán không?` → chặn cả câu, nói phần tra cứu chưa được thực hiện.
  - `FPT` → hỏi lại. `Dự báo FPT, bắt đáy được chưa?` → thẻ, câu "phần chưa xử lý", dòng `unanswered` trong `chat_message_parts`.
  - `Tin mới về FPT` khớp 3 tin đầu của `GET /api/v1/symbols/FPT/nlp-news` (cửa sổ mặc định), có nhãn "Tối đa 3 tin mỗi mã"; tin có hostname ngoài allowlist không có link.
  - `GET /api/v1/admin/chat-log` bằng admin: không có khóa `content`.
  - LM Studio tắt (hoặc không cấu hình): mọi ca trên vẫn như cũ.
- [ ] **Step 3: Canary log.** Gửi qua HTTP một câu chứa `CANARY-<uuid>` (hợp lệ) và một câu chứa canary khác bị 422 (quá dài). `grep` cả hai canary trong log stdout của API staging và log PostgreSQL nếu đọc được: kỳ vọng không thấy. Ghi rõ nơi nào chưa kiểm được (proxy, APM, LM Studio, backup).
- [ ] **Step 4:** Grep "không gọi model" ở Global Constraints ra rỗng. `npx vitest run` đạt hết. Bản đang chạy không đổi (`git -C ../StockSenseVN status --short`).
- [ ] **Step 5: Ghi các bước triển khai bản thật vào README, không tự chạy.**
  - Chạy migration.
  - Chủ dự án chạy `db/roles/chat-market-readonly.sql` trên database thật, rồi đặt `CHAT_MARKET_DATABASE_URL`.
  - Khởi động lại API 3100 và worker.
  - Kiểm `chat.retention` xuất hiện ở trang Jobs, kể cả ngày không giao dịch.
- [ ] **Step 6: Commit.** `test(chat): staging acceptance for phase 1b`

---

## Không nằm trong plan này

- **RLS:** ngoại lệ E1. Plan riêng, cần đổi chủ sở hữu bảng (không coi `FORCE ROW LEVEL SECURITY` là thay quyền tối thiểu), phải xong trước khi mở khách.
- **Hành vi mới cho câu trộn:** chờ sửa FR-M12-03 / AC-22.
- **Cập nhật AC-21 trong PRD:** chủ dự án làm.
- **Quyền xóa sớm, thời hạn backup, tránh khôi phục nội dung đã xóa, thời hạn log kỹ thuật, kiểm LM Studio có lưu prompt không:** chốt riêng trước khi mở khách (spec sửa mục 10.5); TTL chat không áp cho backup hay log.
- **Xem nội dung chat ở trang admin:** bỏ trong 1b (ngoại lệ E4).
- **Mọi việc dùng model (Giai đoạn 2):** cờ phân loại, chọn biến thể FAQ, hàng đợi và ngân sách 6 giây.
- **Bộ khóa đánh giá phát hành** (50 câu DB, 20 bẫy, 100/100 lời khuyên): cần người giữ độc lập, làm trước Giai đoạn 2–3.
- **Đưa 1b lên bản đang chạy:** Task 10 chỉ ghi các bước triển khai.

---

# Giai đoạn 2a: Bonsai lập kế hoạch truy vấn (thử nghiệm staging)

**Thêm 2026-11-30** theo `docs/superpowers/specs/2026-11-30-chat-llm-planner-design.md` (phương án A, 5 bước của chủ dự án).
Ràng buộc "không gọi model" ở Global Constraints chỉ còn áp cho `CHAT_PLANNER=off` (mặc định). Mọi ràng buộc khác giữ nguyên.

**Ràng buộc riêng của 2a:**
- `CHAT_PLANNER` khác `off` chỉ chạy khi `DATABASE_URL` là database `_staging`; ngược lại API dừng khởi động với lỗi rõ ràng.
- Chỉ câu tổng hợp tới model. Câu dữ liệu riêng và câu bị luật chặn không bao giờ tới model.
- Không log câu, prompt hay completion. Không thêm phụ thuộc (dùng `fetch` có sẵn của Node 22).
- Không đổi chính sách chặn câu trộn; không bật `primary` mặc định.

### Task 11: Hợp đồng QueryPlan, kiểm kế hoạch, prompt, ca hồi quy đầu tiên

**Files:** Create `apps/api/src/chat/planner/plan.js` + `plan.test.js`.

**Interfaces — Produces:**
- `PLAN_SCHEMA` (JSON Schema gửi `response_format`), `PLAN_VERSION`, `PROMPT_VERSION`, `buildMessages({ question, contextSymbol })`
  (system prompt có bảng định nghĩa intent của spec 2a §4 và ví dụ đối chiếu).
- `validateQueryPlan(raw, { question, contextSymbol, known: Set<string> })` → `{ ok: true, items } | { ok: false, reason }`. `reason` ∈
  `schema`, `unfounded_symbol`, `bad_target`, `too_many_items`.

- [ ] Test thất bại: ca hồi quy FPT T+2 / HPG T+5 / giải thích (kế hoạch đúng → ok, 3 mục, targets [0,1]); mã không có trong câu →
  `unfounded_symbol`; targets trỏ mục không phải forecast → `bad_target`; trường lạ hoặc intent lạ → `schema`; mã có căn cứ mà
  không theo dõi → mục `unknown_symbol`; câu không nêu mã + context FPT → chấp nhận FPT.
- [ ] Cài đặt, chạy toàn bộ test, commit `feat(chat): QueryPlan contract and validation for the LLM planner`.

### Task 12: LmStudioClient và hàng đợi có ngân sách

**Files:** Create `apps/api/src/chat/planner/client.js` + `client.test.js`.

**Interfaces — Produces:** `createPlannerClient({ baseUrl, model, apiKey, fetch, budgetMs = 6000, running = 2, waiting = 5 })` →
`{ plan({ question, contextSymbol, priority: 'primary' | 'shadow' }) → { ok, raw?, reason?, waitMs, inferenceMs } , stats() }`.
`reason` ∈ `timeout`, `busy`, `http`, `parse`, `network`.

- [ ] Test thất bại (fetch giả): body có `stream:false`, `reasoning_effort:'none'`, `response_format.type:'json_schema'`, Bearer khi có
  khóa; ngân sách tính cả chờ (lượt thứ 3 chờ rồi timeout khi 2 lượt đầu treo); slot chỉ trả khi fetch kết thúc sau abort; shadow không
  xếp hàng (`busy` khi hết slot); hàng chờ đầy → `busy`.
- [ ] Cài đặt, commit `feat(chat): LM Studio planner client with a shared budgeted queue`.

### Task 13: Thực thi kế hoạch, chế độ primary, fallback

**Files:** Modify `apps/api/src/chat/assistant.js`, `apps/api/src/server.js`, `.env.example`; test trong `assistant.test.js`.

- [ ] Test thất bại (planner giả): primary + kế hoạch hồi quy → 2 thẻ đúng + câu giải thích (không so hai kỳ hạn, không nêu nguyên
  nhân); kế hoạch `advice` → chặn cả câu; planner timeout / kế hoạch không hợp lệ → kết quả bằng baseline và `plannerFallback` có lý do;
  câu "Danh mục của tôi" và câu lệnh mua không gọi planner; mode `off` không gọi planner.
- [ ] Cài đặt; `server.js` từ chối khởi động khi `CHAT_PLANNER` ≠ `off` mà database không phải `_staging`.
- [ ] Commit `feat(chat): execute validated query plans in primary mode, rules as fallback`.

### Task 14: Chế độ shadow

- [ ] Test thất bại: shadow trả đúng response baseline, không chờ planner; planner chạy sau với `priority:'shadow'`; nhóm khác biệt đúng
  (`same`, `intent`, `pair`, `missing_part`, `extra_part`, `invalid_plan`, `timeout`, `skipped_busy`); bản ghi log chỉ có khóa metadata
  cho phép, không có câu hỏi.
- [ ] Cài đặt, commit `feat(chat): shadow mode scores the planner without touching the answer`.

### Task 15: Bộ phát triển 60 câu và bộ chấm offline

**Files:** Create `apps/api/eval/chat-planner/dev-set.json`, `fixture.js`, `score.js` + `score.test.js`, `run.mjs`.

- [ ] Soạn bộ câu và nhãn **trước** lần chạy đầu; commit riêng `test(chat): planner development set, labelled before the first run`.
- [ ] `score.js` (thuần, có test): so mục mong đợi với mục thực tế → đúng đủ, thiếu, thừa, sai intent, sai cặp, hỏi lại thừa, chặn nhầm,
  bỏ sót lời khuyên. `run.mjs`: baseline (off) và Bonsai (primary, kèm kế hoạch thô) trên cùng fixture, ghi JSON + bảng Markdown theo nhóm,
  p50/p95 gồm cả lượt lỗi.
- [ ] Commit `test(chat): offline scorer for baseline and planner`.

### Task 16: Chạy, đối chiếu, báo cáo, PR

- [ ] Chạy `run.mjs` với Bonsai thật (chỉ câu tổng hợp). Ghi báo cáo `docs/reports/2026-11-30-chat-planner-eval.md`: phiên bản model,
  quantization, prompt/schema, bảng theo nhóm, timeout/fallback, p95, đối chiếu tiêu chí spec 2a §10.
- [ ] Nếu lỗi tập trung ở forecast/indicator hoặc bỏ vế: sửa prompt theo spec 2a §10, tăng `PROMPT_VERSION`, chạy lại; giữ cả hai lần chạy
  trong báo cáo.
- [ ] Shadow trên staging bằng câu tổng hợp qua HTTP; ghi nhóm khác biệt từ log metadata.
- [ ] Commit, push nhánh, đưa link PR. Dừng; không bật `primary` mặc định.
