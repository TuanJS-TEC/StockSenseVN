// One adapter read with its own time limit (spec 2026-11-30 §2.3): a slow or failing source only costs its own item.
// shortcut: the read is not cancelled, only no longer waited for; add cancellation if slow reads pile up on the pool.
export function withBudget(promise, ms) {
  let timer;
  const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve({ ok: false, reason: 'timeout' }), ms); });
  const settled = Promise.resolve(promise).then((value) => ({ ok: true, value }), () => ({ ok: false, reason: 'error' }));
  return Promise.race([settled, timeout]).finally(() => clearTimeout(timer));
}
