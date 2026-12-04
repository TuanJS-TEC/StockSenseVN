import { describe, it, expect } from 'vitest';
import { parseBeta } from './beta.js';

const NOW = Date.parse('2026-12-04T03:00:00Z');
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

describe('parseBeta: invited accounts for at most 24 hours', () => {
  it('allows listed session user ids until the end, then nobody', () => {
    const beta = parseBeta({ users: `${A}, ${B.toUpperCase()}`, until: '2026-12-05T02:00:00Z' }, NOW);
    expect(beta.allows({ id: A }, NOW)).toBe(true);
    expect(beta.allows({ id: B }, NOW)).toBe(true);
    expect(beta.allows({ id: '33333333-3333-4333-8333-333333333333' }, NOW)).toBe(false);
    expect(beta.allows(null, NOW)).toBe(false);
    expect(beta.allows({ id: A }, Date.parse('2026-12-05T02:00:00Z'))).toBe(false);
  });
  it('refuses more than 10 users, non-ids, no zone, a past end or more than 24 hours', () => {
    const many = Array.from({ length: 11 }, (_, i) => `${String(i).padStart(8, '0')}-1111-4111-8111-111111111111`).join(',');
    expect(() => parseBeta({ users: many, until: '2026-12-04T05:00:00Z' }, NOW)).toThrow(/1 to 10/);
    expect(() => parseBeta({ users: '', until: '2026-12-04T05:00:00Z' }, NOW)).toThrow(/1 to 10/);
    expect(() => parseBeta({ users: 'trader@stocksense.vn', until: '2026-12-04T05:00:00Z' }, NOW)).toThrow(/UUID/);
    expect(() => parseBeta({ users: A, until: '2026-12-04T05:00:00' }, NOW)).toThrow(/zone/);
    expect(() => parseBeta({ users: A, until: '2026-12-04T02:00:00Z' }, NOW)).toThrow(/24 hours/);
    expect(() => parseBeta({ users: A, until: '2026-12-05T03:00:01Z' }, NOW)).toThrow(/24 hours/);
  });
});
