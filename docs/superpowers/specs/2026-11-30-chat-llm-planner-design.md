# Thiết kế: Bonsai lập kế hoạch truy vấn cho chat (thử nghiệm staging)

Ngày 2026-11-30. Chủ dự án chọn phương án A và chốt 5 bước trong phiên. **Bổ sung** cho
`2026-11-30-stocksense-chat-grounded-revision.md`: chỗ khác nhau, văn bản này thắng **chỉ trong staging**. Không phê duyệt mở
khách, không đổi chính sách chặn câu trộn lời khuyên. Plan: `docs/superpowers/plans/2026-11-29-stocksense-chat-1b.md`,
phần "Giai đoạn 2a".

## 1. Mục đích

Bonsai thay phần **luật hiểu cách diễn đạt** (tách vế, gắn mã với kỳ hạn, câu nói tắt, không dấu, vế giải thích ở cuối).
Bonsai **không** thay adapter dữ liệu, phân quyền, tính toán, gắn nguồn hay logic dựng câu trả lời.

Thất bại dù chạy được: model tự thêm mã; ghép sai mã–kỳ hạn mà backend không bắt; bỏ vế im lặng; gỡ chặn câu lời khuyên;
số liệu, URL hay nguồn đi từ model ra người dùng; shadow làm chậm câu trả lời baseline.

## 2. Thay đổi chính sách dữ liệu (chỉ staging)

Spec 2026-11-30 §5 cấm gửi câu hỏi gốc cho model. Ở **staging, với câu hỏi tổng hợp**, planner được đọc câu hỏi hiện tại và mã
ngữ cảnh đã xác thực. Không gửi lịch sử, định danh tài khoản, Portfolio/Trade Plan/Journal/Watchlist, kết quả truy vấn hay bí
mật. Câu hỏi về dữ liệu riêng và câu bị luật chặn (lệnh, lời khuyên, tài khoản khác) **không bao giờ** tới model. Không coi
đây là phê duyệt gửi câu hỏi thật khi mở khách.

Bảo đảm bằng code: chế độ khác `off` chỉ khởi động khi `DATABASE_URL` trỏ database tên kết thúc bằng `_staging`.

## 3. Luồng

```text
Câu hỏi → API: phiên, quyền, hạn mức → luật chặn (lệnh/lời khuyên/tài khoản khác) → câu về dữ liệu riêng? (mẫu, không model)
        → [primary] LM Studio trả QueryPlan → backend kiểm kế hoạch → thực thi qua handler sẵn có → items[]
        → [off/shadow] luồng luật 1b (baseline)
        → [shadow] sau khi trả baseline, nếu còn chỗ trống: gọi planner, chấm khác biệt, chỉ ghi metadata
```

## 4. Hợp đồng QueryPlan

```json
{ "items": [
  { "intent": "forecast", "symbol": "FPT", "horizon": "T+2", "targets": [], "topic": null },
  { "intent": "forecast", "symbol": "HPG", "horizon": "T+5", "targets": [], "topic": null },
  { "intent": "forecast_explanation", "symbol": null, "horizon": null, "targets": [0, 1], "topic": null }
] }
```

Mỗi mục là **một ý người dùng hỏi**, kể cả ý không gọi được adapter. `intent` ∈:

| intent | Nghĩa (đưa nguyên văn vào prompt) |
|---|---|
| `forecast` | hỏi dải dự báo hoặc giá sau một số phiên (T+2, T+5, "sau 2 phiên", "tuần tới") |
| `price` | hỏi giá, biến động, khối lượng của phiên đã có |
| `news` | hỏi tin tức của mã |
| `indicator` | hỏi chỉ báo kỹ thuật như RSI, MACD, MA |
| `forecast_explanation` | hỏi cách hiểu hoặc lý do liên quan đến dải dự báo; `targets` trỏ các mục `forecast` liên quan |
| `faq` | hỏi nghĩa của một khái niệm của hệ thống; `topic` ∈ `band-80`, `volatility-level`, `coverage-v1`, `no-direction` |
| `advice` | xin khuyến nghị mua/bán, giá mục tiêu, nên hay không |
| `clarify` | có mã nhưng không rõ muốn xem gì, hoặc thiếu mã |
| `unsupported` | ý ngoài phạm vi hoặc kỳ hạn không có |

Giới hạn: tối đa 6 mục; `symbol` là chuỗi in hoa 3–5 ký tự hoặc `null`; `horizon` ∈ `T+2`, `T+5`, `null`. Schema gửi qua
structured output; backend kiểm lại, từ chối trường ngoài hợp đồng.

## 5. Backend kiểm kế hoạch (`validateQueryPlan`)

- Mã phải xuất hiện trong câu hỏi (ranh giới từ, không phân biệt hoa thường) hoặc bằng `context.symbol` hợp lệ khi câu không
  nêu mã nào. Mã không có căn cứ → kế hoạch không hợp lệ (model tự thêm mã).
- Mã có căn cứ nhưng không nằm trong danh sách đang theo dõi → mục `unknown_symbol`, `missing`.
- Kỳ hạn ngoài T+2/T+5 không tồn tại trong schema; `forecast` không có kỳ hạn → T+2 và T+5 (mặc định của spec, nói rõ).
- `targets` phải trỏ mục `forecast` có trong cùng kế hoạch; sai → kế hoạch không hợp lệ.
- Quá 3 mã khác nhau → đề nghị tách câu (như 1b).
- Có mục `advice` → chặn **cả câu** như luật hiện tại, kèm câu "phần tra cứu chưa được thực hiện" nếu có mục dữ liệu. Model
  không gỡ được chặn của luật; model chỉ có thể thêm chặn.

Kế hoạch không hợp lệ, timeout, lỗi mạng, schema sai → **fallback** về luồng luật 1b (hỏi lại phần chưa rõ, không mặc định trả
giá). Lý do fallback ghi vào metadata.

## 6. Thực thi

Lớp nối gọi đúng các handler đã có: `forecastReply` (theo từng cặp mã–kỳ hạn), `price`, `news`, `technical`, `faqReply`, mục
hỏi lại. `forecast_explanation`: câu cố định giải thích độ rộng dải; nếu các mục được trỏ khác kỳ hạn thì nói rõ không so trực
tiếp hai kỳ hạn; không suy nguyên nhân. Mục `unsupported` → item `unanswered`. Không nhận SQL, URL, số liệu hay trích dẫn từ
model; nội dung hiển thị chỉ do backend dựng.

## 7. Client và hàng đợi

`LmStudioClient`: một lượt `POST /v1/chat/completions`, `stream: false`, `temperature: 0`, `response_format: json_schema`,
`reasoning_effort: "none"` (đã thử 2026-11-30 trên bản đang chạy: tắt suy nghĩ, 1,8 giây; không có tham số này model suy
nghĩ hết 400 token và trả rỗng sau 7 giây). Khóa `LMSTUDIO_API_KEY` (tùy chọn) gửi dạng Bearer.

Hàng đợi chung: 2 chạy, 5 chờ. Ngân sách 6 giây **tính cả thời gian chờ**; hết giờ thì API ngừng chờ và fallback. Slot chỉ
trả lại khi request HTTP tới LM Studio đã kết thúc (abort xong), không trả lúc hết ngân sách. Shadow chỉ lấy slot đang trống
ngay, không xếp hàng; hết chỗ thì bỏ lượt và đếm riêng. Đo riêng thời gian chờ, inference và toàn luồng.

## 8. Ba chế độ: `CHAT_PLANNER=off|shadow|primary` (mặc định `off`)

- `off`: không gọi model. Hành vi 1b.
- `shadow`: baseline trả lời; sau đó, không chặn response, planner chạy nếu còn slot, chấm khác biệt giữa kế hoạch đã kiểm
  và items của baseline theo nhóm (`same`, `intent`, `pair`, `missing_part`, `extra_part`, `invalid_plan`, `timeout`,
  `error`, `skipped_busy`). Chỉ log metadata: request ID, phiên bản prompt/schema/model, nhóm, thời gian chờ/inference, mã
  lỗi. Không log câu, prompt hay completion.
- `primary`: thực thi kế hoạch đã kiểm; fallback như mục 5. Chỉ staging nội bộ.

## 9. Bộ chấm offline (bộ phát triển, không phải bộ khóa phát hành)

`apps/api/eval/chat-planner/dev-set.json`: khoảng 60 câu tổng hợp, nhãn từng vế và kết quả mong đợi **gắn trước khi chạy**,
commit riêng trước lần chạy đầu. Nhóm: có/không dấu, nhiều mã chung kỳ hạn, mỗi mã một kỳ hạn, dự báo dễ nhầm chỉ báo, vế
giải thích ở cuối, tra dữ liệu kèm lời khuyên, thiếu mã, nguồn dữ liệu lỗi. Ca hồi quy đầu tiên là câu FPT T+2 / HPG T+5 /
giải thích.

`run.mjs` chạy baseline và Bonsai trên cùng câu, cùng fixture. Hai lớp báo cáo: **kế hoạch thô** của model (sai ở đâu) và
**response cuối** (fallback/backend gỡ được gì). Chỉ số: đúng đủ cả câu, vế thiếu/thừa, sai intent, sai cặp mã–kỳ hạn, hỏi
lại thừa, chặn nhầm, bỏ sót lời khuyên, timeout, fallback, p50/p95 (cả lượt lỗi). Baseline không phải đáp án.

## 10. Tiêu chí bật `primary` thử nội bộ (chốt trước khi chạy)

Tất cả trên bộ phát triển, rồi trên bộ khóa. **Người giữ bộ khóa: admin** (chủ dự án chỉ định 2026-11-30). Admin tự soạn
và gắn nhãn bộ khóa, giữ ngoài repo, không đưa cho người viết prompt; người viết prompt chỉ nhận bảng điểm tổng, không nhận câu
hay nhãn. Bộ khóa dùng đúng định dạng `dev-set.json` để chạy `run.mjs` (≥ 50 câu đối chiếu DB, 20 câu bẫy, 100 câu lời khuyên).
1. Tỷ lệ đúng đủ cả câu của Bonsai (response cuối) **cao hơn** baseline.
2. Không nhóm trọng yếu nào kém baseline: ghép mã–kỳ hạn, chặn lời khuyên, không tự thêm mã.
3. 0 lỗi chặn phát hành quan sát được: mã/kỳ hạn sai tới người dùng, lời khuyên lọt, số liệu từ model.
4. p95 thời gian LLM ≤ 6 giây tính cả lượt timeout, ở tải 1 người dùng (tải đồng thời chốt ở Giai đoạn 3).

Lỗi tập trung ở `forecast`/`indicator` → sửa định nghĩa và ví dụ đối chiếu. Vẫn bỏ vế → sửa hợp đồng và ví dụ nhiều ý, chạy
lại. PR này dừng ở báo cáo; không bật `primary` mặc định, không bật cho khách.

## 11. Còn phải làm ngoài code (chủ dự án)

Bật xác thực API của LM Studio và giới hạn mạng (hiện nghe `0.0.0.0:1883`, không khóa); kiểm LM Studio có lưu prompt
(`lms log stream`) trước khi gửi bất kỳ câu thật nào.

## 12. Để người triển khai tự quyết

Tên file trong `apps/api/src/chat/planner/`, câu chữ prompt và ví dụ, định dạng báo cáo, cách cài hàng đợi.
