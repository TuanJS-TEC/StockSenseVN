import { parseArgs } from 'node:util';
import pg from 'pg';
import { createSsiProvider } from './providers/ssi.js';
import { sendNotificationEmail } from './providers/notifications.js';
import { alertHtml, alertText } from './jobs/notification-delivery.js';
import { latestSession, loadDigest, runMarketDigest } from './jobs/market-digest.js';

// No arguments: today's digest to every active user. --to <email>: the newest session's digest to that address only, nothing is stored.
const { values } = parseArgs({ options: { to: { type: 'string' } } });
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required to run the market digest.');
if (!values.to && process.env.MARKET_DIGEST !== 'on') throw new Error('MARKET_DIGEST is not on; nothing was sent.');
if (!process.env.PUBLIC_APP_URL) throw new Error('PUBLIC_APP_URL is required: the digest email links to the page that switches it off.');

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: Number(process.env.PG_POOL_MAX || 4),
  connectionTimeoutMillis: 5_000, idleTimeoutMillis: 30_000 });
pool.on('error', (error) => console.error('[StockSense digest] idle PostgreSQL client error', error));

try {
  const provider = createSsiProvider();
  if (values.to) {
    const digest = await loadDigest({ pool, provider, date: await latestSession(pool) });
    const text = alertText({ ...digest, alert_type: 'market_digest' });
    await sendNotificationEmail(values.to, digest.title, text, alertHtml({ alert_type: 'market_digest', payload: { html: digest.html } }));
    console.info(`[StockSense digest] test email sent.\n${text}`);
  } else {
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
    const result = await runMarketDigest({ pool, provider, date });
    console.info('[StockSense digest] run result:', result);
    // Exit 1 makes the job queue run this again in a few minutes, when the retries are due.
    if (result.retrying || result.blocked) process.exitCode = 1;
    else if (result.failed) process.exitCode = 2;
  }
} catch (error) {
  console.error('[StockSense digest] run failed:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
