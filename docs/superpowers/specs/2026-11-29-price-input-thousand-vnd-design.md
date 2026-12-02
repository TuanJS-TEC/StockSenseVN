# Nhập giá theo nghìn đồng, hiển thị tiền đầy đủ

## Mục đích

Người dùng nhập giá theo nghìn đồng như trên bảng giá. Số tiền và lãi/lỗ được đọc thành "tỉ, triệu, nghìn, đồng", đúng với giá trị đã nhập.

Hiện nay form Portfolio ghi nhãn "Nghìn đồng" (phần chưa commit) nhưng vẫn gửi nguyên số gõ vào, nên giá bị hiểu là đồng và lãi/lỗ sai.

## Quy tắc

1. **Lưu trữ:** API và cơ sở dữ liệu giữ đơn vị đồng. Chỉ web quy đổi.
2. **Ô nhập:** đơn vị nghìn đồng. Khi lưu: `Math.round(số_nhập × 1000)`. Khi mở ra sửa: `giá_đồng / 1000`. Ô dùng `type="number" step="any"`; giá phải lớn hơn 0, phí từ 0 trở lên. Nhãn ghi "(nghìn đồng)".
3. **Đọc lại khi gõ:** dưới mỗi ô nhập có dòng `= 1 triệu 500 nghìn đồng`. Ô trống hoặc số không hợp lệ thì không hiện.
4. **Số tiền** (phí, giá trị thị trường, giá vốn đang nắm, lãi/lỗ): hiển thị đầy đủ, làm tròn đến đồng.
   - `1253400000` → `1 tỉ 253 triệu 400 nghìn đồng`
   - `25550` → `25 nghìn 550 đồng`
   - `1000000050` → `1 tỉ 50 đồng` (bỏ nhóm bằng 0)
   - `0` → `0 đồng`
   - `1500000000000` → `1.500 tỉ đồng`
   - Số âm bắt đầu bằng `−`. Riêng lãi/lỗ, số dương bắt đầu bằng `+`. Phần trăm giữ nguyên.
5. **Giá một cổ phiếu:** hiển thị theo nghìn đồng, 2 đến 3 chữ số lẻ (`25,50`, `25,555`). Tiêu đề cột hoặc ghi chú nêu rõ đơn vị.

## Phạm vi

| Trang | Ô nhập (quy tắc 2, 3) | Số tiền (quy tắc 4) | Giá một cổ phiếu (quy tắc 5) |
|---|---|---|---|
| Portfolio | giá, phí | 4 thẻ tổng, lãi/lỗ từng vị thế, phí trong bảng giao dịch | giá vốn BQ, giá đóng cửa, giá giao dịch |
| Trade Plan | vùng vào (2 ô), cắt lỗ, mục tiêu, giá thoát | lãi/lỗ kế hoạch đã đóng | thẻ kế hoạch, chi tiết, giá vào tham chiếu, gợi ý dải T+5 và nút "Dùng cận", giá thị trường lúc lập, dải đã lưu, lịch sử chỉnh sửa (chỉ các trường giá) |
| Watchlist | giá mục tiêu của quy tắc cảnh báo | | cột Giá, mô tả quy tắc |
| Journal | | lãi/lỗ: thẻ thống kê, bảng bản ghi, chi tiết, bảng theo kỳ | kế hoạch gốc, giá thoát, giá lúc lập |

Ô cảnh báo nhanh trong `FocusShell.jsx` đã quy đổi đúng. Chỉ thêm dòng đọc lại nếu vừa bố cục.

**Trade Plan:** tính R:R, tính khối lượng, `PlanBandPanel` và API đều phải nhận giá theo đồng. Giá điền sẵn khi chọn kế hoạch, khi chọn lý do đóng và khi bấm "Dùng cận" phải đổi sang nghìn đồng.

**CSV:** file vẫn dùng đồng, nên file cũ và file mẫu không đổi. Bảng xem trước và phần hướng dẫn ghi rõ "đồng".

## Không làm

- Không đổi API, cơ sở dữ liệu hay `mockApi.js`.
- Không đổi ô vốn đầu tư và bộ lọc giá ở Screener.
- Không đổi chữ do server tạo (PDF, nội dung cảnh báo, nhận xét về dải) và nhãn trên biểu đồ.
- Không tự sửa dữ liệu đã nhập sai. Người dùng sửa bằng nút "Sửa" hoặc xóa rồi nhập lại.

## Cách làm

| Cách | Đánh đổi |
|---|---|
| **A. Hàm quy đổi và hiển thị dùng chung (đã chọn)** | Ít thay đổi, dễ kiểm thử; mỗi form phải tự quy đổi |
| B. Ô nhập giá riêng, tự quy đổi | Quy đổi ở một chỗ; phải xử lý lúc đang gõ dở, dễ lỗi hơn |
| C. Đổi đơn vị lưu trữ sang nghìn đồng | Phải chuyển đổi dữ liệu và sửa API, dữ liệu thị trường; bị loại |

Các hàm đặt trong `apps/web/src/components/boardFormat.js`, nơi đã có định dạng giá theo nghìn đồng.

## Kiểm tra

- Một file test nhỏ cho hàm hiển thị và quy đổi, gồm các ví dụ ở quy tắc 4, số âm, và `25.555` → `25555`.
- Build web.
- Thử trên trình duyệt ở cổng test (3001/5174): nhập, sửa, lưu lại không đổi giá; R:R và khối lượng của Trade Plan đúng như trước với cùng giá theo đồng.
- Kiểm tra bố cục ở màn hình điện thoại, vì chuỗi tiền đầy đủ khá dài.

## Người triển khai tự quyết

Tên hàm, và cách xuống dòng chuỗi tiền dài trong thẻ và bảng.
