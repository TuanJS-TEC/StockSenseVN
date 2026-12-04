# Beta chat evidence-first — bảng GO/NO-GO (2026-12-04)

**Kết luận: NO-GO cho tài khoản thật hôm nay.** Production giữ nguyên trạng (không merge, push, deploy, restart, đổi `.env`
live). Bản thử để trên staging. Các mục chặn ở §2.

- Nhánh `feature/chat-evidence`, worktree `../StockSenseVN-evidence`. Commit được kiểm: xem `git log -1` của nhánh tại thời
  điểm đọc (báo cáo này nằm trong commit ngay sau `b5d5262`, cùng code đã chạy E2E).
- Môi trường kiểm: API từ worktree, cổng 3001, `127.0.0.1`, DB `stocksense_staging` (role `stocksense`, role thị trường chỉ đọc
  `stocksense_chat_market_ro`), LM Studio `127.0.0.1:1883` model `prism-ml/bonsai-27b` (instance dùng chung với production).
- Cấu hình beta: `CHAT_PLANNER=primary`, `CHAT_EVIDENCE=beta`, `CHAT_WRITER=off`, `CHAT_EVIDENCE_BETA_USERS` (user id, ≤ 10),
  `CHAT_EVIDENCE_BETA_UNTIL` (ISO có múi giờ, ≤ 24 h, khởi động bị từ chối nếu sai). Kịch bản: `apps/api/eval/chat-evidence/staging/`.

## 1. Bảng điều kiện

| # | Điều kiện | Kết quả | Bằng chứng |
|---|---|---|---|
| 1 | Allowlist theo user id của phiên đã xác thực, không query/localStorage/nút UI | ĐẠT | `evidence/beta.js` + test; E2E A1–A4 (query `?evidence=on`, header `x-evidence-beta` bị bỏ qua) |
| 2 | Chỉ nhóm beta vào tuyến evidence, nhóm khác giữ luồng hiện tại | ĐẠT | E2E A3/A4: beta `evidence:…`, ngoài nhóm `planner:…@prompt-v3`, prompt v1 không đổi |
| 3 | Tự quay về baseline khi hết hạn, không gia hạn | ĐẠT | Staging: `UNTIL` +90 s, trước hạn `evidence`, sau hạn `planner` và `evidenceBeta:false`, không restart |
| 4 | Nhãn UI "Chat thử nghiệm — …" | ĐẠT (chưa build live) | `ChatPage.jsx`, chỉ hiện khi API trả `evidenceBeta:true`; build thử ra thư mục nháp |
| 5 | Lỗi "Vì sao HPG hôm nay giảm sàn?" | ĐẠT | Backend phân 3 trường hợp (`premise_false`, `premise_unverifiable`, `no_cause_data`) + ngày không giao dịch; không dùng phiên cũ kết luận hôm nay; 4 test + E2E F1 |
| 6 | "Chỉ T+5" / "đừng hiện T+2", không thêm vế giải thích | ĐẠT | `shapeHorizons` + 2 test + E2E G1; plan thô vẫn chấm riêng trong bộ evidence |
| 7 | "Dải giá dự báo" + "mức bao phủ mục tiêu 80%", không thành xác suất/bảo đảm | ĐẠT | test wording + E2E C3 |
| 8 | E2E HTTP + Postgres staging, đăng nhập, dữ liệu tổng hợp | ĐẠT 18/18 | `e2e.mjs`: trong/ngoài allowlist; "mã thứ hai lúc nãy" đúng hội thoại; không chéo hội thoại/tài khoản; phiên đã xóa 404; câu trả lời quá TTL 90 ngày không được dùng; số/đơn vị/ngày/nguồn khớp `daily_prices` và `forecast_ranges` của batch được trích; chặn câu trộn lời khuyên |
| 9 | Lỗi một adapter, dải stale, thiếu baseClose | ĐẠT (một phần qua HTTP) | HTTP: `CHAT_ADAPTER_TIMEOUT_MS=1` → các vế `unavailable`, không số. Stale và thiếu baseClose: test tích hợp với fixture (staging không có ca tự nhiên) |
| 10 | Phân quyền, **RLS**, retention bằng role chạy thật | **KHÔNG ĐẠT** | Live và staging: `chat_sessions/messages/message_parts/admissions` **không bật RLS**, 0 policy; role chạy thật `stocksense` **là chủ bảng**. Spec 2026-11-28 E1: "Phải giải quyết trước khi mở khách", ngoại lệ chỉ staging. Phân quyền ứng dụng (lọc `user_id` từ phiên) và TTL 90 ngày đạt trong E2E |
| 11 | Planner nhận gì, tới đâu, phê duyệt nào | **CẦN XÁC NHẬN** | Nhận: system prompt cố định (+ luật `ref` khi câu trỏ về câu trước) và `"Mã của trang đang xem: X\nCâu: <câu hỏi>"`. Tới: LM Studio `127.0.0.1:1883`, Bearer, `logSensitiveData` tắt. Writer tắt: không gửi kết quả truy vấn, lịch sử, danh mục, định danh. Phê duyệt gửi câu hỏi thật: quyết định chủ dự án 2026-12-01 khi mở planner cho khách — chỉ ghi trong comment `server.js` và ghi chú phiên, **chưa có văn bản duyệt trong repo** |
| 12 | Canary: câu gốc/prompt/completion không lọt log, proxy, APM | ĐẠT | Câu có mã đánh dấu (beta và ngoài nhóm): 0 lần trong log API, 0 trong `~/.lmstudio` (kể cả `server-logs/2026-12`), 0 trong log Postgres (`log_statement=none`); Caddyfile không bật access log; repo không có APM. Câu hỏi chỉ nằm trong `chat_messages` (lịch sử theo thiết kế, TTL 90 ngày) |
| 13 | Tải trên môi trường cô lập, ngân sách LLM ≤ 6 s gồm chờ, p95 toàn luồng < 10 s | ĐẠT ở các mức đã đo; **tải chốt chưa được định** | Bảng §3 |
| 14 | Diễn tập rollback | ĐẠT trên staging | Restart với `CHAT_EVIDENCE=off`: gián đoạn 338 ms; tài khoản beta về `planner:`; `GET /api/v1/symbols/FPT` vẫn trả dải. Live chưa diễn tập (không được restart live) |
| 15 | Người trực, người duyệt triển khai | **CHƯA CÓ** | Cần chủ dự án chỉ định |

## 2. Mục chặn và cách khắc phục ngắn nhất

1. **RLS / role (mục 10)** — Một trong hai, chủ dự án chọn:
   - (a) Migration: tạo role chạy thật không sở hữu bảng (không `BYPASSRLS`), `GRANT` tối thiểu; bật RLS + policy theo
     `current_setting('app.user_id')` trên 4 bảng chat; repository chat đặt `SET LOCAL app.user_id` trong mỗi giao dịch; kiểm
     bằng role thật đọc/ghi/xóa và đổi người dùng qua cùng pool. Ước 1 PR riêng + migration live (cần duyệt).
   - (b) Ngoại lệ có thời hạn do chủ dự án ký cho đúng 24 h beta, ghi phạm vi, biện pháp bù (lọc `user_id` từ phiên, E2E
     chéo tài khoản đạt) — chỉ khi anh không coi đây là "nhãn beta làm ngoại lệ bảo mật". Chat hiện tại trên live cũng đang
     chạy không RLS: cùng vấn đề, ngoài phạm vi đợt này.
2. **Văn bản phê duyệt dữ liệu (mục 11)** — một dòng duyệt trong spec/sổ ngoại lệ: "planner nhận câu hỏi + mã trang của nhóm
   beta, LM Studio 127.0.0.1:1883, writer tắt", ngày, người duyệt.
3. **Tải chốt (mục 13)** — chốt con số (ví dụ 2 người đồng thời cho ≤ 10 tài khoản) để đối chiếu.
4. **Người trực + người duyệt deploy (mục 15).**

Sau khi có 1–4: merge nhánh vào cây live theo quy trình đã duyệt, `npm run build:web` (đổi UI live), thêm 3 biến beta vào
`.env` live, `systemctl --user restart stocksense-api`, chạy lại `e2e.mjs` phần A/B trên tài khoản thử của live.

## 3. Đo tải (staging cô lập, 2026-12-04, model đã nạp, thời gian HTTP phía client)

| Kịch bản | n | Đồng thời | p50 / p95 / max (ms) | HTTP | Tuyến | Fallback |
|---|---|---|---|---|---|---|
| 1 người dùng, LM Studio thật | 6 | 1 | 1178 / 1911 / 1911 | 200×6 | evidence 6 | 0 |
| 2 request đồng thời, LM Studio thật | 10 | 2 | 2309 / 3573 / 3573 | 200×10 | evidence 10 | 0 |
| Hàng đợi đầy (giả lập LM Studio trả sau 8 s) | 16 | 8 | 6036 / 6062 / 6062 | 200×16 | luật 16 | timeout 14, busy 2 |
| LM Studio ngừng (cổng đóng) | 6 | 2 | 19 / 35 / 35 | 200×6 | luật 6 | network 6 |

Theo chặng (tuyến evidence, p50/p95 ms): 1 người — chờ hàng đợi 0/0, planner 1162/1894, công cụ 7/13, kiểm+render 0/1, tổng
1171/1904; 2 đồng thời — chờ 0/0, planner 2299/3559, công cụ 7/8, kiểm+render 0/1, tổng 2304/3567. Writer tắt nên không có chặng
writer. Hàng đợi đầy: mọi lượt kết thúc ở 6 s (ngân sách gồm chờ), câu trả lời luật vẫn trả phần hợp lệ (complete 11, partial 5).

Giới hạn: hai kịch bản đầu dùng LM Studio thật **dùng chung với production** (tải nhỏ, 2 request). Hạn mức chat (10 câu/60 s,
30 câu/ngày mỗi tài khoản) trả 429 trong một lượt chạy thử — đúng thiết kế, đã chạy lại bằng tài khoản khác.

## 4. Thay đổi trên staging trong lúc kiểm

Migration 033–037 (chỉ thêm) đã áp vào `stocksense_staging`; 7 tài khoản `e2e-*@example.test` (mật khẩu ngẫu nhiên, ngoài
repo); các phiên chat thử. Lần khởi động đầu thiếu `PRICE_CATCHUP=off` nên đã ghi thêm vài dòng OHLCV vào staging.

## 5. Phát hiện ngoài phạm vi

Trên live, `stocksense_chat_market_ro` không có `SELECT` trên `investor_netflows` và `interbank_rates`. Truy vấn có bọc lỗi
nên chat không hỏng, chỉ thiếu dữ liệu dòng tiền (chat chưa dùng). Không sửa.
