# StockSense VN (IDSS)

Hệ thống hỗ trợ quyết định đầu tư cổ phiếu (Investment Decision Support System) cho thị trường Việt Nam: xem dải giá dự báo và mức biến động T+2/T+5, theo dõi watchlist và cảnh báo, sàng lọc cổ phiếu, tự lập Trade Plan, ghi Portfolio và Journal, xuất báo cáo PDF, nhận thông báo qua email/Telegram.

> Dự báo, tín hiệu, Trade Plan và nội dung Chat chỉ mang tính tham khảo, **không phải tư vấn đầu tư**. Hệ thống không đặt lệnh giao dịch.

Hiện trạng: các chức năng không phụ thuộc mô hình AI đã chạy với dữ liệu thật (giá SSI, tin CafeF/VnExpress). Dự báo, chỉ số thị trường và tỷ lệ nhãn vẫn là **dữ liệu mẫu** cho đến khi có mô hình; Chat trả `503 CHAT_MODEL_NOT_READY`. Chưa sẵn sàng cho production.

## Công nghệ

| Phần | Công nghệ |
| --- | --- |
| Web | React 19, Vite 8 (`apps/web`) |
| API | Node.js 22, Fastify 5, pg, pdfkit, nodemailer (`apps/api`) |
| Worker | Node.js: đồng bộ giá SSI, tin tức, cảnh báo, gửi thông báo, pipeline hằng ngày (`apps/worker`) |
| Thư viện dùng chung | Vai trò và quyền, chính sách mật khẩu, tính R:R và khối lượng (`packages/core`) |
| CSDL | PostgreSQL 17 qua Docker Compose; migration ở `db/migrations`|

```text
apps/api        REST API /api/v1
apps/web        giao diện web
apps/worker     tác vụ nền
packages/core   code dùng chung web và API
db/             migrate.js, seed-demo.js, bootstrap-admin.js, migrations/
openapi.yaml    hợp đồng API
Tài liệu chạy dự án/   Project Brief, PRD, SDD, báo cáo tiến độ
```

## Yêu cầu

- Node.js ≥ 22.12
- Docker Desktop (để chạy PostgreSQL)

## Cài đặt lần đầu

```sh
npm install
cp .env.example .env                                   # PowerShell: Copy-Item .env.example .env
cp apps/web/.env.real.example apps/web/.env.local      # web gọi API thật
docker compose up -d db
npm run db:migrate
npm run db:seed:demo
```

`db:seed:demo` nạp 30 mã theo dõi, dự báo mẫu và 4 tài khoản demo. 15 mã HOSE do nhóm mô hình chốt (FPT, VNM, STB, ACB, SSI, VIC, HPG, VCB, MSN, MBB, GAS, MWG, VPB, VRE, TCB) có dự báo và trang chi tiết; 15 mã còn lại (BID, CTG, HDB, VHM, PLX, SAB, VJC, GVR, DGC, PNJ, REE, KDH trên HOSE; SHS, PVS, IDC trên HNX) chỉ hiện giá trên Tổng quan, Bảng giá, Screener và tìm kiếm (`symbols.analysis_enabled = false`); bấm vào sẽ báo "Hệ thống chưa hỗ trợ phân tích sâu mã này". Rổ VN30/VN100/HNX30 dùng cho bộ lọc nhóm là danh sách cố định trong bảng `index_memberships` (migration 023). Chạy lại lệnh này sẽ đặt lại mật khẩu và mở khóa các tài khoản demo; dùng `node --env-file=.env db/seed-demo.js --market-only` để chỉ cập nhật danh sách mã và dữ liệu mẫu mà không đụng tới tài khoản. Lệnh này không ghi đè giá thật từ SSI và tắt các mã không thuộc danh sách.

Sau khi seed, nạp giá thật 5 năm cho 30 mã và chỉ số (nhóm mô hình dùng 5 năm), ví dụ `--from 2021-10-27`: `node --env-file=../../.env src/cli.js --from <ngày bắt đầu>` trong `apps/worker` (truyền `--from` qua `npm run` sẽ bị npm bỏ mất).

Trong `.env`, đặt `AUTH_RATE_LIMIT_SECRET` là một chuỗi ngẫu nhiên ít nhất 32 ký tự (bắt buộc cho đăng ký và quên mật khẩu).

## Chạy

API và worker chạy trong Docker cùng PostgreSQL; chỉ web chạy bằng npm:

```sh
docker compose up -d --build       # db + api (http://127.0.0.1:3000) + worker; lần sau chỉ cần bật Docker Desktop
npm run dev:web                    # Web tại http://localhost:5173 (proxy /api sang cổng 3000)
```

- `api` tự chạy migration còn thiếu rồi mới khởi động; `worker` chạy hàng đợi job Admin và pipeline 15:30. Cả hai có `restart: unless-stopped` nên tự bật lại khi Docker Desktop khởi động, dữ liệu tự cập nhật mỗi ngày giao dịch mà không cần mở terminal.
- Container đọc cấu hình từ `.env` (SMTP, Telegram, `AUTH_RATE_LIMIT_SECRET`...); riêng `DATABASE_URL` được compose đặt lại để trỏ tới service `db`. Sau khi sửa `.env` hoặc mã nguồn api/worker, chạy lại `docker compose up -d --build`.
- Xem log: `docker compose logs -f api` hoặc `docker compose logs -f worker`.
- Điện thoại cùng Wi-Fi gọi API (thử app mobile): thêm `API_BIND=0.0.0.0` vào `.env`, chạy lại `docker compose up -d`, rồi dùng `http://<IP máy>:3000/api/v1`. Mặc định API chỉ mở cho chính máy này.
- App mobile (Expo, thư mục `mobile/`, có `node_modules` riêng): `cd mobile && npm install && npm start`, rồi quét mã QR bằng Expo Go. Chi tiết ở `mobile/README.md`.
- Tên project Compose cố định là `n` để dùng lại container `n-db-1` và volume dữ liệu `n_stocksense_pgdata` đã có.

Khi sửa mã API và muốn tự nạp lại theo từng lần lưu, tắt container API rồi chạy bằng npm (worker trong Docker vẫn chạy bình thường):

```sh
docker compose stop api
npm run dev:api                    # API tại http://127.0.0.1:3000, dùng DATABASE_URL trong .env
```

Giá ngày tự cập nhật: khi có DATABASE_URL, API kiểm tra 15 phút một lần (và ngay khi khởi động) xem mỗi mã đã có giá đến phiên đã đóng cửa gần nhất chưa (sau 15:30, bỏ qua cuối tuần và ngày nghỉ trong `market_holidays`). Thiếu thì API tự chạy đồng bộ SSI và lưu vào `daily_prices`: mã chưa có dữ liệu (DB trống, mã mới bật) nạp 5 năm lịch sử, mã bị chậm nạp đúng những phiên thiếu. Nhật ký chạy nằm trong log API và bảng `data_ingestion_runs`. Tắt bằng `PRICE_CATCHUP=off`.

Nạp dữ liệu thật ngay bằng tay (không bắt buộc):

```sh
npm run worker:market:sync         # giá OHLCV ngày từ SSI; thêm -- --from YYYY-MM-DD --to YYYY-MM-DD --symbols FPT,VNM nếu cần
npm run worker:news:sync           # tin CafeF (chuyên mục + trang tin theo mã), VnExpress; mặc định 7 ngày gần nhất
npm run worker:notifications:deliver
```

Nạp lịch sử tin theo mã từ một ngày (chạy trong `apps/worker`, mất vài phút): `node --env-file=../../.env src/news-cli.js --from 2021-01-01`.

Worker (container `worker`, hoặc `npm run worker:admin-jobs:watch` nếu không dùng Docker) tự xếp hàng pipeline hằng ngày (giá → tin → cảnh báo → gửi thông báo) sau 15:30 giờ Việt Nam, thứ Hai đến thứ Sáu. Đổi giờ bằng `ADMIN_JOBS_SCHEDULE_TIME=HH:MM`, tắt bằng `ADMIN_JOBS_SCHEDULE=off`. Job lỗi được thử lại tối đa 3 lần; nếu vẫn lỗi, mọi Admin nhận cảnh báo ở chuông thông báo, kèm email/Telegram nếu Admin đã liên kết kênh trong Cài đặt → Kênh thông báo.

## Tài khoản

Tài khoản demo do `db:seed:demo` tạo (`retail@`, `trader@`, `analyst@`, `admin@stocksense.vn`); mật khẩu đặt trong `db/seed-demo.js`. Chỉ dùng cho máy dev, không chạy seed trên bản công khai (seed đặt lại mật khẩu về mặc định).

Cách có tài khoản khác:

- **Retail:** tự đăng ký ở trang Đăng ký, bấm liên kết xác thực trong email rồi đăng nhập.
- **Trader:** tài khoản retail tự nâng cấp trong Cài đặt → Tài khoản & vai trò.
- **Analyst:** gửi yêu cầu trong Cài đặt; Admin duyệt ở Quản trị → Yêu cầu nâng quyền.
- **Admin:** không đăng ký công khai. Admin đầu tiên trên CSDL mới (chưa seed demo) tạo bằng lệnh:

  ```sh
  BOOTSTRAP_ADMIN_EMAIL=you@example.com BOOTSTRAP_ADMIN_PASSWORD='Mat-khau-manh-1' npm run db:bootstrap-admin
  ```

  Có thể điền hai biến này vào `.env` thay vì gõ trên dòng lệnh; nên xóa mật khẩu khỏi `.env` sau khi chạy. Tài khoản tạo ra phải đổi mật khẩu ở lần đăng nhập đầu. Lệnh chỉ chạy khi chưa có Admin nào; Admin tiếp theo do Admin hiện có tạo trong Quản trị.

## Cấu hình email (SMTP)

Email cần cho xác thực đăng ký, quên mật khẩu, xác minh kênh email và gửi cảnh báo. Với Gmail, tạo App Password (cần bật xác minh 2 bước) rồi điền vào `.env`:

```ini
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=ten-ban@gmail.com
SMTP_PASS=<app password 16 ký tự>
SMTP_FROM=StockSense VN <ten-ban@gmail.com>
PUBLIC_APP_URL=http://localhost:5173
```

Thư được gửi từ tài khoản Gmail này tới bất kỳ địa chỉ email nào người dùng đăng ký. Gmail giới hạn khoảng 500 người nhận mỗi ngày, nên chỉ dùng cho demo. Khi chưa cấu hình SMTP, liên kết xác thực được ghi vào log của `dev:api`.

Bật quên mật khẩu: `PASSWORD_RESET_ENABLED=true` và `VITE_PASSWORD_RESET_ENABLED=true` (cần SMTP, `PUBLIC_APP_URL`, `AUTH_RATE_LIMIT_SECRET`).

## Cấu hình khác

| Biến | Tác dụng |
| --- | --- |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET` | Kênh Telegram; webhook trỏ tới `/api/v1/notify/telegram/webhook`, cần địa chỉ HTTPS công khai |
| `REPORT_FONT_PATH` | Bắt buộc để xuất PDF tiếng Việt: `apps/api/assets/fonts/NotoSans-Regular.ttf` (thiếu thì API trả 503 `REPORT_FONT_NOT_CONFIGURED`) |
| `COOKIE_SECURE` | Đặt `true` khi chạy sau HTTPS |
| `HISTORY_CSV_EXPORT_ENABLED`, `VITE_HISTORY_CSV_EXPORT_ENABLED` | Bật xuất CSV lịch sử giá cho Analyst |
| `VITE_UI_THEME`, `VITE_NON_MODEL_CHART` | Giao diện focus, mã ngoài mô hình vẫn mở được trang biểu đồ đầy đủ |

## Tên miền production

Tên miền: **stocksense.id.vn**, chạy ngay trên máy này qua Cloudflare Tunnel (không mở cổng router). Chuỗi: người dùng → Cloudflare (HTTPS) → `cloudflared` → Caddy `127.0.0.1:8089` ([deploy/Caddyfile](deploy/Caddyfile): phục vụ `apps/web/dist`, proxy `/api` sang `127.0.0.1:3100`) → API. Dịch vụ `systemd --user`: `stocksense-caddy`, `stocksense-cloudflared` (file mẫu trong [deploy/](deploy/), cấu hình tunnel ở `cloudflared-config.yml`). Các giá trị `.env` production nằm cuối [.env.example](.env.example). Sau mỗi lần sửa web: `vite build`, Caddy tự phục vụ bản mới. Trước khi mở công khai: đổi mật khẩu hoặc xoá các tài khoản demo trong DB (`*@stocksense.vn`).

Sao lưu DB: cron chạy [deploy/backup-db.sh](deploy/backup-db.sh) lúc 02:30 mỗi đêm, giữ 14 bản trong `~/backups/stocksense-daily/` (log ở `backup.log` cùng thư mục). Khôi phục: `pg_restore --clean --if-exists -d "$DATABASE_URL" <file.dump>`.

Không đưa tệp `.env` lên kho mã.

## Chức năng theo vai trò

| Chức năng | Retail | Trader | Analyst | Admin |
| --- | :-: | :-: | :-: | :-: |
| Tổng quan, chi tiết mã, tin tức | ✓ | ✓ | ✓ | |
| Watchlist (tối đa 10 mã), cảnh báo giá, chuông thông báo | ✓ | ✓ | ✓ | |
| Screener, bộ lọc mẫu | ✓ | ✓ | ✓ | |
| Lưu bộ lọc Screener | | ✓ | ✓ | |
| Portfolio nhập tay, PDF danh mục | ✓ | ✓ | ✓ | |
| Import CSV, tổng quan và phân bổ danh mục | | ✓ | ✓ | |
| Trade Plan: R:R, khoảng cách % | ✓ | ✓ | ✓ | |
| Trade Plan: vốn, % rủi ro, khối lượng theo lô 100 | | ✓ | ✓ | |
| Journal từ Trade Plan đã đóng (xem, sửa ghi chú) | ✓ | ✓ | ✓ | |
| Journal ghi thủ công, thống kê, PDF theo kỳ | | ✓ | ✓ | |
| Kênh thông báo email/Telegram | ✓ | ✓ | ✓ | ✓ |
| Quản trị: người dùng, yêu cầu nâng quyền, job, audit, nhật ký gửi | | | | ✓ |

Admin không đọc được Portfolio, Trade Plan, Journal của người dùng.

## Kiểm thử

```sh
npm test            # vitest cho packages/core, API và worker
npm run build:web   # kiểm tra build giao diện
cd mobile && npm run check:bundle   # đóng gói app mobile cho Android và iOS
```

## Chế độ không cần CSDL

Nếu bỏ `DATABASE_URL`, API chạy bằng dữ liệu mẫu trong bộ nhớ (phiên cũng chỉ lưu trong bộ nhớ). Nếu đặt `VITE_API_MODE=mock` trong `apps/web/.env.local` (xem `apps/web/.env.example`), web dùng API giả trong trình duyệt. Hai chế độ này chỉ để phát triển giao diện; đăng ký, email và worker cần PostgreSQL.

## Tài liệu

- `Tài liệu chạy dự án/PROJECT_BRIEF_v0.0.4.md`: mục tiêu và phạm vi
- `Tài liệu chạy dự án/PRODUCT_REQUIREMENTS_DOCUMENT_v0.0.4.md`: yêu cầu (FR, NFR, use case, tiêu chí nghiệm thu)
- `Tài liệu chạy dự án/Software_Design_Document_v0.0.5.md`: kiến trúc, dữ liệu, API
- `Tài liệu chạy dự án/tiendo.md`: mức hoàn thành so với PRD
- `openapi.yaml`: hợp đồng API; `docs/web.md`: quy tắc vai trò ở giao diện
- `apps/worker/README.md`: tùy chọn đồng bộ dữ liệu và hạn chế của nguồn SSI
