import { describe, it, expect } from 'vitest';
import { withBudget } from './budget.js';

describe('withBudget: one adapter read with its own time limit', () => {
  it('passes the value through', async () => {
    expect(await withBudget(Promise.resolve(7), 50)).toEqual({ ok: true, value: 7 });
  });
  it('gives up after the limit', async () => {
    expect(await withBudget(new Promise(() => {}), 10)).toEqual({ ok: false, reason: 'timeout' });
  });
  it('reports a failure without throwing', async () => {
    expect(await withBudget(Promise.reject(new Error('down')), 50)).toEqual({ ok: false, reason: 'error' });
  });
});
