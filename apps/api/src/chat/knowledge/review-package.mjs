// Review package of the knowledge store: one line per entry, id@version, content hash, status and sources. Approving an
// entry = setting status "approved", approvedBy, approvedAt and approvedHash to the hash printed here, in a reviewed commit.
// Run: node apps/api/src/chat/knowledge/review-package.mjs > review.md
import { readFileSync } from 'node:fs';
import { contentHash, published } from './retriever.js';

const store = JSON.parse(readFileSync(new URL('./kb.json', import.meta.url), 'utf8'));
console.log(`# Kho kiến thức ${store.version} — gói chờ duyệt\n\n| id@version | sha256 nội dung | Trạng thái | Nguồn |\n|---|---|---|---|`);
for (const e of store.entries) {
  const state = published(e) ? 'đã phát hành' : e.status === 'approved' ? 'đã duyệt nhưng nội dung đổi sau khi duyệt' : 'chờ duyệt';
  console.log(`| ${e.id}@${e.version} | \`${contentHash(e)}\` | ${state} | ${e.sources.map((s) => (s.url ? `[${s.label}](${s.url})` : s.label)).join('; ')} |`);
}
