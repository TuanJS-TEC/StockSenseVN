// Retrieval without embeddings (docs/knowledge/README.md §Truy hồi). Input is a served view (store.servedView): what is not
// published, approved, visible and in effect is never in the index, so nothing forbidden reaches a caller or a model.
// Order: concept id → aliases (whole-token phrases) → title / example questions / content (BM25). A score ranks entries; it
// is not a probability of being right. Recall@k uses `ranked`; only `hits` may be served.
import { searchNormalize, tokens } from './store.js';

// A content-only match is accepted only when every meaningful word of the question is in the entry (idf-weighted coverage
// minCoverage) and there are at least minTerms such words, and then only as a question back to the user; set on apps/api/eval/knowledge/questions.json (kb-eval-v1),
// which is also the tuning set: change them only with a rerun and a new report.
export const DEFAULT_CONFIG = Object.freeze({ minCoverage: 1, minTerms: 3, margin: 0.25, topK: 3, maxHits: 3 });
// Question words and fillers, without marks. Never a concept word: "gia", "dai", "muc" stay searchable.
const STOP = new Set(('la gi nghia y the nao sao cua va co khong cho toi minh ban hoi ve xem duoc hay giai thich dinh cach tinh hieu '
  + 'nhu voi nay hom ma co phieu tren web website stocksense vn trong mot cai do thi vay a oi nhe biet muon can xin vui long di o tai '
  + 'luc bay gio hien dang cac nhung khi nao bao nhieu de lam gi vi tai sao').split(' '));
const K1 = 1.2;
const B = 0.75;

const phrase = (text) => tokens(searchNormalize(text));
const content = (entry) => [entry.title, entry.answer_short, entry.definition, entry.implementation_definition, entry.interpretation, ...entry.aliases]
  .filter(Boolean).join(' ');

export function createRetriever(view, config = DEFAULT_CONFIG) {
  const docs = [...view.served.values()].map((served) => {
    const body = phrase(content(served.entry)).filter((t) => !STOP.has(t));
    return { ...served, aliases: served.entry.aliases.map(phrase).filter((a) => a.length),
      title: new Set(phrase(served.entry.title).filter((t) => !STOP.has(t))),
      examples: served.entry.example_questions.map((q) => new Set(phrase(q).filter((t) => !STOP.has(t)))),
      tf: body.reduce((m, t) => m.set(t, (m.get(t) ?? 0) + 1), new Map()), length: body.length };
  });
  const avgLength = docs.reduce((sum, d) => sum + d.length, 0) / Math.max(docs.length, 1);
  const df = new Map();
  for (const d of docs) for (const t of d.tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const idf = (t) => Math.log(1 + (docs.length - (df.get(t) ?? 0) + 0.5) / ((df.get(t) ?? 0) + 0.5));
  const byId = new Map(docs.map((d) => [d.entry.id, d]));
  const hitOf = (d, matchedBy, score, extra = {}) => ({ id: d.entry.id, version: d.entry.version, hash: d.hash, draft: d.draft, matchedBy, score, ...extra });

  // Every alias occurrence as a token span; longer spans win overlaps; one span claimed by two entries is ambiguous.
  function aliasSpans(q) {
    const found = [];
    for (const d of docs) {
      for (const alias of d.aliases) {
        for (let i = 0; i + alias.length <= q.length; i += 1) {
          if (alias.every((t, j) => q[i + j] === t)) found.push({ d, start: i, end: i + alias.length });
        }
      }
    }
    found.sort((a, b) => (b.end - b.start) - (a.end - a.start) || a.start - b.start);
    const spans = [];
    for (const m of found) {
      const same = spans.find((s) => s.start === m.start && s.end === m.end);
      if (same) { if (!same.docs.includes(m.d)) same.docs.push(m.d); continue; }
      if (spans.some((s) => m.start < s.end && s.start < m.end)) continue;
      spans.push({ start: m.start, end: m.end, docs: [m.d] });
    }
    return spans.sort((a, b) => a.start - b.start);
  }

  // One- and two-letter words ("rs", "ai") say too little to match content on; aliases handle the real short terms.
  const contentWords = (q) => [...new Set(q.filter((t) => !STOP.has(t) && !/^[a-z]{1,2}$/.test(t)))];
  function lexical(q) {
    const words = contentWords(q);
    if (!words.length) return [];
    const weight = words.reduce((sum, t) => sum + idf(t), 0);
    const overlap = (set) => words.filter((t) => set.has(t)).length / words.length;
    // Company profiles are names and dates: matching their words says nothing. They are reached by id (the company route)
    // or by their alias phrases only.
    return docs.filter((d) => d.entry.category !== 'company').map((d) => {
      const bm25 = words.reduce((sum, t) => {
        const f = d.tf.get(t) ?? 0;
        return sum + (f ? idf(t) * (f * (K1 + 1)) / (f + K1 * (1 - B + B * d.length / avgLength)) : 0);
      }, 0) / weight;
      const score = 3 * overlap(d.title) + 2 * Math.max(0, ...d.examples.map(overlap)) + bm25;
      const coverage = words.filter((t) => d.tf.has(t)).reduce((sum, t) => sum + idf(t), 0) / weight;
      return { d, score: Math.round(score * 1000) / 1000, coverage, terms: words.length };
    }).filter((r) => r.score > 0).sort((a, b) => b.score - a.score || a.d.entry.id.localeCompare(b.d.entry.id));
  }

  // → { status: found | ambiguous | not_found, hits, ambiguous, ranked }; ranked (ids, best first) is for Recall@k only.
  function retrieve({ conceptId = null, query = '' } = {}) {
    if (conceptId) {
      const d = byId.get(conceptId);
      return d ? { status: 'found', hits: [hitOf(d, 'concept_id', null)], ambiguous: [], ranked: [conceptId] }
        : { status: 'not_found', hits: [], ambiguous: [], ranked: [] };
    }
    const q = phrase(query);
    const spans = aliasSpans(q);
    const meaningful = q.filter((t) => !STOP.has(t)).length;
    const clear = spans.filter((s) => s.docs.length === 1);
    const unclear = spans.filter((s) => s.docs.length > 1);
    const covered = clear.reduce((n, s) => n + q.slice(s.start, s.end).filter((t) => !STOP.has(t)).length, 0);
    const hits = [];
    for (const s of clear) {
      if (!hits.some((h) => h.id === s.docs[0].entry.id)) {
        hits.push(hitOf(s.docs[0], clear.length === 1 && covered === meaningful ? 'exact_alias' : 'alias', s.end - s.start, { span: q.slice(s.start, s.end).join(' ') }));
      }
    }
    const ambiguous = unclear.map((s) => ({ span: q.slice(s.start, s.end).join(' '), ids: s.docs.map((d) => d.entry.id) }));
    const ranked = lexical(q);
    const order = [...new Set([...hits.map((h) => h.id), ...ambiguous.flatMap((a) => a.ids), ...ranked.map((r) => r.d.entry.id)])];
    if (hits.length || ambiguous.length) {
      return { status: hits.length ? 'found' : 'ambiguous', hits: hits.slice(0, config.maxHits), ambiguous, ranked: order };
    }
    const full = ranked.filter((r) => r.coverage >= config.minCoverage - 1e-9 && r.terms >= config.minTerms);
    const [top, second] = full;
    if (!top) return { status: 'not_found', hits: [], ambiguous: [], ranked: order };
    if (second && second.score >= top.score * (1 - config.margin)) {
      return { status: 'ambiguous', hits: [], ambiguous: [{ span: null, ids: full.slice(0, config.topK).filter((r) => r.score >= top.score * (1 - config.margin)).map((r) => r.d.entry.id) }], ranked: order };
    }
    // A content-only match is never answered outright (holdout case h27): the caller asks whether this is the topic meant.
    return { status: 'ambiguous', hits: [], ambiguous: [{ span: null, ids: [top.d.entry.id] }], ranked: order };
  }

  return { retrieve, entry: (id) => byId.get(id) ?? null, key: view.key, size: docs.length };
}
