// EvidenceBundle for knowledge answers (docs/knowledge/README.md §Trả lời). A part is one of:
//   knowledge_definition — an entry's served text, cited as faq:<id>@<version>;
//   observed / model_output / derived — runtime numbers read through the same adapters as the web pages, each with its
//   source, as-of and unit. Numbers come only from those reads and are formatted here; no model writes or computes them.
import { divergenceText, levelPrices, liquidityText, streakText, volatilityRegime } from '@stocksense/core/labels';
import { NOT_ANALYSED } from '@stocksense/core/symbol-groups';

const dec = (digits) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: digits, minimumFractionDigits: digits });
const vnd = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const signed = (value, digits = 1) => (value == null ? '—' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${dec(digits).format(Math.abs(value))}`);
const day = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—');
const HORIZONS = { t2: 'T+2', t5: 'T+5' };
export const DRAFT_LABEL = '[Bản nháp chưa duyệt]';

export const definitionPart = (served) => ({
  kind: 'knowledge_definition', id: served.entry.id, version: served.entry.version, hash: served.hash, draft: served.draft,
  text: served.draft ? `${DRAFT_LABEL} ${served.entry.answer_short}` : served.entry.answer_short,
  citation: { type: 'faq', label: `FAQ: ${served.entry.title}${served.draft ? ' (nháp)' : ''}`, ref: `faq:${served.entry.id}@${served.entry.version}` },
});

const part = (kind, fields) => ({ kind, ...fields });
const symbolCitation = (symbol, asOf) => ({ type: 'symbol', label: `Trang ${symbol}`, date: asOf ?? undefined, path: `/symbols/${symbol}` });

// EPS, P/E and P/B of a symbol (market.symbol().valuation); line(v, quarter) → the sentence after "<name> của <mã>".
const valuation = (name, line) => ({ needs: 'symbol', field: 'valuation', read: (d, s) => {
  const v = d.valuation;
  if (!v) return null;
  if (v.sharesPending) return [gapPart(s, 'missing', 'shares_pending', `${name} của ${s}: tạm chưa hiển thị. Giá đã điều chỉnh theo quyền hoặc cổ tức, nhưng số cổ phiếu ở nguồn dữ liệu chưa cập nhật tương ứng nên con số có thể sai.`)];
  const quarter = `quý ${v.period.slice(1, 2)}/${v.period.slice(3)}`;
  const ref = `valuation:${s}@${v.asOf}`;
  return [part('observed', { symbol: s, asOf: v.asOf, unit: null, source: ref, citation: { type: 'financials', label: `Chỉ số tài chính ${s} đến ${quarter} (Finhay)`, ref },
    text: `${name} của ${s}${line(v, quarter)} (Finhay).` })];
} });
const atClose = (v) => `giá đóng cửa ${vnd.format(v.close)} đồng phiên ${day(v.asOf)}`;

// Concept → reader of the runtime data it explains. `needs` says which read: a symbol detail (market.symbol, the symbol
// page's read) or the market summary (market.summary, the overview page's read). Concepts not listed have no data route.
export const RUNTIME = {
  'relative-strength-rs': { needs: 'symbol', field: 'relativeStrength', read: (d, s) => {
    const rs = d.relativeStrength;
    if (!rs || (rs.rs20 == null && rs.rs5 == null)) return null;
    return [part('derived', { symbol: s, asOf: rs.asOf, unit: 'hạng 1–99; điểm %', source: `rs:${s}@${rs.asOf}`,
      text: `${s} tính đến phiên ${day(rs.asOf)}: RS 20 phiên = ${rs.rs20 ?? '—'}, RS 5 phiên = ${rs.rs5 ?? '—'} (hạng 1–99 trong các mã StockSense theo dõi); `
        + `lợi suất hơn/kém VN30: 20 phiên ${signed(rs.excess20, 2)} điểm %, 5 phiên ${signed(rs.excess5, 2)} điểm %.` })];
  } },
  'investor-net-flows': { needs: 'symbol', field: 'flows', read: (d, s) => {
    const rows = [['Khối ngoại', 'foreign'], ['Tự doanh', 'proprietary']].filter(([, key]) => d.flows?.[key]);
    return rows.length ? rows.map(([name, key]) => {
      const v = d.flows[key];
      const bn = (x) => (x == null ? '—' : `${signed(x / 1e9)} tỷ đồng`);
      return part('observed', { symbol: s, asOf: v.asOf, unit: 'tỷ đồng; %', source: `flows:${s}/${key}@${v.asOf}`,
        text: `${name} ${s} đến phiên ${day(v.asOf)} (Finhay): ròng 5 phiên ${bn(v.net5)}, ròng 20 phiên ${bn(v.net20)}, tỷ lệ ròng 20 phiên `
          + `${v.ratio20 == null ? '—' : `${signed(v.ratio20)}%`}, ${streakText(v.streak)}.` });
    }) : null;
  } },
  'flow-divergence': { needs: 'symbol', field: 'flows', read: (d, s) => {
    if (!d.flows?.foreign) return null;
    const note = divergenceText(d.flows);
    return [part('derived', { symbol: s, asOf: d.flows.foreign.asOf, unit: '%', source: `flows:${s}/foreign@${d.flows.foreign.asOf}`,
      text: `${s} đến phiên ${day(d.flows.foreign.asOf)}: ${note ?? 'không có phân kỳ giá – khối ngoại theo điều kiện của hệ thống'}.` })];
  } },
  eps: valuation('EPS', (v, quarter) => `: ${vnd.format(v.eps)} đồng/cổ phiếu, 4 quý gần nhất đến ${quarter}`),
  'pe-ratio': valuation('P/E', (v, quarter) => (v.pe == null ? ` không tính được vì EPS 4 quý gần nhất đến ${quarter} không dương (${vnd.format(v.eps)} đồng)`
    : `: ${dec(2).format(v.pe)} lần, tính trên ${atClose(v)} và EPS 4 quý gần nhất đến ${quarter} là ${vnd.format(v.eps)} đồng`)),
  'pb-ratio': valuation('P/B', (v, quarter) => (v.pb == null ? ': nguồn chưa có số'
    : `: ${dec(2).format(v.pb)} lần, tính trên ${atClose(v)} và vốn chủ sở hữu cuối ${quarter}`)),
  roe: { needs: 'symbol', field: 'roe', read: (d, s) => {
    if (!d.roe?.length) return null;
    const [latest, ...older] = d.roe;
    const past = older.map((y) => `${y.year}: ${dec(1).format(y.pct)}%`).join('; ');
    const ref = `roe:${s}@${latest.year}`;
    return [part('derived', { symbol: s, asOf: `${latest.year}-12-31`, unit: '%', source: ref,
      citation: { type: 'financials', label: `Báo cáo tài chính năm ${latest.year} của ${s} (Finhay)`, ref },
      text: `ROE của ${s} năm ${latest.year}: ${dec(1).format(latest.pct)}%${past && ` (${past})`}, tính từ báo cáo tài chính năm (Finhay).` })];
  } },
  'news-pulse': { needs: 'symbol', read: (d, s) => {
    const p = d.newsPulse;
    if (!p) return null;
    const shift = p.sentimentShift ? `; cảm xúc ${p.sentimentShift > 0 ? 'tích cực hơn' : 'tiêu cực hơn'} ${dec(2).format(Math.abs(p.sentimentShift))} điểm` : '';
    return [part('derived', { symbol: s, asOf: null, unit: 'bài; bài/ngày', source: `news-pulse:${s}`,
      text: `${s}, 24 giờ trước lúc hỏi: ${p.count24h} tin trực tiếp; trung bình 30 ngày ${dec(2).format(p.dailyMean30d)} tin/ngày`
        + `${p.ratio > 0 ? ` (gấp ${dec(1).format(p.ratio)} lần)` : ''}${shift}${p.spike ? '; đang ở mức "Tin đột biến"' : ''}.` })];
  } },
  'levels-20-50-80': { needs: 'symbol', read: (d, s) => forecastParts(d, s, (f, h) => {
    const prices = levelPrices(f.baseClose, f.range);
    return prices ? `mức 20% ${vnd.format(prices[0])} đ · mức 50% ${vnd.format(prices[1])} đ · mức 80% ${vnd.format(prices[2])} đ (tính trên giá đóng cửa ${vnd.format(f.baseClose)} đ)`
      : `${HORIZONS[h]} chưa có mức giá 20/50/80`;
  }) },
  'volatility-regime': { needs: 'symbol', read: (d, s) => forecastParts(d, s, (f, h) => {
    if (f.sigmaPct == null) return `${HORIZONS[h]} chưa đủ lịch sử để xếp phân vị`;
    const regime = volatilityRegime(f.sigmaPct);
    return `độ biến động dự kiến ở phân vị ${Math.round(f.sigmaPct)} so với khoảng 250 phiên của chính mã${regime ? ` → "${regime.text}"` : ' (không ở vùng nén hay giãn mạnh)'}`;
  }) },
  'price-only-symbol': { needs: 'symbol', read: (d, s) => [part('observed', { symbol: s, asOf: null, unit: null, source: `symbol:${s}`,
    text: d.analysisEnabled === false ? `${s} đang ở dạng "Chỉ giá": ${NOT_ANALYSED}.` : `${s} có mô hình dự báo T+2/T+5 (không phải mã "Chỉ giá").` })] },
  'data-status': { needs: 'symbol', read: (d, s) => {
    const f = d.dataFlags;
    if (!f) return null;
    const notes = [f.stalePrice && 'Dữ liệu cũ (giá chưa có phiên mới nhất của thị trường)', f.missingNews && 'Thiếu tin trong khoảng ngày mặc định',
      f.newsTracked === false && 'Chưa theo dõi tin'].filter(Boolean);
    return [part('observed', { symbol: s, asOf: d.priceDate ?? null, unit: null, source: `symbol:${s}`,
      text: `${s}: ${notes.length ? notes.join('; ') : 'Đầy đủ'}${d.priceDate ? ` (phiên giá mới nhất ${day(d.priceDate)})` : ''}.` })];
  } },
  'interbank-liquidity-light': { needs: 'market', field: 'interbank', read: (summary) => {
    const r = summary?.interbank;
    if (!r) return null;
    const rate = (x) => (x == null ? '—' : `${dec(2).format(x)}%/năm`);
    return [part('observed', { symbol: null, asOf: r.date, unit: '%/năm; phân vị', source: `interbank@${r.date}`,
      text: `Lãi suất liên ngân hàng qua đêm ngày ${day(r.date)}: ${rate(r.onRate)}${r.change == null ? '' : ` (${signed(r.change, 2)} điểm % so với ngày công bố trước)`}`
        + `${r.w1Rate == null ? '' : `, kỳ hạn 1 tuần ${rate(r.w1Rate)}`}. ${r.percentile == null ? liquidityText(null) : `Phân vị ${r.percentile} so với ${r.historyDays} ngày công bố trước đó: ${liquidityText(r.light, r.historyDays)}`}.` })];
  } },
};

// One model_output part per horizon of the symbol's forecast, as the forecast card reads it (same record, same date).
function forecastParts(detail, symbol, line) {
  if (detail.analysisEnabled === false) return null;
  const parts = ['t2', 't5'].filter((h) => detail.forecasts?.[h]?.range).map((h) => {
    const f = detail.forecasts[h];
    return part('model_output', { symbol, asOf: f.dataDate, unit: 'đồng', stale: Boolean(f.stale), source: `forecast:${f.batchId}/${symbol}/${h}`,
      text: `${symbol} ${HORIZONS[h]} (ngày dữ liệu ${day(f.dataDate)}${f.stale ? ', dự báo cũ' : ''}, mô hình ${f.modelVersion}): ${line(f, h)}.` });
  });
  return parts.length ? parts : null;
}

// Parts → the answer pieces the chat stores: content, citations and one item per part. A data part that could not be
// read is said to be missing or unavailable, never filled in.
export function renderEvidence(parts) {
  const items = parts.map((p) => (p.kind === 'knowledge_definition'
    ? { intent: 'knowledge', status: 'served', sources: [p.citation.ref] }
    : p.kind === 'gap' ? { intent: 'knowledge_data', symbol: p.symbol, status: p.status, reasonCode: p.reasonCode, sources: [] }
      : { intent: 'knowledge_data', symbol: p.symbol, status: 'served', freshness: p.stale ? 'stale' : 'current', sources: [p.source] }));
  const citations = [];
  for (const p of parts) {
    const citation = p.citation ? p.citation : p.kind === 'gap' ? null // a part with its own source, else the page it was read from
      : p.symbol ? symbolCitation(p.symbol, p.asOf) : { type: 'market', label: 'Tổng quan thị trường', date: p.asOf ?? undefined, path: '/overview' };
    if (citation && !citations.some((c) => (c.ref ?? c.path) === (citation.ref ?? citation.path))) citations.push(citation);
  }
  return { content: parts.map((p) => p.text).join('\n'), citations, items };
}

export const gapPart = (symbol, status, reasonCode, text) => ({ kind: 'gap', symbol, status, reasonCode, text });
