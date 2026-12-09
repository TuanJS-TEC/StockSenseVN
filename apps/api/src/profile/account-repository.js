import { verifyPassword } from '../auth/password.js';
import { ApiError } from '../errors.js';

async function writeAudit(client, actorId, targetId, eventType, details = {}) {
  await client.query(`INSERT INTO admin_audit_log(actor_user_id, target_user_id, event_type, details)
    VALUES ($1, $2, $3, $4::jsonb)`, [actorId, targetId, eventType, JSON.stringify(details)]);
}

function withTransaction(pool, work) {
  return async (...args) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client, ...args);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  };
}

export function createAccountRepository(pool) {
  const listConsents = async (userId) => {
    const { rows } = await pool.query(`SELECT doc_type, version, channel, accepted_at FROM user_consent
      WHERE user_id = $1 ORDER BY accepted_at DESC`, [userId]);
    return { items: rows.map((row) => ({ doc_type: row.doc_type, version: row.version, channel: row.channel, accepted_at: row.accepted_at.toISOString() })) };
  };

  const deleteSelf = withTransaction(pool, async (client, userId, password) => {
    const { rows } = await client.query('SELECT id, role, password_hash FROM users WHERE id = $1 FOR UPDATE', [userId]);
    const user = rows[0];
    if (!user || !(await verifyPassword(password, user.password_hash))) throw new ApiError(422, 'CURRENT_PASSWORD_INVALID', 'Mật khẩu hiện tại không đúng.');
    if (user.role === 'admin') throw new ApiError(409, 'ADMIN_SELF_DELETE_BLOCKED', 'Tài khoản quản trị viên không thể tự xóa qua chức năng này.');
    await writeAudit(client, userId, userId, 'user.self_deleted', {});
    await client.query('DELETE FROM users WHERE id = $1', [userId]);
    return { deleted: true };
  });

  return {
    listConsents,
    deleteSelf: (userId, password) => {
      if (typeof password !== 'string' || !password) throw new ApiError(422, 'VALIDATION_ERROR', 'Cần nhập mật khẩu hiện tại để xác nhận xóa tài khoản.');
      return deleteSelf(userId, password);
    },
  };
}
