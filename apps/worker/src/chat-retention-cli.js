import pg from 'pg';
import { purgeChat } from './jobs/chat-retention.js';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required to run the chat retention worker.');

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: Number(process.env.PG_POOL_MAX || 4),
  connectionTimeoutMillis: 5_000, idleTimeoutMillis: 30_000 });
pool.on('error', (error) => console.error('[StockSense chat retention] idle PostgreSQL client error', error));

try {
  console.info('[StockSense chat retention] run result:', await purgeChat(pool));
} catch (error) {
  console.error('[StockSense chat retention] run failed:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
