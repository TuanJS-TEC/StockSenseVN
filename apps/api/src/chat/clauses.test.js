import { describe, it, expect } from 'vitest';
import { splitClauses } from './clauses.js';

const pick = (norm, symbols) => splitClauses(norm, { symbols }).map(({ symbol, kinds, horizons }) => ({ symbol, kinds, horizons }));

describe('splitClauses: each symbol gets its own scope, a shared list shares one', () => {
  it('shares a trailing scope across a bare list', () => {
    expect(pick('du bao fpt va hpg t+2/t+5', ['FPT', 'HPG'])).toEqual([
      { symbol: 'FPT', kinds: ['forecast'], horizons: ['t2', 't5'] }, { symbol: 'HPG', kinds: ['forecast'], horizons: ['t2', 't5'] }]);
    expect(pick('fpt va hpg t+2/t+5', ['FPT', 'HPG'])).toEqual([
      { symbol: 'FPT', kinds: ['forecast'], horizons: ['t2', 't5'] }, { symbol: 'HPG', kinds: ['forecast'], horizons: ['t2', 't5'] }]);
  });
  it('shares a leading scope across the list', () => {
    expect(pick('du bao t+2 va t+5 cua fpt va gas', ['FPT', 'GAS'])).toEqual([
      { symbol: 'FPT', kinds: ['forecast'], horizons: ['t2', 't5'] }, { symbol: 'GAS', kinds: ['forecast'], horizons: ['t2', 't5'] }]);
  });
  it('keeps a scope of its own per symbol', () => {
    expect(pick('fpt t+2, hpg t+5', ['FPT', 'HPG'])).toEqual([
      { symbol: 'FPT', kinds: ['forecast'], horizons: ['t2'] }, { symbol: 'HPG', kinds: ['forecast'], horizons: ['t5'] }]);
    expect(pick('gia fpt va du bao hpg', ['FPT', 'HPG'])).toEqual([
      { symbol: 'FPT', kinds: ['price'], horizons: [] }, { symbol: 'HPG', kinds: ['forecast'], horizons: [] }]);
  });
  it('never takes a scope from the clause before', () => {
    expect(pick('fpt gia dong cua va hpg the nao', ['FPT', 'HPG'])).toEqual([
      { symbol: 'FPT', kinds: ['price'], horizons: [] }, { symbol: 'HPG', kinds: [], horizons: [] }]);
    expect(pick('fpt t+2 va hpg', ['FPT', 'HPG'])).toEqual([
      { symbol: 'FPT', kinds: ['forecast'], horizons: ['t2'] }, { symbol: 'HPG', kinds: [], horizons: [] }]);
  });
  it('lists several kinds in the order asked', () => {
    expect(pick('gia va tin moi fpt', ['FPT'])).toEqual([{ symbol: 'FPT', kinds: ['price', 'news'], horizons: [] }]);
  });
  it('does not read the price word inside "dai gia"', () => {
    expect(pick('dai gia cua fpt', ['FPT'])).toEqual([{ symbol: 'FPT', kinds: ['forecast'], horizons: [] }]);
  });
  it('has no kind for a bare symbol', () => {
    expect(pick('fpt', ['FPT'])).toEqual([{ symbol: 'FPT', kinds: [], horizons: [] }]);
    expect(pick('fpt hom nay the nao?', ['FPT'])).toEqual([{ symbol: 'FPT', kinds: [], horizons: [] }]);
  });
});

describe('splitClauses: leftover words are what the rules did not understand', () => {
  const leftover = (norm, symbols) => splitClauses(norm, { symbols }).flatMap((clause) => clause.leftover);
  it.each([
    ['du bao t+2 va t+5 cua fpt', ['FPT']], ['gia fpt hom nay', ['FPT']], ['tin moi ve ssi', ['SSI']], ['rsi cua mwg', ['MWG']],
    ['so sanh fpt va hpg o t+5', ['FPT', 'HPG']], ['fpt tuan nay bien dong the nao', ['FPT']], ['gia fpt hom nay?', ['FPT']],
  ])('"%s" leaves nothing', (norm, symbols) => {
    expect(leftover(norm, symbols)).toEqual([]);
  });
  it.each([
    ['du bao fpt, bat day duoc chua?', ['FPT']], ['gia fpt va ke ve lich su cong ty', ['FPT']],
  ])('"%s" leaves words', (norm, symbols) => {
    expect(leftover(norm, symbols).length).toBeGreaterThan(0);
  });
});
