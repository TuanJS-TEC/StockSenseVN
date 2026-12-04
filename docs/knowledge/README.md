# Kho tri thức của chat (knowledge store)

Ngày 2026-12-04. Mã: `apps/api/src/knowledge/`. Đánh giá: `apps/api/eval/knowledge/`. Báo cáo audit:
`docs/reports/2026-12-04-knowledge-audit.md`. Kho thay chỗ của `GLOSSARY` (assistant.js) và `FAQ` (faq.js); hai tên đó vẫn còn,
nhưng đọc từ kho qua adapter, với hành vi như trước.

## Nguyên tắc

- Số liệu không đi qua model. Bài kiến thức chỉ có định nghĩa và cách tính, không có giá trị hiện tại. Số liệu runtime
  (RS20, dòng tiền, mức giá, lãi suất…) đọc qua đúng adapter của trang web (`market.symbol`, `market.summary`), có nguồn,
  ngày và đơn vị, và do backend định dạng (`knowledge/evidence.js`).
- Chỉ phục vụ nội dung **đã duyệt và đã công bố**. Agent không tự duyệt và không tự công bố.
- Không embeddings, không vector DB, không thêm database hay dependency. Kho là tệp JSON, review bằng Git.
- Planner (Bonsai) không đổi: prompt `prompt-v3`, schema `plan-v1`. Kho chỉ được dùng ở backend.
- Log chỉ ghi metadata: request id, tuyến, trạng thái, id@version, độ trễ, lý do. Không ghi câu hỏi, câu trả lời hay nội dung bài.

## Cấu trúc

```
apps/api/src/knowledge/
  content/entries/<id>@<version>.json   một tệp cho mỗi phiên bản, không sửa sau khi đã duyệt
  content/publication.json              approvals[], published[], revoked[]: gắn với content hash chính xác
  store.js       schema, validateEntry/validateStore, contentHash, servedView (cái gì được phục vụ)
  retriever.js   truy hồi không embeddings
  evidence.js    EvidenceBundle và bộ đọc runtime cho từng khái niệm
  index.js       adapter FAQ/GLOSSARY cũ, createKnowledge
  cli.mjs        validate | review | record (chỉ đọc)
```

### Một entry

| Trường | Ý nghĩa |
|---|---|
| `id`, `version`, `category`, `title` | category ∈ product, indicator, forecast, company, methodology, policy |
| `status` | ghi chú của người viết: `draft`, `in_review`, `retired`. **Không** có approved/published ở đây |
| `visibility` | `public` (chat khách) hoặc `internal` (không bao giờ vào chỉ mục công khai) |
| `aliases`, `example_questions` | alias so khớp nguyên cụm từ sau chuẩn hóa; alias phải có ≥ 3 chữ/số |
| `definition` | A. khái niệm chung |
| `implementation_definition`, `formula`, `parameters`, `unit` | B. cách StockSenseVN tính; mỗi tham số có `source_ref` |
| `interpretation`, `limitations`, `not_equivalent_to` | cách đọc, giới hạn, điều không được đồng nhất |
| `answer_short`, `answer_detail` | văn bản chat phục vụ; ví dụ giả định phải ghi "Ví dụ giả định" |
| `sources[]` | `{ type: repo/spec/url/db/commit, title, ref, revision, section, checked_at }` |
| `related_ids`, `required_runtime_fields` | C. dữ liệu runtime: chỉ đường dẫn trường, loại (observed/model_output/derived) và adapter, không có giá trị |
| `effective_from`, `review_after`, `expires_at?` | ngoài hiệu lực thì không phục vụ |
| `unresolved[]` | trường chưa có bằng chứng: để trống và ghi câu hỏi, không điền suy đoán |
| `legacy?` | chỉ cho nội dung chuyển từ GLOSSARY/FAQ cũ: khóa và quy tắc so khớp cũ |

Content hash = sha256 của JSON chuẩn hóa, bỏ trường `status`. Sửa bất kỳ trường nào khác là đổi hash.

### publication.json

- `approvals[]`: `{ id, version, content_hash, approved_by, approved_at, evidence }`. Duyệt một nội dung cụ thể.
- `published[]`: `{ id, version, content_hash, basis, published_at, note }`. `basis` = `approval` (phải có approval cùng
  hash) hoặc `legacy_live` (nội dung đã chạy trước khi có kho, chưa có bằng chứng duyệt; chỉ phục vụ ở tuyến cũ).
  Mỗi id tối đa một phiên bản được công bố.
- `revoked[]`: `{ id, version, revoked_at, reason }`. Có trong đây thì không phục vụ, dù còn trong `published`.

Duyệt khác công bố: một bản có thể đã duyệt nhưng chưa công bố.

**Bảo vệ tệp này:** content hash chỉ chứng minh nội dung không đổi, không chứng minh ai duyệt. Chỉ chủ dự án (hoặc người được
chủ dự án ủy quyền bằng văn bản) sửa `publication.json`. Cần bật bảo vệ nhánh và quy tắc review bắt buộc cho đường dẫn này
trên kho Git; việc đó **chưa được cấu hình** (ngoài quyền của agent, xem báo cáo audit).

## Quy trình

1. **Soạn.** Tạo `content/entries/<id>@1.json` với `status: "draft"`. Mọi khẳng định kỹ thuật phải có nguồn (file#symbol,
   commit, spec, URL). Chưa có bằng chứng thì để `null`/`[]` và thêm vào `unresolved`. Không lấy tên thuật ngữ làm bằng chứng
   cho công thức. Chạy `npm run kb:validate`.
2. **Sửa một bài đã duyệt.** Không sửa tệp cũ. Tạo `<id>@<n+1>.json`; bản cũ vẫn phục vụ cho tới khi bản mới được duyệt và
   công bố. Sửa tệp đã duyệt làm hash lệch: bài bị ngừng phục vụ (fail-closed) và CI báo lỗi.
3. **Xem trước trên staging.** `CHAT_FAQ_DRAFTS=on` chỉ chạy được khi `DATABASE_URL` trỏ database tên kết thúc `_staging`
   (server.js từ chối khởi động nếu không). Nháp hiện với nhãn "[Bản nháp chưa duyệt]". Một id đã có bản công bố thì staging vẫn
   hiện bản công bố; xem bản mới bằng `npm run kb:review`.
4. **Duyệt (chủ dự án).** `npm run kb:review` liệt kê các bài chờ duyệt, kèm hash. Chủ dự án chạy
   `node apps/api/src/knowledge/cli.mjs record <id@version>`, điền tên và nơi duyệt, rồi thêm bản ghi `approval` vào
   `publication.json`.
5. **Công bố (chủ dự án).** Thêm bản ghi `published` (basis `approval`), bỏ bản công bố cũ của cùng id nếu có. Chạy
   `npm run kb:validate` và `npm test`, rồi merge và khởi động lại API. Chỉ mục được dựng lại khi khởi động và mỗi ngày (giờ
   Việt Nam) để áp `effective_from`/`expires_at`.
6. **Thu hồi.** Thêm `{ id, version, revoked_at, reason }` vào `revoked`, rồi merge và khởi động lại API. Bài ra khỏi chỉ mục
   ngay khi khởi động lại; không có cache nào khác giữ nội dung kho. Giới hạn: câu trả lời đã lưu trong `chat_messages`
   (TTL 90 ngày) vẫn giữ văn bản cũ, và gửi lại cùng `clientMessageId` sẽ trả lại bản đã lưu.
7. **Rollback.** Đưa bản ghi `published` về phiên bản trước (bản đó phải còn approval khớp hash), hoặc thu hồi bản mới. Các
   tệp phiên bản cũ không bao giờ bị xóa.

## Truy hồi

Thứ tự: concept id (từ planner, chỉ 4 topic FAQ cũ) → alias nguyên cụm → tiêu đề, câu hỏi mẫu, nội dung (BM25).

- Chuẩn hóa: bỏ dấu, `đ/Đ → d`, dấu trừ Unicode → `-`. Token giữ nguyên `t+2`, `5,91`, `12/11`, `r:r`, `20%`, `-3%`, mã CK.
- Alias khớp theo cụm token, cụm dài thắng. Một cụm thuộc hai bài → `ambiguous` (hỏi lại). Nhiều cụm của nhiều bài → trả nhiều bài.
- Từ khóa nội dung (lexical) chỉ được tính `found` khi **mọi** từ có nghĩa của câu có trong bài (coverage theo idf = 1) và có
  ≥ 3 từ như vậy. Lexical không bao giờ kèm số liệu runtime và chỉ chạy ở tuyến cuối (câu không tuyến nào khác trả lời).
- Trạng thái: `found`, `ambiguous`, `not_found`; lỗi đọc kho → `unavailable`, chat nói chưa truy xuất được, không trả lời từ trí nhớ.
- Điểm số chỉ dùng xếp hạng, không phải xác suất đúng. Cấu hình `DEFAULT_CONFIG` (retriever.js); đổi thì chạy lại đánh giá.

## Trả lời (EvidenceBundle)

Mỗi câu trả lời kiến thức là danh sách phần: `knowledge_definition` (văn bản bài, trích dẫn `faq:<id>@<version>`),
`observed` / `model_output` / `derived` (số liệu runtime, có `source`, `asOf`, `unit`), và `gap` (thiếu dữ liệu, nguồn lỗi,
chưa có adapter, hoặc cần hỏi lại). Mỗi phần thành một item (`knowledge`, `knowledge_data`) với trạng thái
`served | missing | unavailable | unanswered | clarify`.

Chat dùng kho ở ba chỗ, tất cả chỉ khi kho tìm thấy bài **đã duyệt**:
1. tuyến cuối của luật (trước "Hệ thống không có dữ liệu này");
2. câu có mã và nêu một khái niệm có số liệu theo mã ("khối ngoại FPT", "RS20 của HPG");
3. planner primary: mục `unsupported`, hoặc `clarify` có mã.
Tuyến FAQ/thuật ngữ cũ vẫn chạy trước. Vì vậy, khi kho chưa có bài nào được duyệt ngoài 4 FAQ cũ, hành vi chat thực tế gần như
không đổi.

## Giới hạn đã biết

- Câu "X là gì" có từ khóa FAQ cũ (ví dụ "độ phủ") đi vào FAQ cũ trước, kể cả khi bài mới có alias dài hơn ("độ phủ danh nghĩa").
- Lexical sai trên bộ giữ lại: "Mở tài khoản chứng khoán ở đâu" ra bài đèn thanh khoản (h27). Đề xuất: lexical chỉ được hỏi lại,
  không trả lời, cho tới khi có bộ đánh giá mới.
- Planner chưa biết các khái niệm mới (enum topic giữ 4 mục cũ). Thêm topic là đổi prompt và cần đánh giá lại theo spec planner.
- Chưa có adapter runtime cho nhịp phiên (dữ liệu trong phiên), lịch sử dự báo và dòng "Tin 24h".

## Đánh giá

`npm run kb:eval` (bộ chỉnh `questions.json`, 120 câu) và `node apps/api/eval/knowledge/run.mjs --set holdout` (bộ giữ lại,
30 câu, chạy một lần). Kết quả: `apps/api/eval/knowledge/results/`. Đổi retriever thì phải tạo bộ giữ lại mới; không chỉnh
ngưỡng theo bộ giữ lại.
