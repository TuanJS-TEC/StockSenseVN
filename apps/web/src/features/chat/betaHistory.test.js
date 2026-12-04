import { describe, it, expect } from 'vitest';
import { PREFIX, clearBetaHistory, loadBetaHistory, saveBetaHistory } from './betaHistory.js';

function fakeStorage() {
  const map = new Map();
  return { get length() { return map.size; }, key: (i) => [...map.keys()][i] ?? null, getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k), map };
}
const msg = (content) => ({ role: 'user', content });

describe('beta transcript in sessionStorage', () => {
  it('restores for the same account after a reload', () => {
    const s = fakeStorage();
    saveBetaHistory(s, 'u1', [msg('a'), msg('b')]);
    expect(loadBetaHistory(s, 'u1').map((m) => m.content)).toEqual(['a', 'b']);
  });
  it('another account gets nothing and the first account\'s copy is removed', () => {
    const s = fakeStorage();
    saveBetaHistory(s, 'u1', [msg('secret')]);
    expect(loadBetaHistory(s, 'u2')).toEqual([]);
    expect(s.map.has(`${PREFIX}u1`)).toBe(false);
  });
  it('a copy stored under the wrong key or broken JSON is not restored', () => {
    const s = fakeStorage();
    s.setItem(`${PREFIX}u1`, JSON.stringify({ userId: 'u2', messages: [msg('x')] }));
    expect(loadBetaHistory(s, 'u1')).toEqual([]);
    s.setItem(`${PREFIX}u1`, '{broken');
    expect(loadBetaHistory(s, 'u1')).toEqual([]);
  });
  it('clear removes every beta copy and nothing else', () => {
    const s = fakeStorage();
    saveBetaHistory(s, 'u1', [msg('a')]);
    s.setItem('other', '1');
    clearBetaHistory(s);
    expect([...s.map.keys()]).toEqual(['other']);
  });
  it('keeps the last 60 messages', () => {
    const s = fakeStorage();
    saveBetaHistory(s, 'u1', Array.from({ length: 70 }, (_, i) => msg(String(i))));
    expect(loadBetaHistory(s, 'u1')).toHaveLength(60);
  });
});
