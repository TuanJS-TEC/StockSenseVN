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

## 3. Mô hình (bản sửa 2 theo review của chủ dự án, 2026-11-29)

- `market_holidays` giữ nguyên: ngày nghỉ chung đã có căn cứ. Không ghi ngày tạm ngừng của riêng một nhóm mã vào đây (job giá
  đọc bảng này và sẽ bỏ nhầm phiên của mã khác).
- Bảng mới `market_calendar_coverage`: mỗi dòng là một khoảng ngày **một sàn** (`HOSE` hoặc `HNX`) đã xác nhận bằng **lịch đầy
  đủ** có nguồn. Phạm vi chung = phần giao của các khoảng HOSE (đã gộp) với các khoảng HNX (đã gộp); hai văn bản độc lập được
  phép. Thông báo bổ sung không mở rộng phạm vi.
- Bảng mới `symbol_session_exceptions`: ngoại lệ đã xác nhận của từng mã (tạm ngừng, chuyển sàn), có nguồn.
- **Tra từng ngày:** `dayStatus(date)` = `closed` nếu cuối tuần (VN không có phiên cuối tuần) hoặc có trong `market_holidays`;
  `scheduled_session` chỉ khi chính ngày đó nằm trong một khoảng của phạm vi chung; còn lại `unknown`. Ngày thường VN-Index
  không có phiên mà không có trong `market_holidays` cũng là `unknown` (mâu thuẫn chưa giải quyết); suy đoán này chỉ còn dùng
  cho mốc dải đã có (`bandCutoff`) như hiện tại.
- **Đếm phiên:** từ ngày sau `dataDate`, bỏ `closed`, đếm `scheduled_session`, dừng ở `unknown` đầu tiên →
  `{ status: 'calendar_incomplete', firstUnknownDate }`; đủ N phiên → `{ status: 'ok', date }`.
- `confirmedThrough`: ngày cuối của khoảng chung chứa hôm nay. **Chỉ để hiển thị và cảnh báo**, không dùng để phân loại ngày.
- `calendarVersion`: mã băm ngắn của ngày nghỉ, phạm vi chung và ngoại lệ; trả kèm mọi ngày đích.
- **Ngày đích của dự báo** được tính một lần ở backend (repository) cho mỗi dải: `target = { date, status, firstUnknownDate,
  calendarVersion }`, `status` ∈ `confirmed` | `calendar_incomplete` | `symbol_exception`. Web, mobile, chat và Trade Plan đọc
  cùng trường này. AI_Core định nghĩa đích là phiên thứ h trong chuỗi giá (`ai_core/prices/labels.py`: `shift(-h)`), nên ngày
  là nhãn hiển thị và được tính lại theo phiên bản lịch mới. Mã có ngoại lệ trong (dataDate, đích] → `symbol_exception`,
  không ghi ngày.
- Chat trả lời lịch ở cấp **thị trường** ("theo lịch thị trường"), không khẳng định một mã cụ thể có phiên. "Đang giao dịch"
  cần giờ phiên: không trả lời từ lịch ngày (giữ quy tắc 14:45 hiện có). `unknown` dùng mẫu cố định từ backend.
- Ngày cổ phiếu về trong Trade Plan ghi rõ là ước tính theo lịch phiên, chưa đối chiếu lịch thanh toán VSDC.
- **Rủi ro ngoài phạm vi lịch (ghi nhận):** VNX thông báo toàn bộ cổ phiếu niêm yết HNX chuyển sang HOSE, ngày giao dịch đầu
  tiên dự kiến 28/12/2026. IDC, PVS, SHS đang theo dõi thuộc diện này; `symbols.exchange` và biên độ (`cumulativeLimit`) phải
  đổi đúng ngày, việc riêng.

## 4. Đồng bộ HNX (P1/P2, plan riêng)

- Nguồn: mục "Lịch nghỉ giao dịch" HTML của HNX. Lưu URL, số văn bản, phạm vi, ngày hiệu lực, nội dung gốc. Tách ngày nghỉ,
  ngày giao dịch trở lại, ngày làm bù (ví dụ: nghỉ thêm 02/01/2026, giao dịch lại 05/01/2026, thứ Bảy 10/01/2026 làm bù không
  giao dịch).
- Chỉ ghi sang lịch chung khi văn bản nêu rõ phạm vi gồm HOSE, hoặc có thông báo HOSE xác nhận; ngược lại gửi duyệt.
- `dry-run` trước; tự ghi một giao dịch DB cùng phiên bản lịch; chạy lại cùng văn bản không sinh dòng trùng; không xóa ngày
  cũ vì vắng mặt trong thông báo bổ sung.
- Lỗi TLS, HTML đổi cấu trúc, kết quả rỗng bất thường, phạm vi không rõ, nguồn mâu thuẫn: giữ lịch đang dùng, không tăng mốc
  đồng bộ thành công, cảnh báo kèm lý do.
- Phân loại văn bản: **lịch đầy đủ** được mở rộng phạm vi của đúng sàn đó; **thông báo bổ sung** chỉ đổi các ngày nó nêu,
  trừ khi ghi rõ thay thế lịch cũ. Ghi ngày nghỉ, phạm vi và phiên bản lịch trong cùng một giao dịch DB.
- **TLS đã kiểm từ máy chạy job (2026-11-29):** `hnx.vn` chỉ gửi chứng chỉ lá, thiếu trung gian
  `GlobalSign GCC R3 EV TLS CA 2025` (`Verify return code: 21`), không có proxy. Không tắt xác minh, không lấy chứng chỉ từ
  kết nối lỗi. Lựa chọn còn lại cho plan P1: PEM của GlobalSign (hạn 16/07/2027) nạp qua
  `NODE_EXTRA_CA_CERTS` **chỉ trong tiến trình job**, không cho API/chat; theo dõi hạn và gỡ khi HNX phục vụ đủ chuỗi.

## 5. Nghiệm thu

| Ưu tiên | Đạt khi |
|---|---|
| P0 | Ngày nghỉ lẻ 2027 là `closed`, ngày thường chưa bao phủ là `unknown`; ca trước cận dưới, khoảng trống, qua năm mới, bỏ 24/11/2026. Cùng `dataDate` và phiên bản lịch thì web, mobile, chat, Trade Plan cùng kết quả. Không có đường gọi model. 24–25/12 không vào `market_holidays`; mã chuyển sàn không được báo có phiên từ lịch chung |
| P1 | Đọc đúng lịch năm và thông báo bổ sung trên staging, TLS được xác minh, chỉ báo cáo; văn bản chỉ của HNX không sửa lịch chung; nguồn hỏng không sinh bản ghi |
| P2 | Tự ghi ca rõ ràng, chạy lại không trùng, thông báo bổ sung không mở rộng phạm vi, khôi phục được cả ngày nghỉ lẫn phạm vi của phiên bản trước |
