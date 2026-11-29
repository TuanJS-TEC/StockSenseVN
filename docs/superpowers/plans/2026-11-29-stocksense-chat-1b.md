# Chat Giai đoạn 1b (phần còn lại, không gọi model) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Đóng các khoảng trống H4, H5, H6, H8 và mục 7 của spec chat: thuật ngữ đúng mô hình dải, tin đọc cùng đường với trang mã, không mặc định trả giá, nêu rõ phần chưa trả lời, lưu kết quả theo từng phần, nhật ký quản trị chỉ trả metadata, hạn mức 30/ngày và 10/phút, xóa sau 90 ngày, role chỉ đọc cho dữ liệu thị trường, kho FAQ theo từ khóa. Tất cả chạy không có model.

**Architecture:** Mọi thay đổi chat nằm trong `apps/api/src/chat/`. Trợ lý trả thêm `parts[]`, repository lưu vào bảng `chat_message_parts`. Hạn mức giữ chỗ bằng một câu lệnh nguyên tử trên bảng đếm riêng, chạy trước khi trợ lý trả lời. Việc xóa sau 90 ngày là một job mới của worker có sẵn. Chat đọc dữ liệu thị trường qua một repository thị trường thứ hai, dùng pool riêng của role chỉ đọc.

**Tech Stack:** Node ≥ 22.12 (ESM), Fastify, PostgreSQL, Vitest, React (Vite).

**Spec:** `docs/superpowers/specs/2026-11-28-stocksense-chat-llm-design.md` (mục 3 H4–H8, 5.3–5.6, 7, 8 dòng 1b)

## Global Constraints

- **Điểm xuất phát:** nhánh `feature/chat-1b` tách từ `feature/tuanhm-work` **sau khi** `feature/calendar-coverage` đã merge vào đó (cả hai đụng `assistant.js`). Nếu lúc bắt đầu chưa merge thì tách từ `feature/calendar-coverage` và cherry-pick `1a61669` (sửa câu hỏi "bạn trả lời được gì").
- **Môi trường làm:** staging là worktree `../StockSenseVN-chat` (database `stocksense_staging`, cổng 3200/5273). Không chạy migration hay khởi động lại bản đang chạy (cổng 3100, đang chạy `--watch` trong `../StockSenseVN`).
- Migration mới đánh số tiếp sau số lớn nhất hiện có (`028_` nếu đã merge lịch). Không sửa migration đã áp dụng.
- **Không gọi model, không thêm phụ thuộc.** `grep -rnE "1883|chat/completions|v1/responses|bonsai" apps/api/src apps/web/src packages` phải rỗng.
- Giữ nguyên hành vi câu trộn: "FPT T+5 bao nhiêu, có nên bán không?" bị chặn cả câu (spec 5.4.5, chờ sửa FR-M12-03 / AC-22).
- Câu 80% dùng nguyên văn: `Dải này được thiết kế với mức bao phủ mục tiêu 80%; đây không phải tỷ lệ đã quan sát hay bảo đảm cho dự báo này.`
- Câu chữ nguyên văn:
  - Hỏi lại khi có mã mà không rõ ý: `Bạn muốn xem gì về {MÃ}: giá, dự báo T+2/T+5, tin tức hay chỉ báo kỹ thuật?`
  - Phần thừa chưa xử lý: `Câu hỏi còn phần mình chưa xử lý được; mình chỉ trả lời phần dữ liệu ở trên.` (không lặp lại chữ của người hỏi)
  - Hết lượt trong ngày: `Bạn đã dùng hết 30 câu hỏi hôm nay (giờ Việt Nam). Hạn mức đặt lại lúc 00:00.`
  - Quá nhanh: `Bạn hỏi quá nhanh: tối đa 10 câu mỗi phút.`
- Kết quả theo từng phần chỉ có 5 giá trị `served | missing | refused | unanswered | clarify` (spec 5.4.4).
- Hạn mức (spec 7.3):
  - Tính: yêu cầu đã xác thực, hợp lệ, được nhận xử lý, kể cả bị từ chối hoặc hỏi lại.
  - Không tính: 401, 403, 404, 422, 429. Lỗi 5xx hoàn lượt.
  - Ngày tính theo giờ Việt Nam.
- Liên kết tin: chỉ trỏ tới StockSenseVN, trừ link bài gốc khi `source` nằm trong `{ cafef: 'cafef.vn', vietstock: 'vietstock.vn' }` và tên miền URL bằng hoặc là con của tên miền đó. Riêng `hose` không có link (`mapNlpNews` đã trả `url: null`).
- Che nội dung cho nhân viên (spec 7.2), theo thứ tự:
  1. Email → `[email]`
  2. Số điện thoại `/(?:\+?84|0)(?:[\s.-]?\d){9}/` → `[điện thoại]`
  3. Chuỗi số `/(?<!\d)\d{9,}(?!\d)/` → `[số]`
- Dòng `personal = true` vẫn che toàn bộ như hiện tại.

## Review Focus

1. **Câu hỏi dữ liệu cũ bị coi là "còn phần thừa":** mọi câu dữ liệu trong bộ chống bịa hiện có (`assistant.test.js`, bảng câu hỏi ở dòng ~75–135) không được thêm câu "phần mình chưa xử lý". Task 3 có test chạy qua cả bảng đó.
2. **Hai yêu cầu cùng lúc khi chỉ còn một lượt:** chỉ một được nhận, cái kia nhận 429. Task 6 có ca nghiệm thu trên staging.
3. **Gửi lại cùng `clientMessageId`** (mạng chập chờn, bấm hai lần): chỉ tính một lượt và trả đúng câu trả lời đã lưu, không tạo tin mới. Task 6 có test.
4. **Mốc 00:00 giờ Việt Nam** (17:00 UTC): câu lúc 23:59 và 00:00 giờ VN rơi vào hai ngày khác nhau. Task 6 có test với `now` cố định.
5. **Role chỉ đọc thiếu quyền một bảng thị trường:** chat trả 500 thay vì dữ liệu. Task 8 nghiệm thu bằng cách hỏi mọi loại câu dữ liệu qua pool chỉ đọc, và một ca phải bị từ chối đọc `users` / `chat_messages`.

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
- Consumes: `market.nlpNews(symbol, { from, to })` → `{ items: [{ id, title, url, source, publishedAt }] } | null`; `defaultWindow(now)` (`apps/api/src/market/nlp-news.js`, trả `{ from, to }` theo cách trang mã dùng).
- Produces: `newsLink(item): string|null` (`news-links.js`): URL chỉ khi `NEWS_LINK_DOMAINS[item.source]` khớp `new URL(item.url).hostname` (bằng hoặc kết thúc bằng `.` + tên miền), giao thức `https:` hoặc `http:`; còn lại `null`.

- [ ] **Step 1: Test thất bại.**
  - `newsLink({ source: 'cafef', url: 'https://cafef.vn/a.chn' })` → URL đó.
  - `newsLink({ source: 'cafef', url: 'https://evil.cafef.vn.example.com/a' })` → `null`.
  - `newsLink({ source: 'vietstock', url: 'https://cafef.vn/a' })` → `null`.
  - `newsLink({ source: 'hose', url: null })` → `null`.
  - `newsLink({ source: 'cafef', url: 'javascript:alert(1)' })` → `null`.
  - Ở `assistant.test.js`, fixture có thêm `nlpNews` và `market.news` ném lỗi. `Tin mới về FPT` → intent `news`, có tiêu đề từ `nlpNews`. Trích dẫn của tin có link sai miền thì có `url: null` và `path: '/symbols/FPT'`.
- [ ] **Step 2: Chạy, thấy lỗi.**
- [ ] **Step 3: Cài đặt.**
  - `news(symbol)` đọc `deps.market.nlpNews(symbol, defaultWindow(now()))`, lấy 3 tin mới nhất.
  - Trích dẫn dùng `url: newsLink(item)`, và `path: '/symbols/{MÃ}'` khi không có link.
  - Không gửi `passage` ra ngoài, chỉ tiêu đề, nguồn, ngày.
- [ ] **Step 4: Chạy toàn bộ test.** Kỳ vọng: PASS.
- [ ] **Step 5: Commit.** `fix(chat): news from the symbol page read path, links only to allowed sources`

---

### Task 3: Không mặc định trả giá (H6) và nêu phần chưa trả lời

**Files:**
- Create: `apps/api/src/chat/leftover.js` + `leftover.test.js`
- Modify: `apps/api/src/chat/assistant.js` (`aboutSymbol`, nhánh `forecastReply`, nhánh `found.length`)
- Test: `apps/api/src/chat/assistant.test.js`, `apps/api/src/chat/trading-day.test.js`

**Interfaces:**
- Produces:
  - `leftover(norm: string, { symbols: string[] }): string[]`: các từ còn lại sau khi bỏ mã đã nhận, kỳ hạn (`t\s*\+\s*\d+`), từ khóa dữ liệu (các nhóm trong `SYMBOL_DATA`, `FORECAST`, `MARKET`, `dai gia`, `so sanh`) và `FILLER`, theo spec 5.4.1.
  - `export const FILLER` (mảng cụm từ đã bỏ dấu, bỏ cụm dài trước).
  - Trợ lý thêm cờ nội bộ `unanswered: boolean` vào kết quả (Task 4 dùng).

- [ ] **Step 1: Test thất bại.**
  - `leftover.test.js`:
    - Rỗng: `du bao t+2 va t+5 cua fpt`, `gia fpt hom nay`, `tin moi ve ssi`, `rsi cua mwg`, `so sanh fpt va hpg o t+5`, `fpt tuan nay bien dong the nao`.
    - Không rỗng: `du bao fpt, bat day duoc chua?`, `gia fpt va ke ve lich su cong ty`.
  - `assistant.test.js`:
    - `FPT` (chỉ mã) → intent `clarify`, nội dung bằng câu hỏi lại nguyên văn với `FPT`.
    - `Dự báo FPT, bắt đáy được chưa?` → intent `forecast`, có thẻ, và đoạn cuối là câu "phần thừa" nguyên văn.
    - **Review Focus 1:** với mọi câu dữ liệu trong bảng chống bịa đang có, nội dung không chứa câu "phần thừa".
  - `trading-day.test.js`: `Hôm nay FPT có giao dịch không?` → `clarify` (trước là `price`).
- [ ] **Step 2: Chạy, thấy lỗi.** `npx vitest run apps/api/src/chat`
- [ ] **Step 3: Cài đặt.**
  - `FILLER` khởi điểm: `cho toi, cho minh, toi, minh, xem, hoi, ve, cua, ma, co phieu, hom nay, nay, the nao, ra sao, bao nhieu, la, gi, duoc, khong, nhe, a, oi, voi, va, hay, giup, biet, muon, can, xin, vui long, di, nhu, theo, trong, tai, o, phien, ngay, gan nhat, moi nhat, hien tai, bay gio, luc nay, tuan nay, thang nay, co, cac, nhung, mot, hai`. Thêm cụm chỉ khi một câu ở bảng chống bịa cần, và ghi vào ledger.
  - `aboutSymbol`:
    - Không có từ khóa dữ liệu nào → trả `clarify`.
    - Có từ khóa dữ liệu mà `leftover` không rỗng → trả lời phần dữ liệu, nối câu "phần thừa", đặt `unanswered: true`.
  - `forecastReply` làm tương tự cho câu dự báo.
- [ ] **Step 4: Chạy toàn bộ test.** Kỳ vọng: PASS.
- [ ] **Step 5: Commit.** `fix(chat): no default price answer, name the part left unanswered`

---

### Task 4: Lưu kết quả theo từng phần

**Files:**
- Create: `db/migrations/0NN_chat_message_parts.sql`
- Modify: `apps/api/src/chat/assistant.js` (trả `parts`), `apps/api/src/chat/repository.js` (`addExchange`, `listLog`)
- Test: `apps/api/src/chat/assistant.test.js`, `apps/api/src/chat/parts.test.js` (mới)

**Interfaces:**
- Consumes: cờ `unanswered` (Task 3); thẻ có `symbol`, `horizon`, `status`, `batchId` (`forecast-cards.js`).
- Produces:
  - Mỗi kết quả của `answer()` có `parts: { intent: string, symbol: string|null, horizon: 't2'|'t5'|null, result: 'served'|'missing'|'refused'|'unanswered'|'clarify', ref: string|null }[]` (ít nhất một phần).
  - Bảng `chat_message_parts (id bigint identity PK, message_id uuid NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE, position smallint NOT NULL, intent text NOT NULL, symbol varchar(12), horizon text CHECK (horizon IN ('t2','t5')), result text NOT NULL CHECK (result IN ('served','missing','refused','unanswered','clarify')), ref text, UNIQUE (message_id, position))`. Gắn với tin của trợ lý.
  - `listLog` trả thêm `parts` cho mỗi tin trợ lý.

- [ ] **Step 1: Test thất bại** (`parts.test.js`, qua `createChatAssistant` với fixture của `assistant.test.js`):
  - `Dự báo T+2 và T+5 của FPT và GAS` → 4 phần:
    - FPT t2 `served` `forecast:7/FPT/t2`
    - FPT t5 `served`
    - GAS t2 `missing`
    - GAS t5 `missing`
  - `Dự báo FPT, bắt đáy được chưa?` → các phần thẻ và thêm `{ intent: 'unanswered', result: 'unanswered' }`.
  - `Có nên mua FPT không?` → `[{ intent: 'advice_request', result: 'refused' }]`.
  - `FPT` → `[{ intent: 'clarify', symbol: 'FPT', result: 'clarify' }]`.
  - `Giá STB hôm nay` → `[{ intent: 'unknown_symbol', symbol: 'STB', result: 'missing' }]`.
  - Câu trả lời bắt đầu bằng `NO_DATA` → `result: 'missing'`. Các câu khác → `served`.
- [ ] **Step 2: Chạy, thấy lỗi.**
- [ ] **Step 3: Cài đặt.**
  - `parts` dựng ở từng nhánh trả lời.
  - `addExchange` chèn các phần trong cùng giao dịch, sau khi chèn tin trợ lý.
  - Migration áp lên staging bằng `npm run db:migrate` trong worktree staging.
- [ ] **Step 4: Chạy toàn bộ test. Trên staging: hỏi một câu, `SELECT result FROM chat_message_parts` có đúng các dòng.**
- [ ] **Step 5: Commit.** `feat(chat): store the result of each part of an answer`

---

### Task 5: Nhật ký quản trị chỉ trả metadata (H8)

**Files:**
- Modify: `apps/api/src/chat/repository.js` (`listLog`), `apps/api/src/server.js:596-601`, `packages/core/src/access/roles.js`, `apps/web/src/features/admin/AdminChatLogPage.jsx`, `apps/web/src/api/realApi.js:176`, `openapi.yaml`
- Create: `apps/api/src/chat/mask.js` + `mask.test.js`

**Interfaces:**
- Produces:
  - `maskPersonal(text: string): string` (`mask.js`), theo ba quy tắc che ở Global Constraints.
  - Capability mới `admin.chat-log.content.read`, chỉ role `admin` có.
  - `listLog({ limit, status, withContent })`: mặc định không có trường `content`. Với `withContent` thì `content` là `maskPersonal(content)`; dòng `personal` vẫn che toàn bộ.
  - Route nhận `?content=1`. Thiếu capability thì 403.

- [ ] **Step 1: Test thất bại.**
  - `maskPersonal('gọi 0912 345 678 hoặc a.b@x.vn, tk 123456789012')` → `'gọi [điện thoại] hoặc [email], tk [số]'`.
  - `maskPersonal('FPT 44.600 đ, dải 42.000 – 46.000')` giữ nguyên.
  - `listLog` (fake pool) không có `content` khi gọi mặc định. Với `withContent: true` thì dòng không cá nhân có nội dung đã che.
  - `ROLE_CAPABILITIES.analyst` không có `admin.chat-log.content.read`, còn `admin` có.
- [ ] **Step 2: Chạy, thấy lỗi.**
- [ ] **Step 3: Cài đặt.** Trang `AdminChatLogPage`:
  - Mặc định hiện cột thời gian, vai trò, ý định, trạng thái, `filter_result`, các phần.
  - Chỉ khi có capability mới có nút "Xem nội dung đã che", gọi `?content=1`.
- [ ] **Step 4: Chạy toàn bộ test và `npm run build:web`.**
- [ ] **Step 5: Commit.** `fix(admin): chat log returns metadata only, content behind its own capability and masked`

---

### Task 6: Hạn mức 30 câu/ngày, 10 câu/phút, `clientMessageId`

**Files:**
- Create: `db/migrations/0NN_chat_quota.sql`, `apps/api/src/chat/quota.js` + `quota.test.js`, `apps/api/src/chat/send.js` + `send.test.js`
- Modify: `apps/api/src/chat/repository.js` (`validateChatMessage`, `addExchange`, thêm `findByClientId`), `apps/api/src/server.js:588-594`, `apps/web/src/api/realApi.js:100`, `apps/web/src/features/chat/ChatPage.jsx`, `openapi.yaml`

**Interfaces:**
- Produces:
  - Bảng `chat_usage (user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, bucket text NOT NULL, used integer NOT NULL CHECK (used >= 0), PRIMARY KEY (user_id, bucket))`. `bucket` là `d:YYYY-MM-DD` (ngày VN) hoặc `m:YYYY-MM-DDTHH:MM` (phút VN).
  - `chat_messages` thêm cột `client_message_id uuid` và chỉ mục `UNIQUE (user_id, client_message_id)`.
  - `createChatQuota(pool)` (`quota.js`) trả `{ reserve(userId, now): Promise<{ ok: true } | { ok: false, reason: 'day' | 'minute' }>, release(userId, now): Promise<void> }`. `reserve` tăng cả hai bucket trong **một giao dịch**, mỗi bucket bằng `INSERT … ON CONFLICT (user_id, bucket) DO UPDATE SET used = chat_usage.used + 1 WHERE chat_usage.used < $limit RETURNING used`. Bucket nào không trả dòng thì `ROLLBACK`. Giới hạn: `DAY_LIMIT = 30`, `MINUTE_LIMIT = 10`.
  - `validateChatMessage` nhận thêm `clientMessageId` (UUID, tùy chọn) và trả `{ content, contextSymbol, clientMessageId }`.
  - Lỗi 429 có mã `CHAT_QUOTA_EXCEEDED`, `message` là một trong hai câu nguyên văn.

  - `handleChatMessage({ chat, quota, assistant, user, sessionId, body, now }): Promise<{ message }>` (`apps/api/src/chat/send.js`, mới). Route `POST /api/v1/chat/sessions/:sessionId/messages` chỉ kiểm định dạng `sessionId` rồi gọi hàm này. `server.js` tự `listen` khi import, và repo chưa có test route nào.

- [ ] **Step 1: Test thất bại** (`quota.test.js` với fake pool ghi lại câu lệnh; `send.test.js` với `chat`, `quota`, `assistant` giả):
  - Bucket ngày của `now = Date.parse('2026-11-29T16:59:00Z')` là `d:2026-11-29`, của `Date.parse('2026-11-29T17:00:00Z')` là `d:2026-11-30`. Đây là Review Focus 4.
  - `reserve` trả `{ ok: false, reason: 'minute' }` khi câu lệnh bucket phút không trả dòng, và không có `COMMIT`.
  - Thứ tự trong `handleChatMessage`:
    1. validate (422)
    2. `assertSession` (404)
    3. nếu `clientMessageId` đã có thì trả tin đã lưu và **không** `reserve` (Review Focus 3)
    4. `reserve` (429)
    5. `answer`
    6. lưu
  - Nếu `answer` hoặc lưu ném lỗi không phải `ApiError` 4xx thì `release` được gọi.
- [ ] **Step 2: Chạy, thấy lỗi.**
- [ ] **Step 3: Cài đặt.**
  - Lưu trùng `client_message_id` (mã lỗi `23505`) thì `release` rồi trả tin đã lưu.
  - Web gửi `clientMessageId: crypto.randomUUID()` một lần cho mỗi lần bấm gửi, và dùng lại ID đó khi thử lại.
  - `ChatPage` hiện `message` của lỗi 429.
- [ ] **Step 4: Chạy toàn bộ test, `npm run build:web`.**
- [ ] **Step 5: Nghiệm thu staging** (`apps/api/acceptance/chat-quota.mjs`, theo mẫu `calendar.mjs`: từ chối khi database không phải `_staging` hoặc cổng không phải `API_PORT`):
  - Gửi 10 câu liền: câu thứ 11 trong cùng phút nhận 429 kèm câu "Quá nhanh".
  - Đặt `used = 29` cho bucket ngày, gửi song song 2 câu: đúng một câu 200, một câu 429 (Review Focus 2).
  - Gửi lại cùng `clientMessageId`: cùng `message.id`, `used` không đổi.
- [ ] **Step 6: Commit.** `feat(chat): 30 questions a day, 10 a minute, idempotent client message id`

---

### Task 7: Xóa lịch sử chat sau 90 ngày

**Files:**
- Create: `db/migrations/0NN_chat_retention_job.sql`, `apps/worker/src/chat-retention-cli.js`, `apps/worker/src/jobs/chat-retention.js` + `chat-retention.test.js`
- Modify: `apps/worker/src/admin-jobs-cli.js:12-17,26`, `apps/api/src/admin/jobs-repository.js:4-8`

**Interfaces:**
- Produces:
  - Job key `chat.retention`. Migration thay hai ràng buộc `CHECK (job_key IN (…))` và `CHECK (active_job_key IN (…))` (đang ở `026_session_band.sql:52,55`) bằng danh sách cũ cộng `'chat.retention'`.
  - `purgeChat(pool, { days = 90, batch = 5000 }): Promise<{ messages: number, sessions: number, usage: number }>` (`jobs/chat-retention.js`):
    - Xóa `chat_messages` có `created_at < now() - days` theo lô.
    - Xóa `chat_sessions` không còn tin nào và `updated_at` quá hạn.
    - Xóa `chat_usage` có bucket ngày quá hạn.
    - `chat_message_parts` tự xóa theo `ON DELETE CASCADE`.

- [ ] **Step 1: Test thất bại** (fake pool):
  - Câu xóa tin dùng `interval '90 days'` hoặc tham số `days`.
  - Chạy lặp tới khi một lô xóa ít hơn `batch`.
  - Trả đúng ba con số.
- [ ] **Step 2: Chạy, thấy lỗi.**
- [ ] **Step 3: Cài đặt.**
  - `chat-retention-cli.js` theo mẫu `session-profile-cli.js`.
  - Thêm job vào `scripts`, `JOBS`, và cuối `DAILY_PIPELINE`. Ngày nghỉ không chạy là chấp nhận được: job tự bắt kịp ở lần chạy sau.
- [ ] **Step 4: Trên staging:**
  - Chèn một tin có `created_at = now() - interval '91 days'` và một tin 89 ngày.
  - Chạy `node apps/worker/src/chat-retention-cli.js` với `.env` staging.
  - Kỳ vọng: chỉ tin 91 ngày bị xóa.
- [ ] **Step 5: Chạy toàn bộ test. Commit.** `feat(worker): delete chat history older than 90 days`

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
  - Role `stocksense_chat_market_ro` có `LOGIN`, `NOINHERIT`, chỉ `SELECT` trên:
    - `symbols`, `daily_prices`, `market_batches`, `forecast_ranges`, `market_holidays`
    - `market_index_daily`, `market_indices`, `market_summary`, `index_memberships`
    - `news_items`, `news_item_symbols`, `nlp_news`, `symbol_session_profile`
    - `market_calendar_coverage`, `symbol_session_exceptions` (khi đã merge lịch)

- [ ] **Step 1: Viết `db/roles/chat-market-readonly.sql`.** Tạo role nếu chưa có, `REVOKE ALL ON ALL TABLES IN SCHEMA public`, rồi `GRANT SELECT` đúng danh sách. Mật khẩu truyền bằng biến psql `:'password'`, không ghi trong file.
- [ ] **Step 2: Chủ dự án chạy trên staging** (role ứng dụng không có quyền tạo role). Nhờ gõ: `! sudo -u postgres psql -d stocksense_staging -v password=… -f db/roles/chat-market-readonly.sql`. Sau đó thêm `CHAT_MARKET_DATABASE_URL` vào `.env` staging (`chmod 600`).
- [ ] **Step 3: Viết `chat-access.mjs`** (chặn như `calendar.mjs`). Kỳ vọng exit 0 khi:
  - Kết nối bằng `CHAT_MARKET_DATABASE_URL`: `SELECT 1 FROM users LIMIT 1` và `SELECT 1 FROM chat_messages LIMIT 1` đều lỗi `42501`. Với từng bảng trong danh sách, `SELECT 1 … LIMIT 1` đều được.
  - Qua HTTP, với `trader` và `analyst`:
    - Phiên của trader thì analyst đọc nhận 404, gửi tin nhận 404, xóa nhận 404.
    - "Danh mục của tôi" của mỗi người chỉ ra mã của chính người đó.
  - Mỗi loại câu dữ liệu (giá, dự báo, so sánh, tin, chỉ báo, thị trường, lịch) trả 200 qua pool chỉ đọc. Đây là Review Focus 5.
- [ ] **Step 4: Chạy toàn bộ test. Commit.** `feat(chat): market reads through a read-only role, cross-account acceptance`

---

### Task 9: Kho FAQ theo từ khóa

**Files:**
- Modify: `apps/api/src/chat/faq.js`, `apps/api/src/chat/faq.test.js`

**Interfaces:**
- Produces:
  - Mỗi mục: `{ id, title, keywords: string[] (đã bỏ dấu), text, approvedBy: string|null, updatedAt }`.
  - `findFaq(norm)` chọn mục có nhiều từ khóa khớp nhất (khớp nguyên cụm). Bằng điểm thì giữ thứ tự trong kho. Vẫn chỉ trả khi câu hỏi nghĩa (`ASKS_MEANING`).

- [ ] **Step 1: Test thất bại.**
  - `dai gia 80% nghia la gi` → `band-80`.
  - `muc bien dong la gi` → `volatility-level`.
  - `do phu thuc te cua dai la bao nhieu` → `coverage-v1`.
  - `vi sao khong du bao tang giam` → `no-direction`.
  - Mọi mục có `approvedBy: null`, nên không bật cờ nháp thì `answerFaq` không phục vụ.
  - Nội dung `coverage-v1` chứa đủ `74,3%`, `78/105`, `56,7%`, `34/60`, `12–25/11/2026`, `27/11`, `rangecast-v1`, và câu `Không dùng để mô tả rangecast-v2`.
- [ ] **Step 2: Chạy, thấy lỗi.**
- [ ] **Step 3: Cài đặt.** Đổi `topic` regex của `band-80` sang `keywords`, rồi thêm ba mục nháp:
  - `volatility-level`
  - `coverage-v1`: số đo và quy tắc tính lấy nguyên từ spec 5.5
  - `no-direction`

  Mục nào trùng thuật ngữ thì FAQ đã duyệt được ưu tiên; khi chưa duyệt, chat dùng thuật ngữ (hành vi hiện có).
- [ ] **Step 4: Chủ dự án duyệt.** Gửi chủ dự án bốn đoạn văn. Chỉ điền `approvedBy` cho đoạn đã được duyệt bằng lời trong phiên. Không đoạn nào được duyệt thì giữ `null` và ghi lại.
- [ ] **Step 5: Chạy toàn bộ test. Commit.** `feat(chat): keyword FAQ store with methodology drafts`

---

### Task 10: Nghiệm thu 1b trên staging

**Files:**
- Modify: `apps/api/acceptance/README.md` (mục "Chat 1b", bảng kết quả kèm ngày chạy)

- [ ] **Step 1:** Chạy lại `chat-cards.mjs` ca A, `calendar.mjs` ca A, `chat-quota.mjs`, `chat-access.mjs`. Kỳ vọng: tất cả exit 0.
- [ ] **Step 2: Kiểm tay qua HTTP và ghi kết quả.**
  - `FPT` → hỏi lại.
  - `Dự báo FPT, bắt đáy được chưa?` → thẻ, câu "phần thừa", và dòng `unanswered` trong `chat_message_parts`.
  - `Tin mới về FPT` khớp 3 tin đầu của trang `/symbols/FPT`.
  - Nhật ký quản trị bằng tài khoản analyst không có `content`.
- [ ] **Step 3:** Grep "không gọi model" ở Global Constraints ra rỗng. `npx vitest run` đạt hết. Bản đang chạy không đổi (`git -C ../StockSenseVN status --short`).
- [ ] **Step 4: Ghi các bước triển khai bản thật vào README, không tự chạy.**
  - Chạy migration.
  - Chủ dự án chạy `db/roles/chat-market-readonly.sql` trên database thật, rồi đặt `CHAT_MARKET_DATABASE_URL`.
  - Khởi động lại API 3100 và worker.
  - Kiểm `chat.retention` xuất hiện ở trang Jobs.
- [ ] **Step 5: Commit.** `test(chat): staging acceptance for phase 1b`

---

## Không nằm trong plan này

- **RLS:** ngoại lệ E1 của spec. Đây là plan riêng, cần đổi chủ sở hữu bảng hoặc dùng `FORCE ROW LEVEL SECURITY`, và phải xong trước khi mở cho khách.
- **Hành vi mới cho câu trộn:** chờ sửa FR-M12-03 / AC-22.
- **Cập nhật AC-21 trong PRD:** chủ dự án làm.
- **Thời hạn log kỹ thuật, kiểm backup, kiểm LM Studio có lưu prompt không:** spec 7.2 còn ghi "chưa chốt" hoặc "chưa kiểm".
- **Mọi việc dùng model (Giai đoạn 2):** gồm cờ phân loại, diễn giải FAQ, hàng đợi và ngân sách 6 giây.
- **Đưa 1b lên bản đang chạy:** Task 10 chỉ ghi các bước triển khai.
