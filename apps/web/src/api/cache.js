// Short-lived cache for market reads that several components ask for at once (shell, overview, price board,
// symbol pages): one request in flight per key, and the answer reused for `ttlMs`. Failures are not kept.
const entries = new Map(); // key -> { promise, at }

export function cached(key, ttlMs, load) {
  const hit = entries.get(key);
  if (hit && (hit.at == null || Date.now() - hit.at < ttlMs)) return hit.promise;
  const entry = { promise: null, at: null };
  entry.promise = load().then((value) => { entry.at = Date.now(); return value; },
    (error) => { if (entries.get(key) === entry) entries.delete(key); throw error; });
  entries.set(key, entry);
  return entry.promise;
}

export function clearCached() { entries.clear(); }
