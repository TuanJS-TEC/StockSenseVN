# Bonsai Beta có truy hồi kiến thức — bàn giao và GO/NO-GO (2026-12-04)

**Kết luận: NO-GO lúc này.** Mọi điều kiện kỹ thuật đã đạt trên staging. Còn 4 việc chỉ chủ dự án làm được (§5). Production
nguyên trạng: không merge, không push, không deploy, không đổi `.env` live, không đăng nhập tài khoản thật.

- Nhánh `feature/chat-evidence`, worktree `../StockSenseVN-evidence`. Code đã kiểm: `30cb6e4`. Cây live: `89fdfe3`, sạch;
  nhánh merge được dạng fast-forward. Không có migration mới cho live.
- Môi trường kiểm: API từ worktree, cổng 3001, DB `stocksense_staging`, LM Studio `127.0.0.1:1883` (`prism-ml/bonsai-27b`,
  dùng chung với production). Web: Vite 5174 proxy sang 3001. Tài khoản tổng hợp `e2e-*@example.test`, mỗi vai trò một tài
  khoản, mật khẩu ngẫu nhiên mới (không dùng mật khẩu nào từng xuất hiện trong chat).

## 1. Kiến trúc beta (đã code)

- `GET /api/v1/chat/beta` → `{ beta, until }`; `POST /api/v1/chat/beta/messages` → câu trả lời. Cả hai cần `chat.use.self`;
  POST cần thêm user id của phiên nằm trong `CHAT_EVIDENCE_BETA_USERS` và chưa quá `CHAT_EVIDENCE_BETA_UNTIL` (≤ 24 h, tự hết hạn).
- **Không đọc, không ghi bảng chat nào** (không phiên, lịch sử, replay, admission). Hạn mức trong bộ nhớ: 10 câu/phút,
  30 câu/ngày mỗi tài khoản. Log chỉ metadata: request id, tuyến, fallback, trạng thái từng vế, thời gian.
- Với `CHAT_EVIDENCE=beta`, chat có lưu (trang cũ) **không** đi tuyến evidence: không có tuyến nào dùng role chủ bảng để đi
  vòng qua bảng chat.
- Bonsai: 1 lần gọi mỗi câu, prompt `prompt-v3k` = prompt-v3 đang live + intent `company`, `term`, `metric`, `market`;
  `CHAT_WRITER=off`. Prompt-v3 của người ngoài beta không đổi (test).
- Kho kiến thức `apps/api/src/chat/knowledge/kb.json` (`kb-2026-12-04.1`): id, type, title, aliases, symbol, nội dung, nguồn,
  kỳ, trạng thái duyệt, phiên bản. Chỉ mục `approved` được phục vụ; nháp chỉ hiện khi `CHAT_KB_DRAFTS=on` (khởi động bị từ chối
  ngoài DB `_staging`). Truy hồi khớp đúng mã/loại, alias có dấu và không dấu; không khớp gần đúng.
- Số liệu tách khỏi kiến thức: "P/E của FPT" → chưa có adapter có contract → "chưa có số đã xác minh"; "VN-Index hôm nay" →
  adapter thị trường kèm phiên; "VN-Index là gì" → kho.
- Web: trang Chat hỏi server có phải beta không; beta → trang không phiên, lịch sử trong `sessionStorage` theo user id, xóa khi
  đăng nhập, đăng xuất, 401 hoặc gặp bản của tài khoản khác. Nhãn "Chat thử nghiệm — …".

## 2. Kết quả kiểm (staging)

| Nhóm | Kết quả | Chi tiết |
|---|---|---|
| Unit + tích hợp | 673/673 | `npx vitest run` |
| E2E HTTP + Postgres (`e2e-knowledge.mjs`) | 17/17 | trong/ngoài allowlist (query/header bị bỏ qua), admin bị chặn theo vai trò, câu 3 vế, "P/E là gì" vs "P/E của FPT", "VN-Index là gì" vs "hôm nay" (đối chiếu `market_index_daily`), nhầm tên "Hoàng Phát" không thay bằng Hòa Phát, mục đã duyệt được phục vụ, câu trộn lời khuyên bị chặn, **0 dòng ghi vào bảng chat** |
| Trình duyệt (`browser.mjs`, Playwright) | 7/7 | nhãn beta; reload còn hội thoại; đăng xuất xóa; tài khoản khác không thấy; bản của tài khoản khác cài sẵn bị xóa, không hiện; ngoài allowlist không có trang beta |
| Một adapter lỗi | Đạt | `CHAT_ADAPTER_TIMEOUT_MS=1`: vế hồ sơ vẫn trả, vế giá và VN-Index "unavailable" |
| LM Studio tắt | Đạt | 6/6 HTTP 200, fallback `network`, p95 48 ms |
| Canary | Đạt | mã đánh dấu (beta và ngoài nhóm): 0 trong log API, 0 trong `~/.lmstudio`, 0 trong log Postgres, 0 trong bảng chat; Caddy không bật access log; không có APM |
| Tắt beta | Đạt | restart với `CHAT_EVIDENCE=off`: gián đoạn 1,4 s, POST 403, trang dự báo vẫn trả dải; hết hạn `UNTIL`: 403 không cần restart |

Tải (client HTTP, model đã nạp; hai dòng đầu trên LM Studio dùng chung với production):

| Kịch bản | n | Đồng thời | p50 / p95 (ms) | HTTP | Tuyến | Fallback |
|---|---|---|---|---|---|---|
| 1 người | 6 | 1 | 1161 / 2678 | 200×6 | evidence 5, planner 1 (FAQ) | 0 |
| 2 đồng thời | 10 | 2 | 1624 / 3956 | 200×10 | evidence 9, planner 1 | 0 |
| Hàng đợi đầy (LM giả lập 8 s) | 16 | 8 | 6035 / 6057 | 200×16 | luật 16 | timeout 14, busy 2 |
| LM Studio tắt | 6 | 2 | 8 / 48 | 200×6 | luật 6 | network 6 |

Ngân sách LLM 6 s gồm chờ được giữ; p95 toàn luồng < 10 s ở mọi kịch bản đã đo. Mức tải chốt chưa được định.

## 3. Văn bản phạm vi dữ liệu gửi LM Studio — cần chủ dự án xác nhận trước khi mở ô nhập

> Trong beta Bonsai (tối đa 24 h, chỉ các tài khoản trong allowlist), với mỗi câu hỏi, API gửi **một** yêu cầu tới LM Studio
> `http://127.0.0.1:1883` (máy chủ nội bộ, có xác thực Bearer, `logSensitiveData` tắt), model `prism-ml/bonsai-27b`, gồm:
> (1) system prompt cố định `prompt-v3k` (có danh sách id thuật ngữ của kho); (2) "Mã của trang đang xem: <mã hoặc không có>";
> (3) nguyên văn câu hỏi hiện tại. **Không gửi**: lịch sử hội thoại, câu trả lời trước, nội dung kho kiến thức, kết quả truy
> vấn giá/dự báo/chỉ số, dữ liệu danh mục/kế hoạch/nhật ký/watchlist, user id, email, token. `CHAT_WRITER=off`.
>
> Xác nhận: ……………… (họ tên) — ngày ……

## 4. Kho kiến thức: nguồn và việc duyệt

| id | Trạng thái | Nguồn | Người duyệt cần làm |
|---|---|---|---|
| term-coverage | **approved** (FAQ band-80, chủ dự án 2026-11-30) | `faq.js` | — |
| company-fpt | draft | fpt.com/vi/ve-fpt, /ve-fpt/lich-su, /nha-dau-tu/thong-tin-co-phieu (đọc 2026-12-04) | đối chiếu tên pháp lý, mô tả, năm niêm yết 2006 |
| company-hpg | draft | hoaphat.com.vn/gioi-thieu (đọc 2026-12-04) | **bổ sung tên pháp lý và sàn** từ hồ sơ niêm yết/BCTN (trang giới thiệu không ghi) |
| term-eps, term-revenue | draft | VAS 30, VAS 14 (chưa gắn văn bản) | gắn văn bản chuẩn mực, kiểm định nghĩa |
| term-pe, term-pb, term-roe, term-roa, term-margin, term-profit | draft | **chưa có nguồn chính thức** | chọn nguồn chính thức (UBCKNN/HOSE/giáo trình được duyệt) |
| term-vnindex, term-vn30 | draft | factsheet bộ chỉ số HOSE (bản lưu trên vietstock) | gắn văn bản quy tắc chỉ số trên hsx.vn |

Nội dung nháp do Claude soạn từ các nguồn trên, không phải nguồn; chưa mục nào trong số đó được phục vụ. Duyệt = đổi
`status` thành `approved`, điền `approvedBy`, `approvedAt`, tăng `version` nếu sửa chữ. Chưa duyệt thì beta trả lời
"đang chờ duyệt" cho mục đó.

## 5. Còn chặn GO (chỉ chủ dự án)

1. **Admin không có quyền chat** (`packages/core/src/access/roles.js`: `ROLES.ADMIN` không có `chat.use.self`, `symbols.read`).
   Beta mở được cho analyst, retail, trader. Mở cho admin = đổi RBAC: cần quyết định riêng. Không tự cấp.
2. **Xác nhận văn bản §3.**
3. **Người trực** trong 24 h và **người duyệt triển khai**.
4. **Duyệt kho (§4)** — không chặn an toàn (mục chưa duyệt không hiển thị), nhưng không duyệt thì beta chỉ có số liệu + 1 mục
   kiến thức. Anh chọn mở với kho hiện trạng hay chờ duyệt.

## 6. Khi GO: thao tác triển khai và tắt

1. `cd StockSenseVN && git merge --ff-only feature/chat-evidence` (cây live đang ở `89fdfe3`, sạch).
2. `.env` live thêm: `CHAT_EVIDENCE=beta`, `CHAT_WRITER=off`, `CHAT_EVIDENCE_BETA_USERS=06d6c01c-2766-404e-88cc-39677d1dac75,1e96b0ed-4dba-40b2-b206-affbf5651443,18a1e618-1588-4b7a-be1f-f99781917683`
   (analyst, retail, trader; thêm `46753752-1c0e-4064-ae37-b52a067b084a` admin chỉ khi mục 5.1 được duyệt),
   `CHAT_EVIDENCE_BETA_UNTIL=<thời điểm bật + 24 h, ISO có múi giờ>`. Giữ `CHAT_PLANNER=primary`, `CHAT_PLANNER_LIVE=1`.
3. `npm run build:web` (đổi UI live), `systemctl --user restart stocksense-api`.
4. Kiểm: `GET /api/v1/chat/beta` của 3 tài khoản = `true`, tài khoản khác = `false`; theo dõi dòng log `chat beta`
   (số request, 5xx, p95 `ms`, `fallback`).
5. Tắt ngay: `CHAT_EVIDENCE=off` + restart API (đã diễn tập trên staging: 1,4 s). Tự tắt khi quá `UNTIL`.

## 7. Thay đổi trên staging

Thêm tài khoản `e2e-admin|analyst|retail|trader@example.test`; vài câu hỏi thử của tuyến chat cũ ở đợt trước. Tuyến beta không
ghi gì vào DB.
