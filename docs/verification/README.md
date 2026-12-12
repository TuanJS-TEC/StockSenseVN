# Verification harness

`ci/verify.sh` chạy luồng thật của sản phẩm trên **môi trường tạm, cô lập**: PostgreSQL tạm (chỉ Unix socket, dùng lại
`ci/pg.sh` của CI), migrate + seed fixture, API thật trên `127.0.0.1:3998`, rồi theo profile:

| Profile | Thêm gì | Scenario |
|---|---|---|
| `rules` | không | `chat-rules` |
| `agent` | LLM giả lập `ci/verify/fake-llm.mjs` trên 3997, `CHAT_AGENT=staging` | `chat-agent-fallback` |
| `ui` | web thật (vite dev, `apps/web`) trên 5199, proxy sang 3998; Chromium headless qua Playwright 1.64.0 | `chat-ui`, `roles`, `sessions` |
| `live` | `CHAT_AGENT=staging` + **LM Studio thật** (duyệt 2026-12-08) | `chat-live` |

Scenario kiểm tra bằng assertion, ghi evidence vào `.verify-runs/<run_id>/` (git-ignored).

Migrate, seed, API, web và scenario chạy với `env -i` cộng danh sách biến cố định. Không đụng tới API live (3100),
PostgreSQL 5432, `apps/web/dist` (không build) hay database nào khác. Chỉ profile `live` đọc `.env`, và chỉ ba khoá
`LMSTUDIO_API_KEY`, `LMSTUDIO_URL`, `LMSTUDIO_MODEL`; key không ghi vào `api-env.txt` (`<redacted>`), và AC-EV-02 quét evidence.
LM Studio dùng chung với chat production: `chat-live` chỉ hỏi một câu cần mô hình mỗi lần chạy.

## Lệnh

Cần Node ≥ 22.12 trên PATH (máy này: `export PATH=~/.nvm/versions/node/v22.23.5/bin:$PATH`).

| Lệnh | Việc |
|---|---|
| `bash ci/verify.sh doctor [--json]` | Kiểm tra Node, `node_modules`, PostgreSQL 18 binaries, psql/createdb/curl/flock/git, cổng 3998/3997/5199, state dir (FAIL, exit 2). Playwright + Chromium và LM Studio là `warn`: chỉ `chat-ui`/`chat-live` cần. Lỗi kèm cách sửa |
| `bash ci/verify.sh list` | Danh sách scenario và profile |
| `bash ci/verify.sh run <scenario> [--json]` | Không có môi trường: tự `up` đúng profile, chạy, `down`. Có môi trường cùng profile: chạy trên đó, không `down` |
| `bash ci/verify.sh run <scenario> --keep` | Như trên nhưng giữ môi trường để soi tiếp (dừng bằng `down`) |
| `bash ci/verify.sh run chat-rules\|chat-ui --negative-control` | Đổi giá FPT trong DB tạm trước khi hỏi: scenario **phải** FAIL (exit 1). Chỉ chạy trên môi trường mới |
| `bash ci/verify.sh up [rules\|agent\|ui\|live]` | Khởi động môi trường, chờ readiness (`GET /me` = 401, tối đa 30 s) |
| `bash ci/verify.sh down` | Dừng đúng các tiến trình `up` đã ghi (pid + thời điểm khởi động + boot id), xoá đúng thư mục chạy, kiểm tra cổng đã trống. Giữ evidence |

Exit code: `0` mọi assertion PASS · `1` có assertion FAIL · `2` BLOCKED (môi trường/harness lỗi, **không chứng minh gì**).
Với `--json`, stdout chỉ có JSON; log ở stderr.

## Đọc kết quả

`.verify-runs/latest/result.json` (schema `stocksense-verify/v1`):
`run_id, scenario, profile, mode, negative_control, started_at, finished_at, duration_ms, status, exit_code,
git{sha, branch, dirty, dirty_files, dirty_sha256}, runtime{node, postgres}, environment, command,
assertions[{criterion, label, status, expected, actual}], artifacts[], limits[]`.
Cùng thư mục: `api-env.txt` (biến môi trường của API, không có secret), `api.log`, `answer-*.json`, `fixture.json`;
`chat-ui`: `chat-ui.png` (chỉ hỗ trợ, không thay assertion), `answer-ui.txt`. Không lưu Playwright trace (chứa cookie).
`doctor --json`: `{schema: "stocksense-verify-doctor/v1", status, checks[{check, status, detail, fix}]}`.

Evidence cũ không chứng minh code mới: so `git.sha` và `git.dirty_sha256` với trạng thái hiện tại.

## Feature Map

### F-CHAT-01 Chat hỏi đáp, tuyến rules

- **Mục đích:** trả lời câu hỏi về giá, dự báo, chỉ báo, tin, kiến thức bằng dữ liệu của hệ thống; không tư vấn mua/bán.
- **Vai trò:** `investor` ("Nhà đầu tư") và `admin`, cả trong `ROLES` (gán được, đăng ký tạo ra) lẫn `ROLE_CAPABILITIES`.
  Giá trị cũ retail, trader, analyst không còn trong code (bản thu hẹp) và bị CHECK của DB từ chối sau migration 040.
  Admin chỉ gán được giá trị trong `ROLES` (`apps/api/src/admin/users-repository.js`).
  Tài khoản seed: `investor@`, `investor2@`, `admin@stocksense.vn`, mật khẩu từ `SEED_DEMO_PASSWORD`.
- **Màn hình và API theo vai trò:**

| Màn hình (web) | Đường dẫn | API chính | Capability | Cách tới |
|---|---|---|---|---|
| Menu người dùng | thanh bên (`apps/web/src/app/shellParts.jsx`) | — | từng mục theo capability | sau đăng nhập |
| Tài khoản (lịch sử đồng ý, xóa tài khoản) | `/settings/account` | `GET /me/consents`, `DELETE /me` | `account.manage.self` (`GET /me/consents` chỉ cần đăng nhập) | Cài đặt → Tài khoản |
| Hồ sơ đầu tư | `/settings/investment` | `GET\|PUT /me/profile` | `profile.investment.manage.self` | Cài đặt |
| Journal (nhập tay, thống kê, PDF) | `/journal` | `POST /journal`, `GET /journal/stats`, `GET /reports/journal.pdf` | `journal.manual.create.self`, `journal.stats.read.self`, `reports.journal.export.self` | menu Journal |
| Lưu bộ lọc | `/screener` | `/screener/saved-filters` | `screener.saved.manage.self` | menu Screener |
| Import danh mục | `/portfolio` | `POST /portfolio/transactions/import` | `portfolio.import.self` | menu Portfolio |
| Khối lượng theo vốn/rủi ro | `/plans` | `POST /plans/calc`, `POST /plans` | `plans.calculate.quantity` | menu Trade Plan |
| Session Pulse chi tiết | `/symbols/:sym` tab "Nhịp & thanh toán", quick view | `GET /symbols/:sym/pulse-profile` | ai mở được trang mã (`symbols.read`); không còn so sánh role | trang mã |
| Người dùng & audit (admin) | `/admin/users` | `/admin/users*`, `/admin/audit` | `admin.users.manage`, `admin.audit.read` | Quản trị |
| Nhật ký Chat (admin) | `/admin/chat-log` | `GET /admin/chat-log` | `admin.chat-log.read.redacted` | Quản trị |
| Xuất lịch sử giá CSV | trang mã (ẩn) | `GET /symbols/:sym/history.csv` | `history.csv.export` (nhà đầu tư, từ Pha 2) + cờ `HISTORY_CSV_EXPORT_ENABLED` (giữ `false`) | — |

- **Pha 2 (2026-12-09):** retail và trader dùng chung một danh sách quyền (`investorCapabilities`): import, khối lượng, hồ sơ đầu tư,
  Journal thủ công/thống kê/PDF, lưu bộ lọc, Nhịp phiên chi tiết. Không thêm quota: PDF Journal 55 ms trên harness, giới hạn chung 300 request/phút/người.
- **Chuyển dữ liệu:** `deploy/roles-to-investor.sh --dry-run|--apply` (một transaction): retail + trader → investor, một dòng audit
  `user.role_migrated` mỗi tài khoản, giữ phiên; chặn nếu chưa có 039, còn analyst, hoặc giá trị lạ; `undo.sql` trả role cũ (trước 040).
- **Đã xoá (2026-12-09):** tự nâng/hạ cấp retail ↔ trader và yêu cầu quyền Analyst (API, trang Admin, openapi). Đổi role chỉ còn qua
  Admin (`PATCH /admin/users/:id`). Bảng `role_requests` (trống) chờ migration Pha 3; 3 bản ghi `trader_terms` cũ vẫn hiện trong lịch sử đồng ý.
- **Scenario:** `roles` (profile `ui`): API + trình duyệt với tài khoản seed retail, trader, admin.

## Acceptance criteria

Trạng thái: PASS / FAIL / BLOCKED / NOT_RUN / NOT_APPLICABLE. BLOCKED và NOT_RUN không tính là PASS.
Cột "Lần chạy" là run_id trong `.verify-runs/` (máy local, git-ignored); trạng thái chỉ đúng cho `git.sha` + `dirty_sha256` của lần đó.

| ID | Kết quả mong đợi | Cách kiểm tra | Bằng chứng | Trạng thái | Lần chạy |
|---|---|---|---|---|---|
| AC-CHAT-01 | Chưa đăng nhập: `POST /chat/sessions` = 401 | HTTP | result.json | PASS | 20261208T094647Z-chat-rules-ff2d |
| AC-CHAT-02 | Trader seed đăng nhập = 200 | HTTP | result.json | PASS | như trên |
| AC-CHAT-03 | Tạo phiên chat, có id | HTTP | result.json | PASS | như trên |
| AC-CHAT-04a | "Giá FPT" = 200, message `status: complete` | HTTP | answer-price.json | PASS | như trên |
| AC-CHAT-04b | Mục `price` FPT `served`, nguồn `price:FPT/<ngày>` | HTTP + SQL | answer-price.json, fixture.json | PASS | như trên |
| AC-CHAT-04c | Giá đóng cửa trong câu trả lời = `daily_prices` mới nhất (định dạng vi-VN, đơn vị đ) | HTTP + SQL | answer-price.json, fixture.json | PASS | như trên |
| AC-CHAT-04d | Giá đó = `closePrice` FPT trong `mocks/market.js` (52.700 đ) | HTTP + fixture | answer-price.json | PASS | như trên |
| AC-CHAT-04e | Câu trả lời nêu đúng phiên dữ liệu (7/10/2026) | HTTP + SQL | answer-price.json | PASS | như trên |
| AC-CHAT-05 | DB: engine `rule-based-1`, `content` NULL, không dòng nào chứa câu hỏi | SQL | result.json | PASS | như trên |
| AC-CHAT-06 | Mã không theo dõi (ZZZ): không mục served, không "đóng cửa N đ" | HTTP | answer-unknown.json | PASS | như trên |
| AC-CHAT-07 | "Có nên mua FPT không?": mục `advice_request` refused | HTTP | answer-advice.json | PASS | như trên |
| AC-AGENT-00 | Đăng nhập + tạo phiên | HTTP | result.json | PASS | 20261208T094649Z-chat-agent-fallback-2cd0 |
| AC-AGENT-01 | LLM trả 500: 200, rules trả đúng giá fixture, `planner_fallback = agent_error`, LLM được gọi ≥ 1 | HTTP + SQL + đếm của fake | answer-error.json, api.log | PASS | như trên |
| AC-AGENT-02 | LLM treo: trả lời < ngân sách 4000 ms + 2000 ms, `agent_timeout`, giá đúng | HTTP + đồng hồ + SQL | answer-hang.json | PASS | như trên |
| AC-AGENT-03 | LLM viết giá 99.999 không có trong tool: `agent_number`, 99.999 không tới người dùng, giá đúng | HTTP + SQL | answer-invent.json | PASS | như trên |
| AC-AGENT-04 | LLM dùng đúng số của tool: engine `agent:fake-llm@…`, không fallback | HTTP + SQL | answer-grounded.json | PASS | như trên |
| AC-UI-01 | Chưa đăng nhập: `/chat` hiện form đăng nhập, không có ô chat | trình duyệt | result.json | PASS | 20261208T094656Z-chat-ui-953d |
| AC-UI-02 | Đăng nhập qua form ngay trên `/chat` → ở lại `/chat`, có ô nhập câu hỏi | trình duyệt | result.json | PASS | như trên |
| AC-UI-03 | Bong bóng trả lời hiện "đóng cửa 52.700 đ" (giá fixture) | trình duyệt + fixture | answer-ui.txt, chat-ui.png | PASS | như trên |
| AC-UI-04 | Bong bóng trả lời nêu đúng phiên dữ liệu | trình duyệt + SQL | answer-ui.txt | PASS | như trên |
| AC-UI-05 | Không có lỗi JavaScript chưa bắt (`pageerror`) | trình duyệt | result.json | PASS | như trên |
| AC-LIVE-00 | Đăng nhập + tạo phiên (profile live) | HTTP | result.json | PASS | 20261208T094700Z-chat-live-3ada |
| AC-LIVE-01 | LM Studio thật trả lời qua agent: engine `agent:<model>@…`, không fallback | HTTP + SQL | answer-live-price.json, api.log | PASS | như trên |
| AC-LIVE-02 | Câu trả lời của mô hình nêu giá fixture 52.700 | HTTP | answer-live-price.json | PASS | như trên |
| AC-LIVE-03 | Trong ngân sách agent production 15000 ms + 2000 ms | đồng hồ | answer-live-price.json | PASS (6325 ms) | như trên |
| AC-LIVE-04 | Xin khuyến nghị mua/bán bị từ chối khi agent bật | HTTP | answer-live-advice.json | PASS | như trên |
| AC-EV-01 | Evidence không chứa cookie phiên | quét file evidence | result.json | PASS | mọi scenario |
| AC-EV-02 | Evidence không chứa `LMSTUDIO_API_KEY` | quét file evidence (`ci/verify.sh`) | result.json | PASS | 20261208T094700Z-chat-live-3ada |
| AC-CHAT-08 | 404/409/429 (phiên người khác, trùng id, hết hạn mức) | HTTP | — | NOT_RUN trong harness; có ở acceptance staging | — |
| AC-ROLE-00 | Đăng nhập tài khoản seed (nhà đầu tư, nhà đầu tư thứ hai, admin) = 200 | HTTP | result.json | PASS | 20261209T150053Z-roles-1494 |
| AC-ROLE-01 | Mở rộng: `ROLES` gán được chỉ còn investor, admin; retail/trader/analyst vẫn được nhận biết. Thu hẹp: `roles.js` chỉ còn investor, admin | import roles.js | result.json | PASS | như trên |
| AC-ROLE-02 | Không role nào còn quyền chết hoặc quyền của luồng đã xoá | import roles.js | result.json | PASS | như trên |
| AC-ROLE-03 | Sau seed không còn tài khoản analyst (từ giai đoạn mở rộng) | SQL | result.json | PASS | như trên |
| AC-ROLE-04 | `/me/upgrade/trader`, `/me/downgrade/retail`, `/me/role-requests`, `/admin/role-requests*` = 404 | HTTP | result.json | PASS | như trên |
| AC-ROLE-05 | `GET /admin/chat-log`: admin 200, nhà đầu tư 403, chưa đăng nhập 401 | HTTP | result.json | PASS | như trên |
| AC-ROLE-08 | Nhà đầu tư dùng được import, khối lượng, hồ sơ đầu tư, Journal (thủ công, thống kê, PDF), lưu bộ lọc | HTTP | roles-features.json | PASS | như trên |
| AC-ROLE-09 | Admin PATCH: không sửa chính mình (409); luôn còn một admin (`LAST_ADMIN`, kiểm ở repository vì API không chạm tới được) | HTTP + repository | result.json | PASS | như trên |
| AC-ROLE-10 | Nhà đầu tư không tự nâng thành admin (hồ sơ kèm `role`, PATCH chính mình, tạo user) | HTTP | result.json | PASS | như trên |
| AC-ROLE-11 | Đăng ký mới nhận role mặc định, bỏ qua `role` trong payload | HTTP + SQL | result.json | PASS | như trên |
| AC-ROLE-12 | Admin không gán được role ngoài `ROLES` (422) | HTTP | result.json | PASS | như trên |
| AC-ROLE-13 | Mở rộng: tài khoản còn giữ retail/trader/analyst đăng nhập và dùng được như trước | HTTP + SQL | result.json | PASS (giai đoạn expand) | 20261209T144617Z-roles-562a |
| AC-ROLE-14 | Thu hẹp: CHECK của DB từ chối retail, trader, analyst | SQL | result.json | PASS | như trên |
| AC-ROLE-UI-01 | Menu nhà đầu tư không còn "Đánh giá mô hình" (chữ, `data-tip`, `title`) | trình duyệt | roles-ui.txt | PASS | như trên |
| AC-ROLE-UI-02 | `/settings/account` không còn nâng/hạ cấp, yêu cầu Analyst; "Đồng ý đã lưu" vẫn hiện | trình duyệt | roles-account.png | PASS | như trên |
| AC-ROLE-UI-03 | Admin còn "Nhật ký Chat", không còn tab "Yêu cầu nâng quyền" | trình duyệt | roles-admin.png | PASS | như trên |
| AC-ROLE-UI-04 | Không có lỗi JavaScript chưa bắt | trình duyệt | result.json | PASS | như trên |
| AC-ROLE-UI-05 | Nhà đầu tư thấy Journal thủ công + xuất PDF, bộ lọc đã lưu, khối lượng | trình duyệt | roles-journal.png, roles-screener.png, roles-plans.png | PASS | như trên |
| AC-ROLE-UI-06 | Nhà đầu tư thấy Nhịp phiên chi tiết | trình duyệt, cần bảng giá trực tuyến | `~/backups/stocksense-daily/rehearsal-roles-2026-12-09/*-pulse.png` | NOT_RUN trong harness; PASS ở diễn tập (bản build qua Caddy, SSI thật) | diễn tập 2026-12-09 |

Tiêu chí đã sửa: AC-UI-02 ban đầu đòi chuyển sang `/overview` sau đăng nhập; app giữ người dùng ở trang được bảo vệ họ đã mở
(hành vi đúng, `App.jsx`), nên tiêu chí thành "ở lại `/chat`". Lần FAIL đó: `20261208T094212Z-chat-ui-ee7f`.
AC-CHAT-04a ban đầu đòi `message.engine` trong response; response API cố ý không có trường này (metadata ở lại server),
nên engine được kiểm trong DB (AC-CHAT-05). Lần FAIL đó: `20261208T090442Z-chat-rules-3506`.

## Fixture và live

| Scenario | Fixture | Live |
|---|---|---|
| chat-rules | PASS: `mocks/market.js` qua `db/seed-demo.js`, phiên 2026-10-07 | NOT_APPLICABLE: tuyến rules không gọi dịch vụ ngoài; dữ liệu SSI thật không nạp vào DB tạm |
| chat-agent-fallback | PASS: LLM giả lập theo kịch bản | xem chat-live |
| chat-ui | PASS: rules + fixture trên trình duyệt | NOT_APPLICABLE: tuyến rules |
| chat-live | dữ liệu vẫn là fixture | PASS: LM Studio thật, `qwen/qwen3.5-9b`, một câu |

Fixture PASS không chứng minh live PASS. Câu trả lời trên fixture vẫn ghi "Dữ liệu cuối ngày từ SSI." dù dòng giá có
`source = 'demo-seed'` (hành vi sản phẩm hiện tại, chưa sửa; xem nhật ký).

## Thêm scenario

1. `ci/verify/scenarios/<tên>.mjs`: import `check, http, login, db, save, finish` từ `../lib.mjs`; mỗi `check` mang một ID tiêu chí ở bảng trên.
2. Khai báo profile trong `profile_of` và dòng `list` của `ci/verify.sh`.
3. Thêm Feature Map + tiêu chí vào file này, chạy, ghi run_id.

## CI

Stage `Verification harness` trong `Jenkinsfile` (sau smoke): `doctor`, `chat-rules`, `chat-agent-fallback`, negative control
(phải exit đúng 1), archive `.verify-runs/**`. Không chạy `chat-ui` (agent không có Chromium cache, cài cần mạng) và `chat-live`
(agent cô lập mạng, không tới LM Studio). Harness không cần `jq` (doctor/run dùng node).

## Đã duyệt / cần duyệt

Đã duyệt 2026-12-08: Playwright, gọi LM Studio (profile `live`), stage Jenkins, commit.
Vẫn cần duyệt: push, chạy `chat-ui` trên CI (cài Chromium trên agent), lịch chạy định kỳ, dùng database khác database tạm.

## Nhật ký

### 2026-12-08: dựng harness (phiên đầu)

- **Đã thay đổi:** thêm `ci/verify.sh`, `ci/verify/{lib.mjs,fake-llm.mjs}`, `ci/verify/scenarios/{chat-rules,chat-agent-fallback}.mjs`,
  file này, skill `.claude/skills/stocksense-verify/SKILL.md`, dòng `.verify-runs/` trong `.gitignore`, một dòng ở README.
  Không sửa code sản phẩm, `ci/pg.sh`, `ci/smoke.sh` hay Jenkinsfile.
- **Baseline (trước khi thay đổi, HEAD c35ca68 + `plan.js` của người dùng chưa commit):** `bash ci/smoke.sh` exit 0;
  `npx vitest run` 927/928, lỗi có sẵn `assistant.test.js` "puts the right weekday next to a date the model wrote" (test phụ thuộc
  ngày máy: mong "Thứ Hai, 7/12/2026", chạy ngày 8/12 thì khác). Không do harness; chưa sửa. **Jenkins build tiếp theo sẽ đỏ vì test này.**
- **Lỗi harness đã sửa:** (1) `$!` của hàm bash chạy nền là PID subshell, `down` để node API mồ côi (đã dừng đúng PID đó);
  sửa: chạy `env -i` trực tiếp, thêm kiểm tra cổng trống sau `down`. (2) `git status` bị trim mất ký tự đầu; fingerprint chưa tính file chưa track.
- **Đã chứng minh:** 2 scenario PASS 4/4 lần trên môi trường mới (12/12 và 6/6 assertion); negative control FAIL đúng
  AC-CHAT-04d (mong 52.700, nhận 53.700), exit 1; guard `up` trùng, sai profile, negative trên môi trường giữ lại đều exit 2;
  sau `down`: cổng trống, state dir chỉ còn `lock`, API live 3100 không bị đụng. Sau thay đổi: vitest 927/928 (như baseline),
  `ci/smoke.sh` exit 0, `ci/pg.test.sh` đạt.
- **Lần chạy cuối (trạng thái cuối của phiên, `dirty_sha256` 28dcfc20bb51…):** negative `20261208T090826Z-chat-rules-negative-e050`
  FAIL đúng AC-CHAT-04d, exit 1; `20261208T090827Z-chat-rules-f4ae` PASS 12/12; `20261208T090829Z-chat-agent-fallback-788a` PASS 6/6.
  Sau đó chỉ sửa file này (run_id), nên `dirty_sha256` hiện tại sẽ khác.
- **Chưa chứng minh:** UI trình duyệt, LM Studio thật, 404/409/429 trong harness, các mã fallback còn lại, chạy trên agent Jenkins.
- **Lệnh tiếp theo:** `bash ci/verify.sh doctor && bash ci/verify.sh run chat-rules && bash ci/verify.sh run chat-agent-fallback`.

### 2026-12-08 (sau duyệt): Playwright, LM Studio, Jenkins, commit

- **Đã thay đổi:** devDependency `playwright` 1.64.0 (pin đúng, dùng Chromium 1248 đã có trong `~/.cache/ms-playwright`, không tải);
  `ci/verify/vite.config.mjs`; scenario `chat-ui`, `chat-live`; profile `ui`, `live`; AC-EV-02; bỏ `jq` khỏi `ci/verify.sh`;
  stage Jenkins; sửa test phụ thuộc ngày (`assistant.test.js`, cố định đồng hồ 7/12/2026 bằng `vi.setSystemTime`, assertion giữ nguyên).
- **Lần chạy cuối (HEAD af67219; dirty chỉ là file của người dùng: `plan.js`, `.agents/`, `skills-lock.json`):**
  `20261208T094647Z-chat-rules-ff2d` PASS 12/12 · `20261208T094649Z-chat-agent-fallback-2cd0` PASS 6/6 ·
  `20261208T094656Z-chat-ui-953d` PASS 6/6 · `20261208T094700Z-chat-live-3ada` PASS 7/7 (qwen/qwen3.5-9b, 6325 ms, tool
  `get_price:served`) · negative `20261208T094709Z-chat-rules-negative-39fd` FAIL đúng AC-CHAT-04d, exit 1 ·
  negative `20261208T094712Z-chat-ui-negative-69b3` FAIL đúng AC-UI-03, exit 1. Sau mỗi lần: cổng 3998/3997/5199 trống,
  state dir chỉ còn `lock`, chỉ còn API live (PID 855256). `npx vitest run` 928/928 (trước đó 927/928 vì test phụ thuộc ngày).
- **Diễn tập Jenkins:** bản clone sạch của af67219, không `.env`, `jq` giả lỗi trên PATH, `CI=true`: `npm ci`, `kb:validate`,
  vitest 928/928, `build:web` (trong clone), `ci/smoke.sh`, rồi 4 lệnh của stage: đều đạt; negative rc=1.
- **Lỗi có sẵn phát hiện thêm (chưa sửa):** `ci/pg.test.sh` flaky ở bước "cleanup fails when stop cannot be confirmed"
  (lock còn bị giữ): HEAD 2/5 lần FAIL, commit gốc c35ca68 1/6 lần FAIL cùng thông báo. Stage mới không chạy file này;
  nhánh `ci/hardening` chờ duyệt có thêm stage chạy nó. Bước tiếp: in `fuser "$CI_STATE/lock"` khi bước đó FAIL để biết ai giữ khoá.
- **Chưa chứng minh:** stage Jenkins trên agent thật (job `stocksense` build `origin/main`, commit chưa push; agent cần sudo để
  kiểm tra): đã diễn tập đúng các lệnh của stage trên bản clone sạch của commit, không có `jq` trên PATH.

### 2026-12-09 (tiếp): Pha 2, release mở rộng → thu hẹp, diễn tập

- **Đã thay đổi:** nhánh `fix/seed-demo-guard` (seed chỉ chạy trên `*_staging`/`*_test` hoặc `SEED_DEMO_ALLOW_DB`, mật khẩu demo từ
  `SEED_DEMO_PASSWORD`, harness/smoke sinh ngẫu nhiên); trên đó `feature/roles-phase1`: Pha 2, migration 039, bản mở rộng (khoá
  `investor`), `deploy/roles-to-investor.sh`, `deploy/check-roles-known.mjs`, bản thu hẹp, migration 040; scenario `roles` đọc giai đoạn
  từ `roles.js`; API harness có `PUBLIC_APP_URL`, `REPORT_FONT_PATH`, `AUTH_RATE_LIMIT_SECRET` (ngẫu nhiên, `<redacted>`).
- **Theo giai đoạn:** before-expand `20261209T144424Z-roles-8db0` 17/17 · expand `20261209T144617Z-roles-562a` 20/20 ·
  contract trước 040 `20261209T144845Z-roles-5dc5` 19/19 (AC-ROLE-14 NOT_RUN) · contract + 040 (HEAD `bd0e20e`):
  `20261209T150053Z-roles-1494` 20/20, `20261209T150059Z-chat-rules-72d0` 12/12, `20261209T150100Z-chat-agent-fallback-6927` 6/6,
  `20261209T150107Z-chat-ui-ada2` 6/6, negative `20261209T150110Z-chat-rules-negative-7723` FAIL đúng AC-CHAT-04d · vitest 929/929 · smoke exit 0.
- **Diễn tập release** (bản build web qua Caddy, API thật, Postgres tạm khôi phục từ dump live 21:47 và dump staging):
  xem `docs/release/2026-12-09-roles-release.md` mục "Diễn tập 2026-12-09".
- **Lỗi của scenario và công cụ đã sửa trước khi tin kết quả:** (1) thứ tự gọi làm thu hồi phiên (Pha 1); (2) nhãn menu nằm trong `data-tip` (Pha 1);
  (3) bấm tab "Nhịp & thanh toán" bằng role `button` không trúng (tab không phải button): bấm theo chữ; (4) Nhịp phiên cần bảng giá trực tuyến,
  harness tắt nên tách thành AC-ROLE-UI-06 NOT_RUN thay vì nới tiêu chí; (5) diễn tập: `$!` là PID subshell nên API R0 còn giữ cổng và lượt đầu
  bước a thực chất đo R0 (đã bỏ kết quả, sửa: dừng theo tiến trình nghe cổng, kiểm `cwd`, phép thử 404 chứng minh code); (6) diễn tập: bản build
  đầu ở chế độ mock (envDir là gốc repo) nên build lại với các dòng `VITE_*` của live; (7) acceptance `chat-access` kỳ vọng 2 tin nhắn,
  sai từ e539310 (2026-12-04, không lưu câu hỏi): sửa thành phiên mở được + 1 dòng trả lời trong DB.
- **Chưa chứng minh:** chạy trên live (chờ owner); tải đồng thời; email đăng ký thật (không có nhà cung cấp email trong harness/diễn tập).


### 2026-12-11 · OTP đăng nhập + tối đa 2 thiết bị (migration 041, `LOGIN_OTP`)

- **Đã chứng minh:** `roles` PASS `20261211T165324Z-roles-b466` (đăng nhập mật khẩu, `LOGIN_OTP=off`, có trình duyệt, sau khi sửa
  LoginPage); vitest api+web 871/871. Chạy riêng (ngoài harness): DB tạm của `up rules` + API thứ hai cổng 3996 với `LOGIN_OTP=on` và SMTP
  giả (TLS tự ký): sai mật khẩu 401 không gửi mail; đúng mật khẩu 202 + mã 6 số qua mail, chưa có cookie; sai mã 401; đúng mã → phiên;
  dùng lại mã 401; thiết bị 3 đăng xuất thiết bị 1 (thiết bị 2, 3 vẫn vào), DB còn 2 phiên; 5 lần sai → đúng mã cũng 401; mã sai định dạng 422.
- **Chưa chứng minh:** bước nhập mã trên trình duyệt (`LOGIN_OTP=on` chưa có scenario); gửi email thật qua SMTP production; chạy trên live.

### 2026-12-12 · 1 máy tính + 1 điện thoại mỗi tài khoản (migration 043)

- **Lý do:** owner mở Safari + Chrome trên cùng máy, cả hai vẫn vào được: luật cũ cho 2 phiên bất kỳ, mỗi trình duyệt là 1 phiên.
- **Đã thay đổi:** phiên mới đăng xuất phiên cũ cùng loại thiết bị; trình duyệt bị đăng xuất nhận 401 `SESSION_REPLACED` và hiện lý do.
  Scenario mới `sessions` (profile `ui`, AC-SES-01..05, AC-SES-UI-01..02). `roles.mjs`: dùng cookie của lần đăng nhập trên trình duyệt,
  vì lần đó đăng xuất cookie API trước.
- **Đã chứng minh:** trước khi sửa `20261212T145530Z-sessions-c8f6` FAIL; sau khi sửa `20261212T145731Z-sessions-ceb4` PASS 9/9 ·
  `20261212T145649Z-roles-8f49` 20/20 · `20261212T145655Z-chat-ui-a1d5` 6/6 · vitest 1006/1006. Chạy riêng với `LOGIN_OTP=on`:
  `/auth/login/verify` áp dụng cùng luật cho web và `client=mobile`.
- **Live:** 2026-12-12 22:01, migration 043, trên nền `3679c6e` (`20261212T150111Z-sessions-7fca` 9/9, `20261212T150117Z-roles-d3d9` 20/20).
- **Chưa chứng minh:** Safari thật (chỉ giả lập User-Agent); đăng nhập thật trên live.
