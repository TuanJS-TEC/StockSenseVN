# Mẫu tiếp nhận hồ sơ doanh nghiệp (category `company`)

Chưa có hồ sơ doanh nghiệp nào trong kho. Không điền từ trí nhớ của model, không lấy từ trang tổng hợp không rõ nguồn.
Mỗi hồ sơ là một entry `company-<mã viết thường>@<version>.json` theo schema ở `README.md`, `status: "draft"`.

## Phạm vi

Các mã đang bật trong `symbols` (`is_enabled = true`). Danh sách thay đổi theo cấu hình; lấy danh sách lúc soạn bằng truy vấn
chỉ đọc, ghi ngày truy vấn vào `sources` (`type: "db"`). Ngày 2026-12-04 có 30 mã bật, 23 mã có mô hình.

## Nguồn được chấp nhận

1. Báo cáo thường niên, điều lệ, bản cáo bạch, công bố thông tin trên trang quan hệ nhà đầu tư của chính doanh nghiệp.
2. Công bố thông tin trên trang của sở giao dịch (HOSE, HNX) hoặc UBCKNN.
3. Nguồn khác chỉ khi chủ dự án ghi rõ được phép dùng.

Mỗi nguồn: `{ type: "url", title, ref: <URL https>, revision: <số/ngày văn bản nếu có>, section: <trang/mục>, checked_at }`.

## Trường

| Trường | Cách điền |
|---|---|
| `title` | Tên pháp lý đầy đủ theo nguồn chính thức |
| `aliases` | Tên giao dịch, tên viết tắt (≥ 3 ký tự); không dùng mã CK làm alias (mã đi qua luật nhận diện mã) |
| `definition` | Ngành nghề kinh doanh chính, theo nguồn, có `section` |
| `implementation_definition` | Để `null` (không áp dụng) |
| `answer_short` | 2–3 câu: ngành nghề chính, sàn niêm yết, năm thành lập hoặc niêm yết; mỗi ý có trong nguồn |
| `limitations` | "Thông tin theo <tài liệu> ngày <…>; có thể đã thay đổi." |
| `effective_from` | Ngày hiệu lực của tài liệu nguồn, không phải ngày soạn |
| `review_after` | Tối đa 12 tháng sau `effective_from`, hoặc khi có báo cáo thường niên mới |
| `unresolved` | Ý nào chưa có nguồn thì ghi ở đây |

Không đưa vào hồ sơ: giá, vốn hóa, P/E, doanh thu, lợi nhuận, cổ tức, ban lãnh đạo hiện tại hay tỷ lệ sở hữu. Đó là dữ liệu thay
đổi theo thời gian; nếu cần, phải có adapter runtime riêng với ngày dữ liệu.

## Trạng thái (2026-12-04)

26 hồ sơ nháp `company-<mã>@1` (25/30 mã VN30 kỳ 7/2026 và PLX) đã soạn từ báo cáo thường niên 2025 hoặc 2024; 5 mã chưa có nguồn. Chi tiết:
`docs/reports/2026-12-04-company-profiles.md`.

## Việc còn lại (bản đầu)

Agent không có nguồn chính thức đã được duyệt trong môi trường này, nên chưa tạo hồ sơ nào. Cần chủ dự án: (1) chọn nguồn được
phép, (2) chỉ định người soạn, (3) duyệt từng hồ sơ như mọi entry khác.
