import { memo, startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../api/index.js';
import { NON_MODEL_CHART, openSymbol, pickSymbol } from '../../app/symbolAccess.js';
import { useSymbolFocus } from '../../app/symbolFocus.js';
import { UI_FOCUS } from '../../app/uiTheme.js';
import { limitPosition } from '../../components/boardFormat.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { hasCapability } from '@stocksense/core/access';
import { priceTone } from '@stocksense/core/price-board';
import { Disclaimer, Icon } from '../../app/icons.jsx';
import { MiniLab } from '../../components/forecast.jsx';
import { liveBoard, useLiveBoard } from './liveBoardStore.js';
import { BandCell, BandFan, bandPositionOf, bandTitle } from '../session-band/BandFan.jsx';
import { computePulse, PulseLabel } from '../session-band/SessionPulse.jsx';
import { useBands, usePulseProfiles } from '../session-band/bandStore.js';
import { NV1 } from '../session-band/flags.js';

// Electronic price board (bảng giá điện tử): every listed stock with 3-level bid/ask, matched trade and foreign flows,
// fed by the API's SSI poller over Server-Sent Events (kept app-wide in liveBoardStore.js). Display only, no order entry.
// Rows painted in the first frame; the rest of a tab (up to ~900 on UPCoM) follows in a transition.
const FIRST_ROWS = 60;
const priceFmt = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const intFmt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const pointFmt = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const px = (value) => (value ? priceFmt.format(value / 1000) : ''); // thousand VND
const vol = (value) => (value ? intFmt.format(value / 10) : ''); // lots of 10 shares
const signed = (value, format) => (value == null ? '' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${format(Math.abs(value))}`);
const VIEW_KEY = 'ss-board-view';
const SESSIONS = { ATO: 'Phiên mở cửa (ATO)', LO: 'Khớp lệnh liên tục', ATC: 'Phiên đóng cửa (ATC)', PT: 'Thỏa thuận', C: 'Đã đóng cửa' };

// Cell id, format and colour of each column after the symbol.
function buildColumns(showPercent) {
  const fixed = (tone) => () => tone;
  const priceOf = (id) => (row) => priceTone(row.cells[id], row);
  const side = (prefix, order) => order.flatMap((i) => [
    { id: `${prefix}p${i}`, fmt: px, tone: priceOf(`${prefix}p${i}`) },
    { id: `${prefix}v${i}`, fmt: vol, tone: priceOf(`${prefix}p${i}`) },
  ]);
  return [
    { id: 'reference', fmt: px, tone: fixed('ref'), cls: 'bd-ref' },
    { id: 'ceiling', fmt: px, tone: fixed('ceiling'), cls: 'bd-ref' },
    { id: 'floor', fmt: px, tone: fixed('floor'), cls: 'bd-ref' },
    ...side('b', [2, 1, 0]),
    { id: 'price', fmt: px, tone: priceOf('price'), cls: 'bd-match bd-strong' },
    { id: 'matchedVolume', fmt: vol, tone: priceOf('price'), cls: 'bd-match' },
    showPercent
      ? { id: 'changePercent', fmt: (v) => signed(v, (n) => `${pointFmt.format(n)}%`), tone: priceOf('price'), cls: 'bd-match' }
      : { id: 'change', fmt: (v) => signed(v, (n) => priceFmt.format(n / 1000)), tone: priceOf('price'), cls: 'bd-match' },
    ...side('a', [0, 1, 2]),
    { id: 'volume', fmt: vol, tone: fixed('none'), cls: 'bd-strong bd-total' },
    { id: 'avg', fmt: px, tone: priceOf('avg') },
    { id: 'high', fmt: px, tone: priceOf('high') },
    { id: 'low', fmt: px, tone: priceOf('low') },
    { id: 'foreignBuy', fmt: vol, tone: fixed('none') },
    { id: 'foreignSell', fmt: vol, tone: fixed('none') },
    { id: 'foreignRoom', fmt: vol, tone: fixed('none') },
  ];
}

// Zooms the table down until it fits its box. Measured, not estimated: the natural width depends on the viewer's fonts,
// browser settings and the length of the day's numbers.
// ponytail: re-measures after every render (each stream tick); throttle if large exchanges feel sluggish.
function useFitWidth() {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return undefined;
    const table = box.firstElementChild;
    const fit = () => {
      table.style.zoom = '';
      // Text does not shrink exactly in proportion to zoom, so measure again after each step.
      for (let zoom = 1, step = 0; step < 10 && box.scrollWidth > box.clientWidth; step += 1) {
        zoom *= (box.clientWidth / box.scrollWidth) * 0.995;
        table.style.zoom = zoom;
      }
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    document.fonts.addEventListener('loadingdone', fit);
    return () => { observer.disconnect(); document.fonts.removeEventListener('loadingdone', fit); };
  });
  return ref;
}

// NV1 (UC-32, UC-33): the live price against the forecast fan, and today's move against the symbol's own volatility.
function NvCells({ row, band, profile, minAdv20Value, indexPct, horizon }) {
  const pulse = profile ? computePulse(row, { profile, minAdv20Value }, indexPct) : null;
  return <>
    <td className="bd-nv"><BandCell entry={band} quote={row} horizon={horizon} /></td>
    <td className="bd-nv">{pulse ? <PulseLabel pulse={pulse} /> : <span className="nv-pos is-none" title="Chưa có hồ sơ nhịp (tác vụ session.profile)">—</span>}</td>
  </>;
}

const BoardRow = memo(function BoardRow({ row, columns, watched, tracked, forecasts, selected, nv }) {
  // Every listed stock opens its chart; without VITE_NON_MODEL_CHART only database symbols do (old behaviour).
  // Focus layout: a click shows the symbol in the context column, a double click (or Enter) opens the pop-up.
  const clickable = NON_MODEL_CHART || tracked !== undefined;
  const open = () => clickable && openSymbol(row.symbol, tracked?.analysisEnabled);
  const pick = () => clickable && pickSymbol(row.symbol, tracked?.analysisEnabled);
  const symbolTone = priceTone(row.price || row.reference, row);
  const modelled = NON_MODEL_CHART ? tracked?.analysisEnabled === true : tracked !== undefined;
  return <tr className={`${clickable ? 'click' : ''}${selected ? ' sel' : ''}`} tabIndex={clickable ? 0 : undefined} onClick={pick}
    onDoubleClick={UI_FOCUS ? open : undefined} onKeyDown={(event) => { if (event.key === 'Enter') open(); }}>
    <th scope="row" className={`bd-sym tone-${symbolTone}`} title={row.name}>
      {watched && <span className="watch-dot" title="Trong watchlist"><Icon name="star" filled /></span>}{row.symbol}
      {modelled && <span className="bd-tracked" title="Có phân tích StockSense">•</span>}
    </th>
    {nv && <NvCells row={row} {...nv} />}
    {columns.map(({ id, fmt, tone, cls = '' }) => {
      const flash = row.flash[id];
      return <td key={`${id}:${flash ?? 0}`} className={`num tone-${tone(row)} ${cls}${flash ? ' flash' : ''}`}>{fmt(row.cells[id])}</td>;
    })}
    {forecasts && (tracked?.analysisEnabled === false
      ? <td colSpan={2}><span className="chip no-analysis">Chỉ giá</span></td>
      : <><td><MiniLab forecast={tracked?.forecasts?.t2} /></td><td><MiniLab forecast={tracked?.forecasts?.t5} /></td></>)}
  </tr>;
});

// Card view of the focus layout: price, change, where the price sits between floor and ceiling, volume, forecasts.
const BoardCard = memo(function BoardCard({ row, tracked, selected, nv }) {
  const clickable = NON_MODEL_CHART || tracked !== undefined;
  const open = () => clickable && openSymbol(row.symbol, tracked?.analysisEnabled);
  const tone = priceTone(row.price || row.reference, row);
  const modelled = NON_MODEL_CHART ? tracked?.analysisEnabled === true : tracked !== undefined;
  const at = limitPosition(row.price || row.reference, row);
  const ref = limitPosition(row.reference, row);
  return <div className={`fx-card${selected ? ' sel' : ''}`} role="button" tabIndex={clickable ? 0 : undefined} aria-disabled={!clickable}
    onClick={() => clickable && pickSymbol(row.symbol, tracked?.analysisEnabled)} onDoubleClick={open} onKeyDown={(event) => { if (event.key === 'Enter') open(); }}>
    <div className="fx-card-h"><b className={`tone-${tone}`}>{row.symbol}{modelled && <span className="bd-tracked" title="Có phân tích StockSense">•</span>}</b><small title={row.name}>{row.name}</small></div>
    <div className="fx-card-px num"><span key={row.flash.price ?? 0} className={`fx-px tone-${tone}${row.flash.price ? ' flash' : ''}`}>{px(row.price || row.reference) || '—'}</span>
      <span className={`fx-pc tone-${tone}`}>{signed(row.changePercent, (n) => `${pointFmt.format(n)}%`) || '—'}</span></div>
    <span className="fx-limit" title="Vị trí giá giữa sàn và trần">{at != null && <><i className="ref" style={{ left: `${ref * 100}%` }} /><i className={`dot tone-${tone}`} style={{ left: `${at * 100}%` }} /></>}</span>
    {nv?.band?.bands && <span className="nv-bandcell" title={bandTitle(nv.band, row, nv.horizon)}>
      <BandFan entry={nv.band} quote={row} horizon={nv.horizon} width={170} height={34} />
      <span className={`nv-pos is-${bandPositionOf(nv.band, row, nv.horizon).key}`}>{bandPositionOf(nv.band, row, nv.horizon).text}</span></span>}
    <div className="fx-card-f num"><span>KL {vol(row.volume) || '—'}</span>
      {modelled ? <span><MiniLab forecast={tracked?.forecasts?.t5} /></span> : <span className="chip no-analysis">Chỉ giá</span>}</div>
  </div>;
});

export function PriceBoardPage() {
  const { user } = useAuth();
  const canWatch = hasCapability(user.role, 'watchlist.manage.self');
  const { board, error, tracked } = useLiveBoard(); // tracked: symbol -> { analysisEnabled, forecasts }
  const [watchlist, setWatchlist] = useState(new Set());
  const [tab, setTab] = useState('HOSE');
  const [query, setQuery] = useState('');
  const [showPercent, setShowPercent] = useState(false);
  const boardRef = useFitWidth();
  const [rowLimit, setRowLimit] = useState(FIRST_ROWS);
  const [view, setView] = useState(() => { try { return UI_FOCUS && localStorage.getItem(VIEW_KEY) === 'cards' ? 'cards' : 'table'; } catch { return 'table'; } });
  const { selected } = useSymbolFocus();
  const bands = useBands();
  const pulseProfiles = usePulseProfiles();
  const [horizon, setHorizon] = useState('t2');
  const pickView = (value) => { setView(value); try { localStorage.setItem(VIEW_KEY, value); } catch { /* not remembered */ } };

  useEffect(() => liveBoard.retain(), []);
  useEffect(() => {
    let active = true;
    if (canWatch) api.watchlist.list().then((result) => { if (active) setWatchlist(new Set(result.items.map((item) => item.symbol))); }).catch(() => {});
    return () => { active = false; };
  }, [canWatch]);
  // First rows in this frame, the rest of the tab right after without blocking input.
  useEffect(() => {
    if (rowLimit === Infinity || !board) return undefined;
    const frame = requestAnimationFrame(() => startTransition(() => setRowLimit(Infinity)));
    return () => cancelAnimationFrame(frame);
  }, [rowLimit, board]);
  const pickTab = (value) => { setRowLimit(FIRST_ROWS); setTab(value); setQuery(''); };

  const columns = useMemo(() => buildColumns(showPercent), [showPercent]);
  const tabs = [...(canWatch ? [['watch', 'Danh mục theo dõi']] : []), ['tracked', 'Mã phân tích'], ['HOSE', 'HOSE'], ['VN30', 'VN30'], ['HNX', 'HNX'], ['UPCOM', 'UPCOM']];
  const rows = useMemo(() => {
    if (!board) return [];
    const needle = query.trim().toUpperCase();
    const inTab = (row) => (tab === 'watch' ? watchlist.has(row.symbol) : tab === 'tracked' ? tracked.has(row.symbol)
      : tab === 'VN30' ? board.vn30.has(row.symbol) : row.exchange === tab);
    return [...board.rows.values()]
      .filter((row) => (needle ? row.symbol.includes(needle) || row.name.toUpperCase().includes(needle) : inTab(row)))
      .sort((a, b) => a.symbol.localeCompare(b.symbol));
  }, [board, tab, query, watchlist, tracked]);

  if (error && !board) return <main className="content"><div className="note bad" role="alert">{error}</div></main>;
  if (!board) return <main className="content"><div className="card muted">Đang tải bảng giá…</div></main>;

  const session = board.rows.get('FPT')?.session ?? [...board.rows.values()][0]?.session;
  const forecasts = tab === 'tracked';
  // NV1 columns on the tabs of tracked symbols (bands exist only there).
  const nvColumns = NV1 && !query && (tab === 'tracked' || tab === 'watch');
  const indexPct = board.indices.find((card) => card.code === 'VNINDEX')?.changePercent ?? null;
  const nvOf = (symbol) => ({ band: bands.items.get(symbol) ?? null, profile: pulseProfiles.items.get(symbol) ?? null,
    minAdv20Value: pulseProfiles.minAdv20Value, indexPct, horizon });

  return <main className="content board-page">
    <div className="pagehead"><div><h1>Bảng giá</h1>
      <p className="small">
        {board.updatedAt ? <>Cập nhật <b className="num">{new Date(board.updatedAt).toLocaleTimeString('vi-VN')}</b></> : 'Chưa có dữ liệu trong phiên'}
        {session && <> · {SESSIONS[session] ?? session}</>} · {board.rows.size} mã niêm yết.
        {UI_FOCUS ? ' Bấm một mã để xem nhanh ở cột phải, bấm đúp hoặc Enter để mở chi tiết; dấu • là mã có dự báo của mô hình.'
          : NON_MODEL_CHART ? ' Bấm vào mã bất kỳ để xem biểu đồ; dấu • là mã có dự báo của mô hình.' : ' Bấm mã có dấu • để xem phân tích.'}
      </p></div></div>

    {board.indices.length > 0 && <section className="index-strip" aria-label="Chỉ số thị trường">
      {board.indices.map((card) => <IndexCard key={card.code} card={card} />)}
    </section>}

    <section className="card board-card">
      <div className="card-h">
        <div className="seg" role="group" aria-label="Nhóm mã">{tabs.map(([value, label]) =>
          <button key={value} type="button" className={tab === value && !query ? 'on' : ''} onClick={() => pickTab(value)}>{label}</button>)}</div>
        <div className="field" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><input type="search" aria-label="Tìm mã trên mọi sàn" placeholder="Tìm mã hoặc tên" value={query} onChange={(event) => setQuery(event.target.value)} />
          {UI_FOCUS && <div className="fx-view" role="group" aria-label="Kiểu hiển thị">
            <button type="button" aria-pressed={view === 'table'} onClick={() => pickView('table')}><Icon name="board" />Bảng</button>
            <button type="button" aria-pressed={view === 'cards'} onClick={() => pickView('cards')}><Icon name="cards" />Thẻ</button></div>}
          {nvColumns && <div className="fx-view" role="group" aria-label="Kỳ hạn của dải">
            <button type="button" aria-pressed={horizon === 't2'} onClick={() => setHorizon('t2')}>Dải T+2</button>
            <button type="button" aria-pressed={horizon === 't5'} onClick={() => setHorizon('t5')}>Dải T+5</button></div>}</div>
      </div>
      {view === 'cards' ? <div className="fx-cards">
        {rows.slice(0, rowLimit).map((row) => <BoardCard key={row.symbol} row={row} tracked={tracked.get(row.symbol)} selected={selected === row.symbol}
          nv={NV1 && tracked.get(row.symbol)?.analysisEnabled ? nvOf(row.symbol) : null} />)}
        {!rows.length && <p className="muted">Không có mã khớp bộ lọc.</p>}
      </div> : <div className="board-scroll" ref={boardRef}><table className="eboard">
        <thead>
          <tr>
            <th rowSpan={2} className="bd-sym">Mã CK</th>
            {nvColumns && <><th rowSpan={2} className="bd-nv" title="Giá khớp so với dải 80% của mô hình (giá đóng cửa ở phiên đích)">Dải {horizon === 't2' ? 'T+2' : 'T+5'}</th>
              <th rowSpan={2} className="bd-nv" title="Thay đổi hôm nay so với độ lệch chuẩn 250 phiên của chính mã">Nhịp</th></>}
            <th rowSpan={2}>TC</th><th rowSpan={2}>Trần</th><th rowSpan={2}>Sàn</th>
            <th colSpan={6}>Bên mua</th>
            <th colSpan={3} className="bd-match">Khớp lệnh</th>
            <th colSpan={6}>Bên bán</th>
            <th rowSpan={2} className="bd-total">Tổng KL</th><th rowSpan={2}>TB</th><th rowSpan={2}>Cao</th><th rowSpan={2}>Thấp</th>
            <th colSpan={3}>ĐTNN</th>
            {forecasts && <th colSpan={2}>Dự báo</th>}
          </tr>
          <tr>
            <th>Giá 3</th><th>KL 3</th><th>Giá 2</th><th>KL 2</th><th>Giá 1</th><th>KL 1</th>
            <th className="bd-match">Giá</th><th className="bd-match">KL</th>
            <th className="bd-match"><button type="button" className="sort-button" onClick={() => setShowPercent((value) => !value)}
              title="Đổi giữa +/− và %">{showPercent ? '%' : '+/−'}</button></th>
            <th>Giá 1</th><th>KL 1</th><th>Giá 2</th><th>KL 2</th><th>Giá 3</th><th>KL 3</th>
            <th>Mua</th><th>Bán</th><th>Room</th>
            {forecasts && <><th>T+2</th><th>T+5</th></>}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, rowLimit).map((row) => <BoardRow key={row.symbol} row={row} columns={columns} watched={watchlist.has(row.symbol)}
            tracked={tracked.get(row.symbol)} forecasts={forecasts} selected={UI_FOCUS && selected === row.symbol} nv={nvColumns ? nvOf(row.symbol) : null} />)}
          {!rows.length && <tr><td colSpan={(forecasts ? 28 : 26) + (nvColumns ? 2 : 0)} className="muted bd-empty">Không có mã khớp bộ lọc.</td></tr>}
        </tbody>
      </table></div>}
      <div className="board-legend small muted">
        <span><i className="sw tone-ceiling" />Trần</span><span><i className="sw tone-up" />Tăng</span><span><i className="sw tone-ref" />Tham chiếu</span><span><i className="sw tone-down" />Giảm</span><span><i className="sw tone-floor" />Sàn</span>
        <span>Giá: nghìn đồng · KL: 10 cổ phiếu. Nguồn SSI iBoard (cập nhật vài giây một lần), biểu đồ chỉ số từ DNSE.</span>
        {nvColumns && <span>Cột Dải: quạt từ giá đóng cửa ngày dữ liệu tới khoảng giá đóng cửa T+2 / T+5 (vạch đậm là kỳ đang chọn), chấm là giá khớp; "—" là mã chưa có dải. Cột Nhịp: |thay đổi hôm nay| ÷ σ 250 phiên của mã (&lt; 1σ bình thường, 1–2σ mạnh, ≥ 2σ rất mạnh).</span>}
        {error && <span className="tone-down">{error}</span>}
      </div>
    </section>
    <Disclaimer />
  </main>;
}

// Index card: value, change, volume/value, breadth and the intraday line against the previous close (09:00-15:00).
function IndexCard({ card }) {
  const tone = card.change > 0 ? 'up' : card.change < 0 ? 'down' : 'ref';
  const { t = [], c = [] } = card.chart ?? {};
  let line = null;
  if (c.length > 1 && card.previous) {
    const day = new Date(t[0] * 1000 + 7 * 3600_000).toISOString().slice(0, 10);
    const start = Date.parse(`${day}T09:00:00+07:00`) / 1000;
    const span = 6 * 3600;
    const low = Math.min(card.previous, ...c);
    const high = Math.max(card.previous, ...c);
    const y = (value) => 52 - ((value - low) / (high - low || 1)) * 48;
    const points = c.map((value, i) => `${(((t[i] - start) / span) * 200).toFixed(1)},${y(value).toFixed(1)}`).join(' ');
    line = <svg className="index-chart" viewBox="0 0 200 56" preserveAspectRatio="none" aria-hidden="true">
      <line x1="0" x2="200" y1={y(card.previous)} y2={y(card.previous)} className="index-ref" />
      <polyline points={points} className={`index-line tone-${tone}`} />
    </svg>;
  }
  return <div className="index-card">
    <div className="index-head"><b>{card.label}</b>
      <span className={`num tone-${tone}`}>{card.value == null ? '—' : pointFmt.format(card.value)} {card.change != null && <small>{signed(card.change, pointFmt.format)} ({signed(card.changePercent, pointFmt.format)}%)</small>}</span></div>
    {line ?? <div className="index-chart" />}
    <div className="small muted num">{card.volume != null && `${intFmt.format(card.volume)} CP`}{card.turnover != null && ` · ${pointFmt.format(card.turnover / 1e9)} tỷ`}</div>
    <div className="small num index-breadth">
      <span className="tone-up">↑ {card.advances ?? 0}{card.ceilings ? <span className="tone-ceiling"> ({card.ceilings})</span> : null}</span>
      <span className="tone-ref">■ {card.nochanges ?? 0}</span>
      <span className="tone-down">↓ {card.declines ?? 0}{card.floors ? <span className="tone-floor"> ({card.floors})</span> : null}</span>
    </div>
  </div>;
}
