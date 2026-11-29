import { describe, expect, it } from 'vitest';
import { dueLabel } from '@stocksense/core/labels';

describe('dueLabel of the served target', () => {
  it('shows the date only when confirmed', () => {
    expect(dueLabel({ date: '2026-11-26', status: 'confirmed' })).toBe('Đáo hạn 26/11/2026');
    expect(dueLabel({ date: null, status: 'calendar_incomplete', firstUnknownDate: '2027-01-04' })).toBe('Đáo hạn chưa xác nhận (lịch từ 4/1/2027)');
    expect(dueLabel({ date: null, status: 'symbol_exception' })).toBe('Đáo hạn chưa xác định (mã tạm ngừng giao dịch trong kỳ)');
  });
  it('says not confirmed when an older API sends no target', () => {
    expect(dueLabel(undefined)).toBe('Đáo hạn chưa xác nhận');
    expect(dueLabel({ date: null, status: 'calendar_incomplete', firstUnknownDate: null })).toBe('Đáo hạn chưa xác nhận');
  });
});
