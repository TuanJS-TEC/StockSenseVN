import { describe, expect, it } from 'vitest';
import { divergenceText, flowCaption, getVolatilityLabel, LIQUIDITY_TEXT, liquidityText, streakText, volatilityRegime, LEVELS_CAPTION, levelPrices, newsContext, rangePrices, RANGE_CAPTION } from './forecast.js';

describe('volatility level and price range (rangecast)', () => {
  it('names the three levels and falls back for an unknown one', () => {
    expect(getVolatilityLabel('low').text).toBe('Biến động thấp');
    expect(getVolatilityLabel('normal').text).toBe('Biến động bình thường');
    expect(getVolatilityLabel('high').text).toBe('Biến động cao');
    expect(getVolatilityLabel(undefined).text).toBe('Chưa có dự báo');
  });
  it('turns the percentages into prices on the given close', () => {
    expect(rangePrices(122.5, { lowPct: -0.038, highPct: 0.036 })).toEqual({ low: 117.845, high: 126.91 });
    expect(rangePrices(49550, { lowPct: -0.0562, highPct: 0.0569 })).toEqual({ low: 46765.29, high: 52369.395 });
    expect(rangePrices(null, { lowPct: -0.03, highPct: 0.03 })).toBeNull();
    expect(rangePrices(100, null)).toBeNull();
  });
  it('turns the 20/50/80% levels into prices on the given close', () => {
    expect(levelPrices(50000, { levelPcts: [-0.02, -0.002, 0.018] })).toEqual([49000, 49900, 50900]);
    expect(levelPrices(null, { levelPcts: [-0.02, -0.002, 0.018] })).toBeNull();
    expect(levelPrices(50000, { levelPcts: null })).toBeNull();
    expect(levelPrices(50000, null)).toBeNull();
  });
  it('says the levels are long-run shares, not a target or a direction', () => {
    expect(LEVELS_CAPTION).toContain('về lâu dài');
    expect(LEVELS_CAPTION).toContain('không phải giá mục tiêu');
    expect(LEVELS_CAPTION).not.toMatch(/MUA|BÁN/);
  });
  it('names a squeeze at or under the 15th sigma percentile and an expansion from the 85th', () => {
    expect(volatilityRegime(15)).toEqual({ key: 'squeeze', text: 'Biến động đang nén' });
    expect(volatilityRegime(85)).toEqual({ key: 'expansion', text: 'Biến động giãn mạnh' });
    expect(volatilityRegime(15.1)).toBeNull();
    expect(volatilityRegime(50)).toBeNull();
    expect(volatilityRegime(null)).toBeNull();
  });
  it('uses the 80% coverage sentence', () => {
    expect(RANGE_CAPTION).toBe('Dải này được thiết kế với mức bao phủ mục tiêu 80%; đây không phải tỷ lệ đã quan sát hay bảo đảm cho dự báo này.');
  });
});

describe('newsContext', () => {
  it('reports no news', () => {
    expect(newsContext({ hasNews: false, sentiment24h: null, riskFlags: [] }, -1.2)).toBe('Không có tin trong 72 giờ');
    expect(newsContext(null, 1)).toBe('Không có tin trong 72 giờ');
  });
  it('reports older news without a 24h score', () => {
    expect(newsContext({ hasNews: true, sentiment24h: null }, 0.5)).toBe('Có tin trong 72 giờ, không có tin trong 24 giờ');
  });
  it('compares the tone with the move of the day only when both are clear', () => {
    expect(newsContext({ hasNews: true, sentiment24h: -0.31 }, -1.4)).toBe('Tin 24h: tiêu cực (−0.31), cùng chiều với biến động giá hôm nay');
    expect(newsContext({ hasNews: true, sentiment24h: 0.35 }, -1.4)).toBe('Tin 24h: tích cực (+0.35), trái chiều với biến động giá hôm nay');
    expect(newsContext({ hasNews: true, sentiment24h: 0.05 }, -1.4)).toBe('Tin 24h: trung tính (+0.05)');
    expect(newsContext({ hasNews: true, sentiment24h: 0.35 }, 0)).toBe('Tin 24h: tích cực (+0.35)');
    expect(newsContext({ hasNews: true, sentiment24h: 0.35 }, null)).toBe('Tin 24h: tích cực (+0.35)');
  });
});

describe('stopFromRange', () => {
  const t5 = { range: { lowPct: -0.056, highPct: 0.057, coverage: 0.8 } };
  it('is the lower bound for a long plan and the upper bound for a short one', async () => {
    const { stopFromRange } = await import('./forecast.js');
    expect(stopFromRange('long', 50000, t5)).toBe(47200);
    expect(stopFromRange('short', 50000, t5)).toBe(52850);
  });
  it('is null without a range or a close', async () => {
    const { stopFromRange } = await import('./forecast.js');
    expect(stopFromRange('long', 50000, null)).toBeNull();
    expect(stopFromRange('long', null, t5)).toBeNull();
  });
});

describe('net flows and liquidity copy', () => {
  it('describes past flows in lower case, never as an action', () => {
    expect(flowCaption('2026-12-02')).toBe('Nguồn: Finhay, đến phiên 02/12/2026. Tỷ lệ ròng = giá trị ròng / tổng giá trị mua và bán 20 phiên. Chỉ mô tả dòng tiền đã qua.');
    expect(streakText({ side: 'buy', sessions: 4 })).toBe('mua ròng 4 phiên liên tiếp');
    expect(streakText({ side: 'sell', sessions: 1 })).toBe('bán ròng 1 phiên');
    expect(streakText(null)).toBe('—');
    expect(divergenceText({ divergence: 'price_up_foreign_net_sell', priceChange20: 3.2 })).toBe('Giá tăng 3,2% trong 20 phiên trong khi khối ngoại bán ròng');
    expect(divergenceText({ divergence: 'price_down_foreign_net_buy', priceChange20: -2 })).toBe('Giá giảm 2% trong 20 phiên trong khi khối ngoại mua ròng');
    expect(divergenceText({ divergence: null, priceChange20: 5 })).toBeNull();
  });
  it('names the interbank light without advice', () => {
    expect(LIQUIDITY_TEXT).toEqual({ easy: 'Thấp so với 1 năm qua — thanh khoản hệ thống dồi dào', normal: 'Ở mức thường gặp trong 1 năm qua',
      tight: 'Cao so với 1 năm qua — thanh khoản hệ thống đang căng', none: 'Chưa đủ lịch sử để so sánh' });
    const all = [flowCaption('2026-12-02'), ...Object.values(LIQUIDITY_TEXT), streakText({ side: 'buy', sessions: 2 })].join(' ');
    expect(all).not.toMatch(/MUA|BÁN/);
  });
});

describe('liquidityText (D6): the window it names is the one compared', () => {
  it('names the number of earlier published days, never "1 năm"', () => {
    expect(liquidityText('tight', 120)).toBe('Cao so với 120 ngày công bố trước đó — thanh khoản hệ thống đang căng');
    expect(liquidityText('easy', 249)).toContain('249 ngày công bố trước đó');
    expect(liquidityText(null, 30)).toBe('Chưa đủ lịch sử để so sánh (cần ít nhất 60 ngày công bố)');
    for (const light of ['easy', 'normal', 'tight']) expect(liquidityText(light, 200)).not.toMatch(/năm/);
  });
});
