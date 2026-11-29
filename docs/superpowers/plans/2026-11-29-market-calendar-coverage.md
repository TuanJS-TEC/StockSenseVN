# Lịch giao dịch có phạm vi xác nhận (P0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lịch tra được từng ngày là `closed` / `scheduled_session` / `unknown`, và ngày đích của dự báo được tính một lần ở backend. Nhờ đó web, mobile, chat và Trade Plan cùng hiện một ngày, và không ngày nào nằm ngoài phạm vi đã xác nhận được hiện như dữ kiện chắc chắn.

**Architecture:** Hai bảng mới: `market_calendar_coverage` lưu khoảng ngày đã xác nhận theo từng sàn, `symbol_session_exceptions` lưu ngoại lệ theo từng mã. Các hàm thuần trong `@stocksense/core/calendar` gộp và giao phạm vi, tra từng ngày, đếm phiên và tính ngày đích. Repository dựng đối tượng lịch, gắn `target` vào mỗi dải T+2/T+5, rồi mọi kênh đọc chung trường đó.

**Tech Stack:** Node ≥ 22.12 (ESM), Fastify, PostgreSQL, Vitest, React (Vite), Expo.

**Spec:** `docs/superpowers/specs/2026-11-29-market-calendar-coverage-design.md` (mục 3, bản sửa 2)

## Global Constraints

- Làm trên nhánh mới `feature/calendar-coverage`, tách từ `feature/tuanhm-work`. Staging là worktree `../StockSenseVN-chat` (database `stocksense_staging`, cổng 3200/5273), chuyển worktree đó sang nhánh này để nghiệm thu. Không chạy migration hay khởi động lại bản đang chạy (cổng 3100).
- Không sửa migration đã áp dụng. Migration mới là `028_market_calendar_coverage.sql`.
- Dữ liệu nạp sẵn (phạm vi xác nhận, ngoại lệ mã) phải có `source_url` đúng văn bản chính thức do chủ dự án xác nhận. Không được suy ra từ số dòng trong `market_holidays` hay từ CSV cũ.
- Không ghi ngày tạm ngừng của một nhóm mã vào `market_holidays`.
- Job giá (`price-catchup.js`, `admin-jobs-cli.js`) không đổi.
- Câu chat cho ngày `unknown`, dùng nguyên văn: `StockSenseVN chưa có lịch giao dịch đã xác nhận cho ngày này, nên chưa thể kết luận có phiên.`
- Câu chat cho ngày có phiên dùng nguyên văn `Theo lịch thị trường đã xác nhận, đây là ngày có phiên giao dịch. Từng mã vẫn có thể bị tạm ngừng giao dịch riêng.` Câu này thay cho `Theo lịch trong hệ thống, đây là ngày giao dịch.`
- Nhãn thẻ dự báo (web, mobile) theo `target.status`:
  - `confirmed`: `Đáo hạn {ngày}`
  - `calendar_incomplete`: `Đáo hạn chưa xác nhận (lịch từ {firstUnknownDate})`
  - `symbol_exception`: `Đáo hạn chưa xác định (mã tạm ngừng giao dịch trong kỳ)`
- Trade Plan có thêm dòng `Ngày cổ phiếu về được ước tính theo lịch phiên giao dịch, chưa đối chiếu lịch thanh toán VSDC.`
- P0 không có đường gọi model nào: `grep -rnE "1883|chat/completions|v1/responses|bonsai" apps/api/src apps/web/src packages mobile/src` phải rỗng.

## Review Focus

1. **Trước cận dưới và khoảng trống:** phạm vi chỉ là 2026-04-01..2026-12-31. `dayStatus('2026-03-31')` phải ra `unknown`. Phép đếm từ 2026-03-30 phải dừng ở `firstUnknownDate: '2026-03-31'`, dù ngày kết quả có nằm trong phạm vi. Task 1 có test.
2. **Một sàn có phạm vi, sàn kia không:** chỉ có khoảng của HOSE thì phạm vi chung rỗng. Ngày thường phải ra `unknown`. Task 1 có test.
3. **Ngày nghỉ lẻ năm chưa bao phủ:** `days` có `2027-01-01`, phạm vi đến 2026-12-31. Ngày 2027-01-01 phải ra `closed`, 2027-01-04 phải ra `unknown`, và đếm T+5 từ 2026-12-30 phải ra `calendar_incomplete` với `firstUnknownDate: '2027-01-04'`. Task 1 và Task 3 có test.
4. **Ngày VN-Index thiếu phiên mà không có văn bản nghỉ** (`inferred`) nằm trong phạm vi: phải ra `unknown` chứ không phải `closed`. `bandCutoff` vẫn bỏ qua ngày đó như hiện tại. Task 1 và Task 2 có test.
5. **Mã tạm ngừng trong kỳ:** SHS tạm ngừng 2026-12-24..2026-12-25, `dataDate` 2026-12-22, T+5 phải ra `symbol_exception`. FPT cùng ngày dữ liệu, cùng lịch vẫn ra `confirmed`, và `market_holidays` không chứa 24/12. Task 1 và Task 6 có test.

---

### Task 1: Hàm lịch dùng chung trong core

**Files:**
- Modify: `packages/core/src/market/calendar.js`
- Create: `packages/core/src/market/calendar.test.js`

**Interfaces:**
- Produces (export từ `@stocksense/core/calendar`). Kiểu `Calendar` = `{ days: string[], inferred: string[], names: Record<string,string>, ranges: {from,to}[], confirmedThrough: string|null, version: string, exceptions: Record<string, {from,to,reason}[]> }`. `ranges` là phạm vi chung đã gộp.
  - `mergeRanges(list: {from,to}[]): {from,to}[]`: sắp xếp, gộp khoảng chồng nhau hoặc nối tiếp (`to` + 1 ngày ≥ `from` của khoảng sau).
  - `intersectRanges(a, b): {from,to}[]`: phần giao của hai danh sách đã gộp.
  - `dayStatus(iso, calendar): 'closed'|'scheduled_session'|'unknown'`: thứ tự xét là cuối tuần → `closed`; có trong `days` → `closed`; có trong `inferred` → `unknown`; nằm trong một khoảng của `ranges` → `scheduled_session`; còn lại → `unknown`.
  - `addTradingSessions(from, n, calendar): { status: 'ok', date } | { status: 'calendar_incomplete', firstUnknownDate }`.
  - `confirmedThroughFrom(ranges, today): string|null`: `to` của khoảng chứa `today`.
  - `forecastTarget({ dataDate, sessions, calendar, exceptions = [] }): { date: string|null, status: 'confirmed'|'calendar_incomplete'|'symbol_exception', firstUnknownDate: string|null, calendarVersion: string }`. Thứ tự: đếm phiên trước. Nếu ra `calendar_incomplete` thì trả luôn. Nếu ra `ok` mà có ngoại lệ giao với khoảng (dataDate, date] thì trả `symbol_exception` với `date: null`. Còn lại trả `confirmed`.

- [ ] **Step 1: Viết test thất bại**

```js
import { describe, expect, it } from 'vitest';
import { addTradingSessions, confirmedThroughFrom, dayStatus, forecastTarget, intersectRanges, mergeRanges } from './calendar.js';

const Y2026 = [{ from: '2026-01-01', to: '2026-12-31' }];
const cal = (over = {}) => ({ days: ['2026-11-24', '2027-01-01'], inferred: [], names: {}, ranges: Y2026, confirmedThrough: '2026-12-31', version: 'v1', exceptions: {}, ...over });

describe('ranges', () => {
  it('merges adjacent and overlapping ranges, keeps gaps', () => {
    expect(mergeRanges([{ from: '2027-01-01', to: '2027-01-31' }, ...Y2026, { from: '2027-03-01', to: '2027-03-31' }]))
      .toEqual([{ from: '2026-01-01', to: '2027-01-31' }, { from: '2027-03-01', to: '2027-03-31' }]);
  });
  it('the common range is the intersection; one exchange alone gives nothing', () => {
    expect(intersectRanges(Y2026, [{ from: '2026-04-01', to: '2027-06-30' }])).toEqual([{ from: '2026-04-01', to: '2026-12-31' }]);
    expect(intersectRanges(Y2026, [])).toEqual([]);
  });
  it('confirmedThrough is the end of the range holding today, or null', () => {
    expect(confirmedThroughFrom(Y2026, '2026-11-29')).toBe('2026-12-31');
    expect(confirmedThroughFrom(Y2026, '2027-01-04')).toBeNull();
  });
});

describe('dayStatus', () => {
  it('weekend and listed holidays are closed, even outside the range', () => {
    expect(dayStatus('2026-11-28', cal())).toBe('closed');
    expect(dayStatus('2026-11-24', cal())).toBe('closed');
    expect(dayStatus('2027-01-01', cal())).toBe('closed');
  });
  it('a weekday is a session only when that day is inside a range', () => {
    expect(dayStatus('2026-11-25', cal())).toBe('scheduled_session');
    expect(dayStatus('2027-01-04', cal())).toBe('unknown');
    expect(dayStatus('2026-03-31', cal({ ranges: [{ from: '2026-04-01', to: '2026-12-31' }] }))).toBe('unknown');
  });
  it('a weekday without a VN-Index session and without a notice is unknown', () => {
    expect(dayStatus('2026-11-25', cal({ inferred: ['2026-11-25'] }))).toBe('unknown');
  });
});

describe('addTradingSessions', () => {
  it('skips 24/11/2026', () => expect(addTradingSessions('2026-11-23', 2, cal())).toEqual({ status: 'ok', date: '2026-11-26' }));
  it('stops at the first unknown day, across the new year', () =>
    expect(addTradingSessions('2026-12-30', 5, cal())).toEqual({ status: 'calendar_incomplete', firstUnknownDate: '2027-01-04' }));
  it('stops before the lower bound even if the end is covered', () =>
    expect(addTradingSessions('2026-03-30', 3, cal({ ranges: [{ from: '2026-04-01', to: '2026-12-31' }] })))
      .toEqual({ status: 'calendar_incomplete', firstUnknownDate: '2026-03-31' }));
});

describe('forecastTarget', () => {
  const halt = [{ from: '2026-12-24', to: '2026-12-25', reason: 'Tạm ngừng trước khi chuyển sang HOSE' }];
  it('is confirmed for a symbol without exceptions', () =>
    expect(forecastTarget({ dataDate: '2026-12-22', sessions: 5, calendar: cal() }))
      .toEqual({ date: '2026-12-29', status: 'confirmed', firstUnknownDate: null, calendarVersion: 'v1' }));
  it('is symbol_exception when a halt falls inside the horizon', () =>
    expect(forecastTarget({ dataDate: '2026-12-22', sessions: 5, calendar: cal(), exceptions: halt }))
      .toMatchObject({ date: null, status: 'symbol_exception' }));
  it('is calendar_incomplete past the range', () =>
    expect(forecastTarget({ dataDate: '2026-12-30', sessions: 5, calendar: cal() }))
      .toMatchObject({ date: null, status: 'calendar_incomplete', firstUnknownDate: '2027-01-04' }));
});
```

- [ ] **Step 2: Chạy, thấy lỗi.** `npx vitest run packages/core/src/market/calendar.test.js`. Kỳ vọng: FAIL (`mergeRanges is not a function`).
- [ ] **Step 3: Cài đặt** các hàm trong `calendar.js`. So sánh ngày bằng chuỗi ISO, cộng ngày bằng `Date` UTC giống `addTradingDays`. Thêm một dòng comment ở `dayStatus`: `// VN has no weekend sessions; an announced weekend session would need an "open" exception list.`
- [ ] **Step 4: Chạy lại.** `npx vitest run packages/core`. Kỳ vọng: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(core): per-day calendar status, confirmed ranges and forecast targets"` (add hai file của task).

---

### Task 2: Bảng, dữ liệu có nguồn, repository

**Files:**
- Create: `db/migrations/028_market_calendar_coverage.sql`
- Modify: `apps/api/src/market/repository.js` (`calendar()` ~116, `status()` ~160, `board()` ~311, dựng chi tiết mã ~439, fixture `calendar()` dòng 47)
- Modify: `openapi.yaml` (`MarketStatus` ~1817, schema của forecast)
- Test: `apps/api/src/market/calendar-repository.test.js` (mới)

**Interfaces:**
- Consumes: mọi hàm của Task 1.
- Produces:
  - `market.calendar(): Promise<Calendar>` (kiểu ở Task 1). Fixture trả `ranges: []`, `confirmedThrough: null`, `version: 'fixture'`, `exceptions: {}`.
  - Mỗi dải trong `forecasts.t2` / `forecasts.t5` (của `board()` và `symbol()`) có thêm `target` (kết quả `forecastTarget`).
  - `market.status()` có thêm `calendarConfirmedThrough` và `calendarVersion`. `holidays` vẫn là `days` + `inferred` như cũ, giữ cho client chưa cập nhật.
  - Hàm thuần `export function buildCalendar({ holidayRows, inferredRows, coverageRows, exceptionRows, today }): Calendar` trong `repository.js`. Nó gộp theo sàn, giao HOSE với HNX, tính `confirmedThrough` và `version` (12 ký tự đầu của sha1 trên `JSON.stringify({ days, ranges, exceptions })`, dùng `node:crypto`).

- [ ] **Step 1: Chủ dự án cung cấp và xác nhận dữ liệu nạp.** Nhờ chủ dự án đưa URL văn bản chính thức cho từng dòng dưới đây. Thiếu dòng nào thì dòng đó không được nạp và báo lại:
  - HNX, 2026-01-01..2026-12-31: `https://hnx.vn/vi-vn/chi-tiet-lich-nghi-gd-60021971.html` (lịch năm 2026).
  - HOSE, 2026-01-01..2026-12-31: thông báo lịch nghỉ năm 2026 của HOSE (URL do chủ dự án đưa).
  - Ngoại lệ IDC, PVS, SHS, 2026-12-24..2026-12-25, `Tạm ngừng giao dịch trước khi chuyển sang HOSE`: văn bản VNX nêu ngày tạm ngừng (URL do chủ dự án đưa). Trang `https://www.vnx.vn/vi/thong-tin-tu-sgdck/VNX_QLHD/10005442` chỉ ghi ngày giao dịch đầu tiên tại HOSE dự kiến 28/12/2026, chưa thấy ngày tạm ngừng.
  - Đối chiếu đủ 14 ngày nghỉ 2026 trong `market_holidays` với hai lịch năm và các văn bản bổ sung (02/01, 24/11).
- [ ] **Step 2: Viết migration.**
  - `market_calendar_coverage (id bigint identity PK, exchange text NOT NULL CHECK (exchange IN ('HOSE','HNX')), covers_from date NOT NULL, covers_to date NOT NULL CHECK (covers_to >= covers_from), source_url text NOT NULL, document_no text, note text, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (exchange, covers_from, covers_to))`
  - `symbol_session_exceptions (id bigint identity PK, symbol varchar(12) NOT NULL REFERENCES symbols(symbol) ON DELETE CASCADE, halt_from date NOT NULL, halt_to date NOT NULL CHECK (halt_to >= halt_from), reason text NOT NULL, source_url text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (symbol, halt_from))`
  - Nạp đúng các dòng đã được xác nhận ở Step 1, kèm `ON CONFLICT DO NOTHING`.
- [ ] **Step 3: Viết test thất bại cho `buildCalendar`.** Bốn ca, mỗi ca có assert cụ thể:
  - Có dòng HOSE và HNX cho 2026: `ranges` bằng `[{from:'2026-01-01',to:'2026-12-31'}]` và `confirmedThrough` bằng `'2026-12-31'` khi `today` là `'2026-11-29'`.
  - Chỉ có dòng HOSE: `ranges` bằng `[]` và `confirmedThrough` bằng `null`.
  - `inferredRows` có `2026-11-25`: ngày đó nằm trong `inferred`, không nằm trong `days`.
  - `exceptionRows` có SHS: `exceptions.SHS` bằng `[{from:'2026-12-24',to:'2026-12-25',reason:…}]`, và `version` đổi so với ca không có ngoại lệ.
- [ ] **Step 4: Chạy, thấy lỗi.** `npx vitest run apps/api/src/market/calendar-repository.test.js`
- [ ] **Step 5: Cài đặt.**
  - `calendar()` đọc bốn truy vấn. Phần UNION hiện có tách thành `holidayRows` và `inferredRows`. Thêm `coverageRows` và `exceptionRows`. Sau đó gọi `buildCalendar` với `today: vnDate(Date.now())`.
  - `forecastContext()` dùng `bandCutoff(Date.now(), [...cal.days, ...cal.inferred])` để giữ hành vi cũ.
  - `board()` và dựng chi tiết mã gắn `target` vào mỗi dải bằng `forecastTarget({ dataDate: f.dataDate, sessions: 2|5, calendar, exceptions: calendar.exceptions[symbol] ?? [] })`.
  - `status()` thêm hai trường mới.
  - OpenAPI: `MarketStatus` thêm `calendarConfirmedThrough` (date, nullable) và `calendarVersion` (string). Dải thêm `target` (object gồm `date` nullable, `status` enum ba giá trị, `firstUnknownDate` nullable, `calendarVersion`).
- [ ] **Step 6: Chạy toàn bộ test.** `npx vitest run`. Kỳ vọng: PASS.
- [ ] **Step 7: Áp migration trên staging rồi kiểm.** Trong `../StockSenseVN-chat`: `npm run db:migrate`, khởi động API cổng 3200, đăng nhập theo `apps/api/acceptance/README.md`. Kiểm:
  - `GET /api/v1/market/status` có `calendarConfirmedThrough: "2026-12-31"`.
  - `GET /api/v1/symbols/FPT` có `forecasts.t2.target.status: "confirmed"`.
  - `SELECT count(*) FROM market_holidays WHERE holiday BETWEEN '2026-12-24' AND '2026-12-25'` ra `0`.
- [ ] **Step 8: Commit.** `git commit -m "feat(market): confirmed calendar coverage, symbol exceptions and served forecast targets"`

---

### Task 3: Chat dùng trạng thái lịch và ngày đích đã phục vụ

**Files:**
- Modify: `apps/api/src/chat/trading-day.js`, `apps/api/src/chat/forecast-cards.js`, `apps/api/src/chat/assistant.js`
- Test: `apps/api/src/chat/trading-day.test.js`, `apps/api/src/chat/forecast-cards.test.js`, `apps/api/src/chat/assistant.test.js`

**Interfaces:**
- Consumes: `dayStatus`, `addTradingSessions` (Task 1); `Calendar` và `forecasts.*.target` (Task 2).
- Produces: `buildCards({ symbols, horizons, details })`. Tham số `holidays` bị bỏ vì ngày đích lấy từ `detail.forecasts[h].target`.

- [ ] **Step 1: Sửa fixture test.**
  - Mọi lịch giả có thêm `inferred: []`, `ranges: [{ from: '2026-01-01', to: '2026-12-31' }]`, `confirmedThrough: '2026-12-31'`, `version: 'test'`, `exceptions: {}`.
  - Mọi dải giả trong `FORECASTS` có thêm `target` đúng như `forecastTarget` sẽ tính.
  - Ca "2028" trong `trading-day.test.js` đổi kỳ vọng sang câu `unknown` nguyên văn.
  - Các ca đang kỳ vọng `Theo lịch trong hệ thống, đây là ngày giao dịch` đổi sang câu nguyên văn mới.
- [ ] **Step 2: Thêm test thất bại.**
  - `trading-day.test.js`: hỏi `'Hôm nay có giao dịch không?'` lúc `'2027-01-04T10:00:00'`, với lịch `days: ['2027-01-01']` và phạm vi 2026. Câu trả lời chứa câu `unknown` nguyên văn và không chứa `ngày có phiên giao dịch`. Hỏi lúc `'2027-01-01T10:00:00'` thì chứa `Sàn không giao dịch`.
  - `forecast-cards.test.js`: dải có `target: { date: null, status: 'calendar_incomplete', firstUnknownDate: '2027-01-04' }` thì `renderCard` chứa `chưa xác nhận lịch từ 4/1/2027`. Dải có `status: 'symbol_exception'` thì chứa `mã tạm ngừng giao dịch trong kỳ`. Dải có `target.date: '2026-11-26'` thì chứa `đáo hạn 26/11/2026`.
  - `assistant.test.js` (khối `forecast_status`): lịch có phạm vi đến `2026-11-30`, `dataDate` 2026-11-27. Nội dung chứa `T+2 đến chưa xác nhận` và không chứa `1/12/2026`.
- [ ] **Step 3: Chạy, thấy lỗi.** `npx vitest run apps/api/src/chat`
- [ ] **Step 4: Cài đặt.**
  - `trading-day.js`: `describeDay` hỏi `dayStatus`. `closed` giữ các câu hiện có. `unknown` trả `${head} ` + câu nguyên văn. `scheduled_session` dùng câu nguyên văn mới, giữ phần 14:45. Dòng phiên tiếp theo dùng `addTradingSessions(date, 1, calendar)`, chỉ in khi `status === 'ok'`. Bỏ import `calendarComplete`.
  - `forecast-cards.js`: `dueDate = f.target?.date ?? null`, `targetStatus = f.target?.status ?? 'calendar_incomplete'`, `firstUnknownDate = f.target?.firstUnknownDate ?? null`. Câu đáo hạn trong `renderCard` theo ba trạng thái như Step 2. Xóa `dueDateOf` và comment `ponytail:`.
  - `assistant.js`: `forecastReply` gọi `buildCards({ symbols, horizons, details })`, không đọc lịch nữa. `forecastStatus.due(n)` dùng `addTradingSessions`: `ok` thì in `phiên … …`, `calendar_incomplete` thì in `chưa xác nhận`. `today()` thêm `status: dayStatus(date, calendar)`. Khi `status === 'unknown'` thì `todayNote` trả `''`, và `tradingDay` bỏ vế "Phiên hôm nay chưa có dữ liệu".
- [ ] **Step 5: Chạy toàn bộ test.** `npx vitest run`. Kỳ vọng: PASS.
- [ ] **Step 6: Commit.** `git commit -m "fix(chat): per-day calendar status and the served forecast target"`

---

### Task 4: Trade Plan và dải theo phiên

**Files:**
- Modify: `apps/api/src/market/session-band.js`, `apps/api/src/server.js:943-950`, `apps/web/src/features/session-band/SettlementCard.jsx:71`, `apps/web/src/api/mockApi.js:131`, `openapi.yaml` (~1386)
- Test: `apps/api/src/market/session-band.test.js`

**Interfaces:**
- Consumes: `addTradingSessions`, `dayStatus` (Task 1); `Calendar` và `f.target` (Task 2).
- Produces: `planContext(...)` trả thêm:
  - `calendarConfirmedThrough`, `calendarVersion`
  - `settlementStatus: 'ok'|'calendar_incomplete'|'symbol_exception'`
  - mỗi `bands[h]` có `targetStatus` và `firstUnknownDate`

  `calendarComplete` (giữ tên trường) bằng `settlementStatus === 'ok' && mọi bands[h].targetStatus === 'confirmed'`.

- [ ] **Step 1: Sửa test hiện có và thêm test thất bại.** Lịch giả dùng dạng `Calendar`, phạm vi 2026.
  - Ca "moves the trade to the next session after 14:45" (sell 2027-01-05): `settlementStatus` bằng `'calendar_incomplete'` và `calendarComplete` bằng `false`.
  - Ca mới: dải có `target.status: 'symbol_exception'` cho ra `bands.t5.targetStatus === 'symbol_exception'` và `calendarComplete === false`.
  - Ca mới: phạm vi 2026, giao dịch ngày 2026-11-23 → `settlement.sell === '2026-11-26'` và `settlementStatus === 'ok'`.
- [ ] **Step 2: Chạy, thấy lỗi.** `npx vitest run apps/api/src/market/session-band.test.js`
- [ ] **Step 3: Cài đặt.**
  - `priceBands`: `due` lấy `f.target?.date`. Khi rỗng, vẫn tính bằng `addTradingDays(f.dataDate, sessions, [...days, ...inferred])` để biểu đồ có chỗ đặt dải, kèm `targetStatus` / `firstUnknownDate` lấy từ `f.target`.
  - `settlementStatus`: dùng `addTradingSessions(trade, settlementDays, calendar)` (`calendar_incomplete` khi không đủ). Mã có ngoại lệ giao với khoảng [trade, sell] thì là `symbol_exception`. `settlementDates` giữ nguyên để có danh sách phiên.
  - `server.js:943` truyền `calendar` vào `priceBands`.
  - `SettlementCard.jsx`: khi `!calendarComplete` thì hiện `Lịch giao dịch sau {dm(calendarConfirmedThrough)} chưa được xác nhận: các ngày phía sau có thể thay đổi.`, hoặc `Lịch giao dịch chưa được xác nhận.` khi `calendarConfirmedThrough` rỗng. Khi `settlementStatus === 'symbol_exception'` thì hiện `Mã có ngày tạm ngừng giao dịch trong kỳ: ngày cổ phiếu về chưa xác định.`. Luôn thêm dòng VSDC nguyên văn, mức `info`.
  - `mockApi.js`: `calendarComplete: false`, `calendarConfirmedThrough: null`, `settlementStatus: 'calendar_incomplete'`.
  - Sửa mô tả OpenAPI cho đủ các trường mới.
- [ ] **Step 4: Chạy toàn bộ test và build.** `npx vitest run && npm run build:web`. Kỳ vọng: PASS, build xong.
- [ ] **Step 5: Commit.** `git commit -m "fix(plans): settlement and band dates follow the per-day calendar"`

---

### Task 5: Thẻ dự báo trên web và mobile đọc ngày đích đã phục vụ, gỡ `calendarComplete`

**Files:**
- Modify: `apps/web/src/app/FocusShell.jsx:227-228`, `apps/web/src/features/symbol-detail/SymbolQuickView.jsx:235-236`, `apps/web/src/features/symbol-detail/SymbolDetailPage.jsx:183-184,196`, `mobile/src/app/symbol/[symbol].js:89-90`
- Modify: `apps/web/src/components/forecast.jsx`, `mobile/src/ui/components.js`
- Modify: `packages/core/src/market/settlement.js` (xóa `calendarComplete`), `packages/core/src/market/sessionBand.test.js:3,109-110`
- Create: `packages/core/src/labels/due.js` + `due.test.js`, export qua `@stocksense/core/labels`

**Interfaces:**
- Consumes: `forecasts.*.target` (Task 2).
- Produces: `dueLabel(target: object|null|undefined): string`. Hàm trả đúng ba nhãn ở Global Constraints. `target` rỗng (API cũ hoặc mock) thì trả `Đáo hạn chưa xác nhận`.

- [ ] **Step 1: Viết test thất bại** `due.test.js`:
  - `dueLabel({ date: '2026-11-26', status: 'confirmed' })` → `'Đáo hạn 26/11/2026'`
  - `dueLabel({ date: null, status: 'calendar_incomplete', firstUnknownDate: '2027-01-04' })` → `'Đáo hạn chưa xác nhận (lịch từ 4/1/2027)'`
  - `dueLabel({ date: null, status: 'symbol_exception' })` → `'Đáo hạn chưa xác định (mã tạm ngừng giao dịch trong kỳ)'`
  - `dueLabel(undefined)` → `'Đáo hạn chưa xác nhận'`
- [ ] **Step 2: Chạy, thấy lỗi.** `npx vitest run packages/core/src/labels/due.test.js`
- [ ] **Step 3: Cài đặt.**
  - `dueLabel`: ngày định dạng `toLocaleDateString('vi-VN', { timeZone: 'UTC' })`.
  - `ForecastCard` (web và mobile) nhận prop `target` thay cho `dueDate` và hiện `dueLabel(target)`.
  - Bảy chỗ gọi đổi thành `target={t2?.target}` / `target={t5?.target}`, không tính ngày ở client nữa.
  - Xóa `calendarComplete` khỏi `settlement.js` cùng assert của nó trong `sessionBand.test.js`, và bỏ import `addTradingDays` thừa ở các file trên.
- [ ] **Step 4: Kiểm không còn chỗ dùng.** `grep -rn "calendarComplete(" apps packages mobile --include=*.js --include=*.jsx` phải rỗng. `grep -rn "addTradingDays(.*status?.holidays" apps mobile` phải rỗng.
- [ ] **Step 5: Chạy toàn bộ test và build.** `npx vitest run && npm run build:web`. Kỳ vọng: PASS, build xong.
- [ ] **Step 6: Commit.** `git commit -m "fix(web,mobile): forecast due label from the served target"`

---

### Task 6: Nghiệm thu P0 trên staging

**Files:**
- Modify: `apps/api/acceptance/README.md` (mục "Calendar coverage", bảng kết quả kèm ngày chạy)
- Create: `apps/api/acceptance/calendar.mjs`

- [ ] **Step 1: Viết script.** Script đăng nhập như `chat-cards.mjs`, rồi với `FPT` và `SHS`:
  - Đọc `GET /api/v1/symbols/{mã}` → `forecasts.t2.target`, `forecasts.t5.target`.
  - Hỏi chat `Dự báo T+2 và T+5 của {mã}` → câu đáo hạn trong từng thẻ.
  - Đọc `GET /api/v1/market/settlement?symbol={mã}` (route hiện có của `planContext`) → `bands.t2/t5.due`, `targetStatus`.

  Assert ba nguồn cùng ngày và cùng trạng thái (cùng `calendarVersion`). Assert thêm: chat trả `engine: 'rule-based-1'`; `market_holidays` không có 24/12 và 25/12. Lỗi nào cũng `exit 1` kèm tên ca.
- [ ] **Step 2: Ca A, dữ liệu như bản đang chạy.** Chạy, kỳ vọng `exit 0`. FPT ra `confirmed`. SHS ra `confirmed`, vì `dataDate` 27/11 cách xa 24/12.
- [ ] **Step 3: Ca B, thu hẹp phạm vi.**
  - Trên staging: `UPDATE market_calendar_coverage SET covers_to = '2026-11-30'` cho cả hai sàn, rồi khởi động lại API.
  - Kỳ vọng: T+5 ra `calendar_incomplete` với `firstUnknownDate` là `2026-12-01`, nhất quán trên cả ba nguồn. Chat "Ngày mai có giao dịch không?" hỏi vào một ngày sau 30/11 ra câu `unknown`.
  - Xong thì trả `covers_to` về `'2026-12-31'`.
- [ ] **Step 4: Ca C, mã tạm ngừng.**
  - Trên staging, chép batch v2 mới nhất của SHS và FPT sang một batch giả có `data_date = '2026-12-22'`, theo cách `staging-data.sh` đang chép dữ liệu.
  - Đặt `FORECAST_MODEL_VERSION` trỏ batch đó (hoặc lùi như Ca B của `chat-cards`), rồi khởi động lại.
  - Kỳ vọng: SHS T+5 ra `symbol_exception` trên cả ba nguồn, FPT T+5 ra `confirmed` với ngày 2026-12-29.
  - Xong thì nạp lại dữ liệu bằng `staging-data.sh`.
- [ ] **Step 5: Không phụ thuộc model.** Chạy grep ở Global Constraints, kỳ vọng rỗng. Ghi vào README rằng P0 không có mã gọi model nên trạng thái LM Studio không ảnh hưởng. Không tắt LM Studio dùng chung. Chủ dự án muốn tắt thật thì tự tắt rồi chạy lại Ca A.
- [ ] **Step 6: Kiểm cuối.** `npx vitest run` đạt hết. Bản đang chạy (cổng 3100) không đổi: `git -C ../StockSenseVN status --short` không có file của nhánh này, và database đang chạy không có bảng `market_calendar_coverage`.
- [ ] **Step 7: Commit.** `git commit -m "test(calendar): staging acceptance for per-day calendar and served targets"`

---

## Không nằm trong plan này

- **Đồng bộ HNX (P1 chỉ báo cáo, P2 tự ghi):** là plan riêng. P1 có thể làm song song sau Task 2. Trước khi viết cần:
  1. TLS: PEM `GlobalSign GCC R3 EV TLS CA 2025` từ kho của GlobalSign, nạp qua `NODE_EXTRA_CA_CERTS` chỉ trong tiến trình job.
  2. HTML mẫu của trang danh sách và các trang chi tiết 2026 làm fixture.
- **Chuyển sàn IDC/PVS/SHS sang HOSE ngày 28/12/2026:** cần sửa `symbols.exchange` và biên độ đúng ngày. Đây là việc riêng, **phải xong trước 28/12/2026**.
- Tách lịch theo sàn cho mọi phép đếm, lịch VSDC riêng, giờ phiên để trả lời "đang giao dịch".
