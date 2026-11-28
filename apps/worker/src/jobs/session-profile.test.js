import { describe, it, expect } from 'vitest';
import { buildProfile, fetchMinuteBars } from './session-profile.js';

// Weekday ISO dates ending on 2026-11-18.
function sessions(count) {
  const out = [];
  const date = new Date('2026-11-18T00:00:00Z');
  while (out.length < count) {
    if (date.getUTCDay() !== 0 && date.getUTCDay() !== 6) out.unshift(date.toISOString().slice(0, 10));
    date.setUTCDate(date.getUTCDate() - 1);
  }
  return out;
}
const unix = (date, hhmm) => Date.parse(`${date}T${hhmm}:00+07:00`) / 1000;

describe('session profile (UC-33)', () => {
  it('measures σ and β from daily returns and moves with the index', () => {
    const dates = sessions(260);
    // Index alternates ±1%; the stock moves exactly 1.5× the index, so β = 1.5 and σ = 1.5%.
    const index = new Map();
    const daily = [];
    let ix = 1000;
    let px = 50_000;
    dates.forEach((date, i) => {
      const r = i === 0 ? 0 : (i % 2 ? 0.01 : -0.01);
      ix *= 1 + r;
      px *= 1 + 1.5 * r;
      index.set(date, ix);
      daily.push({ date, close: px, adjClose: px, volume: 1_000_000, turnover: px * 1_000_000 });
    });
    const p = buildProfile({ daily, index });
    expect(p.sessions).toBe(250);
    expect(p.sigma250Pct).toBeCloseTo(1.5, 2);
    expect(p.beta250).toBeCloseTo(1.5, 3);
    expect(p.betaSessions).toBe(250);
    expect(p.vol20).toBe(1_000_000);
    expect(p.minuteSessions).toBe(0);
    expect(p.volBuckets).toEqual({});
  });

  it('averages cumulative volume at each 15-minute mark over sessions with minute candles', () => {
    const dates = sessions(3);
    const daily = dates.map((date) => ({ date, close: 10_000, adjClose: 10_000, volume: 500, turnover: 5_000_000 }));
    const minuteBars = [
      { time: unix(dates[1], '09:15'), volume: 100 }, { time: unix(dates[1], '09:20'), volume: 50 },
      { time: unix(dates[2], '09:16'), volume: 300 }, { time: unix(dates[2], '13:05'), volume: 100 },
      { time: unix('2026-10-01', '09:16'), volume: 9_999 }, // outside the last 20 sessions
    ];
    const p = buildProfile({ daily, index: new Map(), minuteBars });
    expect(p.minuteSessions).toBe(2);
    expect(p.volBuckets[String(9 * 60 + 15)]).toBe(0);
    expect(p.volBuckets[String(9 * 60 + 30)]).toBe(225); // (150 + 300) / 2
    expect(p.volBuckets[String(13 * 60 + 15)]).toBe(275); // (150 + 400) / 2
    expect(p.beta250).toBeNull(); // no index rows: left empty, not guessed
    expect(p.sessions).toBe(2);
  });

  it('reads DNSE 1-minute candles and surfaces HTTP errors', async () => {
    const ok = async () => ({ ok: true, json: async () => ({ t: [1, 2], v: [10, 20] }) });
    expect(await fetchMinuteBars('FPT', { fetchImpl: ok, now: 0 })).toEqual([{ time: 1, volume: 10 }, { time: 2, volume: 20 }]);
    const bad = async () => ({ ok: false, status: 503 });
    await expect(fetchMinuteBars('FPT', { fetchImpl: bad })).rejects.toThrow('HTTP 503');
  });
});
