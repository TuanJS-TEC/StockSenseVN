// Job chat.retention (spec 2026-11-30 §10.5): deletes chat messages 90 days after their created_at, in batches, then the
// chats left empty and quota rows no longer needed. The API already hides expired messages; this keeps the delay ≤ 1 day.
// Same TTL as CHAT_TTL_DAYS in apps/api/src/chat/repository.js. Backups and logs follow their own retention.
export async function purgeChat(pool, { days = 90, batch = 5000 } = {}) {
  let messages = 0;
  for (;;) {
    const { rowCount } = await pool.query(`DELETE FROM chat_messages WHERE id IN (
      SELECT id FROM chat_messages WHERE created_at < now() - make_interval(days => $1) LIMIT $2)`, [days, batch]);
    messages += rowCount;
    if (rowCount < batch) break;
  }
  const { rowCount: sessions } = await pool.query(`DELETE FROM chat_sessions s WHERE s.updated_at < now() - make_interval(days => $1)
    AND NOT EXISTS (SELECT 1 FROM chat_messages m WHERE m.session_id = s.id)`, [days]);
  // The quota needs today's rows and a resend a few minutes; two days covers both across midnight.
  const { rowCount: admissions } = await pool.query(`DELETE FROM chat_admissions WHERE accepted_at < now() - interval '2 days'`);
  return { messages, sessions, admissions };
}
