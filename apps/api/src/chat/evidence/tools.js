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

// market.quotes: gold (no approved provider yet) and Vietcombank exchange rates. Only what the provider confirms: type,
// buy/sell, currency, unit, the provider's own update time. No provider for a group → said so, no number.
const FX_NAMES = [['USD', /\b(usd|do la my|dola my|do my|dollar my|do la)\b/], ['EUR', /\b(eur|euro)\b/], ['JPY', /\b(jpy|yen|yen nhat)\b/],
  ['CNY', /\b(cny|nhan dan te|te trung quoc)\b/], ['GBP', /\b(gbp|bang anh)\b/], ['KRW', /\b(krw|won)\b/], ['AUD', /\b(aud|do uc|do la uc)\b/],
  ['SGD', /\b(sgd|do singapore|do la singapore)\b/], ['THB', /\b(thb|baht|bat thai)\b/], ['CAD', /\b(cad|do canada|do la canada)\b/],
  ['CHF', /\b(chf|franc thuy si)\b/], ['HKD', /\b(hkd|do hong kong)\b/], ['TWD', /\b(twd|dai te)\b/]];
const FX_DEFAULT = ['USD', 'EUR', 'JPY', 'CNY', 'GBP'];
const QUOTE_GROUP = { GOLD: 'gold', FX: 'fx', RATES: 'rates' };
export const quoteGroup = (topic) => QUOTE_GROUP[topic] ?? 'gold';

export async function quotePart(part, { quotes, adapterTimeoutMs, question = '' }) {
  const fx = part.topic === 'FX';
  const provider = fx ? quotes?.fx : quotes?.gold;
  if (!provider) return { status: 'unavailable', reasonCode: 'no_provider', line: fx ? 'Hệ thống chưa bật nguồn tỷ giá, nên mình không nêu tỷ giá.' : 'Hệ thống chưa có nguồn giá vàng được phép, nên mình không nêu giá vàng (không dùng số ước đoán).' };
  const read = await withBudget(provider(), adapterTimeoutMs);
  if (!read.ok || !read.value?.items?.length) return { status: 'unavailable', reasonCode: read.ok ? 'empty' : read.reason, line: fx ? 'Nguồn tỷ giá không trả dữ liệu lúc này.' : 'Nguồn giá vàng không trả dữ liệu lúc này.' };
  const { source, sourceLabel, fixture, items: all, note } = read.value;
  let items = all;
  if (fx) {
    const norm = normalize(question);
    const asked = FX_NAMES.filter(([, pattern]) => pattern.test(norm)).map(([code]) => code);
    items = (asked.length ? asked : FX_DEFAULT).map((code) => all.find((q) => q.type === code)).filter(Boolean);
    if (!items.length) return { status: 'missing', reasonCode: 'currency_not_quoted', line: 'Nguồn tỷ giá không niêm yết ngoại tệ bạn hỏi.' };
  }
  const facts = items.flatMap((q) => {
    const base = `${part.key}.${q.type}`;
    const fact = (field, value, unit) => ({ id: `${base}.${field}`, part: part.key, symbol: q.type, field, value, unit, kind: 'market', asOf: { observedAt: q.updatedAt },
      source: `quote:${source}/${q.type}/${q.updatedAt}`, status: value == null ? 'missing' : 'available' });
    return [fact('label', `${q.label} (${q.currency}/${q.unit})`, 'text'), fact('buy', q.buy, q.priceUnit ?? 'vnd'),
      ...(fx ? [fact('transfer', q.transfer, q.priceUnit ?? 'vnd')] : []), fact('sell', q.sell, q.priceUnit ?? 'vnd'), fact('updated', q.updatedAt, q.updatedUnit ?? 'datetime')];
  });
  // USD asked (or the default list): the SBV central rate too, as its own fact with the document it was published in.
  if (fx && quotes.central && items.some((q) => q.type === 'USD')) {
    const central = await withBudget(quotes.central(), adapterTimeoutMs);
    if (central.ok) {
      const c = central.value;
      const fact = (field, value, unit) => ({ id: `${part.key}.SBV.${field}`, part: part.key, symbol: 'USD', field, value, unit, kind: 'market', asOf: { date: c.date },
        source: `sbv:${c.document}`, status: 'available' });
      facts.push(fact('central', c.value, 'vnd'), fact('central_date', c.date, 'date'), fact('central_doc', c.document, 'text'));
    }
  }
  const notice = fixture ? 'Giá ở trên là DỮ LIỆU MẪU của môi trường thử (fixture), không phải giá thật.' : note ?? null;
  const central = facts.some((f) => f.field === 'central');
  return { status: 'served', reasonCode: null, freshness: 'current', quoteTypes: items.map((q) => q.type), central, facts, sources: [`quote:${source}`], notice,
    citations: [{ type: 'quote', label: `${sourceLabel ?? source}${fixture ? ' (dữ liệu mẫu)' : ''}`, path: null, url: read.value.url ?? null },
      ...(central ? [{ type: 'quote', label: 'Tỷ giá trung tâm – Ngân hàng Nhà nước Việt Nam (sbv.gov.vn)', path: null, url: 'https://sbv.gov.vn/t%E1%BB%B7-gi%C3%A1' }] : [])] };
}
export const goldPart = quotePart;

// State Bank of Vietnam: the central USD/VND rate published each working day (sbv.gov.vn/tỷ-giá, robots.txt allows).
export const SBV_FX_URL = 'https://sbv.gov.vn/t%E1%BB%B7-gi%C3%A1';
export function parseSbvCentral(page) {
  const table = /<table.*?<\/table>/s.exec(page)?.[0] ?? '';
  const cells = [...table.matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/gs)].map(([, c]) => c.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim());
  const after = (label) => cells[cells.findIndex((c) => c.startsWith(label)) + 1] ?? null;
  const rateText = after('1 Đô la Mỹ =');
  const value = rateText ? Number(rateText.replace(/[^\d]/g, '')) : NaN;
  const [d, m, y] = (after('Ngày ban hành') ?? '').split('/');
  const doc = after('Số văn bản');
  if (!(value > 10_000 && value < 100_000) || !y || !doc) throw new Error('sbv page: unexpected format');
  return { value, document: doc, date: `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}` };
}
export function createSbvCentral({ fetch = globalThis.fetch, now = () => Date.now(), ttlMs = 60 * 60_000, timeoutMs = 4000 } = {}) {
  let cached = null;
  return {
    async central() {
      if (!cached || now() - cached.at >= ttlMs) {
        try {
          const res = await fetch(SBV_FX_URL, { signal: AbortSignal.timeout(timeoutMs), headers: { 'user-agent': 'StockSenseVN chat (central rate, hourly)' } });
          if (!res.ok) throw new Error(`sbv page: HTTP ${res.status}`);
          cached = { at: now(), value: parseSbvCentral(await res.text()) };
        } catch (error) { if (!cached) throw error; }
      }
      return cached.value;
    },
  };
}

// Interest rates: the interbank VND rates the State Bank publishes (interbank_rates, kept by AI_Core from Finhay), from the
// market summary. Deposit, lending and policy rates have no source in the system yet: said so.
export async function ratesPart(part, { market, adapterTimeoutMs }) {
  const read = await withBudget(market.summary(), adapterTimeoutMs);
  const ib = read.ok ? read.value?.interbank : null;
  const missing = 'Lãi suất tiền gửi, cho vay của từng ngân hàng và lãi suất điều hành chưa có nguồn trong hệ thống.';
  if (!ib?.onRate) return { status: 'unavailable', reasonCode: read.ok ? 'no_rates' : read.reason, line: `Chưa đọc được lãi suất liên ngân hàng lúc này. ${missing}` };
  const fact = (field, value, unit) => ({ id: `${part.key}.${field}`, part: part.key, symbol: null, field, value, unit, kind: 'market', asOf: { session: ib.date },
    source: `interbank:${ib.date}`, status: value == null ? 'missing' : 'available' });
  return { status: 'served', reasonCode: null, freshness: 'current', facts: [fact('on_rate', ib.onRate, 'rate_pa'), fact('w1_rate', ib.w1Rate, 'rate_pa'), fact('rate_date', ib.date, 'date')],
    sources: [`interbank:${ib.date}`], line: missing,
    citations: [{ type: 'quote', label: 'Lãi suất liên ngân hàng VND do NHNN công bố (dữ liệu AI_Core/Finhay)', path: '/overview', url: null }] };
}

// SJC gold bar prices from SJC's own price service (the one its price-chart page calls). robots.txt: Allow /, content
// signals search=yes, ai-train=no. Called directly, not through vnstock (whose licence grants no right on third-party
// data). One copy kept 10 minutes. The service gives the day, not the time, of the prices.
export const SJC_GOLD_URL = 'https://sjc.com.vn/GoldPrice/Services/PriceService.ashx';
export function parseSjcGold(body) {
  const data = typeof body === 'string' ? JSON.parse(body) : body;
  const [d, m, y] = String(data?.currentDate ?? '').split('/');
  if (!data?.success || !Array.isArray(data.data) || !data.data.length || !y) throw new Error('sjc gold: unexpected format');
  const date = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  // Branches with the same buy/sell price share one line.
  const groups = new Map();
  for (const row of data.data) {
    const buy = Number(row.BuyValue); const sell = Number(row.SellValue);
    if (!(buy > 0 && sell > 0)) continue;
    const k = `${row.TypeName}|${buy}|${sell}`;
    if (!groups.has(k)) groups.set(k, { type: row.TypeName, buy, sell, branches: [] });
    groups.get(k).branches.push(String(row.BranchName ?? '').trim());
  }
  return [...groups.values()].map((g, i) => ({ type: `SJC${i + 1}`, label: `${g.type} (${g.branches.length === data.data.length ? 'mọi chi nhánh SJC' : g.branches.join(', ')})`,
    buy: g.buy, sell: g.sell, currency: 'VND', unit: 'lượng', updatedAt: date, updatedUnit: 'date' }));
}
export function createSjcGold({ fetch = globalThis.fetch, now = () => Date.now(), ttlMs = 10 * 60_000, timeoutMs = 4000 } = {}) {
  let cached = null;
  return {
    async gold() {
      if (!cached || now() - cached.at >= ttlMs) {
        try {
          const day = new Date(now()).toLocaleDateString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh' });
          const res = await fetch(SJC_GOLD_URL, { method: 'POST', signal: AbortSignal.timeout(timeoutMs),
            headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8', 'user-agent': 'StockSenseVN chat (gold price, 1 request / 10 min)' },
            body: `method=GetSJCGoldPriceByDate&toDate=${day}` });
          if (!res.ok) throw new Error(`sjc gold: HTTP ${res.status}`);
          cached = { at: now(), items: parseSjcGold(await res.text()) };
        } catch (error) { if (!cached) throw error; }
      }
      return { source: 'sjc', sourceLabel: 'Giá vàng SJC (sjc.com.vn)', url: 'https://sjc.com.vn/bieu-do-gia-vang',
        note: 'Giá vàng miếng SJC theo bảng giá của SJC, đơn vị đồng/lượng; nguồn chỉ ghi ngày, không ghi giờ cập nhật.', items: cached.items };
    },
  };
}

// Vietcombank's public exchange-rate feed. The feed says "For reference only. Only one request every 5 minutes!": the
// provider keeps one copy for 5 minutes, whatever the number of questions, and labels the rates as reference rates.
export const VCB_FX_URL = 'https://portal.vietcombank.com.vn/UserControls/TVPortal.TyGia/pXML.aspx?b=10';
const rate = (text) => (text == null || text.trim() === '-' ? null : Number(text.replace(/,/g, '')));
// "12/4/2026 1:39:57 PM" in Vietnam time → ISO.
export function vcbTime(text) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2}):(\d{2}) (AM|PM)$/.exec(String(text ?? '').trim());
  if (!m) return null;
  const hour = (Number(m[4]) % 12) + (m[7] === 'PM' ? 12 : 0);
  const pad = (n) => String(n).padStart(2, '0');
  return new Date(`${m[3]}-${pad(m[1])}-${pad(m[2])}T${pad(hour)}:${m[5]}:${m[6]}+07:00`).toISOString();
}
export function parseVcbFx(xml) {
  const updatedAt = vcbTime(/<DateTime>([^<]+)<\/DateTime>/.exec(xml)?.[1]);
  const items = [...xml.matchAll(/<Exrate\s+([^>]+)\/>/g)].map(([, attrs]) => {
    const get = (name) => new RegExp(`${name}="([^"]*)"`).exec(attrs)?.[1] ?? null;
    return { type: get('CurrencyCode'), label: `${get('CurrencyCode')} – ${(get('CurrencyName') ?? '').trim()}`, buy: rate(get('Buy')), transfer: rate(get('Transfer')),
      sell: rate(get('Sell')), currency: 'VND', unit: get('CurrencyCode'), priceUnit: 'vnd_rate', updatedAt };
  }).filter((q) => /^[A-Z]{3}$/.test(q.type ?? ''));
  if (!updatedAt || !items.length) throw new Error('vietcombank feed: unexpected format');
  return items;
}
export function createVcbFx({ fetch = globalThis.fetch, now = () => Date.now(), ttlMs = 5 * 60_000, timeoutMs = 3000 } = {}) {
  let cached = null;
  let pending = null;
  async function load() {
    const res = await fetch(VCB_FX_URL, { signal: AbortSignal.timeout(timeoutMs), headers: { 'user-agent': 'StockSenseVN chat (fx reference, 1 request / 5 min)' } });
    if (!res.ok) throw new Error(`vietcombank feed: HTTP ${res.status}`);
    const items = parseVcbFx(await res.text());
    cached = { at: now(), items };
    return cached;
  }
  return {
    async fx() {
      const fresh = cached && now() - cached.at < ttlMs;
      if (!fresh) {
        pending ??= load().finally(() => { pending = null; });
        try { await pending; } catch (error) { if (!cached) throw error; } // a failed refresh keeps serving the last copy, with its own time
      }
      return { source: 'vietcombank', sourceLabel: 'Tỷ giá Vietcombank (portal.vietcombank.com.vn)', url: 'https://www.vietcombank.com.vn/vi-VN/KHCN/Cong-cu-tien-ich/Ty-gia',
        note: 'Tỷ giá Vietcombank chỉ mang tính tham khảo (theo ghi chú của nguồn); giao dịch thực tế theo niêm yết tại ngân hàng.', items: cached.items };
    },
  };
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
