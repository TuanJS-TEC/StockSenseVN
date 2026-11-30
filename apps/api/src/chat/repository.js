import { ApiError } from '../errors.js';

export function createChatRepository(pool) {
  return {
    async assertSession(userId, sessionId) {
      const result = await pool.query('SELECT 1 FROM chat_sessions WHERE id=$1 AND user_id=$2', [sessionId, userId]);
      if (!result.rowCount) throw new ApiError(404, 'CHAT_SESSION_NOT_FOUND', 'Chat session was not found.');
    },
    async listSessions(userId) {
      const { rows } = await pool.query(`SELECT s.id::text, s.title, s.created_at, s.updated_at,
        count(m.id)::integer AS message_count
        FROM chat_sessions s LEFT JOIN chat_messages m ON m.session_id=s.id AND m.user_id=s.user_id
        WHERE s.user_id=$1 GROUP BY s.id ORDER BY s.updated_at DESC, s.id DESC`, [userId]);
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
        WHERE session_id=$1 AND user_id=$2 ORDER BY created_at, role='assistant', id LIMIT $3`, [sessionId, userId, limit]);
      return { items: rows };
    },
    // FR-M12-07: store the question and the answer together with how the answer was produced.
    async addExchange(userId, sessionId, question, reply) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows: owned } = await client.query('SELECT title FROM chat_sessions WHERE id=$1 AND user_id=$2 FOR UPDATE', [sessionId, userId]);
        if (!owned[0]) throw new ApiError(404, 'CHAT_SESSION_NOT_FOUND', 'Chat session was not found.');
        await client.query(`INSERT INTO chat_messages(session_id,user_id,role,content,status,engine,intent,filter_result,personal)
          VALUES ($1,$2,'user',$3,'complete',$4,$5,$6,$7)`,
        [sessionId, userId, question, reply.engine, reply.intent, reply.filterResult, reply.personal]);
        const { rows } = await client.query(`INSERT INTO chat_messages(session_id,user_id,role,content,status,citations,engine,intent,filter_result,personal)
          VALUES ($1,$2,'assistant',$3,$4,$5::jsonb,$6,$7,$8,$9)
          RETURNING id::text,role,content,status,citations,created_at`,
        [sessionId, userId, reply.content, reply.status, JSON.stringify(reply.citations), reply.engine, reply.intent, reply.filterResult, reply.personal]);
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
    // Staff view of the chat log: personal questions and their answers are masked.
    async listLog({ limit = 100, status = '' } = {}) {
      const { rows } = await pool.query(`SELECT m.id::text, m.created_at, m.role, m.status, m.intent, m.engine, m.filter_result,
          m.personal, m.content, m.session_id::text, u.email, u.role AS user_role
        FROM chat_messages m JOIN users u ON u.id = m.user_id
        WHERE ($2 = '' OR m.status = $2)
        ORDER BY m.created_at DESC, (m.role='assistant') DESC, m.id DESC LIMIT $1`, [limit, status]);
      return { items: rows.map((row) => ({
        id: row.id, created_at: row.created_at, role: row.role, status: row.status, intent: row.intent,
        engine: row.engine, filter_result: row.filter_result, personal: row.personal, session_id: row.session_id,
        user: maskEmail(row.email), user_role: row.user_role,
        content: row.personal ? '[Nội dung liên quan dữ liệu cá nhân đã được che]' : row.content,
      })) };
    },
    async deleteSession(userId, sessionId) {
      const { rowCount } = await pool.query('DELETE FROM chat_sessions WHERE id=$1 AND user_id=$2', [sessionId, userId]);
      if (!rowCount) throw new ApiError(404, 'CHAT_SESSION_NOT_FOUND', 'Chat session was not found.');
      return { id: sessionId, removed: true };
    },
  };
}

function maskEmail(email) {
  const [name, domain] = String(email).split('@');
  return `${name.slice(0, 2)}***@${domain ?? ''}`;
}

// A question, and optionally the symbol of the page it was asked from. The symbol only has to look like one here:
// the assistant checks it against the tracked symbols.
export function validateChatMessage(input) {
  const invalid = (message) => new ApiError(422, 'VALIDATION_ERROR', message);
  const content = input?.content;
  if (typeof content !== 'string' || !content.trim() || content.trim().length > 8000) throw invalid('Message must contain 1 to 8000 characters.');
  const context = input.context;
  if (context === undefined) return { content: content.trim(), contextSymbol: null };
  if (typeof context !== 'object' || context === null || Object.keys(context).join() !== 'symbol'
      || typeof context.symbol !== 'string' || !/^[A-Z0-9]{3,5}$/.test(context.symbol)) {
    throw invalid('context must be { symbol } with an upper-case symbol.');
  }
  return { content: content.trim(), contextSymbol: context.symbol };
}

export function validateChatSession(input) {
  const title = input?.title === undefined ? 'Cuộc trò chuyện mới' : input.title;
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 120) {
    throw new ApiError(422, 'VALIDATION_ERROR', 'Chat title must contain 1 to 120 characters.');
  }
  return title.trim();
}
