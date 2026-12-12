# Đánh giá 11 nguồn dữ liệu ngoài cho kho tri thức của chat (2026-12-10)

Chủ dự án yêu cầu xem các nguồn này giúp được gì cho chat và áp dụng ngay phần làm được. Tài liệu này **chưa thay đổi
gì trên web**: không có bài nào được thêm vào kho, không có bản ghi duyệt nào. Dữ liệu tải về nằm ở thư mục tạm của
phiên làm việc, không nằm trong repo.

## Kết luận

1. **Không đưa nguồn nào vào kho để phục vụ trực tiếp.** 6 bộ tiếng Anh hỏi về báo cáo 10-K của công ty Mỹ (ví dụ doanh thu
   Cboe 2021–2023). Bộ tiếng Việt duy nhất có số liệu thì cũ, không ghi nguồn, và phần lớn là câu trả lời chung chung về dịch
   vụ ngân hàng bán lẻ. Kho có nguyên tắc chỉ phục vụ nội dung tiếng Việt có nguồn và được chủ dự án duyệt đúng bản. Đổ khoảng
   150.000 câu vào sẽ phá nguyên tắc đó.
2. **Giá trị thật của các nguồn là chỉ ra chỗ kho đang trống.** Kho có 63 bài đã duyệt, nói về luật giao dịch, chỉ báo
   kỹ thuật, dự báo và các tính năng của web. **Chưa có bài nào về phân tích báo cáo tài chính.** Trong khi đó, 149.000 câu
   hỏi của các bộ tiếng Anh tập trung đúng vào mảng này. Hiện các câu kiểu "P/E là gì?" được planner chuyển sang tuyến
   `general_question`, và Writer trả lời bằng chữ do model viết, chưa ai đọc.
3. **Đã tìm thấy một lỗi đang chạy.** Hỏi "Khối lượng cổ phiếu lưu hành bao nhiêu thì nhiều?" thì kho trả bài `volume@2`
   (khối lượng **giao dịch**), vì alias của bài này chỉ có đúng cụm `khoi luong`. Đây là khái niệm khác, nên khách nhận câu
   trả lời sai chủ đề.

## Từng nguồn

| Nguồn | Có gì (đã tải và đọc) | Giấy phép | Dùng vào việc gì |
|---|---|---|---|
| FinQA (GitHub czyssrs) | 8.281 câu hỏi tính toán trên báo cáo công ty S&P 500, có chương trình tính mẫu (`subtract`, `divide`…) | MIT | Ưu tiên chủ đề; lấy ca thử công thức cho ví dụ tính trong bài mới |
| ConvFinQA (GitHub + HF AdaptLLM) | 12.594 lượt hỏi nối tiếp trên cùng loại báo cáo | MIT | Ưu tiên chủ đề; mẫu câu hỏi nối tiếp để thử planner |
| TAT-QA (GitHub + HF next-tat) | 16.546 câu hỏi trên bảng và đoạn văn báo cáo thường niên | GitHub MIT, HF CC BY 4.0 | Ưu tiên chủ đề |
| FinDER (HF Linq-AI-Research) | 5.703 câu hỏi viết tắt kiểu chuyên gia về 10-K | **CC BY-NC 4.0, cấm thương mại** | Chỉ dùng để thống kê nội bộ, không chép nội dung |
| Sujet-Financial-RAG-EN (HF) | 105.658 cặp câu hỏi và trích đoạn 10-K | MIT | Ưu tiên chủ đề; phần lớn là chi tiết của từng công ty Mỹ, vô dụng cho VN |
| FinanceQA (HF sweatSmile) | Không tải được: bộ này yêu cầu đăng nhập HF và chấp nhận điều khoản | Apache-2.0 | Cần chủ dự án đăng nhập nếu muốn xem |
| Vietnamese_Banking_QA (HF) | 814 câu, 81 câu trùng. 321 câu về VietinBank (số liệu năm 2022, vốn điều lệ đã cũ), phần còn lại là câu trả lời chung chung về dịch vụ ngân hàng ("lãi suất hấp dẫn", hotline, giờ làm việc) | Không ghi | Không phục vụ. Có thể dùng câu hỏi làm bộ thử "ngoài phạm vi": chat không được tự bịa số hotline hay giờ làm việc |
| Kaggle FinDataVN-AI | Không tải: cần tài khoản Kaggle. Theo mô tả là số liệu giá và tài chính của 7 công ty | Chưa xem | Kho không chứa số liệu; web đã có nguồn giá riêng |
| VietFinQA (ScienceDirect) | Mới là bài báo, chưa tìm thấy bộ dữ liệu tải được | Chưa xem | Theo dõi; nếu công bố dữ liệu thì là bộ thử tiếng Việt tốt nhất |

Tên đăng ký của VietinBank trong Vietnamese_Banking_QA khớp với bài `company-ctg` (cùng lấy từ tài liệu của ngân hàng), nên
không phát hiện mâu thuẫn với kho.

## Mảng còn trống: khái niệm phân tích tài chính, xếp theo số câu hỏi

Đếm bằng biểu thức chính quy trên câu hỏi (một câu có thể chứa nhiều khái niệm), script `concepts.py`.

| # | Khái niệm (đề xuất bài tiếng Việt) | Số câu | Ghi chú |
|---|---|---|---|
| 1 | Doanh thu, doanh thu thuần | 5.576 | |
| 2 | % thay đổi, tốc độ tăng trưởng | 4.765 | Công thức chung, FinQA có sẵn ca tính mẫu |
| 3 | Nợ vay, nợ/vốn chủ | 2.623 | |
| 4 | Cổ tức, tỷ lệ chi trả (tiền mặt / cổ phiếu) | 1.622 | Gần với người dùng VN: ngày GDKHQ làm giá tham chiếu điều chỉnh |
| 5 | Lợi nhuận sau thuế | 1.181 | |
| 6 | Mua lại cổ phiếu, cổ phiếu quỹ | 1.153 | |
| 7 | Lợi thế thương mại, tài sản vô hình | 1.203 | |
| 8 | Thuế TNDN, thuế suất hiệu lực | 1.281 | |
| 9 | Khoản phải thu, hàng tồn kho | 940 / 335 | |
| 10 | Khấu hao | 815 | |
| 11 | ESOP, thưởng cổ phiếu | 847 | |
| 12 | Lợi nhuận hoạt động, EBITDA | 645 / 326 | |
| 13 | Số cổ phiếu lưu hành | 524 | Chính là chỗ đang bị trả nhầm bài `volume` |
| 14 | Dòng tiền kinh doanh, dòng tiền tự do, capex | 468 / 146 / 584 | |
| 15 | EPS | 428 | |
| 16 | Biên lợi nhuận gộp / hoạt động / ròng | 348 / 111 / 163 | Phải tách khỏi "biên độ dao động" |
| 17 | Tổng tài sản, vốn chủ sở hữu | 429 / 134 | |
| 18 | P/E, P/B, ROE, ROA, CAGR | 70 / 46 / 22 / 33 / 12 | Ít trong bộ Mỹ, nhưng người dùng VN hỏi nhiều. Planner đã nêu P/E làm ví dụ của `general_question` |

Lệch dữ liệu: bộ Mỹ hỏi nhiều về thuê tài sản (1.728) và lương hưu (653). Những mục này ít liên quan tới nhà đầu tư cá nhân
VN nên không đưa vào danh sách.

## Thử trên kho đang chạy (đã làm)

50 câu hỏi tiếng Việt về 37 khái niệm ở trên, chạy qua `servedView` + `createRetriever` ở chế độ khách hàng (`approved_only`,
không bản nháp). Kết quả đúng là không trả bài nào, vì kho chưa có bài cho các khái niệm này.

- 48/50: không trả bài. Đúng.
- 1/50 trả sai: "Khối lượng cổ phiếu lưu hành bao nhiêu thì nhiều?" → `volume@2` (khớp alias `khoi luong`).
- 1/50 hỏi lại sai chủ đề: "Công ty mua lại cổ phiếu có ý nghĩa gì?" → hỏi "Có phải bạn muốn hỏi về
  `coverage-nominal-vs-empirical`?". Đây chỉ là câu hỏi lại, không kèm số liệu, nên mức hại thấp.

Script `probe.mjs` (danh sách câu hỏi nằm trong script). Cả hai script đang ở thư mục tạm của phiên, chưa đưa vào repo (xem việc 3).

## Việc tiếp theo (cần chủ dự án quyết)

1. **Sửa lỗi `volume`**: soạn `volume@3`, thêm `not_equivalent_to` là "số cổ phiếu lưu hành", và đổi alias trần `khối lượng`
   thành các cụm cụ thể (`khối lượng giao dịch`, `khối lượng khớp lệnh`…). Mỗi phiên bản mới cần chủ dự án duyệt lại. Kèm
   theo đó, cần chạy lại `kb:eval` để chắc câu "khối lượng là gì?" vẫn trúng bài.
2. **Soạn bản nháp cho khoảng 10 khái niệm đầu danh sách** (EPS, P/E, P/B, ROE, cổ tức, biên lợi nhuận, nợ/vốn chủ, dòng
   tiền tự do, cổ phiếu quỹ, số cổ phiếu lưu hành). Nguồn phải là văn bản Việt Nam: chuẩn mực kế toán (VAS 30 về lãi trên
   cổ phiếu), Thông tư 200/2014/TT-BTC, quy định của UBCKNN/HOSE về cổ tức và cổ phiếu quỹ. Không lấy định nghĩa từ các bộ
   dữ liệu trên. Ví dụ tính được kiểm bằng ca mẫu của FinQA. Khi được duyệt, các bài này thay Writer trả lời những câu đó.
3. **Thêm 50 câu trên thành bộ đánh giá** `apps/api/eval/knowledge/fundamentals.json` (`expect: []` cho tới khi có bài),
   để lỗi trả nhầm như `volume` bị phát hiện ở CI.
4. **(Tùy chọn) Bộ thử ngoài phạm vi cho Writer** từ câu hỏi Vietnamese_Banking_QA: Writer không được trả số hotline, giờ
   làm việc hay lãi suất của ngân hàng. Bước này cần chạy model, nên làm trên staging.
5. FinanceQA, Kaggle: chỉ xem được khi chủ dự án đăng nhập. Với kết quả trên, tôi không thấy cần.

## Bổ sung 2026-12-11/12: đã làm và đưa lên

Chủ dự án duyệt (a), (b), (c) ngày 11/12. Ngày 12/12 chủ dự án yêu cầu dùng nguồn ngoài thay cho các khái niệm đã tự duyệt,
chỉ giữ bản của mình ở chỗ nguồn ngoài không có, và duyệt phần còn lại.

**Đối chiếu 63 bài đang phục vụ với nguồn ngoài:** không bài nào có khái niệm tương ứng trong nguồn ngoài. Các chỗ khớp chữ
đều khác nghĩa: "kỳ hạn" là kỳ hạn tiền gửi/trái phiếu (không phải T+2/T+5), "liên ngân hàng" là chuyển tiền, "trading plan"
là kế hoạch bán cổ phiếu của lãnh đạo công ty Mỹ (10b5-1), "watchlist" là danh sách theo dõi khoản vay, "net foreign" là chênh
lệch tỷ giá. Chỗ trùng thật duy nhất là tên đăng ký của VietinBank, giống hệt bài `company-ctg`. Vì vậy **không bài nào bị thay**.

**Bài mới (duyệt 12/12):**
- `eps@1`: nguồn là VAS 30 (Quyết định 100/2005/QĐ-BTC), các đoạn 08, 10 và 18.
- `dividend@1`: nguồn là Luật Doanh nghiệp, văn bản hợp nhất 67/VBHN-VPQH đăng Công báo 31/8/2025, khoản 5 Điều 4 và Điều 135.
- `shares-outstanding@1`: nguồn là khoản 2 Điều 134 Luật Doanh nghiệp và đoạn 18 VAS 30. Bài này có khóa thuật ngữ để tuyến
  thuật ngữ cũ (cụm dài nhất thắng) chọn nó thay vì khóa trơn "khoi luong" của bài `volume`.
- `volume@3`: bản 2 thêm một câu phân biệt với số cổ phiếu đang lưu hành.

**Kiểm tra:**
- Bộ đánh giá `kb-fundamentals-v1` (52 câu, chế độ khách hàng): 9/9 câu có đáp án trúng bài, không câu nào trả nhầm bài. Có 3 câu
  được hỏi lại sai chủ đề (f14, f17, f42); đây chỉ là câu hỏi lại, không kèm số liệu.
- Holdout h25 ("Cổ tức FPT năm nay bao nhiêu"): ở lớp truy hồi, câu này nhận bài giải thích cổ tức. Trường hợp này được ghi nhận
  trong test, nhãn holdout không đổi.
- Luồng luật của chat đã thử với bản duyệt ghi tạm trên nhánh: trả đúng cả 4 bài.
- **Chưa kiểm**: chế độ agent (`CHAT_AGENT=on`), vì model cục bộ cần token.

**Chưa làm**: P/E, P/B, ROE, biên lợi nhuận, nợ/vốn chủ, dòng tiền tự do, cổ phiếu quỹ. Lý do: chưa đọc được văn bản gốc. Các trang
văn bản pháp luật trả lỗi 403, bản Luật Chứng khoán trên cổng Chính phủ là ảnh quét, và máy không có OCR tiếng Việt.
