# Email tổng kết phiên dạng bảng — thiết kế ngắn

**Mục đích.** Email tổng kết phiên (market digest, gửi 16:00 các ngày giao dịch cho mọi tài khoản đang hoạt động) đang là văn bản thường, khó đọc. Trình bày lại thành một bản báo cáo dạng bảng, **giữ nguyên nội dung**.

**Mục tiêu.** Email HTML gồm tiêu đề phiên và các bảng:
- Chỉ số: Chỉ số | Điểm | +/- điểm | % (VN-Index, VN30, HNX-Index).
- Thanh khoản HOSE: giá trị khớp lệnh và % so với phiên trước (một dòng; bỏ nếu không có số).
- Độ rộng thị trường: Sàn | Tăng (trần) | Đứng giá | Giảm (sàn).
- Top tăng / Top giảm trong các mã StockSense theo dõi: Mã | %.
- Khối ngoại: tổng mua/bán ròng, mã mua ròng và bán ròng nhiều nhất.
- Chân trang như hiện nay: miễn trừ "không phải khuyến nghị đầu tư", link Xem chi tiết, link tắt email.
Mục nào không có dữ liệu thì bỏ, như bản text hiện tại. Tăng tô xanh, giảm tô đỏ.

**Ngoài phạm vi.** Không thêm số liệu mới; không đổi hộp thông báo trên web (vẫn dùng `message` text); không đổi lịch, người nhận, cách thử lại.

**Không được xảy ra.** Mất bản text (email gửi cả `text` lẫn `html`); số liệu trong bảng khác số liệu trong câu text; chèn dữ liệu chưa escape vào HTML.

**Ràng buộc.** HTML email: bảng + style inline, không CSS ngoài, không ảnh, không script (Gmail/Outlook). Định dạng số dùng lại các hàm `vi-VN` có sẵn trong `market-digest.js`.

**Các cách đã cân nhắc.**
1. *Chọn:* `composeDigest` trả thêm `html`; lưu vào `user_alerts.payload.html` (cột jsonb có sẵn, không migration); lúc gửi đính kèm html. Lệnh `--to` dùng chung.
2. Lưu số liệu thô vào `payload`, dựng HTML lúc gửi — linh hoạt khi đổi mẫu nhưng phải tách phần định dạng dùng chung; chưa cần.
3. Tách câu text thành dòng bảng lúc gửi — phân tích lại câu tiếng Việt, dễ vỡ; loại.

**Thay đổi.**
- `jobs/market-digest.js`: `composeDigest` trả `{ date, title, message, html }`; `queueDigest` ghi `payload = {"html": ...}`.
- `jobs/notification-delivery.js`: thêm `alertHtml(row)` bọc html với chân trang + link (cùng nội dung `alertText`); gửi email với html khi `row.payload?.html` có.
- `providers/notifications.js`: `sendNotificationEmail(to, subject, text, html)` — `html` tuỳ chọn, các nơi gọi khác không đổi.
- `digest-cli.js --to`: gửi kèm html.
- Test: `market-digest.test.js` kiểm tra html có đủ các bảng và escape ký tự; test hiện có cho `message` giữ nguyên.

**Để người làm quyết.** Màu sắc, khoảng cách, font cụ thể của bảng.
