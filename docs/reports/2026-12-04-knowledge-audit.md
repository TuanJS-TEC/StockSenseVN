# Audit kho tri thức cho chat — 2026-12-04

> **Đính chính (cùng ngày, candidate `feat/knowledge-base`):** (1) 4 FAQ không còn được gọi là "published/đã duyệt": không tìm thấy
> bằng chứng gốc, nên chúng là `approval_unverified` và candidate không phục vụ chúng. (2) Holdout lần đầu có **5** case chưa đạt,
> không phải "lỗi duy nhất h27". (3) Mọi số đánh giá ở §6 đo ở chế độ staging cũ, không phải điểm production. Xem
> `docs/reports/2026-12-04-knowledge-candidate.md` §2, §4. Phần còn lại giữ nguyên làm hồ sơ.

Phạm vi: StockSenseVN `89fdfe3` (nhánh `feature/tuanhm-work`), AI_Core `08f7c88`. Việc làm trong worktree `../StockSenseVN-kb`,
nhánh `feat/knowledge-base`; thư mục đang chạy thật không bị đụng tới. Thiết kế và quy trình: `docs/knowledge/README.md`.

## 1. Hiện trạng đã kiểm

| Nhận định đầu vào | Kết quả kiểm |
|---|---|
| GLOSSARY ở `apps/api/src/chat/assistant.js` | Đúng: 23 mục `[keys, text]`, không có phiên bản hay người duyệt |
| FAQ ở `apps/api/src/chat/faq.js`, có version và approvedBy | Đúng: 4 mục; `approvedBy: 'owner'` đặt ở commit `1d62e79` (2026-11-30, commit do agent viết, ghi "owner approves") |
| Tìm từ khóa sau khi bỏ dấu | Đúng (`normalize` có `đ → d`) |
| Bonsai chủ yếu làm CHAT_PLANNER | Đúng, và **đang ở chế độ `primary` với khách thật** (`CHAT_PLANNER_LIVE=1`, ghi chú server.js: mở ngày 2026-12-01) |
| Backend dựng câu trả lời | Đúng: model chỉ trả QueryPlan; nội dung do handler dựng |
| Spec loại embeddings/pgvector | Đúng (spec 2026-11-28 §2, bản sửa 2026-11-30 §1) |
| Nội dung phải được chủ dự án duyệt | Đúng với FAQ; GLOSSARY chạy thật mà không có bản ghi duyệt |
| Không lưu lịch sử chat phía server | **Không đúng với hiện trạng**: `chat_messages` lưu nội dung câu hỏi và câu trả lời (TTL 90 ngày, spec §10.5), `chat_message_parts` lưu metadata. Kho tri thức không thêm nơi lưu nào |

API đang chạy bằng `node src/server.js` từ thư mục làm việc, không có `--watch`: sửa file không đổi bản đang chạy, nhưng lần
khởi động lại kế tiếp sẽ nạp mọi thay đổi trong thư mục đó.

## 2. Bản đồ phủ tri thức

Trạng thái: **published** = đang phục vụ, đã duyệt; **legacy_live** = đang phục vụ ở tuyến cũ, chưa có bản ghi duyệt;
**draft** = nháp, không phục vụ.

| Tính năng | Trường UI/API | Nơi tính | Concept ID | Trạng thái | Chưa rõ |
|---|---|---|---|---|---|
| Dải giá 80% | `forecasts.<h>.range.{lowPct,highPct,coverage}` | AI_Core `rangecast.py#Q=(0.10,0.90),band`; `stocksense.py#COVERAGE=0.8` | `band-80` | published v1 | — |
| Dải + mức (thuật ngữ) | như trên | như trên | `band-and-level-glossary` | legacy_live v1; draft v2 | v1 ghi "khoảng 8 trên 10 lần" (D1) |
| Mức biến động | `forecasts.<h>.riskLevel` | `rangecast.py#sigma_percentile,risk_level` (cắt 30/70, cửa sổ 250, tối thiểu 60) | `volatility-level` | published v1 | v1 không nói "dưới 60 giá trị thì xếp bình thường" |
| Độ phủ v1 | — | spec 2026-11-30 §4 | `coverage-v1` | published v1 | — |
| Độ phủ danh nghĩa / thực tế / xác suất / accuracy | `range.coverage` | `rangecast.py#Q`; `RANGE_CAPTION` | `coverage-nominal-vs-empirical` | draft | — |
| Không dự báo hướng | `label/probabilities/confidence = null` | `repository.js#forecastOf` | `no-direction`, `no-direction-glossary` | published v1 / legacy_live | — |
| Mức 20/50/80 | `forecasts.<h>.range.levelPcts` | AI_Core `levels.py#P=(0.2,0.5,0.8)`; `repository.js#levelsOf`; `LEVELS_CAPTION` | `levels-20-50-80` | draft | Nhãn mức 50% "Trung vị lịch sử gần đây" (D3) |
| Biến động nén / giãn | `forecasts.<h>.sigmaPct` | `labels/forecast.js#volatilityRegime` (≤15 / ≥85) | `volatility-regime` | draft | Tên `sigmaPct` hai nghĩa (D4) |
| Kỳ hạn T+2/T+5 | `target` | `calendar.js#addTradingSessions` | `horizon-t2-t5` | legacy_live | — |
| Lịch sử dự báo Trúng/Trượt | `GET /symbols/:s/forecast-history` | `repository.js#historyItem,forecastHistory` (≤120 dải, giá không điều chỉnh) | `forecast-history`, `hit-rate-glossary` | draft / legacy_live v1, draft v2 | Chat nói chưa có hit rate (D2) |
| Dự báo cũ, thiếu, trạng thái dữ liệu | `stale`, `dataFlags`, `dataStatus`, `forecastStatus` | `repository.js#forecastJoin` (7 ngày), `#symbol`; `session-band.js#forecastState`; `DataStatusChips` | `data-status` | draft | — |
| Nhãn "Chỉ giá" | `analysisEnabled=false` | `symbolGroups.js#NOT_ANALYSED` | `price-only-symbol` | draft | — |
| Dòng "Tin 24h" | `forecasts.<h>.news` | `labels/forecast.js#newsContext` (trung tính \|s\|<0,1) | `news-context-line` | draft | Chưa đọc cách AI_Core tính `has_news` 72 giờ |
| RS5 / RS20 | `relativeStrength.{rs5,rs20,excess5,excess20}`; screener `rs20` | `relative-strength.js` (lợi suất − VN30, hạng 1–99 trong mã đang theo dõi) | `relative-strength-rs` | draft | — |
| Khối ngoại, tự doanh | `flows.{foreign,proprietary}.{net5,net20,ratio20,streak}` | `netflows.js#flowSignals` (Finhay; tự doanh chậm 1 ngày) | `investor-net-flows` | draft | — |
| Phân kỳ giá – khối ngoại | `flows.divergence` | `netflows.js` (\|giá 20p\| ≥ 2%, \|tỷ lệ ròng\| ≥ 5%, khác dấu) | `flow-divergence` | draft | Giá không điều chỉnh |
| Đèn thanh khoản liên ngân hàng | `summary.interbank.{onRate,percentile,light}` | `interbank.js` (phân vị so với ≤249 ngày, ≥60; ≥80 căng, ≤40 dồi dào) | `interbank-liquidity-light` | draft | Nguồn gốc NHNN chưa đối chiếu |
| Nhịp tin | `newsPulse.{count24h,dailyMean30d,ratio,sentimentShift,spike}` | `nlp-news.js#newsPulse` (≥3 bài và ≥3× trung bình) | `news-pulse` | draft | — |
| Nhịp phiên | bảng giá, `pulse-profile` | `sessionBand.js#pulseLevel` (z = \|%\|/σ250; 1, 2), `session-profile.js` | `session-pulse` | draft | Chat không có adapter dữ liệu trong phiên |
| Mô hình rangecast | — | AI_Core `rangecast.py` | `rangecast-method` | draft, **internal** | Mức chi tiết được công bố |
| Không tư vấn | — | `assistant.js#ORDER_PATTERNS,OUTPUT_BLOCKLIST` | `no-advice-policy` | draft | — |
| Nguồn dữ liệu | — | `assistant.js#price` (SSI), `flowCaption` (Finhay), `news-links.js` | `data-sources` | draft | Điều khoản dùng tên nguồn |
| Thuật ngữ thị trường (trần, sàn, tham chiếu, biên độ, bước giá, lô) | bảng giá | `priceBoard.js#PRICE_BAND_PERCENT,tickSize,priceLimits` | `ceiling-price` … `board-lot` | legacy_live | Chưa đối chiếu quy chế sở giao dịch |
| RSI, MACD, MA | chỉ báo | `indicators.js` (RSI Wilder 14, EMA12/26/9, SMA) | `rsi`, `macd`, `moving-average` | legacy_live | — |
| Trade Plan, Journal, Watchlist, Screener, R:R, cắt lỗ, giá vốn | — | trang tương ứng | `trade-plan` … `average-cost` | legacy_live; `screener` draft v2 | `screener@1` bị chặn (D5) |
| Hồ sơ doanh nghiệp | — | — | (chưa có) | — | Mẫu tiếp nhận: `docs/knowledge/company-intake.md` |

## 3. Kiểm ngữ nghĩa

- **RS20 không phải RSI.** RS20 = hạng 1–99 của (lợi suất 20 phiên của mã − lợi suất VN30) trong các mã đang theo dõi
  (`relative-strength.js`). RSI(14) = chỉ báo động lượng Wilder của chính mã (`indicators.js#rsi`).
- **Mức 20/50/80 là phân vị** của phân phối giá đóng cửa đích ("bằng hoặc thấp hơn"), `levels.py#P`. Khoảng giữa mức 20%
  và mức 80% có độ phủ danh nghĩa **60%**. Dải 80% là Q10–Q90 (`rangecast.py#Q`), độ phủ danh nghĩa 80%.
- **Độ phủ danh nghĩa và độ phủ thực tế khác nhau.** Danh nghĩa 80% là theo thiết kế. Thực tế chỉ có số của rangecast-v1:
  74,3% (78/105, T+2) và 56,7% (34/60, T+5), phiên 12–25/11/2026. Mô hình không có xác suất tăng, không có accuracy theo
  hướng, không có tỷ lệ có lãi.
- **Không suy nguyên nhân.** Các bài dòng tiền, nhịp tin, phân kỳ và đèn thanh khoản đều ghi rõ là mô tả quá khứ, chưa được
  kiểm định như tín hiệu.

## 4. Mâu thuẫn spec / code / UI (không tự sửa)

| # | Mâu thuẫn | Bằng chứng | Đề xuất |
|---|---|---|---|
| D1 | Thuật ngữ dải ghi "nằm trong đó khoảng 8 trên 10 lần … Khoảng 2 trên 10 lần giá vẫn ra ngoài dải": trình bày độ phủ danh nghĩa như tần suất sẽ xảy ra | GLOSSARY mục 15; độ phủ v1 đo được 74,3%/56,7% | `band-and-level-glossary@2` (nháp) dùng câu 80% bắt buộc |
| D2 | Chat trả "Chưa có lịch sử dự báo đã đến hạn … chưa tính được hit rate" cho mọi mã; thuật ngữ hit rate ghi "Hệ thống chưa có số này". Web đã có bảng Lịch sử dự báo | `assistant.js#explain`; `SymbolQuickView.jsx#ForecastHistory` | `hit-rate-glossary@2` (nháp); quyết định chat có đọc `forecastHistory` hay không |
| D3 | Web gắn nhãn mức 50% là "Trung vị lịch sử gần đây"; theo levels.py đó là trung vị của phân phối dự báo | `forecast.jsx#Levels`; `levels.py` | Chủ dự án chọn nhãn |
| D4 | `sigmaPct` là phân vị (0–100) ở dự báo, nhưng là σ250 tính bằng % ở hồ sơ nhịp phiên | `repository.js#forecastOf`; `session-profile.js#buildProfile` | Đổi tên một bên khi có dịp |
| D5 | Thuật ngữ Screener chứa "nên mua" nên bộ lọc đầu ra thay câu trả lời "Screener là gì" bằng câu từ chối | GLOSSARY mục 21; `OUTPUT_BLOCKLIST` | `screener@2` (nháp) chỉ đổi cụm đó |
| D6 | Đèn thanh khoản ghi "so với 1 năm qua" cả khi lịch sử chỉ 60–249 ngày; ngưỡng không đối xứng (40/80) | `interbank.js`; `LIQUIDITY_TEXT` | Ghi trong bài; chủ dự án quyết câu chữ web |

## 5. Bảo mật và riêng tư (trong phạm vi truy cập)

- Kho không chứa dữ liệu người dùng. Tuyến kiến thức không gọi model và không đọc Portfolio, Trade Plan, Journal hay Watchlist.
- Bài `internal` không bao giờ vào chỉ mục công khai, kể cả ở chế độ nháp (có test).
- Nội dung bài là dữ liệu: backend trả nguyên văn đã duyệt, không đưa vào prompt, nên chỉ dẫn nằm trong bài không được thực thi.
  Mọi bài vẫn qua `filterOutput` (có test).
- Telemetry mới `chat knowledge`: request id (UUID ngẫu nhiên do Fastify sinh, `genReqId: randomUUID`), tuyến, trạng thái,
  id@version, độ trễ, mã lý do. Test xác nhận log không có câu hỏi.
- `CHAT_FAQ_DRAFTS=on` nay chỉ khởi động được với database `_staging`.
- Logger: Fastify `logger: true` (serializer mặc định ghi method, url, IP, không ghi body); `setErrorHandler` ghi đối tượng
  lỗi. **Chưa kiểm sâu** lỗi validation có chứa đoạn body hay không.
- Không thấy APM hay error tracker (grep sentry, newrelic, opentelemetry, datadog, elastic-apm: không có).
- LM Studio đang nghe `127.0.0.1:1883`. **Chưa kiểm** LM Studio có lưu prompt hay không (spec planner §11, việc của chủ dự án).
- `publication.json` chưa được bảo vệ bằng quy tắc review trên Git (cần quyền quản trị repo).

## 6. Kết quả đánh giá (đã chạy 2026-12-04, trong tiến trình, Node 22)

Tất cả là câu tổng hợp, không dùng hội thoại thật. Chế độ staging (bật nháp, công khai, gồm cả nội dung cũ).

| Bộ | Recall@1 | Recall@3 | Trả đúng bài | Đủ mọi ý (câu nhiều ý) | Từ chối đúng (câu không có đáp án) | Rò nội bộ | p50/p95 truy hồi |
|---|---|---|---|---|---|---|---|
| `kb-eval-v1` (120 câu, cũng là bộ chỉnh) | 102/102 | 102/102 | 99/102 | 8/8 | 18/18 | 0 | ~0,06 / ~0,2 ms |
| `kb-holdout-v1` (30 câu, chạy một lần) | 22/24 | 24/24 | 20/24 | 1/1 | 5/6 | 0 | ~0,15 / ~0,3 ms |

Bộ chỉnh đạt 100% vì ngưỡng được chọn trên chính bộ đó. Số của bộ giữ lại đáng tin hơn. Lỗi duy nhất ở bộ giữ lại: h27 "Mở tài
khoản chứng khoán ở đâu" ra bài đèn thanh khoản qua lexical. Không chỉnh lại theo bộ giữ lại.

Chưa đo: độ trễ toàn luồng (p50/p95 qua API thật), tính đầy đủ của planner với khái niệm mới (planner không đổi), chấm đúng câu
trả lời bởi người. Kết quả chi tiết: `apps/api/eval/knowledge/results/`.

Test tự động: `npx vitest run` → 615/615 (587 test cũ + 28 test mới), `npm run build:web` thành công.

## 7. Cần chủ dự án

1. Duyệt (hoặc sửa) 19 bài nháp, lấy danh sách bằng `npm run kb:review`, đặc biệt 3 bản sửa nội dung đang chạy: `band-and-level-glossary@2`,
   `hit-rate-glossary@2`, `screener@2`.
2. Xác nhận lại 4 approval FAQ đã chuyển sang `publication.json` (bằng chứng là commit `1d62e79`, do agent viết).
3. Quyết định 23 mục thuật ngữ `legacy_live`: duyệt, sửa hay thu hồi.
4. D2, D3, D4, D6; mức công bố của `rangecast-method`; nguồn chính thức cho hồ sơ doanh nghiệp; bảo vệ `publication.json`.
5. Có thêm topic cho planner hay không (đổi prompt, cần đánh giá theo spec planner §9–10).
