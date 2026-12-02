# Nhập giá theo nghìn đồng: kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Người dùng nhập giá theo nghìn đồng; số tiền và lãi/lỗ hiển thị đầy đủ theo "tỉ, triệu, nghìn, đồng".

**Architecture:** Bốn hàm thuần trong `apps/web/src/components/boardFormat.js` lo quy đổi và hiển thị. API và dữ liệu giữ đơn vị đồng. Mỗi trang quy đổi tại chỗ nhập và chỗ hiển thị; Trade Plan quy đổi một lần cho cả form.

**Tech Stack:** React 19, Vite, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-29-price-input-thousand-vnd-design.md`

## Global Constraints

- Không đổi API, cơ sở dữ liệu, `mockApi.js`, `packages/core`. Không thêm dependency.
- Không đổi ô vốn đầu tư (kể cả ô "Vốn (đồng)" ở Trade Plan), bộ lọc Screener, chữ do server tạo, nhãn biểu đồ.
- Phần trăm, R và khối lượng giữ cách hiển thị hiện tại.
- Ô giá: `type="number" step="any" min="0.001"`. Ô phí: `type="number" step="any" min="0"`. Nhãn kết thúc bằng `(nghìn đồng)`.
- Chạy lệnh bằng Node 22: `export PATH="$HOME/.nvm/versions/node/v22.23.5/bin:$PATH"`.
- Cây làm việc đang có thay đổi chưa commit **không thuộc việc này**: `SymbolQuickView.jsx`, `focus.css`, `.vscode/`. Không stage, không sửa. Luôn `git add` đúng tên file, không dùng `git add -A` hay `git commit -a`. Thay đổi chưa commit trong `PortfolioPage.jsx` (nhãn "Nghìn đồng") được Task 2 viết lại và commit cùng.
- Commit message kết thúc bằng `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Không push.

## Review Focus

Mỗi dòng đã có test trong Task 1:

1. Sai số số thực: nhập `25.555` phải ra đúng `25555` đồng.
2. Ô tùy chọn để trống (vào đến) phải ra `null`, không được thành `0`.
3. Nhập dở hoặc không hợp lệ (`abc`) không hiện dòng đọc lại và không ra `NaN`.
4. Lãi/lỗ lẻ dưới 1 đồng (`-0.4`) hiện `0 đồng`, không phải `−0 đồng`.
5. Mở ra sửa rồi lưu lại không đổi giá: `28600` → `"28.6"` → `28600`.

---

### Task 1: Hàm quy đổi và hiển thị

**Files:**
- Modify: `apps/web/src/components/boardFormat.js`
- Test: `apps/web/src/components/boardFormat.test.js` (tạo mới)

**Interfaces (Produces):**
- `toVnd(input: string | number | null): number | null`: nghìn đồng → đồng, đã làm tròn. Rỗng hoặc không phải số hữu hạn → `null`.
- `toThousand(vnd: number | null): string`: giá trị điền vào ô nhập; `null` → `''`.
- `fullMoney(vnd: number | null, options?: { signed?: boolean }): string`: `null` → `'—'`.
- `readBack(input: string | number | null): string`: `'= ' + fullMoney(toVnd(input))`; trả `''` khi `toVnd` là `null`.
- `priceK(vnd: number | null): string`: giá một cổ phiếu theo nghìn đồng, 2–3 chữ số lẻ; `null` → `'—'`.

Trong chuỗi của `fullMoney`, số và đơn vị nối bằng dấu cách không ngắt ` `; giữa các nhóm là dấu cách thường. Nhờ vậy chuỗi dài chỉ xuống dòng giữa các nhóm. Nhóm bằng 0 được bỏ; chuỗi luôn kết thúc bằng `đồng`.

- [ ] **Step 1: Viết test**

```js
import { describe, expect, it } from 'vitest';
import { fullMoney, priceK, readBack, toThousand, toVnd } from './boardFormat.js';

const plain = (text) => text.replace(/ /g, ' ');

describe('toVnd / toThousand', () => {
  it('converts thousand dong to whole dong', () => {
    expect(toVnd('25.555')).toBe(25555);
    expect(toVnd('1500')).toBe(1500000);
    expect(toVnd('0')).toBe(0);
  });
  it('returns null for blank or invalid input', () => {
    for (const input of ['', '  ', null, undefined, 'abc']) expect(toVnd(input)).toBeNull();
  });
  it('round-trips a stored price', () => {
    expect(toThousand(28600)).toBe('28.6');
    expect(toVnd(toThousand(28600))).toBe(28600);
    expect(toThousand(null)).toBe('');
  });
});

describe('fullMoney', () => {
  it.each([
    [1253400000, '1 tỉ 253 triệu 400 nghìn đồng'],
    [1500000, '1 triệu 500 nghìn đồng'],
    [25550, '25 nghìn 550 đồng'],
    [1000000050, '1 tỉ 50 đồng'],
    [0, '0 đồng'],
    [1500000000000, '1.500 tỉ đồng'],
    [25550.6, '25 nghìn 551 đồng'],
    [-1200000, '−1 triệu 200 nghìn đồng'],
    [-0.4, '0 đồng'],
  ])('%s', (value, text) => expect(plain(fullMoney(value))).toBe(text));
  it('adds a plus sign only when asked and positive', () => {
    expect(plain(fullMoney(500000, { signed: true }))).toBe('+500 nghìn đồng');
    expect(plain(fullMoney(0.4, { signed: true }))).toBe('0 đồng');
    expect(plain(fullMoney(-500000, { signed: true }))).toBe('−500 nghìn đồng');
  });
  it('shows a dash when there is no value', () => expect(fullMoney(null)).toBe('—'));
  it('keeps each number with its unit', () => expect(fullMoney(1500000)).toBe('1 triệu 500 nghìn đồng'));
});

describe('readBack / priceK', () => {
  it('reads the typed value back', () => {
    expect(plain(readBack('1500'))).toBe('= 1 triệu 500 nghìn đồng');
    expect(readBack('')).toBe('');
    expect(readBack('abc')).toBe('');
  });
  it('shows a share price in thousand dong', () => {
    expect(priceK(25500)).toBe('25,50');
    expect(priceK(25555)).toBe('25,555');
    expect(priceK(25550.1234)).toBe('25,55');
    expect(priceK(null)).toBe('—');
  });
});
```

Chữ `đồng` đi liền nhóm cuối bằng ` `. Khi không có nhóm lẻ dưới nghìn, kết quả là `500 nghìn đồng`.

- [ ] **Step 2: Chạy, mong đợi FAIL** (chưa có các hàm)

Run: `npx vitest run apps/web/src/components`

- [ ] **Step 3: Viết năm hàm** trong `boardFormat.js`

Làm tròn giá trị tuyệt đối trước, rồi mới quyết định dấu. Tách nhóm: tỉ = `floor(n / 1e9)` (định dạng bằng `intFmt`), sau đó triệu, nghìn, phần lẻ. Không đổi `px`, `signedPx` vì bảng giá đang dùng.

- [ ] **Step 4: Chạy lại, mong đợi PASS**

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/boardFormat.js apps/web/src/components/boardFormat.test.js
git commit -m "feat(web): thousand-dong input and full money text helpers"
```

---

### Task 2: Portfolio

**Files:**
- Modify: `apps/web/src/features/portfolio/PortfolioPage.jsx`

**Interfaces:** Consumes các hàm của Task 1.

- [ ] **Step 1: Quy đổi form giao dịch**
  - `submitTransaction`: `unit_price: toVnd(form.unit_price)`, `fee: toVnd(form.fee) ?? 0`.
  - Nút "Sửa": `unit_price: toThousand(item.unit_price)`, `fee: toThousand(item.fee)`.
  - Ô `t-p` nhãn `Giá (nghìn đồng)`, ô `t-f` nhãn `Phí (nghìn đồng)`, thuộc tính theo Global Constraints.
  - Dưới mỗi ô: `<span className="hint">{readBack(...)}</span>`.

- [ ] **Step 2: Đổi cách hiển thị**
  - 4 thẻ tổng: `fullMoney`; hai thẻ lãi/lỗ dùng `{ signed: true }`. Thẻ giá trị thị trường đổi dòng phụ thành `{positions.length} vị thế`.
  - Bảng vị thế: giá vốn BQ và giá đóng cửa dùng `priceK`; tiêu đề `Giá vốn BQ (nghìn)`, `Giá đóng cửa (nghìn)`; lãi/lỗ dùng `fullMoney(…, { signed: true })`.
  - Bảng giao dịch: giá dùng `priceK`, tiêu đề `Giá (nghìn)`; phí dùng `fullMoney`.
  - Xóa `signed` và `money` nếu không còn chỗ dùng.

- [ ] **Step 3: Sửa phần CSV** (file vẫn dùng đồng, `parseCsv` không đổi)
  - Tiêu đề bảng xem trước: `Giá (đồng)`.
  - Hướng dẫn: thêm câu `unit_price và fee tính bằng đồng.` trước liên kết tải mẫu.

- [ ] **Step 4: Kiểm tra**

Run: `npm run build:web` → build thành công.
Run: `grep -nE "Nghìn đồng|money\.format\([^)]*(price|pnl|cost|value|fee)" apps/web/src/features/portfolio/PortfolioPage.jsx` → chỉ còn dòng xem trước CSV (giá theo đồng).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/portfolio/PortfolioPage.jsx
git commit -m "fix(portfolio): convert thousand-dong input and show full money amounts"
```

---

### Task 3: Trade Plan

**Files:**
- Modify: `apps/web/src/features/plans/PlansPage.jsx`
- Modify: `apps/web/src/features/session-band/PlanBandPanel.jsx` chỉ khi cần; cách dưới đây không cần sửa.

**Interfaces:** Consumes các hàm của Task 1.

Cách làm: state `form` giữ nguyên chuỗi **nghìn đồng**. Thêm một hàm trong `PlansPage.jsx`:

`planFormToVnd(form): form` trả bản sao của `form`, trong đó `entry_price`, `entry_price_max`, `stop_price`, `target_price` là số đồng (`toVnd(...) ?? ''`).

Tạo `const vndForm = planFormToVnd(form)` và dùng nó cho `liveCalculation`, `zoneEdge`, cả hai payload trong `save`, và `<PlanBandPanel form={vndForm} />`. Nhờ vậy `zoneEdge`, `optionalNumber` và `PlanBandPanel` không phải đổi. `quantity`, `capital_vnd`, `risk_pct` không quy đổi.

- [ ] **Step 1: Quy đổi đầu vào**
  - Áp dụng `vndForm` như trên.
  - Điền sẵn bằng `toThousand`: `selectPlan` (4 trường giá), nút "Dùng cận" (`toThousand(stop)`), giá thoát khi chọn lý do đóng (`plan.target_price`, `plan.stop_price`).
  - `submitClose`: `exit_price: toVnd(closing.exit_price)`.
  - 5 ô (`pl-e1`, `pl-e2`, `pl-sl`, `pl-tp`, `c-x`): thuộc tính theo Global Constraints, nhãn `Vùng vào từ (nghìn đồng)`, `đến (nghìn đồng)`, `Cắt lỗ (nghìn đồng)`, `Mục tiêu (nghìn đồng)`, `Giá thoát (nghìn đồng)`; dưới mỗi ô có hint `readBack`. Ở `pl-e2`, hint hiện `tùy chọn` khi `readBack` rỗng.

- [ ] **Step 2: Đổi cách hiển thị**
  - Dùng `priceK`: thẻ trong cột kanban, `Vùng vào`, `Cắt lỗ / Mục tiêu`, `Giá thoát`, `CalcBox` "Giá vào tham chiếu" (`edge ? priceK(edge) : '—'`), gợi ý dải T+5 và chữ trong nút "Dùng cận", `Giá thị trường` trong snapshot. Các nhãn `dt` và tiêu đề thẻ này thêm `(nghìn)`; ở thẻ kanban ghi đơn vị một lần.
  - `plan.realized_pnl`: `fullMoney(…, { signed: true })`, bỏ chữ `đ` phía sau.
  - Lịch sử chỉnh sửa: với 4 trường giá, hiện cả giá cũ và mới bằng `priceK(Number(v))`, `null` → `—`; trường khác giữ nguyên.
  - `PlanBandSnapshots` trong `PlanBandPanel.jsx`: dải T+2/T+5 dùng `priceK`, thêm `(nghìn)`. Đây là thay đổi duy nhất trong file đó.
  - Dòng "Dùng hồ sơ đầu tư" (vốn) giữ nguyên.

- [ ] **Step 3: Kiểm tra**

Run: `npm run build:web && npx vitest run apps/web packages/core` → build thành công, mọi test PASS.
Run: `grep -nE "money\.format" apps/web/src/features/plans/PlansPage.jsx` → chỉ còn khối lượng, khối lượng tối đa và vốn đầu tư.

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/features/plans/PlansPage.jsx apps/web/src/features/session-band/PlanBandPanel.jsx
git commit -m "feat(plans): enter plan prices in thousand dong"
```

---

### Task 4: Watchlist, Journal, cảnh báo nhanh

**Files:**
- Modify: `apps/web/src/features/watchlist/WatchlistPage.jsx`
- Modify: `apps/web/src/features/journal/JournalPage.jsx`
- Modify: `apps/web/src/app/FocusShell.jsx:240-244`

**Interfaces:** Consumes các hàm của Task 1.

- [ ] **Step 1: Watchlist**
  - `createRule`: `const price = toVnd(ruleForm.target_price)`; giữ điều kiện báo lỗi khi không lớn hơn 0.
  - Ô `r-t`: thuộc tính theo Global Constraints, nhãn `Giá mục tiêu (nghìn đồng)`, thay hint `đồng` bằng `readBack`.
  - Cột Giá: `priceK(Number(item.close))` khi có giá, tiêu đề `Giá (nghìn)`. Mô tả quy tắc: `priceK(rule.target_price)` kèm chữ `nghìn`.

- [ ] **Step 2: Journal**
  - Mọi `realized_pnl` (thẻ thống kê, bảng bản ghi, chi tiết, bảng theo kỳ): `fullMoney(…, { signed: true })`. Bỏ chữ `đ` sau kết quả chi tiết và dòng phụ `đồng` của thẻ.
  - Kế hoạch gốc, giá thoát, giá lúc lập: `priceK`, nhãn `dt` thêm `(nghìn)`.
  - Xóa `signed` và `money` nếu không còn chỗ dùng.

- [ ] **Step 3: Cảnh báo nhanh**
  - Logic quy đổi đã đúng, không đổi. Dòng `Giá nghìn đồng, so với giá đóng cửa.` nối thêm ` ${readBack(String(alertForm.target).replace(',', '.'))}` để người dùng thấy giá đã gõ.

- [ ] **Step 4: Kiểm tra**

Run: `npm run build:web && npx vitest run apps/web packages/core` → build thành công, mọi test PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/watchlist/WatchlistPage.jsx apps/web/src/features/journal/JournalPage.jsx apps/web/src/app/FocusShell.jsx
git commit -m "feat(web): thousand-dong alert prices and full P&L text"
```

---

### Task 5: Kiểm tra trên trình duyệt

**Files:** không có, trừ khi cần sửa xuống dòng (khi đó sửa `apps/web/src/styles/app.css`).

- [ ] **Step 1:** Chạy API và web riêng ở cổng 3001 và 5174; không dừng server đang chạy ở 3100/5173. Nếu không có công cụ điều khiển trình duyệt, báo rõ và đưa danh sách bên dưới cho người dùng tự thử; không báo là đã kiểm tra.
- [ ] **Step 2:** Thử bằng tài khoản demo. Dữ liệu thử phải được xóa sau khi xong, vì API test dùng chung cơ sở dữ liệu.
  - Portfolio: mua 100 cổ phiếu giá `25,555`, phí `1,5`. Bảng hiện giá `25,555`, phí `1 nghìn 500 đồng`. Bấm Sửa rồi Lưu, giá không đổi.
  - Trade Plan: vào `100`, cắt lỗ `95`, mục tiêu `115` → R:R là `3`. Đóng ở `110` với khối lượng 100 → lãi/lỗ `+1 triệu đồng`, Journal hiện giống vậy.
  - Watchlist: đặt giá mục tiêu `30` → quy tắc hiện `30,00 nghìn`.
- [ ] **Step 3:** Xem bốn trang ở bề rộng 390px: thẻ không tràn ra ngoài; bảng chỉ cuộn ngang bên trong khung bảng.
- [ ] **Step 4:** Nếu có sửa CSS, commit riêng `app.css`.
