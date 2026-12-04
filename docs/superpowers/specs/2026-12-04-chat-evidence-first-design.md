# Thiết kế: chat evidence-first, lát cắt 1 (giá + dải dự báo)

Ngày 2026-12-04. Nguồn yêu cầu: chỉ thị của chủ dự án dán trong phiên 2026-12-04 (mục A–J, "nâng cấp chatbot theo hướng
evidence-first"). Văn bản này ghi lại hiện trạng đã kiểm trong repo và các quyết định cho lát cắt đầu. Mở rộng, không thay,
`2026-11-30-stocksense-chat-grounded-revision.md` và `2026-11-30-chat-llm-planner-design.md`.

## 1. Mục đích

LLM hiểu câu hỏi và (khi được duyệt) viết lời giải thích; backend lấy dữ liệu, tính toán, kiểm chứng và **tự chèn mọi số
tài chính** vào câu trả lời từ bằng chứng đã kiểm. Lát cắt 1 chỉ phủ hai loại dữ liệu: giá phiên và dải dự báo T+2/T+5.

Thất bại dù chạy được: một con số tài chính tới người dùng mà không truy về được bản ghi; đầu trên của dải thành "giá mục
tiêu"; câu trả lời nêu xác suất hay nguyên nhân mô hình không có; "mã thứ hai lúc nãy" bị đoán sai mã; bật cờ mới làm đổi
hành vi production khi cờ đang tắt.

## 2. Hiện trạng đã kiểm (2026-12-04, cây `feature/tuanhm-work` @ 89fdfe3)

| Hạng mục | Trạng thái | Bằng chứng |
|---|---|---|
| QueryPlan v1 (intent/symbol/horizon/targets/topic, ≤ 6 mục) | Có, có test | `apps/api/src/chat/planner/plan.js` `PLAN_SCHEMA`, `validateQueryPlan`; `plan.test.js` |
| Executor qua handler sẵn có | Có, có test | `assistant.js` `executePlan`; `assistant.test.js` |
| off/shadow/primary, fallback, guard `_staging`/`CHAT_PLANNER_LIVE` | Có, có test (guard chỉ ở `server.js`, suite không import) | `server.js:111-125`, `assistant.js` `shadowPlan` |
| Client LM Studio: hàng đợi 2+5, ngân sách 6 s gồm chờ | Có, có test | `planner/client.js`, `client.test.js` |
| Model | `prism-ml/bonsai-27b` (arch qwen35, 4,73 GB), `temperature 0`, `reasoning_effort: none`, `max_tokens 600`; chat template do LM Studio giữ, repo không có | `lms ls`; `client.js` |
| Bộ chấm 60 câu | Có. Chạy lại 2026-12-04: luật 34/60, kế hoạch thô 46/53, cuối 56/60, fallback 8/54 | `eval/chat-planner/results/2026-12-04T01-59-24-998Z-prompt-v3.md` |
| Contract dự báo | Chỉ dải `lowPct/highPct`, `coverage` 0,8, `riskLevel` low/normal/high, `baseClose`, `dataDate`, `target.date`, `batchId`, `modelVersion`, `stale`. **Không** có xác suất hướng, lý do, confidence, thời điểm tạo | `forecast-cards.js` `buildCard`; `market/repository.js:522` |
| Tín hiệu swing (RS, flows, squeeze, interbank) | Có trên web, **chưa** trong chat | grep `assistant.js` |
| Trạng thái hội thoại có cấu trúc | Có: `chat_message_parts` (position, intent, symbol, horizon, status, ref) mỗi câu trả lời | `db/migrations/029_chat_message_parts.sql`, `repository.js` `addExchange` |
| Hồ sơ đầu tư | Chỉ `capital_vnd`, `risk_pct`; chat chưa đọc | `profile/repository.js` |
| Chính sách gửi model | Chỉ câu hỏi hiện tại + mã trang; cấm lịch sử, dữ liệu riêng, **kết quả truy vấn**; cờ "diễn giải" mặc định tắt | grounded-revision §5–6, planner-design §2 |
| Khuyến nghị | Không có; luật + `OUTPUT_BLOCKLIST` chặn; giữ nguyên | `assistant.js` `REFUSAL`, `filterOutput` |

Giả định cũ đã sửa: (1) "năm ca lỗi / 55/60" là prompt-v2; prompt-v3 có 4 ca sai (d36, d48, d51, d53). (2) p95 2,75 s chỉ đo
**một lượt planner** (chờ + inference), 1 người dùng, tuần tự, model đã nạp sẵn, trong process, adapter fixture; không gồm
HTTP, DB, ghi lịch sử. (3) Mô hình không có "xác suất lớp tăng"; câu "vì sao dự báo tăng" không áp dụng.

## 3. Quyết định

1. **Tuyến evidence** chỉ chạy khi `CHAT_EVIDENCE=on` (mặc định `off`) **và** planner `primary` trả kế hoạch hợp lệ mà mọi
   mục là `price` hoặc `forecast`, có mã, câu không có "so sánh". Mọi câu khác đi đường cũ không đổi.
2. **QueryPlan v2** (chỉ khi cờ bật): mỗi mục thêm `ref` (số thứ tự 1–6 của mã trong câu trả lời trước, hoặc `null`).
   `symbol` và `ref` không cùng khác null. Backend giải `ref` từ `chat_message_parts` của câu trả lời gần nhất trong cùng
   phiên (danh sách mã khác nhau theo `position`). Không có câu trước, hoặc danh sách ngắn hơn → mục `clarify`
   (`unresolved_reference`). Không gửi lịch sử cho model. Kỳ hạn mặc định ghi `horizonSource: 'default'` và hiện ghi chú.
3. **EvidenceBundle**: `facts[]` mỗi fact `{ id, part, symbol, field, value, unit, kind, asOf, source, status }`;
   `kind` ∈ `market | model | derived`; derived thêm `formula {id, version}`, `inputs[]`, `rounding`, `assumptions`.
   `asOf` theo loại: giá `{ session }`; dự báo `{ dataDate, dueDate }` (không có thời điểm tạo → không ghi).
   `status` ∈ `available | stale | missing | error`. `parts[]` mỗi vế `{ key, intent, symbol, horizon, status, reasonCode }`.
   `notices[]` câu cố định do backend thêm (phiên chưa có dữ liệu, dự báo cũ, thử nghiệm, BAND_NOTE, DIRECTION_NOTE, kỳ hạn
   mặc định).
4. **AnswerDraft** `{ blocks: [{ type: 'text'|'fact'|'break', text, id }] }`. Hai nguồn: `composeDraft` (mẫu xác định, mặc
   định) và writer LLM (cờ riêng). Schema writer liệt kê `id` hợp lệ dạng enum.
5. **Validator**: id phải có trong bundle và `available|stale`; mỗi vế `served` phải được tham chiếu ít nhất một fact; khối
   văn bản không chứa literal số ngoài `T+n`, "n phiên" và ngày trùng một fact ngày; cấm cụm ý nghĩa: giá mục tiêu, xác
   suất/%, cam kết/chắc chắn, nguyên nhân (vì/do tin…), chiều tăng/giảm, lời khuyên (khớp `OUTPUT_BLOCKLIST` mở rộng);
   tổng văn bản ≤ 1200 ký tự. Sai → dùng `composeDraft`, không thử lại.
6. **Renderer** lấy giá trị từ bundle theo `id`, bỏ qua mọi giá trị khác; định dạng theo `unit`; nối `notices`, dòng vế
   thiếu, dòng nguồn. Văn bản LLM bị bỏ ký tự điều khiển; UI hiện text thuần (`ChatPage.jsx:113`), không HTML.
7. **Writer LLM**: `CHAT_WRITER=off|primary` (mặc định `off`), cần `CHAT_EVIDENCE=on`; ngoài DB `_staging` cần thêm
   `CHAT_WRITER_LIVE=1`. Dùng chung hàng đợi và **chung ngân sách 6 s** với planner. **Bật cho khách là thay đổi chính sách
   §5–6 (gửi kết quả truy vấn thị trường cho model) — chờ chủ dự án duyệt.** Lát này chỉ chạy writer offline trên fixture.
8. **Đo**: mỗi câu evidence trả `timings` (planner chờ/inference, tools, writer chờ/inference, kiểm+render, tổng); log
   metadata như shadow. Bộ chấm mới `eval/chat-evidence`: dev + holdout tách file, nhãn do Claude soạn, **chưa người duyệt**.
   Bộ 60 câu giữ nguyên làm regression, chạy cả khi cờ bật.

### Bổ sung sau khi đo (2026-12-04, xem `docs/reports/2026-12-04-chat-evidence-slice-1.md`)

- Luật `ref` (prompt-v3r4) chỉ gửi khi câu có cụm trỏ về câu trước ("mã thứ…", "lúc nãy", "vừa rồi", "ở trên"): gửi cho mọi
  câu làm Bonsai bỏ mã đã nêu (regression 60 câu 56 → 54). Câu khác dùng nguyên prompt-v3.
- Câu hỏi xác suất / tỷ lệ thắng / khả năng tăng giảm / cam kết: backend thêm vế "chưa trả lời" (luật cố định), không dựa vào model.
- Validator thêm: từ gợi ý gần nhất trước một khối số phải hợp loại dữ kiện (`meaning:mislabel`), mỗi fact dùng một lần,
  mỗi mã có dữ liệu phải được nêu tên, writer không nói "hôm nay/hiện tại/mới nhất". Renderer chèn khoảng trắng giữa chữ và số.

## 4. Ngoài phạm vi lát 1

Tin tức, chỉ báo, tín hiệu swing, so sánh, hồ sơ người dùng, danh mục, RAG, khuyến nghị. Prompt injection qua nội dung
truy xuất và nguồn mâu thuẫn chưa phát sinh (lát này không đưa nội dung truy xuất cho model; một nguồn giá, một nguồn dự
báo) — ghi trong bộ chấm là chưa áp dụng.

## 5. Để người triển khai tự quyết

Tên file trong `apps/api/src/chat/evidence/`, câu chữ mẫu và prompt writer, định dạng báo cáo.
