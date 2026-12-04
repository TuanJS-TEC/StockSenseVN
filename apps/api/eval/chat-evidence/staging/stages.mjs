// Per-stage times of evidence answers from the API log (metadata the plannerLog writes), for the request ids given.
import { readFileSync } from 'node:fs';
const ids = new Set(JSON.parse(readFileSync(process.argv[3], 'utf8').split('\n')[1]));
const t = readFileSync(process.argv[2], 'utf8').split('\n').filter((l) => l.includes('"chatPlanner"')).map((l) => JSON.parse(l).chatPlanner).filter((e) => e.mode === 'evidence' && ids.has(e.requestId)).map((e) => e.timings);
const p = (k, x) => { const s = t.map((v) => v[k] ?? 0).sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(x * s.length) - 1)]; };
console.log(JSON.stringify({ evidenceAnswers: t.length, ...Object.fromEntries(['plannerWaitMs', 'plannerMs', 'toolsMs', 'checkRenderMs', 'totalMs'].map((k) => [k, `${p(k, 0.5)}/${p(k, 0.95)}`])) }));
