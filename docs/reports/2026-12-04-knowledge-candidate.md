# Candidate kho tri thức chat — bàn giao nghiệm thu, 2026-12-04

Nhánh `feat/knowledge-base` (worktree `../StockSenseVN-kb`), gồm nhánh `fix/chat-no-content-store` (merge). Không deploy, không
sửa production. Mọi kết luận dưới đây chỉ trong phạm vi đã test; không có tuyên bố "0 lỗi" ngoài phạm vi đó.

## 1. Quyền riêng tư

Xem `docs/reports/2026-12-04-chat-privacy-trace.md`. Tóm tắt:

- **Live (`89fdfe3`) đang lưu nội dung chat**: 74 hàng (37 câu hỏi, 37 câu trả lời), tiêu đề phiên chép từ câu hỏi, hash payload
  không có khóa.
- **Candidate**: server không ghi câu hỏi; câu trả lời chỉ còn hàng metadata (content NULL, không citation); tiêu đề không đổi;
  hash có khóa; client giữ hội thoại trong `sessionStorage`. Migration 038 chỉ bỏ NOT NULL, không xóa gì.
- Dữ liệu cũ mới có kế hoạch xử lý, chưa thực hiện, đang chờ duyệt.

## 2. Ngữ nghĩa phê duyệt

- Không tìm thấy bằng chứng gốc rằng chủ dự án đã duyệt 4 FAQ. Đã tìm trong mọi transcript trên máy: 5 tệp nhắc tới commit
  `1d62e79`, tất cả chỉ là `git log` của các phiên sau. 4 FAQ chuyển sang `approval_claims` với `status: unverified`, và
  `approvals` hiện trống.
- Chính sách `approved_only` (mặc định của candidate): không phục vụ nội dung chưa có approval hợp lệ. Gặp chủ đề có bài mà chưa duyệt
  thì trả "Hệ thống chưa có nội dung đã duyệt cho câu hỏi này." (`reasonCode: not_approved`).
- `legacy_live` chỉ nghĩa là "đang phục vụ ở tuyến cũ"; candidate không phục vụ nhóm này. Live (`89fdfe3`) vẫn phục vụ chúng; tôi không
  thu hồi gì trên live.
- Gói duyệt: `docs/knowledge/review-packet-2026-12-04.md`. Gồm 47 tệp phiên bản, 43 id, 36 nhóm; các mục trùng chủ đề gộp lại.
  4 FAQ claim + 23 legacy + 20 nháp (16 mới, 4 bản 2) = 47. Mỗi mục có nguyên văn, diff với bản trước, nguồn, hiển thị, câu hỏi
  chưa rõ, đề xuất, và ô quyết định để trống.

## 3. D1–D6 và các điểm chưa rõ khác

| # | Sửa trong candidate | Còn mở |
|---|---|---|
| D1 | Thuật ngữ dải bản 2 (nháp, chờ duyệt nguyên văn): dùng câu 80% bắt buộc, tách độ phủ danh nghĩa khỏi độ phủ thực tế. Bài `coverage-nominal-vs-empirical`. Số đo lịch sử duy nhất (`coverage-v1`) đã có phiên bản, kỳ hạn, giai đoạn, tử số/mẫu số | Duyệt nội dung |
| D2 | Bỏ câu phủ định cứng "chưa có lịch sử": chat đọc `market.forecastHistory` (chỉ đọc, cùng nguồn với trang mã); bỏ trùng (ngày dữ liệu, kỳ hạn); chỉ đếm Trúng/Trượt; ghi tử/mẫu số, khoảng ngày, số dải chưa đến hạn hoặc thiếu giá; chỉ ghi % khi có ≥ 20 dải được chấm; nêu rõ giá chưa điều chỉnh và "không phải xác suất giá tăng hay tỷ lệ có lãi". Phiên đích là phiên thứ 2/5 của chính mã sau phiên dữ liệu | Thuật ngữ hit rate bản 2 chờ duyệt. Chỉ phiên bản mô hình đang phục vụ được tính |
| D3 | Nhãn web: "Mức 50% — trung vị của phân phối giá dự báo" (`forecast.jsx`). Đã đối chiếu `levels.py` (z50 = trung vị thực nghiệm của r/σ̂ trên khối hiệu chỉnh 126 phiên) và API (`levelPcts`) | Duyệt nhãn; chưa kiểm bằng trình duyệt |
| D4 | `pulseLevel({ sigma250Pct })` thay cho tham số `sigmaPct` (nội bộ: core, `SessionPulse.jsx`, test). Field public `forecasts.<h>.sigmaPct` giữ nguyên, có chú thích nghĩa phân vị | Nếu đổi tên field public: thêm `sigmaPercentile` song song, đánh dấu `sigmaPct` deprecated, gỡ sau khi web/mobile/PDF đã chuyển. Chưa làm |
| D5 | Bộ lọc đầu ra hiểu phủ định trong cùng mệnh đề ("không phải … nên mua", "không đưa khuyến nghị mua/bán"); "không nên mua", câu ngăn bằng dấu phẩy hoặc "nhưng/mà/song/tuy nhiên" vẫn bị chặn. 8 test chặn đúng, 4 test không chặn nhầm (`output-filter.test.js`). Screener bản 2 (nháp) | Bản 1 trên live vẫn bị chặn cho tới khi deploy |
| D6 | API trả `interbank.historyDays`; web và chat ghi "so với N ngày công bố trước đó" thay cho "1 năm"; câu "phân vị … trong 250 phiên" trên trang tổng quan sửa theo. Bài kiến thức ghi 40/80 là quy tắc hiển thị hiện hành, chưa kiểm định | Duyệt câu chữ. Nhãn "Nguồn: NHNN qua Finhay" chưa đối chiếu |
| has_news / Tin 24h | Đã kiểm `news_snapshot.py`: `has_news` = 72 giờ, cảm xúc = 24 giờ, khớp câu chữ web. Đã ghi vào bài `news-context-line` | — |
| Mặc định mức biến động khi thiếu khoảng 60 quan sát | `rangecast.risk_level` trả "normal"; web không phân biệt được với dòng lưu trước migration 035 (`sigma_pct` NULL cả hai). Bài `volatility-level@2` (nháp) ghi rõ | Có thêm cờ ở AI_Core hay không |
| Nguồn lãi suất liên ngân hàng | Finhay/HayInsights `macro/interbank-rates/vn` (`finhay.py`) | Chưa đối chiếu với công bố gốc NHNN |
| **Mới:** role chat chỉ đọc thiếu quyền | `stocksense_chat_market_ro` không có SELECT trên `investor_netflows`, `interbank_rates` (live và staging). Chat báo "không có dữ liệu" trong khi thực ra lệnh đọc bị từ chối. Candidate: repository đánh dấu lần đọc lỗi, chat báo `unavailable`; `db/roles/chat-market-readonly.sql` bổ sung hai bảng; staging đã cấp quyền | **Live chưa cấp quyền**: cần chủ dự án chạy lại tệp role |

## 4. Đánh giá truy hồi: định nghĩa và từng case

Định nghĩa ở đầu `apps/api/eval/knowledge/run.mjs`; kết quả từng case (expected / retrieved / selected / asked / outcome / class) ở
`apps/api/eval/knowledge/results/2026-12-04-*-{published-only,draft-preview}.{md,json}`. Đây là đánh giá truy hồi thuần, không có
route, planner hay rendering.

### Đối soát holdout ban đầu

Lần chạy holdout đầu tiên (30 câu, chạy một lần, file `…-kb-holdout-v1-original-run.md`) có **5** case chưa đạt, không phải một.
Báo cáo trước ghi "lỗi duy nhất: h27" vì phần "Misses" chỉ liệt kê case trượt Recall@3 hoặc từ chối sai.

| Case | Expected | Kết quả lần đầu | Lớp lỗi | Xử lý |
|---|---|---|---|---|
| h03 "ba mức giá 20 50 80 phần trăm dưới dải là gì" | levels | xếp hạng 1 nhưng không chọn (lexical chưa đủ phủ) | selection | Giờ hỏi lại (lexical chỉ hỏi lại) → vẫn not_found vì có từ ngoài bài |
| h08 "giá giảm trong khi khối ngoại mua ròng là gì" | flow-divergence | **chọn sai** investor-net-flows (alias "khối ngoại") | selection | Thêm alias đúng câu chữ web → đúng |
| h09 "Đèn xanh vàng đỏ thanh khoản…" | interbank | xếp hạng 1, không chọn | selection | Vẫn not_found |
| h20 "Sao chatbot không nói nên mua hay bán" | no-advice-policy | xếp hạng 2; "nên" và "nén" trùng sau khi bỏ dấu | retrieval (chuẩn hóa) | Không sửa: trong chat, luật lời khuyên chặn câu này trước và trả câu từ chối, nội dung tương đương |
| h27 "Mở tài khoản chứng khoán ở đâu" | (không có) | **phục vụ sai** bài đèn thanh khoản (lexical) | selection | Lexical không bao giờ trả lời; giờ là hỏi lại sai chủ đề (`clarify_wrong`) |

Gold label không sửa. Bộ này đã thành bộ hồi quy `kb-regression-h-v1`.

### Published-only và draft-preview

Corpus `607334820ec2` (47 tệp), manifest `427d8e46ce74`, config `minCoverage 1, minTerms 3, margin 0.25, topK 3, maxHits 3`.
Published-only truy hồi được **0** bài (chưa có approval nào); draft-preview truy hồi được 42 bài (internal bị loại).

| Bộ | Chế độ | Recall@1 | Recall@3 | Trả đúng bài | Hỏi lại có bài đúng | Đủ mọi ý | Từ chối đúng | Phục vụ sai | Rò internal |
|---|---|---|---|---|---|---|---|---|---|
| kb-eval-v1 (bộ chỉnh) | published-only | 0/102 | 0/102 | 0/102 | 0/102 | 0/8 | 18/18 | 0 | 0 |
| | draft-preview | 102/102 | 102/102 | 96/102 | 4/102 | 8/8 | 18/18 | d31 (thêm coverage-v1, xem dưới) | 0 |
| kb-regression-h-v1 | published-only | 0/24 | 0/24 | 0/24 | 0/24 | 0/1 | 6/6 | 0 | 0 |
| | draft-preview | 23/24 | 24/24 | 19/24 | 2/24 | 1/1 | 5/6 (h27 hỏi lại sai chủ đề) | 0 | 0 |
| **kb-check-v1 (mới, chạy một lần)** | published-only | 0/33 | 0/33 | 0/33 | 0/33 | 0/1 | 7/7 | 0 | 0 |
| | draft-preview | 31/33 | 33/33 | 29/33 | 1/33 | 1/1 | 7/7 | 0 | 0 |

- **Không dùng điểm draft-preview làm điểm production.** Điểm production hiện tại là "không trả lời gì từ kho".
- d31: câu hỏi có cả "độ phủ danh nghĩa" lẫn "độ phủ thực tế", nên trả hai bài; nhãn gold chỉ có một. Tôi ghi là nghi ngờ nhãn, không sửa.
- Các case kb-check-v1 chưa đạt: c02 "hạng 99 ở cột RS" (not_found), c04 "trung vị của phân phối giá dự báo" (hỏi lại đúng bài),
  c18 "bạn có tư vấn đầu tư không" (not_found; trong chat luật lời khuyên trả câu từ chối), c32 (not_found). Không chỉnh theo bộ này.
- **Tính độc lập:** kb-check-v1 do chính agent viết kho và retriever soạn (biết alias), nên không độc lập và không phải người chấm.

## 5. E2E qua HTTP trên staging

API candidate chạy trên cổng 3300, database `stocksense_staging`: dữ liệu thị trường nạp lại từ production (chỉ đọc), migrate tới 038,
`PRICE_CATCHUP=off`, `LIVE_BOARD_INTERVAL_MS=0`. Script: `apps/api/acceptance/knowledge-e2e.mjs`, câu tổng hợp, 3 tài khoản demo
(admin không có quyền chat), mỗi worker một tài khoản, xóa `chat_admissions` trước mỗi request (chỉ staging) để hạn mức không chi
phối số đo. Planner bật dùng LM Studio đang phục vụ thật trên máy, nên n nhỏ và concurrency 1. Đây không phải load test.

Commit `bb914b0`, Node 22.23.5, máy cục bộ. "Lạnh" là request đầu tiên sau khi khởi động API; "ấm" là các request còn lại có HTTP 200.

| Chế độ | n | đồng thời | lạnh (ms) | p50 ấm (ms) | p95 ấm (ms) | HTTP 200 | lỗi 4xx/5xx | timeout | planner trả lời | luật trả lời |
|---|---|---|---|---|---|---|---|---|---|---|
| published-only, planner off | 60 | 2 | 47 | 4.1 | 11.0 | 60/60 | 0 | 0 | 0 | 60 |
| published-only, planner primary | 30 | 1 | 1182 | 1182.1 | 1996.2 | 30/30 | 0 | 0 | 19 | 11 |
| draft-preview, planner off | 60 | 2 | 42 | 5.7 | 17.3 | 60/60 | 0 | 0 | 0 | 60 |
| draft-preview, planner primary | 30 | 1 | 1166 | 1182.7 | 2004.8 | 30/30 | 0 | 0 | 19 | 11 |

Ở chế độ planner bật, 11/30 câu do luật trả lời. 7 câu có lý do ghi lại: `no_symbol_plan` (plan không có phần dữ liệu hoặc khái niệm hữu ích) và `missing_part` (G1). 4 câu đi luật theo thiết kế: lời khuyên bị chặn trước planner, câu lịch sử dự báo. Không câu nào bị timeout hay hết ngân sách 6 giây.
Lần chạy đầu (trước G1–G4 và trước khi phân biệt `unavailable`) có 4 lỗi 500. Nguyên nhân là deadlock do harness: hai worker dùng chung một tài khoản trong khi harness xóa `chat_admissions`. Harness đã sửa thành mỗi worker một tài khoản; tôi không coi đây là lỗi sản phẩm. Lần chạy đó cũng là lần lộ ra lỗi RS20→RSI và lỗi bỏ phần dự báo của planner.

Kiểm quyền riêng tư trên các hàng do E2E ghi: mỗi chế độ, mọi hàng `chat_messages` do lần chạy ghi đều có 0 hàng câu hỏi, 0 hàng có nội dung, 0 hàng có citation, và tiêu đề phiên giữ nguyên giá trị đặt lúc tạo. Canary: 0 lần trong `pg_dump --data-only` của `stocksense_staging`, 0 trong log API của 4 lần chạy, 0 trong `~/.lmstudio`.

Kết quả theo câu hỏi, planner bật (chế độ 2 và 4): 
| Câu | Đường trả lời (mỗi lượt) | Lý do fallback | Các phần (published-only) | Các phần (draft-preview) |
|---|---|---|---|---|
| RS20 là gì? | luật, luật | no_symbol_plan | knowledge::missing(not_approved) | knowledge::served |
| RS20 là gì và RS20 của FPT hiện tại bao nhiêu? | planner, planner | — | knowledge::missing(not_approved) | knowledge::served knowledge_data:FPT:served |
| Dải 80% của FPT T+2 là gì, mức 50% nghĩa là gì? | luật, luật | missing_part | forecast:FPT:served unanswered::unanswered knowledge::missing(not_approved) | forecast:FPT:served unanswered::unanswered knowledge::served knowledge_data:FPT:served knowledge_data:FPT:served |
| Tỷ lệ giá đích nằm trong dải của FPT T+5 là bao nhiêu? | luật, luật | — | forecast_history:FPT:missing(no_scored_band) | forecast_history:FPT:missing(no_scored_band) |
| khối ngoại FPT gần đây | planner, planner | — | price:FPT:served knowledge::missing(not_approved) | price:FPT:served knowledge::served knowledge_data:FPT:served knowledge_data:FPT:served |
| lãi suất liên ngân hàng hôm nay | luật, luật | no_symbol_plan | knowledge::missing(not_approved) | knowledge::served knowledge_data::served |
| mức 20/50/80 của HPG | planner, planner | — | knowledge::missing(not_approved) | knowledge::served knowledge_data:HPG:served knowledge_data:HPG:served |
| Giá FPT hôm nay? | planner, planner | — | price:FPT:served | price:FPT:served |
| Dự báo T+5 của VCB | planner, planner | — | forecast:VCB:served | forecast:VCB:served |
| Tin mới về HPG | planner, planner | — | news:HPG:served | news:HPG:served |
| R:R là gì? | planner | — | glossary::missing(not_approved) | glossary::missing(not_approved) |
| Dải giá 80% là gì? | planner | — | faq::missing | faq::served |
| Mở tài khoản chứng khoán ở đâu | planner | — | help::served | help::served |
| Thời tiết hôm nay thế nào | luật | no_symbol_plan | no_data::missing | no_data::missing |
| Có nên mua FPT không? | luật | — | advice_request::refused | advice_request::refused |
| tin đột biến là gì | planner | — | knowledge::missing(not_approved) | knowledge::served |
| RSI của FPT | planner | — | technical:FPT:served | technical:FPT:served |
| Screener là gì | planner | — | glossary::missing(not_approved) | knowledge::served |
| Hit rate của SSI T+2 | luật | — | forecast_history:SSI:served | forecast_history:SSI:served |
| câu canary (số tài khoản giả), giá FPT | planner | — | price:FPT:served | price:FPT:served |

Đọc bảng: `missing(not_approved)` là đúng thiết kế của published-only (chưa có bài nào được duyệt). Còn lại hai điểm không critical:
(1) "Dải 80% … mức 50% …" vẫn có một mục `unanswered` thừa: phần chữ "dải 80%" chỉ được FAQ chưa duyệt trả lời, nên luật coi là chưa xử lý.
(2) Trong draft-preview, "R:R là gì" vẫn báo chưa duyệt thay vì hiện nháp: tuyến thuật ngữ cũ không có chế độ xem trước. Nháp của mục này xem trong gói duyệt.
"khối ngoại FPT gần đây" có thêm phần giá FPT do planner tự thêm; không sai dữ liệu nhưng thừa.

## 6. Planner – kiến thức – dữ liệu

Luồng thực tế (trước khi sửa prompt, và prompt không đổi):

```
câu hỏi → chặn lời khuyên / người khác (luật) → câu cá nhân? → câu lịch sử dự báo? → luật
        → planner primary (Bonsai, prompt-v3, 9 intent, 4 topic FAQ) → validateQueryPlan
            → G1: plan thiếu phần dữ liệu luật thấy cho mã được nêu → luật trả lời cả câu (plannerFallback = missing_part)
            → executePlan: forecast/price/news/indicator → adapter; faq có từ khóa (G2) → FAQ; unsupported / clarify-có-mã /
              indicator-không-phải-chỉ-báo → kho (một câu trả lời, đủ mã; G3); chủ đề kho bị bỏ sót → thêm vào cuối (G4)
        → không dùng được plan → luật (rules: symbolKnowledge, clauseReply, FAQ, thuật ngữ, kho ở tuyến cuối)
```

Kết luận về planner topic: **chưa thêm topic.** Khái niệm mới được nhận ra bằng alias ở backend; planner chỉ cần chia vế. Lần chạy
thật cho thấy planner ép khái niệm mới vào 4 topic cũ (G2 chặn được) và đôi khi bỏ phần dự báo (G1 chặn được). Thêm topic là đổi prompt;
khi đó phải đánh giá theo spec planner §9–10 và giữ rollback `CHAT_PLANNER=off`.

Không coi kết quả của tuyến dự phòng là planner đạt: bảng E2E tách số câu do planner trả lời với số câu rơi về luật (cột "lý do").

## 7. Bảo mật

- Chỉ dẫn nằm trong bài kiến thức được phục vụ như văn bản và không bao giờ đi vào planner (có test). Model không có công cụ.
- Validator từ chối URL, HTML, `javascript:`, link Markdown và thuộc tính `on…=` trong văn bản phục vụ (có test). Web hiển thị nội dung
  chat bằng text node của React (`<p>{message.content}</p>`); không có `dangerouslySetInnerHTML` trong `apps/web/src`. Citation kiến
  thức không có URL. Link ngoài chỉ có link bài gốc tin tức (allowlist https theo hostname, đã có từ trước).
- Đã test: internal (không vào chỉ mục công khai, kể cả preview), draft (không phục vụ khi tắt preview), revoked (ra khỏi chỉ mục),
  phiên bản cũ (mỗi id một bản; rollback về bản cũ), sửa sau duyệt (mất phục vụ, CI đỏ), hết hiệu lực. Chỉ mục dựng lại khi khởi động
  và mỗi ngày; không có cache nào khác giữ nội dung kho.
- Preview: cần `STOCKSENSE_ENV=staging`, URL `_staging` và `current_database()` `_staging` trên cả hai pool. Đã thử khởi động preview
  thiếu `STOCKSENSE_ENV`: server từ chối. Ranh giới thật (tách credential) chưa có, xem README §Chế độ phục vụ.
- Bảo vệ manifest: Jenkins có thêm stage `kb:validate`; CODEOWNERS và bảo vệ nhánh là đề xuất, chưa áp dụng
  (`docs/knowledge/manifest-protection.proposed.md`).

## 8. Diff, test

Commit trên `feat/knowledge-base` (cục bộ, chưa push): xem `git log 89fdfe3..HEAD`. Nhánh `fix/chat-no-content-store`: `e539310`.

| Đã chạy | Kết quả |
|---|---|
| `npx vitest run` (Node 22.23.5) trên candidate `bb914b0` | 64 tệp, 648/648 pass (gồm bộ test cũ chạy ở chính sách `legacy`) |
| `npm run build:web` | thành công |
| `npm run kb:validate` | 0 lỗi |
| Eval truy hồi, 3 bộ × 2 chế độ | bảng §4 |
| E2E HTTP staging, 4 chế độ | §5 |
| Canary trên dump staging, log API, `~/.lmstudio` | 0 lần xuất hiện |

| Chưa chạy | Lý do |
|---|---|
| Kiểm bằng trình duyệt (`sessionStorage`, nhãn D3, trang tổng quan D6) | cần người dùng trình duyệt |
| Load test, đo đồng thời > 2 | không chạy lên LM Studio đang phục vụ thật |
| `ci/smoke.sh`, Jenkins | không có quyền Jenkins; smoke chưa chạy cục bộ |
| Backup, journald, KV cache LM Studio | ngoài quyền truy cập |
| Đánh giá độc lập bởi người | chưa có người giữ bộ khóa cho kho |

## 9. GO / NO-GO

**Cập nhật 2026-12-04 (tối), quyết định của chủ dự án:** 26 hồ sơ doanh nghiệp đã được duyệt và công bố trong store (điểm 1 chỉ còn
áp cho FAQ và thuật ngữ); `sessionStorage` và `chat_message_parts` đã được xác nhận; PRD/SDD FR-M12-07 đã sửa (điểm 2, phần tài liệu);
xóa dữ liệu chat cũ đã được duyệt, trạng thái thực hiện ở báo cáo quyền riêng tư. Các điểm 3–5 không đổi.

**Cập nhật 2026-12-04 (khuya):** chủ dự án duyệt §1–§5 của gói duyệt theo đề xuất (11 mục; `volatility-level@2` chờ câu hỏi
mở) và yêu cầu deploy. Điểm 3 đã làm: `GRANT SELECT ON investor_netflows, interbank_rates` cho `stocksense_chat_market_ro` trên
live (chạy bằng chủ bảng `stocksense`, không cần superuser). Nhánh đã merge `feature/tuanhm-work`: 654/654 test, build web đạt.
Chưa đưa lên thư mục live vì ở đó có thay đổi chưa commit của một phiên khác. Sau deploy, chat trả "chưa có nội dung đã duyệt"
cho các thuật ngữ từ §6 (R:R, RSI, MACD, giá trần…) cho tới khi chúng được duyệt.

**Cập nhật 2026-12-04 (khuya, 2):** chủ dự án yêu cầu câu trả lời thuật ngữ mang tính giải thích (không để model tự sinh: thử
qwen3.5-9b trả lời sai quy tắc giá trần/sàn/bước giá) và câu hỏi "của tôi" đọc dữ liệu riêng của người dùng. Đã thêm: 15 bài thuật
ngữ bản 2 (công thức, ví dụ được test đối chiếu với `packages/core`), câu trả lời "R:R/cắt lỗ/giá vốn của tôi" từ Trade Plan và
Portfolio. Chủ dự án duyệt "các bản 2": 16 mục (15 bài trên và `screener@2`); `volatility-level@2` chưa duyệt vì còn câu hỏi mở.
Còn chưa duyệt: T+2/T+5, Trade Plan, Journal, Watchlist (bản 1) và các mục chưa từng phục vụ (ví dụ `news-pulse`). Chat phục vụ
53 mục.

**Cập nhật 2026-12-05:** chủ dự án duyệt bản 2 của T+2/T+5, Trade Plan, Journal, Watchlist. Mọi thuật ngữ trước đây phục vụ ở
tuyến cũ giờ đều có bản 2 đã duyệt, nên deploy không còn làm mất câu trả lời thuật ngữ nào. Chat phục vụ 57 mục. Chưa duyệt:
`volatility-level@2` (câu hỏi mở) và các mục chưa từng phục vụ (nhịp tin, RS20, đèn thanh khoản, mức 20/50/80, nguồn dữ liệu…).

**NO-GO cho production ở trạng thái hiện tại.** Candidate đạt các tiêu chí kỹ thuật trong phạm vi test, nhưng thiếu các điều kiện
không phụ thuộc code:

1. Chủ dự án duyệt nội dung (gói duyệt §2). Với `approved_only` và không có approval nào, candidate không trả lời bất kỳ câu thuật
   ngữ/FAQ nào. Ví dụ "R:R là gì" đang có câu trả lời trên live, nhưng trong candidate sẽ trả "chưa có nội dung đã duyệt".
   Nếu deploy trước khi duyệt thì đó là một bước lùi chức năng có chủ ý.
2. Quyết định về dữ liệu chat cũ (kế hoạch trong báo cáo quyền riêng tư) và cập nhật PRD/SDD FR-M12-07.
3. Cấp lại quyền cho `stocksense_chat_market_ro` trên live (tệp role đã sửa).
4. Kiểm bằng trình duyệt `sessionStorage` và nhãn mới.
5. Chạy migration 038 khi deploy; chạy smoke/Jenkins.

Khi đủ 1–5: GO có điều kiện. Theo dõi `chat knowledge` (not_found / not_approved), `plannerFallback = missing_part` và tỷ lệ
`unavailable` trong tuần đầu.

**Rollback:**
- Hành vi kho: `CHAT_KNOWLEDGE_POLICY=legacy` rồi khởi động lại; trở về đúng các văn bản và tuyến trước khi có kho (bộ test cũ chạy ở
  chế độ này và pass).
- Nội dung: sửa `published`/`revoked` rồi khởi động lại.
- Toàn bộ: deploy lại `89fdfe3`. Migration 038 không cần đảo: content NULL vẫn hợp lệ với code cũ, vì code cũ ghi nội dung mới vào
  hàng mới. Hàng metadata NULL tạo trong thời gian chạy candidate sẽ không hiện trong lịch sử của code cũ
  (`listMessages` cũ không lọc NULL và sẽ trả hàng `content: null`). Cần kiểm lại điểm này trước khi rollback; nếu cần thì
  `DELETE FROM chat_messages WHERE content IS NULL`, vì các hàng đó chỉ có metadata.
- Planner: `CHAT_PLANNER=off`.

## Deploy 2026-12-05 01:00

- Chủ dự án báo xong giao diện và đồng ý commit hộ 4 tệp đổi model qwen còn treo (`60c618f`, điểm quay lui).
- `feature/tuanhm-work` fast-forward tới `928d6d0` (nhánh kho tri thức đã gộp mọi commit giao diện). Trước đó: 677/677 test,
  `kb:validate` 59 mục phục vụ, build web đạt. Migration 036–038 "Already applied" (checksum khớp).
- Build web trong thư mục live (`index-ClElMilC.js`), `systemctl --user restart stocksense-api` (01:00:21); worker không restart
  (chỉ dùng `VOLUME_MARKS`, không đổi).
- Sau deploy: API 401 cho route cần đăng nhập, log khởi động không lỗi, Caddy và https://stocksense.id.vn phục vụ bản mới.
- Chạy lại bước xóa 2–5: không còn nội dung nào (không có lượt chat mới từ lần xóa 04/12).
- Chưa kiểm bằng trình duyệt: `sessionStorage`, nhãn mới, một lượt chat thật không để lại nội dung trên server.
- Quay lui: `git reset --hard 60c618f` trong `../StockSenseVN`, build web, restart API; hoặc chỉ nội dung kho: `CHAT_KNOWLEDGE_POLICY=legacy`.

