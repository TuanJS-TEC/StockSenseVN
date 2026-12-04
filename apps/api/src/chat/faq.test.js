import { describe, it, expect } from 'vitest';
import { FAQ, findFaq, answerFaq } from './faq.js';
import { BAND_NOTE } from './forecast-cards.js';
import { normalize } from './assistant.js';

const idOf = (q) => { const hit = findFaq(normalize(q)); return hit?.kind === 'match' ? hit.entry.id : hit?.kind ?? null; };

describe('FAQ store: keyword search, versioned entries', () => {
  it.each([
    ['dai gia 80% nghia la gi', 'band-80'], ['Dải giá 80% nghĩa là gì?', 'band-80'], ['khoảng dự báo là gì', 'band-80'],
    ['So sánh FPT với HPG ở T+5 và giải thích khoảng dự báo', 'band-80'],
    ['muc bien dong la gi', 'volatility-level'], ['do phu thuc te cua dai la bao nhieu', 'coverage-v1'],
    ['vi sao khong du bao tang giam', 'no-direction'], ['Vì sao không dự báo tăng giảm?', 'no-direction'],
  ])('"%s" → %s', (q, id) => expect(idOf(q)).toBe(id));
  it.each(['Dự báo T+5 của FPT', 'R:R là gì?', 'Vì sao dải giá của FPT rộng?'])('does not match "%s"', (q) => {
    expect(findFaq(normalize(q))).toBeNull();
  });
  it('asks which one when two entries of different topics match equally', () => {
    const hit = findFaq(normalize('mức biến động và độ phủ là gì'));
    expect(hit.kind).toBe('choose');
    expect(hit.entries.map((entry) => entry.id).sort()).toEqual(['coverage-v1', 'volatility-level']);
  });
  it('every entry carries its metadata and who approved it: the owner on record (2026-12-04) or an unverified claim', () => {
    for (const entry of FAQ) {
      expect(Object.keys(entry).sort()).toEqual(['approvedBy', 'id', 'keywords', 'sources', 'text', 'title', 'topic', 'updatedAt', 'version']);
      expect(['owner', 'tuanhm (project owner)']).toContain(entry.approvedBy);
      expect(entry.keywords.every((k) => k === normalize(k))).toBe(true);
    }
  });
  it('states the v1 coverage measurement in full', () => {
    const text = FAQ.find((entry) => entry.id === 'coverage-v1').text;
    for (const part of ['74,3%', '78/105', '56,7%', '34/60', '12–25/11/2026', '27/11', 'rangecast-v1', 'Không dùng để mô tả rangecast-v2']) expect(text).toContain(part);
  });
  it('serves an unapproved entry only on staging, labelled', () => {
    const { entry: approved } = findFaq(normalize('khoảng dự báo là gì'));
    const entry = { ...approved, approvedBy: null };
    expect(entry.text).toContain(BAND_NOTE);
    expect(answerFaq(entry, { allowDrafts: false })).toEqual({ served: false, text: 'Hệ thống chưa có nội dung đã duyệt cho câu hỏi này.', citation: null });
    const draft = answerFaq(entry, { allowDrafts: true });
    expect(draft.text.startsWith('[Bản nháp chưa duyệt]')).toBe(true);
    expect(draft.citation).toMatchObject({ type: 'faq', ref: 'faq:band-80@1' });
    // An approval only claimed (approvedBy set, no approval on record) is served by the legacy policy, not by approved_only.
    expect(answerFaq({ ...entry, approvedBy: 'owner' }, { allowDrafts: false, policy: 'legacy' }).text).toBe(entry.text);
    expect(answerFaq({ ...entry, approvedBy: 'owner' }, { allowDrafts: false }).served).toBe(false);
  });
});
