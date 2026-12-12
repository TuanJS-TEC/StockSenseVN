import { describe, it, expect } from 'vitest';
import { composeDigest } from './market-digest.js';

const base = { date: '2026-12-11', breadth: [], quotes: [], flows: [],
  indices: [{ code: 'VNINDEX', close: 1660.1, points: -11.93, change: -0.71, turnover: 8e12, previousTurnover: 1e13 }] };

describe('composeDigest', () => {
  it('writes every section that has data', () => {
    const { title, message } = composeDigest({ ...base,
      breadth: [{ exchange: 'HOSE', advances: 115, ceilings: 7, nochanges: 68, declines: 198, floors: 6 }],
      quotes: [{ symbol: 'AAA', change: 1.5 }, { symbol: 'BBB', change: -2 }, { symbol: 'CCC', change: 0 }, { symbol: 'DDD', change: -3.25 }],
      flows: [{ symbol: 'AAA', net: 20e9 }, { symbol: 'BBB', net: -120e9 }] });
    expect(title).toBe('Tổng kết phiên 11/12/2026: VN-Index 1.660,10 (-0,71%)');
    expect(message.split('\n')).toEqual([
      'VN-Index: 1.660,10 điểm, giảm 11,93 (-0,71%).',
      'Giá trị khớp lệnh HOSE: 8.000 tỷ đồng, -20,00% so với phiên trước.',
      'Sàn HOSE: 115 mã tăng (7 trần), 68 mã đứng giá, 198 mã giảm (6 sàn).',
      'Tăng mạnh nhất trong 4 mã StockSense theo dõi: AAA +1,50%.',
      'Giảm mạnh nhất trong 4 mã StockSense theo dõi: DDD -3,25%, BBB -2,00%.',
      'Khối ngoại trên 2 mã có số liệu: bán ròng 100 tỷ đồng; mua ròng nhiều nhất AAA (20 tỷ đồng), bán ròng nhiều nhất BBB (120 tỷ đồng).',
    ]);
  });

  it('leaves out sections without data instead of writing zeros', () => {
    const { message } = composeDigest({ ...base, indices: [{ code: 'VNINDEX', close: 1660.1, points: 0, change: 0, turnover: null, previousTurnover: null }] });
    expect(message).toBe('VN-Index: 1.660,10 điểm, đứng giá (0,00%).');
  });
});
