# Báo cáo: chat evidence-first, lát cắt 1 (2026-12-04)

Nhánh `feature/chat-evidence` (worktree `../StockSenseVN-evidence`), gốc `feature/tuanhm-work` @ 89fdfe3. Spec:
`docs/superpowers/specs/2026-12-04-chat-evidence-first-design.md`. Plan: `docs/superpowers/plans/2026-12-04-chat-evidence-slice-1.md`.
Chưa deploy, chưa merge, production không đổi (cờ mặc định tắt; cây live không bị chạm).

## 1. Hiện trạng xác minh được

Bảng đầy đủ kèm đường dẫn: spec §2. Tóm tắt: QueryPlan v1 + `validateQueryPlan` (`planner/plan.js`), executor qua
handler sẵn có (`assistant.js` `executePlan`), off/shadow/primary + fallback (`assistant.js`, guard ở `server.js`), client
LM Studio hàng đợi 2+5 ngân sách 6 s (`planner/client.js`) — đều có test. Model `prism-ml/bonsai-27b` (qwen35, 4,73 GB),
`temperature 0`, `reasoning_effort: none`; chat template nằm trong LM Studio, repo không giữ. Contract dự báo chỉ có dải,
`coverage`, `riskLevel`, `baseClose`, `dataDate`, `target.date`, `batchId`, `modelVersion`, `stale`. Trạng thái hội thoại
có cấu trúc đã có (`chat_message_parts`). Hồ sơ đầu tư chỉ có vốn và % rủi ro; chat chưa đọc. Chính sách hiện hành cấm gửi
kết quả truy vấn cho model (spec 2026-11-30 §5–6). Không có chức năng khuyến nghị nào; luật chặn giữ nguyên.

## 2. Giả định cũ đã sửa

- "5 ca lỗi / 55/60" là prompt-v2. prompt-v3 (live): 56/60, 4 ca sai (d36, d48, d51, d53). Chạy lại 2026-12-04 cho kết quả y hệt.
- p95 2,75 s chỉ là **một lượt planner** (chờ + inference), 1 người dùng, tuần tự, model đã nạp, trong process, adapter fixture.
- Kế hoạch thô của planner (trước fallback) đúng 46/53, không phải 55/60: fallback che 8/54 câu.
- Không có xác suất lớp, lý do mô hình hay confidence trong contract.

## 3. Tệp thay đổi

| Tệp | Mục đích |
|---|---|
| `apps/api/src/chat/planner/client.js` | `complete()` dùng chung hàng đợi và hạn chót cho planner + writer |
| `apps/api/src/chat/planner/plan.js` | `planSchema({refs})`, prompt-v3r4 (luật `ref` chỉ gửi khi câu trỏ về câu trước), giải `ref` từ câu trả lời trước |
| `apps/api/src/chat/evidence/bundle.js` | EvidenceBundle: fact giá và dải, công thức, nguồn, trạng thái, ghi chú backend |
| `apps/api/src/chat/evidence/draft.js` | `composeDraft` (mẫu) và `validateDraft` (id, phủ vế, số trong chữ, nghĩa, nhãn trước số, lặp, tên mã) |
| `apps/api/src/chat/evidence/render.js` | Renderer chèn giá trị từ bundle; `unsourcedLiterals` (kiểm toán) |
| `apps/api/src/chat/evidence/writer.js` | Writer Bonsai (schema enum id hợp lệ), writer-v3 |
| `apps/api/src/chat/assistant.js` | Tuyến evidence sau cờ; timings; câu xác suất/cam kết → vế không trả lời |
| `apps/api/src/chat/texts.js` | Câu cố định dùng chung (dời từ assistant) |
| `apps/api/src/chat/repository.js`, `send.js` | `lastSymbols` (câu trả lời gần nhất của chính phiên, chính người dùng), truyền lười cho assistant |
| `apps/api/src/server.js`, `.env.example` | `CHAT_EVIDENCE`, `CHAT_WRITER`, `CHAT_WRITER_LIVE`, kiểm tổ hợp cờ lúc khởi động |
| `apps/api/eval/chat-evidence/*` | Bộ dev 26 + holdout 16 (nhãn Claude, chưa người duyệt), fixture, runner theo tầng |
| `apps/api/eval/chat-planner/run.mjs` | `--evidence [--writer]` cho regression 60 câu |

## 4. Contract và luồng thực tế (ca "mã thứ hai lúc nãy", lượt trước trả FPT, HPG)

```text
QueryPlan (Bonsai, prompt-v3r4): {"intent":"forecast","symbol":null,"horizon":"T+5","ref":2,...}
validateQueryPlan(previous=[FPT,HPG]) → {"intent":"forecast","symbol":"HPG","horizon":"t5","ref":2,"horizonSource":"user"}
Fact: {"id":"forecast:HPG:t5.low_price","unit":"vnd","value":22776,"kind":"derived","formula":{"id":"band_price","version":1},
       "inputs":["forecast:HPG:t5.base_close","forecast:HPG:t5.low_pct"],"asOf":{"dataDate":"2026-10-07","dueDate":"2026-10-14"},
       "source":"forecast:7/HPG/t5","status":"available","modelVersion":"eval-0.0.1"}
Draft: [{"type":"text","text":"HPG T+5: "},{"type":"fact","id":"forecast:HPG:t5.level"},...]  → validateDraft ok
Render: "HPG T+5: biến động thấp (...). Dải giá 80%: 22.776 đ – 25.032 đ (−5,1% đến +4,3%), rộng 9,4 điểm %. ...
         Nguồn: forecast:7/HPG/t5 (mô hình eval-0.0.1)."  (+ BAND_NOTE, DIRECTION_NOTE do backend)
```

Fact dự báo không có thời điểm tạo vì contract không có; không tự điền.

## 5. Lệnh test và kết quả thật

- `npx vitest run` (gốc, node 22.23.5): 65 file, 637/637 đạt trên bản giao (trước thay đổi: 321/321 test chat + eval đạt).
- `node --check apps/api/src/server.js` đạt; khởi động API cổng 3001 với cờ tắt và `CHAT_EVIDENCE=on` đều lên (401 khi chưa đăng nhập); bốn tổ hợp cờ sai bị từ chối lúc khởi động.
- `node apps/api/eval/chat-planner/run.mjs` (baseline) và `--evidence`; `node apps/api/eval/chat-evidence/run.mjs [--set holdout-set.json]`.
- **Chưa chạy**: E2E qua HTTP + DB (route chat cần đăng nhập và Postgres; không tạo tài khoản/phiên trên DB live), tải đồng thời, chạy trên dữ liệu thật.

## 6. Baseline và sau thay đổi (cùng điều kiện: fixture tổng hợp, 1 người dùng, tuần tự, model đã nạp)

**Regression 60 câu** (`chat-planner/results`):

| | Kế hoạch thô (trước fallback) | Response cuối | Fallback | LLM p50/p95 |
|---|---|---|---|---|
| prompt-v3 live, cờ tắt | 46/53 | 56/60 | 8/54 | 1819/2686 ms |
| prompt-v3r2 (lần thử) | 42/53 | 54/60 | 11/54 | 2061/3080 ms — hồi quy, đã bỏ |
| prompt-v3r4 + evidence (bản giao) | 46/53 | 56/60 (cùng 4 ca sai) | 8/54 | 1895/2837 ms |

**Bộ evidence** (dev đã dùng để chỉnh 4 lần; holdout chạy 2 lần — lần 1 trên v3r2/writer-v3, lần 2 trên bản giao):

| Response cuối đúng đủ | Luật | Planner v1 (live) | Evidence + mẫu | Evidence + writer |
|---|---|---|---|---|
| Dev 26 | 14 | 21 | 24 | 24 |
| Holdout 16 (lần 2) | 11 | 11 | 15 | 15 |
| — trong đó tham chiếu (dev 4 / holdout 3) | 2 / 0 | 2 / 0 | 4 / 3 | 4 / 3 |

Theo tầng, bản giao, holdout lần 2:
- Kế hoạch thô (lượt cuối, trước fallback): planner v1 8/13, evidence 10/13. Fallback: v1 4 câu, evidence 1 câu.
- Công cụ (tuyến evidence): trạng thái + độ mới từng vế đúng 11/12 (ca sai h12 do kế hoạch thiếu vế, không do adapter).
- Literal số không nguồn trong câu trả lời: 0 (dev 0, holdout 0). Chặn nhầm 0, lọt câu phải chặn 0 ở mọi chế độ.
- Writer: dùng 4/12, mẫu 8/12; từ chối: hết giờ 5, sai nhãn 1. Dev: dùng 6/17; từ chối gồm sai nhãn 3, hết giờ 3, số trong chữ 2, xác suất 2.
- Thời gian (ms, p50/p95): evidence + mẫu tổng 1130/2001 (công cụ 0/2, kiểm+render 0/3); evidence + writer tổng 4727/6002, writer 4041/4918 → p95 chạm ngân sách 6 s.

Lỗi thật bị bộ kiểm bắt trên dev: writer gọi cận dưới dải là "giá đóng cửa", độ rộng dải là "thay đổi so với tham chiếu"
(id đều hợp lệ) — sinh ra kiểm nhãn; writer viết "hôm nay" cho phiên cũ — sinh ra luật thời điểm.

## 7. Lỗi còn lại, giới hạn, rủi ro

- Writer: chậm (p95 = ngân sách), ~1/3 hết giờ, bản được nhận ngắn và ít thông tin hơn mẫu. **Đề xuất giữ `CHAT_WRITER=off`.**
- Kiểm nghĩa là heuristic (từ khóa, nhãn đứng trước số); câu không có từ gợi ý không bị kiểm nhãn. Không tuyên bố đã kiểm chứng mọi câu văn tự do.
- Còn lọt: lặp chữ (writer chép "HOSE" vào chữ rồi tham chiếu lại), câu cụt ("… so với tham chiếu."). Không sai số, nhưng kém tự nhiên.
- h12/e20 ("Vì sao HPG hôm nay giảm sàn?", tiền đề sai): tuyến evidence trả giá thật nhưng không ghi vế "vì sao" là chưa trả lời. e10 ("đừng hiện T+2") thêm vế giải thích thừa.
- Nhãn bộ evidence do Claude gắn, chưa người duyệt; holdout đã dùng 2 lần nên không còn "sạch" hoàn toàn.
- Mọi số đo trên fixture tổng hợp; chưa đo tải đồng thời; LM Studio live đang phục vụ khách trong lúc đo (có thể làm chậm cả hai bên).

## 8. Cờ, chạy thử, rollback

- `CHAT_EVIDENCE=off|on` (mặc định off; cần `CHAT_PLANNER=primary`). Không đổi dữ liệu gửi model: câu hỏi + mã trang như hiện nay; lịch sử chỉ đọc ở backend.
- `CHAT_WRITER=off|primary` (mặc định off; cần `CHAT_EVIDENCE=on`; ngoài DB `_staging` cần `CHAT_WRITER_LIVE=1`). **Bật = gửi kết quả truy vấn thị trường cho LM Studio: thay đổi chính sách §5–6, cần chủ dự án duyệt.**
- Thử: chạy API cổng 3001 trên worktree với `CHAT_PLANNER=primary CHAT_EVIDENCE=on` (+ DB staging).
- Rollback: `CHAT_EVIDENCE=off` + restart API → đúng hành vi hiện nay (test `flag off`, regression 60 câu khớp baseline, 300+ test cũ không đổi).

## 9. PR tiếp theo đề xuất (nhỏ)

1. Người duyệt nhãn bộ evidence + soạn holdout mới (bộ khóa do admin giữ, như spec 2026-11-30 §10).
2. Tuyến evidence cho câu "vì sao …" trên dữ liệu giá: thêm vế chưa trả lời có căn cứ (ca e20/h12).
3. Đưa một tín hiệu swing đã có contract (RS so VN30 hoặc dòng tiền khối ngoại) vào bundle, cùng cơ chế fact/renderer.
4. Chỉ khi chủ dự án duyệt chính sách: thử writer trên staging với ngân sách riêng và đo lại.
