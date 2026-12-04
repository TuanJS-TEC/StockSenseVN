// Knowledge store tools (docs/knowledge/README.md). Read-only: nothing here approves, publishes or revokes.
//   node apps/api/src/knowledge/cli.mjs validate              schemas, hashes, approvals, publication; exit 1 on errors
//   node apps/api/src/knowledge/cli.mjs review                entries waiting for the owner, with their exact hash
//   node apps/api/src/knowledge/cli.mjs record <id@version>   the approval/publication records the owner would add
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
} else {
  console.log('usage: cli.mjs validate | review | record <id@version>');
  process.exit(2);
}
