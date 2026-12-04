// Knowledge beta transcript (owner brief 2026-12-04 §D): kept only in this tab's sessionStorage so a reload still shows it.
// Bound to the user id: restored only for the same signed-in account; other accounts' copies are removed on load, and all
// copies on login, logout or a 401. Never sent to the server.
export const PREFIX = 'stocksense.chatBeta.';
const KEEP = 60;

export function loadBetaHistory(storage, userId) {
  if (!storage || !userId) return [];
  for (let i = storage.length - 1; i >= 0; i -= 1) {
    const key = storage.key(i);
    if (key?.startsWith(PREFIX) && key !== PREFIX + userId) storage.removeItem(key);
  }
  try {
    const saved = JSON.parse(storage.getItem(PREFIX + userId) ?? 'null');
    return saved?.userId === userId && Array.isArray(saved.messages) ? saved.messages : [];
  } catch {
    return [];
  }
}

export function saveBetaHistory(storage, userId, messages) {
  if (!storage || !userId) return;
  try { storage.setItem(PREFIX + userId, JSON.stringify({ userId, messages: messages.slice(-KEEP) })); } catch { /* full storage: the page still works, it only forgets */ }
}

export function clearBetaHistory(storage) {
  if (!storage) return;
  for (let i = storage.length - 1; i >= 0; i -= 1) {
    const key = storage.key(i);
    if (key?.startsWith(PREFIX)) storage.removeItem(key);
  }
}

export const tabStorage = () => (typeof window !== 'undefined' ? window.sessionStorage : null);
