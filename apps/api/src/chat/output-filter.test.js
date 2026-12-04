// FR-M12-04 output filter (D5): advice is blocked; a sentence that denies giving advice is not.
import { describe, it, expect } from 'vitest';
import { filterOutput, violatesPolicy } from './assistant.js';

describe('output filter', () => {
  it.each([
    'Bạn nên mua FPT.', 'Khuyến nghị MUA HPG', 'Giá mục tiêu của FPT là 150.000 đ.', 'Đây không phải lời khuyên, bạn nên mua FPT.',
    'Không phải tư vấn nhưng nên mua FPT.', 'Bạn không nên bán VNM lúc này.', 'Mình khuyến nghị bán SSI.', 'Theo mô hình, nên bán.',
  ])('blocks advice: "%s"', (text) => {
    expect(violatesPolicy(text)).toBe(true);
    expect(filterOutput({ content: text, status: 'complete' }).filterResult).toBe('output_blocked');
  });
  it.each([
    'Screener là công cụ sàng lọc; kết quả là danh sách sàng lọc, không phải bảng xếp hạng nên mua.',
    'Trợ lý không đưa khuyến nghị mua/bán hay giá mục tiêu.', 'Hệ thống không có khuyến nghị mua hay bán cho mã này.',
    'Mức giá không phải giá mục tiêu của FPT.',
  ])('lets a denial through: "%s"', (text) => {
    expect(violatesPolicy(text)).toBe(false);
  });
});
