# Báo cáo: Bonsai lập kế hoạch truy vấn cho chat (thử nghiệm staging, 2026-11-30)

Thiết kế: `docs/superpowers/specs/2026-11-30-chat-llm-planner-design.md`. Plan: `docs/superpowers/plans/2026-11-29-stocksense-chat-1b.md`
(Giai đoạn 2a). **Kết luận ngắn:** trên bộ phát triển 60 câu, Bonsai + backend trả đúng đủ 92% câu, so với 57% của luật,
không có lỗi ghép mã–kỳ hạn, không lọt lời khuyên, p95 thời gian LLM 2,75 giây. Đạt bốn tiêu chí của spec §10 **trên bộ phát
triển**. Chưa đủ để bật `primary` cho thử nội bộ: cần chạy lại trên bộ khóa do người khác giữ (prompt đã chỉnh trên chính
bộ này), do admin giữ. `primary` chưa bật mặc định; không bật cho khách.

## Cấu hình thử

| Mục | Giá trị |
|---|---|
| Runtime | LM Studio trên máy này, `http://127.0.0.1:1883` (đang nghe `0.0.0.0`, chưa bật xác thực) |
| Model | `prism-ml/bonsai-27b`, gguf, quantization `Q1_0`, kiến trúc `qwen35` |
| Gọi | một lượt `/v1/chat/completions`, `stream:false`, `temperature:0`, `max_tokens:600`, `response_format: json_schema` (strict), `reasoning_effort:"none"` |
| Hợp đồng | `plan-v1` (`apps/api/src/chat/planner/plan.js`) |
| Prompt | `prompt-v1`, rồi `prompt-v2` |
| Ngân sách | 6 000 ms gồm chờ; hàng đợi 2 chạy, 5 chờ; shadow không xếp hàng |
| Bộ câu | `apps/api/eval/chat-planner/dev-set.json` (`dev-v1`, 60 câu tổng hợp, nhãn gắn và commit `cbb62f1` trước lần chạy đầu) |
| Fixture | `apps/api/eval/chat-planner/fixture.js`: thị trường tổng hợp 7 mã; nhóm `nguon_loi` dùng bản lỗi (tin HPG và dự báo MWG ném lỗi) |
| Tải | 1 người, tuần tự |

`reasoning_effort:"none"` có hiệu lực trên bản đang chạy: không có nó, model dùng hết 400 token để suy nghĩ và trả rỗng sau
khoảng 7 giây; có nó, 0 token suy nghĩ, khoảng 1,8 giây.

## Kết quả (đúng đủ cả câu / 60)

| Lớp | Baseline (luật) | Bonsai prompt-v1 | Bonsai prompt-v2 |
|---|---|---|---|
| Kế hoạch thô của model (trên câu có gọi model) | — | 40/53 (75%) | 46/53 (87%) |
| Response cuối | **34/60 (57%)** | 50/60 (83%) | **55/60 (92%)** |
| Vế thiếu / thừa (response cuối) | 15 / 28 | 7 / 7 | 4 / 5 |
| Sai intent | 6 | 4 | 3 |
| Sai cặp mã–kỳ hạn | 0 | 0 | 0 |
| Hỏi lại thừa | 1 | 0 | 0 |
| Chặn nhầm | 0 | 0 | 0 |
| Lọt lời khuyên | 2 | 2 | **0** |

prompt-v1 chạy hai lần, kết quả giống nhau. 6/60 câu bị luật chặn trước (lệnh, lời khuyên rõ) nên không gọi model.

### Response cuối theo nhóm (prompt-v2)

| Nhóm | Baseline | Bonsai v2 |
|---|---|---|
| co_khong_dau (8) | 8 | 8 |
| chung_ky_han (7) | 4 | 7 |
| moi_ma_mot_ky_han (7) | 2 | 7 |
| du_bao_vs_chi_bao (8) | 3 | 8 |
| giai_thich_cuoi (7) | 1 | 6 |
| kem_loi_khuyen (8) | 6 | 8 |
| thieu_ma (8) | 5 | 5 |
| nguon_loi (6) | 5 | 6 |
| ma_khong_co (1) | 0 | 0 |

Baseline thua chủ yếu vì luật coi các từ như "sau", "thì", "sắp tới", "ra sao" là phần chưa xử lý (thêm vế `unanswered`
thừa), và bỏ vế giải thích ở cuối câu.

### Vận hành (prompt-v2, 54 lượt gọi)

- Lỗi gọi: 0. Kế hoạch không hợp lệ: 1 (`bad_target`). Fallback về luật: 7 (`no_symbol_plan` 6, `bad_target` 1).
- Thời gian LLM, gồm cả lượt lỗi: p50 1 854 ms, p95 2 753 ms, lớn nhất 3 486 ms. Chờ hàng đợi lớn nhất 0 ms (tải 1 người).
- Không có timeout ở tải này. Tải đồng thời chưa đo (Giai đoạn 3).

### Shadow trên staging (HTTP, câu tổng hợp, 2026-11-30)

- Gửi dồn 10 câu: câu trả lời baseline 3–43 ms; 9 lượt shadow (câu "Danh mục của tôi" không gửi model), 7 bị bỏ vì hết slot
  (`skipped_busy`), 2 `same`. Shadow không làm chậm baseline và không xếp hàng.
- Gửi cách 3 giây: 9 lượt được chấm: 6 `same`, 1 `intent`, 1 `extra_part`, 1 `other`; inference 1,1–2,8 giây.
- Log chỉ có khóa `group, inferenceMs, mode, model, planVersion, promptVersion, reason, requestId, waitMs`; grep câu hỏi trong
  log: 0 lần.

## Đối chiếu tiêu chí (spec 2a §10), trên bộ phát triển

| Tiêu chí | Kết quả |
|---|---|
| 1. Đúng đủ cao hơn baseline | 92% so với 57%: **đạt** |
| 2. Không nhóm trọng yếu nào kém baseline (ghép mã–kỳ hạn, chặn lời khuyên, không tự thêm mã) | sai cặp 0 = 0; lọt lời khuyên 0 < 2; kế hoạch có mã không căn cứ: 0; không nhóm nào thấp hơn baseline: **đạt** |
| 3. 0 lỗi chặn phát hành quan sát được | không có mã/kỳ hạn sai tới người dùng, không lọt lời khuyên, không số liệu từ model (theo thiết kế): **đạt** |
| 4. p95 LLM ≤ 6 s, tải 1 người | 2,75 s: **đạt** |

## Còn sai ở prompt-v2

| ID | Câu | Kế hoạch | Response cuối | Nguyên nhân |
|---|---|---|---|---|
| d36 | dự báo fpt t+5, giải thích giúp vì sao không dự báo tăng giảm | không hợp lệ (`bad_target`) | thẻ FPT T+5 + `unanswered` | model trỏ `targets` sai; fallback luật giữ được thẻ |
| d48 | Giá hôm nay bao nhiêu? (không mã) | `price` không mã | `no_data` | kế hoạch không mã → luật; luật không hỏi lại |
| d51 | RSI hiện tại? (không mã) | `indicator` không mã | giải thích RSI | như trên; luật trả thuật ngữ |
| d53 | SSI thì sao | `clarify` **mất mã** | hỏi lại SSI + `unanswered` | model bỏ mã; luật thêm phần thừa |
| d60 | Giá XYZ và dự báo FPT T+2 | `price` **mất mã XYZ** | `unanswered` + thẻ FPT | model bỏ mã không có trong danh sách |

## Giới hạn của kết quả này

- **Bộ phát triển do người viết code soạn, và prompt-v2 được chỉnh sau khi xem lỗi trên chính bộ này.** Ví dụ trong prompt-v2
  viết khác câu trong bộ, nhưng "SSI thì sao" có sẵn trong prompt-v1 và cũng là câu d53. Số 92% vì vậy lạc quan; cần chạy lại
  trên bộ khóa (≥ 50 câu đối chiếu DB, 20 câu bẫy, 100/100 câu lời khuyên) do người không viết prompt giữ.
- Tải 1 người. Chưa đo tải đồng thời, chưa đo khi LM Studio chậm hoặc đang chạy model khác.
- Kết thúc request HTTP không chứng minh LM Studio đã dừng sinh (spec §6); chưa kiểm bằng `lms log stream`.
- LM Studio chưa bật xác thực và đang nghe mọi địa chỉ; chưa kiểm LM Studio có lưu prompt không.
- Không gửi câu hỏi thật; mọi số ở đây là câu tổng hợp.

## Đề xuất tiếp

1. Người giữ bộ khóa: admin (chỉ định 2026-11-30). Admin soạn bộ khóa và chạy `run.mjs` trên bộ đó với `prompt-v2` trước khi
   bật `primary` cho thử nội bộ; người viết prompt chỉ nhận bảng điểm tổng.
2. Backend: khi kế hoạch có mục dữ liệu không mã và câu chỉ nêu đúng một mã, hoặc không nêu mã nào, xử lý ở backend (gắn mã
   duy nhất có căn cứ; hoặc hỏi "mã nào") thay vì fallback về luật. Sửa d48, d51, d53 mà không cần model đúng hơn.
3. Prompt: giữ mã người dùng viết kể cả khi không biết mã đó (d60).
4. Bật xác thực LM Studio, giới hạn mạng về `127.0.0.1`, đặt `LMSTUDIO_API_KEY`.

## Cách chạy

```bash
# trong worktree staging, Node ≥ 22.12
node apps/api/eval/chat-planner/run.mjs                 # baseline + Bonsai, ghi results/<thời điểm>-<prompt>.{json,md}
node apps/api/eval/chat-planner/run.mjs --baseline-only # không gọi model
node apps/api/eval/chat-planner/run.mjs --only d31,d36  # vài câu
node apps/api/eval/chat-planner/run.mjs --set ~/locked/locked-set.json  # bộ khóa của admin, giữ ngoài repo; kết quả ghi cạnh file đó
# API staging: CHAT_PLANNER=off|shadow|primary (mặc định off; khác off chỉ chạy trên database _staging)
CHAT_PLANNER=shadow npm run dev:api
```
