import { describe, it, expect } from 'vitest';
import { buildBundle } from './bundle.js';
import { draftSchema, writeDraft, writerMessages } from './writer.js';
import { fixtureMarket } from '../../../eval/chat-planner/fixture.js';

const bundleOf = async () => {
  const market = fixtureMarket();
  const bundle = await buildBundle({ items: [{ intent: 'price', symbol: 'FPT', known: true }, { intent: 'forecast', symbol: 'GAS', horizon: 't5', known: true }], market, board: await market.board() });
  bundle.facts.find((f) => f.id === 'price:FPT.volume').status = 'missing';
  return bundle;
};

describe('writer: Bonsai may only point at usable facts', () => {
  it('schema enum = ids of available or stale facts', async () => {
    const bundle = await bundleOf();
    const ids = draftSchema(bundle).schema.properties.blocks.items.properties.id.enum;
    expect(ids).toContain('price:FPT.close');
    expect(ids).not.toContain('price:FPT.volume');
    expect(ids.at(-1)).toBeNull();
    expect(ids.some((id) => id?.startsWith('forecast:GAS'))).toBe(false);
  });
  it('messages hold the question and market facts only', async () => {
    const bundle = await bundleOf();
    const messages = writerMessages({ question: 'Giá FPT?', bundle });
    expect(messages).toHaveLength(2);
    expect(messages[1].content).toContain('price:FPT.close | FPT | giá đóng cửa | 52.700 đ | phiên 1/10/2026');
    expect(JSON.stringify(messages)).not.toMatch(/userId|user_id|portfolio|Trade Plan|Lưu ý/);
  });
  it('broken JSON → parse; a failed call passes its reason on', async () => {
    const bundle = await bundleOf();
    const client = (outcome) => ({ complete: async () => outcome });
    expect(await writeDraft({ client: client({ ok: true, raw: '{"blocks":', waitMs: 0, inferenceMs: 5 }), question: 'x', bundle })).toMatchObject({ ok: false, reason: 'parse' });
    expect(await writeDraft({ client: client({ ok: false, reason: 'timeout', waitMs: 0, inferenceMs: 0 }), question: 'x', bundle })).toMatchObject({ ok: false, reason: 'timeout' });
    expect(await writeDraft({ client: client({ ok: true, raw: '{"blocks":[]}', waitMs: 1, inferenceMs: 5 }), question: 'x', bundle })).toMatchObject({ ok: true, draft: { blocks: [] } });
  });
});
