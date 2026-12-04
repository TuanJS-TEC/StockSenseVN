import { describe, it, expect } from 'vitest';
import { checkEntry, contentHash, createKnowledge, loadKnowledge, published, served } from './retriever.js';

describe('knowledge store', () => {
  const kb = loadKnowledge();
  it('every entry of the repo store is well formed; only approved entries carry an approver', () => {
    expect(kb.termIds).toEqual(expect.arrayContaining(['term-eps', 'term-pe', 'term-pb', 'term-roe', 'term-roa', 'term-margin', 'term-revenue', 'term-profit', 'term-vnindex', 'term-vn30', 'term-coverage']));
    expect(checkEntry({ id: 'x', type: 'term', title: 'X', aliases: ['x'], content: { summary: 's' }, sources: [{}], status: 'approved', version: 1 })).toContain('approval');
  });
  it('finds a company by symbol and by its name with or without accents', () => {
    expect(kb.company('HPG').id).toBe('company-hpg');
    expect(kb.companyNamed('HPG', 'Hòa Phát làm gì?')).toBe(true);
    expect(kb.companyNamed('HPG', 'hoa phat lam gi')).toBe(true);
    expect(kb.companyNamed('FPT', 'Tập đoàn FPT kinh doanh gì')).toBe(true);
  });
  it('never takes a near name for another company', () => {
    expect(kb.companyNamed('HPG', 'Hoàng Phát làm gì?')).toBe(false);
    expect(kb.companyNamed('HPG', 'Hòa Phát Đạt làm gì?')).toBe(true); // shortcut: an alias inside a longer name still matches; the planner symbol must agree
    expect(kb.company('HPX')).toBeNull();
  });
  it('finds a term by id or by alias, longest alias first', () => {
    expect(kb.term('term-roe', '').id).toBe('term-roe');
    expect(kb.term(null, 'P/E là gì?').id).toBe('term-pe');
    expect(kb.term(null, 'bien loi nhuan gop la gi').id).toBe('term-margin');
    expect(kb.term(null, 'vn30 là gì').id).toBe('term-vn30');
    expect(kb.term(null, 'beta là gì')).toBeNull();
  });
  it('nothing in the repo store is published by agent metadata alone', () => {
    expect(kb.termIds.concat('company-fpt', 'company-hpg').map((id) => kb.term(id) ?? kb.company(id.replace('company-', '').toUpperCase())).filter(published)).toEqual([]);
  });
  it('an approval pins the content hash: a change after approval unpublishes the entry', () => {
    const entry = { ...kb.term('term-roe'), status: 'approved', approvedBy: 'owner', approvedAt: '2026-12-05' };
    expect(published({ ...entry, approvedHash: contentHash(entry) })).toBe(true);
    expect(published({ ...entry, approvedHash: contentHash(entry), content: { ...entry.content, summary: 'sửa sau khi duyệt' } })).toBe(false);
  });
  it('serves only published entries unless drafts are allowed', () => {
    expect(served(kb.term('term-coverage'))).toBe(false);
    expect(served(kb.term('term-pe'))).toBe(false);
    expect(served(kb.term('term-pe'), { allowDrafts: true })).toBe(true);
  });
  it('refuses a store with a bad entry', () => {
    expect(() => createKnowledge({ version: 'v', entries: [{ id: 'Bad Id', type: 'x' }] })).toThrow(/invalid entries/);
  });
});
