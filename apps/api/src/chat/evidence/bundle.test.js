import { describe, it, expect } from 'vitest';
import { buildBundle } from './bundle.js';
import { fixtureMarket } from '../../../eval/chat-planner/fixture.js';

const item = (intent, symbol, horizon = null, extra = {}) => ({ intent, symbol, horizon, targets: [], topic: null, known: true, ref: null, ...extra });
const bundleOf = async (items, market = fixtureMarket()) => buildBundle({ items, market, board: await market.board() });
const fact = (bundle, id) => bundle.facts.find((f) => f.id === id);

describe('buildBundle: facts with unit, time and source', () => {
  it('price facts carry the session, the record and the price basis', async () => {
    const b = await bundleOf([item('price', 'FPT')]);
    const close = fact(b, 'price:FPT.close');
    expect(close).toMatchObject({ kind: 'market', unit: 'vnd', priceBasis: 'unadjusted', status: 'available', asOf: { session: '2026-10-01' }, source: 'price:FPT/2026-10-01' });
    expect(b.parts).toEqual([expect.objectContaining({ key: 'price:FPT', status: 'served', freshness: 'current', sources: ['price:FPT/2026-10-01'] })]);
  });
  it('period changes are derived facts with formula and inputs', async () => {
    const b = await bundleOf([item('price', 'FPT')]);
    expect(fact(b, 'price:FPT.change_1w_pct')).toMatchObject({ kind: 'derived', unit: 'pct', formula: { id: 'pct_change_adjusted', version: 1 },
      inputs: ['price:FPT/2026-10-01#adj_close', 'price:FPT/2026-09-26#adj_close'] });
    expect(fact(b, 'price:FPT.change_pct')).toMatchObject({ kind: 'derived', inputs: ['price:FPT.close', 'price:FPT.reference'] });
  });
  it('forecast facts come from the band record and hold no probability or reason', async () => {
    const b = await bundleOf([item('forecast', 'FPT', 't2')]);
    expect(fact(b, 'forecast:FPT:t2.low_price')).toMatchObject({ kind: 'derived', unit: 'vnd', asOf: { dataDate: '2026-10-07', dueDate: '2026-10-09' },
      source: 'forecast:7/FPT/t2', modelVersion: 'eval-0.0.1', formula: { id: 'band_price', version: 1 } });
    expect(fact(b, 'forecast:FPT:t2.level')).toMatchObject({ kind: 'model', value: 'low' });
    expect(b.facts.map((f) => f.field).join()).not.toMatch(/prob|confidence|reason|target_price|direction/);
    expect(b.notices.at(-1)).toMatch(/không dự báo chiều tăng giảm/);
  });
  it('a default horizon gives both horizons and says so', async () => {
    const b = await bundleOf([item('forecast', 'HPG', null, { horizonSource: 'default' })]);
    expect(b.parts.map((p) => p.key)).toEqual(['forecast:HPG:t2', 'forecast:HPG:t5']);
    expect(b.notices[0]).toBe('Bạn không nêu kỳ hạn nên mình hiện cả T+2 và T+5.');
  });
  it('missing band, display-only symbol, unknown symbol and unresolved reference are parts without facts', async () => {
    const b = await bundleOf([item('forecast', 'GAS', 't5'), item('forecast', 'HUT', 't2'), item('price', 'ABC', null, { known: false }),
      { intent: 'clarify', symbol: null, horizon: null, reasonCode: 'unresolved_reference' }]);
    expect(b.facts).toEqual([]);
    expect(b.parts.map((p) => [p.key, p.status, p.reasonCode])).toEqual([['forecast:GAS:t5', 'missing', 'missing'], ['forecast:HUT:t2', 'missing', 'not_modelled'],
      ['unknown:ABC', 'missing', 'unknown_symbol'], ['clarify:3', 'clarify', 'unresolved_reference']]);
    expect(b.parts.every((p) => p.line)).toBe(true);
    expect(b.notices).toEqual([]);
  });
  it('a failing source only marks its own part unavailable', async () => {
    const b = await bundleOf([item('forecast', 'MWG', 't2'), item('forecast', 'FPT', 't2')], fixtureMarket({ broken: true }));
    expect(b.parts.map((p) => p.status)).toEqual(['unavailable', 'served']);
  });
  it('a stale band and an old price are marked stale with a notice', async () => {
    const market = fixtureMarket();
    const symbol = market.symbol;
    market.symbol = async (s) => { const d = await symbol(s); return { ...d, forecasts: { ...d.forecasts, t2: { ...d.forecasts.t2, stale: true } } }; };
    market.board = async () => ({ ...(await fixtureMarket().board()), date: '2026-10-08' });
    const b = await bundleOf([item('forecast', 'FPT', 't2'), item('price', 'FPT')], market);
    expect(fact(b, 'forecast:FPT:t2.low_pct').status).toBe('stale');
    expect(fact(b, 'price:FPT.close').status).toBe('stale');
    expect(b.notices.join(' ')).toMatch(/dự báo cũ ngày 7\/10\/2026.*|cũ hơn phiên mới nhất/);
    expect(b.parts.map((p) => p.freshness)).toEqual(['stale', 'stale']);
  });
});
