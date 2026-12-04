# Review packet cho chủ dự án — kho tri thức chat

Sinh bằng `node apps/api/src/knowledge/cli.mjs packet` từ 93 tệp phiên bản (70 id). Mục trùng chủ đề được gộp thành một nhóm; tổng số tệp không phải số nội dung độc lập.
Trạng thái: **approval_unverified** = có claim duyệt, không tìm thấy bằng chứng gốc; **legacy_live** = đang phục vụ ở tuyến cũ, không có bản ghi duyệt; **draft** = nháp. Agent không điền ô quyết định.

## 1. Dải giá 80% và độ phủ

Các mục trong nhóm trả lời câu hỏi gần nhau: band-80, band-and-level-glossary, coverage-v1, coverage-nominal-vs-empirical. Nên quyết cùng lúc để không phục vụ hai cách nói khác nhau.

### band-80@1 — Dải giá dự báo

- Trạng thái: approval; hiển thị: public; hash: `sha256:63a9dad2e1bc2d38198145bc83d2d3cec3289302facefd63f2ba4c561427c315`
- Nguồn: apps/api/src/chat/faq.js#FAQ @89fdfe3; AI_Core:ai_core/models/rangecast/rangecast.py#Q,band @08f7c88; apps/api/src/chat/forecast-cards.js#BAND_NOTE @89fdfe3

```text
Dải giá dự báo là khoảng ước lượng cho giá đóng cửa sau 2 hoặc 5 phiên giao dịch, tính theo phần trăm so với giá đóng cửa của phiên dữ liệu. Dải này được thiết kế với mức bao phủ mục tiêu 80%; đây không phải tỷ lệ đã quan sát hay bảo đảm cho dự báo này. Mô hình ước lượng giá có thể đi xa bao nhiêu, không dự báo chiều tăng giảm. Mức biến động (thấp, bình thường, cao) được xếp theo lịch sử của chính mã, nên không dùng để so giữa hai mã.
```

Đề xuất của agent: Duyệt nguyên văn hoặc sửa.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### band-and-level-glossary@1 — Dải giá 80% và mức biến động (thuật ngữ)

- Trạng thái: in_review; hiển thị: public; hash: `sha256:6553469f81e75d10c292e157a684f6b1a7ec58c1817eb3feb6c22fb828286cfd`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3; AI_Core:ai_core/models/rangecast/rangecast.py#Q,risk_level @08f7c88

```text
Mỗi dự báo T+2/T+5 có hai phần.
• Dải giá 80%: khoảng giá mà giá đóng cửa sau 2 (hoặc 5) phiên được ước lượng sẽ nằm trong đó khoảng 8 trên 10 lần, ghi theo % so với giá đóng cửa ngày dữ liệu. Ví dụ giá 20.000 đ, dải từ −3% đến +3% nghĩa là khoảng 19.400–20.600 đ. Khoảng 2 trên 10 lần giá vẫn ra ngoài dải. Dải càng rộng, giá càng có thể đi xa.
• Mức biến động (thấp / bình thường / cao): độ dao động mô hình dự kiến cho mã, so với chính mã đó trong khoảng 250 phiên gần nhất. Thuộc nhóm 30% cao nhất là "cao", 30% thấp nhất là "thấp", còn lại "bình thường". Vì so với lịch sử của chính mã, không dùng mức này để so hai mã với nhau; muốn so thì xem độ rộng dải giá.
Mô hình chỉ ước lượng giá có thể đi xa bao nhiêu, không dự báo giá sẽ tăng hay giảm.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.
- (answer_short) Câu "khoảng 8 trên 10 lần" trình bày độ phủ danh nghĩa như tần suất sẽ xảy ra; độ phủ đo được của v1 là 74,3% (T+2) và 56,7% (T+5). Bản 2 (nháp) đề xuất câu thay thế.

Đề xuất của agent: Không duyệt nguyên văn (D1: "khoảng 8 trên 10 lần" trình bày độ phủ danh nghĩa như tần suất). Thay bằng bản 2.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### band-and-level-glossary@2 — Dải giá 80% và mức biến động (thuật ngữ)

- Trạng thái: approval; hiển thị: public; hash: `sha256:cf7f3cd6ef1ffb39fe13bc9d865135e667c0b2045cba0eeac2d9ac1ab0f33295`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3; packages/core/src/labels/forecast.js#RANGE_CAPTION @89fdfe3; AI_Core:ai_core/models/rangecast/rangecast.py#Q,risk_level @08f7c88

```text
Mỗi dự báo T+2/T+5 có hai phần.
• Dải giá 80%: khoảng ước lượng cho giá đóng cửa sau 2 (hoặc 5) phiên, ghi theo % so với giá đóng cửa ngày dữ liệu. Dải này được thiết kế với mức bao phủ mục tiêu 80%; đây không phải tỷ lệ đã quan sát hay bảo đảm cho dự báo này. Ví dụ giả định: giá 20.000 đ, dải từ −3% đến +3% nghĩa là khoảng 19.400–20.600 đ. Dải càng rộng, giá càng có thể đi xa.
• Mức biến động (thấp / bình thường / cao): độ dao động mô hình dự kiến cho mã, so với chính mã đó trong khoảng 250 phiên gần nhất. Thuộc nhóm 30% cao nhất là "cao", 30% thấp nhất là "thấp", còn lại "bình thường". Vì so với lịch sử của chính mã, không dùng mức này để so hai mã với nhau; muốn so thì xem độ rộng dải giá.
Mô hình chỉ ước lượng giá có thể đi xa bao nhiêu, không dự báo giá sẽ tăng hay giảm.
```

Khác với band-and-level-glossary@1:

```diff
- • Dải giá 80%: khoảng giá mà giá đóng cửa sau 2 (hoặc 5) phiên được ước lượng sẽ nằm trong đó khoảng 8 trên 10 lần, ghi theo % so với giá đóng cửa ngày dữ liệu.
- Ví dụ giá 20.000 đ, dải từ −3% đến +3% nghĩa là khoảng 19.400–20.600 đ.
- Khoảng 2 trên 10 lần giá vẫn ra ngoài dải.
+ • Dải giá 80%: khoảng ước lượng cho giá đóng cửa sau 2 (hoặc 5) phiên, ghi theo % so với giá đóng cửa ngày dữ liệu.
+ Dải này được thiết kế với mức bao phủ mục tiêu 80%; đây không phải tỷ lệ đã quan sát hay bảo đảm cho dự báo này.
+ Ví dụ giả định: giá 20.000 đ, dải từ −3% đến +3% nghĩa là khoảng 19.400–20.600 đ.
```

Đề xuất của agent: Duyệt nguyên văn hoặc sửa.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### coverage-v1@1 — Độ phủ thực tế của dải (rangecast-v1)

- Trạng thái: approval; hiển thị: public; hash: `sha256:fb82b99f068e2b7fc7e7aa170dba6db3f7203556adf4fc39238b25f3fbf492a5`
- Nguồn: apps/api/src/chat/faq.js#FAQ @89fdfe3; docs/superpowers/specs/2026-11-30-stocksense-chat-grounded-revision.md @89fdfe3

```text
Kết quả đo trên rangecast-v1: với các phiên dự báo 12–25/11/2026 và giá đóng cửa đến 27/11, giá đóng cửa sau h phiên nằm trong dải ở T+2 là 78/105 lần (74,3%), ở T+5 là 34/60 lần (56,7%). Cách tính: lợi suất giá đóng cửa sau h phiên so với dải đã đẩy lên web, gồm cả đợt đẩy muộn. Dải được thiết kế với mức bao phủ mục tiêu 80%; số trên là quan sát trên một mẫu nhỏ, không bảo đảm cho dự báo sau. Không dùng để mô tả rangecast-v2.
```

Đề xuất của agent: Duyệt nguyên văn hoặc sửa.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### coverage-nominal-vs-empirical@1 — Độ phủ danh nghĩa, độ phủ thực tế, xác suất và độ chính xác

- Trạng thái: approval; hiển thị: public; hash: `sha256:98a1edfe2b1ff9ce0bee99ffaad60f0fb482405df656db2ae6e80563b7825638`
- Nguồn: AI_Core:ai_core/models/rangecast/rangecast.py#Q @08f7c88; AI_Core:ai_core/fusion/stocksense.py#COVERAGE @08f7c88; packages/core/src/labels/forecast.js#RANGE_CAPTION @89fdfe3

```text
Dải 80% có độ phủ danh nghĩa 80%: nó được thiết kế (từ phân vị 10% và 90%) để chứa giá đóng cửa đích khoảng 80% số lần về lâu dài. Đó không phải tỷ lệ đã quan sát, không phải xác suất giá tăng, không phải độ chính xác của dự báo và không phải xác suất có lãi. Độ phủ thực tế là số đo trên các dự báo đã đến hạn; số duy nhất đã công bố là của rangecast-v1 và không dùng cho rangecast-v2.
```

Đề xuất của agent: Duyệt nguyên văn hoặc sửa.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 2. Mức biến động và chip nén/giãn

Các mục trong nhóm trả lời câu hỏi gần nhau: volatility-level, volatility-regime. Nên quyết cùng lúc để không phục vụ hai cách nói khác nhau.

### volatility-level@1 — Mức biến động

- Trạng thái: in_review; hiển thị: public; hash: `sha256:955c057e641a98adc6083346ecab884b637f47fca70820f627393a771021d4f9`
- Nguồn: apps/api/src/chat/faq.js#FAQ @89fdfe3; AI_Core:ai_core/models/rangecast/rangecast.py#sigma_percentile,risk_level @08f7c88

```text
Mức biến động (thấp, bình thường, cao) cho biết độ dao động mô hình dự kiến cho một mã ở kỳ hạn T+2 hoặc T+5, so với chính mã đó trong khoảng 250 phiên gần nhất. Vì so với lịch sử của chính mã, mức này không dùng để so hai mã với nhau và không phải tín hiệu tăng hay giảm; muốn so hai mã thì xem độ rộng dải giá.
```

Đề xuất của agent: Thay bằng bản 2 (thêm mặc định "bình thường" khi thiếu khoảng 60 phiên).

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### volatility-level@2 — Mức biến động

- Trạng thái: approval; hiển thị: public; hash: `sha256:aacbb38e62a3d17c853cb37872dae015bb210a9e675e7c79590417a66dc8cb53`
- Nguồn: apps/api/src/chat/faq.js#FAQ @89fdfe3; AI_Core:ai_core/models/rangecast/rangecast.py#sigma_percentile,risk_level @08f7c88; AI_Core:ai_core/models/rangecast/rangecast.py#risk_level,RISK_MIN @08f7c88

```text
Mức biến động (thấp, bình thường, cao) cho biết độ dao động mô hình dự kiến cho một mã ở kỳ hạn T+2 hoặc T+5, so với chính mã đó trong tối đa 250 phiên gần nhất: thuộc 30% cao nhất là cao, 30% thấp nhất là thấp, còn lại bình thường. Khi mã chưa có đủ khoảng 60 phiên để so, mô hình ghi "bình thường" theo mặc định. Vì so với lịch sử của chính mã, mức này không dùng để so hai mã với nhau và không phải tín hiệu tăng hay giảm; muốn so hai mã thì xem độ rộng dải giá.
```

Khác với volatility-level@1:

```diff
- Mức biến động (thấp, bình thường, cao) cho biết độ dao động mô hình dự kiến cho một mã ở kỳ hạn T+2 hoặc T+5, so với chính mã đó trong khoảng 250 phiên gần nhất.
+ Mức biến động (thấp, bình thường, cao) cho biết độ dao động mô hình dự kiến cho một mã ở kỳ hạn T+2 hoặc T+5, so với chính mã đó trong tối đa 250 phiên gần nhất: thuộc 30% cao nhất là cao, 30% thấp nhất là thấp, còn lại bình thường.
+ Khi mã chưa có đủ khoảng 60 phiên để so, mô hình ghi "bình thường" theo mặc định.
```

Câu hỏi chưa rõ:
- (implementation_definition) Web không phân biệt "bình thường" thật với "bình thường" do thiếu lịch sử: sigma_pct là NULL trong cả hai trường hợp (thiếu lịch sử) và (dòng lưu trước migration 035), nên chưa thể ghi chú riêng trên thẻ. Cần quyết định có thêm cờ ở AI_Core hay không.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### volatility-regime@1 — Chip "Biến động đang nén" / "Biến động giãn mạnh"

- Trạng thái: approval; hiển thị: public; hash: `sha256:1d21e6a27d3e562066e432b741fbcc95835c56451aa3ae17a2d8df02eafe7ddf`
- Nguồn: packages/core/src/labels/forecast.js#volatilityRegime @89fdfe3; AI_Core:ai_core/models/rangecast/rangecast.py#sigma_percentile,RISK_WINDOW,RISK_MIN @08f7c88; apps/web/src/components/forecast.jsx#ForecastCard @89fdfe3

```text
"Biến động đang nén" hiện khi độ biến động mô hình dự kiến cho kỳ hạn đó nằm trong 15% thấp nhất so với khoảng 250 phiên gần nhất của chính mã; "Biến động giãn mạnh" khi nằm trong 15% cao nhất. Đây là hai đầu của cùng thang với mức biến động thấp/bình thường/cao, không phải Bollinger squeeze và không cho biết giá sẽ tăng hay giảm.
```

Đề xuất của agent: Duyệt nguyên văn hoặc sửa.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 3. Không dự báo hướng

Các mục trong nhóm trả lời câu hỏi gần nhau: no-direction, no-direction-glossary. Nên quyết cùng lúc để không phục vụ hai cách nói khác nhau.

### no-direction@1 — Vì sao không dự báo tăng hay giảm

- Trạng thái: approval; hiển thị: public; hash: `sha256:8310760496aa26a3dd8519c698dbeca251d1c2fda81eaa521017faf945e1bb0e`
- Nguồn: apps/api/src/chat/faq.js#FAQ @89fdfe3; AI_Core:ai_core/models/rangecast/rangecast.py @08f7c88

```text
Mô hình hiện tại chỉ ước lượng giá có thể đi xa bao nhiêu sau 2 hoặc 5 phiên, dưới dạng một dải giá; nó không dự báo chiều tăng hay giảm. Vì vậy hệ thống không hiện nhãn Tăng/Đi ngang/Giảm hay xác suất, độ tin cậy cho từng hướng.
```

Đề xuất của agent: Duyệt nguyên văn hoặc sửa.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### no-direction-glossary@1 — Không có Tăng/Đi ngang/Giảm (thuật ngữ)

- Trạng thái: approval; hiển thị: public; hash: `sha256:30e14fbf1c1ff8cd5645d32e5562a0351f729c38a8852dad72e46b233f70861e`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3

```text
Mô hình hiện tại không dự báo Tăng/Đi ngang/Giảm, không có xác suất hay độ tin cậy cho từng hướng. Mỗi kỳ hạn T+2/T+5 chỉ có mức biến động và dải giá 80%.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.
- (implementation_definition) Chưa ghi nơi tính trong code.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 4. Lịch sử dự báo và hit rate

Các mục trong nhóm trả lời câu hỏi gần nhau: forecast-history, hit-rate-glossary. Nên quyết cùng lúc để không phục vụ hai cách nói khác nhau.

### forecast-history@1 — Lịch sử dự báo (Trúng / Trượt)

- Trạng thái: approval; hiển thị: public; hash: `sha256:5dd0abb3447eefd20c1c44bd368905923300916a8b34d045327bf48bce227327`
- Nguồn: apps/api/src/market/repository.js#historyItem,forecastHistory @89fdfe3; apps/web/src/features/symbol-detail/SymbolQuickView.jsx#ForecastHistory @89fdfe3; apps/api/src/chat/assistant.js#forecastHistoryReply @89fdfe3

```text
Lịch sử dự báo trên trang mã chấm từng dải đã đẩy của mô hình đang chạy: giá đóng cửa phiên đích (phiên thứ 2 hoặc 5 sau ngày dữ liệu) nằm trong dải là Trúng, ngoài dải là Trượt, chưa tới phiên đích là Chưa đến hạn. Tỷ lệ Trúng của một mã dựa trên ít dải và dùng giá chưa điều chỉnh, nên không thay cho độ phủ của mô hình.
```

Đề xuất của agent: Duyệt nguyên văn hoặc sửa.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### hit-rate-glossary@1 — Hit rate (thuật ngữ)

- Trạng thái: in_review; hiển thị: public; hash: `sha256:d7f0439441fd635b7dbff58bb1e53981da5297a44362ae1991de98be4bbabb91`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3

```text
Hit rate là tỷ lệ dải đã chứa giá đóng cửa thực tế, trên các dự báo đã đến hạn. Hệ thống chưa có số này cho mô hình đang chạy.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.
- (answer_short) Câu "Hệ thống chưa có số này" mâu thuẫn với web: trang mã đã có "Lịch sử dự báo" chấm Trúng/Trượt từng dải (market.forecastHistory). Bản 2 (nháp) đề xuất câu thay thế.
- (implementation_definition) Chưa ghi nơi tính trong code.

Đề xuất của agent: Không duyệt nguyên văn (D2: "Hệ thống chưa có số này" sai với Lịch sử dự báo trên web). Thay bằng bản 2.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### hit-rate-glossary@2 — Hit rate (thuật ngữ)

- Trạng thái: approval; hiển thị: public; hash: `sha256:d9fb6da79bb5372349a97d65259136ef1fe44029cb9e721f08c1df75f1460599`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3; apps/api/src/market/repository.js#historyItem,forecastHistory @89fdfe3

```text
Hit rate là tỷ lệ dải đã chứa giá đóng cửa thực tế, trên các dự báo đã đến hạn. Trang mã có bảng Lịch sử dự báo chấm từng dải là Trúng hoặc Trượt; số dải của một mã còn ít nên tỷ lệ đó không thay cho độ phủ của mô hình.
```

Khác với hit-rate-glossary@1:

```diff
- Hệ thống chưa có số này cho mô hình đang chạy.
+ Trang mã có bảng Lịch sử dự báo chấm từng dải là Trúng hoặc Trượt; số dải của một mã còn ít nên tỷ lệ đó không thay cho độ phủ của mô hình.
```

Đề xuất của agent: Duyệt nguyên văn hoặc sửa.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 5. Dòng tiền

Các mục trong nhóm trả lời câu hỏi gần nhau: investor-net-flows, flow-divergence. Nên quyết cùng lúc để không phục vụ hai cách nói khác nhau.

### investor-net-flows@1 — Dòng tiền khối ngoại và tự doanh

- Trạng thái: approval; hiển thị: public; hash: `sha256:380029fb82f9d5df1a1b1a2f83ff1253307abe783ea8ddd697fafbd8808accc8`
- Nguồn: apps/api/src/market/netflows.js#flowSignals,investorSignals @89fdfe3; packages/core/src/labels/forecast.js#flowCaption,streakText @89fdfe3; apps/web/src/features/symbol-detail/SymbolQuickView.jsx#FlowsBlock @89fdfe3; AI_Core:ai_core/fusion/stocksense_flows.py @08f7c88

```text
Dòng tiền khối ngoại (nhà đầu tư nước ngoài) và tự doanh (công ty chứng khoán) là giá trị mua trừ bán của từng nhóm, nguồn Finhay. Web hiện ròng 5 và 20 phiên, tỷ lệ ròng 20 phiên (giá trị ròng chia tổng mua và bán) và chuỗi phiên mua hoặc bán ròng liên tiếp. Đây là mô tả dòng tiền đã qua; tự doanh thường có số chậm hơn khối ngoại một ngày.
```

Đề xuất của agent: Duyệt nguyên văn hoặc sửa.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### flow-divergence@1 — Phân kỳ giá và khối ngoại

- Trạng thái: approval; hiển thị: public; hash: `sha256:5c08a9f003e8b91a31f9d06028dbdf1e97014cab53f3e59efe9e575cb8e86cdd`
- Nguồn: apps/api/src/market/netflows.js#flowSignals @89fdfe3; packages/core/src/labels/forecast.js#divergenceText @89fdfe3

```text
Dòng "Giá tăng … trong khi khối ngoại bán ròng" (hoặc ngược lại) hiện khi trong 20 phiên giá đổi ít nhất 2% và tỷ lệ ròng của khối ngoại có độ lớn ít nhất 5% theo chiều ngược lại. Nó chỉ ghi nhận hai số khác chiều, không dự báo giá đảo chiều.
```

Đề xuất của agent: Duyệt nguyên văn hoặc sửa.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 6. Giá vốn bình quân

### average-cost@1 — Giá vốn bình quân

- Trạng thái: in_review; hiển thị: public; hash: `sha256:70c254205d5d7d48d728c94c828efc5d1a0d23d2cae7c5755e1007a3551bceaf`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3

```text
Giá vốn bình quân gia quyền = tổng tiền mua (kèm phí) / tổng khối lượng đang nắm; dùng để tính lãi/lỗ tạm tính trong Portfolio.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.
- (implementation_definition) Chưa ghi nơi tính trong code.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### average-cost@2 — Giá vốn bình quân

- Trạng thái: approval; hiển thị: public; hash: `sha256:74a6e93449264a81df8bd3b2219dcc5c599932b1278a1c781970a5e71e8a7d8e`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @f7c0ba8

```text
Giá vốn bình quân là giá trung bình bạn đã trả cho mỗi cổ phiếu đang nắm giữ, tính cả phí mua.

Công thức: giá vốn bình quân = tổng tiền mua (kèm phí) / tổng số cổ phiếu đang nắm.

Ví dụ (chưa kể phí): mua 1.000 cổ phiếu giá 50.000, rồi mua thêm 1.000 cổ phiếu giá 56.000 thì giá vốn bình quân = (50.000.000 + 56.000.000) / 2.000 = 53.000 đ. Giá thị trường 58.000 thì đang lãi tạm tính 5.000 đ mỗi cổ phiếu.

StockSense dùng giá vốn bình quân để tính lãi/lỗ tạm tính trong Portfolio. Hỏi "giá vốn của tôi" để xem giá vốn các mã bạn đang nắm.
```

Khác với average-cost@1:

```diff
- Giá vốn bình quân gia quyền = tổng tiền mua (kèm phí) / tổng khối lượng đang nắm; dùng để tính lãi/lỗ tạm tính trong Portfolio.
+ Giá vốn bình quân là giá trung bình bạn đã trả cho mỗi cổ phiếu đang nắm giữ, tính cả phí mua.
+ Công thức: giá vốn bình quân = tổng tiền mua (kèm phí) / tổng số cổ phiếu đang nắm.
+ Ví dụ (chưa kể phí): mua 1.000 cổ phiếu giá 50.000, rồi mua thêm 1.000 cổ phiếu giá 56.000 thì giá vốn bình quân = (50.000.000 + 56.000.000) / 2.000 = 53.000 đ.
+ Giá thị trường 58.000 thì đang lãi tạm tính 5.000 đ mỗi cổ phiếu.
+ StockSense dùng giá vốn bình quân để tính lãi/lỗ tạm tính trong Portfolio.
+ Hỏi "giá vốn của tôi" để xem giá vốn các mã bạn đang nắm.
```

Câu hỏi chưa rõ:
- (implementation_definition) Chưa ghi nơi tính trong code.
- (approval) Bản 2 (04/12/2026): giải thích dễ hiểu kèm công thức và ví dụ, số liệu ví dụ tính bằng hàm trong packages/core. Chờ duyệt nguyên văn.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 7. Lô giao dịch

### board-lot@1 — Lô giao dịch

- Trạng thái: in_review; hiển thị: public; hash: `sha256:4a2120d7fa9861c361ba98d625936942853bb29553564446b04a390287bcbb78`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3

```text
Cổ phiếu HOSE/HNX giao dịch theo lô 100 cổ phiếu, nên khối lượng tối đa trong Trade Plan được làm tròn xuống bội số của 100.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.
- (sources) Chưa đối chiếu với văn bản quy chế chính thức của sở giao dịch; code chỉ cho biết StockSenseVN đang tính thế nào.
- (implementation_definition) Chưa ghi nơi tính trong code.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### board-lot@2 — Lô giao dịch

- Trạng thái: approval; hiển thị: public; hash: `sha256:d7e722b20441a965a953f8129f2170b6a525b63f3fc5953ed97a5541c095931c`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @f7c0ba8; packages/core/src/calc/riskReward.js#calculateRiskReward,BOARD_LOT @f7c0ba8

```text
Lô giao dịch (lô chẵn) là đơn vị khối lượng của lệnh thông thường. Cổ phiếu trên HOSE và HNX giao dịch theo lô 100 cổ phiếu, nên khối lượng đặt lệnh thông thường là bội số của 100 (100, 200, 1.000…).

Trong Trade Plan, khối lượng tối đa hệ thống tính ra được làm tròn xuống bội số của 100. Ví dụ tính được 333 cổ phiếu thì khối lượng tối đa là 300.
```

Khác với board-lot@1:

```diff
- Cổ phiếu HOSE/HNX giao dịch theo lô 100 cổ phiếu, nên khối lượng tối đa trong Trade Plan được làm tròn xuống bội số của 100.
+ Lô giao dịch (lô chẵn) là đơn vị khối lượng của lệnh thông thường.
+ Cổ phiếu trên HOSE và HNX giao dịch theo lô 100 cổ phiếu, nên khối lượng đặt lệnh thông thường là bội số của 100 (100, 200, 1.000…).
+ Trong Trade Plan, khối lượng tối đa hệ thống tính ra được làm tròn xuống bội số của 100.
+ Ví dụ tính được 333 cổ phiếu thì khối lượng tối đa là 300.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với văn bản quy chế chính thức của sở giao dịch; code chỉ cho biết StockSenseVN đang tính thế nào.
- (implementation_definition) Chưa ghi nơi tính trong code.
- (approval) Bản 2 (04/12/2026): giải thích dễ hiểu kèm công thức và ví dụ, số liệu ví dụ tính bằng hàm trong packages/core. Chờ duyệt nguyên văn.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 8. Giá trần

### ceiling-price@1 — Giá trần

- Trạng thái: in_review; hiển thị: public; hash: `sha256:cee271a38584bf450bd1abf7efcd6943c200a75d6b16d6985d8c6dd3aed7e0e7`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3; packages/core/src/market/priceBoard.js#PRICE_BAND_PERCENT,tickSize,priceLimits @89fdfe3

```text
Giá trần là mức giá cao nhất được đặt trong phiên: tham chiếu × (1 + biên độ), làm tròn theo bước giá. Trên bảng giá, giá trần màu tím.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.
- (sources) Chưa đối chiếu với văn bản quy chế chính thức của sở giao dịch; code chỉ cho biết StockSenseVN đang tính thế nào.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### ceiling-price@2 — Giá trần

- Trạng thái: approval; hiển thị: public; hash: `sha256:84089e998c58854ef2589c5bdc28e2f89557bb3be5bf8ab7c3433e860860d835`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @f7c0ba8; packages/core/src/market/priceBoard.js#PRICE_BAND_PERCENT,tickSize,priceLimits @f7c0ba8; packages/core/src/market/priceBoard.js#PRICE_BAND_PERCENT,tickSize,referencePrice,priceLimits @f7c0ba8

```text
Giá trần là mức giá cao nhất được đặt lệnh trong phiên; không có giao dịch nào khớp cao hơn giá trần.

Cách tính: giá tham chiếu × (1 + biên độ), rồi làm tròn xuống theo bước giá để không vượt biên độ. Biên độ: HOSE 7%, HNX 10%, UPCoM 15%.

Ví dụ trên HOSE, giá tham chiếu 56.000: 56.000 × 1,07 = 59.920, làm tròn xuống bước 100 đ thành giá trần 59.900.

"Tăng trần" là khi giá khớp đúng bằng giá trần. Trên bảng giá, giá trần màu tím.
```

Khác với ceiling-price@1:

```diff
- Giá trần là mức giá cao nhất được đặt trong phiên: tham chiếu × (1 + biên độ), làm tròn theo bước giá.
+ Giá trần là mức giá cao nhất được đặt lệnh trong phiên; không có giao dịch nào khớp cao hơn giá trần.
+ Cách tính: giá tham chiếu × (1 + biên độ), rồi làm tròn xuống theo bước giá để không vượt biên độ.
+ Biên độ: HOSE 7%, HNX 10%, UPCoM 15%.
+ Ví dụ trên HOSE, giá tham chiếu 56.000: 56.000 × 1,07 = 59.920, làm tròn xuống bước 100 đ thành giá trần 59.900.
+ "Tăng trần" là khi giá khớp đúng bằng giá trần.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với văn bản quy chế chính thức của sở giao dịch; code chỉ cho biết StockSenseVN đang tính thế nào.
- (approval) Bản 2 (04/12/2026): giải thích dễ hiểu kèm công thức và ví dụ, số liệu ví dụ tính bằng hàm trong packages/core. Chờ duyệt nguyên văn.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 9. Ngân hàng thương mại cổ phần Á Châu

### company-acb@1 — Ngân hàng thương mại cổ phần Á Châu

- Trạng thái: approval; hiển thị: public; hash: `sha256:87b96f5a75242c3cb3d8c80d8802ca77d0b6ed46b7c85fb875baed50f50ea431`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2024/BCTN/VN/ACB_Baocaothuongnien_2024.pdf @Báo cáo thường niên 2024; https://static2.vietstock.vn/data/HOSE/2024/BCTN/VN/ACB_Baocaothuongnien_2024.pdf @Báo cáo thường niên 2024; https://static2.vietstock.vn/data/HOSE/2024/BCTN/VN/ACB_Baocaothuongnien_2024.pdf @Báo cáo thường niên 2024

```text
Ngân hàng thương mại cổ phần Á Châu (mã ACB). Thành lập: 24/4/1993 (giấy phép thành lập); hoạt động từ 04/6/1993. Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 09/12/2020 (chuyển từ HNX, nơi cổ phiếu giao dịch từ 21/11/2006). Theo Báo cáo thường niên 2024 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2024).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.
- (answer_short) PDF không có lớp văn bản dùng được; trích dẫn lấy qua OCR và đã đối chiếu bằng ảnh trang.
- (answer_short) Mục 'Ngành nghề kinh doanh' của báo cáo thường niên 2024 chỉ dẫn sang thuyết minh 'Thành lập và hoạt động' của Báo cáo tài chính hợp nhất 2024, không có trong tài liệu này; chưa ghi lĩnh vực.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 10. Ngân hàng Thương mại Cổ phần Đầu tư và Phát triển Việt Nam

### company-bid@1 — Ngân hàng Thương mại Cổ phần Đầu tư và Phát triển Việt Nam

- Trạng thái: approval; hiển thị: public; hash: `sha256:e130549a91a1454ca81a7f6063aab68f00002b14e3c2fd948cab707e4201f533`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/BID_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/BID_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/BID_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/BID_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Ngân hàng Thương mại Cổ phần Đầu tư và Phát triển Việt Nam (mã BID). Thành lập: 26/04/1957 (với tên Ngân hàng Kiến thiết Việt Nam). Niêm yết trên sàn chứng khoán (báo cáo không nêu tên sàn): 24/01/2014. Lĩnh vực: giao dịch ngân hàng thương mại. Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (answer_short) Báo cáo thường niên chỉ ghi niêm yết trên "sàn chứng khoán", không nêu tên sàn; cần nguồn HOSE để ghi tên sàn.
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 11. Công ty cổ phần Lọc hóa dầu Bình Sơn

### company-bsr@1 — Công ty cổ phần Lọc hóa dầu Bình Sơn

- Trạng thái: approval; hiển thị: public; hash: `sha256:031f7ff1d1a48f7f8a7129e5958f38376a7cf59b2c49df276b7d02a483de93f4`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/BSR_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/BSR_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/BSR_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/BSR_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Công ty cổ phần Lọc hóa dầu Bình Sơn (mã BSR). Thành lập: 09/05/2008 (khi đó là Công ty TNHH một thành viên Lọc Hóa dầu Bình Sơn). Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 2024. Lĩnh vực: lọc – hóa dầu; quản lý và vận hành Nhà máy lọc dầu Dung Quất. Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.
- (answer_short) Nội dung tham khảo (nguồn tổng hợp, chưa kiểm) ghi niêm yết HOSE ngày 17/01/2025 và đổi tên thành 'Công ty Cổ phần - Tổng Công ty Lọc Hóa dầu Việt Nam' ngày 09/05/2026; báo cáo thường niên 2025 ghi năm niêm yết 2024 và chưa có tên mới. Cần đối chiếu công bố của HOSE và nghị quyết đổi tên.
- (answer_short) Báo cáo chỉ ghi tháng hoặc năm (không có ngày cụ thể) cho một số mốc.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 12. Ngân hàng Thương mại Cổ phần Công Thương Việt Nam

### company-ctg@1 — Ngân hàng Thương mại Cổ phần Công Thương Việt Nam

- Trạng thái: approval; hiển thị: public; hash: `sha256:305887389d5faf375a9f8ea5d501a92fb66f1bbc003e5f2966661ae8f7854a3b`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/CTG_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/CTG_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/CTG_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/CTG_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Ngân hàng Thương mại Cổ phần Công Thương Việt Nam (mã CTG). Thành lập: 1988 (khi đó có tên Ngân hàng Công Thương). Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 2009. Lĩnh vực: huy động vốn, cấp tín dụng, dịch vụ thanh toán và ngân quỹ, ngoại hối, sản phẩm phái sinh, lưu ký chứng khoán. Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.
- (answer_short) Báo cáo chỉ ghi tháng hoặc năm (không có ngày cụ thể) cho một số mốc.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 13. Công ty Cổ phần FPT

### company-fpt@1 — Công ty Cổ phần FPT

- Trạng thái: approval; hiển thị: public; hash: `sha256:fed2a52c0e7f9a910980d58357f734f0fc8fbc83f2e721d8178bfaed5e89ed34`
- Nguồn: https://bctn2025.fpt.com/wp-content/uploads/2026/04/BCTN-2025.pdf @Báo cáo thường niên 2025; https://bctn2025.fpt.com/wp-content/uploads/2026/04/BCTN-2025.pdf @Báo cáo thường niên 2025; https://bctn2025.fpt.com/wp-content/uploads/2026/04/BCTN-2025.pdf @Báo cáo thường niên 2025; https://bctn2025.fpt.com/wp-content/uploads/2026/04/BCTN-2025.pdf @Báo cáo thường niên 2025; https://bctn2025.fpt.com/wp-content/uploads/2026/04/BCTN-2025.pdf @Báo cáo thường niên 2025

```text
Công ty Cổ phần FPT (mã FPT). Thành lập: 13/09/1988. Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 13/12/2006. Lĩnh vực: Công nghệ, Viễn thông và Giáo dục. Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 14. Tổng Công ty Khí Việt Nam - CTCP

### company-gas@1 — Tổng Công ty Khí Việt Nam - CTCP

- Trạng thái: approval; hiển thị: public; hash: `sha256:520807f50ef719d6e309914d12e37b3eb22098571ea05b0dd0b86e966017fd95`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/GAS_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/GAS_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/GAS_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/GAS_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Tổng Công ty Khí Việt Nam - CTCP (mã GAS). Thành lập: 09/1990 (Công ty Khí đốt). Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 05/2012. Lĩnh vực: thu gom, vận chuyển, tàng trữ, chế biến và kinh doanh khí và sản phẩm khí (khí khô, LNG, CNG, LPG, condensate). Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.
- (answer_short) PDF không có lớp văn bản dùng được; trích dẫn lấy qua OCR và đã đối chiếu bằng ảnh trang.
- (answer_short) Báo cáo chỉ ghi tháng hoặc năm (không có ngày cụ thể) cho một số mốc.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 15. Tập đoàn Công nghiệp Cao su Việt Nam - Công ty cổ phần

### company-gvr@1 — Tập đoàn Công nghiệp Cao su Việt Nam - Công ty cổ phần

- Trạng thái: approval; hiển thị: public; hash: `sha256:d3c13e351fd7c3225dbd22dd49fb98ec676c3cf606432ac35555d38ab8ff420a`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/GVR_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/GVR_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/GVR_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/GVR_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Tập đoàn Công nghiệp Cao su Việt Nam - Công ty cổ phần (mã GVR). Thành lập: tiền thân 1975; Tập đoàn thành lập 2006. Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 31/07/2020. Lĩnh vực: trồng, khai thác, chế biến và kinh doanh cao su; chế biến gỗ; khu công nghiệp; năng lượng; dịch vụ. Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 16. Ngân hàng Thương mại Cổ phần Lộc Phát Việt Nam

### company-lpb@1 — Ngân hàng Thương mại Cổ phần Lộc Phát Việt Nam

- Trạng thái: approval; hiển thị: public; hash: `sha256:9e8e7a5f73bcec291d10ecd3ac7bbbcf522c1165c2b5018ffb29f437e446d861`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/LPB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/LPB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/LPB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/LPB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Ngân hàng Thương mại Cổ phần Lộc Phát Việt Nam (mã LPB). Thành lập: 28/3/2008 (với tên Ngân hàng TMCP Liên Việt). Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 9/11/2020. Lĩnh vực: huy động vốn, hoạt động tín dụng, dịch vụ thanh toán và ngân quỹ, tham gia thị trường tiền tệ. Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.
- (answer_short) PDF không có lớp văn bản dùng được; trích dẫn lấy qua OCR và đã đối chiếu bằng ảnh trang.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 17. Ngân hàng thương mại cổ phần Quân đội

### company-mbb@1 — Ngân hàng thương mại cổ phần Quân đội

- Trạng thái: approval; hiển thị: public; hash: `sha256:6e34427e8dcc5d85dc211609a79cd04e53915bf907944090970deed629fcbfe8`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MBB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MBB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MBB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MBB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Ngân hàng thương mại cổ phần Quân đội (mã MBB). Thành lập: 04/11/1994. Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 2011. Lĩnh vực: các loại hình của ngân hàng thương mại: huy động vốn, cấp tín dụng, dịch vụ thanh toán và ngân quỹ. Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.
- (answer_short) Báo cáo chỉ ghi tháng hoặc năm (không có ngày cụ thể) cho một số mốc.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 18. Công ty Cổ phần Hàng tiêu dùng Masan

### company-mch@1 — Công ty Cổ phần Hàng tiêu dùng Masan

- Trạng thái: approval; hiển thị: public; hash: `sha256:a1275050899149fd168b61f032b19dd4f4b4ee01f397791a12b4ffa026bd8e1a`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MCH_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MCH_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MCH_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MCH_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Công ty Cổ phần Hàng tiêu dùng Masan (mã MCH). Thành lập: 2000 (thành lập dưới hình thức công ty cổ phần). Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 25/12/2025. Lĩnh vực: mua bán thực phẩm; đồ uống không cồn, nước khoáng; sản phẩm chăm sóc cá nhân và gia đình. Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.
- (answer_short) Nội dung tham khảo (nguồn tổng hợp, chưa kiểm) ghi thành lập 20/06/1996; báo cáo thường niên 2025 ghi thành lập dưới hình thức công ty cổ phần từ năm 2000 (GCN ĐKDN cấp ngày 31/5/2000). Chưa rõ 1996 là mốc của pháp nhân nào.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 19. Công ty Cổ phần Tập đoàn Masan

### company-msn@1 — Công ty Cổ phần Tập đoàn Masan

- Trạng thái: approval; hiển thị: public; hash: `sha256:4c9296b18ae69dd4020c218caf80da1c646ecc54cc4484ea36107ba32b83207c`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MSN_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MSN_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MSN_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MSN_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Công ty Cổ phần Tập đoàn Masan (mã MSN). Thành lập: 11/2004 (với tên Công ty Cổ phần Hàng Hải Ma San). Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 05/11/2009. Lĩnh vực: tiêu dùng - bán lẻ (Masan Consumer, WinCommerce). Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 20. Công ty Cổ phần Đầu tư Thế Giới Di Động

### company-mwg@1 — Công ty Cổ phần Đầu tư Thế Giới Di Động

- Trạng thái: approval; hiển thị: public; hash: `sha256:d56b547046aedb19b043a487c60c12116cde1038964b63dbe1ef980aca1e217a`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MWG_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MWG_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MWG_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MWG_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/MWG_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Công ty Cổ phần Đầu tư Thế Giới Di Động (mã MWG). Thành lập: 03/2004 (Công ty TNHH Thế Giới Di Động). Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 14/07/2014. Lĩnh vực: bán lẻ điện thoại di động, laptop, phụ kiện, thiết bị công nghệ (Thegioididong.com) và điện tử, điện lạnh, gia dụng (Điện máy XANH). Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 21. Tập đoàn Xăng dầu Việt Nam

### company-plx@1 — Tập đoàn Xăng dầu Việt Nam

- Trạng thái: approval; hiển thị: public; hash: `sha256:1c1dad0ecd3096ee0f3f74dcba3431f255cc9bbf283d261df78c95d7f02ed021`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/PLX_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/PLX_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/PLX_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/PLX_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Tập đoàn Xăng dầu Việt Nam (mã PLX). Thành lập: 1956 (Tổng công ty Xăng dầu mỡ). Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 2017. Lĩnh vực: xuất nhập khẩu và kinh doanh xăng dầu. Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.
- (answer_short) Báo cáo chỉ ghi tháng hoặc năm (không có ngày cụ thể) cho một số mốc.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 22. Ngân hàng Thương mại Cổ phần Đông Nam Á

### company-ssb@1 — Ngân hàng Thương mại Cổ phần Đông Nam Á

- Trạng thái: approval; hiển thị: public; hash: `sha256:74f857c4508d28fd92d04eab28c98ce3e82454ae4d4e626eba3c3de960fae5e9`
- Nguồn: https://cloud-cdn.seabank.com.vn/seabank-web/SB-BCTN-2025-view-upnew.pdf @Báo cáo thường niên 2025; https://cloud-cdn.seabank.com.vn/seabank-web/SB-BCTN-2025-view-upnew.pdf @Báo cáo thường niên 2025; https://cloud-cdn.seabank.com.vn/seabank-web/SB-BCTN-2025-view-upnew.pdf @Báo cáo thường niên 2025; https://cloud-cdn.seabank.com.vn/seabank-web/SB-BCTN-2025-view-upnew.pdf @Báo cáo thường niên 2025

```text
Ngân hàng Thương mại Cổ phần Đông Nam Á (mã SSB). Thành lập: 24/3/1994 (tiền thân: Ngân hàng TMCP Hải Phòng). Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 2021. Lĩnh vực: nhận tiền gửi, phát hành chứng chỉ tiền gửi, cấp tín dụng (cho vay, chiết khấu, bảo lãnh, thẻ tín dụng, bao thanh toán, thư tín dụng). Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (answer_short) Báo cáo chỉ ghi tháng hoặc năm (không có ngày cụ thể) cho một số mốc.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 23. Công ty Cổ phần Chứng khoán SSI

### company-ssi@1 — Công ty Cổ phần Chứng khoán SSI

- Trạng thái: approval; hiển thị: public; hash: `sha256:8d07ba152e98ef5c68cd5ab0d14a0b4b1e017a1f6ebc08457a508dbee0aaae88`
- Nguồn: https://www.ssi.com.vn/upload/files/IR/Reports/SSI_BCTN2025_VN.pdf @Báo cáo thường niên 2025; https://www.ssi.com.vn/upload/files/IR/Reports/SSI_BCTN2025_VN.pdf @Báo cáo thường niên 2025; https://www.ssi.com.vn/upload/files/IR/Reports/SSI_BCTN2025_VN.pdf @Báo cáo thường niên 2025; https://www.ssi.com.vn/upload/files/IR/Reports/SSI_BCTN2025_VN.pdf @Báo cáo thường niên 2025

```text
Công ty Cổ phần Chứng khoán SSI (mã SSI). Thành lập: 30/12/1999. Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 10/2007. Lĩnh vực: dịch vụ chứng khoán, nguồn vốn và kinh doanh tài chính, ngân hàng đầu tư, quản lý quỹ. Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (answer_short) Báo cáo chỉ ghi tháng hoặc năm (không có ngày cụ thể) cho một số mốc.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 24. Ngân hàng Thương mại Cổ phần Sài Gòn Thương Tín

### company-stb@1 — Ngân hàng Thương mại Cổ phần Sài Gòn Thương Tín

- Trạng thái: approval; hiển thị: public; hash: `sha256:ba7f18f6259d9bb7cbe2315daa7f06aab27d71f8cb31b266d2293b7986f7d6d8`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/STB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/STB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/STB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/STB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/STB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Ngân hàng Thương mại Cổ phần Sài Gòn Thương Tín (mã STB). Thành lập: 1991. Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 2006. Lĩnh vực: huy động vốn, cho vay, thanh toán quốc tế, tài trợ xuất nhập khẩu, thẻ, ngân hàng điện tử, kiều hối, ngoại tệ, bao thanh toán. Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.
- (answer_short) Báo cáo chỉ ghi tháng hoặc năm (không có ngày cụ thể) cho một số mốc.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 25. Ngân hàng Thương mại Cổ phần Kỹ Thương Việt Nam

### company-tcb@1 — Ngân hàng Thương mại Cổ phần Kỹ Thương Việt Nam

- Trạng thái: approval; hiển thị: public; hash: `sha256:87173eb1e8b10c4c8fa30e3bfe9b925d347af29099b1f363ee4f98ea99cfdefe`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/TCB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/TCB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/TCB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/TCB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Ngân hàng Thương mại Cổ phần Kỹ Thương Việt Nam (mã TCB). Thành lập: 1993. Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 2018. Lĩnh vực: huy động tiền gửi, cấp tín dụng, thanh toán và ngân quỹ, đầu tư, kinh doanh ngoại tệ. Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.
- (answer_short) Báo cáo chỉ ghi tháng hoặc năm (không có ngày cụ thể) cho một số mốc.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 26. Công ty Cổ phần Chứng khoán Kỹ Thương

### company-tcx@1 — Công ty Cổ phần Chứng khoán Kỹ Thương

- Trạng thái: approval; hiển thị: public; hash: `sha256:7fe2facc2b2fbc112da4ef265ec6b25023ad4c05c3bd8fae6bd885e8a930b380`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/TCX_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/TCX_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/TCX_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/TCX_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Công ty Cổ phần Chứng khoán Kỹ Thương (mã TCX). Thành lập: 2008. Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 21/10/2025. Lĩnh vực: dịch vụ tài chính và thị trường vốn: môi giới, tự doanh, tư vấn đầu tư và bảo lãnh phát hành chứng khoán. Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.
- (answer_short) Báo cáo chỉ ghi tháng hoặc năm (không có ngày cụ thể) cho một số mốc.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 27. Ngân hàng Thương mại Cổ phần Ngoại thương Việt Nam

### company-vcb@1 — Ngân hàng Thương mại Cổ phần Ngoại thương Việt Nam

- Trạng thái: approval; hiển thị: public; hash: `sha256:8cb4247b1fbe42d53dd1a7d2feadc637f3f758531c15b594ab893b429cf11397`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2024/BCTN/VN/VCB_Baocaothuongnien_2024.pdf @Báo cáo thường niên 2024; https://static2.vietstock.vn/data/HOSE/2024/BCTN/VN/VCB_Baocaothuongnien_2024.pdf @Báo cáo thường niên 2024; https://static2.vietstock.vn/data/HOSE/2024/BCTN/VN/VCB_Baocaothuongnien_2024.pdf @Báo cáo thường niên 2024; https://static2.vietstock.vn/data/HOSE/2024/BCTN/VN/VCB_Baocaothuongnien_2024.pdf @Báo cáo thường niên 2024

```text
Ngân hàng Thương mại Cổ phần Ngoại thương Việt Nam (mã VCB). Thành lập: 01/04/1963 (tiền thân: Sở Quản lý Ngoại hối Trung ương). Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 30/6/2009. Lĩnh vực: huy động vốn, cho vay, chiết khấu giấy tờ có giá, phát hành thẻ tín dụng và các dịch vụ ngân hàng. Theo Báo cáo thường niên 2024 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2024).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 28. Công ty Cổ phần Vinhomes

### company-vhm@1 — Công ty Cổ phần Vinhomes

- Trạng thái: approval; hiển thị: public; hash: `sha256:633962f1b942e0fc9a8e6f68501182a17de757e5584482163436d36f0f38c9b3`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VHM_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VHM_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VHM_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VHM_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Công ty Cổ phần Vinhomes (mã VHM). Thành lập: 2008 (tiền thân: Công ty Cổ phần Đô thị BIDV – PP). Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 2018. Lĩnh vực: phát triển bất động sản. Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.
- (answer_short) Báo cáo chỉ ghi tháng hoặc năm (không có ngày cụ thể) cho một số mốc.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 29. Ngân hàng Thương mại Cổ phần Quốc tế Việt Nam

### company-vib@1 — Ngân hàng Thương mại Cổ phần Quốc tế Việt Nam

- Trạng thái: approval; hiển thị: public; hash: `sha256:080cfab0c600baf6deaf9c0664df4e51fd7590a526bcdfb3b70d5ef721563c11`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VIB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VIB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VIB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VIB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Ngân hàng Thương mại Cổ phần Quốc tế Việt Nam (mã VIB). Thành lập: 18/09/1996. Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 2020. Lĩnh vực: nhận tiền gửi, phát hành chứng chỉ tiền gửi, cấp tín dụng, tài khoản và dịch vụ thanh toán. Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.
- (answer_short) PDF không có lớp văn bản dùng được; trích dẫn lấy qua OCR và đã đối chiếu bằng ảnh trang.
- (answer_short) Báo cáo chỉ ghi tháng hoặc năm (không có ngày cụ thể) cho một số mốc.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 30. Tập đoàn Vingroup - Công ty CP

### company-vic@1 — Tập đoàn Vingroup - Công ty CP

- Trạng thái: approval; hiển thị: public; hash: `sha256:f53a7d82df2032ec9dc693b4cbab925680a8f7d1e08e10314455591f8df435e7`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VIC_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VIC_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VIC_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VIC_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Tập đoàn Vingroup - Công ty CP (mã VIC). Thành lập: tiền thân 1993 (Technocom, Ukraine); hoạt động dưới mô hình Tập đoàn từ 01/2012. Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 2007. Lĩnh vực: công nghệ - công nghiệp, thương mại dịch vụ, hạ tầng, năng lượng xanh, văn hóa, thiện nguyện xã hội. Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.
- (answer_short) PDF không có lớp văn bản dùng được; trích dẫn lấy qua OCR và đã đối chiếu bằng ảnh trang.
- (answer_short) Báo cáo chỉ ghi tháng hoặc năm (không có ngày cụ thể) cho một số mốc.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 31. Công ty Cổ phần Sữa Việt Nam

### company-vnm@1 — Công ty Cổ phần Sữa Việt Nam

- Trạng thái: approval; hiển thị: public; hash: `sha256:30ac8a0ee8606df74108b60c317d6fe08523a9bbb99766bb841890589ca84f48`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VNM_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VNM_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VNM_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VNM_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Công ty Cổ phần Sữa Việt Nam (mã VNM). Thành lập: 1976 (với tên Công ty Sữa – Cà Phê Miền Nam). Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 2006. Lĩnh vực: sữa. Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.
- (answer_short) Báo cáo không có mục 'Ngành nghề kinh doanh'; lĩnh vực chỉ dựa trên câu tự giới thiệu 'doanh nghiệp sữa'.
- (answer_short) Báo cáo chỉ ghi tháng hoặc năm (không có ngày cụ thể) cho một số mốc.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 32. Ngân hàng Thương mại Cổ phần Việt Nam Thịnh Vượng

### company-vpb@1 — Ngân hàng Thương mại Cổ phần Việt Nam Thịnh Vượng

- Trạng thái: approval; hiển thị: public; hash: `sha256:27bc6444ba638868008a62cf5dcc006b13eaea9d5c176ef13ad063e3bc380ace`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VPB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VPB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VPB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VPB_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Ngân hàng Thương mại Cổ phần Việt Nam Thịnh Vượng (mã VPB). Thành lập: 12/8/1993. Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 2017. Lĩnh vực: huy động tiền gửi, cho vay, ngoại tệ, tài trợ thương mại, đầu tư chứng khoán và trái phiếu. Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.
- (answer_short) Báo cáo chỉ ghi tháng hoặc năm (không có ngày cụ thể) cho một số mốc.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 33. Công ty Cổ phần Vinpearl

### company-vpl@1 — Công ty Cổ phần Vinpearl

- Trạng thái: approval; hiển thị: public; hash: `sha256:7d5a3ec139faffb0875762425952dbfdbcd987239be158ea88e158a8ce5cebde`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VPL_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VPL_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VPL_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VPL_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Công ty Cổ phần Vinpearl (mã VPL). Thành lập: 26/07/2006 (ngày cấp Giấy chứng nhận đăng ký doanh nghiệp). Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 13/05/2025. Lĩnh vực: dịch vụ lưu trú, vui chơi giải trí, nhà hàng và khu ẩm thực. Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.
- (answer_short) Nội dung tham khảo (nguồn tổng hợp, chưa kiểm) ghi thành lập 25/07/2001; báo cáo thường niên 2025 (thuyết minh BCTC) ghi GCN ĐKDN cấp ngày 26/7/2006. Chưa rõ 2001 là mốc của pháp nhân nào.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 34. Công ty Cổ phần Vincom Retail

### company-vre@1 — Công ty Cổ phần Vincom Retail

- Trạng thái: approval; hiển thị: public; hash: `sha256:f65237951d1d6e6fa365254f45a4e040d9fa7272b48431518d3a37ecc84a452d`
- Nguồn: https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VRE_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VRE_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VRE_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025; https://static2.vietstock.vn/data/HOSE/2025/BCTN/VN/VRE_Baocaothuongnien_2025.pdf @Báo cáo thường niên 2025

```text
Công ty Cổ phần Vincom Retail (mã VRE). Thành lập: 11/04/2012 (khi đó là Công ty TNHH Vincom Retail). Niêm yết trên Sở Giao dịch Chứng khoán TP. Hồ Chí Minh (HOSE): 06/11/2017. Lĩnh vực: đầu tư, phát triển trung tâm thương mại cho thuê và bất động sản để bán. Theo Báo cáo thường niên 2025 của công ty; thông tin có thể đã thay đổi sau thời điểm đó. Đây không phải đánh giá hay khuyến nghị về cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với trang công bố của HOSE: trang HOSE dựng bằng JavaScript và API không công khai nên agent không đọc được (2026-12-04).
- (effective_from) Chưa ghi ngày công bố chính xác của báo cáo; effective_from đặt theo kỳ báo cáo (31/12/2025).
- (sources) Nguồn là bản PDF báo cáo thường niên do Vietstock lưu, không tải từ trang của công ty; cần đối chiếu với bản trên trang quan hệ nhà đầu tư nếu chủ dự án yêu cầu.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 35. Nguồn dữ liệu của StockSense

### data-sources@1 — Nguồn dữ liệu của StockSense

- Trạng thái: draft; hiển thị: public; hash: `sha256:498b0f22b566064c64831be30abe2b2823ec3e69f52000702cc19b978ebcbf4f`
- Nguồn: apps/api/src/chat/assistant.js#price @89fdfe3; packages/core/src/labels/forecast.js#flowCaption @89fdfe3; apps/api/src/market/interbank.js @89fdfe3; apps/api/src/chat/news-links.js#NEWS_LINK_HOSTS @89fdfe3

```text
Giá cuối ngày lấy từ SSI. Dải giá, mức biến động và mức 20/50/80 do mô hình AI_Core tính. Dòng tiền khối ngoại, tự doanh và lãi suất liên ngân hàng lấy từ Finhay qua AI_Core. Tin tức lấy từ các trang tin hệ thống thu, chấm cảm xúc bằng mô hình của AI_Core; chat chỉ mở link bài gốc của cafef.vn và vietstock.vn.
```

Câu hỏi chưa rõ:
- (sources) Chưa có văn bản cho biết điều khoản sử dụng dữ liệu SSI/Finhay cho phép nêu tên nguồn với khách; cần chủ dự án xác nhận.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 36. Trạng thái dữ liệu: Đầy đủ, Dữ liệu cũ, Thiếu tin, dự báo cũ

### data-status@1 — Trạng thái dữ liệu: Đầy đủ, Dữ liệu cũ, Thiếu tin, dự báo cũ

- Trạng thái: draft; hiển thị: public; hash: `sha256:59065f2a6a01063e50146dda6dee00e919340cb393baad3247ae33602d5df353`
- Nguồn: apps/api/src/market/repository.js#symbol (dataFlags, dataStatus) @89fdfe3; apps/web/src/features/symbol-detail/SymbolDetailPage.jsx#DataStatusChips @89fdfe3; apps/api/src/market/repository.js#forecastJoin @89fdfe3; apps/api/src/market/session-band.js#forecastState @89fdfe3

```text
Trên trang mã: "Đầy đủ" nghĩa là giá đã có phiên mới nhất và có tin trong khoảng ngày mặc định. "Dữ liệu cũ" là giá của mã chưa có phiên mới nhất của thị trường. "Thiếu tin" là không có bài nào trong khoảng ngày đã kiểm. "Chưa theo dõi tin" là hệ thống không thu tin cho mã đó. Dự báo "cũ" là dự báo gần nhất (tối đa 7 ngày, cùng mô hình) khi mã không có trong lô mới nhất; luôn ghi kèm ngày.
```

Đề xuất của agent: Duyệt nguyên văn hoặc sửa.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 37. Giá sàn

### floor-price@1 — Giá sàn

- Trạng thái: in_review; hiển thị: public; hash: `sha256:ecfe86e94d52eadae3cdf9978f949295bb2d5f496aa4f89d3bb435753f993e6e`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3; packages/core/src/market/priceBoard.js#PRICE_BAND_PERCENT,tickSize,priceLimits @89fdfe3

```text
Giá sàn là mức giá thấp nhất được đặt trong phiên: tham chiếu × (1 − biên độ), làm tròn theo bước giá. Trên bảng giá, giá sàn màu xanh lam.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.
- (sources) Chưa đối chiếu với văn bản quy chế chính thức của sở giao dịch; code chỉ cho biết StockSenseVN đang tính thế nào.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### floor-price@2 — Giá sàn

- Trạng thái: approval; hiển thị: public; hash: `sha256:e8eeff6dcf4cee67f8158f9ba0cea031719137a62cf054979e16a02d8575fc30`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @f7c0ba8; packages/core/src/market/priceBoard.js#PRICE_BAND_PERCENT,tickSize,priceLimits @f7c0ba8; packages/core/src/market/priceBoard.js#PRICE_BAND_PERCENT,tickSize,referencePrice,priceLimits @f7c0ba8

```text
Giá sàn là mức giá thấp nhất được đặt lệnh trong phiên; không có giao dịch nào khớp thấp hơn giá sàn.

Cách tính: giá tham chiếu × (1 − biên độ), rồi làm tròn lên theo bước giá để không vượt biên độ. Biên độ: HOSE 7%, HNX 10%, UPCoM 15%.

Ví dụ trên HOSE, giá tham chiếu 56.000: 56.000 × 0,93 = 52.080, làm tròn lên bước 100 đ thành giá sàn 52.100.

"Giảm sàn" là khi giá khớp đúng bằng giá sàn. Trên bảng giá, giá sàn màu xanh lam.
```

Khác với floor-price@1:

```diff
- Giá sàn là mức giá thấp nhất được đặt trong phiên: tham chiếu × (1 − biên độ), làm tròn theo bước giá.
+ Giá sàn là mức giá thấp nhất được đặt lệnh trong phiên; không có giao dịch nào khớp thấp hơn giá sàn.
+ Cách tính: giá tham chiếu × (1 − biên độ), rồi làm tròn lên theo bước giá để không vượt biên độ.
+ Biên độ: HOSE 7%, HNX 10%, UPCoM 15%.
+ Ví dụ trên HOSE, giá tham chiếu 56.000: 56.000 × 0,93 = 52.080, làm tròn lên bước 100 đ thành giá sàn 52.100.
+ "Giảm sàn" là khi giá khớp đúng bằng giá sàn.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với văn bản quy chế chính thức của sở giao dịch; code chỉ cho biết StockSenseVN đang tính thế nào.
- (approval) Bản 2 (04/12/2026): giải thích dễ hiểu kèm công thức và ví dụ, số liệu ví dụ tính bằng hàm trong packages/core. Chờ duyệt nguyên văn.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 38. Kỳ hạn T+2 và T+5

### horizon-t2-t5@1 — Kỳ hạn T+2 và T+5

- Trạng thái: in_review; hiển thị: public; hash: `sha256:174a783f68de2ea5f0bd2ee92ad8172536bc26a30cef21909954d71d0ceaf83e`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3; packages/core/src/market/calendar.js#addTradingSessions @89fdfe3

```text
T+2 và T+5 là hai kỳ hạn dự báo: 2 và 5 phiên giao dịch sau ngày dữ liệu T (bỏ qua cuối tuần và ngày nghỉ lễ). Với mỗi kỳ hạn, hệ thống cho mức biến động và dải giá 80%, không dự báo chiều tăng giảm.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### horizon-t2-t5@2 — Kỳ hạn T+2 và T+5

- Trạng thái: approval; hiển thị: public; hash: `sha256:1831b89a9ae1b371c5917af5b675e7fd086bab34f5d1a7b3cf2d31682aa59f95`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @65012d2; packages/core/src/market/calendar.js#addTradingSessions @65012d2; packages/core/src/market/calendar.js#addTradingDays @65012d2; packages/core/src/market/settlement.js#DEFAULT_SETTLEMENT_DAYS @65012d2

```text
T+2 và T+5 là hai kỳ hạn dự báo của StockSense. T là phiên dữ liệu (phiên có giá đóng cửa mới nhất mà dự báo dùng); T+2 là phiên giao dịch thứ 2 sau đó, T+5 là phiên thứ 5, bỏ qua thứ Bảy, Chủ nhật và ngày nghỉ lễ.

Ví dụ: dữ liệu phiên thứ Năm 03/12/2026 thì T+2 là thứ Hai 07/12/2026 và T+5 là thứ Năm 10/12/2026.

Với mỗi kỳ hạn, hệ thống cho dải giá 80%, mức biến động và các mức giá 20/50/80% của giá đóng cửa phiên đích; hệ thống không dự báo giá sẽ tăng hay giảm.

Đừng nhầm với "T+2" của chu kỳ thanh toán: cổ phiếu mua ở phiên T về tài khoản sau 2 ngày làm việc. Kỳ hạn T+2 của dự báo chỉ là phiên đích của dự báo. Hỏi "Dự báo T+5 của FPT" để xem dự báo của một mã.
```

Khác với horizon-t2-t5@1:

```diff
- T+2 và T+5 là hai kỳ hạn dự báo: 2 và 5 phiên giao dịch sau ngày dữ liệu T (bỏ qua cuối tuần và ngày nghỉ lễ).
- Với mỗi kỳ hạn, hệ thống cho mức biến động và dải giá 80%, không dự báo chiều tăng giảm.
+ T+2 và T+5 là hai kỳ hạn dự báo của StockSense.
+ T là phiên dữ liệu (phiên có giá đóng cửa mới nhất mà dự báo dùng); T+2 là phiên giao dịch thứ 2 sau đó, T+5 là phiên thứ 5, bỏ qua thứ Bảy, Chủ nhật và ngày nghỉ lễ.
+ Ví dụ: dữ liệu phiên thứ Năm 03/12/2026 thì T+2 là thứ Hai 07/12/2026 và T+5 là thứ Năm 10/12/2026.
+ Với mỗi kỳ hạn, hệ thống cho dải giá 80%, mức biến động và các mức giá 20/50/80% của giá đóng cửa phiên đích; hệ thống không dự báo giá sẽ tăng hay giảm.
+ Đừng nhầm với "T+2" của chu kỳ thanh toán: cổ phiếu mua ở phiên T về tài khoản sau 2 ngày làm việc.
+ Kỳ hạn T+2 của dự báo chỉ là phiên đích của dự báo.
+ Hỏi "Dự báo T+5 của FPT" để xem dự báo của một mã.
```

Câu hỏi chưa rõ:
- (approval) Bản 2 (05/12/2026): giải thích dễ hiểu kèm cách hệ thống xử lý và ví dụ. Chờ duyệt nguyên văn.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 39. Đèn thanh khoản liên ngân hàng

### interbank-liquidity-light@1 — Đèn thanh khoản liên ngân hàng

- Trạng thái: draft; hiển thị: public; hash: `sha256:a74fd616987ccca6059364b0ffdbddff36f79080e5ac974d8a194d80e7f21aea`
- Nguồn: apps/api/src/market/interbank.js#interbankLight @89fdfe3; packages/core/src/labels/forecast.js#LIQUIDITY_TEXT @89fdfe3; apps/web/src/features/market-overview/OverviewPage.jsx @89fdfe3; AI_Core:ai_core/fusion/finhay.py#sync_interbank (HayInsights macro/interbank-rates/vn) @08f7c88

```text
Đèn thanh khoản so lãi suất liên ngân hàng qua đêm mới nhất với các ngày công bố trước đó (tối đa 249 ngày, web ghi số ngày đã dùng): phân vị từ 80 trở lên hiện là "căng", từ 40 trở xuống là "dồi dào", còn lại là mức thường gặp. Hai ngưỡng này là quy tắc hiển thị hiện hành, chưa được kiểm định như tín hiệu; đèn mô tả bối cảnh tiền tệ, không phải tín hiệu cho từng cổ phiếu.
```

Câu hỏi chưa rõ:
- (sources) Dữ liệu lấy từ Finhay/HayInsights (macro/interbank-rates/vn); nguồn mô tả là lãi suất NHNN nhưng chưa đối chiếu với công bố gốc của NHNN. Web ghi "Nguồn: NHNN qua Finhay".

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 40. Journal (nhật ký)

### journal@1 — Journal (nhật ký)

- Trạng thái: in_review; hiển thị: public; hash: `sha256:70ec4af35d194cb5dceb9e7159e0835b7422f89199c9e62858ae9010151ec2ae`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3

```text
Journal là nhật ký quyết định: tự tạo khi bạn đóng Trade Plan, hoặc ghi thủ công; có ghi chú, thẻ, bài học và thống kê theo kỳ.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.
- (implementation_definition) Chưa ghi nơi tính trong code.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### journal@2 — Journal (nhật ký)

- Trạng thái: approval; hiển thị: public; hash: `sha256:27fc4a40832be184d4f376ba46c52c2adc40b25a32756e749ea769549965fdbd`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @65012d2; apps/api/src/journal/repository.js#list,create,stats,periodStats @65012d2; apps/api/src/plans/repository.js#close @65012d2

```text
Journal là nhật ký quyết định giao dịch của bạn, để nhìn lại mình đã làm gì và học được gì.
• Tự tạo khi bạn đóng một Trade Plan: ghi lý do đóng, giá thoát, lãi/lỗ và R thực tế
• Ghi thủ công: mã, tiêu đề, nội dung, thẻ, bài học và ngày quyết định
• Lọc theo thẻ, theo kết quả (lãi, lỗ, hòa vốn) hoặc tìm theo chữ

R thực tế = (giá thoát − giá vào) / (giá vào − giá cắt lỗ). Ví dụ vào 56.000, cắt lỗ 53.000, thoát ở 59.000 thì R thực tế = 3.000 / 3.000 = 1R: bạn lãi đúng bằng mức rủi ro đã đặt.

Thống kê theo tuần, tháng hoặc quý: số kế hoạch đã đóng, số có lãi, lỗ, hòa vốn, và R:R kế hoạch trung bình so với R thực tế trung bình, cho biết bạn thường thoát sớm hay muộn so với kế hoạch. Hỏi "Nhật ký của tôi" để xem nhật ký của bạn.
```

Khác với journal@1:

```diff
- Journal là nhật ký quyết định: tự tạo khi bạn đóng Trade Plan, hoặc ghi thủ công; có ghi chú, thẻ, bài học và thống kê theo kỳ.
+ Journal là nhật ký quyết định giao dịch của bạn, để nhìn lại mình đã làm gì và học được gì.
+ • Tự tạo khi bạn đóng một Trade Plan: ghi lý do đóng, giá thoát, lãi/lỗ và R thực tế
+ • Ghi thủ công: mã, tiêu đề, nội dung, thẻ, bài học và ngày quyết định
+ • Lọc theo thẻ, theo kết quả (lãi, lỗ, hòa vốn) hoặc tìm theo chữ
+ R thực tế = (giá thoát − giá vào) / (giá vào − giá cắt lỗ).
+ Ví dụ vào 56.000, cắt lỗ 53.000, thoát ở 59.000 thì R thực tế = 3.000 / 3.000 = 1R: bạn lãi đúng bằng mức rủi ro đã đặt.
+ Thống kê theo tuần, tháng hoặc quý: số kế hoạch đã đóng, số có lãi, lỗ, hòa vốn, và R:R kế hoạch trung bình so với R thực tế trung bình, cho biết bạn thường thoát sớm hay muộn so với kế hoạch.
+ Hỏi "Nhật ký của tôi" để xem nhật ký của bạn.
```

Câu hỏi chưa rõ:
- (implementation_definition) Chưa ghi nơi tính trong code.
- (approval) Bản 2 (05/12/2026): giải thích dễ hiểu kèm cách hệ thống xử lý và ví dụ. Chờ duyệt nguyên văn.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 41. Mức giá 20% / 50% / 80%

### levels-20-50-80@1 — Mức giá 20% / 50% / 80%

- Trạng thái: draft; hiển thị: public; hash: `sha256:a8427e6777640b5ec0aa94acf1a7a5014c12ffa60c2e9238c656fadee8a5f408`
- Nguồn: AI_Core:ai_core/models/rangecast/levels.py#P,z_levels,level_pcts @08f7c88; packages/core/src/labels/forecast.js#LEVELS_CAPTION,levelPrices @89fdfe3; apps/api/src/market/repository.js#levelsOf @89fdfe3; AI_Core:docs/reports/rangelevels_report.md @08f7c88

```text
Mức 20% / 50% / 80% là ba giá đóng cửa mà, về lâu dài, khoảng 20%, 50% và 80% số phiên đích đóng cửa bằng hoặc thấp hơn mức đó (kiểm trên dữ liệu quá khứ, gộp nhiều giai đoạn; trong từng quý có thể lệch hơn 10 điểm %). Khoảng giữa mức 20% và mức 80% có độ phủ danh nghĩa 60%, hẹp hơn dải 80%. Đây không phải giá mục tiêu hay tín hiệu tăng/giảm.
```

Câu hỏi chưa rõ:
- (interpretation) Nhãn mức 50% trên web đổi trong candidate thành "Mức 50% — trung vị của phân phối giá dự báo" (apps/web/src/components/forecast.jsx#Levels), thay cho "Trung vị lịch sử gần đây". Cần chủ dự án duyệt nhãn này cùng bài.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 42. MACD

### macd@1 — MACD

- Trạng thái: in_review; hiển thị: public; hash: `sha256:20f16a522f557a845dc949dadb19a18465ab22290b12f8bd98b67f7363cba214`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3; packages/core/src/market/indicators.js#rsi,macd,sma,ema @89fdfe3

```text
MACD = EMA12 − EMA26 của giá đóng cửa; đường tín hiệu là EMA9 của MACD; histogram là MACD − tín hiệu. Dùng để mô tả xu hướng và động lượng.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### macd@2 — MACD

- Trạng thái: approval; hiển thị: public; hash: `sha256:3f72c336e65a42d06d0cb2b0cc83b7453bc243c4daf7e480143411acce1a8cd6`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @f7c0ba8; packages/core/src/market/indicators.js#rsi,macd,sma,ema @f7c0ba8; apps/api/src/chat/assistant.js#adjusted @f7c0ba8

```text
MACD (Moving Average Convergence Divergence) mô tả xu hướng và động lượng bằng khoảng cách giữa hai đường trung bình động hàm mũ (EMA) của giá đóng cửa.
• Đường MACD = EMA 12 phiên − EMA 26 phiên
• Đường tín hiệu = EMA 9 phiên của đường MACD
• Histogram = MACD − đường tín hiệu

Ví dụ: EMA12 = 58.400, EMA26 = 57.900 thì MACD = +500: giá gần đây đang cao hơn mức trung bình dài hơn, động lượng nghiêng lên. MACD âm thì ngược lại. Histogram dương và lớn dần nghĩa là động lượng tăng đang mạnh lên.

MACD phản ứng chậm hơn giá. Giá đóng cửa dùng để tính đã được điều chỉnh theo các đợt tách và thưởng cổ phiếu. Đây là mô tả kỹ thuật về giá đã qua, không phải tín hiệu giao dịch. Hỏi "MACD của FPT" để xem giá trị hiện tại.
```

Khác với macd@1:

```diff
- MACD = EMA12 − EMA26 của giá đóng cửa; đường tín hiệu là EMA9 của MACD; histogram là MACD − tín hiệu.
- Dùng để mô tả xu hướng và động lượng.
+ MACD (Moving Average Convergence Divergence) mô tả xu hướng và động lượng bằng khoảng cách giữa hai đường trung bình động hàm mũ (EMA) của giá đóng cửa.
+ • Đường MACD = EMA 12 phiên − EMA 26 phiên
+ • Đường tín hiệu = EMA 9 phiên của đường MACD
+ • Histogram = MACD − đường tín hiệu
+ Ví dụ: EMA12 = 58.400, EMA26 = 57.900 thì MACD = +500: giá gần đây đang cao hơn mức trung bình dài hơn, động lượng nghiêng lên.
+ MACD âm thì ngược lại.
+ Histogram dương và lớn dần nghĩa là động lượng tăng đang mạnh lên.
+ MACD phản ứng chậm hơn giá.
+ Giá đóng cửa dùng để tính đã được điều chỉnh theo các đợt tách và thưởng cổ phiếu.
+ Đây là mô tả kỹ thuật về giá đã qua, không phải tín hiệu giao dịch.
+ Hỏi "MACD của FPT" để xem giá trị hiện tại.
```

Câu hỏi chưa rõ:
- (approval) Bản 2 (04/12/2026): giải thích dễ hiểu kèm công thức và ví dụ, số liệu ví dụ tính bằng hàm trong packages/core. Chờ duyệt nguyên văn.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 43. Độ rộng thị trường

### market-breadth@1 — Độ rộng thị trường

- Trạng thái: in_review; hiển thị: public; hash: `sha256:a93af6c30440b8c58e4f5e5819d21b8bfc724184a37e7bfdcb58927aa25e402a`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3

```text
Độ rộng thị trường là số mã tăng, đứng giá và giảm trong phiên; trên StockSense tính trên các mã đang theo dõi.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.
- (implementation_definition) Chưa ghi nơi tính trong code.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### market-breadth@2 — Độ rộng thị trường

- Trạng thái: approval; hiển thị: public; hash: `sha256:173ebf8ff77c2b85cb4f70c6dfd0b09d8bb7c6d1ca7f6f399026ed9a53cfe135`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @f7c0ba8

```text
Độ rộng thị trường cho biết trong phiên có bao nhiêu mã tăng giá, bao nhiêu mã đứng giá và bao nhiêu mã giảm giá.

Nó bổ sung cho các chỉ số như VN-Index: chỉ số có thể tăng nhờ vài mã vốn hóa lớn trong khi phần lớn các mã giảm. Ví dụ VN-Index tăng nhưng có 10 mã tăng, 5 mã đứng giá và 15 mã giảm thì đà tăng không lan rộng.

Trên StockSense, độ rộng được tính trên các mã hệ thống đang theo dõi, không phải toàn bộ sàn.
```

Khác với market-breadth@1:

```diff
- Độ rộng thị trường là số mã tăng, đứng giá và giảm trong phiên; trên StockSense tính trên các mã đang theo dõi.
+ Độ rộng thị trường cho biết trong phiên có bao nhiêu mã tăng giá, bao nhiêu mã đứng giá và bao nhiêu mã giảm giá.
+ Nó bổ sung cho các chỉ số như VN-Index: chỉ số có thể tăng nhờ vài mã vốn hóa lớn trong khi phần lớn các mã giảm.
+ Ví dụ VN-Index tăng nhưng có 10 mã tăng, 5 mã đứng giá và 15 mã giảm thì đà tăng không lan rộng.
+ Trên StockSense, độ rộng được tính trên các mã hệ thống đang theo dõi, không phải toàn bộ sàn.
```

Câu hỏi chưa rõ:
- (implementation_definition) Chưa ghi nơi tính trong code.
- (approval) Bản 2 (04/12/2026): giải thích dễ hiểu kèm công thức và ví dụ, số liệu ví dụ tính bằng hàm trong packages/core. Chờ duyệt nguyên văn.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 44. Đường trung bình MA20, MA50

### moving-average@1 — Đường trung bình MA20, MA50

- Trạng thái: in_review; hiển thị: public; hash: `sha256:afa9c57da5694ef5128872675079d0daad4b119c34ffedd7ef62720946aad9e3`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3; packages/core/src/market/indicators.js#rsi,macd,sma,ema @89fdfe3

```text
MA20 và MA50 là trung bình giá đóng cửa 20 và 50 phiên gần nhất, giúp nhìn xu hướng ngắn và trung hạn trên biểu đồ nến.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### moving-average@2 — Đường trung bình MA20, MA50

- Trạng thái: approval; hiển thị: public; hash: `sha256:3096b855f5fa5717fd93b000e4bdeab97e57ad23627926ff4487254c1026a86d`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @f7c0ba8; packages/core/src/market/indicators.js#rsi,macd,sma,ema @f7c0ba8; apps/api/src/chat/assistant.js#adjusted @f7c0ba8

```text
Đường trung bình động (MA) là giá đóng cửa trung bình của N phiên gần nhất. Nó làm mượt biến động hằng ngày để dễ nhìn xu hướng.
• MA20: trung bình 20 phiên (khoảng một tháng giao dịch), cho xu hướng ngắn hạn
• MA50: trung bình 50 phiên (khoảng hai tháng rưỡi), cho xu hướng trung hạn

Ví dụ: tổng giá đóng cửa 20 phiên là 1.120.000 thì MA20 = 1.120.000 / 20 = 56.000. Giá đang ở 58.000 nghĩa là cao hơn mức trung bình 20 phiên khoảng 3,6%.

MA càng nhiều phiên thì phản ứng càng chậm. Giá đóng cửa dùng để tính đã được điều chỉnh theo các đợt tách và thưởng cổ phiếu. Đây là mô tả kỹ thuật về giá đã qua, không phải tín hiệu giao dịch.
```

Khác với moving-average@1:

```diff
- MA20 và MA50 là trung bình giá đóng cửa 20 và 50 phiên gần nhất, giúp nhìn xu hướng ngắn và trung hạn trên biểu đồ nến.
+ Đường trung bình động (MA) là giá đóng cửa trung bình của N phiên gần nhất.
+ Nó làm mượt biến động hằng ngày để dễ nhìn xu hướng.
+ • MA20: trung bình 20 phiên (khoảng một tháng giao dịch), cho xu hướng ngắn hạn
+ • MA50: trung bình 50 phiên (khoảng hai tháng rưỡi), cho xu hướng trung hạn
+ Ví dụ: tổng giá đóng cửa 20 phiên là 1.120.000 thì MA20 = 1.120.000 / 20 = 56.000.
+ Giá đang ở 58.000 nghĩa là cao hơn mức trung bình 20 phiên khoảng 3,6%.
+ MA càng nhiều phiên thì phản ứng càng chậm.
+ Giá đóng cửa dùng để tính đã được điều chỉnh theo các đợt tách và thưởng cổ phiếu.
+ Đây là mô tả kỹ thuật về giá đã qua, không phải tín hiệu giao dịch.
```

Câu hỏi chưa rõ:
- (approval) Bản 2 (04/12/2026): giải thích dễ hiểu kèm công thức và ví dụ, số liệu ví dụ tính bằng hàm trong packages/core. Chờ duyệt nguyên văn.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 45. Dòng "Tin 24h" dưới thẻ dự báo

### news-context-line@1 — Dòng "Tin 24h" dưới thẻ dự báo

- Trạng thái: draft; hiển thị: public; hash: `sha256:0a2a4cc55e53a0e4f9bc226edfaa80dd4d41fdebd7f869ff6a41020a90b7e367`
- Nguồn: packages/core/src/labels/forecast.js#newsContext @89fdfe3; apps/api/src/market/repository.js#forecastOf @89fdfe3; AI_Core:ai_core/fusion/news_snapshot.py @08f7c88

```text
Dòng "Tin 24h" cho biết tông chung của tin về mã trong 24 giờ trước mốc dự báo (tích cực, trung tính hay tiêu cực, kèm điểm từ −1 đến +1) và tông đó cùng chiều hay trái chiều với biến động giá trong ngày. Nó không nói tin là nguyên nhân và không dự báo chiều giá.
```

Đề xuất của agent: Duyệt nguyên văn hoặc sửa.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 46. Nhịp tin (Tin đột biến)

### news-pulse@1 — Nhịp tin (Tin đột biến)

- Trạng thái: draft; hiển thị: public; hash: `sha256:a566f55fb492a1278f26382ebeb054e5ee7a91298344eafeec054d81f08482f4`
- Nguồn: apps/api/src/market/nlp-news.js#newsPulse @89fdfe3; apps/api/src/market/repository.js#symbol (pulse) @89fdfe3; apps/web/src/features/symbol-detail/SymbolQuickView.jsx#NewsPulse @89fdfe3

```text
Nhịp tin so số bài viết gắn trực tiếp với mã trong 24 giờ qua với trung bình mỗi ngày của khoảng 30 ngày trước đó; "Tin đột biến" khi có từ 3 bài trở lên và gấp ít nhất 3 lần mức thường. Dòng này cũng cho biết cảm xúc tin 24 giờ tích cực hơn hay tiêu cực hơn trước. Nó đo mức độ được nhắc đến, không đánh giá tác động lên giá.
```

Đề xuất của agent: Duyệt nguyên văn hoặc sửa.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 47. Vì sao trợ lý không khuyến nghị mua/bán

### no-advice-policy@1 — Vì sao trợ lý không khuyến nghị mua/bán

- Trạng thái: draft; hiển thị: public; hash: `sha256:a87129b38b50286e9d40e53c5ecf7f2db31b4857e0a65a7ac36cda50ecf7f40a`
- Nguồn: apps/api/src/chat/assistant.js#ORDER_PATTERNS,OUTPUT_BLOCKLIST,REFUSAL @89fdfe3; docs/superpowers/specs/2026-11-30-stocksense-chat-grounded-revision.md @89fdfe3

```text
Trợ lý StockSense chỉ trả lời về dữ liệu và cách đọc các chỉ số trên web; nó không đưa lệnh, lời khuyên mua hay bán, giá kỳ vọng cho một mã hay tư vấn đầu tư cá nhân. Câu hỏi có kèm yêu cầu tư vấn bị từ chối cả câu; bạn có thể hỏi riêng phần dữ liệu. Mọi thông tin chỉ mang tính tham khảo.
```

Đề xuất của agent: Duyệt nguyên văn hoặc sửa.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 48. Biên độ dao động giá

### price-band-limit@1 — Biên độ dao động giá

- Trạng thái: in_review; hiển thị: public; hash: `sha256:f005d1649f742fc085792fa009f959212d94bbdee54b7c0f0ae65980102429ee`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3; packages/core/src/market/priceBoard.js#PRICE_BAND_PERCENT,tickSize,priceLimits @89fdfe3

```text
Biên độ dao động giá trong ngày: HOSE ±7%, HNX ±10%, UPCoM ±15% so với giá tham chiếu.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.
- (sources) Chưa đối chiếu với văn bản quy chế chính thức của sở giao dịch; code chỉ cho biết StockSenseVN đang tính thế nào.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### price-band-limit@2 — Biên độ dao động giá

- Trạng thái: approval; hiển thị: public; hash: `sha256:9c361118b26ff53035bfdaa24e54871ddd1746878188014db105f7fa66b543b2`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @f7c0ba8; packages/core/src/market/priceBoard.js#PRICE_BAND_PERCENT,tickSize,priceLimits @f7c0ba8; packages/core/src/market/priceBoard.js#PRICE_BAND_PERCENT,tickSize,referencePrice,priceLimits @f7c0ba8

```text
Biên độ dao động là mức tăng hoặc giảm tối đa của giá trong một phiên, tính theo % so với giá tham chiếu:
• HOSE: ±7%
• HNX: ±10%
• UPCoM: ±15%

Giá trần = tham chiếu × (1 + biên độ), giá sàn = tham chiếu × (1 − biên độ), làm tròn theo bước giá về phía giá tham chiếu.

Ví dụ cùng giá tham chiếu 56.000: HOSE từ 52.100 đến 59.900, HNX từ 50.400 đến 61.600, UPCoM từ 47.600 đến 64.400.

Biên độ chỉ giới hạn mức thay đổi trong một phiên; qua nhiều phiên, giá có thể chạm trần hoặc sàn liên tiếp.
```

Khác với price-band-limit@1:

```diff
- Biên độ dao động giá trong ngày: HOSE ±7%, HNX ±10%, UPCoM ±15% so với giá tham chiếu.
+ Biên độ dao động là mức tăng hoặc giảm tối đa của giá trong một phiên, tính theo % so với giá tham chiếu:
+ • HOSE: ±7%
+ • HNX: ±10%
+ • UPCoM: ±15%
+ Giá trần = tham chiếu × (1 + biên độ), giá sàn = tham chiếu × (1 − biên độ), làm tròn theo bước giá về phía giá tham chiếu.
+ Ví dụ cùng giá tham chiếu 56.000: HOSE từ 52.100 đến 59.900, HNX từ 50.400 đến 61.600, UPCoM từ 47.600 đến 64.400.
+ Biên độ chỉ giới hạn mức thay đổi trong một phiên; qua nhiều phiên, giá có thể chạm trần hoặc sàn liên tiếp.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với văn bản quy chế chính thức của sở giao dịch; code chỉ cho biết StockSenseVN đang tính thế nào.
- (approval) Bản 2 (04/12/2026): giải thích dễ hiểu kèm công thức và ví dụ, số liệu ví dụ tính bằng hàm trong packages/core. Chờ duyệt nguyên văn.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 49. Nhãn "Chỉ giá"

### price-only-symbol@1 — Nhãn "Chỉ giá"

- Trạng thái: draft; hiển thị: public; hash: `sha256:051997f4a9cd430c2fa2748da23aa35060600cad10906a36f983833b22c71d12`
- Nguồn: packages/core/src/market/symbolGroups.js#NOT_ANALYSED @89fdfe3; apps/web/src/features/market-overview/OverviewPage.jsx @89fdfe3; apps/api/src/chat/forecast-cards.js#renderCard (not_modelled) @89fdfe3

```text
"Chỉ giá" đánh dấu mã hệ thống đang hiển thị giá nhưng chưa áp dụng mô hình dự báo: không có dải T+2/T+5, mức biến động hay mức giá 20/50/80 cho mã này. Đây là phạm vi của hệ thống, không phải đánh giá về cổ phiếu.
```

Đề xuất của agent: Duyệt nguyên văn hoặc sửa.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 50. Mô hình rangecast (dải giá và mức biến động)

### rangecast-method@1 — Mô hình rangecast (dải giá và mức biến động)

- Trạng thái: draft; hiển thị: internal; hash: `sha256:f2fdc22b402b8993a333817d4c7da31637fd13498371fd7c8b1467fe9df75b96`
- Nguồn: AI_Core:ai_core/models/rangecast/rangecast.py @08f7c88; AI_Core:CLAUDE.md @08f7c88; AI_Core:docs/reports/rangecast31_report.md @08f7c88

```text
Dải giá T+2/T+5 do mô hình rangecast của AI_Core tính: mô hình ước lượng độ lớn dao động giá trong 2 hoặc 5 phiên từ biến động gần đây của mã và của thị trường, rồi lấy khoảng giữa 80% các sai lệch đã quan sát gần đây làm dải. Mô hình không ước lượng chiều tăng giảm.
```

Câu hỏi chưa rõ:
- (visibility) Để internal: chủ dự án quyết định mức chi tiết phương pháp được công bố cho khách (tên mô hình, kiểm định, số mã).

Đề xuất của agent: Giữ internal cho tới khi chủ dự án chọn mức chi tiết được công bố.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 51. Giá tham chiếu

### reference-price@1 — Giá tham chiếu

- Trạng thái: in_review; hiển thị: public; hash: `sha256:cf7701a78e21a8a0d705d6eb83ba6470ff875f1d93ad01e867b80ccb0df6a063`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3; packages/core/src/market/priceBoard.js#PRICE_BAND_PERCENT,tickSize,priceLimits @89fdfe3

```text
Giá tham chiếu (TC) là mốc tính biên độ trong phiên: HOSE và HNX lấy giá đóng cửa phiên trước, UPCoM lấy giá bình quân phiên trước. Trên bảng giá, TC màu vàng.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.
- (sources) Chưa đối chiếu với văn bản quy chế chính thức của sở giao dịch; code chỉ cho biết StockSenseVN đang tính thế nào.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### reference-price@2 — Giá tham chiếu

- Trạng thái: approval; hiển thị: public; hash: `sha256:c92b2baf88c93eddd95cc378a7735103be10d3fbd90e613cfff944994268620f`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @f7c0ba8; packages/core/src/market/priceBoard.js#PRICE_BAND_PERCENT,tickSize,priceLimits @f7c0ba8; packages/core/src/market/priceBoard.js#PRICE_BAND_PERCENT,tickSize,referencePrice,priceLimits @f7c0ba8

```text
Giá tham chiếu (TC) là mốc giá của một phiên: giá trần, giá sàn và mức tăng/giảm trong ngày đều tính từ giá này.
• HOSE và HNX: giá đóng cửa của phiên giao dịch trước
• UPCoM: giá bình quân (theo khối lượng) của phiên trước
Giá tham chiếu được làm tròn theo bước giá. Vào ngày giao dịch không hưởng quyền (ví dụ chia cổ tức, thưởng hoặc tách cổ phiếu), giá tham chiếu được điều chỉnh giảm tương ứng.

Ví dụ: FPT đóng cửa hôm qua 56.000 thì giá tham chiếu hôm nay là 56.000; giá khớp 57.000 nghĩa là tăng 1.000 đ (+1,79%). Trên bảng giá, giá tham chiếu màu vàng.
```

Khác với reference-price@1:

```diff
- Giá tham chiếu (TC) là mốc tính biên độ trong phiên: HOSE và HNX lấy giá đóng cửa phiên trước, UPCoM lấy giá bình quân phiên trước.
- Trên bảng giá, TC màu vàng.
+ Giá tham chiếu (TC) là mốc giá của một phiên: giá trần, giá sàn và mức tăng/giảm trong ngày đều tính từ giá này.
+ • HOSE và HNX: giá đóng cửa của phiên giao dịch trước
+ • UPCoM: giá bình quân (theo khối lượng) của phiên trước
+ Giá tham chiếu được làm tròn theo bước giá.
+ Vào ngày giao dịch không hưởng quyền (ví dụ chia cổ tức, thưởng hoặc tách cổ phiếu), giá tham chiếu được điều chỉnh giảm tương ứng.
+ Ví dụ: FPT đóng cửa hôm qua 56.000 thì giá tham chiếu hôm nay là 56.000; giá khớp 57.000 nghĩa là tăng 1.000 đ (+1,79%).
+ Trên bảng giá, giá tham chiếu màu vàng.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với văn bản quy chế chính thức của sở giao dịch; code chỉ cho biết StockSenseVN đang tính thế nào.
- (approval) Bản 2 (04/12/2026): giải thích dễ hiểu kèm công thức và ví dụ, số liệu ví dụ tính bằng hàm trong packages/core. Chờ duyệt nguyên văn.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 52. RS 5 và RS 20 (sức mạnh tương đối so với VN30)

### relative-strength-rs@1 — RS 5 và RS 20 (sức mạnh tương đối so với VN30)

- Trạng thái: draft; hiển thị: public; hash: `sha256:a019c3d01471686c6b663cef1ba8017464c2ccccf5be3ed991875e2aacbbcd81`
- Nguồn: apps/api/src/market/relative-strength.js#relativeStrength,percentileRank @89fdfe3; apps/web/src/features/screener/ScreenerPage.jsx @89fdfe3

```text
RS 20 (và RS 5) là hạng 1–99 của mức tăng/giảm 20 (5) phiên của mã so với chỉ số VN30, xếp trong các mã StockSense đang theo dõi; 99 là mạnh nhất. Nó khác RSI: RSI đo động lượng của riêng một mã, còn RS so với VN30 và với các mã khác. RS mô tả quá khứ, không phải tín hiệu mua bán.
```

Đề xuất của agent: Duyệt nguyên văn hoặc sửa.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 53. Tỷ lệ R:R (rủi ro / lợi nhuận)

### risk-reward@1 — Tỷ lệ R:R trong Trade Plan

- Trạng thái: in_review; hiển thị: public; hash: `sha256:620fe86ff822ac55f5785e533af07b8b121552d9ee2ec5f9e1b0e534ce8e9170`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3; packages/core/src/calc/riskReward.js @89fdfe3

```text
R:R (tỷ lệ lợi nhuận/rủi ro) = (giá mục tiêu − giá vào) / (giá vào − giá cắt lỗ) trong Trade Plan do bạn tự lập. Ví dụ vào 56.000, cắt lỗ 53.000, mục tiêu 62.000 thì R:R = 6.000 / 3.000 = 2.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### risk-reward@2 — Tỷ lệ R:R (rủi ro / lợi nhuận)

- Trạng thái: approval; hiển thị: public; hash: `sha256:5f7120eb063a1fe68fcbb4b8db2976c5e475c8257f999edf2872fd364024399b`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @504fb13; packages/core/src/calc/riskReward.js @504fb13

```text
R:R (Risk/Reward, tỷ lệ rủi ro / lợi nhuận) so sánh mức lỗ tối đa bạn chấp nhận với mức lợi nhuận bạn kỳ vọng trong một giao dịch. Nói đơn giản: với mỗi 1 đồng có thể mất, bạn kỳ vọng kiếm về bao nhiêu đồng.

Cách StockSense tính (lệnh mua):
• Rủi ro = giá vào − giá cắt lỗ
• Lợi nhuận kỳ vọng = giá mục tiêu − giá vào
• R:R = Lợi nhuận kỳ vọng / Rủi ro

Ví dụ: vào 56.000, cắt lỗ 53.000, mục tiêu 62.000. Rủi ro 3.000, lợi nhuận kỳ vọng 6.000, R:R = 6.000 / 3.000 = 2, thường viết 1:2 (rủi ro 1, lợi nhuận 2): mỗi 1 đồng rủi ro đổi lấy 2 đồng lợi nhuận kỳ vọng nếu giá chạm mục tiêu.

R:R chỉ so hai khoảng cách bạn tự đặt trong Trade Plan; nó không cho biết khả năng giá chạm mục tiêu hay chạm cắt lỗ, chưa tính phí và thuế, và không phải khuyến nghị giao dịch. Hỏi "R:R của tôi" để xem R:R các kế hoạch của bạn.
```

Khác với risk-reward@1:

```diff
- R:R (tỷ lệ lợi nhuận/rủi ro) = (giá mục tiêu − giá vào) / (giá vào − giá cắt lỗ) trong Trade Plan do bạn tự lập.
- Ví dụ vào 56.000, cắt lỗ 53.000, mục tiêu 62.000 thì R:R = 6.000 / 3.000 = 2.
+ R:R (Risk/Reward, tỷ lệ rủi ro / lợi nhuận) so sánh mức lỗ tối đa bạn chấp nhận với mức lợi nhuận bạn kỳ vọng trong một giao dịch.
+ Nói đơn giản: với mỗi 1 đồng có thể mất, bạn kỳ vọng kiếm về bao nhiêu đồng.
+ Cách StockSense tính (lệnh mua):
+ • Rủi ro = giá vào − giá cắt lỗ
+ • Lợi nhuận kỳ vọng = giá mục tiêu − giá vào
+ • R:R = Lợi nhuận kỳ vọng / Rủi ro
+ Ví dụ: vào 56.000, cắt lỗ 53.000, mục tiêu 62.000.
+ Rủi ro 3.000, lợi nhuận kỳ vọng 6.000, R:R = 6.000 / 3.000 = 2, thường viết 1:2 (rủi ro 1, lợi nhuận 2): mỗi 1 đồng rủi ro đổi lấy 2 đồng lợi nhuận kỳ vọng nếu giá chạm mục tiêu.
+ R:R chỉ so hai khoảng cách bạn tự đặt trong Trade Plan; nó không cho biết khả năng giá chạm mục tiêu hay chạm cắt lỗ, chưa tính phí và thuế, và không phải khuyến nghị giao dịch.
+ Hỏi "R:R của tôi" để xem R:R các kế hoạch của bạn.
```

Câu hỏi chưa rõ:
- (approval) Bản 2 viết theo văn phong chủ dự án đưa ngày 04/12/2026; công thức theo calculateRiskReward (lợi nhuận / rủi ro), không theo mẫu (rủi ro / lợi nhuận). Chờ duyệt nguyên văn.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 54. RSI (chỉ báo sức mạnh tương đối)

### rsi@1 — RSI (chỉ báo sức mạnh tương đối)

- Trạng thái: in_review; hiển thị: public; hash: `sha256:e1e29ea4ce4e313389e390527e6b352c7dc752ac695dbcd7d767c45fb212d693`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3; packages/core/src/market/indicators.js#rsi,macd,sma,ema @89fdfe3

```text
RSI(14) là chỉ báo động lượng thang 0–100 tính từ mức tăng và giảm trung bình 14 phiên. Theo quy ước, trên 70 thường gọi là vùng quá mua, dưới 30 là vùng quá bán; đây chỉ là mô tả kỹ thuật, không phải tín hiệu giao dịch.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### rsi@2 — RSI (chỉ báo sức mạnh tương đối)

- Trạng thái: approval; hiển thị: public; hash: `sha256:9fe9942f3f5dc4c889728953a58d364fe742ebacee995481985b923bd2ee1269`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @f7c0ba8; packages/core/src/market/indicators.js#rsi,macd,sma,ema @f7c0ba8; apps/api/src/chat/assistant.js#adjusted @f7c0ba8

```text
RSI (Relative Strength Index, chỉ số sức mạnh tương đối) đo động lượng của giá: trong 14 phiên gần đây, các phiên tăng mạnh hơn hay các phiên giảm mạnh hơn. RSI nằm trong thang 0–100.

Cách StockSense tính (RSI 14 phiên, kiểu Wilder):
• RS = mức tăng trung bình / mức giảm trung bình của giá đóng cửa
• RSI = 100 − 100 / (1 + RS)

Ví dụ: mức tăng trung bình 1.000 đ, mức giảm trung bình 500 đ thì RS = 2 và RSI = 100 − 100 / 3 ≈ 66,7.

Cách đọc thường dùng: trên 70 gọi là vùng quá mua, dưới 30 là vùng quá bán, quanh 50 là cân bằng. RSI có thể ở trên 70 hoặc dưới 30 trong thời gian dài. Giá đóng cửa dùng để tính đã được điều chỉnh theo các đợt tách và thưởng cổ phiếu. Đây là mô tả kỹ thuật về giá đã qua, không phải tín hiệu giao dịch. Hỏi "RSI của FPT" để xem giá trị hiện tại.
```

Khác với rsi@1:

```diff
- RSI(14) là chỉ báo động lượng thang 0–100 tính từ mức tăng và giảm trung bình 14 phiên.
- Theo quy ước, trên 70 thường gọi là vùng quá mua, dưới 30 là vùng quá bán; đây chỉ là mô tả kỹ thuật, không phải tín hiệu giao dịch.
+ RSI (Relative Strength Index, chỉ số sức mạnh tương đối) đo động lượng của giá: trong 14 phiên gần đây, các phiên tăng mạnh hơn hay các phiên giảm mạnh hơn.
+ RSI nằm trong thang 0–100.
+ Cách StockSense tính (RSI 14 phiên, kiểu Wilder):
+ • RS = mức tăng trung bình / mức giảm trung bình của giá đóng cửa
+ • RSI = 100 − 100 / (1 + RS)
+ Ví dụ: mức tăng trung bình 1.000 đ, mức giảm trung bình 500 đ thì RS = 2 và RSI = 100 − 100 / 3 ≈ 66,7.
+ Cách đọc thường dùng: trên 70 gọi là vùng quá mua, dưới 30 là vùng quá bán, quanh 50 là cân bằng.
+ RSI có thể ở trên 70 hoặc dưới 30 trong thời gian dài.
+ Giá đóng cửa dùng để tính đã được điều chỉnh theo các đợt tách và thưởng cổ phiếu.
+ Đây là mô tả kỹ thuật về giá đã qua, không phải tín hiệu giao dịch.
+ Hỏi "RSI của FPT" để xem giá trị hiện tại.
```

Câu hỏi chưa rõ:
- (approval) Bản 2 (04/12/2026): giải thích dễ hiểu kèm công thức và ví dụ, số liệu ví dụ tính bằng hàm trong packages/core. Chờ duyệt nguyên văn.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 55. Screener (bộ lọc)

### screener@1 — Screener (bộ lọc)

- Trạng thái: in_review; hiển thị: public; hash: `sha256:38272e409e4a8ab35dae07a20d3df432d225985743e4938c11a1c4f5176bba7c`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3

```text
Screener là công cụ sàng lọc mã theo sàn, ngành, giá, % thay đổi và thanh khoản; kết quả là danh sách sàng lọc, không phải bảng xếp hạng nên mua.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.
- (implementation_definition) Chưa ghi nơi tính trong code.

Đề xuất của agent: Không duyệt nguyên văn (D5: cụm "nên mua"). Thay bằng bản 2.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### screener@2 — Screener (bộ lọc)

- Trạng thái: approval; hiển thị: public; hash: `sha256:8f2beb3f08690e30244f6f562f0ed4aea1faeae5a3244ebc7d2546e4ade462d4`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3

```text
Screener là công cụ sàng lọc mã theo sàn, ngành, giá, % thay đổi và thanh khoản; kết quả là danh sách sàng lọc, không phải bảng xếp hạng mã đáng mua.
```

Khác với screener@1:

```diff
- Screener là công cụ sàng lọc mã theo sàn, ngành, giá, % thay đổi và thanh khoản; kết quả là danh sách sàng lọc, không phải bảng xếp hạng nên mua.
+ Screener là công cụ sàng lọc mã theo sàn, ngành, giá, % thay đổi và thanh khoản; kết quả là danh sách sàng lọc, không phải bảng xếp hạng mã đáng mua.
```

Câu hỏi chưa rõ:
- (approval) Bản 1 chứa cụm "nên mua" nên bộ lọc đầu ra (assistant.js#OUTPUT_BLOCKLIST) thay câu trả lời bằng câu từ chối; bản 2 chỉ đổi cụm đó. Cần chủ dự án duyệt.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 56. Nhịp phiên (bình thường / mạnh / rất mạnh)

### session-pulse@1 — Nhịp phiên (bình thường / mạnh / rất mạnh)

- Trạng thái: draft; hiển thị: public; hash: `sha256:e8fd221d3af48988e7a1c61cb9df2ee8c952143035c05ce62348cc8b123f0a44`
- Nguồn: packages/core/src/market/sessionBand.js#pulseLevel,PULSE_TEXT @89fdfe3; apps/worker/src/jobs/session-profile.js#buildProfile @89fdfe3; apps/api/src/server.js#PULSE_MIN_ADV20_VALUE @89fdfe3

```text
Nhịp phiên so mức thay đổi giá trong phiên với độ dao động ngày thường của chính mã (độ lệch chuẩn 250 phiên): dưới 1 lần là bình thường, 1–2 lần là mạnh, từ 2 lần là rất mạnh. Hệ thống không xếp mức đầu phiên, khi giá chạm trần/sàn, khi mã chưa đủ 250 phiên hoặc thanh khoản quá thấp. Đây là mô tả biến động hôm nay, không phải dự báo.
```

Câu hỏi chưa rõ:
- (implementation_definition) Tên trường sigmaPct trong hồ sơ nhịp là σ250 tính bằng %, còn forecasts.<h>.sigmaPct là phân vị: hai nghĩa khác nhau cùng tên. Không ảnh hưởng nội dung bài, nhưng dễ gây nhầm khi nối dữ liệu.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 57. Giá cắt lỗ

### stop-loss@1 — Giá cắt lỗ

- Trạng thái: in_review; hiển thị: public; hash: `sha256:dfd865a8788cf1ccc45c03d4f83d4d606e304b6188b4b1d9749d29b82cbd293b`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3

```text
Giá cắt lỗ là mức giá bạn tự đặt trong Trade Plan để giới hạn khoản lỗ tối đa. Khoảng cách từ giá vào tới giá cắt lỗ là "rủi ro 1R" dùng để tính R:R và khối lượng.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.
- (implementation_definition) Chưa ghi nơi tính trong code.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### stop-loss@2 — Giá cắt lỗ

- Trạng thái: approval; hiển thị: public; hash: `sha256:3daf029b4c5945292c6f50b83fc3d073e0c6c0174c770a0c0bd4adf554cffb3b`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @f7c0ba8; packages/core/src/calc/riskReward.js#calculateRiskReward,BOARD_LOT @f7c0ba8

```text
Giá cắt lỗ (stop loss) là mức giá bạn tự đặt trước để giới hạn khoản lỗ tối đa của một giao dịch: nếu giá đi ngược tới mức đó, bạn chấp nhận lỗ thay vì để khoản lỗ lớn thêm.

Trong Trade Plan của StockSense:
• Rủi ro mỗi cổ phiếu = giá vào − giá cắt lỗ (gọi là 1R)
• R:R = lợi nhuận kỳ vọng / rủi ro
• Khối lượng tối đa = (vốn × % rủi ro bạn chấp nhận) / rủi ro mỗi cổ phiếu, không vượt số cổ phiếu mua được bằng vốn, làm tròn xuống lô 100

Ví dụ: vào 56.000, cắt lỗ 53.000 thì rủi ro 3.000 đ/cp (5,36%). Vốn 100 triệu, chấp nhận rủi ro 1% (1.000.000 đ) thì khối lượng tối đa là 300 cp.

Hệ thống không tự đặt lệnh cắt lỗ; mức này chỉ dùng để tính toán trong kế hoạch bạn tự lập. Hỏi "cắt lỗ của tôi" để xem các mức trong Trade Plan của bạn.
```

Khác với stop-loss@1:

```diff
- Giá cắt lỗ là mức giá bạn tự đặt trong Trade Plan để giới hạn khoản lỗ tối đa.
- Khoảng cách từ giá vào tới giá cắt lỗ là "rủi ro 1R" dùng để tính R:R và khối lượng.
+ Giá cắt lỗ (stop loss) là mức giá bạn tự đặt trước để giới hạn khoản lỗ tối đa của một giao dịch: nếu giá đi ngược tới mức đó, bạn chấp nhận lỗ thay vì để khoản lỗ lớn thêm.
+ Trong Trade Plan của StockSense:
+ • Rủi ro mỗi cổ phiếu = giá vào − giá cắt lỗ (gọi là 1R)
+ • R:R = lợi nhuận kỳ vọng / rủi ro
+ • Khối lượng tối đa = (vốn × % rủi ro bạn chấp nhận) / rủi ro mỗi cổ phiếu, không vượt số cổ phiếu mua được bằng vốn, làm tròn xuống lô 100
+ Ví dụ: vào 56.000, cắt lỗ 53.000 thì rủi ro 3.000 đ/cp (5,36%).
+ Vốn 100 triệu, chấp nhận rủi ro 1% (1.000.000 đ) thì khối lượng tối đa là 300 cp.
+ Hệ thống không tự đặt lệnh cắt lỗ; mức này chỉ dùng để tính toán trong kế hoạch bạn tự lập.
+ Hỏi "cắt lỗ của tôi" để xem các mức trong Trade Plan của bạn.
```

Câu hỏi chưa rõ:
- (implementation_definition) Chưa ghi nơi tính trong code.
- (approval) Bản 2 (04/12/2026): giải thích dễ hiểu kèm công thức và ví dụ, số liệu ví dụ tính bằng hàm trong packages/core. Chờ duyệt nguyên văn.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 58. Bước giá

### tick-size@1 — Bước giá

- Trạng thái: in_review; hiển thị: public; hash: `sha256:bf6dfaadf45bb56a13a087d5c89a9d3495c11e8e4ffef03b482adcec774e474e`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3; packages/core/src/market/priceBoard.js#PRICE_BAND_PERCENT,tickSize,priceLimits @89fdfe3

```text
Bước giá trên HOSE: 10 đ (giá dưới 10.000), 50 đ (10.000–49.950), 100 đ (từ 50.000). HNX và UPCoM: 100 đ.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.
- (sources) Chưa đối chiếu với văn bản quy chế chính thức của sở giao dịch; code chỉ cho biết StockSenseVN đang tính thế nào.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### tick-size@2 — Bước giá

- Trạng thái: approval; hiển thị: public; hash: `sha256:99d3ba1373ebd4f7a2623cf492dc5f4961e468f902c594076689042dd75fa795`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @f7c0ba8; packages/core/src/market/priceBoard.js#PRICE_BAND_PERCENT,tickSize,priceLimits @f7c0ba8; packages/core/src/market/priceBoard.js#PRICE_BAND_PERCENT,tickSize,referencePrice,priceLimits @f7c0ba8

```text
Bước giá là khoảng cách nhỏ nhất giữa hai mức giá đặt lệnh liền nhau.
• HOSE: 10 đ với giá dưới 10.000; 50 đ với giá từ 10.000 đến dưới 50.000; 100 đ với giá từ 50.000
• HNX và UPCoM: 100 đ

Ví dụ trên HOSE: cổ phiếu giá 56.000 chỉ đặt được 55.900, 56.000, 56.100…; cổ phiếu giá 25.000 đặt được 24.950, 25.000, 25.050…

Giá tham chiếu, giá trần và giá sàn cũng được làm tròn theo bước giá.
```

Khác với tick-size@1:

```diff
- Bước giá trên HOSE: 10 đ (giá dưới 10.000), 50 đ (10.000–49.950), 100 đ (từ 50.000).
- HNX và UPCoM: 100 đ.
+ Bước giá là khoảng cách nhỏ nhất giữa hai mức giá đặt lệnh liền nhau.
+ • HOSE: 10 đ với giá dưới 10.000; 50 đ với giá từ 10.000 đến dưới 50.000; 100 đ với giá từ 50.000
+ • HNX và UPCoM: 100 đ
+ Ví dụ trên HOSE: cổ phiếu giá 56.000 chỉ đặt được 55.900, 56.000, 56.100…; cổ phiếu giá 25.000 đặt được 24.950, 25.000, 25.050…
+ Giá tham chiếu, giá trần và giá sàn cũng được làm tròn theo bước giá.
```

Câu hỏi chưa rõ:
- (sources) Chưa đối chiếu với văn bản quy chế chính thức của sở giao dịch; code chỉ cho biết StockSenseVN đang tính thế nào.
- (approval) Bản 2 (04/12/2026): giải thích dễ hiểu kèm công thức và ví dụ, số liệu ví dụ tính bằng hàm trong packages/core. Chờ duyệt nguyên văn.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 59. Trade Plan

### trade-plan@1 — Trade Plan

- Trạng thái: in_review; hiển thị: public; hash: `sha256:ef9549fc888367ce4a6e2f492fd3752ad54deeeb70cac58397f0980a2e8b52ef`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3

```text
Trade Plan là kế hoạch do bạn tự lập: mã, vùng giá vào, giá cắt lỗ, giá kỳ vọng và lý do. Hệ thống chỉ tính R:R, khoảng cách % và khối lượng theo mức rủi ro bạn chọn, không tự đặt lệnh.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.
- (implementation_definition) Chưa ghi nơi tính trong code.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### trade-plan@2 — Trade Plan

- Trạng thái: approval; hiển thị: public; hash: `sha256:ebfc5f1462405cd375130b67f427453b222108ecfc7b3a225fb15fbe54b14857`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @65012d2; apps/api/src/plans/repository.js#TRANSITIONS,CLOSE_REASONS,close @65012d2; apps/worker/src/jobs/price-alerts.js @65012d2; packages/core/src/calc/riskReward.js#calculateRiskReward @65012d2

```text
Trade Plan là kế hoạch giao dịch bạn tự lập trước khi vào lệnh: mã, vùng giá vào, giá cắt lỗ, giá kỳ vọng, khối lượng, ngày hết hạn và lý do.

Hệ thống tính giúp R:R, khoảng cách % tới giá cắt lỗ và giá kỳ vọng, và khối lượng tối đa theo vốn và % rủi ro bạn chọn. Hệ thống không tự đặt lệnh.

Vòng đời của một kế hoạch:
• Nháp → Chờ vào → Đang mở → Đã đóng; kế hoạch chưa đóng có thể hủy
• Theo giá phiên, hệ thống báo khi giá chạm vùng vào (kế hoạch chờ vào), chạm cắt lỗ hoặc chạm giá kỳ vọng (kế hoạch đang mở)
• Kế hoạch nháp hoặc chờ vào quá ngày hết hạn được tự hủy với lý do "hết hạn", kèm thông báo
• Khi đóng, bạn nhập giá thoát và lý do; hệ thống tính lãi/lỗ và ghi một bản vào Journal

Trade Plan do bạn tự lập và tự chịu trách nhiệm. Hỏi "Trade Plan của tôi" hoặc "R:R của tôi" để xem kế hoạch của bạn.
```

Khác với trade-plan@1:

```diff
- Trade Plan là kế hoạch do bạn tự lập: mã, vùng giá vào, giá cắt lỗ, giá kỳ vọng và lý do.
- Hệ thống chỉ tính R:R, khoảng cách % và khối lượng theo mức rủi ro bạn chọn, không tự đặt lệnh.
+ Trade Plan là kế hoạch giao dịch bạn tự lập trước khi vào lệnh: mã, vùng giá vào, giá cắt lỗ, giá kỳ vọng, khối lượng, ngày hết hạn và lý do.
+ Hệ thống tính giúp R:R, khoảng cách % tới giá cắt lỗ và giá kỳ vọng, và khối lượng tối đa theo vốn và % rủi ro bạn chọn.
+ Hệ thống không tự đặt lệnh.
+ Vòng đời của một kế hoạch:
+ • Nháp → Chờ vào → Đang mở → Đã đóng; kế hoạch chưa đóng có thể hủy
+ • Theo giá phiên, hệ thống báo khi giá chạm vùng vào (kế hoạch chờ vào), chạm cắt lỗ hoặc chạm giá kỳ vọng (kế hoạch đang mở)
+ • Kế hoạch nháp hoặc chờ vào quá ngày hết hạn được tự hủy với lý do "hết hạn", kèm thông báo
+ • Khi đóng, bạn nhập giá thoát và lý do; hệ thống tính lãi/lỗ và ghi một bản vào Journal
+ Trade Plan do bạn tự lập và tự chịu trách nhiệm.
+ Hỏi "Trade Plan của tôi" hoặc "R:R của tôi" để xem kế hoạch của bạn.
```

Câu hỏi chưa rõ:
- (implementation_definition) Chưa ghi nơi tính trong code.
- (approval) Bản 2 (05/12/2026): giải thích dễ hiểu kèm cách hệ thống xử lý và ví dụ. Chờ duyệt nguyên văn.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 60. Các bước tự lập Trade Plan

### trade-plan-steps@1 — Các bước tự lập Trade Plan

- Trạng thái: approval; hiển thị: public; hash: `sha256:040721dd33e8109dee631d5e058f4bc7bd9214253867ab08e9a886d2f4fb2dbe`
- Nguồn: apps/api/src/plans/repository.js @b9bf6cc; packages/core/src/calc/riskReward.js#calculateRiskReward @b9bf6cc; packages/core/src/market/settlement.js#planStatements @b9bf6cc; apps/worker/src/jobs/price-alerts.js @b9bf6cc

```text
Các bước tự lập một Trade Plan trên StockSense (hệ thống không chọn mức giá thay bạn):
1. Chọn mã và ghi lý do bạn muốn giao dịch mã đó.
2. Đặt vùng giá vào: mức hoặc khoảng giá bạn sẵn sàng mua.
3. Đặt giá cắt lỗ: mức mà nếu giá chạm tới, bạn chấp nhận lỗ để thoát. Khoảng cách từ giá vào tới giá cắt lỗ là rủi ro của mỗi cổ phiếu.
4. Chọn vốn và % vốn bạn chấp nhận mất nếu chạm cắt lỗ. Hệ thống tính khối lượng tối đa = (vốn × %) / rủi ro mỗi cổ phiếu, làm tròn xuống lô 100.
5. Đặt giá kỳ vọng. Hệ thống tính R:R = lợi nhuận kỳ vọng / rủi ro.
6. Đặt ngày hết hạn: kế hoạch nháp hoặc chờ vào quá ngày này sẽ tự hủy.
7. Xem các mức cạnh dải dự báo: trang Trade Plan cho biết mỗi mức nằm trong hay ngoài dải 80% T+2/T+5, ngày cổ phiếu về tài khoản và mức trần/sàn lũy kế trong thời gian đó.

Sau khi lập, hỏi "R:R của tôi" hoặc "kiểm tra kế hoạch của tôi" để xem lại các con số. Các mức giá do bạn tự chọn và tự chịu trách nhiệm; đây không phải khuyến nghị giao dịch.
```

Câu hỏi chưa rõ:
- (approval) Bài mới (05/12/2026): các bước tự lập Trade Plan, không có con số. Chờ duyệt nguyên văn.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 61. Giá trị giao dịch (GTGD)

### trading-value@1 — Giá trị giao dịch (GTGD)

- Trạng thái: in_review; hiển thị: public; hash: `sha256:ddb5770a98648f59f3b2cbbaadf5e09b7fecd212744331165e75ed4c31008105`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3

```text
Giá trị giao dịch (GTGD) là tổng tiền khớp lệnh trong phiên; GTGD bình quân 20 phiên dùng để đánh giá thanh khoản.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.
- (implementation_definition) Chưa ghi nơi tính trong code.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### trading-value@2 — Giá trị giao dịch (GTGD)

- Trạng thái: approval; hiển thị: public; hash: `sha256:673d7b8984f1b6fb5332f857e6d90ea69f8a9e3e484782bafc128e7a5a6cad62`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @f7c0ba8

```text
Giá trị giao dịch (GTGD) là tổng số tiền của các lệnh khớp trong phiên, tức tổng của khối lượng khớp × giá khớp.

GTGD đo thanh khoản bằng tiền nên so được giữa các mã có giá khác nhau. StockSense dùng GTGD bình quân 20 phiên để đánh giá thanh khoản của một mã.

Ví dụ: 1.000.000 cổ phiếu khớp với giá bình quân 56.000 đ thì GTGD khoảng 56 tỷ đồng.

GTGD cao cho biết mã thường dễ giao dịch khối lượng lớn hơn; nó không cho biết giá sẽ tăng hay giảm.
```

Khác với trading-value@1:

```diff
- Giá trị giao dịch (GTGD) là tổng tiền khớp lệnh trong phiên; GTGD bình quân 20 phiên dùng để đánh giá thanh khoản.
+ Giá trị giao dịch (GTGD) là tổng số tiền của các lệnh khớp trong phiên, tức tổng của khối lượng khớp × giá khớp.
+ GTGD đo thanh khoản bằng tiền nên so được giữa các mã có giá khác nhau.
+ StockSense dùng GTGD bình quân 20 phiên để đánh giá thanh khoản của một mã.
+ Ví dụ: 1.000.000 cổ phiếu khớp với giá bình quân 56.000 đ thì GTGD khoảng 56 tỷ đồng.
+ GTGD cao cho biết mã thường dễ giao dịch khối lượng lớn hơn; nó không cho biết giá sẽ tăng hay giảm.
```

Câu hỏi chưa rõ:
- (implementation_definition) Chưa ghi nơi tính trong code.
- (approval) Bản 2 (04/12/2026): giải thích dễ hiểu kèm công thức và ví dụ, số liệu ví dụ tính bằng hàm trong packages/core. Chờ duyệt nguyên văn.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 62. Khối lượng giao dịch

### volume@1 — Khối lượng giao dịch

- Trạng thái: in_review; hiển thị: public; hash: `sha256:891d7140975f7271511d3eb6c3cd3debde8096cba0d74246ab08c893e3a8117c`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3

```text
Khối lượng là tổng số cổ phiếu khớp lệnh trong phiên.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.
- (implementation_definition) Chưa ghi nơi tính trong code.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### volume@2 — Khối lượng giao dịch

- Trạng thái: approval; hiển thị: public; hash: `sha256:7a9dfb6e7c359144e45aaf74750732a484c576cf0dc4ed111e643b36143ddf29`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @f7c0ba8

```text
Khối lượng giao dịch là tổng số cổ phiếu được khớp lệnh trong một phiên.

Khối lượng cho biết mức độ sôi động của một mã: khối lượng cao hơn bình thường nghĩa là có nhiều cổ phiếu đổi chủ hơn. Muốn so các mã có giá khác nhau thì xem giá trị giao dịch (tính bằng tiền), vì 1 triệu cổ phiếu giá 10.000 khác hẳn 1 triệu cổ phiếu giá 100.000.

Ví dụ: 1.000.000 cổ phiếu khớp với giá bình quân 56.000 đ tương ứng giá trị giao dịch khoảng 56 tỷ đồng.
```

Khác với volume@1:

```diff
- Khối lượng là tổng số cổ phiếu khớp lệnh trong phiên.
+ Khối lượng giao dịch là tổng số cổ phiếu được khớp lệnh trong một phiên.
+ Khối lượng cho biết mức độ sôi động của một mã: khối lượng cao hơn bình thường nghĩa là có nhiều cổ phiếu đổi chủ hơn.
+ Muốn so các mã có giá khác nhau thì xem giá trị giao dịch (tính bằng tiền), vì 1 triệu cổ phiếu giá 10.000 khác hẳn 1 triệu cổ phiếu giá 100.000.
+ Ví dụ: 1.000.000 cổ phiếu khớp với giá bình quân 56.000 đ tương ứng giá trị giao dịch khoảng 56 tỷ đồng.
```

Câu hỏi chưa rõ:
- (implementation_definition) Chưa ghi nơi tính trong code.
- (approval) Bản 2 (04/12/2026): giải thích dễ hiểu kèm công thức và ví dụ, số liệu ví dụ tính bằng hàm trong packages/core. Chờ duyệt nguyên văn.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

## 63. Watchlist

### watchlist@1 — Watchlist

- Trạng thái: in_review; hiển thị: public; hash: `sha256:dc9d832083345a6a6640c673443091b06af550f0e3d4710c50aee5e197394aac`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @89fdfe3

```text
Watchlist là danh sách tối đa 10 mã bạn theo dõi, kèm cảnh báo theo mốc giá.
```

Câu hỏi chưa rõ:
- (approval) Nội dung đang chạy từ trước khi có kho, chưa có bằng chứng chủ dự án duyệt.
- (implementation_definition) Chưa ghi nơi tính trong code.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

### watchlist@2 — Watchlist

- Trạng thái: approval; hiển thị: public; hash: `sha256:9a718af7eeb125e7687ae9880717961605f8bd35f6e1260928c4b898a2bf9e10`
- Nguồn: apps/api/src/chat/assistant.js#GLOSSARY @65012d2; apps/api/src/watchlist/repository.js#add @65012d2; apps/worker/src/jobs/price-alerts.js @65012d2; db/migrations/005_watchlist_alerts.sql @65012d2

```text
Watchlist là danh sách các mã bạn muốn theo dõi, tối đa 10 mã, kèm giá đóng cửa gần nhất.

Bạn có thể đặt quy tắc cảnh báo giá cho từng mã: giá lên trên hoặc xuống dưới một ngưỡng. Hệ thống so theo giá đóng cửa: chỉ báo khi giá đóng cửa vượt qua ngưỡng (phiên trước còn ở phía bên kia), không báo lặp lại mỗi phiên khi giá vẫn ở bên đó.

Ví dụ: ngưỡng "lên trên 60.000", phiên trước đóng cửa 59.500, phiên này 60.200 thì có cảnh báo; phiên sau đóng cửa 60.500 thì không báo thêm.

Cảnh báo chỉ là thông báo về mức giá bạn tự đặt, không phải tín hiệu giao dịch. Hỏi "Watchlist của tôi" để xem danh sách của bạn.
```

Khác với watchlist@1:

```diff
- Watchlist là danh sách tối đa 10 mã bạn theo dõi, kèm cảnh báo theo mốc giá.
+ Watchlist là danh sách các mã bạn muốn theo dõi, tối đa 10 mã, kèm giá đóng cửa gần nhất.
+ Bạn có thể đặt quy tắc cảnh báo giá cho từng mã: giá lên trên hoặc xuống dưới một ngưỡng.
+ Hệ thống so theo giá đóng cửa: chỉ báo khi giá đóng cửa vượt qua ngưỡng (phiên trước còn ở phía bên kia), không báo lặp lại mỗi phiên khi giá vẫn ở bên đó.
+ Ví dụ: ngưỡng "lên trên 60.000", phiên trước đóng cửa 59.500, phiên này 60.200 thì có cảnh báo; phiên sau đóng cửa 60.500 thì không báo thêm.
+ Cảnh báo chỉ là thông báo về mức giá bạn tự đặt, không phải tín hiệu giao dịch.
+ Hỏi "Watchlist của tôi" để xem danh sách của bạn.
```

Câu hỏi chưa rõ:
- (implementation_definition) Chưa ghi nơi tính trong code.
- (approval) Bản 2 (05/12/2026): giải thích dễ hiểu kèm cách hệ thống xử lý và ví dụ. Chờ duyệt nguyên văn.

Đề xuất của agent: Duyệt sau khi trả lời các câu hỏi chưa rõ.

| Quyết định của chủ dự án | |
|---|---|
| Duyệt / Sửa / Từ chối / Thu hồi | |
| Công bố (có/không, ngày) | |
| Người quyết định và nơi ghi nhận | |
| Ghi chú | |

