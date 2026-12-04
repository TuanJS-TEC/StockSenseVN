# Xác minh "không lưu nội dung chat phía server" — 2026-12-04

Yêu cầu sản phẩm: server không lưu nội dung câu hỏi hay câu trả lời; hội thoại được giữ khi reload trong cùng tab bằng cơ chế
phía client; không tự xóa dữ liệu production đã có. Báo cáo không chứa nội dung chat thật. Mọi câu dùng để kiểm đều là câu tổng
hợp, chạy trên `stocksense_staging`.

**Mâu thuẫn với tài liệu hiện hành:** SDD v0.0.5 M12 / FR-M12-07 và quyết định của chủ dự án ngày 2026-11-30 (spec bản sửa §10.5)
quy định lưu hội thoại 90 ngày. Yêu cầu mới thay quy định đó. Cần cập nhật PRD/SDD; việc này chưa làm.
Không có "cơ chế client đã chốt" nào trong repo: web không dùng `sessionStorage` cho chat và lịch sử chat chỉ tải từ API. Bản sửa
chọn `sessionStorage` (cùng tab, còn sau khi reload, mất khi đóng tab). Đây là quyết định của tôi, cần chủ dự án xác nhận.

## Ba lớp

| Lớp | Kết quả | Bằng chứng |
|---|---|---|
| A. Schema có thể lưu | `chat_messages.content` (NOT NULL, 1–8000 ký tự), `chat_messages.citations` (jsonb), `chat_sessions.title`, `chat_admissions.payload_hash`, `chat_message_parts` (metadata: intent, mã, kỳ hạn, trạng thái, ref nguồn) | `db/migrations/011, 021, 029, 030, 031, 033` |
| B. Dữ liệu đang có trên production | 74 hàng `chat_messages` (37 câu hỏi, 37 câu trả lời có nội dung), 10 tài khoản, từ 12/11/2026 đến 04/12/2026 11:45; 11 phiên, cả 11 có tiêu đề khác mặc định (chép 80 ký tự đầu câu hỏi đầu tiên); 32 dòng `chat_admissions` có `payload_hash` (sha256 không khóa của câu hỏi và mã) | Truy vấn đếm, không đọc nội dung, 2026-12-04 |
| C. Tuyến live thực sự ghi | **Có.** API live (pid 3774, khởi động 08:06 hôm nay, mã `89fdfe3`, cây sạch) ghi câu hỏi và câu trả lời ở mỗi lượt; 2 hàng trong 24 giờ qua | `apps/api/src/chat/repository.js#addExchange` @89fdfe3; số đếm trên |

## Ma trận truy vết

Trạng thái ghi theo nhánh `fix/chat-no-content-store` (`e539310`, đã merge vào candidate). "Live" là `89fdfe3` đang chạy.

| # | Đường xử lý | Nơi có thể ghi nội dung hoặc bản sao | Live (89fdfe3) | Candidate | Bằng chứng / test |
|---|---|---|---|---|---|
| 1 | POST message thành công | `chat_messages` hàng `user` (câu hỏi) | ghi | **không ghi** | `no-content.test.js`; E2E staging: 0 hàng `user` |
| 2 | POST message thành công | `chat_messages.content` hàng `assistant` (câu trả lời), `citations` | ghi | **NULL, `[]`** | `no-content.test.js`; E2E: 0 hàng có nội dung, 0 có citation |
| 3 | POST message thành công | `chat_sessions.title` = 80 ký tự đầu câu hỏi | ghi | **không đổi tiêu đề** | `no-content.test.js`; E2E: tiêu đề giữ nguyên |
| 4 | Admission / idempotency | `chat_admissions.payload_hash` = sha256(câu, mã), so được với câu đoán | ghi (không khóa) | HMAC có khóa (`CHAT_PAYLOAD_SECRET`, không đặt thì khóa sống theo tiến trình) | `send.js`; giới hạn: gửi lại sau khi khởi động lại → 409 |
| 5 | Gửi lại cùng `clientMessageId` | Đọc lại câu trả lời đã lưu | đọc DB | bộ nhớ tiến trình 10 phút, tối đa 2000; hàng cũ (trước 038) vẫn đọc được | `send.test.js` (replay không gọi lại assistant, không đọc DB) |
| 6 | `chat_message_parts` | intent, mã, kỳ hạn, trạng thái, ref nguồn (`news:<id>`, `forecast:<batch>/…`) | ghi | ghi (metadata, không có văn bản) | Mã và ý định suy từ câu hỏi: là metadata về câu hỏi, không phải nội dung. Cần chủ dự án xác nhận chấp nhận |
| 7 | Lỗi validation (422) | Thông báo cố định, không có body | không chứa | không chứa | `validateChatMessage` |
| 8 | Lỗi DB khi lưu | `error.detail` của Postgres có thể chứa giá trị hàng ("Failing row contains …") → log | có thể (khi ghi nội dung) | không còn giá trị nội dung để lộ | Lỗi thấy trong E2E là deadlock, chi tiết chỉ có PID/transaction |
| 9 | Timeout / lỗi assistant | Trả quota (`refund`), không lưu gì | — | — | `send.test.js` "gives the question back exactly once" |
| 10 | Logger Fastify | `req`: method, url, host, IP, port; không log body | không chứa | không chứa | `logger: true`; log E2E staging: không có chuỗi canary |
| 11 | URL / query string | `/chat/sessions/:id/messages?limit=` | không chứa | không chứa | routes trong `server.js` |
| 12 | Log planner / kiến thức | metadata (request id, tuyến, mã lý do, id@version, độ trễ) | không chứa | không chứa | `knowledge.test.js` "12. logs metadata only" |
| 13 | Model server (LM Studio, planner primary) | Câu hỏi được gửi tới model (chế độ primary) | gửi | gửi (thiết kế planner, không đổi) | `http-server-config.json`: `logSensitiveData: false`, `logIncomingTokens: false`; log hôm nay: 911 dự đoán ghi `[Sensitive]`, 0 thân prompt; không có tệp hội thoại mới từ 01/12; canary không có trong `~/.lmstudio`. **Chưa xác minh:** bộ nhớ/KV cache trong tiến trình LM Studio |
| 14 | APM / error tracker | — | không có | không có | grep sentry, newrelic, opentelemetry, datadog, elastic-apm: không có |
| 15 | Client | `sessionStorage` của tab (nội dung) | không dùng | dùng | `ChatPage.jsx`; chưa kiểm bằng trình duyệt |
| 16 | Backup database | Có thể chứa nội dung cũ | **chưa xác minh** | **chưa xác minh** | Không có quyền xem hệ thống backup |
| 17 | Log hệ thống ngoài API (journald, proxy) | — | **chưa xác minh** | **chưa xác minh** | API chạy trực tiếp, không thấy proxy trong máy; journald chưa kiểm |

## Kiểm bằng canary trên staging

Câu tổng hợp `CANARY-7f3a9c2e số tài khoản 0123456789, giá FPT hôm nay?` được gửi trong cả 4 chế độ E2E (planner tắt/bật):

- `pg_dump` dữ liệu `stocksense_staging` sau khi chạy: số lần xuất hiện canary ghi ở báo cáo candidate §E2E.
- Log API của 4 lần chạy: không có canary.
- `~/.lmstudio`: không có canary.

## Dữ liệu cũ (lớp B): kế hoạch, chưa thực hiện, cần chủ dự án duyệt

| Bước | Phạm vi | Tác động | Cần |
|---|---|---|---|
| 1 | Sao lưu riêng (mã hóa) 74 hàng `chat_messages`, 11 hàng `chat_sessions`, 32 hàng `chat_admissions` nếu chủ dự án cần lưu vết; nếu không thì bỏ bước này | Không ảnh hưởng người dùng | Quyết định có giữ bản sao hay không |
| 2 | `UPDATE chat_messages SET content = NULL, citations = '[]' WHERE content IS NOT NULL` (sau migration 038) | Người dùng mất lịch sử cũ trên mọi thiết bị; admin log (metadata) vẫn còn | Duyệt; thông báo người dùng nếu cần |
| 3 | `DELETE FROM chat_messages WHERE role = 'user'` | Như trên | Duyệt |
| 4 | `UPDATE chat_sessions SET title = 'Cuộc trò chuyện mới'` | Danh sách phiên mất tiêu đề | Duyệt |
| 5 | `UPDATE chat_admissions SET payload_hash = NULL WHERE status <> 'running'` | Gửi lại một tin cũ → coi như tin mới hoặc 409 | Duyệt |
| 6 | Backup cũ vẫn chứa nội dung cho tới khi hết hạn lưu backup | — | Chốt thời hạn backup (spec §10.5 đã ghi "chốt riêng") |

Cách khác là để job `chat.retention` xóa dần theo TTL 90 ngày; khi đó hàng cuối cùng hết hạn ngày 04/03/2027. Yêu cầu không coi
TTL là đáp ứng, nên tôi chỉ ghi lại để chủ dự án so sánh.

## Còn mở

- Cập nhật PRD/SDD (FR-M12-07, M12) theo yêu cầu không lưu.
- Xác nhận `sessionStorage` là cơ chế client mong muốn, và việc lịch sử không theo người dùng sang tab hoặc thiết bị khác.
- Xác nhận `chat_message_parts` (mã, kỳ hạn, intent) được coi là metadata.
- Nhiều tiến trình API: cache phát lại đang nằm trong bộ nhớ của một tiến trình. Nếu chạy nhiều tiến trình, một lần gửi lại sang
  tiến trình khác nhận 409.
- Mobile không có màn chat; ứng dụng mobile chưa bị ảnh hưởng.

## Quyết định của chủ dự án, 2026-12-04 (tối)

Ghi nguyên văn từ tin nhắn của chủ dự án trong phiên Claude Code ngày 04/12/2026:

1. **Dữ liệu cũ:** "Phê duyệt xóa toàn bộ nội dung chat cũ trên production theo 5 bước trong báo cáo quyền riêng tư (hoặc sao lưu mã
   hóa riêng nếu cần đối soát) thay vì chờ cơ chế TTL 90 ngày đến tận 04/03/2027." Trạng thái thực hiện: xem mục "Thực hiện xóa" bên dưới.
2. **Client:** "Xác nhận chọn `sessionStorage` phía trình duyệt để giữ hội thoại trong cùng tab và chấp nhận đánh đổi việc không đồng bộ
   lịch sử giữa các tab hoặc thiết bị." Hết mở.
3. **Metadata:** "Xác nhận `chat_message_parts` (lưu mã chứng khoán, kỳ hạn, intent) được xem là metadata hợp lệ để phục vụ giám sát hệ
   thống." Hết mở.
4. **PRD/SDD:** "Cập nhật tài liệu PRD/SDD mục FR-M12-07 …" Đã sửa trong nhánh này: PRD v0.0.4 (FR-M12-07, UC-19, dòng lịch sử 0.0.4)
   và SDD v0.0.5 (M12, chi phí và log, bảng 6.1, `chat_message.content`, `GET /admin/chat-log`, ghi chú cập nhật).

## Thực hiện xóa

**Lần 1, 2026-12-04 khoảng 22:40**, trên database production, theo lựa chọn của chủ dự án ("Xóa ngay, xóa lại sau"; "Không sao
lưu"), một transaction duy nhất:

- Migration 038 (`ALTER … content DROP NOT NULL`), ghi vào `schema_migrations` với cùng checksum `db/migrate.js` tính
  (`9e11067e…5fd6`), nên lần deploy sau sẽ bỏ qua nó.
- Bước 1 bỏ qua (không sao lưu). Bước 2: 40 câu trả lời → `content` NULL, `citations` `[]`. Bước 3: xóa 40 câu hỏi. Bước 4: 11 tiêu
  đề phiên → mặc định. Bước 5: 40 `payload_hash` → NULL.
- Kiểm tra trong transaction và sau commit: 0 hàng có nội dung, 0 hàng `user`, 0 tiêu đề khác mặc định, 0 hash. Còn 40 hàng metadata
  câu trả lời và 43 hàng `chat_message_parts`.

Số hàng đã tăng từ 74 lên 80 trong ngày vì **live vẫn chạy mã lưu nội dung**. Sau lần xóa này, lượt chat mới tiếp tục được lưu cho tới
khi bản `fix/chat-no-content-store` được deploy; khi đó chạy lại bước 2–5 (migration 038 đã có). Bước 6 (backup đêm của production,
commit `15b5747`) chưa xử lý: các bản backup trước thời điểm này vẫn chứa nội dung cho tới khi hết hạn lưu.
