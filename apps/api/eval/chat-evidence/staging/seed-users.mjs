// Synthetic E2E accounts on the STAGING database only. Usage: node seed-users.mjs <staging DATABASE_URL> [name:role,...]
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
const R = new URL('../../../../../', import.meta.url).pathname;
const { hashPassword } = await import(R + 'apps/api/src/auth/password.js');
const pg = (await import(R + 'node_modules/pg/lib/index.js')).default;
const url = process.argv[2];
if (!new URL(url).pathname.endsWith('_staging')) throw new Error('staging only');
const pool = new pg.Pool({ connectionString: url });
const names = (process.argv[3] ?? 'beta1,beta2,outsider,load1,load2,load3,load4').split(',');
const out = {};
for (const spec of names) {
  const [name, role = 'trader'] = spec.split(':');
  const email = `e2e-${name}@example.test`;
  const password = randomBytes(12).toString('hex');
  const { rows } = await pool.query(`INSERT INTO users(email, password_hash, role, must_change_password, is_active, full_name, email_verified_at, age_confirmed_at, created_via)
    VALUES ($1,$2,$4,false,true,$3,now(),now(),'admin')
    ON CONFLICT (email) DO UPDATE SET password_hash=EXCLUDED.password_hash, role=EXCLUDED.role, is_active=true, failed_login_count=0, locked_until=NULL RETURNING id::text`,
    [email, await hashPassword(password), `E2E ${name}`, role]);
  out[name] = { id: rows[0].id, email, password };
}
writeFileSync(process.env.E2E_ACCOUNTS ?? new URL('./accounts.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.id])));
await pool.end();
