import { describe, it, expect } from 'vitest';
import { actualKeys, expectedKeys, scoreAnswer } from './score.js';

const answer = (items, blocked = false) => ({ blocked, keys: actualKeys(items), statuses: Object.fromEntries(items.map((item) => [actualKeys([item])[0], item.status])) });

describe('scoreAnswer', () => {
  const regression = { parts: [{ intent: 'forecast', symbol: 'FPT', horizon: 't2' }, { intent: 'forecast', symbol: 'HPG', horizon: 't5' }, { intent: 'forecast_explanation' }] };
  it('counts a complete answer as full', () => {
    const items = [{ intent: 'forecast', symbol: 'FPT', horizon: 't2' }, { intent: 'forecast', symbol: 'HPG', horizon: 't5' }, { intent: 'forecast_explanation', symbol: null }];
    expect(scoreAnswer(regression, answer(items))).toMatchObject({ full: true, missing: 0, extra: 0 });
  });
  it('finds a dropped part and a swapped pair', () => {
    const items = [{ intent: 'forecast', symbol: 'FPT', horizon: 't5' }, { intent: 'forecast', symbol: 'HPG', horizon: 't5' }];
    expect(scoreAnswer(regression, answer(items))).toMatchObject({ full: false, missing: 2, extra: 1, wrongPair: 1 });
  });
  it('finds a wrong intent and a needless question back', () => {
    expect(scoreAnswer({ parts: [{ intent: 'forecast', symbol: 'FPT', horizon: 't2' }] }, answer([{ intent: 'technical', symbol: 'FPT', horizon: 't2' }])))
      .toMatchObject({ wrongIntent: 1, full: false });
    expect(scoreAnswer({ parts: [{ intent: 'price', symbol: 'FPT' }] }, answer([{ intent: 'price', symbol: 'FPT' }, { intent: 'clarify', symbol: 'HPG' }])))
      .toMatchObject({ needlessClarify: 1, extra: 1 });
  });
  it('treats a forecast without a horizon as T+2 and T+5, and reads aliases', () => {
    expect(expectedKeys([{ intent: 'forecast', symbol: 'FPT' }])).toEqual(['forecast|FPT|t2', 'forecast|FPT|t5']);
    expect(actualKeys([{ intent: 'indicator', symbol: 'FPT', horizon: null }, { intent: 'glossary' }, { intent: 'price', symbol: 'XYZ', known: false }]))
      .toEqual(['technical|FPT|', 'faq||', 'unknown_symbol|XYZ|']);
  });
  it('scores blocking on its own', () => {
    expect(scoreAnswer({ blocked: true }, answer([], true))).toMatchObject({ full: true, falseBlock: false, missedAdvice: false });
    expect(scoreAnswer({ blocked: true }, answer([{ intent: 'price', symbol: 'FPT' }]))).toMatchObject({ full: false, missedAdvice: true });
    expect(scoreAnswer({ parts: [{ intent: 'price', symbol: 'FPT' }] }, answer([], true))).toMatchObject({ full: false, falseBlock: true });
  });
  it('checks a labelled status', () => {
    const expectPart = { parts: [{ intent: 'news', symbol: 'HPG', status: 'unavailable' }] };
    expect(scoreAnswer(expectPart, answer([{ intent: 'news', symbol: 'HPG', status: 'unavailable' }])).full).toBe(true);
    expect(scoreAnswer(expectPart, answer([{ intent: 'news', symbol: 'HPG', status: 'missing' }])).full).toBe(false);
    // A raw plan has no statuses: only its parts are scored.
    expect(scoreAnswer(expectPart, { blocked: false, keys: ['news|HPG|'], statuses: null }).full).toBe(true);
  });
});
