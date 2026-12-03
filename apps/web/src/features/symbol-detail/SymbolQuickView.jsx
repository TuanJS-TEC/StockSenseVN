import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../api/index.js';
import { navigate } from '../../app/navigation.js';
import { NOT_ANALYSED } from '../../app/symbolAccess.js';
import { closeSymbolModal } from '../../app/symbolFocus.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { hasCapability } from '@stocksense/core/access';
import { adjustedBars, quoteStats } from '@stocksense/core/quote';
import { newsSession } from '@stocksense/core/calendar';
import { forecastStateNote } from '@stocksense/core/disclaimer';
import { divergenceText, flowCaption, RANGE_CAPTION, streakText } from '@stocksense/core/labels';
import { Disclaimer, Icon } from '../../app/icons.jsx';
import { ForecastCard } from '../../components/forecast.jsx';
import { int, lots, px, signedPct, signedPx, toneOf } from '../../components/boardFormat.js';
import { liveBoard, useLiveBoard } from '../price-board/liveBoardStore.js';
import { CandleChart } from './CandleChart.jsx';
import { NlpNewsItem } from './NlpNewsItem.jsx';
import { useIntradayBars } from './useIntradayBars.js';
import { useNlpNews } from './useNlpNews.js';
import { BandForecast } from '../session-band/BandForecast.jsx';
import { SessionPulse } from '../session-band/SessionPulse.jsx';
import { SettlementCard } from '../session-band/SettlementCard.jsx';
import { useBands } from '../session-band/bandStore.js';
import { NV1, NV2 } from '../session-band/flags.js';
import { newsUntracked, untrackedNewsText } from '@stocksense/core/labels';

const money = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const billions = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const clock = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
const minute = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
const formatDate = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('vi-VN') : '—');
const formatPercent = (value) => (value == null ? '—' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(2).replace('.', ',')}%`);
const signClass = (value) => (value > 0 ? 'c-up' : value < 0 ? 'c-down' : 'c-hold');

// Direct articles of the last 24 h against the symbol's own 30-day pace (API newsPulse).
function NewsPulse({ pulse: { count24h, dailyMean30d, ratio, sentimentShift, spike } }) {
  const mean = String(dailyMean30d).replace('.', ',');
  return <p className="small">24 giờ qua: {count24h} tin trực tiếp · TB 30 ngày {mean}/ngày{ratio > 0 && ` (gấp ${String(ratio).replace('.', ',')} lần)`}
    {sentimentShift ? ` · cảm xúc ${sentimentShift > 0 ? 'tích cực hơn' : 'tiêu cực hơn'} ${String(Math.abs(sentimentShift)).replace('.', ',')}` : ''}
    {spike && <> <span className="chip hold">Tin đột biến</span></>}</p>;
}
const MAX_TRADES = 60;

// Trades seen on the board stream while the pop-up is open (the API has no trade-by-trade history).
function useTradeTape(symbol) {
  const [trades, setTrades] = useState([]);
  useEffect(() => {
    setTrades([]);
    let last = liveBoard.getSnapshot().board?.rows.get(symbol) ?? null;
    return liveBoard.onUpdate((update) => {
      const row = update.rows.find((item) => item.symbol === symbol);
      if (!row) return;
      const traded = last?.volume != null && row.volume != null ? row.volume - last.volume : 0;
      if (traded > 0 && row.price) {
        const side = last?.price && row.price > last.price ? 'up' : last?.price && row.price < last.price ? 'down' : 'ref';
        const trade = { id: `${update.updatedAt}:${row.volume}`, time: Date.parse(update.updatedAt) || Date.now(), price: row.price, volume: traded, side, row };
        setTrades((current) => [trade, ...current].slice(0, MAX_TRADES));
      }
      last = row;
    });
  }, [symbol]);
  return trades;
}

function OrderBook({ row }) {
  const asks = (row?.asks ?? []).slice(0, 3);
  const bids = (row?.bids ?? []).slice(0, 3);
  if (!asks.length && !bids.length) return <p className="small muted">Chưa có sổ lệnh (ngoài giờ giao dịch hoặc mã không có trên bảng giá).</p>;
  const sum = (levels) => levels.reduce((total, [, volume]) => total + (volume ?? 0), 0);
  const max = Math.max(1, ...asks.map(([, volume]) => volume ?? 0), ...bids.map(([, volume]) => volume ?? 0));
  const bar = (volume, side) => <i className={side} style={{ width: `${((volume ?? 0) / max) * 100}%` }} />;
  return <>
    <table className="fx-book num"><thead><tr><th>KL mua</th><th>Giá mua</th><th>Giá bán</th><th>KL bán</th></tr></thead>
      <tbody>{[0, 1, 2].map((index) => {
        const [bidPrice, bidVolume] = bids[index] ?? [];
        const [askPrice, askVolume] = asks[index] ?? [];
        return <tr key={index}>
          <td className="bar-l">{bar(bidVolume, 'b')}<span>{lots(bidVolume)}</span></td><td className={`tone-${toneOf(bidPrice, row)}`}>{px(bidPrice)}</td>
          <td className={`tone-${toneOf(askPrice, row)}`}>{px(askPrice)}</td><td className="bar-r">{bar(askVolume, 'a')}<span>{lots(askVolume)}</span></td>
        </tr>;
      })}</tbody>
      <tfoot><tr><td>{lots(sum(bids))}</td><td colSpan={2} className="muted">Tổng dư 3 bước</td><td>{lots(sum(asks))}</td></tr></tfoot></table>
    <div className="fx-book-share" aria-hidden="true"><i style={{ flex: sum(bids) || 1 }} /><i style={{ flex: sum(asks) || 1 }} /></div>
    <div className="fx-book-legend small muted"><span>Dư mua</span><span>Dư bán</span></div>
  </>;
}

function TradeTape({ trades }) {
  if (!trades.length) return <p className="small muted">Lệnh khớp mới sẽ hiện ở đây khi bảng giá cập nhật trong giờ giao dịch (tính từ lúc mở cửa sổ này).</p>;
  return <table className="fx-tape num"><thead><tr><th>Giờ</th><th>Giá</th><th>KL</th></tr></thead>
    <tbody>{trades.map((trade) => <tr key={trade.id} className={`side-${trade.side}`}><td>{clock.format(trade.time)}</td><td className={`tone-${toneOf(trade.price, trade.row)}`}>{px(trade.price)}</td><td>{lots(trade.volume)}</td></tr>)}</tbody></table>;
}

function MinuteBars({ symbol, row }) {
  const { bars, error } = useIntradayBars(symbol, '1');
  const session = useMemo(() => {
    if (!bars?.length) return [];
    const day = (time) => Math.floor((time + 7 * 3600) / 86_400);
    const last = day(bars.at(-1).time);
    return bars.filter((bar) => day(bar.time) === last).reverse();
  }, [bars]);
  if (error) return <p className="small muted">{error}</p>;
  if (!bars) return <p className="small muted">Đang tải nến 1 phút…</p>;
  if (!session.length) return <p className="small muted">Chưa có giao dịch trong phiên.</p>;
  return <table className="fx-tape num"><thead><tr><th>Phút</th><th>Đóng</th><th>Cao / Thấp</th><th>KL</th></tr></thead>
    <tbody>{session.map((bar) => <tr key={bar.time}><td>{minute.format(bar.time * 1000)}</td><td className={`tone-${toneOf(bar.close, row)}`}>{px(bar.close)}</td>
      <td className="muted">{px(bar.high)} / {px(bar.low)}</td><td>{lots(bar.volume)}</td></tr>)}</tbody></table>;
}

const OUTCOME = { hit: ['up', 'Trúng'], miss: ['down', 'Trượt'], pending: ['hold', 'Chưa đến hạn'], no_base: ['hold', 'Thiếu giá gốc'] };
const dayMonth = (date) => (date ? `${date.slice(8, 10)}/${date.slice(5, 7)}` : '—');

// Past bands of the served model, each checked against the close of its target session.
function ForecastHistory({ symbol }) {
  const [state, setState] = useState({ data: null, error: '' });
  useEffect(() => {
    let active = true;
    api.symbols.forecastHistory(symbol)
      .then((data) => { if (active) setState({ data, error: '' }); })
      .catch((error) => { if (active) setState({ data: null, error: error.message || 'Không tải được lịch sử dự báo.' }); });
    return () => { active = false; };
  }, [symbol]);
  if (state.error) return <p className="small muted">{state.error}</p>;
  if (!state.data) return <p className="small muted">Đang tải lịch sử dự báo…</p>;
  const { items, modelVersion } = state.data;
  if (!items.length) return <p className="small muted">Chưa có dự báo nào của mã này.</p>;
  const scored = items.filter((item) => item.status === 'hit' || item.status === 'miss');
  const hits = scored.filter((item) => item.status === 'hit').length;
  return <>
    <table className="fx-tape fx-hist num"><thead><tr><th>Dự báo</th><th>Dải 80%</th><th title="Giá đóng cửa phiên đáo hạn">Thực tế</th><th>Kết quả</th></tr></thead>
      <tbody>{items.map((item) => <tr key={`${item.dataDate}-${item.horizon}`}>
        <td>{dayMonth(item.dataDate)} <span className="muted">{item.horizon.toUpperCase().replace('T', 'T+')}</span></td>
        <td>{item.low == null ? '—' : `${px(item.low)}–${px(item.high)}`}</td>
        <td title={item.dueDate ? `Đóng cửa ${dayMonth(item.dueDate)}` : undefined}>{item.dueClose == null ? '—' : px(item.dueClose)}</td>
        <td><span className={`chip ${OUTCOME[item.status][0]}`}>{OUTCOME[item.status][1]}</span></td>
      </tr>)}</tbody></table>
    <p className="small muted">{scored.length ? `Trúng ${hits}/${scored.length} dự báo đã đến hạn` : 'Chưa có dự báo nào đến hạn'} · mô hình {modelVersion}.</p>
  </>;
}

// Pop-up with everything about one symbol, opened over the current page (SmartOne-style): live quote and limits,
// candle chart (all intervals, live), order book / trades / minute bars, then forecast, statistics, history and news.
// Foreign / proprietary net traded value (Finhay via AI_Core), in billion VND, signed.
const oneDecimal = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const flowBillions = (value) => (value == null ? '—' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${oneDecimal.format(Math.abs(value) / 1e9)}`);
function FlowsBlock({ flows }) {
  const rows = [['Khối ngoại', flows.foreign], ['Tự doanh', flows.proprietary]].filter(([, v]) => v);
  if (!rows.length) return null;
  const note = divergenceText(flows);
  return <div style={{ gridColumn: '1 / -1' }}>
    <div className="tw"><table><thead><tr><th>Dòng tiền (tỷ đồng)</th><th className="r">Ròng 5 phiên</th><th className="r">Ròng 20 phiên</th><th className="r">Tỷ lệ ròng 20 phiên</th><th>Chuỗi</th></tr></thead>
      <tbody>{rows.map(([name, v]) => <tr key={name}><td>{name}{v.asOf !== flows.asOf && <span className="small muted"> (đến {formatDate(v.asOf)})</span>}</td>
        <td className={`r num ${signClass(v.net5)}`}>{flowBillions(v.net5)}</td>
        <td className={`r num ${signClass(v.net20)}`}>{flowBillions(v.net20)}</td>
        <td className={`r num ${signClass(v.ratio20)}`}>{v.ratio20 == null ? '—' : `${String(v.ratio20).replace('.', ',')}%`}</td>
        <td>{streakText(v.streak)}</td></tr>)}</tbody></table></div>
    {note && <p className="small">{note}</p>}
    <p className="small muted">{flowCaption(flows.asOf)}</p>
  </div>;
}

export function SymbolQuickView({ symbol }) {
  const { user } = useAuth();
  const canWatch = hasCapability(user.role, 'watchlist.manage.self');
  const canPlan = hasCapability(user.role, 'plans.manage.self');
  const { board, tracked } = useLiveBoard();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [side, setSide] = useState('book');
  const [tab, setTab] = useState('fc');
  const [openNews, setOpenNews] = useState(() => new Set());
  const [watching, setWatching] = useState(false);
  const [actionError, setActionError] = useState('');
  const dialogRef = useRef(null);
  const trades = useTradeTape(symbol);
  const bands = useBands();

  useEffect(() => {
    let active = true;
    setData(null); setError(''); setSide('book'); setTab('fc'); setActionError('');
    if (!symbol) {
      setError('Not found Stock'); return undefined;
    }
    api.symbols.detail(symbol)
      .then((detail) => Promise.all([api.symbols.prices(symbol, 'all'), api.market.status().catch(() => null)]).then(([prices, status]) => ({ detail, prices, status })))
      .then((result) => { if (active) setData(result); })
      .catch((requestError) => { if (active) setError(requestError.message || 'Không tải được dữ liệu mã cổ phiếu.'); });
    if (canWatch) api.watchlist.list().then((result) => { if (active) setWatching(result.items.some((item) => item.symbol === symbol)); }).catch(() => {});
    return () => { active = false; };
  }, [symbol, canWatch]);

  // Esc closes; the page behind does not scroll while the pop-up is open; focus starts in the dialog.
  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape') closeSymbolModal(); };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const previous = document.activeElement;
    dialogRef.current?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; if (previous instanceof HTMLElement) previous.focus(); };
  }, []);

  const stats = useMemo(() => (data ? quoteStats(data.detail.exchange, data.prices.items) : null), [data?.prices]);
  const chartBars = useMemo(() => (data ? adjustedBars(data.prices.items) : []), [data?.prices]);
  const external = Boolean(data?.detail?.external);
  const nlp = useNlpNews(symbol, Boolean(data) && !external, null, undefined);
  const newsDaysKey = nlp.times ? nlp.times.items.map(newsSession).join(',') : '';
  const newsDays = useMemo(() => (newsDaysKey ? newsDaysKey.split(',') : []), [newsDaysKey]);

  const row = board?.rows.get(symbol);
  const quote = stats?.quote;
  const detail = data?.detail;
  const modelled = detail ? detail.analysisEnabled !== false : tracked?.get(symbol)?.analysisEnabled !== false;
  // Live board row first; the last daily bar when the symbol is not on the board.
  const live = {
    price: row?.price || quote?.close || detail?.closePrice, reference: row?.reference ?? quote?.reference, ceiling: row?.ceiling ?? quote?.ceiling, floor: row?.floor ?? quote?.floor,
    change: row?.change ?? quote?.change, changePercent: row?.changePercent ?? quote?.changePercent ?? detail?.changePercent,
    open: row?.open ?? quote?.open, high: row?.high ?? quote?.high, low: row?.low ?? quote?.low, avg: row?.avg, volume: row?.volume ?? quote?.volume,
  };
  const limits = { reference: live.reference, ceiling: live.ceiling, floor: live.floor };
  const tone = toneOf(live.price, limits);
  const close = () => closeSymbolModal();
  const fullPage = () => { closeSymbolModal(); navigate(`/symbols/${symbol}`); };

  async function toggleWatch() {
    setActionError('');
    try {
      if (watching) await api.watchlist.remove(symbol); else await api.watchlist.add(symbol);
      setWatching(!watching);
      window.dispatchEvent(new Event('stocksense:watchlist-changed'));
    } catch (requestError) { setActionError(requestError.message || 'Không cập nhật được danh mục theo dõi.'); }
  }

  const t2 = detail?.forecasts?.t2; const t5 = detail?.forecasts?.t5;
  const status = data?.status;
  const tabs = [['fc', 'Dự báo'], ...(NV1 ? [['pulse', 'Nhịp phiên']] : []), ...(NV2 ? [['settle', 'Lịch thanh toán']] : []),
    ['stats', 'Thống kê'], ['hist', 'Lịch sử giá'], ...(external ? [] : [['news', 'Tin tức']])];
  const band = bands.items.get(symbol);
  const toggleNews = (id) => setOpenNews((prev) => { const next = new Set(prev); if (!next.delete(id)) next.add(id); return next; });

  return <div className="fx-modal-back" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
    <div className="fx-modal" role="dialog" aria-modal="true" aria-labelledby="sqv-title" tabIndex={-1} ref={dialogRef}>
      <header className="sqv-h">
        <div className="sqv-id">
          <div className="sqv-name"><h2 id="sqv-title">{symbol}</h2>{detail?.exchange && <span className="chip neutral">{detail.exchange}</span>}
            {modelled ? <span className="chip acc">Có dự báo T+2 / T+5</span> : <span className="chip no-analysis">Chỉ giá</span>}</div>
          <div className="small muted">{detail?.name ?? row?.name ?? ''}{detail?.industry ? ` · ${detail.industry}` : ''}{detail?.indices?.length ? ` · ${detail.indices.join(', ')}` : ''}</div>
        </div>
        <div className={`sqv-px tone-${tone}`}>
          <b key={row?.flash?.price ?? 0} className={`num${row?.flash?.price ? ' flash' : ''}`}>{px(live.price)}</b>
          <span className="num">{signedPx(live.change)} ({signedPct(live.changePercent) || '—'})</span>
        </div>
        <dl className="sqv-lim num">
          <div><dt>Tham chiếu</dt><dd className="tone-ref">{px(live.reference)}</dd></div>
          <div><dt>Trần</dt><dd className="tone-ceiling">{px(live.ceiling)}</dd></div>
          <div><dt>Sàn</dt><dd className="tone-floor">{px(live.floor)}</dd></div>
          <div><dt>Mở cửa</dt><dd className={`tone-${toneOf(live.open, limits)}`}>{px(live.open)}</dd></div>
          <div><dt>Cao</dt><dd className={`tone-${toneOf(live.high, limits)}`}>{px(live.high)}</dd></div>
          <div><dt>Thấp</dt><dd className={`tone-${toneOf(live.low, limits)}`}>{px(live.low)}</dd></div>
          <div><dt>TB</dt><dd>{px(live.avg)}</dd></div>
          <div><dt>Tổng KL</dt><dd>{row ? lots(row.volume) : live.volume == null ? '—' : int(live.volume)}</dd></div>
          <div><dt>NN mua</dt><dd>{lots(row?.foreignBuy)}</dd></div>
          <div><dt>NN bán</dt><dd>{lots(row?.foreignSell)}</dd></div>
          <div><dt>Room NN</dt><dd>{lots(row?.foreignRoom)}</dd></div>
        </dl>
        <div className="sqv-act">
          {canWatch && !external && <button className="btn sm" type="button" onClick={toggleWatch} aria-pressed={watching}><Icon name={watching ? 'star' : 'plus'} filled={watching} />{watching ? 'Đang theo dõi' : 'Theo dõi'}</button>}
          {canPlan && !external && <button className="btn sm" type="button" onClick={() => { closeSymbolModal(); navigate(`/plans?symbol=${encodeURIComponent(symbol)}`); }}><Icon name="target" />Trade Plan</button>}
          <button className="btn sm" type="button" onClick={fullPage} title="PDF, CSV và toàn bộ tin tức"><Icon name="expand" />Trang đầy đủ</button>
          <button className="iconbtn" type="button" onClick={close} aria-label="Đóng (Esc)"><Icon name="close" /></button>
        </div>
      </header>

      {actionError && <div className="note bad" role="alert">{actionError}</div>}
      {error && <div className="note bad" role="alert">{error}</div>}
      {!error && !data && <div className="sqv-loading muted">Đang tải dữ liệu {symbol}…</div>}
      {data && <>
        {!modelled && <div className="note info sqv-note" role="status"><b>{NOT_ANALYSED}.</b> Không có dự báo T+2/T+5; giá, biểu đồ nến theo phút/giờ/ngày và chỉ báo kỹ thuật vẫn đầy đủ.{external ? ' Mã chưa có trong hệ thống: giá lấy từ bảng giá SSI và biểu đồ DNSE, chưa có tin tức.' : ''}</div>}
        <div className="sqv-body">
          <section className="sqv-chart"><CandleChart bars={chartBars} newsDays={newsDays} symbol={symbol} /></section>
          <aside className="sqv-side">
            <div className="fx-seg" role="tablist">{[['book', 'Sổ lệnh'], ['tape', 'Khớp lệnh'], ['min', 'Theo phút'], ...(modelled && !external ? [['hist', 'Lịch sử dự báo']] : [])].map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={side === id} onClick={() => setSide(id)}>{label}{id === 'tape' && trades.length > 0 ? ` (${trades.length})` : ''}</button>)}</div>
            <div className="sqv-side-body">
              {side === 'book' && <OrderBook row={row} />}
              {side === 'tape' && <TradeTape trades={trades} />}
              {side === 'min' && <MinuteBars symbol={symbol} row={limits} />}
              {side === 'hist' && modelled && !external && <ForecastHistory symbol={symbol} />}
            </div>
            <p className="small muted">Giá nghìn đồng · KL đơn vị 10 cổ phiếu</p>
          </aside>
        </div>

        <div className="tabs sqv-tabs" role="tablist">{tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>)}</div>
        <div className="sqv-bottom">
          {tab === 'fc' && (modelled ? <>
            <div className="sqv-fc">
              {NV1 && <BandForecast entry={band} row={row ?? live} closes={data.prices.items} />}
              <div className="sqv-fc-cards">
                <ForecastCard horizon="t2" forecast={t2} target={t2?.target} changePercent={live.changePercent} />
                <ForecastCard horizon="t5" forecast={t5} target={t5?.target} changePercent={live.changePercent} />
              </div>
            </div>
            {forecastStateNote(status?.state) && <div className="small muted">{forecastStateNote(status?.state)}.</div>}
            <div className="small muted">{RANGE_CAPTION}</div>
            <Disclaimer />
          </> : <p className="muted">{NOT_ANALYSED}: mã này không có dự báo T+2/T+5.</p>)}

          {tab === 'pulse' && <SessionPulse symbol={symbol} riskLevel={band?.bands?.t2?.riskLevel ?? null} detailed={user.role !== 'retail'} />}
          {tab === 'settle' && <SettlementCard symbol={symbol} />}

          {tab === 'stats' && stats && <div className="sqv-stats">
            <dl className="kv">
              <dt>% 1 tuần</dt><dd className={`num ${signClass(stats.week)}`}>{formatPercent(stats.week)}</dd>
              <dt>% 1 tháng</dt><dd className={`num ${signClass(stats.month)}`}>{formatPercent(stats.month)}</dd>
              <dt>% 3 tháng</dt><dd className={`num ${signClass(stats.quarter)}`}>{formatPercent(stats.quarter)}</dd>
              <dt>% từ đầu năm</dt><dd className={`num ${signClass(stats.ytd)}`}>{formatPercent(stats.ytd)}</dd>
            </dl>
            <dl className="kv">
              <dt>Cao nhất {stats.rangeLabel}</dt><dd className="num">{stats.rangeHigh == null ? '—' : money.format(stats.rangeHigh)}</dd>
              <dt>Thấp nhất {stats.rangeLabel}</dt><dd className="num">{stats.rangeLow == null ? '—' : money.format(stats.rangeLow)}</dd>
              <dt>KL TB 20 phiên</dt><dd className="num">{stats.avgVolume20 == null ? '—' : money.format(stats.avgVolume20)}</dd>
              <dt>GTGD TB 20 phiên (tỷ)</dt><dd className="num">{detail.averageTurnover20d ? billions.format(detail.averageTurnover20d / 1e9) : '—'}</dd>
            </dl>
            <dl className="kv">
              <dt>Sàn</dt><dd>{detail.exchange}</dd>
              <dt>Ngành</dt><dd>{detail.industry || '—'}</dd>
              <dt>Biên độ</dt><dd>{detail.exchange === 'HOSE' ? '±7%' : detail.exchange === 'HNX' ? '±10%' : '±15%'}</dd>
              <dt>Phiên gần nhất</dt><dd className="num">{formatDate(quote?.date)}</dd>
            </dl>
            {detail.relativeStrength && <div style={{ gridColumn: '1 / -1' }}><dl className="kv">
              <dt>RS 5 phiên</dt><dd className="num">{detail.relativeStrength.rs5 ?? '—'} · <span className={signClass(detail.relativeStrength.excess5)}>{formatPercent(detail.relativeStrength.excess5)}</span> so với VN30</dd>
              <dt>RS 20 phiên</dt><dd className="num">{detail.relativeStrength.rs20 ?? '—'} · <span className={signClass(detail.relativeStrength.excess20)}>{formatPercent(detail.relativeStrength.excess20)}</span> so với VN30</dd>
              <dt>Tính đến</dt><dd className="num">{formatDate(detail.relativeStrength.asOf)}</dd>
            </dl><p className="small muted">RS: xếp hạng 1–99 mức tăng/giảm so với chỉ số VN30 trong các mã StockSense theo dõi; 99 = mạnh nhất.</p></div>}
            {detail.flows && <FlowsBlock flows={detail.flows} />}
          </div>}

          {tab === 'hist' && stats && <div className="tw sqv-hist"><table><thead><tr><th>Ngày</th><th className="r">Mở cửa</th><th className="r">Cao</th><th className="r">Thấp</th><th className="r">Đóng cửa</th><th className="r">%</th><th className="r">Khối lượng</th></tr></thead>
            <tbody>{stats.history.slice(0, 30).map((day) => <tr key={day.date}><td className="num">{formatDate(day.date)}</td>
              <td className="r num">{day.open == null ? '—' : money.format(day.open)}</td><td className="r num">{day.high == null ? '—' : money.format(day.high)}</td>
              <td className="r num">{day.low == null ? '—' : money.format(day.low)}</td><td className={`r num ${signClass(day.change)}`}>{money.format(day.close)}</td>
              <td className={`r num ${signClass(day.change)}`}>{formatPercent(day.changePercent)}</td><td className="r num">{day.volume == null ? '—' : money.format(day.volume)}</td></tr>)}
              {!stats.history.length && <tr><td colSpan="7" className="muted">Chưa có dữ liệu giá.</td></tr>}</tbody></table>
            <div className="small muted">30 phiên gần nhất, giá đồng. Toàn bộ lịch sử và CSV ở "Trang đầy đủ".</div></div>}

          {tab === 'news' && <div className="news">
            {detail?.newsPulse && <NewsPulse pulse={detail.newsPulse} />}
            {nlp.error && <div className="note bad" role="alert">{nlp.error}</div>}
            {nlp.recent?.items.map((item) => <NlpNewsItem key={item.id} item={item} symbol={symbol} open={openNews.has(item.id)} onToggle={() => toggleNews(item.id)} />)}
            {!nlp.recent && !nlp.error && <p className="muted">Đang tải tin…</p>}
            {nlp.recent && !nlp.recent.items.length && <p className="muted">{newsUntracked(detail) ? untrackedNewsText(symbol) : `Chưa có tin nào của mã ${symbol} trong 7 ngày gần nhất.`}</p>}
          </div>}
        </div>
      </>}
    </div>
  </div>;
}
