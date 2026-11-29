import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import { api } from '../api/index.js';
import { ROLE_LABELS, hasCapability } from '@stocksense/core/access';
import { addTradingDays } from '@stocksense/core/calendar';
import { RANGE_CAPTION } from '@stocksense/core/labels';
import { navigate } from './navigation.js';
import { NON_MODEL_CHART, NOT_ANALYSED, openSymbol, pickSymbol, rememberSymbols, showNotice } from './symbolAccess.js';
import { selectSymbol, symbolFocus, useSymbolFocus } from './symbolFocus.js';
import { currentTheme, setTheme } from './uiTheme.js';
import { Disclaimer, Icon } from './icons.jsx';
import { AlertBell, DataStatus, NAV, NoticeToast, SymbolSearch, isActive, prefetchBoard } from './shellParts.jsx';
import { ForecastCard } from '../components/forecast.jsx';
import { limitPosition, lots, px, signedPct, signedPx, toneOf } from '../components/boardFormat.js';
import { liveBoard, useLiveBoard } from '../features/price-board/liveBoardStore.js';
import { BandFan, bandPositionOf, bandTitle, FanChart } from '../features/session-band/BandFan.jsx';
import { SessionPulse } from '../features/session-band/SessionPulse.jsx';
import { useBands } from '../features/session-band/bandStore.js';
import { NV1 } from '../features/session-band/flags.js';

const SymbolQuickView = lazy(() => import('../features/symbol-detail/SymbolQuickView.jsx').then((module) => ({ default: module.SymbolQuickView })));

const WATCH_TAB_KEY = 'ss-watch-tab';
const PANES_KEY = 'ss-panes';
const modelledOf = (info) => (NON_MODEL_CHART ? info?.analysisEnabled === true : info !== undefined);
const typing = (target) => target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

// Which side columns are open; collapsing them gives the page in the middle the width.
function readPanes() {
  try { return { wl: true, ctx: true, ...JSON.parse(localStorage.getItem(PANES_KEY) || '{}') }; } catch { return { wl: true, ctx: true }; }
}

function PaneToggle({ side, open, onToggle }) {
  const left = side === 'left';
  const label = `${open ? 'Ẩn' : 'Hiện'} ${left ? 'cột danh mục' : 'cột xem nhanh'} (phím ${left ? '[' : ']'})`;
  return <button type="button" className={`fx-pane-btn ${left ? 'l' : 'r'}`} aria-pressed={open} aria-label={label} title={label} onClick={onToggle}>
    <Icon name={`${side}-${open ? 'close' : 'open'}`} /></button>;
}

function ThemeToggle() {
  const [theme, setState] = useState(currentTheme);
  const next = theme === 'dark' ? 'light' : 'dark';
  return <button type="button" className="fx-rail-btn" data-tip={next === 'dark' ? 'Giao diện tối' : 'Giao diện sáng'} aria-label={next === 'dark' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng'}
    onClick={() => { setTheme(next); setState(next); }}><Icon name={next === 'dark' ? 'moon' : 'sun'} /></button>;
}

// Floor-to-ceiling bar with the reference tick and the current price, a compact stand-in for a sparkline.
function LimitBar({ row }) {
  const at = limitPosition(row?.price || row?.reference, row);
  const ref = limitPosition(row?.reference, row);
  if (at == null) return <span className="fx-limit" />;
  return <span className="fx-limit" title="Vị trí giá giữa sàn và trần"><i className="ref" style={{ left: `${ref * 100}%` }} /><i className={`dot tone-${toneOf(row.price || row.reference, row)}`} style={{ left: `${at * 100}%` }} /></span>;
}

// NV1 / UC-32: fan of the T+2 / T+5 bands under a watchlist row, with where the live price sits.
function WatchBand({ entry, row }) {
  const pos = bandPositionOf(entry, row, 't2');
  return <div className="fx-wl-band" title={bandTitle(entry, row, 't2')}><BandFan entry={entry} quote={row} horizon="t2" width={170} height={30} />
    <span className={`nv-pos is-${pos.key}`}>{pos.text}</span></div>;
}

// Column 2: the user's lists, prices streamed from the board.
function WatchRail({ canWatch }) {
  const { board, tracked } = useLiveBoard();
  const { selected } = useSymbolFocus();
  const bands = useBands();
  const [tab, setTab] = useState(() => {
    let saved = null;
    try { saved = localStorage.getItem(WATCH_TAB_KEY); } catch { /* default below */ }
    return saved && (saved !== 'watch' || canWatch) ? saved : canWatch ? 'watch' : 'model';
  });
  const [query, setQuery] = useState('');
  const [watch, setWatch] = useState(null);
  useEffect(() => {
    if (!canWatch) return undefined;
    const load = () => api.watchlist.list().then((result) => setWatch(result.items.map((item) => item.symbol))).catch(() => setWatch([]));
    load();
    // Pages that edit the watchlist announce it; moving to another page also re-reads it (e.g. after the Watchlist page).
    window.addEventListener('stocksense:watchlist-changed', load);
    window.addEventListener('popstate', load);
    return () => { window.removeEventListener('stocksense:watchlist-changed', load); window.removeEventListener('popstate', load); };
  }, [canWatch]);
  const pick = (id) => { setTab(id); try { localStorage.setItem(WATCH_TAB_KEY, id); } catch { /* not remembered */ } };

  const rows = useMemo(() => {
    if (!board) return [];
    const needle = query.trim().toUpperCase();
    const all = [...board.rows.values()];
    let list;
    if (needle) list = all.filter((row) => row.symbol.includes(needle) || row.name?.toUpperCase().includes(needle));
    else if (tab === 'watch') list = (watch ?? []).map((symbol) => board.rows.get(symbol) ?? { symbol, name: '', flash: {} });
    else if (tab === 'model') list = all.filter((row) => modelledOf(tracked?.get(row.symbol)));
    else if (tab === 'vn30') list = all.filter((row) => board.vn30.has(row.symbol));
    else list = all;
    return (tab === 'watch' && !needle ? list : list.sort((a, b) => a.symbol.localeCompare(b.symbol))).slice(0, 400);
  }, [board, tracked, tab, query, watch]);

  // Something is always in the context column: the first row once the lists load.
  useEffect(() => { if (!symbolFocus.getSnapshot().selected && rows[0]) selectSymbol(rows[0].symbol); }, [rows]);

  const tabs = [...(canWatch ? [['watch', 'Theo dõi']] : []), ['model', 'Có mô hình'], ['vn30', 'VN30'], ['all', 'Tất cả']];
  const enter = (event, row) => { if (event.key === 'Enter') openSymbol(row.symbol, tracked?.get(row.symbol)?.analysisEnabled); };
  return <aside className="fx-wl" aria-label="Danh mục mã">
    <div className="fx-wl-h">
      <h2>Danh mục <small>{board ? `${rows.length} mã` : 'đang tải…'}</small></h2>
      <label className="fx-find"><Icon name="search" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Lọc mã hoặc tên" aria-label="Lọc danh mục"
        onKeyDown={(event) => { if (event.key === 'Enter' && rows[0]) { openSymbol(rows[0].symbol, tracked?.get(rows[0].symbol)?.analysisEnabled); setQuery(''); } }} /></label>
      <div className="fx-seg" role="tablist">{tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id && !query} onClick={() => { pick(id); setQuery(''); }}>{label}</button>)}</div>
    </div>
    <div className="fx-wl-list" role="listbox" aria-label="Mã trong danh mục">
      {rows.map((row) => {
        const info = tracked?.get(row.symbol);
        const tone = toneOf(row.price || row.reference, row);
        return <div key={row.symbol} role="option" tabIndex={0} aria-selected={selected === row.symbol} className={`fx-wl-row${selected === row.symbol ? ' sel' : ''}`}
          onClick={() => pickSymbol(row.symbol, info?.analysisEnabled)} onDoubleClick={() => openSymbol(row.symbol, info?.analysisEnabled)} onKeyDown={(event) => enter(event, row)} title="Bấm để xem nhanh, bấm đúp để mở chi tiết">
          <div className="fx-wl-id"><b>{row.symbol}{modelledOf(info) && <i title="Có dự báo StockSense" />}</b><small>{row.name || '—'}</small></div>
          <LimitBar row={row} />
          <div className="fx-wl-px"><span key={row.flash?.price ?? 0} className={`fx-px num tone-${tone}${row.flash?.price ? ' flash' : ''}`}>{px(row.price || row.reference)}</span>
            <span className={`fx-pc num tone-${tone}`}>{signedPct(row.changePercent) || '—'}</span></div>
          {NV1 && bands.items.get(row.symbol)?.bands && <WatchBand entry={bands.items.get(row.symbol)} row={row} />}
        </div>;
      })}
      {board && !rows.length && <p className="small muted fx-pad">{tab === 'watch' && !query ? 'Danh mục theo dõi đang trống. Mở một mã và bấm "Theo dõi".' : 'Không có mã phù hợp.'}</p>}
    </div>
    <div className="fx-wl-foot">Giá: nghìn đồng · bấm đúp hoặc Enter để mở chi tiết</div>
  </aside>;
}

// NV1 in the context column: the fan of both bands with the live price, or why there is none.
function ContextBand({ entry, row }) {
  if (!entry) return null;
  if (!entry.bands) return <p className="nv-reason">{entry.forecastReason}</p>;
  const pos = bandPositionOf(entry, row, 't2');
  return <div className="fx-ctx-band">
    <FanChart entry={entry} quote={row} width={300} height={170} compact />
    <p className="small">Giá khớp so với dải T+2: <b className={`nv-pos is-${pos.key}`}>{pos.text}</b>
      {entry.bands.t2.stale && <span className="muted"> · dải ngày {entry.bands.t2.dataDate.slice(8, 10)}/{entry.bands.t2.dataDate.slice(5, 7)} — chưa cập nhật</span>}</p>
  </div>;
}

// Column 4: quick look at the selected symbol.
function ContextPanel({ canWatch, canChat }) {
  const { selected } = useSymbolFocus();
  const { board, tracked } = useLiveBoard();
  const { user } = useAuth();
  const bands = useBands();
  const [detail, setDetail] = useState(null);
  const [status, setStatus] = useState(null);
  const [watching, setWatching] = useState(false);
  const [alertForm, setAlertForm] = useState({ condition: 'price_above', target: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.market.status().then(setStatus).catch(() => {}); }, []);
  useEffect(() => {
    if (!selected) return undefined;
    let active = true;
    setDetail(null);
    api.symbols.detail(selected).then((result) => { if (active) setDetail(result); }, () => { if (active) setDetail({ symbol: selected, missing: true }); });
    if (canWatch) api.watchlist.list().then((result) => { if (active) setWatching(result.items.some((item) => item.symbol === selected)); }).catch(() => {});
    return () => { active = false; };
  }, [selected, canWatch]);

  if (!selected) return <aside className="fx-ctx"><div className="fx-ctx-sec small muted">Chọn một mã ở danh mục, bảng giá hoặc tổng quan để xem nhanh tại đây.</div></aside>;
  const row = board?.rows.get(selected);
  const info = tracked?.get(selected);
  const price = row?.price || row?.reference || detail?.closePrice;
  const tone = toneOf(price, row);
  const modelled = detail && !detail.missing ? detail.analysisEnabled !== false : modelledOf(info);
  const external = Boolean(detail?.external);
  const t2 = detail?.forecasts?.t2; const t5 = detail?.forecasts?.t5;
  const asks = (row?.asks ?? []).slice(0, 3).reverse();
  const bids = (row?.bids ?? []).slice(0, 3);
  const maxVolume = Math.max(1, ...asks.map(([, volume]) => volume ?? 0), ...bids.map(([, volume]) => volume ?? 0));
  const open = () => openSymbol(selected, info?.analysisEnabled);

  async function toggleWatch() {
    setBusy(true);
    try {
      if (watching) await api.watchlist.remove(selected); else await api.watchlist.add(selected);
      setWatching(!watching);
      window.dispatchEvent(new Event('stocksense:watchlist-changed'));
    } catch (error) { showNotice(error.message || 'Không cập nhật được danh mục theo dõi.'); }
    finally { setBusy(false); }
  }
  async function createAlert(event) {
    event.preventDefault();
    const target = Number(String(alertForm.target).replace(',', '.'));
    if (!(target > 0)) { showNotice('Nhập giá mục tiêu (nghìn đồng) lớn hơn 0.'); return; }
    setBusy(true);
    try {
      await api.alerts.createRule({ symbol: selected, condition: alertForm.condition, target_price: Math.round(target * 1000) });
      setAlertForm({ ...alertForm, target: '' });
      showNotice(`Đã thêm cảnh báo giá cho ${selected}.`);
    } catch (error) { showNotice(error.message || 'Không tạo được cảnh báo giá.'); }
    finally { setBusy(false); }
  }

  return <aside className="fx-ctx" aria-label={`Xem nhanh ${selected}`}>
    <section className="fx-ctx-sec">
      <div className="fx-cq">
        <div><b>{selected}</b><small>{detail?.name ?? row?.name ?? ''}</small></div>
        <div className="r"><div key={row?.flash?.price ?? 0} className={`fx-px num tone-${tone}${row?.flash?.price ? ' flash' : ''}`}>{px(price)}</div>
          <div className={`ch num tone-${tone}`}>{signedPx(row?.change)} {signedPct(row?.changePercent ?? detail?.changePercent)}</div></div>
      </div>
      <div className="fx-cq-l num"><span>TC <b className="tone-ref">{px(row?.reference)}</b></span><span>Trần <b className="tone-ceiling">{px(row?.ceiling)}</b></span><span>Sàn <b className="tone-floor">{px(row?.floor)}</b></span></div>
      <div className="fx-cq-l num muted"><span>KL {lots(row?.volume)}</span><span>Cao {px(row?.high)}</span><span>Thấp {px(row?.low)}</span></div>
      <div className="actions fx-ctx-actions">
        <button type="button" className="btn pri" onClick={open}><Icon name="expand" />Mở chi tiết</button>
        {canWatch && !external && <button type="button" className="btn" disabled={busy} onClick={toggleWatch} aria-pressed={watching}><Icon name={watching ? 'star' : 'plus'} filled={watching} />{watching ? 'Đang theo dõi' : 'Theo dõi'}</button>}
      </div>
    </section>

    <section className="fx-ctx-sec"><h3>Sổ lệnh <span className="muted">3 bước giá</span></h3>
      {asks.length || bids.length ? <div className="fx-ob num">
        {asks.map(([level, volume], index) => <div className="fx-ob-row a" key={`a${index}`}><i style={{ width: `${((volume ?? 0) / maxVolume) * 100}%` }} /><span className={`tone-${toneOf(level, row)}`}>{px(level)}</span><span>{lots(volume)}</span></div>)}
        <div className="fx-ob-mid">Khớp <b className={`tone-${tone}`}>{px(row?.price)}</b> · KL {lots(row?.matchedVolume)}</div>
        {bids.map(([level, volume], index) => <div className="fx-ob-row b" key={`b${index}`}><i style={{ width: `${((volume ?? 0) / maxVolume) * 100}%` }} /><span className={`tone-${toneOf(level, row)}`}>{px(level)}</span><span>{lots(volume)}</span></div>)}
      </div> : <p className="small muted">Chưa có sổ lệnh (ngoài giờ giao dịch hoặc mã không có trên bảng giá).</p>}
    </section>

    {NV1 && <section className="fx-ctx-sec"><h3>Nhịp phiên</h3>
      <SessionPulse symbol={selected} riskLevel={bands.items.get(selected)?.bands?.t2?.riskLevel ?? null} detailed={false} />
    </section>}

    <section className="fx-ctx-sec"><h3>Dự báo biến động</h3>
      {NV1 && modelled && detail && <ContextBand entry={bands.items.get(selected)} row={row} />}
      {!detail ? <p className="small muted">Đang tải…</p> : !modelled ? <p className="small muted"><b>{NOT_ANALYSED}.</b> Mã này không có dự báo T+2/T+5; giá và biểu đồ vẫn đầy đủ trong "Mở chi tiết".</p> : <>
        <ForecastCard horizon="t2" forecast={t2} dueDate={addTradingDays(t2?.dataDate ?? status?.dataDate, 2, status?.holidays)} changePercent={detail.changePercent} />
        <ForecastCard horizon="t5" forecast={t5} dueDate={addTradingDays(t5?.dataDate ?? status?.dataDate, 5, status?.holidays)} changePercent={detail.changePercent} />
        <h3 className="fx-why-h">Vì sao có dự báo này?</h3>
        <ul className="fx-why">
          <li><span>Mô hình chỉ ước lượng <b>biên độ</b> giá có thể dao động tới ngày đáo hạn, không cho biết giá lên hay xuống.</span></li>
          <li><span>Dải giá {Math.round((t5?.range?.coverage ?? t2?.range?.coverage ?? 0.8) * 100)}%: khoảng 8/10 lần, giá đóng cửa ngày đáo hạn nằm trong dải này; tính trên giá đóng cửa phiên dữ liệu của dự báo.</span></li>
          <li><span>Tin tức gần đây và cờ rủi ro trong tin được đưa vào làm bối cảnh (dòng tin dưới mỗi kỳ hạn).</span></li>
        </ul>
        <p className="small muted">{RANGE_CAPTION}</p>
      </>}
    </section>

    {canWatch && !external && <section className="fx-ctx-sec"><h3>Cảnh báo giá <a href="/alerts" onClick={(event) => { event.preventDefault(); navigate('/alerts'); }}>Quy tắc</a></h3>
      <form className="fx-alert" onSubmit={createAlert}>
        <select value={alertForm.condition} onChange={(event) => setAlertForm({ ...alertForm, condition: event.target.value })} aria-label="Điều kiện"><option value="price_above">Vượt lên trên</option><option value="price_below">Giảm xuống dưới</option></select>
        <input inputMode="decimal" value={alertForm.target} onChange={(event) => setAlertForm({ ...alertForm, target: event.target.value })} placeholder={px(price)} aria-label="Giá mục tiêu, nghìn đồng" />
        <button className="btn" type="submit" disabled={busy}>Đặt</button>
      </form>
      <p className="small muted">Giá nghìn đồng, so với giá đóng cửa.</p>
    </section>}

    {canChat && <section className="fx-ctx-sec"><h3>Hỏi đáp</h3>
      <p className="small muted">Hỏi trợ lý về {selected}: tin tức gần đây, ý nghĩa mức biến động, dải giá…</p>
      <button type="button" className="btn" onClick={() => navigate(`/chat?symbol=${encodeURIComponent(selected)}`)}><Icon name="chat" />Mở Chat hỏi đáp</button>
    </section>}
    <div className="fx-ctx-sec"><Disclaimer /></div>
  </aside>;
}

export function FocusShell({ children }) {
  const { user, logout } = useAuth();
  const [more, setMore] = useState(false);
  const [panes, setPanes] = useState(readPanes);
  const { modal } = useSymbolFocus();
  const canSymbols = hasCapability(user.role, 'symbols.read');
  const canWatch = hasCapability(user.role, 'watchlist.manage.self');
  const canChat = hasCapability(user.role, 'chat.use.self');
  useEffect(() => { if (canSymbols) api.market.symbols().then((result) => rememberSymbols(result.items)).catch(() => {}); }, [canSymbols]);
  // The watchlist column streams prices on every page, so the board stays live for the whole session.
  useEffect(() => (canSymbols ? liveBoard.retain() : undefined), [canSymbols]);
  const togglePane = useCallback((key) => setPanes((current) => {
    const next = { ...current, [key]: !current[key] };
    try { localStorage.setItem(PANES_KEY, JSON.stringify(next)); } catch { /* not remembered */ }
    return next;
  }), []);
  // "/" jumps to the symbol search, as on most trading terminals; "[" and "]" fold the side columns.
  useEffect(() => {
    const onKey = (event) => {
      if (typing(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === '/') { event.preventDefault(); document.getElementById('q')?.focus(); }
      else if (canSymbols && event.key === '[') togglePane('wl');
      else if (canSymbols && event.key === ']') togglePane('ctx');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [canSymbols, togglePane]);

  const pathname = window.location.pathname;
  const items = NAV.filter((item) => item.allow(user.role));
  const groups = [...new Set(items.map((item) => item.group))];
  const admin = !canSymbols;
  const tabs = admin
    ? [['/admin', 'Quản trị', 'shield'], ['/settings', 'Cài đặt', 'gear']]
    : [['/overview', 'Tổng quan', 'home'], ['/board', 'Bảng giá', 'board'], ['/watchlist', 'Watchlist', 'star'], ['/portfolio', 'Portfolio', 'pie'], [null, 'Thêm', 'more']];
  const go = (path) => { setMore(false); navigate(path); window.scrollTo(0, 0); };

  return <>
    <div className={`fx-app${canSymbols ? `${panes.wl ? '' : ' wl-off'}${panes.ctx ? '' : ' ctx-off'}` : ' no-market'}`}>
      <nav className="fx-rail" aria-label="Điều hướng chính">
        <a className="fx-logo" href="/overview" onClick={(event) => { event.preventDefault(); go(admin ? '/admin' : '/overview'); }} aria-label="StockSense VN, trang chính" data-tip="StockSense VN">SS</a>
        {groups.map((group, index) => <div className="fx-rail-grp" key={group} role="group" aria-label={group}>
          {index > 0 && <hr />}
          {items.filter((item) => item.group === group).map((item) => <button key={item.label} type="button" className="fx-rail-btn" aria-label={item.label}
            aria-current={item.path && isActive(item, pathname) ? 'page' : undefined} disabled={!item.path} data-tip={item.tag ? `${item.label} · ${item.tag}` : item.label}
            onClick={() => item.path && go(item.path)} {...(item.path === '/board' ? prefetchBoard : {})}><Icon name={item.icon} /></button>)}
        </div>)}
        <div className="fx-rail-bottom"><ThemeToggle /><button type="button" className="fx-rail-btn" data-tip="Đăng xuất" aria-label="Đăng xuất" onClick={logout}><Icon name="logout" /></button></div>
      </nav>
      {canSymbols && panes.wl && <WatchRail canWatch={canWatch} />}
      <div className="fx-center">
        <header className="top">
          {canSymbols && <PaneToggle side="left" open={panes.wl} onToggle={() => togglePane('wl')} />}
          <DataStatus />
          <div className="grow" />
          {canSymbols && <SymbolSearch />}
          {hasCapability(user.role, 'alerts.inbox.read.self') && <AlertBell />}
          <div className="fx-user"><b>{user.full_name || user.email}</b><small>{ROLE_LABELS[user.role]}</small></div>
          {canSymbols && <PaneToggle side="right" open={panes.ctx} onToggle={() => togglePane('ctx')} />}
        </header>
        {children}
      </div>
      {canSymbols && panes.ctx && <ContextPanel canWatch={canWatch} canChat={canChat} />}
    </div>
    <div className={`more-sheet ${more ? 'open' : ''}`}>
      {items.filter((item) => item.path && !tabs.some(([path]) => path === item.path)).map((item) => <button key={item.label} className="nav" type="button" onClick={() => go(item.path)}><Icon name={item.icon} /><span>{item.label}</span></button>)}
      <button className="nav" type="button" onClick={() => { const next = currentTheme() === 'dark' ? 'light' : 'dark'; setTheme(next); setMore(false); }}><Icon name="moon" /><span>Sáng / Tối</span></button>
      <button className="nav" type="button" onClick={logout}><Icon name="logout" /><span>Đăng xuất</span></button>
    </div>
    <NoticeToast />
    <nav className="bottombar" style={admin ? { gridTemplateColumns: '1fr 1fr' } : undefined} aria-label="Điều hướng nhanh">
      {tabs.map(([path, label, icon]) => <button key={label} type="button" className={path && (pathname === path || pathname.startsWith(`${path}/`)) ? 'on' : ''} onClick={() => (path ? go(path) : setMore(!more))}><Icon name={icon} /><span>{label}</span></button>)}
    </nav>
    {modal && <Suspense fallback={<div className="fx-modal-back"><div className="fx-modal fx-modal-loading">Đang mở {modal}…</div></div>}><SymbolQuickView symbol={modal} /></Suspense>}
  </>;
}
