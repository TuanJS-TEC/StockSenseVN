# Email tổng kết phiên dạng bảng — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gửi email tổng kết phiên dưới dạng bảng HTML, giữ nguyên nội dung và vẫn kèm bản text.

**Architecture:** `composeDigest` dựng thêm `html` từ chính số liệu đã dùng cho `message`; `queueDigest` lưu vào `user_alerts.payload.html`; lúc gửi, `alertHtml` bọc chân trang và `sendNotificationEmail` gửi cả `text` lẫn `html`.

**Tech Stack:** Node ESM, nodemailer, pg, vitest.

**Spec:** `docs/superpowers/specs/2026-12-17-digest-email-table-design.md`

## Global Constraints

- Nội dung giữ nguyên: mọi con số trong bảng phải trùng với câu tương ứng trong `message`; mục không có dữ liệu thì bỏ.
- HTML email: bảng + style inline, không CSS ngoài, không ảnh, không script.
- Mọi giá trị chèn vào HTML phải qua escape (`& < > " '`).
- Email luôn kèm `text`; hộp thông báo web (`message`) không đổi; không migration.

## Review Focus

- Phiên chỉ có VN-Index (không breadth, quotes, flows, turnover): html chỉ còn bảng chỉ số — test trong Task 1.
- Mã/nhãn có ký tự HTML (`<`, `&`): phải được escape — test trong Task 1.
- Alert cũ trong outbox không có `payload.html` (xếp hàng trước khi deploy): gửi text như cũ, không lỗi — test trong Task 2.
- Cảnh báo giá (không phải digest) không được nhận html — test trong Task 2.

---

### Task 1: `composeDigest` trả thêm `html`, `queueDigest` lưu vào payload

**Files:** Modify `apps/worker/src/jobs/market-digest.js`; Test `apps/worker/src/jobs/market-digest.test.js`

**Interfaces:** Produces `composeDigest(...) -> { date, title, message, html: string }`; `queueDigest` ghi `payload = {"html": html}`.

- [ ] **Step 1: Test** — trong `writes every section that has data`, thêm: `html` chứa `<table`, chứa `1.660,10`, `-11,93`, `-0,71%`, `8.000 tỷ đồng`, `HOSE`, `115`, `198`, `AAA`, `+1,50%`, `DDD`, `-3,25%`, `bán ròng`, `100 tỷ đồng`; không chứa `<script`. Thêm test `escapes HTML in symbols`: quote `{ symbol: '<b>&', change: 1 }` → html chứa `&lt;b&gt;&amp;`, không chứa `<b>&`. Trong test "leaves out sections": html không chứa `Khối ngoại`, `Sàn`, `Tăng mạnh`.
- [ ] **Step 2:** `npx vitest run apps/worker/src/jobs/market-digest.test.js` → FAIL (html undefined).
- [ ] **Step 3:** Implement: tách các giá trị đã định dạng một lần, dùng cho cả `lines` và các bảng html; helper `esc(s)`; màu xanh `#0a7d32` cho tăng, đỏ `#c62828` cho giảm. `queueDigest` thêm cột `payload` với `$4::jsonb` = `JSON.stringify({ html })`.
- [ ] **Step 4:** Chạy lại → PASS (cả test text cũ).

### Task 2: Gửi html khi có

**Files:** Modify `apps/worker/src/jobs/notification-delivery.js`, `apps/worker/src/providers/notifications.js`, `apps/worker/src/digest-cli.js`; Test `apps/worker/src/jobs/notification-delivery.test.js`

**Interfaces:** Consumes `payload.html`. Produces `alertHtml(row) -> string | undefined` (undefined khi không phải digest hoặc không có `payload.html`); `sendNotificationEmail(to, subject, text, html?)`.

- [ ] **Step 1: Test** `alertHtml`: digest có `payload.html` → kết quả chứa html đó, `không phải khuyến nghị đầu tư`, `${PUBLIC_APP_URL}/overview`, `${PUBLIC_APP_URL}/settings/notifications`; digest không có payload → `undefined`; `price_crossed_above` có payload.html → `undefined`.
- [ ] **Step 2:** `npx vitest run apps/worker/src/jobs/notification-delivery.test.js` → FAIL.
- [ ] **Step 3:** Implement `alertHtml`; query claim thêm `a.payload`; nhánh email gọi `sendNotificationEmail(row.destination, row.title, text, alertHtml(row))`; provider truyền `html` vào `sendMail` chỉ khi có; `digest-cli --to` gửi `alertHtml({ ...digest, alert_type: 'market_digest', payload: { html: digest.html } })`.
- [ ] **Step 4:** Chạy toàn bộ test worker → PASS.
- [ ] **Step 5:** Kiểm tra thật: dựng html từ số liệu phiên mới nhất trong DB, mở xem bằng trình duyệt/ảnh chụp trước khi gửi thử `--to`.
