// Shared by ci/verify scenarios: HTTP helpers, checks, and the result.json evidence record (schema below).
// Env from ci/verify.sh: BASE, DATABASE_URL, EVIDENCE_DIR, RUN_ID, SCENARIO, PROFILE, API_LOG, PG_VERSION, VERIFY_COMMAND,
// FAKE_LLM_URL (agent profile), WEB_URL (ui profile), VERIFY_TAMPER (negative control).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

export const SCHEMA = 'stocksense-verify/v1';
const env = process.env;
for (const name of ['BASE', 'DATABASE_URL', 'EVIDENCE_DIR', 'RUN_ID']) if (!env[name]) { console.error(`thiếu ${name}: chạy qua ci/verify.sh`); process.exit(2); }
// Same guard as the API: only the harness's own throwaway database (unix socket under the harness state dir).
const dbUrl = new URL(env.DATABASE_URL);
if (dbUrl.pathname !== '/verify_staging' || !dbUrl.searchParams.get('host')?.startsWith('/tmp/verify-stocksense-')) {
  console.error('từ chối: DATABASE_URL không phải database tạm của harness'); process.exit(2);
}

export const BASE = env.BASE;
export const db = new pg.Pool({ connectionString: env.DATABASE_URL, max: 2 });
const started = new Date();
const assertions = [];
const secrets = new Set(); // session cookies and the demo password: evidence must not contain them
const artifacts = [];

// One acceptance check. criterion: the AC id in docs/verification/README.md.
export function check(criterion, label, ok, { expected, actual } = {}) {
  assertions.push({ criterion, label, status: ok ? 'PASS' : 'FAIL', expected: expected ?? null, actual: actual ?? null });
  console.error(`${ok ? 'PASS' : 'FAIL'} ${criterion} ${label}${ok ? '' : ` (mong đợi ${JSON.stringify(expected)}, nhận ${JSON.stringify(actual)})`}`);
  return ok;
}

export async function http(path, { body, method, cookie, userAgent } = {}) {
  const res = await fetch(`${BASE}/api/v1${path}`, { method: method ?? (body ? 'POST' : 'GET'), signal: AbortSignal.timeout(30_000),
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}),
      ...(userAgent ? { 'User-Agent': userAgent } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, headers: res.headers, body: await res.json().catch(() => null) };
}

// Demo account from db/seed-demo.js; it exists only in the throwaway database. The password is random per environment.
export const DEMO_PASSWORD = env.SEED_DEMO_PASSWORD;
if (!DEMO_PASSWORD) { console.error('thiếu SEED_DEMO_PASSWORD: chạy qua ci/verify.sh'); process.exit(2); }
secrets.add(DEMO_PASSWORD);
export async function login(role, { userAgent } = {}) {
  const res = await http('/auth/login', { userAgent, body: { email: `${role}@stocksense.vn`, password: DEMO_PASSWORD } });
  const cookie = res.headers.getSetCookie()[0]?.split(';')[0] ?? null;
  if (cookie) secrets.add(cookie.split('=')[1]);
  return { status: res.status, cookie };
}

// A value that must not appear in any evidence file (e.g. a session cookie the browser got).
export function secret(value) { if (value) secrets.add(value); }

export function save(name, data) {
  writeFileSync(join(env.EVIDENCE_DIR, name), typeof data === 'string' ? data : `${JSON.stringify(data, null, 2)}\n`);
  artifacts.push(name);
}

function git(...args) { return execFileSync('git', args, { encoding: 'utf8' }).trimEnd(); }
// Fingerprint of the uncommitted state: tracked diff plus the content of untracked files (the harness itself, while new).
function dirtyFingerprint() {
  const hash = createHash('sha256').update(git('diff', 'HEAD'));
  for (const file of git('ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean)) hash.update(`\0${file}\0`).update(readFileSync(file));
  return hash.digest('hex');
}

// Writes result.json, prints it on stdout when --json, exits 0 (all PASS) or 1.
export async function finish({ mode, limits = [] }) {
  if (env.API_LOG) { copyFileSync(env.API_LOG, join(env.EVIDENCE_DIR, 'api.log')); artifacts.push('api.log'); }
  // No session cookie in any evidence file (responses, logs).
  const leaked = readdirSync(env.EVIDENCE_DIR).filter((file) => [...secrets].some((s) => readFileSync(join(env.EVIDENCE_DIR, file), 'utf8').includes(s)));
  check('AC-EV-01', 'evidence không chứa cookie phiên', secrets.size > 0 && leaked.length === 0, { expected: [], actual: leaked });
  await db.end();
  const dirty = git('status', '--porcelain').split('\n').filter(Boolean);
  const status = assertions.length && assertions.every((a) => a.status === 'PASS') ? 'PASS' : 'FAIL';
  const finished = new Date();
  const result = {
    schema: SCHEMA, run_id: env.RUN_ID, scenario: env.SCENARIO, profile: env.PROFILE, mode,
    negative_control: env.VERIFY_TAMPER || null,
    started_at: started.toISOString(), finished_at: finished.toISOString(), duration_ms: finished - started,
    status, exit_code: status === 'PASS' ? 0 : 1,
    git: { sha: git('rev-parse', 'HEAD'), branch: git('branch', '--show-current'), dirty: dirty.length > 0, dirty_files: dirty,
      dirty_sha256: dirtyFingerprint() },
    runtime: { node: process.version, postgres: env.PG_VERSION ?? null },
    environment: { base_url: BASE, database: 'verify_staging (PostgreSQL tạm, chỉ Unix socket, xoá khi down)', api_env_file: 'api-env.txt' },
    command: env.VERIFY_COMMAND ?? null,
    assertions,
    artifacts: [...new Set(['result.json', 'api-env.txt', ...artifacts])],
    limits,
  };
  writeFileSync(join(env.EVIDENCE_DIR, 'result.json'), `${JSON.stringify(result, null, 2)}\n`);
  console.error(`${status}: ${assertions.filter((a) => a.status === 'PASS').length}/${assertions.length} assertion; evidence ${env.EVIDENCE_DIR}`);
  process.exit(result.exit_code);
}
