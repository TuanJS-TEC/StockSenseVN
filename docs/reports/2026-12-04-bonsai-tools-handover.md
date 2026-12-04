# Bonsai beta: contract AI_Core ↔ StockSenseVN, năm đường trả lời, writer có bằng chứng — bàn giao (2026-12-04)

Chỉ staging. Không deploy, restart, merge, push; không đổi `.env` live; không xuất bản nội dung. Admin không thuộc beta
(chủ dự án, 2026-12-04).

## 1. Diff theo repo, contract, thứ tự phát hành

| Repo | Nhánh / worktree | Commit | Nội dung |
|---|---|---|---|
| StockSenseVN | `feature/chat-evidence` / `../StockSenseVN-evidence` | `e4e70e9` | contract `contracts/forecast-ranges/v1` (schema, 4 fixtures, SHA256SUMS), `market/forecast-contract.js`, kiểm ở `forecastOf` (web + chat) |
| | | `6588ded`, `8d7b566`, `a79bec1` | tool news/gold/portfolio, kho hash-pinned, cờ từng nhóm tool, writer chỉ cho phần không cá nhân |
| | | `8f70b21` | script nghiệm thu staging, gói duyệt kho |
| AI_Core | `forecast-contract-v1` / `../AI_Core-forecast-contract` | `e7436cc` | producer test trên bản sao byte-identical của fixtures (chỉ thêm test, không đổi runtime) |

Contract `forecast-ranges/1` (chi tiết: `contracts/forecast-ranges/v1/schema.json`):
- Bắt buộc: `symbol`, `horizon` t2/t5, `low_pct`/`high_pct` (phân số của giá đóng cửa phiên dữ liệu, |x| ≤ 0,5, low < high),
  `coverage` = 0,8 danh nghĩa cho [Q10, Q90], `risk_level` low/normal/high. Batch: `data_date`, `model_version`, `state`.
- Tùy chọn: `level_pcts` = Q20/Q50/Q80 (Q50 là trung vị dự báo; [Q20, Q80] không phải dải 80%), `sigma_pct` = **phân vị
  0–100** (không phải sigma %), `has_news` (72 h), `sentiment_24h` (24 h), `news_status`.
- Nhận: dòng sai trường bắt buộc/ý nghĩa → không hiển thị dự báo đó (mã/kỳ hạn đó), tool khác vẫn chạy; trường tùy chọn sai →
  bỏ trường; trường lạ → bỏ qua. Độ phủ thực nghiệm không nằm trong dòng (StockSenseVN band history, AI_Core range_guard).
- Phiên bản: `forecast-ranges/1` độc lập với `model_version` và với `prompt-v3k3`/`writer-v3` của Bonsai. Thêm trường tùy chọn
  = giữ version; đổi nghĩa/đơn vị/trường bắt buộc = `forecast-ranges/2` + adapter phía nhận phát hành **trước** producer.
- Web không nhận diện model bằng tên/commit. Ghi chú: web vẫn chọn batch theo `FORECAST_MODEL_VERSION` (cấu hình, không viết cứng).
- Kiểm trên live (chỉ đọc, 2026-12-04): 500/500 dòng `forecast_ranges` qua kiểm mới; không dòng nào bị bỏ trường.

Thứ tự phát hành: (1) AI_Core merge nhánh test (không đổi hành vi) bất kỳ lúc nào; (2) StockSenseVN deploy theo §4 khi được duyệt.

## 2. Nghiệm thu theo câu (HTTP staging; lệnh: `acceptance.mjs`)

Lượt chạy, cùng 6 câu + kiểm phụ, 1 người dùng, tuần tự, model đã nạp:

| Lượt | Nguồn thị trường | Kho | Writer | Request | p50 / p95 / max (ms) | Lỗi HTTP | Fallback | Kiểm |
|---|---|---|---|---|---|---|---|---|
| A | staging DB | published-only | bật | 18 | 1280 / 5503 / 5503 | 0 | 0 | 11/11 |
| B | staging DB | draft-preview | bật | 6 | 1279 / 5516 / 5516 | 0 | 0 | 11/11 |
| C | **live DB, role chỉ đọc** | published-only | bật | 6 | 1274 / 5487 / 5487 | 0 | 0 | 11/11 |

Writer (lượt A): dùng 3, mẫu 16, hết giờ 1. Writer không chạy khi câu có số danh mục (không gửi cho LM Studio) hoặc chỉ có phần chữ.

| # | Câu | Tool | Nguồn | Kết quả | Blocker |
|---|---|---|---|---|---|
| 1 | Hôm nay có tin tức gì mới về HPG không? | news.search | nlp_news (C: live) | "Không thấy tin về HPG hôm nay (4/12/2026, giờ VN) trong nguồn đã kiểm tra… tin gần nhất 11:34 03/12/2026". Phân biệt được "không truy cập được" (test) và "nguồn xử lý bài cũ > 24 h" (test) | Tin mới nhất trong nlp_news (live) là 03/12 11:55: cần kiểm luồng tin AI_Core |
| 2 | Danh mục của tôi hôm nay lãi lỗ ra sao? | portfolio.daily_summary | Portfolio staging (tổng hợp) | Khớp trang Portfolio (giá trị 23.190.000 đ, lãi/lỗ tạm tính −14.010.000 đ, đã thực hiện +450.000 đ), mốc phiên 3/12/2026; **lãi/lỗ trong ngày: nói chưa có phép tính đã duyệt**; retail chỉ thấy danh mục của mình | Công thức lãi/lỗ trong ngày cần chủ dự án duyệt |
| 3 | ROE là gì? | knowledge.search | kb.json | published-only: "đang chờ duyệt"; preview: định nghĩa + ví dụ ghi "minh họa (số giả định)", nhãn BẢN NHÁP | Duyệt `term-roe@1` + nguồn chính thức |
| 4 | Giá vàng hôm nay ra sao? | market.quotes | **fixture staging** | Hai loại có nhãn, mua/bán, VND/lượng, giờ cập nhật, ghi "DỮ LIỆU MẪU… không phải giá thật"; không provider → nói rõ, không số | Chưa có nguồn giá vàng được phép |
| 5 | Dải 80% và mức 50% khác nhau thế nào? | knowledge.search | kb.json `doc-band-levels` | published-only: chờ duyệt; preview: phân biệt Q10–Q90 (80% danh nghĩa) với Q20/Q50/Q80, Q50 = trung vị dự báo | Duyệt `doc-band-levels@1` |
| 6 | Hôm nay HPG có tin gì mới, và danh mục của tôi lãi lỗ thế nào? | news + portfolio | như 1, 2 | Hai vế, mỗi vế có kết quả; một tool lỗi không làm mất vế kia (test) | như 1, 2 |

Kiểm khác (HTTP): chưa đăng nhập → 401; dự báo chat = trang mã (cùng batch, cùng %); payload sai contract trên staging
(`coverage` 0,6 cho FPT T+2, đã hoàn lại) → web và chat không hiện FPT T+2, T+5 và tool khác vẫn trả; 0 dòng ghi vào bảng chat.

Lỗi/timeout và không lưu nội dung (mã đánh dấu trong câu hỏi): bình thường, LM Studio tắt (fallback `network`), model trả
không phải JSON (`schema`), LM giả lập chậm 8 s (`timeout`): HTTP 200 cả 4; mã đánh dấu 0 lần trong log API, `~/.lmstudio`,
log Postgres, log stub, bảng chat. Caddy không bật access log; repo không có APM/analytics phía server.

## 3. Gói nội dung chờ duyệt (tách khỏi duyệt deploy)

`docs/reports/2026-12-04-kb-review-package.md`: 14 mục `id@version` + sha256. **Không mục nào đang được phục vụ**: kho chỉ phục
vụ mục `approved` có `approvedHash` trùng hash hiện tại; sửa chữ sau duyệt tự gỡ. `term-coverage` hạ về nháp (trạng thái
"duyệt" trước đó là do agent ghi). FAQ đã duyệt trong `faq.js` (band-80, …) vẫn phục vụ như trước.

## 4. Cấu hình staging, checklist phát hành, rollback (đã chạy trên staging)

Staging: `start-staging.sh` (worktree, cổng 3001, `stocksense_staging`), `CHAT_PLANNER=primary CHAT_EVIDENCE=beta CHAT_WRITER=primary
CHAT_GOLD_SOURCE=fixture`, allowlist analyst/retail/trader tổng hợp, `CHAT_EVIDENCE_BETA_UNTIL` ≤ 24 h.

Checklist khi được duyệt: (1) chủ dự án xác nhận văn bản phạm vi dữ liệu (§6.2); (2) `git merge --ff-only feature/chat-evidence`
trong cây live (đang `89fdfe3`, sạch); (3) `.env` live: `CHAT_EVIDENCE=beta`, `CHAT_EVIDENCE_BETA_USERS=06d6c01c-2766-404e-88cc-39677d1dac75,1e96b0ed-4dba-40b2-b206-affbf5651443,18a1e618-1588-4b7a-be1f-f99781917683`
(analyst, retail, trader), `CHAT_EVIDENCE_BETA_UNTIL=<+24 h>`, `CHAT_WRITER=primary` + `CHAT_WRITER_LIVE=1` (hoặc `off`),
**không** đặt `CHAT_GOLD_SOURCE` (fixture bị từ chối ngoài staging), `CHAT_TOOLS_OFF=gold`; (4) `npm run build:web`;
(5) `systemctl --user restart stocksense-api`; (6) `GET /api/v1/chat/beta` = true cho 3 tài khoản; theo dõi dòng log `chat beta`.

Rollback (đã diễn tập trên staging):
- Mức 1, giữ tuyến không lưu: `CHAT_WRITER=off` (restart 1,4 s, writer không được gọi) và/hoặc `CHAT_TOOLS_OFF=news,gold,portfolio,…`
  (vế đó báo "đang tắt", vế khác vẫn trả).
- Mức 2: `CHAT_EVIDENCE=off` → POST beta 403. Khi đó trang Chat của 3 tài khoản quay về chat hiện hành của production, **là
  tuyến có lưu nội dung** (TTL 90 ngày, như mọi người dùng hôm nay). Nếu không muốn điều này, dùng mức 1 hoặc ẩn trang Chat
  cho 3 tài khoản (chưa có cơ chế; cần một PR nhỏ).
- Tự hết hạn tại `UNTIL` (403, không cần restart).

## 5. Trạng thái theo tính năng

| Tính năng | Trạng thái | Còn thiếu |
|---|---|---|
| Contract forecast-ranges/1 + forecast.read | READY_FOR_RELEASE_APPROVAL | duyệt deploy; merge nhánh test AI_Core |
| portfolio.daily_summary (lãi/lỗ tích lũy, mốc phiên) | READY_FOR_RELEASE_APPROVAL | xác nhận §6.2 (câu hỏi về danh mục nay cũng tới planner) |
| portfolio — lãi/lỗ trong ngày | NO-GO | công thức được duyệt (giá hai phiên, giao dịch/dòng tiền trong ngày) |
| news.search | READY_FOR_RELEASE_APPROVAL | luồng nlp_news live dừng từ 03/12 11:55 (tool nói đúng nhưng ít giá trị tới khi sửa) |
| knowledge.search | NO-GO | duyệt gói §3 (chưa mục nào xuất bản) |
| market.quotes (vàng) | NO-GO | nguồn giá vàng được phép + adapter thật |
| Writer có bằng chứng (dưới cờ) | READY_FOR_RELEASE_APPROVAL | không nhận số danh mục; p95 ~5,5 s; có lượt hết giờ |
| Không lưu nội dung server (tuyến beta) | Đạt (staging) | — |

## 6. Quyết định cần chủ dự án (một lần)

1. Duyệt nội dung kho (§3) — chọn mục và nguồn chính thức cho các thuật ngữ chưa có nguồn.
2. Xác nhận văn bản: "Planner (LM Studio `127.0.0.1:1883`, `prism-ml/bonsai-27b`) nhận câu hỏi hiện tại (kể cả câu về danh
   mục) và mã trang; writer nhận dữ kiện thị trường công khai đã kiểm (không số danh mục, không lịch sử, không định danh)."
3. Nguồn giá vàng được phép (hoặc giữ `CHAT_TOOLS_OFF=gold`).
4. Công thức lãi/lỗ trong ngày (hoặc giữ câu "chưa có phép tính đã duyệt").
5. Người trực, người duyệt deploy; chấp nhận rollback mức 2 về chat có lưu hay cần PR ẩn trang.

## 7. Giới hạn và phần chưa xác minh

- Khi LLM lỗi/timeout, câu đi về luật cũ: câu nhiều ý có danh mục chỉ còn vế danh mục (vế tin mất). Tool lỗi thì không mất vế.
- Kiểm nghĩa của writer là heuristic (từ khóa, nhãn trước số); số trong nhãn sản phẩm ≥ 3 chữ số được phép trong chữ.
- Tải đồng thời của tuyến beta mới đo ở đợt trước (2 đồng thời p95 4,0 s; hàng đợi đầy p95 6,06 s); đợt này chỉ tuần tự.
- Hạn mức beta trong bộ nhớ (đặt lại khi restart). Lượt C đọc DB live qua role chỉ đọc; trang mã trong lượt C đọc staging (số trùng).
- Nhãn và nội dung nháp do Claude soạn; không phải nguồn.
