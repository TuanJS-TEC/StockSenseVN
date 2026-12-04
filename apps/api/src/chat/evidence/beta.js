// Beta of the evidence route (owner brief 2026-12-04): at most 10 invited accounts, at most 24 hours. The allowlist holds
// user ids and is checked against the id of the authenticated session only; past `until` every account is back on the
// baseline route without a restart.
export const BETA_MAX_USERS = 10;
export const BETA_MAX_MS = 24 * 3600_000;
const UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

// → { users, until, allows(user, at) }. Throws on any setting outside the brief, so a bad config stops the start.
export function parseBeta({ users = '', until = '' } = {}, now = Date.now()) {
  const ids = [...new Set(String(users).split(',').map((id) => id.trim().toLowerCase()).filter(Boolean))];
  if (!ids.length || ids.length > BETA_MAX_USERS) throw new Error(`CHAT_EVIDENCE_BETA_USERS must list 1 to ${BETA_MAX_USERS} user ids`);
  if (!ids.every((id) => UUID.test(id))) throw new Error('CHAT_EVIDENCE_BETA_USERS must hold user ids (UUID)');
  const end = Date.parse(until);
  if (!Number.isFinite(end) || !/[zZ]|[+-]\d\d:?\d\d$/.test(String(until))) throw new Error('CHAT_EVIDENCE_BETA_UNTIL must be an ISO time with a zone');
  if (end <= now || end - now > BETA_MAX_MS) throw new Error('CHAT_EVIDENCE_BETA_UNTIL must be in the future and at most 24 hours ahead');
  const set = new Set(ids);
  return { users: ids, until: new Date(end).toISOString(), allows: (user, at = Date.now()) => Boolean(user?.id) && set.has(String(user.id).toLowerCase()) && at < end };
}
