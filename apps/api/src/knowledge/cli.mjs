// Knowledge store tools (docs/knowledge/README.md). Read-only: nothing here approves, publishes or revokes.
//   node apps/api/src/knowledge/cli.mjs validate              schemas, hashes, approvals, publication; exit 1 on errors
//   node apps/api/src/knowledge/cli.mjs review                entries waiting for the owner, with their exact hash
//   node apps/api/src/knowledge/cli.mjs record <id@version>   the approval/publication records the owner would add
//   node apps/api/src/knowledge/cli.mjs packet                the owner's review packet (Markdown), every entry grouped by topic
import { contentHash, readContent, servedView, validateStore } from './store.js';

const content = readContent();
const [command, arg] = process.argv.slice(2);
const key = (e) => `${e.id}@${e.version}`;

if (command === 'validate') {
  const { errors, warnings } = validateStore(content);
  for (const w of warnings) console.log(`warning: ${w}`);
  for (const e of errors) console.log(`error: ${e}`);
  const { served } = errors.length ? { served: new Map() } : servedView(content);
  console.log(`${content.entries.length} entries, ${content.publication.approvals.length} approvals, ${served.size} served to the public chat`);
  process.exit(errors.length ? 1 : 0);
} else if (command === 'review') {
  const published = new Set(content.publication.published.map((p) => `${p.id}@${p.version}@${p.content_hash}`));
  const approved = new Set(content.publication.approvals.map((a) => `${a.id}@${a.version}@${a.content_hash}`));
  const legacy = new Set(content.publication.published.filter((p) => p.basis === 'legacy_live').map((p) => `${p.id}@${p.version}`));
  for (const { entry } of content.entries) {
    const hash = contentHash(entry);
    const state = published.has(`${key(entry)}@${hash}`) ? (legacy.has(key(entry)) ? 'live without approval' : 'published')
      : approved.has(`${key(entry)}@${hash}`) ? 'approved, not published' : entry.status;
    if (state === 'published' || state === 'retired') continue;
    console.log(`\n## ${key(entry)} — ${entry.title} [${state}, ${entry.visibility}]\n${hash}\n\n${entry.answer_short}`);
    for (const u of entry.unresolved) console.log(`- chưa rõ (${u.field}): ${u.question}`);
  }
} else if (command === 'record' && arg) {
  const found = content.entries.find(({ entry }) => key(entry) === arg);
  if (!found) { console.error(`no entry ${arg}`); process.exit(1); }
  const hash = contentHash(found.entry);
  const today = new Date().toISOString().slice(0, 10);
  console.log(JSON.stringify({
    approval: { id: found.entry.id, version: found.entry.version, content_hash: hash, approved_by: '<owner name>', approved_at: today, evidence: '<where the owner approved it>' },
    published: { id: found.entry.id, version: found.entry.version, content_hash: hash, basis: 'approval', published_at: today, note: '' },
  }, null, 2));
} else if (command === 'packet') {
  // printed at the end of the module, once GROUPS and PROPOSAL below are defined
} else {
  console.log('usage: cli.mjs validate | review | record <id@version> | packet');
  process.exit(2);
}

// Topics whose entries overlap: the owner decides them together. Every other id is its own group.
const GROUPS = [
  ['Dải giá 80% và độ phủ', ['band-80', 'band-and-level-glossary', 'coverage-v1', 'coverage-nominal-vs-empirical']],
  ['Mức biến động và chip nén/giãn', ['volatility-level', 'volatility-regime']],
  ['Không dự báo hướng', ['no-direction', 'no-direction-glossary']],
  ['Lịch sử dự báo và hit rate', ['forecast-history', 'hit-rate-glossary']],
  ['Dòng tiền', ['investor-net-flows', 'flow-divergence']],
];
// The agent's proposal per entry; the decision fields stay empty for the owner.
const PROPOSAL = {
  'band-and-level-glossary@1': 'Không duyệt nguyên văn (D1: "khoảng 8 trên 10 lần" trình bày độ phủ danh nghĩa như tần suất). Thay bằng bản 2.',
  'hit-rate-glossary@1': 'Không duyệt nguyên văn (D2: "Hệ thống chưa có số này" sai với Lịch sử dự báo trên web). Thay bằng bản 2.',
  'screener@1': 'Không duyệt nguyên văn (D5: cụm "nên mua"). Thay bằng bản 2.',
  'volatility-level@1': 'Thay bằng bản 2 (thêm mặc định "bình thường" khi thiếu khoảng 60 phiên).',
  'rangecast-method@1': 'Giữ internal cho tới khi chủ dự án chọn mức chi tiết được công bố.',
};
const proposalOf = (key, entry, legacyBasis) => PROPOSAL[key]
  ?? (legacyBasis === 'approval_unverified' ? 'Xác nhận đã duyệt (ghi bằng chứng) hoặc duyệt lại nguyên văn; nếu không, giữ không phục vụ.'
    : legacyBasis === 'legacy_live' ? 'Duyệt nguyên văn nếu đúng; các nguồn và câu hỏi chưa rõ ở dưới.'
      : entry.unresolved.length ? 'Duyệt sau khi trả lời các câu hỏi chưa rõ.' : 'Duyệt nguyên văn hoặc sửa.');

function sentenceDiff(before, after) {
  const split = (t) => t.split(/(?<=[.!?])\s+|\n/).map((x) => x.trim()).filter(Boolean);
  const a = split(before); const b = split(after);
  return [...a.filter((x) => !b.includes(x)).map((x) => `- ${x}`), ...b.filter((x) => !a.includes(x)).map((x) => `+ ${x}`)].join('\n');
}

function reviewPacket() {
  const basis = new Map(content.publication.published.map((p) => [`${p.id}@${p.version}`, p.basis]));
  const byId = new Map();
  for (const { entry } of content.entries) byId.set(entry.id, [...(byId.get(entry.id) ?? []), entry].sort((x, y) => x.version - y.version));
  const grouped = new Set(GROUPS.flatMap(([, ids]) => ids));
  const groups = [...GROUPS, ...[...byId.keys()].filter((id) => !grouped.has(id)).sort().map((id) => [byId.get(id).at(-1).title, [id]])];
  const out = ['# Review packet cho chủ dự án — kho tri thức chat', '',
    `Sinh bằng \`node apps/api/src/knowledge/cli.mjs packet\` từ ${content.entries.length} tệp phiên bản (${byId.size} id). Mục trùng chủ đề được gộp thành một nhóm; tổng số tệp không phải số nội dung độc lập.`,
    'Trạng thái: **approval_unverified** = có claim duyệt, không tìm thấy bằng chứng gốc; **legacy_live** = đang phục vụ ở tuyến cũ, không có bản ghi duyệt; **draft** = nháp. Agent không điền ô quyết định.', ''];
  let n = 0;
  for (const [title, ids] of groups) {
    out.push(`## ${++n}. ${title}`, '');
    if (ids.length > 1) out.push(`Các mục trong nhóm trả lời câu hỏi gần nhau: ${ids.join(', ')}. Nên quyết cùng lúc để không phục vụ hai cách nói khác nhau.`, '');
    for (const id of ids) {
      const versions = byId.get(id) ?? [];
      versions.forEach((entry, i) => {
        const key = `${entry.id}@${entry.version}`;
        const state = basis.get(key) ?? entry.status;
        out.push(`### ${key} — ${entry.title}`, '', `- Trạng thái: ${state}; hiển thị: ${entry.visibility}; hash: \`${contentHash(entry)}\``,
          `- Nguồn: ${entry.sources.map((s) => `${s.ref}${s.revision ? ` @${s.revision}` : ''}`).join('; ') || '(chưa có)'}`, '', '```text', entry.answer_short, '```', '');
        if (i > 0) out.push(`Khác với ${entry.id}@${versions[i - 1].version}:`, '', '```diff', sentenceDiff(versions[i - 1].answer_short, entry.answer_short) || '(không đổi câu trả lời)', '```', '');
        if (entry.unresolved.length) out.push('Câu hỏi chưa rõ:', ...entry.unresolved.map((u) => `- (${u.field}) ${u.question}`), '');
        out.push(`Đề xuất của agent: ${proposalOf(key, entry, basis.get(key))}`, '',
          '| Quyết định của chủ dự án | |', '|---|---|', '| Duyệt / Sửa / Từ chối / Thu hồi | |', '| Công bố (có/không, ngày) | |', '| Người quyết định và nơi ghi nhận | |', '| Ghi chú | |', '');
      });
    }
  }
  return out.join('\n');
}

if (command === 'packet') console.log(reviewPacket());
