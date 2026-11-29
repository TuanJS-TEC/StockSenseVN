import { describe, expect, it } from 'vitest';
import { fullMoney, priceK, readBack, toThousand, toVnd } from './boardFormat.js';

const plain = (text) => text.replace(/ /g, ' ');

describe('toVnd / toThousand', () => {
  it('converts thousand dong to whole dong', () => {
    expect(toVnd('25.555')).toBe(25555);
    expect(toVnd('1500')).toBe(1500000);
    expect(toVnd('0')).toBe(0);
  });
  it('returns null for blank or invalid input', () => {
    for (const input of ['', '  ', null, undefined, 'abc']) expect(toVnd(input)).toBeNull();
  });
  it('round-trips a stored price', () => {
    expect(toThousand(28600)).toBe('28.6');
    expect(toVnd(toThousand(28600))).toBe(28600);
    expect(toThousand(null)).toBe('');
  });
});

describe('fullMoney', () => {
  it.each([
    [1253400000, '1 tỉ 253 triệu 400 nghìn đồng'],
    [1500000, '1 triệu 500 nghìn đồng'],
    [25550, '25 nghìn 550 đồng'],
    [1000000050, '1 tỉ 50 đồng'],
    [0, '0 đồng'],
    [1500000000000, '1.500 tỉ đồng'],
    [25550.6, '25 nghìn 551 đồng'],
    [-1200000, '−1 triệu 200 nghìn đồng'],
    [-0.4, '0 đồng'],
  ])('%s', (value, text) => expect(plain(fullMoney(value))).toBe(text));
  it('adds a plus sign only when asked and positive', () => {
    expect(plain(fullMoney(500000, { signed: true }))).toBe('+500 nghìn đồng');
    expect(plain(fullMoney(0.4, { signed: true }))).toBe('0 đồng');
    expect(plain(fullMoney(-500000, { signed: true }))).toBe('−500 nghìn đồng');
  });
  it('shows a dash when there is no value', () => expect(fullMoney(null)).toBe('—'));
  it('keeps each number with its unit and lets "đồng" wrap, so long amounts fit narrow cards', () => {
    expect(fullMoney(1500000)).toBe('1\u00a0triệu 500\u00a0nghìn đồng');
    expect(fullMoney(25550)).toBe('25\u00a0nghìn 550\u00a0đồng');
    expect(fullMoney(0)).toBe('0\u00a0đồng');
  });
});

describe('readBack / priceK', () => {
  it('reads the typed value back', () => {
    expect(plain(readBack('1500'))).toBe('= 1 triệu 500 nghìn đồng');
    expect(readBack('')).toBe('');
    expect(readBack('abc')).toBe('');
  });
  it('shows a share price in thousand dong', () => {
    expect(priceK(25500)).toBe('25,50');
    expect(priceK(25555)).toBe('25,555');
    expect(priceK(25550.1234)).toBe('25,55');
    expect(priceK(null)).toBe('—');
  });
});
