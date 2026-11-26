// Small in-memory cache: an entry stays fresh for its TTL (ms, or a function of the loaded value), concurrent misses
// share one load, failed loads are not kept, and the least recently used entry goes once `maxEntries` is exceeded.
export function createTtlCache({ maxEntries = 500, now = Date.now } = {}) {
  const entries = new Map(); // key -> { value, expires } | { pending }

  return {
    get(key, load, ttl) {
      const hit = entries.get(key);
      if (hit?.pending) return hit.pending;
      if (hit && hit.expires > now()) {
        entries.delete(key); entries.set(key, hit); // most recently used last
        return Promise.resolve(hit.value);
      }
      const pending = Promise.resolve().then(load).then((value) => {
        entries.set(key, { value, expires: now() + (typeof ttl === 'function' ? ttl(value) : ttl) });
        while (entries.size > maxEntries) entries.delete(entries.keys().next().value);
        return value;
      }, (error) => { entries.delete(key); throw error; });
      entries.set(key, { pending });
      return pending;
    },
    clear() { entries.clear(); },
    get size() { return entries.size; },
  };
}
