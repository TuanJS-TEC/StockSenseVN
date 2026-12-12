import { describe, expect, it } from 'vitest';
import { fullMoney, priceVnd, readBack, toInput, toVnd } from './boardFormat.js';

const plain = (text) => text.replace(/ /g, ' ');

describe('toVnd / toInput', () => {
  it('reads whole dong, with or without separators', () => {
    expect(toVnd('25300')).toBe(25300);
    expect(toVnd('25.300')).toBe(25300);
    expect(toVnd('25,300')).toBe(25300);
    expect(toVnd(' 1 500 000 ')).toBe(1500000);
    expect(toVnd('0')).toBe(0);
  });
  it('returns null for blank or invalid input', () => {
    for (const input of ['', '  ', null, undefined, 'abc', '-5', '25.3e2']) expect(toVnd(input)).toBeNull();
  });
  it('round-trips a stored price', () => {
    expect(toInput(28600)).toBe('28600');
    expect(toVnd(toInput(28600))).toBe(28600);
    expect(toInput(null)).toBe('');
  });
});

describe('fullMoney', () => {
  it.each([
    [1253400000, '1.253.400.000 đ'],
    [25550, '25.550 đ'],
    [0, '0 đ'],
    [25550.6, '25.551 đ'],
    [-1200000, '−1.200.000 đ'],
    [-0.4, '0 đ'],
  ])('%s', (value, text) => expect(plain(fullMoney(value))).toBe(text));
  it('adds a plus sign only when asked and positive', () => {
    expect(plain(fullMoney(500000, { signed: true }))).toBe('+500.000 đ');
    expect(plain(fullMoney(0.4, { signed: true }))).toBe('0 đ');
    expect(plain(fullMoney(-500000, { signed: true }))).toBe('−500.000 đ');
  });
  it('shows a dash when there is no value', () => expect(fullMoney(null)).toBe('—'));
  it('keeps "đ" with its number', () => expect(fullMoney(1500000)).toBe('1.500.000\u00a0đ'));
});

describe('readBack / priceVnd', () => {
  it('reads the typed value back', () => {
    expect(plain(readBack('1500000'))).toBe('= 1.500.000 đ');
    expect(readBack('')).toBe('');
    expect(readBack('abc')).toBe('');
  });
  it('shows a share price in whole dong', () => {
    expect(priceVnd(25500)).toBe('25.500');
    expect(priceVnd(25550.4)).toBe('25.550');
    expect(priceVnd(null)).toBe('—');
  });
});
