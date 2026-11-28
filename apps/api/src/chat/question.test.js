import { describe, it, expect } from 'vitest';
import { resolveSymbols, parseHorizons } from './question.js';

const known = new Set(['FPT', 'HPG', 'VCB', 'NGH']);
const r = (text, contextSymbol = null) => resolveSymbols({ text, contextSymbol, known });

describe('symbols of a question', () => {
  it('takes named symbols in order, once each, over the context', () => {
    expect(r('So sánh HPG với fpt, HPG trước', 'VCB')).toEqual({ symbols: ['HPG', 'FPT'], unknown: [], fromContext: false });
  });
  it('falls back to the context only when no symbol is named', () => {
    expect(r('Dự báo T+5?', 'FPT')).toEqual({ symbols: ['FPT'], unknown: [], fromContext: true });
    expect(r('Dự báo T+5?')).toEqual({ symbols: [], unknown: [], fromContext: false });
  });
  it('never replaces an invalid named symbol with the context', () => {
    for (const q of ['Dự báo XYZ T+5', 'dự báo mã xyz t+5']) expect(r(q, 'FPT')).toEqual({ symbols: [], unknown: ['XYZ'], fromContext: false });
    expect(r('Dự báo FPT và XYZ')).toEqual({ symbols: ['FPT'], unknown: ['XYZ'], fromContext: false });
    expect(r('Dự báo T+5', 'ZZZ')).toEqual({ symbols: [], unknown: ['ZZZ'], fromContext: true });
  });
  it('does not read part of a Vietnamese word as a ticker', () => {
    expect(r('dải giá nghĩa là gì').symbols).toEqual([]);
  });
});

describe('horizons of a question', () => {
  it.each([
    ['du bao fpt', ['t2', 't5'], []], ['t+5 cua fpt', ['t5'], []], ['fpt t+2/t+5', ['t2', 't5'], []],
    ['du bao t + 3', [], ['T+3']], ['t+2 va t+10', ['t2'], ['T+10']], ['tuan sau fpt the nao', [], ['tuần sau']],
  ])('parses horizons of "%s"', (norm, horizons, unsupported) => {
    expect(parseHorizons(norm)).toEqual({ horizons, unsupported });
  });
});

describe('review findings: parsing', () => {
  it.each([
    ['du bao fpt 10 phien toi', [], ['10 phiên']], ['du bao fpt cuoi nam', [], ['cuối năm']], ['du bao fpt trong 1 tuan', [], ['1 tuần']],
    ['du bao fpt tuan nay', [], ['tuần này']], ['du bao fpt 3 ngay toi', [], ['3 ngày']], ['du bao fpt thang 12', [], ['tháng 12']],
    ['du bao fpt 5 phien toi', ['t5'], []], ['fpt 2 phien nua', ['t2'], []],
  ])('never swaps another horizon for T+2/T+5: "%s"', (norm, horizons, unsupported) => {
    expect(parseHorizons(norm)).toEqual({ horizons, unsupported });
  });
  it.each(['du bao ma nay t+5', 'gia ma nay hom nay', 'tin tuc ma nay', 'MA 200 hiện tại?', 'du bao ma nao', 'gia ma kia'])('does not read a ticker in "%s"', (q) => {
    expect(r(q, 'FPT')).toEqual({ symbols: ['FPT'], unknown: [], fromContext: true });
  });
});
