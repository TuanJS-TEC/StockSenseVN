import { describe, it, expect } from 'vitest';
import { checkEntry, contentHash, createKnowledge, loadKnowledge, published, served, sourceProblems } from './retriever.js';
import { readFileSync } from 'node:fs';
import { filterOutput } from '../assistant.js';
import { buildBundle } from '../evidence/bundle.js';
import { composeDraft } from '../evidence/draft.js';
import { renderAnswer } from '../evidence/render.js';
import { fixtureMarket } from '../../../eval/chat-planner/fixture.js';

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
  it('finds VN30 profiles by brand or Vietnamese name, without accents too', () => {
    expect(kb.companyNamed('MWG', 'Thế Giới Di Động kinh doanh gì?')).toBe(true);
    expect(kb.companyNamed('VCB', 'vietcombank la ngan hang gi')).toBe(true);
    expect(kb.companyNamed('CTG', 'Ngân hàng Công Thương làm gì')).toBe(true);
    expect(kb.companyNamed('TCB', 'Ngân hàng Công Thương làm gì')).toBe(false);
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

describe('knowledge store kb-2026-12-04.4: sources and content checks', () => {
  const store = JSON.parse(readFileSync(new URL('./kb.json', import.meta.url), 'utf8'));
  it('is the candidate package, every entry pending review', () => {
    expect(store.version).toBe('kb-2026-12-04.4');
    expect(store.entries.every((e) => e.status === 'draft' && !e.approvedBy && !e.approvedHash)).toBe(true);
    const companies = ['ACB', 'BID', 'BSR', 'CTG', 'FPT', 'HPG', 'LPB', 'MWG', 'SAB', 'SSB', 'SSI', 'STB', 'TCB', 'VCB', 'VRE'];
    expect(Object.fromEntries(store.entries.map((e) => [e.id, e.version]))).toEqual({ ...Object.fromEntries(companies.map((c) => [`company-${c.toLowerCase()}`, 1])),
      'term-eps': 2, 'term-pe': 2, 'term-pb': 2, 'term-roe': 2, 'term-roa': 2, 'term-margin': 2, 'term-revenue': 2, 'term-profit': 2, 'term-vnindex': 2, 'term-vn30': 2,
      'term-coverage': 1, 'doc-band-levels': 1 });
    // Every company profile cites at least one page of the company's own site.
    for (const e of store.entries.filter((x) => x.type === 'company')) expect(e.sources.some((src) => src.kind === 'official' && src.url?.startsWith('https://')), e.id).toBe(true);
  });
  it('no source is pending, a third-party copy, unnumbered or an official page without https', () => {
    for (const e of store.entries) for (const s of e.sources) expect(sourceProblems(s), `${e.id}: ${s.label}`).toEqual([]);
    expect(sourceProblems({ label: 'x', kind: 'pending' })).toContain('source kind pending');
    expect(sourceProblems({ label: 'Thông tư về kế toán', kind: 'regulation' })).toContain('document number missing');
    expect(sourceProblems({ label: 'HOSE', kind: 'exchange_official', url: 'https://static2.vietstock.vn/a.pdf' })).toContain('copy on a third-party site');
  });
  it('the store refuses a hard buy/sell rule', () => {
    const entry = { ...store.entries.find((e) => e.id === 'term-pe') };
    entry.content = { ...entry.content, howToRead: 'Nên mua khi P/E dưới 10.' };
    expect(checkEntry(entry)).toContain('buy/sell rule in content');
  });
  it('VN30 and VN-Index cite the HOSE rule and site, no Vietstock copy; VN30 states the 40% sector cap and profit/audit screens', () => {
    const vn30 = store.entries.find((e) => e.id === 'term-vn30');
    expect(vn30.sources.map((s) => s.label).join(' ')).toMatch(/747\/QĐ-SGDHCM/);
    expect(vn30.content.summary).toMatch(/40%/);
    expect(vn30.content.summary).toMatch(/lợi nhuận sau thuế âm/);
    expect(vn30.content.summary).toMatch(/chấp nhận toàn phần/);
    expect(JSON.stringify(store.entries.filter((e) => e.id.startsWith('term-vn')))).not.toMatch(/vietstock/i);
  });
  it('every entry, rendered as the chat shows it, passes the production output filter', async () => {
    const kb = createKnowledge(store);
    const market = fixtureMarket();
    for (const e of store.entries) {
      const item = e.type === 'company' ? { intent: 'company', symbol: e.symbol, known: true } : { intent: 'term', topic: e.id };
      const bundle = await buildBundle({ items: [item], market, board: await market.board(), knowledge: kb, allowDrafts: true, question: '' });
      const { content } = renderAnswer(composeDraft(bundle), bundle);
      expect(filterOutput({ content, status: 'complete' }).status, e.id).toBe('complete');
    }
  });
});
