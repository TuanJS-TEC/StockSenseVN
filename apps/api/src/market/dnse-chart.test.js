import { describe, expect, it, vi } from 'vitest';
import { createDnseChart, dailyPriceSeries, latestSession, parseBars } from './dnse-chart.js';

// Trimmed https://services.entrade.com.vn/chart-api/v2/ohlcs/stock?symbol=FPT&resolution=5 answer (thousand VND).
const fpt5m = { t: [1795055100, 1795055400], o: [46.95, 47.05], h: [47.1, 47.2], l: [46.9, 47], c: [47.05, 47.15], v: [120300, 85400], nextTime: 0 };
const jsonResponse = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

describe('DNSE chart', () => {
  it('turns DNSE columns into VND bars', () => {
    expect(parseBars(fpt5m)).toEqual([
      { time: 1795055100, open: 46950, high: 47100, low: 46900, close: 47050, volume: 120300 },
      { time: 1795055400, open: 47050, high: 47200, low: 47000, close: 47150, volume: 85400 },
    ]);
    expect(parseBars(null)).toEqual([]);
    expect(parseBars({ t: [1], o: [1], h: [1], l: [1], c: [null], v: [1] })).toEqual([]);
  });

  it('cuts daily bars to the range and dates them in Vietnam time', () => {
    // 2016-01-04, 2026-09-01 and 2026-11-19 09:00 Vietnam time.
    const bars = [{ time: 1451872800, open: 1, high: 1, low: 1, close: 1, volume: 5 }, { time: 1788228000, open: 1, high: 2, low: 1, close: 2, volume: 10 }, { time: 1795053600, open: 2, high: 3, low: 2, close: 3, volume: 20 }];
    const now = new Date('2026-11-19T08:00:00Z');
    expect(dailyPriceSeries('FPT', bars, '1m', now)).toMatchObject({ symbol: 'FPT', interval: '1d', sourceStatus: 'dnse', latestDate: '2026-11-19',
      items: [{ date: '2026-11-19', close: 3, adjClose: 3 }] });
    expect(dailyPriceSeries('FPT', bars, '6m', now).items.map((bar) => bar.date)).toEqual(['2026-09-01', '2026-11-19']);
    expect(dailyPriceSeries('FPT', bars, 'all', now).items.map((bar) => bar.date)).toEqual(['2016-01-04', '2026-09-01', '2026-11-19']);
    expect(dailyPriceSeries('FPT', [], 'all', now)).toBeNull();
    // AAA 2022-12-27 comes twice from DNSE (00:00Z and 02:00Z): one bar per date, the regular 02:00Z one.
    const twice = [{ time: 1672099200, open: 6160, high: 6190, low: 6160, close: 6190, volume: 1 }, { time: 1672106400, open: 6190, high: 6330, low: 6190, close: 6330, volume: 2 }];
    expect(dailyPriceSeries('AAA', twice, 'all', now).items).toMatchObject([{ date: '2022-12-27', close: 6330, volume: 2 }]);
  });

  it('keeps the latest session and a warm-up of earlier candles', () => {
    // 2026-11-18 14:40, 14:45 and 2026-11-19 09:15, 09:20 Vietnam time.
    const bars = [1794990900, 1794991200, 1795054500, 1795054800].map((time) => ({ time, close: 1 }));
    expect(latestSession(bars, 1)).toEqual({ sessionDate: '2026-11-19', warmup: 1, items: bars.slice(1) });
    expect(latestSession(bars, 60)).toMatchObject({ warmup: 2, items: bars });
    expect(latestSession(bars.slice(0, 2), 60)).toMatchObject({ sessionDate: '2026-11-18', warmup: 0 });
    expect(latestSession([])).toEqual({ sessionDate: null, warmup: 0, items: [] });
  });

  it('caches per symbol and resolution, and treats unknown symbols as empty', async () => {
    const fetchImpl = vi.fn(async (url) => (url.includes('symbol=ZZZ') ? jsonResponse({ code: 'BAD_REQUEST' }, 400) : jsonResponse(fpt5m)));
    const chart = createDnseChart({ fetchImpl, now: () => Date.parse('2026-11-19T03:00:00Z') });
    const first = await chart.intraday('FPT', '5');
    await chart.intraday('FPT', '5');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toMatch(/symbol=FPT&resolution=5&from=\d+&to=\d+/);
    expect(first).toMatchObject({ symbol: 'FPT', resolution: '5', source: 'dnse', sessionDate: '2026-11-19', warmup: 0, items: [{ close: 47050 }, { close: 47150 }] });
    expect((await chart.intraday('ZZZ', '1')).items).toEqual([]);
    expect(await chart.daily('ZZZ', '3m')).toBeNull();
  });

  it('reports upstream failures instead of caching them', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(jsonResponse({}, 503)).mockResolvedValueOnce(jsonResponse(fpt5m));
    const chart = createDnseChart({ fetchImpl });
    await expect(chart.intraday('FPT', '1H')).rejects.toThrow('DNSE chart 503');
    expect((await chart.intraday('FPT', '1H')).items).toHaveLength(2);
  });
});
