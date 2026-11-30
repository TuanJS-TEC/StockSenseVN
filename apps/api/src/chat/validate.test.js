import { describe, it, expect } from 'vitest';
import { validateChatMessage } from './repository.js';

describe('chat message body', () => {
  it('accepts content with or without a page symbol', () => {
    expect(validateChatMessage({ content: '  Dự báo? ' })).toEqual({ content: 'Dự báo?', contextSymbol: null, clientMessageId: null });
    expect(validateChatMessage({ content: 'a', context: { symbol: 'FPT' } }).contextSymbol).toBe('FPT');
  });
  it.each([null, {}, { content: '  ' }, { content: 'a'.repeat(8001) }, { content: 'a', context: 'FPT' },
    { content: 'a', context: {} }, { content: 'a', context: { symbol: 'fpt' } }, { content: 'a', context: { symbol: "F'; --" } },
    { content: 'a', context: { symbol: 'FPT', userId: 'x' } }])('rejects %j', (body) => {
    expect(() => validateChatMessage(body)).toThrow(expect.objectContaining({ statusCode: 422 }));
  });
});
