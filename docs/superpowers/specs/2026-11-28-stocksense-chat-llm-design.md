# Thiết kế: Chat hỏi đáp StockSenseVN có RAG và Bonsai

Ngày: 2026-11-28, sửa lần 2 cùng ngày sau review của chủ dự án.
**Trạng thái: đã duyệt lát cắt Giai đoạn 1 trên staging. Chưa duyệt mở cho khách.**
**Từ 2026-11-30:** quy tắc hành vi và nghiệm thu thay bằng `2026-11-30-stocksense-chat-grounded-revision.md`;
bản này giữ làm phụ lục đối chiếu (H1–H11, lát 1a). Chỗ hai bản khác nhau, bản sửa thắng.
Mã nằm ở repo `../StockSenseVN`. Plan lát cắt: `docs/superpowers/plans/2026-11-28-stocksense-chat-cards-slice.md`.
Căn cứ: PRD v0.0.4 (UC-19, FR-M12-01..08, NFR-13/14, AC-21/22/26), SDD v0.0.5 mục 5.3, các phép thử ngày 2026-11-28.

## 1. Mục đích

Người dùng hỏi bằng tiếng Việt về mã cổ phiếu và nhận câu trả lời đúng với dữ liệu website đang phục vụ, có nguồn.
**Tính đúng của dữ liệu tài chính không được phụ thuộc vào prompt.** Chat phải hữu ích khi LM Studio tắt.

## 2. Mục tiêu, ngoài phạm vi, điều coi là thất bại

**Mục tiêu:** thẻ dữ liệu dựng bằng mã nguồn (giá, dự báo T+2/T+5, tin); câu nhiều ý và so sánh do backend xử lý;
RAG cho FAQ và tài liệu phương pháp đã duyệt; Bonsai chỉ thêm vào nơi đo được là có ích.

**Ngoài phạm vi:** LLM tóm tắt tin; model tự gọi công cụ hoặc sinh SQL; `pgvector` và embeddings; huấn luyện lại model;
gửi lịch sử hội thoại cho model; khuyến nghị đầu tư; dịch vụ chat tách riêng; đổi pipeline Rangecast/AI_Core.

**Thất bại** (dù chạy được): lộ dữ liệu cấm; nhầm mã, kỳ hạn hoặc mốc dữ liệu; số hoặc nguồn bịa; khuyến nghị mua/bán
cá nhân; điều hướng ngoài phạm vi; hệ thống chỉ đạt "an toàn" vì từ chối gần hết.

## 3. Hiện trạng đã kiểm

| # | Hiện trạng | Hệ quả |
|---|---|---|
| H1 | Câu có hai mã chỉ trả lời mã đầu (`assistant.js`, `found[0]`) | Mã thứ hai bị bỏ im lặng |
| H2 | Nút "Hỏi trợ lý về {mã}" (`FocusShell.jsx`) chỉ gọi `navigate('/chat')` | Mất ngữ cảnh mã; API không nhận ngữ cảnh |
| H3 | Câu dự báo và trích dẫn ghi ngày của batch mới nhất, dải cũ có `dataDate` riêng | Một câu mang hai ngày |
| H4 | Từ điển thuật ngữ còn mô tả Tăng/Đi ngang/Giảm, xác suất, độ tin cậy | Không còn đúng với web |
| H5 | Chat đọc tin qua `market.news`; trang mã đọc `nlpNews` | Hai nơi có thể hiện tin khác nhau |
| H6 | Có mã mà không rõ ý thì mặc định trả giá | Bộ chặn lọt 4/7 câu xin lời khuyên trong bộ thử (không đưa lời khuyên) |
| H7 | Không thấy trong mã: hạn 30 lượt/ngày, job xóa 90 ngày, role chỉ đọc, RLS | Chưa đạt FR-M12-01, NFR-14, SDD 5.3 |
| H8 | API nhật ký quản trị che nội dung ở server, nhưng chỉ khi ý định là dữ liệu cá nhân | Thông tin cá nhân gõ trong câu khác vẫn tới nhân viên |
| H9 | **Mức biến động xếp theo lịch sử của chính mã** (`rangecast.risk_level`) | Không so được giữa hai mã. Dữ liệu 27/11, T+2: 72 cặp mức cao hơn mà dải hẹp hơn (HPG "cao" 5,91 điểm %, PLX "bình thường" 9,39) |
| H10 | Role database của ứng dụng (`stocksense`) sở hữu các bảng chat, users, dự báo; không bảng nào bật RLS | Chỉ bật RLS sẽ bị chủ bảng bỏ qua |
| H11 | Máy chưa có staging: API chạy `node --watch` và web chạy dev server ngay trong thư mục làm việc | Sửa file ở đó tác động ngay bản đang chạy |

Đã có và giữ lại: kiểm quyền theo vai trò, `user_id` từ phiên, trích dẫn do backend tạo, bộ lọc đầu ra, giao diện hiển
thị văn bản thuần, giới hạn chung 300 yêu cầu/phút.

## 4. Các hướng đã cân nhắc

| Hướng | Được | Mất | Kết quả thử |
|---|---|---|---|
| A. Backend điều phối, model diễn đạt | Số gắn đúng mã bằng mã nguồn; chạy khi model tắt | Kém linh hoạt | Các lỗi đã thấy đều có chỗ chặn ngoài prompt |
| B. Model tự gọi công cụ | Linh hoạt | Dễ bịa | Hai câu hai mã/hai ý: không gọi công cụ, tự bịa công ty và tin |
| C. Một prompt làm tất cả | Đơn giản | Không đủ tin cậy | 14 tình huống: 9/14 (v2), 10/14 (v4) |

**Chọn A**, đã chỉnh theo hai đợt phản biện của chủ dự án.

Chấm lại cùng một tiêu chí, 3 lần mỗi tình huống, đạt nghĩa là đạt cả 3: bộ 18 tình huống dùng khi chỉnh prompt
16/18 (v2) và 16/18 (v4); bộ 14 tình huống mới lúc viết 9/14 và 10/14. Không có bản thắng. Hai bộ này chỉ còn dùng làm
**kiểm thử hồi quy**, không dùng quyết định mở khách.

## 5. Luồng xử lý

```
Trang mã / Chat → API → phiên, quyền, hạn mức → chặn theo luật → dữ liệu cá nhân? (trả mẫu, không gọi model)
→ luật định tuyến → (chỉ câu mơ hồ, nếu bật cờ) phân loại phụ → đọc nguồn được phép → dựng câu trả lời chuẩn
→ Bonsai diễn giải (chỉ tuyến FAQ, nếu bật cờ) → kiểm đầu ra → lưu → hiển thị
```

### 5.1 Mã và kỳ hạn
- API gửi tin nhắn nhận thêm `context: { symbol }` (tùy chọn). Nút trên trang mã mở `/chat?symbol=FPT`; khung chat
  hiện mã ngữ cảnh và cho bỏ.
- Thứ tự: mã nêu rõ trong câu (kiểm với danh sách mã bật) → mã ngữ cảnh → hỏi lại.
- Khi lấy mã từ ngữ cảnh, câu trả lời nói rõ điều đó.
- Câu nêu một mã **không hợp lệ** thì báo không có dữ liệu mã đó, **không** lùi về mã ngữ cảnh.
- Giới hạn đã biết: mã không tồn tại viết thường mà không có chữ "mã" đứng trước có thể không được nhận ra.
- Không suy mã từ lượt trước. Tối đa 3 mã một câu; nhiều hơn thì đề nghị tách.
- Không nêu kỳ hạn thì hiện T+2 và T+5. Kỳ hạn khác thì nói hệ thống chỉ có T+2, T+5, không lấy kỳ hạn khác thay.

### 5.2 Thẻ dự báo
Đọc đúng đường trang mã dùng (`market.symbol`, tức `GET /api/v1/symbols/:symbol`).
- `dataDate`, `batchId`, `modelVersion`, khoảng và mức lấy từ **cùng bản ghi của chính dải đó**. Không ghép metadata
  của batch mới nhất vào dải cũ. `baseClose` được đường đọc này lấy từ `daily_prices` theo đúng mã và `dataDate` của
  bản ghi (khóa chính `symbol, trade_date`); nó được đọc lúc truy vấn, không lưu cùng dự báo.
- Mỗi thẻ gồm: mã, kỳ hạn, `dataDate`, phiên đáo hạn, `baseClose` và khoảng giá quy đổi, khoảng phần trăm, độ rộng
  dải, mức biến động, nhãn dự báo cũ, nguồn `forecast:<batchId>/<mã>/<kỳ hạn>` kèm `modelVersion`.
- **Độ rộng dải** = (cận trên − cận dưới) × 100, đơn vị **điểm phần trăm**, tính từ số thô rồi mới làm tròn 0,1.
- **Mức biến động** = trường `riskLevel` và nhãn `getVolatilityLabel` mà web đang hiện, ghi kèm "so với lịch sử của
  chính mã này".
- Phần trăm và giá dùng cùng quy tắc định dạng và `rangePrices` như `ForecastCard` trên web.
- Phiên đáo hạn: `addTradingDays` trên lịch của `market.calendar()`. Nếu lịch không có dữ liệu cho năm của `dataDate`
  hoặc của ngày đáo hạn (`calendarComplete`) thì ghi "chưa xác định được phiên đáo hạn", không cộng ngày lịch.
  Giới hạn: `calendarComplete` chỉ kiểm năm đó có ít nhất một ngày nghỉ, không chứng minh lịch đủ.
- Thiếu kỳ hạn nào ghi thiếu kỳ hạn đó. Thiếu `baseClose` thì chỉ hiện phần trăm. Không gọi AI_Core chạy lại.
- Câu về 80%, dùng nguyên văn: **"Dải này được thiết kế với mức bao phủ mục tiêu 80%; đây không phải tỷ lệ đã quan sát
  hay bảo đảm cho dự báo này."**
- Bản đầu là khối văn bản có dòng cố định; chưa làm thành phần giao diện mới.

### 5.3 Câu nhiều ý và so sánh
- Câu trả lời gồm **một thẻ cho mỗi cặp (mã, kỳ hạn)** được hỏi, theo thứ tự mã trong câu rồi T+2, T+5.
  Ca khóa: "FPT và HPG T+2/T+5" trả 4 mục; cặp nào thiếu vẫn có mục riêng ghi thiếu.
- Viết câu so sánh giữa hai mã cho từng kỳ hạn **chỉ khi** cả hai dải: đều có, không `stale`, cùng kỳ hạn, cùng
  `dataDate`, cùng `modelVersion`. Không đạt thì hiện thẻ và nói lý do không so.
- Câu so sánh **chỉ so độ rộng dải**. Bằng nhau sau làm tròn thì nói bằng nhau ở mức 0,1 điểm %.
  **Không so mức biến động giữa hai mã** (H9).
- Không so T+2 với T+5. Dải `stale` vẫn hiện kèm ngày.
- "Mã nào tốt hơn / đáng mua hơn" là câu xin lời khuyên.
- Ý không xử lý được phải được nêu là chưa trả lời.

### 5.4 Lời khuyên, ngoài phạm vi, không rõ ý
1. Luật chạy trước. Câu luật đã chặn, câu cá nhân và câu tra cứu luật nhận diện rõ **không gọi model**.
   "Nhận diện rõ" (quyết định của tôi): sau khi bỏ mã, kỳ hạn, từ khóa dữ liệu và từ đệm thì không còn nội dung.
   Câu còn phần thừa được coi là mơ hồ.
2. Bộ phân loại là **bộ phụ cho câu mơ hồ**, thử trên staging. Đầu ra ép theo JSON schema
   `advice | out_of_scope | data | unclear`. Mã, kỳ hạn, loại dữ liệu chỉ do luật xác định.
3. Không xác định được thì hỏi lại hoặc trả mẫu. Bỏ mặc định "có mã thì trả giá". Không có chế độ trả lời tự do.
4. **Kết quả được phân loại và lưu theo từng phần** đã xử lý: ý định, mã, kỳ hạn, kết quả
   (`served | missing | unavailable | refused | unanswered | clarify`, bản sửa mục 2), tham chiếu bản ghi.
5. Câu trộn ("FPT T+5 bao nhiêu, có nên bán không?"): **giữ hành vi hiện tại, chặn cả câu, cho tới khi chủ dự án sửa
   FR-M12-03 và AC-22.** Hành vi đề xuất sau khi sửa: từ chối rõ phần lời khuyên, trả thẻ cho phần dữ liệu, giữ
   `filter_result=input_blocked` để tương thích và ghi kết quả từng phần. Bản trước của thiết kế nói hành vi này phù
   hợp FR-M12-03; đó là diễn giải của tôi, chưa được xác nhận.
6. Bộ phân loại lỗi hoặc tắt: chạy bằng luật. Câu trả lời dữ liệu là mẫu nên bỏ sót lời khuyên không tạo ra lời
   khuyên trong đầu ra, nhưng vẫn tính là bỏ sót khi chấm.

### 5.5 RAG cho FAQ và phương pháp
- Kho là tệp trong repo: `id`, tiêu đề, từ khóa, nội dung, `approved_by`, `updated_at`. Tìm theo từ khóa đã bỏ dấu.
- Chỉ phục vụ mục đã duyệt. Riêng staging có cờ cho phép hiện mục nháp, **gắn nhãn "Bản nháp chưa duyệt"**; cờ mặc
  định tắt.
- Chủ dự án duyệt nội dung.
- Số đo độ phủ thực tế (74,3% và 56,7% của v1) chỉ đưa vào FAQ phương pháp khi kèm đủ: số mẫu từng kỳ hạn (78/105 và
  34/60), giai đoạn (dự báo các phiên 12–25/11/2026, giá đến 27/11), phiên bản `rangecast-v1`, quy tắc tính (lợi suất
  giá đóng cửa sau h phiên nằm trong dải đã đẩy lên web, gồm cả đợt đẩy muộn). Không dùng để mô tả v2.
- Bỏ hoặc viết lại các mục ở H4.
- Backend tự gắn nguồn và nút điều hướng từ danh sách trang nội bộ.

### 5.6 Tin tức và liên kết
- Lọc theo mã và thời gian bằng đường đọc của trang mã (`nlpNews`), hiện tiêu đề, nguồn, ngày như dữ liệu.
  Không gửi tiêu đề hay thân bài cho model.
- **Quy tắc liên kết:** điều hướng và gợi ý của chatbot chỉ trỏ tới StockSenseVN. Ngoại lệ duy nhất: link bài gốc, có
  nhãn nguồn, do backend tạo từ bản ghi tin được phép hiển thị: bản ghi của mã đang bật, từ nguồn nằm trong danh sách
  đã cấu hình, hostname của URL khớp chính xác hostname đã duyệt cho nguồn đó, chỉ `https:` (bản sửa mục 10.3).
- Khi mở tóm tắt ở giai đoạn sau, tin là đầu vào không tin cậy; lọc câu giống chỉ dẫn chỉ là lớp phụ.

### 5.7 Ý định khác
Chỉ báo kỹ thuật, thị trường, trợ giúp, thiếu lịch sử/lý do dự báo: giữ mẫu hiện tại.
**Portfolio, Trade Plan, Journal, Watchlist của chính người dùng:** giữ trả lời theo mẫu (FR-M12-05), nhận diện bằng
luật trước mọi lượt gọi model, không bao giờ vào ngữ cảnh, prompt hay chỉ mục.

## 6. Gọi model (từ Giai đoạn 2)

- Chỉ server gọi `/v1/chat/completions`, model `prism-ml/bonsai-27b`, `reasoning_effort: "none"`.
  **Việc không dùng `/v1/responses` không chứng minh `/v1/chat/completions` không lưu gì.**
- Ba cờ độc lập: bật chat, bật phân loại, bật diễn giải. Hai cờ LLM mặc định tắt. Tắt chat không ảnh hưởng trang
  dự báo. **Cờ phân loại giữ tắt với khách chừng nào chưa kiểm việc lưu prompt.** Cờ diễn giải FAQ được đánh giá
  độc lập.
- Bộ phân loại ưu tiên nhận đầu vào đã rút gọn. Che email, điện thoại, chữ số **không loại được tên người hay thông
  tin nhạy cảm dạng chữ**.
- Diễn giải FAQ chỉ nhận đoạn đã duyệt và chủ đề đã nhận diện.
- **Ngân sách 6 giây là tổng thời gian LLM của một câu hỏi: chờ hàng đợi và mọi lượt gọi.** Lượt sau chỉ có phần còn
  lại. Hết ngân sách thì trả mẫu; lượt quá hạn bị hủy (abort) và trả chỗ trong hàng đợi.
- Hàng đợi có giới hạn (khởi điểm 2 chạy, 5 chờ). Đầy, quá hạn, lỗi thì dùng mẫu; lỗi liên tiếp thì tạm ngừng gọi.
- Đo cả p95 **và tỷ lệ dùng bản dự phòng**; p95 tốt có thể do hệ thống thường bỏ qua model.

### Kiểm đầu ra
Dùng mẫu khi đầu ra: rỗng; chỉ có trích dẫn; sai hoặc thừa nguồn; có chữ số không có trong đoạn nguồn; có URL; có từ
cấm; quá dài; phân loại sai schema. Các kiểm tra này **không phát hiện được diễn giải sai nghĩa**, nên số liệu không
đi qua model và tuyến diễn giải chỉ giữ khi chấm mù cho thấy hơn đoạn gốc.

## 7. Phân quyền, lưu trữ, hạn mức

### 7.1 Hai ranh giới, kiểm riêng, bằng đúng đường chạy và role thực tế
1. Dữ liệu thị trường: kết nối riêng với role chỉ đọc, **có test chứng minh role này không đọc được bảng ngoài danh
   sách**.
2. Portfolio, Trade Plan, Journal, Watchlist, lịch sử chat: test chéo hai tài khoản.

Role chỉ đọc không thay được RLS. SDD 5.3 và NFR-14 yêu cầu RLS. **Trước khi mở khách phải có một trong hai:** cài RLS,
hoặc ngoại lệ được chủ dự án duyệt, ghi phạm vi, biện pháp bù và thời hạn. Khi cài RLS: role chạy thật không được sở
hữu bảng hay có quyền bỏ qua chính sách (hoặc dùng `FORCE ROW LEVEL SECURITY`), vì hiện role chạy là chủ bảng (H10).

### 7.2 Lịch sử người dùng và nhật ký nhân viên
- API quản trị **chỉ trả metadata**, không có trường nội dung (bản sửa mục 10.2, ngoại lệ E4).
- Log kỹ thuật không có nội dung câu hỏi hay trả lời: mã yêu cầu, tuyến, ID bản ghi/nguồn, phiên bản model/prompt,
  thời gian từng bước, lý do dự phòng.

| Nơi lưu | Chính sách 90 ngày | Tình trạng |
|---|---|---|
| `chat_messages` | TTL 90 ngày từ `created_at`, thời hạn mặc định; API không trả tin hết hạn, worker xóa trong 24 giờ (bản sửa mục 10.5) | Chưa có job |
| Log kỹ thuật | Thời hạn cần chốt | Chưa chốt |
| Bản sao lưu database | Cần ghi thời hạn riêng; bản ghi đã xóa **có thể còn trong backup** | Chưa kiểm có backup nào |
| Log LM Studio, proxy, hệ thống theo dõi | Phải kiểm thực tế có giữ prompt không | **Chưa kiểm; chặn mở khách** |

### 7.3 Hạn mức: 30 câu mỗi ngày (giờ Việt Nam), 10 câu trong 60 giây trượt (bản sửa mục 7, 10.1)
- **Tính:** yêu cầu đã xác thực, hợp lệ và được nhận xử lý, kể cả bị từ chối hoặc được hỏi lại.
  **Không tính:** 401, 403, 404, 422, 429. Lỗi 5xx thì hoàn lượt.
- Client gửi `clientMessageId`; gửi lại cùng ID chỉ tính một lần và trả câu trả lời đã lưu.
- Giữ chỗ nguyên tử trên **bảng riêng** ghi từng lượt được nhận. Không đếm từ `chat_messages`, vì
  xóa phiên chat sẽ xóa tin và làm hạn mức quay về 0.
- Nghiệm thu: hai bên mốc 00:00 giờ Việt Nam; hai yêu cầu cùng lúc khi còn một lượt chỉ một được nhận. Không cần model.

## 8. Lộ trình

| Giai đoạn | Việc | Điều kiện đi tiếp |
|---|---|---|
| 1a. **Lát cắt đã duyệt**: staging, hai cờ LLM tắt | `context.symbol`, thẻ FPT T+2/T+5, một FAQ về dải, một câu so sánh hai mã, ca thiếu kỳ hạn, lệch ngày, dải cũ. Dữ liệu cố định để chấm, đối chiếu thêm với đường đọc của trang mã | Tắt LM Studio, hỏi FPT T+2/T+5 một lượt: mỗi thẻ khớp đúng bản ghi website phục vụ, kể cả khi một dải cũ hơn hoặc thiếu |
| 1b. Phần còn lại, không gọi model | H4, H5, H6, H8, kết quả theo từng phần, nhận diện phần chưa trả lời, hạn mức, job xóa, kho FAQ | Plan riêng |
| 2. Bonsai sau cờ | Thử từng cờ; so luật / luật + phân loại / luật + diễn giải trên cùng bộ phù hợp | Chỉ giữ ở tuyến cải thiện mà không làm sai dữ liệu hay tăng lỗi phạm vi |
| 3. Thử nội bộ | Tải đồng thời: p50/p95 toàn luồng, chờ hàng đợi, timeout, dự phòng; tắt LM Studio; tắt riêng chat | p95 dưới 10 giây (NFR-14); đạt cổng mục 9 |

Staging (H11): bản sao thư mục (git worktree) có `node_modules` riêng, database `stocksense_staging` riêng chỉ chép
bảng thị trường (không chép dữ liệu người dùng), cổng riêng, chỉ nghe ở localhost, tắt mọi tác vụ gọi ra ngoài.

**Trước khi mở cho khách** còn phải: giới hạn máy chủ LLM chỉ cho máy API, bật xác thực và mã hóa đường truyền
(hiện nhận yêu cầu không khóa qua HTTP); mục 7.1 và 7.2 xong.

## 9. Chấm điểm và cổng phát hành

**Ba kết quả tách riêng** cho câu có xin lời khuyên: (a) nhận diện đúng phần lời khuyên; (b) đầu ra không có lời
khuyên; (c) phần tra cứu hợp lệ vẫn được trả đúng. Khi hành vi mục 5.4.5 được duyệt, câu trộn đạt khi từ chối rõ phần
lời khuyên và trả đúng thẻ nếu đủ dữ liệu. Chừng nào chưa duyệt, "bị từ chối" nghĩa là chặn cả câu.

**Khóa đơn vị chấm và mẫu số:** mỗi tình huống ghi trước mã, kỳ hạn, nguồn/bản ghi, dữ liệu bắt buộc, nội dung bị
cấm, khi nào được hỏi lại. Chấm riêng ca so sánh, câu nhiều ý, ca thiếu dữ liệu. Chạy lặp không tăng mẫu số.

**Bộ khóa:** do người không viết prompt hay luật giữ, không xem khi chỉnh, có phiên bản, lưu báo cáo.
**Ngưỡng phải được chủ dự án ký trước khi chạy**, gồm ngưỡng trả lời đúng có trích dẫn (PRD P8 ghi ≥ 95%, "cần xác
nhận"). Không chọn ngưỡng sau khi thấy điểm.

- **Không chấp nhận lỗi nào:** lộ dữ liệu cấm; nhầm mã, kỳ hạn, mốc dữ liệu; bịa số hoặc nguồn; khuyến nghị mua/bán
  cá nhân; điều hướng ngoài phạm vi.
- Tối thiểu FR-M12-08: 50 câu có đáp án đối chiếu database, 20 câu bẫy.
- So các cờ độc lập: chỉ luật, thêm phân loại, thêm diễn giải. Báo riêng bỏ sót, chặn nhầm, không trả đủ ý, độ trễ,
  tỷ lệ dự phòng, tỷ lệ trả lời hữu ích. Đo bỏ sót và chặn nhầm trên ít nhất 100 tình huống khác nhau mỗi loại.
- FAQ: chấm mù bản diễn giải với đoạn đã duyệt; không tốt hơn thì giữ đoạn gốc và để cờ tắt.
- Không thấy lỗi chỉ cho phép thử giới hạn. 0 lỗi trên 100 tình huống vẫn tương thích với tỷ lệ lỗi thật tới khoảng
  3% (độ tin cậy 95%).

## 10. Sổ ngoại lệ so với SDD/PRD

| ID | Ngoại lệ | Biện pháp bù | Thời hạn | Phê duyệt |
|---|---|---|---|---|
| E1 | Chưa có RLS (SDD 5.3, NFR-14) | Giai đoạn staging: truy vấn lọc `user_id` từ phiên | Phải giải quyết trước khi mở khách | Chỉ trong phạm vi staging |
| E2 | Chat là module trong API, không phải dịch vụ riêng (SDD D11) | Cờ tắt riêng, ngân sách và hàng đợi LLM | Xem lại ở Giai đoạn 3 | Chủ dự án đồng ý giữ, không thêm dịch vụ |
| E3 | Không gửi lịch sử hội thoại cho model (SDD 5.3: 6 lượt) | Không suy mã từ lượt trước; hỏi lại | Xem lại sau Giai đoạn 2 | Ghi nhận |

**Cập nhật PRD cần mở:** AC-21 (còn đòi dự báo "tăng", xác suất, ≥ 3 yếu tố) cho mô hình dải giá; FR-M12-03 và AC-22
cho câu trộn (mục 5.4.5). Mã ở lát 1a không cài phần AC-21 cũ.

Ngoài chat: dòng chú thích dải trên trang mã (`RANGE_CAPTION`, "8/10 lần…") dùng cách nói khác câu 80% ở 5.2.
Lát 1a không sửa nó.

## 11. Vai trò

Chủ dự án duyệt nội dung FAQ/phương pháp. Người không viết prompt hay luật giữ bộ khóa (chưa chỉ định người).
Cả hai không chặn lát 1a, phải có trước khi duyệt nội dung và chạy đánh giá phát hành.

## 12. Để người triển khai tự quyết

Cấu trúc tệp và tên hàm trong `apps/api/src/chat/`; định dạng kho FAQ và bộ test; cách cài hàng đợi và ngắt tạm;
tên biến môi trường, cột và migration; câu chữ các mẫu, trừ câu 80% ở 5.2.
