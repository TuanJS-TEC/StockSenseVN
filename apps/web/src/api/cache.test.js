import { afterEach, describe, expect, it, vi } from 'vitest';
import { cached, clearCached } from './cache.js';

afterEach(() => { clearCached(); vi.useRealTimers(); });

describe('web request cache', () => {
  it('shares one request between callers and reuses the answer until the TTL', async () => {
    vi.useFakeTimers();
    const load = vi.fn(async () => ({ state: 'ready' }));
    const [a, b] = await Promise.all([cached('status', 1000, load), cached('status', 1000, load)]);
    expect(a).toBe(b);
    expect(load).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    await cached('status', 1000, load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('does not keep a failed request', async () => {
    await expect(cached('board', 1000, async () => { throw new Error('offline'); })).rejects.toThrow('offline');
    expect(await cached('board', 1000, async () => 'ok')).toBe('ok');
  });
});
