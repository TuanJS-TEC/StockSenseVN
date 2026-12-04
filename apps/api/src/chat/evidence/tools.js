// Tools of the knowledge beta beyond prices and forecasts (owner brief 2026-12-04, §2): news.search, market.quotes (gold)
// and portfolio.daily_summary. Each returns a part: status, reason, backend text and facts; it never throws.
import { vnDate } from '@stocksense/core/settlement';
import { withBudget } from '../budget.js';
import { newsLink } from '../news-links.js';
import { normalize } from '../texts.js';
import { vnDay } from './bundle.js';

const NEWS_LIMIT = 5;
const DAY_MS = 86_400_000;
const time = (iso) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
const key = (item) => (item.url ? item.url.replace(/[?#].*$/, '').toLowerCase() : normalize(item.title ?? ''));

// news.search: "today" is the calendar day in Asia/Ho_Chi_Minh, by publication time. An unreachable source and "no article
// in the checked source" are told apart; titles and passages are shown as data, with links only to approved hosts.
export async function newsPart(part, { market, now, question, adapterTimeoutMs }) {
  const today = vnDate(now);
  const wantsToday = /\b(hom nay|trong ngay|sang nay|chieu nay)\b/.test(normalize(question));
  const range = wantsToday ? { from: today, to: today } : { from: vnDate(now - 7 * DAY_MS), to: today };
  const read = await withBudget(market.nlpNews(part.symbol, range), adapterTimeoutMs);
  if (!read.ok) return { status: 'unavailable', reasonCode: read.reason, line: `Nguồn tin của hệ thống không truy cập được lúc này, nên mình chưa kiểm được tin về ${part.symbol}.` };
  if (!read.value) return { status: 'missing', reasonCode: 'not_tracked', line: `${part.symbol} không nằm trong danh sách mã có tin của hệ thống.` };
  const seen = new Set();
  const items = read.value.items.filter((item) => { const k = key(item); if (seen.has(k)) return false; seen.add(k); return true; });
  const span = wantsToday ? `hôm nay (${vnDay(today)}, giờ Việt Nam)` : `từ ${vnDay(range.from)} đến ${vnDay(range.to)}`;
  if (!items.length) {
    const [times, latest] = await Promise.all([withBudget(market.nlpNewsTimes?.(part.symbol) ?? Promise.resolve(null), adapterTimeoutMs),
      withBudget(market.nlpNewsLatest?.() ?? Promise.resolve(null), adapterTimeoutMs)]);
    const last = times.ok ? times.value?.items?.[0] : null;
    const processed = latest.ok ? latest.value?.processedAt : null;
    const stalled = processed && now - Date.parse(processed) > DAY_MS;
    return { status: 'missing', reasonCode: stalled ? 'source_stale' : 'no_news', line: `Không thấy tin về ${part.symbol} ${span} trong nguồn tin đã kiểm tra (nlp_news: cafef, vietstock, HOSE).`
      + (last ? ` Tin gần nhất về ${part.symbol} trong nguồn là lúc ${time(last)}.` : '')
      + (stalled ? ` Lưu ý: nguồn tin của hệ thống xử lý bài lần cuối lúc ${time(processed)}, đã hơn 24 giờ, nên "không thấy tin" chưa phải kết luận.` : '') };
  }
  const shown = items.slice(0, NEWS_LIMIT);
  const lines = shown.map((item, i) => `${i + 1}. ${item.title} (${item.source}, ${time(item.publishedAt)})${item.passage ? ` — trích: "${String(item.passage).replace(/\s+/g, ' ').slice(0, 180)}${String(item.passage).length > 180 ? '…' : ''}"` : ''}`);
  return { status: 'served', reasonCode: null, freshness: 'current',
    line: `Tin về ${part.symbol} ${span}: ${items.length} bài sau khi bỏ trùng${items.length > NEWS_LIMIT ? `, hiện ${NEWS_LIMIT} bài mới nhất` : ''}. Tin được liệt kê theo thời điểm đăng, không kèm nhận định về ảnh hưởng tới giá.\n${lines.join('\n')}`,
    sources: shown.map((item) => `news:${item.id}`),
    citations: shown.map((item) => ({ type: 'news', label: `${item.source}: ${item.title}`, date: item.publishedAt.slice(0, 10), url: newsLink(item), path: newsLink(item) ? null : `/symbols/${part.symbol}` })) };
}

// market.quotes (gold): only what the provider confirms (type, buy/sell, currency, unit, update time). No provider → said so.
export async function goldPart(part, { quotes, adapterTimeoutMs }) {
  if (!quotes?.gold) return { status: 'unavailable', reasonCode: 'no_provider', line: 'Hệ thống chưa có nguồn giá vàng được phép, nên mình không nêu giá vàng (không dùng số ước đoán).' };
  const read = await withBudget(quotes.gold(), adapterTimeoutMs);
  if (!read.ok || !read.value?.items?.length) return { status: 'unavailable', reasonCode: read.ok ? 'empty' : read.reason, line: 'Nguồn giá vàng không trả dữ liệu lúc này.' };
  const { source, fixture, items } = read.value;
  const facts = items.flatMap((q) => {
    const base = `${part.key}.${q.type}`;
    const fact = (field, value, unit) => ({ id: `${base}.${field}`, part: part.key, symbol: q.type, field, value, unit, kind: 'market', asOf: { observedAt: q.updatedAt },
      source: `quote:${source}/${q.type}/${q.updatedAt}`, status: value == null ? 'missing' : 'available' });
    return [fact('label', `${q.label} (${q.currency}/${q.unit})`, 'text'), fact('buy', q.buy, 'vnd'), fact('sell', q.sell, 'vnd'), fact('updated', q.updatedAt, 'datetime')];
  });
  return { status: 'served', reasonCode: null, freshness: 'current', quoteTypes: items.map((q) => q.type), facts, sources: [`quote:${source}`],
    notice: fixture ? 'Giá vàng ở trên là DỮ LIỆU MẪU của môi trường thử (fixture), không phải giá thật.' : null,
    citations: [{ type: 'quote', label: `Giá vàng: ${source}${fixture ? ' (dữ liệu mẫu)' : ''}`, path: null, url: null }] };
}

// portfolio.daily_summary: the signed-in user's own portfolio through the website's calculation (snapshot). The owner of
// the data comes from the session in the caller; this function has no user parameter. No approved day P/L exists on the
// website, so that part is said to be unanswered instead of inventing a formula.
export async function portfolioPart(part, { portfolio, question, adapterTimeoutMs }) {
  if (!portfolio) return { status: 'refused', reasonCode: 'no_permission', line: 'Tài khoản này không có quyền xem Portfolio.' };
  const read = await withBudget(portfolio(), adapterTimeoutMs);
  if (!read.ok) return { status: 'unavailable', reasonCode: read.reason, line: 'Chưa đọc được danh mục của bạn lúc này.' };
  const snap = read.value;
  if (!snap.positions.length) return { status: 'missing', reasonCode: 'empty', line: 'Danh mục của bạn hiện chưa có vị thế nào đang nắm giữ.' };
  const s = snap.summary;
  const dates = snap.positions.map((p) => p.price_date).filter(Boolean).sort();
  const unpriced = snap.positions.filter((p) => p.market_price == null).map((p) => p.symbol);
  const asOf = { session: dates.at(-1) ?? null, firstSession: dates[0] ?? null };
  const fact = (field, value, unit) => ({ id: `${part.key}.${field}`, part: part.key, symbol: null, field, value, unit, kind: 'personal', asOf,
    source: 'portfolio:self/snapshot', status: value == null ? 'missing' : 'available' });
  const facts = [fact('positions', snap.positions.length, 'count'), fact('market_value', s.market_value, 'vnd'), fact('cost_basis', s.cost_basis, 'vnd'),
    fact('unrealized_pnl', s.unrealized_pnl, 'vnd_change'), fact('realized_pnl', s.realized_pnl, 'vnd_change'),
    fact('first_session', asOf.firstSession, 'date'), fact('last_session', asOf.session, 'date')];
  const daily = /\b(hom nay|trong ngay|phien nay)\b/.test(normalize(question));
  const lines = [
    ...(unpriced.length ? [`Chưa có giá của ${unpriced.join(', ')}, nên giá trị thị trường và lãi/lỗ tạm tính để trống (không coi giá thiếu là 0).`] : []),
    ...(daily ? ['Lãi/lỗ riêng trong hôm nay: website chưa có phép tính đã duyệt (cần giá đóng cửa của hai phiên và cách xử lý giao dịch trong ngày), nên mình chưa trả lời phần này; số ở trên là lãi/lỗ tạm tính tích lũy theo giá đóng cửa gần nhất.'] : []),
  ];
  return { status: 'served', reasonCode: null, freshness: 'current', facts, sources: ['portfolio:self'], line: lines.join(' ') || null, daily,
    citations: [{ type: 'portfolio', label: 'Portfolio của bạn (cùng phép tính với trang Portfolio)', path: '/portfolio' }] };
}

// Gold provider for staging only (CHAT_GOLD_SOURCE=fixture): fixed sample prices, always labelled as samples.
export const goldFixture = { gold: async () => ({ source: 'fixture-staging', fixture: true, items: [
  { type: 'SJC_BAR', label: 'Vàng miếng SJC (mẫu)', buy: 84_000_000, sell: 86_000_000, currency: 'VND', unit: 'lượng', updatedAt: '2026-12-04T02:00:00Z' },
  { type: 'RING_9999', label: 'Vàng nhẫn 9999 (mẫu)', buy: 83_000_000, sell: 84_500_000, currency: 'VND', unit: 'lượng', updatedAt: '2026-12-04T02:00:00Z' },
] }) };
