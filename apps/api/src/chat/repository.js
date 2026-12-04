import { ApiError } from '../errors.js';
import { overallStatus } from './assistant.js';

// Spec 2026-11-30 §10.5: chat history is kept 90 days from each message's created_at (a default, not a minimum). Past it a
// message is no longer shown or returned here; the worker job chat.retention deletes it within a day.
export const CHAT_TTL_DAYS = 90;
export const KEPT = `created_at > now() - interval '${CHAT_TTL_DAYS} days'`;

export function createChatRepository(pool) {
  return {
    async assertSession(userId, sessionId) {
      const result = await pool.query('SELECT 1 FROM chat_sessions WHERE id=$1 AND user_id=$2', [sessionId, userId]);
      if (!result.rowCount) throw new ApiError(404, 'CHAT_SESSION_NOT_FOUND', 'Chat session was not found.');
    },
    async listSessions(userId) {
      const { rows } = await pool.query(`SELECT s.id::text, s.title, s.created_at, s.updated_at,
        count(m.id)::integer AS message_count
        FROM chat_sessions s LEFT JOIN chat_messages m ON m.session_id=s.id AND m.user_id=s.user_id AND m.${KEPT}
        WHERE s.user_id=$1 AND s.updated_at > now() - interval '${CHAT_TTL_DAYS} days' GROUP BY s.id ORDER BY s.updated_at DESC, s.id DESC`, [userId]);
      return { items: rows };
    },
    async createSession(userId, title = 'Cuộc trò chuyện mới') {
      const { rows } = await pool.query(`INSERT INTO chat_sessions(user_id,title) VALUES ($1,$2)
        RETURNING id::text,title,created_at,updated_at`, [userId, title]);
      return rows[0];
    },
    // A question and its answer are inserted in one transaction, so they share created_at (now()): the role breaks
    // the tie (question first). The random id alone put some answers above their question.
    async listMessages(userId, sessionId, limit = 100) {
      await this.assertSession(userId, sessionId);
      const { rows } = await pool.query(`SELECT id::text,role,content,status,citations,created_at FROM chat_messages
        WHERE session_id=$1 AND user_id=$2 AND ${KEPT} ORDER BY created_at, role='assistant', id LIMIT $3`, [sessionId, userId, limit]);
      return { items: rows };
    },
    // FR-M12-07: store the question and the answer together with how the answer was produced.
    async addExchange(userId, sessionId, question, reply, meta = {}) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows: owned } = await client.query('SELECT title FROM chat_sessions WHERE id=$1 AND user_id=$2 FOR UPDATE', [sessionId, userId]);
        if (!owned[0]) throw new ApiError(404, 'CHAT_SESSION_NOT_FOUND', 'Chat session was not found.');
        await client.query(`INSERT INTO chat_messages(session_id,user_id,role,content,status,engine,intent,filter_result,personal)
          VALUES ($1,$2,'user',$3,'complete',$4,$5,$6,$7)`,
        [sessionId, userId, question, reply.engine, reply.intent, reply.filterResult, reply.personal]);
        const { rows } = await client.query(`INSERT INTO chat_messages(session_id,user_id,role,content,status,citations,engine,intent,filter_result,personal,request_id,latency_ms,planner_fallback)
          VALUES ($1,$2,'assistant',$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,$12)
          RETURNING id::text,role,content,status,citations,created_at`,
        [sessionId, userId, reply.content, reply.status, JSON.stringify(reply.citations), reply.engine, reply.intent, reply.filterResult, reply.personal,
          meta.requestId ?? null, meta.latencyMs ?? null, reply.plannerFallback ?? null]);
        for (const [position, item] of (reply.items ?? []).entries()) {
          await client.query(`INSERT INTO chat_message_parts(message_id,position,intent,symbol,horizon,status,reason_code,freshness,ref)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [rows[0].id, position, item.intent, item.symbol, item.horizon, item.status, item.reasonCode, item.freshness, item.sources?.[0] ?? null]);
        }
        // The first question names a session that still has the default title.
        const title = owned[0].title === 'Cuộc trò chuyện mới' ? question.slice(0, 80) : owned[0].title;
        await client.query('UPDATE chat_sessions SET updated_at=now(), title=$3 WHERE id=$1 AND user_id=$2', [sessionId, userId, title]);
        await client.query('COMMIT');
        return { message: rows[0] };
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
    // Symbols of the session's newest answer, in the order its parts were stored (spec 2026-12-04 §3.2: "mã thứ hai lúc nãy").
    async lastSymbols(userId, sessionId) {
      const { rows } = await pool.query(`SELECT p.symbol FROM chat_message_parts p
        WHERE p.message_id = (SELECT id FROM chat_messages WHERE session_id=$1 AND user_id=$2 AND role='assistant' AND ${KEPT}
          ORDER BY created_at DESC, id DESC LIMIT 1) AND p.symbol IS NOT NULL ORDER BY p.position`, [sessionId, userId]);
      return [...new Set(rows.map((row) => row.symbol))];
    },
    // The stored answer of an earlier send, for a resent clientMessageId; null once deleted or past the 90-day TTL.
    async getAnswer(userId, messageId) {
      const { rows } = await pool.query(`SELECT m.id::text, m.role, m.content, m.status, m.citations, m.created_at, m.request_id,
          COALESCE((SELECT json_agg(json_build_object('intent', p.intent, 'symbol', p.symbol, 'horizon', p.horizon, 'status', p.status,
            'reason_code', p.reason_code, 'freshness', p.freshness, 'ref', p.ref) ORDER BY p.position)
            FROM chat_message_parts p WHERE p.message_id = m.id), '[]'::json) AS parts
        FROM chat_messages m WHERE m.id = $1 AND m.user_id = $2 AND m.role = 'assistant' AND m.${KEPT}`, [messageId, userId]);
      if (!rows[0]) return null;
      const { parts, request_id: requestId, ...message } = rows[0];
      const items = parts.map((part, i) => ({ itemId: `i${i + 1}`, intent: part.intent, symbol: part.symbol, horizon: part.horizon, requestedPeriod: null,
        status: part.status, reasonCode: part.reason_code, freshness: part.freshness, sources: part.ref ? [part.ref] : [] }));
      return { ...message, requestId, overallStatus: overallStatus(items), items };
    },
    // Staff view of the chat log (spec 2026-11-30 §10.2): approved metadata of each answer, never its content.
    async listLog({ limit = 100, status = '' } = {}) {
      const { rows } = await pool.query(`SELECT m.request_id, m.created_at, u.role AS user_role, m.intent, m.engine, m.status,
          m.filter_result, m.personal, m.latency_ms, m.planner_fallback,
          COALESCE((SELECT json_agg(json_build_object('intent', p.intent, 'status', p.status, 'reason_code', p.reason_code) ORDER BY p.position)
            FROM chat_message_parts p WHERE p.message_id = m.id), '[]'::json) AS parts
        FROM chat_messages m JOIN users u ON u.id = m.user_id
        WHERE m.role = 'assistant' AND m.${KEPT} AND ($2 = '' OR m.status = $2)
        ORDER BY m.created_at DESC, m.id DESC LIMIT $1`, [limit, status]);
      return { items: rows.map((row) => ({
        request_id: row.request_id, created_at: row.created_at, user_role: row.user_role, intent: row.intent, engine: row.engine,
        status: row.status, filter_result: row.filter_result, personal: row.personal, latency_ms: row.latency_ms, planner_fallback: row.planner_fallback, parts: row.parts,
      })) };
    },
    async deleteSession(userId, sessionId) {
      const { rowCount } = await pool.query('DELETE FROM chat_sessions WHERE id=$1 AND user_id=$2', [sessionId, userId]);
      if (!rowCount) throw new ApiError(404, 'CHAT_SESSION_NOT_FOUND', 'Chat session was not found.');
      return { id: sessionId, removed: true };
    },
  };
}


// A question, and optionally the symbol of the page it was asked from. The symbol only has to look like one here:
// the assistant checks it against the tracked symbols.
const UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export function validateChatMessage(input) {
  const invalid = (message) => new ApiError(422, 'VALIDATION_ERROR', message);
  const content = input?.content;
  if (typeof content !== 'string' || !content.trim() || content.trim().length > 8000) throw invalid('Message must contain 1 to 8000 characters.');
  const clientMessageId = input.clientMessageId ?? null;
  if (clientMessageId !== null && (typeof clientMessageId !== 'string' || !UUID.test(clientMessageId))) throw invalid('clientMessageId must be a UUID.');
  const context = input.context;
  if (context === undefined) return { content: content.trim(), contextSymbol: null, clientMessageId };
  if (typeof context !== 'object' || context === null || Object.keys(context).join() !== 'symbol'
      || typeof context.symbol !== 'string' || !/^[A-Z0-9]{3,5}$/.test(context.symbol)) {
    throw invalid('context must be { symbol } with an upper-case symbol.');
  }
  return { content: content.trim(), contextSymbol: context.symbol, clientMessageId };
}

export function validateChatSession(input) {
  const title = input?.title === undefined ? 'Cuộc trò chuyện mới' : input.title;
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 120) {
    throw new ApiError(422, 'VALIDATION_ERROR', 'Chat title must contain 1 to 120 characters.');
  }
  return title.trim();
}
