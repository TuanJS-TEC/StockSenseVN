# Lịch giao dịch có phạm vi xác nhận (P0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lịch trả được trạng thái "chưa xác nhận", để chat, thẻ dự báo (web, mobile, chat) và Trade Plan không đưa ngày đích nằm ngoài phạm vi lịch đã xác nhận như một dữ kiện chắc chắn.

**Architecture:** Bảng mới `market_calendar_coverage` lưu các khoảng ngày đã được nguồn xác nhận. Repository tính `confirmedThrough` (ngày cuối của chuỗi khoảng liền nhau chứa hôm nay) và trả kèm `calendar()` và `/market/status`. Ba hàm thuần trong `@stocksense/core/calendar` thay cho `calendarComplete`, và mọi nơi đang dùng lịch đều gọi cùng ba hàm này.

**Tech Stack:** Node ≥ 22.12 (ESM), Fastify, PostgreSQL, Vitest, React (Vite), Expo.

**Spec:** `docs/superpowers/specs/2026-11-29-market-calendar-coverage-design.md`

## Global Constraints

- Làm trên nhánh mới `feature/calendar-coverage` tách từ `feature/tuanhm-work`. Staging là worktree `../StockSenseVN-chat` (database `stocksense_staging`, cổng 3200/5273): chuyển worktree đó sang nhánh này để nghiệm thu. Không chạy migration hay khởi động lại bản đang chạy (3100).
- Không sửa migration đã áp dụng. Migration mới đánh số `028_`.
- Chỉ khoảng có `exchanges` chứa cả `'HOSE'` và `'HNX'` mới được tính vào `confirmedThrough`.
- Một ngày nghỉ lẻ trong `market_holidays` không bao giờ mở rộng phạm vi xác nhận.
- Ngày thường không có phiên VN-Index (đang được `repository.calendar()` suy ra) vẫn nằm trong `days` để đếm phiên quá khứ, nhưng không mở rộng phạm vi.
- Job giá (`price-catchup.js`, `admin-jobs-cli.js`) không đổi.
- Câu chat cho ngày `unknown`, dùng nguyên văn: `StockSenseVN chưa có lịch giao dịch đã xác nhận cho ngày này, nên chưa thể kết luận có phiên.`
- Thẻ dự báo web/mobile khi không có ngày đến hạn: hiện `Đáo hạn chưa xác nhận`.
- Trade Plan có thêm dòng: `Ngày cổ phiếu về được ước tính theo lịch phiên giao dịch, chưa đối chiếu lịch thanh toán VSDC.`
- Không có chỗ nào gọi model. `grep -rn calendarComplete apps packages mobile --include=*.js --include=*.jsx` phải rỗng khi xong.

## Review Focus

1. **Đếm qua năm mới:** `dataDate` 2026-12-30, T+5, `confirmedThrough` 2026-12-31. Kết quả phải là `null` (không được ra 2027-01-07). Task 1 và Task 3 có test.
2. **Ngày nghỉ 24/11/2026:** `dataDate` 2026-11-23, T+2 phải ra 2026-11-26 trên chat lẫn web. Task 1 và Task 3 có test.
3. **Năm chỉ có một ngày nghỉ:** `days` chứa `2027-01-01` nhưng `confirmedThrough` là 2026-12-31. Hỏi ngày 2027-01-04 phải ra `unknown`, còn 2027-01-01 vẫn là `closed`. Task 1 và Task 3 có test.
4. **Phạm vi không liền nhau hoặc không chứa hôm nay:** khoảng 2026 và khoảng 2027-02 cách nhau một tháng, `confirmedThrough` phải dừng ở 2026-12-31. Không có khoảng nào chứa hôm nay thì ra `null`. Task 1 có test.
5. **Client cũ hoặc mock không có trường mới:** `/market/status` thiếu `calendarConfirmedThrough` thì thẻ hiện "chưa xác nhận" chứ không vỡ. Task 5 có test qua `addConfirmedTradingDays(..., { confirmedThrough: undefined })`.

---

### Task 1: Hàm lịch dùng chung trong core

**Files:**
- Modify: `packages/core/src/market/calendar.js`
- Create: `packages/core/src/market/calendar.test.js`

**Interfaces:**
- Produces (export từ `@stocksense/core/calendar`):
  - `dayStatus(iso: string, calendar: { days: string[], confirmedThrough?: string|null }): 'closed'|'scheduled_session'|'unknown'`
  - `addConfirmedTradingDays(iso: string|null, n: number, calendar): string|null`: kết quả của `addTradingDays(iso, n, calendar.days)`, hoặc `null` khi `iso` rỗng, khi `confirmedThrough` rỗng, hoặc khi kết quả `> confirmedThrough`.
  - `confirmedThroughFrom(ranges: { from: string, to: string }[], today: string): string|null`: gộp các khoảng chồng nhau hoặc nối tiếp (`to` + 1 ngày ≥ `from` của khoảng sau), rồi trả `to` của khoảng gộp chứa `today`.

- [ ] **Step 1: Viết test thất bại**

```js
import { describe, expect, it } from 'vitest';
import { addConfirmedTradingDays, confirmedThroughFrom, dayStatus } from './calendar.js';

const CAL = { days: ['2026-11-24', '2027-01-01'], confirmedThrough: '2026-12-31' };

describe('dayStatus', () => {
  it('weekend and listed holidays are closed, even past the confirmed range', () => {
    expect(dayStatus('2026-11-28', CAL)).toBe('closed');
    expect(dayStatus('2026-11-24', CAL)).toBe('closed');
    expect(dayStatus('2027-01-01', CAL)).toBe('closed');
  });
  it('a weekday inside the range is a scheduled session, outside it is unknown', () => {
    expect(dayStatus('2026-11-25', CAL)).toBe('scheduled_session');
    expect(dayStatus('2027-01-04', CAL)).toBe('unknown');
    expect(dayStatus('2026-11-25', { days: [], confirmedThrough: null })).toBe('unknown');
  });
});

describe('addConfirmedTradingDays', () => {
  it('skips 24/11/2026', () => expect(addConfirmedTradingDays('2026-11-23', 2, CAL)).toBe('2026-11-26'));
  it('returns null when the count runs past the confirmed range', () => {
    expect(addConfirmedTradingDays('2026-12-30', 5, CAL)).toBeNull();
    expect(addConfirmedTradingDays('2026-12-30', 1, CAL)).toBe('2026-12-31');
  });
  it('returns null without a range or a start date', () => {
    expect(addConfirmedTradingDays('2026-11-23', 2, { days: [] })).toBeNull();
    expect(addConfirmedTradingDays(null, 2, CAL)).toBeNull();
  });
});

describe('confirmedThroughFrom', () => {
  const y2026 = { from: '2026-01-01', to: '2026-12-31' };
  it('merges adjacent ranges and stops at a gap', () => {
    expect(confirmedThroughFrom([y2026, { from: '2027-01-01', to: '2027-01-31' }], '2026-11-29')).toBe('2027-01-31');
    expect(confirmedThroughFrom([y2026, { from: '2027-02-01', to: '2027-12-31' }], '2026-11-29')).toBe('2026-12-31');
  });
  it('is null when no range holds today', () => {
    expect(confirmedThroughFrom([y2026], '2027-01-04')).toBeNull();
    expect(confirmedThroughFrom([], '2026-11-29')).toBeNull();
  });
});
```

- [ ] **Step 2: Chạy, thấy lỗi.** `npx vitest run packages/core/src/market/calendar.test.js`. Kỳ vọng: FAIL, lỗi `dayStatus is not a function`.
- [ ] **Step 3: Cài đặt** ba hàm trong `calendar.js`. Dùng lại `addTradingDays` đã có. So sánh ngày bằng chuỗi ISO. Hàm `shift` một ngày viết tại chỗ, giống trong `settlement.js`.
- [ ] **Step 4: Chạy lại.** `npx vitest run packages/core`. Kỳ vọng: PASS.
- [ ] **Step 5: Commit.** `git add packages/core/src/market/calendar.js packages/core/src/market/calendar.test.js && git commit -m "feat(core): calendar day status and confirmed-range counting"`

---

### Task 2: Bảng phạm vi xác nhận và repository

**Files:**
- Create: `db/migrations/028_market_calendar_coverage.sql`
- Modify: `apps/api/src/market/repository.js` (`calendar()` ở dòng ~116, `status()` ở dòng ~160, fixture `calendar()` ở dòng 47)
- Modify: `openapi.yaml` (schema `MarketStatus`, dòng ~1817)

**Interfaces:**
- Consumes: `confirmedThroughFrom` (Task 1), `vnDate` (`@stocksense/core/settlement`).
- Produces:
  - `market.calendar()` → `{ days: string[], names: Record<string,string>, confirmedThrough: string|null }`. Fixture trả `confirmedThrough: null`.
  - `market.status()` thêm trường `calendarConfirmedThrough: string|null`.

- [ ] **Step 1: Viết migration.** Bảng `market_calendar_coverage` gồm:
  - `id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY`
  - `covers_from date NOT NULL`, `covers_to date NOT NULL`, ràng buộc `CHECK (covers_to >= covers_from)`
  - `exchanges text[] NOT NULL`
  - `source_url text`, `document_no text`, `note text NOT NULL`
  - `created_at timestamptz NOT NULL DEFAULT now()`
  - `UNIQUE (covers_from, covers_to, exchanges)`

  Nạp sẵn một dòng `('2022-01-01', '2026-12-31', '{HOSE,HNX}', null, null, 'Nhập tay: lịch nghỉ HOSE/HNX 2022–2026 đã công bố (2026: lịch năm, bổ sung 02/01, Ngày Văn hóa 24/11), quá khứ đối chiếu ngày không có phiên VN-Index')`, viết kèm `ON CONFLICT DO NOTHING`. Không nạp dòng nào cho 2027.
- [ ] **Step 2: Chủ dự án xác nhận dòng nạp sẵn.** Đưa chủ dự án xem kết quả `SELECT holiday, name FROM market_holidays WHERE holiday >= '2026-01-01' ORDER BY 1` (phải có 14 dòng năm 2026) và nhờ xác nhận khoảng 2022–2026 là đã đủ. Nếu chủ dự án không xác nhận thì dừng và báo lại.
- [ ] **Step 3: Sửa `calendar()`.** Đọc thêm `SELECT covers_from::text AS from, covers_to::text AS to FROM market_calendar_coverage WHERE exchanges @> '{HOSE,HNX}'`, rồi trả thêm `confirmedThrough: confirmedThroughFrom(rows, vnDate(Date.now()))`. Ghi một dòng comment: `shortcut: lịch chung cho mọi sàn, tách theo sàn khi có mã cần lịch riêng.`. Cache có sẵn (`holidayCache`) dùng luôn cho trường mới.
- [ ] **Step 4: Sửa `status()`** để trả `calendarConfirmedThrough: holidays.confirmedThrough`. Thêm `calendarConfirmedThrough: { type: string, format: date, nullable: true }` vào `MarketStatus` trong OpenAPI.
- [ ] **Step 5: Áp migration trên staging (không đụng bản đang chạy) rồi kiểm.** Trong worktree `../StockSenseVN-chat`: chạy `npm run db:migrate` rồi `npm run dev:api`, sau đó `curl` `GET /api/v1/market/status` sau khi đăng nhập (xem `apps/api/acceptance/README.md`). Kỳ vọng: `"calendarConfirmedThrough":"2026-12-31"`.
- [ ] **Step 6: Chạy toàn bộ test.** `npx vitest run`. Kỳ vọng: PASS.
- [ ] **Step 7: Commit.** `git add db/migrations/028_market_calendar_coverage.sql apps/api/src/market/repository.js openapi.yaml && git commit -m "feat(market): confirmed calendar coverage served with the calendar and status"`

---

### Task 3: Chat dùng trạng thái lịch

**Files:**
- Modify: `apps/api/src/chat/trading-day.js`, `apps/api/src/chat/forecast-cards.js`, `apps/api/src/chat/assistant.js`
- Test: `apps/api/src/chat/trading-day.test.js`, `apps/api/src/chat/forecast-cards.test.js`, `apps/api/src/chat/assistant.test.js`

**Interfaces:**
- Consumes: `dayStatus`, `addConfirmedTradingDays` (Task 1); `calendar` có `confirmedThrough` (Task 2).
- Produces: `buildCards({ symbols, horizons, details, calendar })` (đổi tham số `holidays` thành `calendar`).

- [ ] **Step 1: Sửa fixture test.** Mọi lịch giả trong ba file test đang có `days` thì thêm `confirmedThrough: '2026-12-31'`. Riêng `CALENDAR` trong `trading-day.test.js` giữ đúng phạm vi mà các ca hiện có cần. Ca "2028" đổi kỳ vọng thành câu `unknown` nguyên văn ở Global Constraints.
- [ ] **Step 2: Thêm test thất bại**
  - `trading-day.test.js`: `answer('Hôm nay có giao dịch không?', '2027-01-04T10:00:00', { days: ['2027-01-01'], confirmedThrough: '2026-12-31' })` chứa câu `unknown` nguyên văn và không chứa `là ngày giao dịch`. Hỏi tại `'2027-01-01T10:00:00'` với cùng lịch thì chứa `Sàn không giao dịch`.
  - `forecast-cards.test.js`: `buildCard` với `dataDate: '2026-12-30'`, `t5`, lịch `CAL` của Task 1 → `dueDate === null`, và `renderCard` chứa `chưa xác định được phiên đáo hạn`. Với `dataDate: '2026-11-23'`, `t2` → `dueDate === '2026-11-26'`.
  - `assistant.test.js` (khối `forecast_status`): lịch `{ days: ['2026-11-24'], confirmedThrough: '2026-11-30' }`, dữ liệu `dataDate` 2026-11-27 → nội dung chứa `T+2 đến chưa xác nhận`, không chứa `1/12/2026`. Với `confirmedThrough: '2026-12-31'` thì các test hiện có giữ nguyên kỳ vọng.
- [ ] **Step 3: Chạy, thấy lỗi.** `npx vitest run apps/api/src/chat`
- [ ] **Step 4: Cài đặt**
  - `trading-day.js`: `describeDay` hỏi `dayStatus`. `closed` giữ hai câu cuối tuần / ngày nghỉ như hiện tại. `unknown` trả `${head} ` + câu nguyên văn. Dòng "Phiên giao dịch tiếp theo" dùng `addConfirmedTradingDays`, ra `null` thì bỏ dòng. Bỏ import `calendarComplete`.
  - `forecast-cards.js`: `dueDateOf` thay bằng `addConfirmedTradingDays(dataDate, SESSIONS[horizon], calendar)`. Xóa comment `ponytail:` ở dòng 16 vì lỗi đó đã được sửa.
  - `assistant.js`: `forecastReply` truyền `calendar`. `forecastStatus.due(n)` dùng `addConfirmedTradingDays`, ra `null` thì ghi `chưa xác nhận (lịch sau ${day(confirmedThrough)} chưa có)`, hoặc chỉ `chưa xác nhận` khi `confirmedThrough` rỗng. `today()` trả thêm `status: dayStatus(date, calendar)`. Khi `status === 'unknown'` thì `todayNote` trả `''` và `tradingDay` bỏ vế "Phiên hôm nay chưa có dữ liệu".
- [ ] **Step 5: Chạy toàn bộ test.** `npx vitest run`. Kỳ vọng: PASS.
- [ ] **Step 6: Commit.** `git commit -m "fix(chat): never confirm a session or a due date outside the confirmed calendar"` (chỉ add các file của task).

---

### Task 4: Trade Plan và dải theo phiên

**Files:**
- Modify: `apps/api/src/market/session-band.js`, `apps/web/src/features/session-band/SettlementCard.jsx`, `apps/web/src/api/mockApi.js`, `openapi.yaml` (mô tả dòng ~1386)
- Test: `apps/api/src/market/session-band.test.js`

**Interfaces:**
- Consumes: `addConfirmedTradingDays` (Task 1), `calendar.confirmedThrough` (Task 2).
- Produces: `planContext(...)` trả thêm `calendarConfirmedThrough: string|null`. `calendarComplete` (giữ tên trường để không đổi hợp đồng web) bằng `Boolean(calendar.confirmedThrough) && end <= calendar.confirmedThrough`. Mỗi `bands[h]` thêm `dueConfirmed: boolean`.

- [ ] **Step 1: Sửa test hiện có và thêm test thất bại.** Lịch giả trong `session-band.test.js` có thêm `confirmedThrough: '2026-12-31'`. Ca "moves the trade to the next session after 14:45" (sell 2027-01-05) đổi thành `expect(context.calendarComplete).toBe(false)` và `expect(context.calendarConfirmedThrough).toBe('2026-12-31')`. Thêm ca: band có `dataDate: '2026-12-30'` → `bands.t5.dueConfirmed === false`, `bands.t2.dueConfirmed === true`.
- [ ] **Step 2: Chạy, thấy lỗi.** `npx vitest run apps/api/src/market/session-band.test.js`
- [ ] **Step 3: Cài đặt.**
  - `session-band.js`: `due` vẫn tính bằng `addTradingDays`, vì biểu đồ cần một vị trí để đặt dải. `dueConfirmed` lấy từ `addConfirmedTradingDays(...) !== null`. `priceBands` nhận thêm `calendar` (hoặc `confirmedThrough`), và caller ở `server.js:943` truyền theo.
  - `SettlementCard.jsx` dòng 71: đổi câu thành `Lịch giao dịch sau {dm(context.calendarConfirmedThrough)} chưa được xác nhận: các ngày phía sau có thể thay đổi.`; khi `calendarConfirmedThrough` rỗng thì dùng `Lịch giao dịch chưa được xác nhận.`. Luôn thêm dòng VSDC nguyên văn ở Global Constraints, mức `info`.
  - `mockApi.js`: thay `calendarComplete(...)` bằng `false` và `calendarConfirmedThrough: null`, vì mock không có phạm vi xác nhận.
  - Sửa mô tả `openapi.yaml` dòng ~1386 cho có `calendarConfirmedThrough` và `bands.*.dueConfirmed`.
- [ ] **Step 4: Chạy toàn bộ test và build.** `npx vitest run && npm run build:web`. Kỳ vọng: PASS, build xong.
- [ ] **Step 5: Commit.** `git commit -m "fix(plans): flag settlement and band dates outside the confirmed calendar"`

---

### Task 5: Thẻ dự báo trên web và mobile, gỡ `calendarComplete`

**Files:**
- Modify: `apps/web/src/app/FocusShell.jsx:227-228`, `apps/web/src/features/symbol-detail/SymbolQuickView.jsx:235-236`, `apps/web/src/features/symbol-detail/SymbolDetailPage.jsx:183-184,196`, `mobile/src/app/symbol/[symbol].js:89-90`
- Modify: `apps/web/src/components/forecast.jsx:23`, `mobile/src/ui/components.js:60`
- Modify: `packages/core/src/market/settlement.js` (xóa `calendarComplete`), `packages/core/src/market/sessionBand.test.js:3,109-110`
- Test: `packages/core/src/market/calendar.test.js`

**Interfaces:**
- Consumes: `addConfirmedTradingDays` (Task 1), `status.calendarConfirmedThrough` (Task 2).

- [ ] **Step 1: Thêm test** vào `calendar.test.js`: `addConfirmedTradingDays('2026-11-23', 2, { days: ['2026-11-24'], confirmedThrough: undefined })` phải ra `null`. Đây là ca client cũ không có trường mới.
- [ ] **Step 2: Cài đặt.**
  - Bảy chỗ đang gọi `addTradingDays(x, n, status?.holidays)` đổi thành `addConfirmedTradingDays(x, n, { days: status?.holidays ?? [], confirmedThrough: status?.calendarConfirmedThrough })`.
  - `ForecastCard` trên web và mobile: khi `forecast` có mà `dueDate` rỗng thì hiện `Đáo hạn chưa xác nhận`.
  - Xóa `calendarComplete` khỏi `settlement.js` cùng hai assert của nó trong `sessionBand.test.js`.
- [ ] **Step 3: Kiểm không còn chỗ dùng.** `grep -rn calendarComplete apps packages mobile --include=*.js --include=*.jsx | grep -v "context.calendarComplete\|calendarComplete:"`. Kỳ vọng: rỗng (trường `calendarComplete` của `planContext` được giữ).
- [ ] **Step 4: Chạy toàn bộ test và build.** `npx vitest run && npm run build:web`. Kỳ vọng: PASS, build xong.
- [ ] **Step 5: Commit.** `git commit -m "fix(web,mobile): forecast due date only inside the confirmed calendar"`

---

### Task 6: Nghiệm thu trên staging

**Files:**
- Modify: `apps/api/acceptance/README.md` (thêm mục "Calendar coverage" và bảng kết quả)

- [ ] **Step 1: Ca hiện tại.** Trên staging, dữ liệu như bản đang chạy, phạm vi xác nhận đến 2026-12-31:
  - Chat "Hôm nay có giao dịch không?" ra `có phiên theo lịch` (hoặc câu cuối tuần nếu là thứ Bảy/Chủ nhật).
  - "Dự báo T+2 và T+5 của FPT" ra hai thẻ có ngày đáo hạn.
  - Trang FPT hiện cùng hai ngày đó.
- [ ] **Step 2: Ca 24/11.** Trên staging, chọn batch có `data_date = 2026-11-23` (nếu có). Thẻ T+2 phải ghi 26/11/2026. Không có batch đó thì ghi rõ "không có dữ liệu để chạy" và dựa vào test Task 1/3.
- [ ] **Step 3: Ca thu hẹp phạm vi.** Trên staging, `UPDATE market_calendar_coverage SET covers_to = '2026-11-30'`, rồi khởi động lại API (cache lịch).
  - Thẻ T+5 của FPT trên chat và trang mã ghi chưa xác nhận.
  - Trade Plan hiện cảnh báo lịch sau 30/11.
  - Câu chat về ngày mai (nếu ngày mai > 30/11) ra câu `unknown`.

  Xong thì trả `covers_to` về `'2026-12-31'`.
- [ ] **Step 4: Bản đang chạy.** Không chạy migration trên bản đang chạy trong plan này. Ghi vào README rằng triển khai cần chạy `npm run db:migrate` rồi khởi động lại API cổng 3100.
- [ ] **Step 5: Commit.** `git commit -m "test(calendar): staging acceptance for confirmed calendar coverage"`

---

## Không nằm trong plan này

Đồng bộ HNX (P1 dry-run, P2 tự ghi, hàng đợi duyệt) là plan riêng. Trước khi viết plan đó cần:
1. Chốt cách xử lý TLS: nạp chứng chỉ trung gian `GlobalSign GCC R3 EV TLS CA 2025` lấy từ kho chính thức của GlobalSign qua `NODE_EXTRA_CA_CERTS`, hoặc chờ HNX sửa chuỗi.
2. Lưu HTML mẫu của trang danh sách và hai trang chi tiết (lịch năm 2026, điều chỉnh Tết Dương lịch 2026) làm fixture.

Cũng không làm trong plan này: tách lịch theo sàn, lịch VSDC riêng, cột phiên đích trong `forecast_ranges`.
