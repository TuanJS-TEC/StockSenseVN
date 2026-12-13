# Kho tri thức của chat (knowledge store)

Cập nhật 2026-12-04 (candidate `feat/knowledge-base`). Mã: `apps/api/src/knowledge/`. Đánh giá: `apps/api/eval/knowledge/`.
Báo cáo: `docs/reports/2026-12-04-knowledge-audit.md` (audit đầu), `docs/reports/2026-12-04-knowledge-candidate.md` (candidate),
`docs/reports/2026-12-04-chat-privacy-trace.md` (không lưu nội dung chat). Gói duyệt cho chủ dự án: `review-packet-2026-12-04.md`.

## Nguyên tắc

- Chỉ phục vụ nội dung có **bản ghi duyệt của chủ dự án** cho đúng hash nội dung (chính sách `approved_only`, mặc định). Agent không
  duyệt, không công bố, không điền ô quyết định.
- Số liệu không đi qua model. Bài kiến thức chỉ có định nghĩa và cách tính. Số liệu runtime đọc qua adapter của chính trang web
  (`market.symbol`, `market.summary`, `market.forecastHistory`), có nguồn, ngày và đơn vị, do backend định dạng (`evidence.js`).
- Không embeddings, không vector DB, không dependency mới. Kho là tệp JSON, review bằng Git.
- Planner (Bonsai) không đổi: prompt `prompt-v3`, schema `plan-v1`. Mọi kiểm tra nằm ở backend.
- Log chỉ ghi metadata: request id, tuyến, trạng thái, id@version, độ trễ, mã lý do.

## Cấu trúc

```
apps/api/src/knowledge/
  content/entries/<id>@<version>.json   một tệp cho mỗi phiên bản; không sửa tệp đã có bản ghi duyệt
  content/publication.json              approvals[], approval_claims[], published[], revoked[]
  store.js       schema, validateEntry/validateStore, contentHash, servedView (policy, preview)
  retriever.js   truy hồi không embeddings
  evidence.js    EvidenceBundle và bộ đọc runtime cho từng khái niệm
  index.js       adapter FAQ/GLOSSARY cũ, createKnowledge, createCoverageIndex, knowledgeMode
  cli.mjs        validate | review | record <id@v> | packet   (chỉ đọc)
```

Schema một entry: xem `validateEntry` (store.js). Các trường bắt buộc gồm id, version, category, title, status (`draft`,
`in_review`, `retired`), visibility, aliases (≥ 3 chữ/số, hoặc dạng "p/e"), example_questions, các trường A (định nghĩa chung), B (cách
StockSenseVN tính, tham số kèm `source_ref`), C (`required_runtime_fields`: đường dẫn, loại và adapter, không có giá trị), sources
(type, title, ref, revision, section, checked_at), hiệu lực, unresolved. Văn bản phục vụ không được chứa URL, HTML hay link Markdown.
Content hash = sha256 của JSON chuẩn hóa, bỏ trường `status`.

### publication.json

| Phần | Nghĩa |
|---|---|
| `approvals[]` | `{ id, version, content_hash, approved_by, approved_at, evidence }`: chủ dự án duyệt đúng nội dung này. **Hiện trống.** |
| `approval_claims[]` | Có người nói đã duyệt nhưng không tìm thấy bằng chứng gốc (`status: unverified`). Không phải approval. Hiện có 4 FAQ cũ (commit `1d62e79` do agent viết). |
| `published[]` | `{ id, version, content_hash, basis, published_at, note }`; mỗi id tối đa một bản. `basis`: `approval` (cần approval cùng hash), `approval_unverified` (cần claim cùng hash), `legacy_live` (đã chạy trước khi có kho, không có bản ghi duyệt). |
| `revoked[]` | `{ id, version, revoked_at, reason }`: không phục vụ dù còn trong `published`. |

## Chế độ phục vụ

| Biến | Giá trị | Phục vụ |
|---|---|---|
| `CHAT_KNOWLEDGE_POLICY` | `approved_only` (mặc định) | chỉ `basis: approval`; chủ đề có bài nhưng chưa duyệt trả "Hệ thống chưa có nội dung đã duyệt cho câu hỏi này." |
| | `legacy` (rollback) | như trước khi có kho: thêm `approval_unverified` và `legacy_live` ở tuyến FAQ/thuật ngữ cũ |
| `CHAT_FAQ_DRAFTS=on` | draft preview | thêm bản mới nhất của mọi id chưa được phục vụ, gắn nhãn "[Bản nháp chưa duyệt]" |

Preview chỉ khởi động khi có đủ `STOCKSENSE_ENV=staging` trong lệnh chạy staging **và** `DATABASE_URL` kết thúc bằng `_staging`.
Sau khi kết nối, server kiểm `current_database()` của cả hai pool. Đổi tên một database không đủ để bật preview, nhưng các lớp này
**không phải ranh giới bảo mật**. Ranh giới đúng là tách cấu hình và credential: staging dùng role riêng không đăng nhập được vào
database production, và lệnh chạy production không bao giờ có `STOCKSENSE_ENV=staging`. Hiện staging và production dùng chung
role `stocksense` và `stocksense_chat_market_ro` trên một cluster. Đề xuất này chưa áp dụng.

## Quy trình

1. **Soạn**: tạo `<id>@1.json`, `status: "draft"`. Mọi khẳng định có nguồn; chưa có bằng chứng thì để trống và ghi vào
   `unresolved`. Chạy `npm run kb:validate`.
2. **Sửa bài đã duyệt**: tạo `<id>@<n+1>.json`. Sửa tệp cũ làm lệch hash: bài ngừng phục vụ và CI (stage "Kho tri thức") báo đỏ.
3. **Xem trước**: staging với `CHAT_FAQ_DRAFTS=on`; hoặc `npm run kb:review`, hoặc `node apps/api/src/knowledge/cli.mjs packet`.
4. **Duyệt (chủ dự án)**: `cli.mjs record <id@v>` in sẵn bản ghi; chủ dự án điền tên, nơi duyệt, thêm vào `approvals`.
   Một claim chỉ thành approval khi có bằng chứng; xóa claim tương ứng.
5. **Công bố (chủ dự án)**: thêm/sửa bản ghi `published` (basis `approval`), chạy `npm run kb:validate` và `npm test`, merge, khởi
   động lại API.
6. **Thu hồi**: thêm vào `revoked`, merge, khởi động lại. Câu trả lời cũ còn trong `sessionStorage` của tab người dùng cho tới khi đóng
   tab; server không còn lưu câu trả lời mới (xem báo cáo quyền riêng tư).
7. **Rollback nội dung**: đưa `published` về phiên bản trước (phải còn approval khớp hash). **Rollback hành vi**: đặt
   `CHAT_KNOWLEDGE_POLICY=legacy` trong lệnh chạy và khởi động lại.

Bảo vệ `publication.json`: đề xuất ở `manifest-protection.proposed.md`, chưa áp dụng.

## Truy hồi

Thứ tự: concept id → alias nguyên cụm (cụm dài thắng; một cụm của hai bài thì hỏi lại; nhiều cụm thì nhiều bài) → từ khóa trong nội dung.
Khớp chỉ bằng nội dung (lexical) **không bao giờ được trả lời**: chỉ được hỏi lại "Có phải bạn muốn hỏi về mục …?", và không kèm số liệu.
Chuẩn hóa: bỏ dấu, `đ → d`, dấu trừ Unicode → `-`; token giữ nguyên `t+2`, `5,91`, `12/11`, `r:r`, `20%`, `-3%`, mã CK.
Giới hạn đã biết: bỏ dấu làm "nên" và "nén" thành một từ (case h20).

## Chat dùng kho ở đâu

| Tuyến | Khi nào |
|---|---|
| Luật, tuyến cuối | trước "Hệ thống không có dữ liệu này" |
| Luật, câu có mã | khái niệm có số liệu theo mã ("khối ngoại FPT"); phần còn lại của câu đi tuyến cũ |
| Lịch sử dự báo | câu hit rate / "nằm trong dải" luôn đi luật, kể cả khi planner bật (schema planner không có intent này) |
| Planner primary | mục `unsupported`; `clarify` có mã; `indicator` không nêu chỉ báo thật (RS20); khái niệm có alias mà plan bỏ sót |
| Chặn planner | G1 plan bỏ phần dữ liệu luật tìm thấy → luật trả lời; G2 topic FAQ không có từ khóa trong câu → không phục vụ; G3 RS20 chưa duyệt không bao giờ thành RSI; G4 chủ đề có alias nhưng chưa duyệt → nói rõ |

## Đánh giá

`node apps/api/eval/knowledge/run.mjs --set questions|holdout|check --mode published-only|draft-preview [--write]`.
- `questions.json` (kb-eval-v1, 120 câu): bộ chỉnh, chỉ dùng làm hồi quy.
- `holdout.json` (kb-regression-h-v1, 30 câu): là holdout cho tới lần chạy đầu; đã xem và sửa theo nó, giờ là hồi quy.
- `check.json` (kb-check-v1, 40 câu): soạn sau lần sửa cuối, chạy một lần. Agent tự soạn: không độc lập, không phải người chấm.
- Không dùng điểm draft-preview làm điểm production. E2E qua HTTP: `apps/api/acceptance/knowledge-e2e.mjs`.
