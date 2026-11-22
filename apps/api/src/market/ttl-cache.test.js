import { describe, expect, it, vi } from 'vitest';
import { createTtlCache } from './ttl-cache.js';

describe('ttl cache', () => {
  it('serves a fresh entry, shares concurrent loads and reloads after the TTL', async () => {
    let time = 0;
    const cache = createTtlCache({ now: () => time });
    const load = vi.fn(async () => time);
    const [a, b] = await Promise.all([cache.get('k', load, 1000), cache.get('k', load, 1000)]);
    expect([a, b]).toEqual([0, 0]);
    time = 999;
    expect(await cache.get('k', load, 1000)).toBe(0);
    expect(load).toHaveBeenCalledTimes(1);
    time = 1000;
    expect(await cache.get('k', load, 1000)).toBe(1000);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('does not keep failed loads and evicts the least recently used entry', async () => {
    const cache = createTtlCache({ maxEntries: 2 });
    await expect(cache.get('bad', async () => { throw new Error('down'); }, 1000)).rejects.toThrow('down');
    expect(await cache.get('bad', async () => 'ok', 1000)).toBe('ok');
    await cache.get('b', async () => 'b', 1000);
    await cache.get('bad', async () => 'reloaded', 1000); // touch: 'bad' becomes most recent
    await cache.get('c', async () => 'c', 1000); // evicts 'b'
    expect(cache.size).toBe(2);
    expect(await cache.get('bad', async () => 'reloaded', 1000)).toBe('ok');
    expect(await cache.get('b', async () => 'new b', 1000)).toBe('new b');
  });

  it('takes the TTL from the loaded value when given a function', async () => {
    let time = 0;
    const cache = createTtlCache({ now: () => time });
    await cache.get('k', async () => ({ short: true }), (value) => (value.short ? 10 : 1000));
    time = 10;
    expect(await cache.get('k', async () => 'again', 1000)).toBe('again');
  });
});
