import { describe, expect, it } from 'vitest';
import { newsContext, newsUntracked, untrackedNewsText } from './forecast.js';

describe('news line of a forecast, by news.status', () => {
  const none = { hasNews: false, sentiment24h: null, riskFlags: [] };
  it('says "no news" only when the news was really summarised', () => {
    expect(newsContext({ ...none, status: 'ok' }, 1)).toBe('Không có tin trong 72 giờ');
    expect(newsContext(none, 1)).toBe('Không có tin trong 72 giờ'); // older API without status
  });
  it('says the symbol has no news summary, never "no news"', () => {
    expect(newsContext({ ...none, status: 'unsupported' }, 1)).toBe('Chưa tổng hợp tin cho dự báo của mã này');
  });
  it('says the data of the session is not available when the news job did not deliver', () => {
    expect(newsContext({ ...none, status: 'unavailable' }, 1)).toBe('Chưa có dữ liệu tin cho phiên dự báo này');
  });
});

describe('symbols whose news is not followed', () => {
  it('is true for a database symbol reported as not followed, and for a symbol outside the database', () => {
    expect(newsUntracked({ dataFlags: { newsTracked: false } })).toBe(true);
    expect(newsUntracked({ external: true })).toBe(true);
  });
  it('is false when followed, unknown, or still loading', () => {
    for (const detail of [{ dataFlags: { newsTracked: true } }, { dataFlags: {} }, {}, null, undefined]) expect(newsUntracked(detail)).toBe(false);
  });
  it('words it as a limit of the system, not as an absence of news', () => {
    expect(untrackedNewsText('KDH')).toBe('Hệ thống chưa theo dõi tin của mã KDH.');
  });
});
