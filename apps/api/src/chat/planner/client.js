// LM Studio client for the query planner (spec 2026-11-30-chat-llm-planner-design §7): one POST to /v1/chat/completions
// with structured output, no streaming, reasoning off. A shared queue (2 running, 5 waiting) and a budget that counts the
// wait: past it the API stops waiting and drops the late answer. A slot comes back only when the HTTP request has ended;
// shortcut: an ended request is not proof LM Studio stopped generating; check `lms log stream` under load (Phase 3).
import { buildMessages, planSchema } from './plan.js';

export function createPlannerClient({ baseUrl, model, apiKey = null, fetch = globalThis.fetch, budgetMs = 6000, running = 2, waiting = 5,
  now = () => performance.now() }) {
  let active = 0;
  const line = [];
  const release = () => {
    active -= 1;
    const next = line.shift();
    if (next) { active += 1; next.grant(); }
  };
  // true: got a slot; 'busy': none free and not allowed to wait; 'timeout': waited until the deadline.
  const acquire = (priority, deadline) => {
    if (active < running) { active += 1; return Promise.resolve(true); }
    if (priority === 'shadow' || line.length >= waiting) return Promise.resolve('busy');
    return new Promise((resolve) => {
      const waiter = { grant: () => { clearTimeout(timer); resolve(true); } };
      const timer = setTimeout(() => { line.splice(line.indexOf(waiter), 1); resolve('timeout'); }, Math.max(0, deadline - now()));
      line.push(waiter);
    });
  };

  // One structured call. `deadline` (same clock as `now`) lets a later call of the same question share its budget.
  async function complete({ messages, schema, priority = 'primary', deadline = null, maxTokens = 600 }) {
    const start = now();
    deadline ??= start + budgetMs;
    if (deadline <= start) return { ok: false, reason: 'timeout', waitMs: 0, inferenceMs: 0 };
    const slot = await acquire(priority, deadline);
    const waitMs = now() - start;
    if (slot !== true) return { ok: false, reason: slot, waitMs, inferenceMs: 0 };
    const controller = new AbortController();
    const inferenceStart = now();
    const request = Promise.resolve().then(() => fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) },
      body: JSON.stringify({ model, messages, stream: false, temperature: 0,
        max_tokens: maxTokens, reasoning_effort: 'none', response_format: { type: 'json_schema', json_schema: schema } }),
      signal: controller.signal,
    })).then(async (response) => {
      if (!response.ok) return { ok: false, reason: 'http' };
      const body = await response.json().catch(() => null);
      const raw = body?.choices?.[0]?.message?.content;
      return typeof raw === 'string' && raw.trim() ? { ok: true, raw } : { ok: false, reason: 'parse' };
    }, (error) => ({ ok: false, reason: error?.name === 'AbortError' ? 'timeout' : 'network' }));
    request.finally(release);
    let timer;
    const expired = new Promise((resolve) => {
      timer = setTimeout(() => { controller.abort(); resolve({ ok: false, reason: 'timeout' }); }, Math.max(0, deadline - now()));
    });
    const outcome = await Promise.race([request, expired]);
    clearTimeout(timer);
    return { ...outcome, waitMs, inferenceMs: now() - inferenceStart };
  }

  const plan = ({ question, contextSymbol = null, priority = 'primary', refs = false, termIds = null }) => complete({
    messages: buildMessages({ question, contextSymbol, refs, termIds }), schema: planSchema({ refs, termIds }), priority });

  return { plan, complete, budgetMs, now, stats: () => ({ running: active, waiting: line.length }) };
}
