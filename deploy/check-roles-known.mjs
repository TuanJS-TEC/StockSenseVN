// Release gate for the role consolidation: every role value stored in the database must be known to each given code
// checkout (its packages/core/src/access/roles.js), e.g. the release running now and the one about to be deployed.
//   DATABASE_URL=... node deploy/check-roles-known.mjs <checkout dir> [<checkout dir> ...]
// Prints one JSON line; exit 0 when every stored role is known to every checkout, 1 otherwise, 2 on usage errors.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';

const dirs = process.argv.slice(2);
if (!process.env.DATABASE_URL || !dirs.length) {
  console.log(JSON.stringify({ ok: false, error: 'usage: DATABASE_URL=... node deploy/check-roles-known.mjs <checkout dir> [...]' }));
  process.exit(2);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const { rows } = await client.query('SELECT role, count(*)::int AS n FROM users GROUP BY role ORDER BY role');
await client.end();
const stored = Object.fromEntries(rows.map((row) => [row.role, row.n]));
const checkouts = [];
for (const dir of dirs) {
  const { ROLE_CAPABILITIES } = await import(pathToFileURL(resolve(dir, 'packages/core/src/access/roles.js')).href);
  const known = Object.keys(ROLE_CAPABILITIES).sort();
  checkouts.push({ dir, known, unknown_stored: Object.keys(stored).filter((role) => !known.includes(role)) });
}
const ok = checkouts.every((checkout) => checkout.unknown_stored.length === 0);
console.log(JSON.stringify({ ok, stored, checkouts }));
process.exit(ok ? 0 : 1);
