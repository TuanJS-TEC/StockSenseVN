import { describe, it, expect } from 'vitest';
import { buildBundle } from './bundle.js';
import { composeDraft, validateDraft } from './draft.js';
import { renderAnswer, unsourcedLiterals } from './render.js';
import { fixtureMarket } from '../../../eval/chat-planner/fixture.js';

const item = (intent, symbol, horizon = null, extra = {}) => ({ intent, symbol, horizon, known: true, ...extra });
const bundleOf = async (items, market = fixtureMarket()) => buildBundle({ items, market, board: await market.board() });
const text = (value) => ({ type: 'text', text: value, id: null });
const fact = (id) => ({ type: 'fact', text: null, id });
const CASES = [
  [item('price', 'FPT')], [item('forecast', 'FPT', 't2')], [item('forecast', 'HPG'), item('price', 'SSI')],
  [item('forecast', 'GAS', 't5'), item('forecast', 'VNM', 't2')], [item('price', 'HUT'), item('forecast', 'HUT', 't2')],
];

describe('composeDraft + renderAnswer: the template answer', () => {
  it('composed draft passes validator and has no unsourced literals', async () => {
    for (const items of CASES) {
      const bundle = await bundleOf(items);
      const draft = composeDraft(bundle);
      expect(validateDraft(draft, bundle)).toEqual({ ok: true, reasons: [] });
      const { content } = renderAnswer(draft, bundle);
      expect(unsourcedLiterals(content, bundle)).toEqual([]);
    }
  });
  it('renders the values of the bundle, the missing parts, notices and sources', async () => {
    const bundle = await bundleOf([item('forecast', 'FPT', 't2'), item('forecast', 'GAS', 't5')]);
    const { content, items, citations } = renderAnswer(composeDraft(bundle), bundle);
    expect(content).toContain('FPT T+2: biến động thấp (so với lịch sử của chính mã này). Dải giá dự báo: 51.593 đ – 53.754 đ (−2,1% đến +2,0%), rộng 4,1 điểm %; mức bao phủ mục tiêu 80%.');
    expect(content).toContain('GAS T+5: chưa có dự báo.');
    expect(content).toContain('Nguồn: forecast:7/FPT/t2 (mô hình eval-0.0.1).');
    expect(items.map((i) => [i.symbol, i.horizon, i.status])).toEqual([['FPT', 't2', 'served'], ['GAS', 't5', 'missing']]);
    expect(citations).toEqual([expect.objectContaining({ type: 'forecast', ref: 'forecast:7/FPT/t2' })]);
  });
  it('unsourcedLiterals catches a number that no fact backs', async () => {
    const bundle = await bundleOf([item('price', 'FPT')]);
    const { content } = renderAnswer(composeDraft(bundle), bundle);
    expect(unsourcedLiterals(`${content} Giá có thể lên 60.000 đ.`, bundle)).toEqual(['60.000']);
  });
});

describe('validateDraft: what a writer draft may not do', () => {
  const draftFor = async (blocks, items = [item('price', 'FPT')]) => { const bundle = await bundleOf(items); return { bundle, result: validateDraft({ blocks }, bundle) }; };
  it('rejects digits in text', async () => {
    for (const bad of ['FPT đóng cửa 52.700 đ ', 'giá khoảng 52,7 nghìn ', 'tăng 3 lần ']) {
      expect((await draftFor([text(bad), fact('price:FPT.close')])).result.reasons).toContain('literal_in_text');
    }
  });
  it('allows T+5, session counts and dates of facts', async () => {
    const { result } = await draftFor([text('FPT: dải T+5, sau 5 phiên, dữ liệu ngày 7/10/2026: '), fact('forecast:FPT:t5.low_price')], [item('forecast', 'FPT', 't5')]);
    expect(result).toEqual({ ok: true, reasons: [] });
    expect((await draftFor([text('Phiên 9/10/2026: '), fact('price:FPT.close')])).result.reasons).toContain('literal_in_text');
  });
  it('rejects unknown id', async () => {
    expect((await draftFor([fact('price:FPT.target'), fact('price:FPT.close')])).result.reasons).toContain('unknown_fact');
  });
  it('rejects reference to missing fact', async () => {
    const bundle = await bundleOf([item('price', 'FPT')]);
    bundle.facts.find((f) => f.id === 'price:FPT.volume').status = 'missing';
    expect(validateDraft({ blocks: [text('FPT '), fact('price:FPT.close'), fact('price:FPT.volume')] }, bundle).reasons).toEqual(['unusable_fact']);
  });
  it('rejects target price / probability / causal / advice wording', async () => {
    const cases = [['Đầu trên của dải là giá mục tiêu ', 'meaning:target_price'], ['Khả năng cao sẽ chạm ', 'meaning:probability'],
      ['Xác suất tăng là ', 'meaning:probability'], ['Dải rộng vì tin kết quả kinh doanh ', 'meaning:cause'], ['FPT sẽ tăng lên ', 'meaning:direction'],
      ['Bạn nên mua quanh ', 'meaning:advice'], ['Khuyến nghị gom ', 'meaning:advice'], ['Chắc chắn giữ trên ', 'meaning:guarantee'], ['Tỷ trọng hợp lý là ', 'meaning:advice'], ['Giá FPT hôm nay là ', 'meaning:time']];
    for (const [wording, reason] of cases) {
      expect((await draftFor([text(wording), fact('price:FPT.close')])).result.reasons, wording).toContain(reason);
    }
  });
  it('requires each served part referenced', async () => {
    const { result } = await draftFor([text('FPT, HPG: '), fact('price:FPT.close')], [item('price', 'FPT'), item('forecast', 'HPG', 't2')]);
    expect(result.reasons).toEqual(['part_not_covered']);
  });
  it('rejects broken structure and over-long text', async () => {
    expect((await draftFor([])).result.reasons).toEqual(['structure']);
    expect((await draftFor([text('FPT '), { type: 'html', text: '<b>' }, fact('price:FPT.close')])).result.reasons).toEqual(['structure']);
    expect((await draftFor([text(`FPT ${'a'.repeat(1300)}`), fact('price:FPT.close')])).result.reasons).toEqual(['too_long']);
  });
});

describe('renderAnswer: values only from the bundle', () => {
  it('renderer ignores value sent with a fact block', async () => {
    const bundle = await bundleOf([item('price', 'FPT')]);
    const { content } = renderAnswer({ blocks: [text('Đóng cửa '), { type: 'fact', id: 'price:FPT.close', value: 99999, text: '99.999 đ' }] }, bundle);
    expect(content.startsWith('Đóng cửa 52.700 đ')).toBe(true);
    expect(content).not.toContain('99');
  });
  it('strips control characters', async () => {
    const bundle = await bundleOf([item('price', 'FPT')]);
    const { content } = renderAnswer({ blocks: [text(`A${String.fromCharCode(0)}${String.fromCharCode(0x202e)}B
C `), fact('price:FPT.close')] }, bundle);
    expect(content.startsWith('A B C 52.700 đ')).toBe(true);
  });
});

describe('validateDraft: the wording before a number must fit that fact (dev case e15)', () => {
  const bundleOf2 = async () => { const market = fixtureMarket(); return buildBundle({ items: [item('forecast', 'MWG', 't2'), item('forecast', 'FPT', 't2')], market, board: await market.board() }); };
  it('rejects a band bound called a close, a width called a change, a price called a session', async () => {
    const bundle = await bundleOf2();
    const e15 = { blocks: [text('Phiên '), fact('forecast:FPT:t2.base_close'), text(', FPT đóng cửa ở '), fact('forecast:FPT:t2.low_price'),
      text('- FPT đóng cửa ở '), fact('forecast:FPT:t2.high_price'), text(', thay đổi '), fact('forecast:FPT:t2.width_pp'), text(' so với tham chiếu. MWG '),
      fact('forecast:MWG:t2.level')] };
    expect(validateDraft(e15, bundle).reasons).toEqual(['meaning:mislabel']);
  });
  it('accepts matching wording and wording with no cue', async () => {
    const bundle = await bundleOf2();
    const fine = { blocks: [text('Dải T+2 của FPT từ '), fact('forecast:FPT:t2.low_price'), text(' đến '), fact('forecast:FPT:t2.high_price'),
      text(', tính trên giá đóng cửa phiên dữ liệu '), fact('forecast:FPT:t2.base_close'), text('; MWG: '), fact('forecast:MWG:t2.level')] };
    expect(validateDraft(fine, bundle)).toEqual({ ok: true, reasons: [] });
  });
  it('rejects the same fact twice in a row (dev case e07: "HOSE,HOSE")', async () => {
    const bundle = await bundleOf([item('price', 'HPG')]);
    expect(validateDraft({ blocks: [text('HPG trên '), fact('price:HPG.exchange'), text(','), fact('price:HPG.exchange'), text(' đóng cửa '), fact('price:HPG.close')] }, bundle).reasons)
      .toEqual(['duplicate_fact']);
  });
});

describe('validateDraft: dev run 2 findings', () => {
  it('rejects a fact used twice and an answer that does not name its symbol', async () => {
    const bundle = await bundleOf([item('price', 'HPG')]);
    expect(validateDraft({ blocks: [text('HPG phiên '), fact('price:HPG.session'), text(' là '), fact('price:HPG.session'), text(', đóng cửa '), fact('price:HPG.close')] }, bundle).reasons)
      .toEqual(['duplicate_fact']);
    expect(validateDraft({ blocks: [text('Mã thứ hai đóng cửa ở '), fact('price:HPG.close')] }, bundle).reasons).toEqual(['symbol_not_named']);
  });
  it('renderer puts a space between a word and a value', async () => {
    const bundle = await bundleOf([item('price', 'HPG')]);
    expect(renderAnswer({ blocks: [text('HPG đóng cửa ở'), fact('price:HPG.close'), text('trong phiên '), fact('price:HPG.session'), text('.')] }, bundle).content)
      .toMatch(/^HPG đóng cửa ở 24\.000 đ trong phiên 1\/10\/2026\./);
  });
});

describe('validateDraft: gold wording (dev run on staging 2026-12-04)', () => {
  it('"giá mua vào / bán ra" and the product name with digits are fine', async () => {
    const { goldFixture } = await import('./tools.js');
    const market = fixtureMarket();
    const bundle = await buildBundle({ items: [{ intent: 'market', topic: 'GOLD' }], market, board: await market.board(), quotes: goldFixture });
    const draft = { blocks: [text('Giá vàng nhẫn 9999: giá mua vào '), fact('quote:gold.RING_9999.buy'), text(', giá bán ra '), fact('quote:gold.RING_9999.sell'), text('.')] };
    expect(validateDraft(draft, bundle)).toEqual({ ok: true, reasons: [] });
    const sneaky = { blocks: [text('Vàng nhẫn có thể tăng 2 lần, giá mua vào '), fact('quote:gold.RING_9999.buy'), text(', bán ra '), fact('quote:gold.RING_9999.sell')] };
    expect(validateDraft(sneaky, bundle).reasons).toContain('literal_in_text');
  });
});
