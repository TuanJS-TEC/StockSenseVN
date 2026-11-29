import { describe, it, expect } from 'vitest';
import { findFaq, answerFaq } from './faq.js';
import { BAND_NOTE } from './forecast-cards.js';
import { normalize } from './assistant.js';

describe('band FAQ', () => {
  it.each(['Dải giá 80% nghĩa là gì?', 'So sánh FPT với HPG ở T+5 và giải thích khoảng dự báo', 'khoảng dự báo là gì'])('finds the band entry for "%s"', (q) => {
    expect(findFaq(normalize(q))?.id).toBe('band-80');
  });
  it.each(['Dự báo T+5 của FPT', 'R:R là gì?', 'Vì sao dải giá của FPT rộng?'])('does not match "%s"', (q) => {
    expect(findFaq(normalize(q))).toBeNull();
  });
  it('serves an unapproved entry only on staging, labelled', () => {
    const entry = findFaq(normalize('khoảng dự báo là gì'));
    expect(entry.approvedBy).toBeNull();
    expect(entry.text).toContain(BAND_NOTE);
    expect(answerFaq(entry, { allowDrafts: false })).toEqual({ served: false, text: 'Hệ thống chưa có nội dung đã duyệt cho câu hỏi này.', citation: null });
    const draft = answerFaq(entry, { allowDrafts: true });
    expect(draft.text.startsWith('[Bản nháp chưa duyệt]')).toBe(true);
    expect(draft.citation).toMatchObject({ type: 'faq', ref: 'faq:band-80' });
    expect(answerFaq({ ...entry, approvedBy: 'owner' }, { allowDrafts: false }).text).toBe(entry.text);
  });
});
