import pg from 'pg';
import { runSessionProfile } from './jobs/session-profile.js';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required to run the session profile worker.');

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: Number(process.env.PG_POOL_MAX || 4),
  connectionTimeoutMillis: 5_000, idleTimeoutMillis: 30_000 });
pool.on('error', (error) => console.error('[StockSense session profile] idle PostgreSQL client error', error));

try {
  const result = await runSessionProfile({ pool });
  console.info('[StockSense session profile] run result:', result);
  // Partial when some symbols had no DNSE minute candles (their volume compares with the whole day).
  if (result.minuteFailures) process.exitCode = 2;
} catch (error) {
  console.error('[StockSense session profile] run failed:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
