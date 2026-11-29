# Thiết kế: lịch giao dịch có phạm vi xác nhận, đồng bộ từ thông báo HNX

Ngày: 2026-11-29. Quyết định của chủ dự án (phương án A có điều kiện); phần ghi "quyết định của người viết" là chỗ người
triển khai chốt, chủ dự án có thể sửa.

## 1. Vì sao

Lịch nghỉ đang nhập tay bằng migration. Rủi ro chính không phải công gõ mà là **trả kết quả sai không cảnh báo**:
`calendarComplete(iso)` coi một năm là đủ khi bảng có bất kỳ ngày nghỉ nào trong năm đó. Database có đúng một dòng 2027
(`2027-01-01`), nên chat, thẻ dự báo và Trade Plan đều coi lịch 2027 là đủ. Thẻ dự báo trên web/mobile còn không kiểm gì.

## 2. Mục tiêu, ngoài phạm vi, thất bại

- **Mục tiêu P0:** lịch trả được trạng thái "chưa xác nhận". Ngày đích (T+2/T+5, ngày cổ phiếu về) đi qua vùng chưa xác
  nhận thì không hiển thị như dữ kiện chắc chắn.
- **Mục tiêu P1/P2 (plan riêng):** job hằng ngày đọc thông báo lịch nghỉ HTML của HNX, chạy chỉ báo cáo trước, sau tự ghi
  ca rõ ràng; ca mơ hồ gửi duyệt.
- **Ngoài phạm vi:** Investing.com (điều khoản cấm trích xuất tự động); OCR thông báo PDF HOSE; dịch vụ lịch VSDC riêng;
  để LLM quyết định ngày có phiên.
- **Thất bại dù chạy được:** một ngày nghỉ lẻ mở rộng phạm vi xác nhận; văn bản chỉ của HNX sửa lịch HOSE; lịch công cụ nợ
  đánh dấu lịch cổ phiếu là đủ; suy đoán từ VN-Index thành bản ghi chính thức; lỗi nguồn được hiểu là "không có ngày nghỉ mới";
  tắt xác minh TLS.

## 3. Mô hình

- `market_holidays` giữ nguyên: ngày nào đã biết là nghỉ.
- Bảng mới `market_calendar_coverage`: khoảng ngày mà "không có bản ghi nghỉ" đủ để kết luận có phiên, kèm thị trường áp
  dụng và nguồn. Chỉ khoảng có `exchanges` chứa cả `HOSE` và `HNX` được dùng, vì hệ thống dùng một lịch chung cho mọi mã
  (quyết định của người viết; tách lịch theo sàn khi có mã/sàn cần lịch riêng).
- `confirmedThrough` = ngày cuối của chuỗi khoảng xác nhận liền nhau chứa hôm nay (giờ VN). Không có thì `null`.
- Trạng thái một ngày:

| Trạng thái | Khi nào | Sản phẩm |
|---|---|---|
| `closed` | Thứ Bảy/Chủ nhật, hoặc có trong `market_holidays` | Chat nói nghỉ, nêu lý do; đếm phiên bỏ qua |
| `scheduled_session` | Ngày thường, không nghỉ, `≤ confirmedThrough` | Chat nói "có phiên theo lịch" |
| `unknown` | Ngày thường ngoài phạm vi xác nhận | Chat: "StockSenseVN chưa có lịch giao dịch đã xác nhận cho ngày này, nên chưa thể kết luận có phiên."; thẻ và Trade Plan không ghi ngày đích chắc chắn |

- Phép đếm N phiên trả `null` nếu ngày kết quả vượt `confirmedThrough` (đếm tiến nên mọi ngày đi qua đều ≤ ngày kết quả).
- Suy đoán "ngày thường không có phiên VN-Index" giữ như hiện tại cho phép đếm quá khứ, không bao giờ mở rộng phạm vi xác
  nhận và không được job đồng bộ ghi thành bản ghi chính thức. Job giá chỉ đọc `market_holidays`: không đổi.
- Ngày cổ phiếu về trong Trade Plan ghi rõ là ước tính theo lịch phiên, chưa đối chiếu lịch thanh toán VSDC.
- `forecast_ranges` không có cột phiên đích (AI_Core không gửi); chat và web cùng tính từ `dataDate`, cùng hàm.

## 4. Đồng bộ HNX (P1/P2, plan riêng)

- Nguồn: mục "Lịch nghỉ giao dịch" HTML của HNX. Lưu URL, số văn bản, phạm vi, ngày hiệu lực, nội dung gốc. Tách ngày nghỉ,
  ngày giao dịch trở lại, ngày làm bù (ví dụ: nghỉ thêm 02/01/2026, giao dịch lại 05/01/2026, thứ Bảy 10/01/2026 làm bù không
  giao dịch).
- Chỉ ghi sang lịch chung khi văn bản nêu rõ phạm vi gồm HOSE, hoặc có thông báo HOSE xác nhận; ngược lại gửi duyệt.
- `dry-run` trước; tự ghi một giao dịch DB cùng phiên bản lịch; chạy lại cùng văn bản không sinh dòng trùng; không xóa ngày
  cũ vì vắng mặt trong thông báo bổ sung.
- Lỗi TLS, HTML đổi cấu trúc, kết quả rỗng bất thường: giữ lịch đang dùng, báo lỗi, ghi lần đồng bộ thành công gần nhất.
- **TLS đã kiểm từ máy chạy job (2026-11-29):** `hnx.vn` chỉ gửi chứng chỉ lá, thiếu trung gian
  `GlobalSign GCC R3 EV TLS CA 2025` (`Verify return code: 21`), không có proxy. Không tắt xác minh, không lấy chứng chỉ từ
  kết nối lỗi. Lựa chọn còn lại cho plan P1: lấy chứng chỉ trung gian từ kho chính thức của GlobalSign và nạp qua
  `NODE_EXTRA_CA_CERTS`, hoặc chờ HNX sửa chuỗi.

## 5. Nghiệm thu

| Ưu tiên | Đạt khi |
|---|---|
| P0 | 2027 chỉ có một dòng không còn được coi là đủ; phép đếm qua vùng chưa xác nhận không trả ngày chắc chắn; 24/11/2026 được bỏ qua khi đếm phiên |
| P1 | Đọc đúng lịch năm và thông báo bổ sung trên staging, TLS được xác minh, chỉ báo cáo; văn bản chỉ của HNX không sửa lịch chung; nguồn hỏng không sinh bản ghi |
| P2 | Tự ghi ca rõ ràng, chạy lại không trùng, khôi phục được phiên bản trước; tắt LM Studio chat vẫn trả đúng trạng thái lịch |
