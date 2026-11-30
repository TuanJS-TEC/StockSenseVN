import { describe, it, expect } from 'vitest';
import { newsLink } from './news-links.js';

describe('newsLink: only https links to the exact approved host of the article source', () => {
  it.each([
    [{ source: 'cafef', url: 'https://cafef.vn/a.chn' }, 'https://cafef.vn/a.chn'],
    [{ source: 'vietstock', url: 'https://vietstock.vn/2026/11/a.htm' }, 'https://vietstock.vn/2026/11/a.htm'],
    [{ source: 'cafef', url: 'http://cafef.vn/a.chn' }, null],
    [{ source: 'cafef', url: 'https://m.cafef.vn/a' }, null],
    [{ source: 'cafef', url: 'https://evil.cafef.vn.example.com/a' }, null],
    [{ source: 'cafef', url: 'https://cafef.vn.example.com/a' }, null],
    [{ source: 'vietstock', url: 'https://cafef.vn/a' }, null],
    [{ source: 'hose', url: null }, null],
    [{ source: 'cafef', url: 'javascript:alert(1)' }, null],
    [{ source: 'cafef', url: 'not a url' }, null],
    [{ source: 'unknown', url: 'https://cafef.vn/a' }, null],
  ])('%o → %s', (item, expected) => {
    expect(newsLink(item)).toBe(expected);
  });
});
