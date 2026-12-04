# Chat evidence-first, lát cắt 1 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Câu hỏi giá/dải dự báo đi qua QueryPlan → EvidenceBundle → AnswerDraft → validator → renderer, sau cờ, mặc định tắt.

**Architecture:** Module mới `apps/api/src/chat/evidence/` (bundle, draft, render, writer). `assistant.js` rẽ sang tuyến
này chỉ khi `deps.evidence` bật và kế hoạch đủ điều kiện; mọi đường khác giữ nguyên. Client LM Studio thêm `complete()`
dùng chung hàng đợi và hạn chót.

**Tech Stack:** Node 22 (`~/.nvm/versions/node/v22.23.5/bin`), Vitest (`npx vitest run <path>` ở gốc), Fastify, `pg`.

**Spec:** `docs/superpowers/specs/2026-12-04-chat-evidence-first-design.md`

## Global Constraints

- Cờ mặc định `CHAT_EVIDENCE=off`, `CHAT_WRITER=off`; cờ tắt → output của `assistant.answer` giống hệt trước (test).
- Không gửi lịch sử, dữ liệu riêng hay kết quả truy vấn cho model ở chế độ live; writer chỉ chạy offline/staging.
- Không thêm xác suất, lý do mô hình, confidence, giá mục tiêu; không đổi pipeline dự báo.
- Làm trong worktree `../StockSenseVN-evidence` (nhánh `feature/chat-evidence`); cây `StockSenseVN` đang phục vụ live.
- Chỉ `git add` file của task.

## Review Focus

1. **Cờ tắt nhưng hành vi đổi** — prompt planner v1 phải giữ nguyên byte khi `refs` tắt (Task 2 test `prompt v1 unchanged without refs`).
2. **`ref` trỏ ra ngoài danh sách / phiên mới** → `clarify`, không lấy mã khác (Task 2 tests `ref beyond list`, `ref without previous answer`).
3. **Writer đưa số vào khối văn bản** (kể cả "52,7 nghìn") → validator từ chối, dùng mẫu (Task 4 test `rejects digits in text`).
4. **Fact `missing` bị tham chiếu như có giá trị** → từ chối (Task 4 test `rejects reference to missing fact`).
5. **Planner hết ngân sách rồi writer vẫn chạy quá 6 s** → writer dùng hạn chót chung, hết giờ dùng mẫu (Task 1 test `complete honours caller deadline`, Task 6 test `writer timeout falls back to composed draft`).

---

### Task 1: Client `complete()` với hạn chót chung

**Files:** Modify `apps/api/src/chat/planner/client.js`; Test `apps/api/src/chat/planner/client.test.js`

**Interfaces — Produces:** `client.complete({ messages, schema, priority = 'primary', deadline?, maxTokens = 600 }) → { ok, raw?, reason?, waitMs, inferenceMs }`; `client.plan(...)` gọi `complete` (hành vi cũ giữ nguyên); `client.budgetMs`.

- [ ] Test `complete honours caller deadline` (deadline đã qua → `timeout`, không fetch) và `plan still sends PLAN_SCHEMA`.
- [ ] Chạy, thấy FAIL; cài; chạy `npx vitest run apps/api/src/chat/planner` PASS; commit.

### Task 2: QueryPlan v2 — `ref` sau tùy chọn

**Files:** Modify `apps/api/src/chat/planner/plan.js`; Test `plan.test.js`

**Interfaces — Produces:** `planSchema({ refs })`, `buildMessages({ question, contextSymbol, refs })`, `PLAN_SCHEMA === planSchema({ refs: false })`, `PROMPT_VERSION_REFS = 'prompt-v3r'`; `validateQueryPlan(raw, { question, contextSymbol, known, refs = false, previous = null })` → mục có `ref` trả `symbol` đã giải, `ref`, `horizonSource: 'user'|'default'`; ref không giải được → `{ intent: 'clarify', reasonCode: 'unresolved_reference' }`.

- [ ] Tests: `prompt v1 unchanged without refs`, `resolves ref 2 from previous`, `ref beyond list`, `ref without previous answer`, `symbol and ref both set is schema error`, `ref field rejected when refs off`.
- [ ] FAIL → cài → PASS → commit.

### Task 3: EvidenceBundle

**Files:** Create `apps/api/src/chat/evidence/bundle.js`; Test `bundle.test.js`

**Interfaces — Produces:** `FORMULAS`; `priceFacts({ symbol, info, bars })`, `forecastFacts(card)`; `buildBundle({ parts, market, today, adapterTimeoutMs })` → `{ facts, parts, notices, sources }` (part keys `price:FPT`, `forecast:FPT:t2`).

- [ ] Tests: giá có `session`, `source price:FPT/<date>`, `price_basis unadjusted`; thay đổi 1 tuần là `derived` với `formula pct_change_adjusted@1` và `inputs`; dự báo có `dataDate`, `dueDate`, `modelVersion`, không có trường xác suất; `stale` → fact `stale` + notice; GAS không có dải → vế `missing`; HUT → `not_modelled`; adapter lỗi → `unavailable`.
- [ ] FAIL → cài → PASS → commit.

### Task 4: Draft, validator, renderer

**Files:** Create `apps/api/src/chat/evidence/draft.js`, `render.js`; Tests `draft.test.js`, `render.test.js`

**Interfaces — Produces:** `composeDraft(bundle)`, `validateDraft(draft, bundle) → { ok, reasons[] }`, `renderAnswer(draft, bundle) → { content, citations, items }`, `formatFact(fact)`, `unsourcedLiterals(content, bundle) → string[]`.

- [ ] Tests: `composed draft passes validator` (mọi fixture), `rejects digits in text`, `allows T+5 and dates of facts`, `rejects unknown id`, `rejects reference to missing fact`, `rejects target price / probability / causal / advice wording`, `requires each served part referenced`, `renderer ignores value sent with a fact block`, `strips control characters`, `rendered answer has no unsourced literals`.
- [ ] FAIL → cài → PASS → commit.

### Task 5: Writer LLM

**Files:** Create `apps/api/src/chat/evidence/writer.js`; Test `writer.test.js`

**Interfaces — Produces:** `WRITER_VERSION`, `draftSchema(bundle)`, `writerMessages({ question, bundle })`, `writeDraft({ client, question, bundle, deadline }) → { ok, draft?, reason?, waitMs, inferenceMs }`.

- [ ] Tests: schema enum = id fact `available|stale`; message không chứa `user`/`userId`/lịch sử; JSON hỏng → `parse`.
- [ ] FAIL → cài → PASS → commit.

### Task 6: Nối vào assistant, send, repository, server

**Files:** Modify `assistant.js`, `send.js`, `repository.js`, `server.js`, `.env.example`; Test `assistant.test.js`, `send.test.js`

**Interfaces — Consumes:** Task 1–5. **Produces:** `deps.evidence = { writer: 'off'|'primary' }`; `answer({ ..., previousSymbols })` (hàm async, chỉ gọi khi cờ bật); reply evidence có `engine: 'evidence:<model>@<prompt>+<writer|composed>'`, `timings`, `draftSource: 'writer'|'composed'`, `draftReject`; `chat.lastSymbols(userId, sessionId) → string[]`.

- [ ] Tests: `flag off: identical answers on the dev set questions`; `price+forecast via evidence`; `two symbols two horizons`; `missing band`; `ref resolves FPT then HPG`; `writer reject falls back to composed`; `writer timeout falls back to composed draft`; `advice still blocked with evidence on`; `send passes previousSymbols`.
- [ ] FAIL → cài → PASS → `node --check apps/api/src/server.js` → commit.

### Task 7: Bộ chấm evidence + regression, báo cáo

**Files:** Create `apps/api/eval/chat-evidence/{dev-set.json,holdout-set.json,run.mjs,fixture.js}`; Modify `apps/api/eval/chat-planner/run.mjs` (`--evidence`); Create `docs/reports/2026-12-04-chat-evidence-slice-1.md`

- [ ] Commit hai bộ câu **trước** lần chạy đầu.
- [ ] Chạy 60 câu với `--evidence`; chạy dev (composed, writer); chạy holdout một lần.
- [ ] Báo cáo theo tầng: kế hoạch thô, công cụ, cuối, fallback + lý do, writer bị từ chối + lý do, literal không nguồn, vi phạm ý nghĩa, thời gian từng chặng (n, concurrency 1, warm).
- [ ] Commit.
