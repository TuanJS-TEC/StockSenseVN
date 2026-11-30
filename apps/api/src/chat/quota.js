// Chat quota and idempotency (spec 2026-11-30 §7, §10.1): 30 questions a Vietnam day, 10 in any 60 seconds, checked and
// reserved in one transaction under a lock on the account row; a resent clientMessageId never counts twice.
import { KEPT } from './repository.js';

export const DAY_LIMIT = 30;
export const MINUTE_LIMIT = 10;
export const WINDOW_MS = 60_000;
// A running attempt older than this is treated as lost: refunded, and the same id may run again.
export const PROCESSING_DEADLINE_MS = 30_000;
const VN_OFFSET_MS = 7 * 3_600_000; // Vietnam has no daylight saving time
const DAY_MS = 86_400_000;

export const vnDayStart = (now) => new Date(Math.floor((now + VN_OFFSET_MS) / DAY_MS) * DAY_MS - VN_OFFSET_MS);

export function createChatQuota(pool) {
  return {
    async admit({ userId, sessionId, clientMessageId, payloadHash, now }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);
        let reuse = null;
        if (clientMessageId) {
          const { rows } = await client.query(`SELECT a.id, a.status, a.payload_hash, a.accepted_at, a.message_id::text,
              (m.id IS NOT NULL AND m.${KEPT}) AS kept
            FROM chat_admissions a LEFT JOIN chat_messages m ON m.id = a.message_id
            WHERE a.user_id = $1 AND a.session_id = $2 AND a.client_message_id = $3`, [userId, sessionId, clientMessageId]);
          const row = rows[0];
          if (row) {
            const settle = async (outcome) => { await client.query('COMMIT'); return outcome; };
            if (row.payload_hash !== payloadHash) return settle({ kind: 'conflict', code: 'CHAT_CLIENT_ID_CONFLICT' });
            if (row.status === 'done') return settle(row.kept ? { kind: 'replay', messageId: row.message_id } : { kind: 'conflict', code: 'CHAT_CLIENT_ID_USED' });
            if (row.status === 'running' && now - row.accepted_at.getTime() < PROCESSING_DEADLINE_MS) return settle({ kind: 'conflict', code: 'CHAT_IN_PROGRESS' });
            reuse = row.id; // refunded, or running past the deadline: counted again below
          }
        }
        const dayStart = vnDayStart(now);
        const { rows: [used] } = await client.query(`SELECT
            count(*) FILTER (WHERE accepted_at > $2 AND accepted_at <= $3)::integer AS minute,
            count(*) FILTER (WHERE accepted_at >= $4 AND accepted_at < $5)::integer AS day
          FROM chat_admissions WHERE user_id = $1 AND status <> 'refunded' AND id IS DISTINCT FROM $6`,
        [userId, new Date(now - WINDOW_MS), new Date(now), dayStart, new Date(dayStart.getTime() + DAY_MS), reuse]);
        const reason = used.day >= DAY_LIMIT ? 'day' : used.minute >= MINUTE_LIMIT ? 'minute' : null;
        if (reason) { await client.query('ROLLBACK'); return { kind: 'limit', reason }; }
        const { rows: [admitted] } = reuse
          ? await client.query(`UPDATE chat_admissions SET status = 'running', accepted_at = $2, message_id = NULL WHERE id = $1 RETURNING id`, [reuse, new Date(now)])
          : await client.query(`INSERT INTO chat_admissions(user_id, session_id, client_message_id, payload_hash, status, accepted_at)
              VALUES ($1, $2, $3, $4, 'running', $5) RETURNING id`, [userId, sessionId, clientMessageId, payloadHash, new Date(now)]);
        await client.query('COMMIT');
        return { kind: 'admitted', admissionId: admitted.id };
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
    async complete(admissionId, messageId) {
      await pool.query(`UPDATE chat_admissions SET status = 'done', message_id = $2 WHERE id = $1 AND status = 'running'`, [admissionId, messageId]);
    },
    // Runs at most once per admission: a second call finds it no longer running.
    async refund(admissionId) {
      await pool.query(`UPDATE chat_admissions SET status = 'refunded' WHERE id = $1 AND status = 'running'`, [admissionId]);
    },
  };
}
