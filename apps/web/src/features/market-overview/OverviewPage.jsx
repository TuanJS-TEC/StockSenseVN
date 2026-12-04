import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api/index.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { hasCapability } from '@stocksense/core/access';
import { forecastStateNote } from '@stocksense/core/disclaimer';
import { getVolatilityLabel, liquidityText } from '@stocksense/core/labels';
import { priceTone } from '@stocksense/core/price-board';
import { NOT_ANALYSED, SYMBOL_GROUPS, inGroup, openSymbol, pickSymbol } from '../../app/symbolAccess.js';
import { useSymbolFocus } from '../../app/symbolFocus.js';
import { UI_FOCUS } from '../../app/uiTheme.js';
import { Disclaimer, Icon } from '../../app/icons.jsx';
import { MiniLab, rangeText } from '../../components/forecast.jsx';
import { liveBoard, useLiveBoard } from '../price-board/liveBoardStore.js';
import { groupItems } from '../price-board/boardRows.js';

const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const money = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const LIQUIDITY_OPTIONS = [['', 'Mọi thanh khoản'], ['10000000000', 'GTGD ≥ 10 tỷ'], ['50000000000', 'GTGD ≥ 50 tỷ'], ['100000000000', 'GTGD ≥ 100 tỷ']];
const SORTS = { symbol: (item) => item.symbol, closePrice: (item) => item.closePrice, changePercent: (item) => item.changePercent, averageTurnover20d: (item) => item.averageTurnover20d };
const LEVEL_TEXT = { low: 'Thấp', normal: 'Bình thường', high: 'Cao' };
const LEVELS = ['low', 'normal', 'high'];
// Live board index codes → the codes the overview uses (as in /market/summary).
const LIVE_INDEX = { VNINDEX: 'VNINDEX', VN30: 'VN30', HNXIndex: 'HNX', HNXUpcomIndex: 'UPCOM' };
const EXCHANGE_INDICES = ['VNINDEX', 'HNXIndex', 'HNXUpcomIndex'];
const clock = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

function formatChange(value) {
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(2).replace('.', ',')}%`;
}
const formatDay = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('vi-VN') : '—');
const changeClass = (value) => (value > 0 ? 'c-up' : value < 0 ? 'c-down' : 'c-hold');
const plural = (count, word) => `${count} ${word}`;

// The overview follows the price board: indices, breadth and each symbol's price / % come from the live board (the
// session in progress, or the last one before the open) as soon as it has loaded; the daily summary is the fallback.
function liveMarket(data, board) {
  const daily = { indices: data.summary.indices, breadth: data.summary.breadth, items: data.symbols.items, live: null };
  if (!board?.rows.size) return daily;
  let date = '';
  const tones = { up: 0, ref: 0, down: 0 };
  for (const row of board.rows.values()) {
    if (row.date > date) date = row.date;
    const tone = row.price ? priceTone(row.price, row) : 'none';
    if (tone === 'up' || tone === 'ceiling') tones.up += 1; else if (tone === 'down' || tone === 'floor') tones.down += 1; else if (tone === 'ref') tones.ref += 1;
  }
  const items = data.symbols.items.map((item) => {
    const row = board.rows.get(item.symbol);
    if (!row?.price && !row?.reference) return item;
    return { ...item, closePrice: row.price || row.reference, changePercent: row.price ? row.changePercent ?? 0 : 0 };
  });
  const cards = board.indices.filter((card) => card.value).map((card) => ({ code: LIVE_INDEX[card.code] ?? card.code, label: card.label,
    value: card.value, changePoints: card.change ?? 0, changePercent: card.changePercent ?? 0, source: 'live' }));
  const indices = [...cards, ...data.summary.indices.filter((item) => !cards.some((card) => card.code === item.code))];
  // Breadth over the three exchanges as SSI counts it (same numbers as the board's index cards); without index cards,
  // counted from the rows that have traded.
  const exchanges = board.indices.filter((card) => EXCHANGE_INDICES.includes(card.code) && card.advances != null);
  const sum = (key) => exchanges.reduce((total, card) => total + (card[key] ?? 0), 0);
  const breadth = exchanges.length ? { advances: sum('advances'), nochanges: sum('nochanges'), declines: sum('declines'), scope: 'market' }
    : tones.up + tones.ref + tones.down ? { advances: tones.up, nochanges: tones.ref, declines: tones.down, scope: 'market' } : data.summary.breadth;
  return { indices, breadth, items, live: { date: date || null, updatedAt: board.updatedAt } };
}

const liveStamp = (live) => (live?.updatedAt ? `trực tiếp · ${clock.format(new Date(live.updatedAt))}` : 'bảng giá');

// Share of forecast levels for one horizon: a donut ring with a 2px surface gap between segments.
function LevelDonut({ horizon, counts, total }) {
  const r = 26; const width = 10; const length = 2 * Math.PI * r;
  const gap = Object.values(counts).filter(Boolean).length > 1 ? 2 : 0;
  const name = (level) => (level === 'none' ? 'Chưa có dự báo' : getVolatilityLabel(level).text);
  let start = 0;
  const parts = [...LEVELS, 'none'].filter((level) => counts[level]).map((level) => {
    const span = (counts[level] / total) * length;
    const part = { level, dash: Math.max(0, span - gap), offset: -start, count: counts[level] };
    start += span;
    return part;
  });
  const label = horizon.toUpperCase().replace('T', 'T+');
  return <figure className="lv-donut" aria-label={`Dự báo ${label}: ${parts.map((part) => `${name(part.level)} ${part.count}`).join(', ')}`}>
    <svg viewBox="0 0 64 64" width="96" height="96">
      <circle cx="32" cy="32" r={r} fill="none" className="lv-track" strokeWidth={width} />
      {parts.map((part) => <circle key={part.level} cx="32" cy="32" r={r} fill="none" className={`lv-seg lv-${part.level}`} strokeWidth={width}
        strokeDasharray={`${part.dash} ${length - part.dash}`} strokeDashoffset={part.offset} transform="rotate(-90 32 32)">
        <title>{`${label} · ${name(part.level)}: ${part.count}/${total} mã (${Math.round((part.count / total) * 100)}%)`}</title></circle>)}
      <text x="32" y="36" textAnchor="middle" className="lv-center">{label}</text>
    </svg>
  </figure>;
}

function LevelShare({ items }) {
  const analysed = items.filter((item) => item.analysisEnabled !== false);
  if (!analysed.length) return <div className="small muted">Chưa có mã được phân tích</div>;
  const tally = (horizon) => analysed.reduce((acc, item) => {
    const level = item.forecasts?.[horizon]?.riskLevel;
    const key = LEVELS.includes(level) ? level : 'none';
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});
  const t2 = tally('t2'); const t5 = tally('t5');
  const rows = [...LEVELS, ...(t2.none || t5.none ? ['none'] : [])];
  return <div className="lv-share">
    <LevelDonut horizon="t2" counts={t2} total={analysed.length} />
    <LevelDonut horizon="t5" counts={t5} total={analysed.length} />
    <table className="lv-legend num"><thead><tr><th><span className="sr-only">Mức</span></th><th>T+2</th><th>T+5</th></tr></thead>
      <tbody>{rows.map((level) => <tr key={level}><th><i className={`lv-sw lv-${level}`} />{level === 'none' ? 'Chưa có' : LEVEL_TEXT[level]}</th><td>{t2[level] ?? 0}</td><td>{t5[level] ?? 0}</td></tr>)}</tbody>
    </table>
  </div>;
}

// SBV overnight interbank rate against its own last year (Finhay via AI_Core): a light, not advice.
const LIGHT_CLASS = { easy: 'bg-up', normal: 'bg-hold', tight: 'bg-down' };
const rate = (value) => (value == null ? '—' : `${String(value).replace('.', ',')}%`);
function Liquidity({ rate: r }) {
  return <div><div className="k">Thanh khoản liên ngân hàng</div>
    <div className="v num" style={{ fontSize: 16 }}>{r.light && <i className={`dot ${LIGHT_CLASS[r.light]}`} style={{ display: 'inline-block', boxShadow: 'none' }} aria-hidden="true" />} Qua đêm {rate(r.onRate)}
      {r.change != null && <span className="small muted"> ({r.change > 0 ? '+' : ''}{String(r.change).replace('.', ',')} điểm %)</span>}</div>
    <div className="small">{liquidityText(r.light, r.historyDays)}{r.w1Rate != null && ` · 1 tuần ${rate(r.w1Rate)}`}</div>
    <div className="small muted">Nguồn: NHNN qua Finhay, ngày {formatDay(r.date)}{r.percentile != null && `; phân vị ${r.percentile} so với ${r.historyDays} ngày công bố trước đó`}.</div></div>;
}

// Focus layout: a bulletin-style headline and summary written from the indices, breadth, movers and T+5 levels.
function Brief({ status, market }) {
  const { breadth, items, live } = market;
  const vnindex = market.indices.find((item) => item.code === 'VNINDEX');
  const scope = breadth.scope === 'tracked' ? `${breadth.total} mã theo dõi` : 'toàn thị trường';
  const verb = (value) => (value > 0 ? 'tăng' : value < 0 ? 'giảm' : 'đứng giá');
  const headline = !vnindex ? 'Thị trường hôm nay'
    : vnindex.changePercent ? `VN-Index ${verb(vnindex.changePercent)} ${formatChange(Math.abs(vnindex.changePercent)).slice(1)}, ${vnindex.changePercent > 0 ? 'lên' : 'xuống'} ${number.format(vnindex.value)} điểm`
      : `VN-Index đứng giá ở ${number.format(vnindex.value)} điểm`;
  const movers = [...items].filter((item) => item.changePercent != null).sort((a, b) => b.changePercent - a.changePercent);
  const top = movers.slice(0, 2).filter((item) => item.changePercent > 0);
  const bottom = movers.slice(-2).reverse().filter((item) => item.changePercent < 0);
  const levels = items.reduce((acc, item) => { const level = item.forecasts?.t5?.riskLevel; if (level) acc[level] = (acc[level] ?? 0) + 1; return acc; }, {});
  const lead = breadth.advances > breadth.declines ? 'Bên tăng chiếm ưu thế' : breadth.advances < breadth.declines ? 'Bên giảm chiếm ưu thế' : 'Hai bên cân bằng';
  return <div className="fx-brief">
    <span className="kicker">Bản tin thị trường · {formatDay(live?.date ?? vnindex?.date ?? status.latestPriceDate ?? status.dataDate)}{live?.updatedAt ? ` · cập nhật ${clock.format(new Date(live.updatedAt))}` : ''}</span>
    <h2>{headline}</h2>
    <p>{lead} trong {scope}: {plural(breadth.advances, 'mã tăng')}, {plural(breadth.nochanges, 'đứng giá')}, {plural(breadth.declines, 'mã giảm')}.
      {top.length > 0 && <> Tăng mạnh: {top.map((item) => `${item.symbol} (${formatChange(item.changePercent)})`).join(', ')}.</>}
      {bottom.length > 0 && <> Giảm mạnh: {bottom.map((item) => `${item.symbol} (${formatChange(item.changePercent)})`).join(', ')}.</>}
      {(levels.low || levels.normal || levels.high) ? <> Dự báo T+5: {levels.high ?? 0} mã biến động cao, {levels.normal ?? 0} bình thường, {levels.low ?? 0} thấp; dự báo chỉ nói về biên độ, không nói giá lên hay xuống.</> : null}</p>
  </div>;
}

export function OverviewPage() {
  const { user } = useAuth();
  const canReadSymbols = hasCapability(user.role, 'symbols.read');
  const canWatch = hasCapability(user.role, 'watchlist.manage.self');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [group, setGroup] = useState('all');
  const [industry, setIndustry] = useState('');
  const [trend, setTrend] = useState('');
  const [minTurnover, setMinTurnover] = useState('');
  const [sort, setSort] = useState({ key: 'averageTurnover20d', direction: 'desc' });
  const [watchlist, setWatchlist] = useState(new Set());
  const [watchError, setWatchError] = useState('');
  const { selected } = useSymbolFocus();
  const { board } = useLiveBoard();

  useEffect(() => {
    let active = true;
    const symbolRequest = canReadSymbols ? api.market.symbols() : Promise.resolve({ items: [], total: 0 });
    Promise.all([api.market.status(), api.market.summary(), symbolRequest])
      .then(([status, summary, symbols]) => { if (active) setData({ status, summary, symbols }); })
      .catch((requestError) => { if (active) setError(requestError.message || 'Không tải được tổng quan.'); })
      .finally(() => { if (active) setLoading(false); });
    if (canWatch) api.watchlist.list().then((result) => { if (active) setWatchlist(new Set(result.items.map((item) => item.symbol))); }).catch(() => {});
    return () => { active = false; };
  }, [user.role, canReadSymbols, canWatch]);

  // Live prices for the whole page, as on the price board (which then also opens instantly).
  useEffect(() => (canReadSymbols ? liveBoard.retain() : undefined), [canReadSymbols]);
  const market = useMemo(() => (data ? liveMarket(data, canReadSymbols ? board : null) : null), [data, board, canReadSymbols]);

  // FR-M5-01: add/remove a symbol from the watchlist straight from the overview.
  async function toggleWatch(event, symbol) {
    event.stopPropagation();
    setWatchError('');
    try {
      if (watchlist.has(symbol)) await api.watchlist.remove(symbol); else await api.watchlist.add(symbol);
      setWatchlist((current) => { const next = new Set(current); if (next.has(symbol)) next.delete(symbol); else next.add(symbol); return next; });
      window.dispatchEvent(new Event('stocksense:watchlist-changed'));
    } catch (requestError) { setWatchError(requestError.message || 'Không cập nhật được watchlist.'); }
  }
  function sortBy(key) {
    setSort((current) => ({ key, direction: current.key === key && current.direction === 'desc' ? 'asc' : 'desc' }));
  }

  // A group tab lists all of its listed stocks (from the live board); headline and level counts stay on tracked ones.
  const pool = useMemo(() => (market ? groupItems(market.items, canReadSymbols ? board : null, group) : []), [market, board, canReadSymbols, group]);

  const rows = useMemo(() => {
    const filtered = pool.filter((item) => (!industry || item.industry === industry)
      && (!trend || item.forecasts?.t5?.riskLevel === trend)
      && (!minTurnover || item.averageTurnover20d >= Number(minTurnover)));
    const value = SORTS[sort.key];
    const factor = sort.direction === 'asc' ? 1 : -1;
    return filtered.sort((a, b) => factor * (sort.key === 'symbol' ? value(a).localeCompare(value(b)) : value(a) - value(b)));
  }, [pool, industry, trend, minTurnover, sort]);
  const industries = useMemo(() => [...new Set((data?.symbols.items ?? []).map((item) => item.industry).filter(Boolean))].sort(), [data]);

  if (loading) return <main className="content"><div className="card muted">Đang tải dữ liệu tổng quan…</div></main>;
  if (error) return <main className="content"><div className="note bad" role="alert">{error}</div></main>;
  if (!data) return null;

  const { items, breadth } = market;
  const index = (code) => market.indices.find((item) => item.code === code);
  const groups = SYMBOL_GROUPS.filter(([value]) => items.some((item) => inGroup(item, value)));
  const analysed = items.filter((item) => item.analysisEnabled !== false).length;

  return <main className="content">
    <div className="pagehead"><div><h1>Tổng quan thị trường</h1><p>{canReadSymbols ? `${items.length} mã theo dõi; dự báo mức biến động và dải giá T+2, T+5 cho ${analysed} mã, tính lại mỗi ngày sau phiên.` : 'Dự báo mức biến động và dải giá T+2, T+5, tính lại mỗi ngày sau phiên.'}</p></div>
      {forecastStateNote(data.status.state) && <span className="chip info">{forecastStateNote(data.status.state)}</span>}</div>
    <section className="strip">
      {['VNINDEX', 'HNX'].map((code) => { const item = index(code); return <div key={code}><div className="k">{item?.label ?? code}</div><div className="v num">{item ? number.format(item.value) : '—'}</div>
        {item && <div className={`small num ${changeClass(item.changePoints)}`}><Icon name={item.changePoints >= 0 ? 'index-up' : 'index-down'} /> {item.changePoints > 0 ? '+' : ''}{number.format(item.changePoints)} ({formatChange(item.changePercent)})</div>}
          {item && <div className="small muted">{item.source === 'live' ? `SSI · ${liveStamp(market.live)}` : item.source === 'ssi' ? `SSI · ${formatDay(item.date)}` : 'Dữ liệu mẫu'}</div>}</div>; })}
      <div><div className="k">Độ rộng {breadth.scope === 'tracked' ? `(${breadth.total} mã theo dõi)` : 'thị trường'}</div><div className="v num" style={{ fontSize: 16 }}><span className="c-up">{breadth.advances}</span> · <span className="c-hold">{breadth.nochanges}</span> · <span className="c-down">{breadth.declines}</span></div>
        <div className="breadth"><i className="bg-up" style={{ flex: breadth.advances }} /><i className="bg-hold" style={{ flex: breadth.nochanges }} /><i className="bg-down" style={{ flex: breadth.declines }} /></div>
        {market.live && <div className="small muted">tăng · đứng · giảm, {liveStamp(market.live)}</div>}</div>
      {data.summary.interbank && <Liquidity rate={data.summary.interbank} />}
    </section>
    <section className="card lv-cell"><div className="card-h"><h2>Mức biến động dự báo</h2><span className="small muted">T+2 / T+5 · {analysed || '—'} mã</span></div>
      {canReadSymbols ? <LevelShare items={items} /> : <div className="small muted">Không áp dụng cho vai trò này</div>}
    </section>
    {UI_FOCUS && canReadSymbols && <Brief status={data.status} market={market} />}

    {canReadSymbols ? <section className="card">
      <div className="card-h"><h2>Danh sách mã</h2>
        <div className="actions">
          <div className="seg" role="group" aria-label="Nhóm mã">{groups.map(([value, label]) => <button key={value} type="button" className={group === value ? 'on' : ''} onClick={() => setGroup(value)}>{label}</button>)}</div>
          <div className="field" style={{ flexDirection: 'row' }}><select aria-label="Lọc theo ngành" value={industry} onChange={(event) => setIndustry(event.target.value)}><option value="">Mọi ngành</option>{industries.map((item) => <option key={item}>{item}</option>)}</select></div>
          <div className="field" style={{ flexDirection: 'row' }}><select aria-label="Mức biến động T+5" value={trend} onChange={(event) => setTrend(event.target.value)}><option value="">Mọi mức biến động T+5</option>{Object.entries(LEVEL_TEXT).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></div>
          <div className="field" style={{ flexDirection: 'row' }}><select aria-label="Lọc theo thanh khoản" value={minTurnover} onChange={(event) => setMinTurnover(event.target.value)}>{LIQUIDITY_OPTIONS.map(([value, text]) => <option key={text} value={value}>{text}</option>)}</select></div>
        </div></div>
      {watchError && <div className="note bad" role="alert">{watchError}</div>}
      <div className="tw"><table>
        <thead><tr>
          {canWatch && <th aria-label="Watchlist" />}
          <SortHeader label="Mã" sortKey="symbol" sort={sort} onSort={sortBy} />
          <th className="hide-sm">Sàn · Ngành</th>
          <SortHeader label="Giá" sortKey="closePrice" sort={sort} onSort={sortBy} align="r" />
          <SortHeader label="%" sortKey="changePercent" sort={sort} onSort={sortBy} align="r" />
          <SortHeader label="GTGD TB20 (tỷ)" sortKey="averageTurnover20d" sort={sort} onSort={sortBy} align="r hide-sm" />
          <th>Biến động T+2</th><th>Biến động T+5</th><th className="hide-sm">Dải giá T+5</th>
        </tr></thead>
        <tbody>{rows.map((item) => <tr key={item.symbol} className={`click symbol-row${UI_FOCUS && selected === item.symbol ? ' sel' : ''}`} tabIndex={0} onClick={() => pickSymbol(item.symbol, item.analysisEnabled)}
          onDoubleClick={UI_FOCUS ? () => openSymbol(item.symbol, item.analysisEnabled) : undefined} onKeyDown={(event) => { if (event.key === 'Enter') openSymbol(item.symbol, item.analysisEnabled); }}>
          {canWatch && <td>{item.tracked !== false && <button type="button" className={`watch-star ${watchlist.has(item.symbol) ? 'on' : ''}`} onClick={(event) => toggleWatch(event, item.symbol)} aria-pressed={watchlist.has(item.symbol)} aria-label={watchlist.has(item.symbol) ? `Bỏ ${item.symbol} khỏi watchlist` : `Thêm ${item.symbol} vào watchlist`}><Icon name="star" filled={watchlist.has(item.symbol)} /></button>}</td>}
          <td><span className="sym">{item.symbol}<small className="hide-sm">{item.name}</small></span></td>
          <td className="hide-sm muted">{item.exchange}{item.industry ? ` · ${item.industry}` : ''}</td>
          <td className="r num">{money.format(item.closePrice)}</td>
          <td className={`r num ${changeClass(item.changePercent)}`}>{formatChange(item.changePercent)}</td>
          <td className="r num hide-sm">{item.averageTurnover20d ? number.format(item.averageTurnover20d / 1e9) : '—'}</td>
          {item.analysisEnabled === false ? <td colSpan={3} className="small muted" title={NOT_ANALYSED}><span className="chip no-analysis">Chỉ giá</span> Chưa phân tích</td> : <>
            <td><MiniLab forecast={item.forecasts?.t2} /></td>
            <td><MiniLab forecast={item.forecasts?.t5} /></td>
            <td className="hide-sm num small">{rangeText(item.forecasts?.t5?.range)}</td></>}
        </tr>)}
        {!rows.length && <tr><td colSpan={canWatch ? 9 : 8} className="muted">Không có mã khớp bộ lọc.</td></tr>}</tbody>
      </table></div>
      <div style={{ marginTop: 12, display: 'flex', gap: 14, flexWrap: 'wrap' }} className="small muted"><span>Bấm tiêu đề cột để sắp xếp</span>{UI_FOCUS && <span>Bấm một mã để xem nhanh, bấm đúp để mở chi tiết</span>}<span><Icon name="star" /> thêm nhanh vào watchlist</span><span>“Chỉ giá”: mã chưa có phân tích sâu</span><span>Hiển thị {rows.length}/{pool.length} mã</span></div>
    </section> : <div className="note info">Vai trò quản trị xem trạng thái thị trường và mô hình; danh sách mã và dự báo dành cho người dùng cuối.</div>}
    <Disclaimer />
  </main>;
}

function SortHeader({ label, sortKey, sort, onSort, align = '' }) {
  const active = sort.key === sortKey;
  return <th className={align} aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
    <button type="button" className="sort-button" onClick={() => onSort(sortKey)}>{label}{active && <Icon name={sort.direction === 'asc' ? 'sort-asc' : 'sort-desc'} className="ic-sort" />}</button>
  </th>;
}
