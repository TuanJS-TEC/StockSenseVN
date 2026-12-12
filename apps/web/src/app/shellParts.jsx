import { useEffect, useRef, useState } from 'react';
import { api } from '../api/index.js';
import { hasCapability } from '@stocksense/core/access';
import { navigate } from './navigation.js';
import { openSymbol } from './symbolAccess.js';
import { Icon } from './icons.jsx';
import { liveBoard } from '../features/price-board/liveBoardStore.js';
import { ChatPage } from '../features/chat/ChatPage.jsx';

// Pieces shared by the classic sidebar layout (AppShell) and the focus layout (FocusShell).
export const ADMIN_CAPABILITIES = ['admin.users.manage', 'admin.jobs.read', 'admin.notifications.read', 'admin.ops-events.read', 'admin.chat-log.read.redacted'];
export const canAdmin = (role) => ADMIN_CAPABILITIES.some((capability) => hasCapability(role, capability));

// Navigation grouped as in the HTML prototype. `match` lists the routes that keep the item highlighted.
export const NAV = [
  { group: 'Thị trường', label: 'Tổng quan', icon: 'home', path: '/overview', match: ['/', '/overview', '/symbols/'], allow: (role) => hasCapability(role, 'symbols.read') },
  { group: 'Thị trường', label: 'Bảng giá', icon: 'board', path: '/board', allow: (role) => hasCapability(role, 'symbols.read') },
  { group: 'Thị trường', label: 'Screener', icon: 'filter', path: '/screener', allow: (role) => hasCapability(role, 'screener.read') },
  { group: 'Thị trường', label: 'Watchlist & cảnh báo', icon: 'star', path: '/watchlist', match: ['/watchlist', '/alerts'], allow: (role) => hasCapability(role, 'watchlist.manage.self') },
  { group: 'Của tôi', label: 'Portfolio', icon: 'pie', path: '/portfolio', allow: (role) => hasCapability(role, 'portfolio.manage.self') },
  { group: 'Của tôi', label: 'Trade Plan', icon: 'target', path: '/plans', allow: (role) => hasCapability(role, 'plans.manage.self') },
  { group: 'Của tôi', label: 'Journal', icon: 'book', path: '/journal', allow: (role) => hasCapability(role, 'journal.read.self') },
  { group: 'Hỗ trợ', label: 'Chat hỏi đáp', icon: 'chat', path: '/chat', allow: (role) => hasCapability(role, 'chat.use.self') },
  { group: 'Hệ thống', label: 'Quản trị', icon: 'shield', path: '/admin', match: ['/admin'], allow: canAdmin },
  { group: 'Hệ thống', label: 'Cài đặt', icon: 'gear', path: '/settings', match: ['/settings'], allow: () => true },
];

// Pointing at "Bảng giá" (mouse, keyboard focus, touch) starts loading the board before the click lands.
export const prefetchBoard = { onMouseEnter: liveBoard.prefetch, onFocus: liveBoard.prefetch, onTouchStart: liveBoard.prefetch };

const dateTime = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
export const isActive = (item, pathname) => (item.match ?? [item.path]).some((prefix) => prefix === pathname || (prefix.length > 1 && pathname.startsWith(prefix)));

// Header clock: Vietnam time large, major market cities scrolling, every IANA time zone in the drop-down.
const CITIES = [['New York', 'America/New_York'], ['Chicago', 'America/Chicago'], ['Los Angeles', 'America/Los_Angeles'], ['São Paulo', 'America/Sao_Paulo'],
  ['London', 'Europe/London'], ['Frankfurt', 'Europe/Berlin'], ['Paris', 'Europe/Paris'], ['Moskva', 'Europe/Moscow'], ['Dubai', 'Asia/Dubai'],
  ['Mumbai', 'Asia/Kolkata'], ['Singapore', 'Asia/Singapore'], ['Thượng Hải', 'Asia/Shanghai'], ['Hồng Kông', 'Asia/Hong_Kong'],
  ['Seoul', 'Asia/Seoul'], ['Tokyo', 'Asia/Tokyo'], ['Sydney', 'Australia/Sydney']];
const clockFormats = new Map();
function clockAt(date, timeZone, seconds = false) {
  const key = `${timeZone}|${seconds}`;
  if (!clockFormats.has(key)) clockFormats.set(key, new Intl.DateTimeFormat('vi-VN', { timeZone, hour: '2-digit', minute: '2-digit', second: seconds ? '2-digit' : undefined, weekday: seconds ? undefined : 'short', hourCycle: 'h23' }));
  return clockFormats.get(key).format(date);
}
const offsetFormats = new Map();
const offsetOf = (date, timeZone) => {
  if (!offsetFormats.has(timeZone)) offsetFormats.set(timeZone, new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'shortOffset' }));
  return offsetFormats.get(timeZone).formatToParts(date).find((part) => part.type === 'timeZoneName')?.value ?? '';
};

export function WorldClock() {
  const [now, setNow] = useState(() => new Date());
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(id); }, []);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (!ref.current?.contains(event.target)) setOpen(false); };
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const zones = open ? Intl.supportedValuesOf('timeZone') : [];
  const items = CITIES.map(([city, zone]) => <span key={zone}><b>{city}</b> <span className="num">{clockAt(now, zone)}</span></span>);
  return <div className="datastat world-clock" ref={ref}>
    <time className="wc-now num" dateTime={now.toISOString()} title="Giờ Việt Nam (GMT+7)">{clockAt(now, 'Asia/Ho_Chi_Minh', true)}</time>
    <div className="wc-marq" aria-label="Giờ các thành phố lớn"><div className="wc-track"><div>{items}</div><div aria-hidden="true">{items}</div></div></div>
    <button type="button" className="wc-more" aria-expanded={open} aria-label="Giờ mọi múi giờ trên thế giới" onClick={() => setOpen(!open)}><Icon name="sort-desc" /></button>
    {open && <div className="pop wc-pop" role="dialog" aria-label="Giờ trên thế giới">
      {zones.map((zone) => <div key={zone}><span>{zone.replace(/_/g, ' ')}</span><small>{offsetOf(now, zone)}</small><b className="num">{clockAt(now, zone)}</b></div>)}
    </div>}
  </div>;
}

// Gold and fuel prices scrolling next to the clock. A price that is not from today shows its date (fuel changes weekly).
const decimal = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const tickerPrice = (value, unit) => decimal.format(unit === 'VND/lượng' ? value / 1e6 : value);
const TICKER_UNITS = { 'VND/lượng': 'tr/lượng', 'VND/lít': 'đ/lít', 'VND/kg': 'đ/kg' };
export function PriceTicker() {
  const [data, setData] = useState(null);
  useEffect(() => {
    let active = true;
    const load = () => api.market.commodities().then((result) => { if (active) setData(result); }).catch(() => {});
    load();
    const timer = window.setInterval(load, 600_000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  if (!data?.items.length) return <div className="grow" />;
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
  const items = data.items.map(({ key, label, unit, buy, price, change, date }) => <span key={key}><b>{label}</b>{' '}
    <span className="num">{buy ? `${tickerPrice(buy, unit)} – ` : ''}{tickerPrice(price, unit)}</span> {TICKER_UNITS[unit] ?? unit}
    {change ? <span className={`num ${change > 0 ? 'wc-up' : 'wc-down'}`}> {change > 0 ? '▲' : '▼'}{tickerPrice(Math.abs(change), unit)}</span> : null}
    {date !== today && ` (${date.slice(8)}/${date.slice(5, 7)})`}</span>);
  const title = `Giá vàng (mua – bán) và xăng dầu. Nguồn: ${data.source}${data.updatedAt ? `, cập nhật ${dateTime.format(new Date(data.updatedAt))}` : ''}`;
  return <div className="wc-marq price-ticker" role="group" aria-label={title} title={title}><div className="wc-track"><div>{items}</div><div aria-hidden="true">{items}</div></div></div>;
}

// FR-M5-05: bell with unread counter and a popover of the latest alerts.
export function AlertBell() {
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const ref = useRef(null);
  useEffect(() => {
    let active = true;
    const load = () => api.alerts.unreadCount().then((result) => { if (active) setUnread(result.unread); }).catch(() => {});
    load();
    const timer = window.setInterval(load, 60_000);
    window.addEventListener('stocksense:alerts-changed', load);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('stocksense:alerts-changed', load); };
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    api.alerts.list().then((result) => setItems(result.items.slice(0, 5))).catch(() => setItems([]));
    const close = (event) => { if (!ref.current?.contains(event.target)) setOpen(false); };
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const changed = () => window.dispatchEvent(new Event('stocksense:alerts-changed'));
  async function readAll() { await api.alerts.markAllRead().catch(() => {}); setItems((current) => current.map((item) => ({ ...item, read_at: item.read_at ?? new Date().toISOString() }))); changed(); }
  async function openAlert(alert) {
    if (!alert.read_at) await api.alerts.markRead(alert.id).catch(() => {});
    changed(); setOpen(false);
    if (!alert.plan_id && alert.alert_type !== 'job_failed' && alert.symbol) openSymbol(alert.symbol);
    else navigate(alert.plan_id ? '/plans' : alert.alert_type === 'job_failed' ? '/admin/ops-events' : '/alerts');
  }
  return <div style={{ position: 'relative' }} ref={ref}>
    <button className="iconbtn" type="button" onClick={() => setOpen(!open)} aria-label={`Thông báo, ${unread} chưa đọc`} aria-expanded={open}><Icon name="bell" />{unread > 0 && <span className="badge">{unread > 99 ? '99+' : unread}</span>}</button>
    {open && <div className="pop" role="dialog" aria-label="Cảnh báo">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px' }}><b>Cảnh báo</b><button className="btn sm" type="button" disabled={!unread} onClick={readAll}>Đánh dấu đã đọc</button></div>
      {items.map((alert) => <div className={`it ${alert.read_at ? '' : 'unread'}`} key={alert.id} role="button" tabIndex={0} onClick={() => openAlert(alert)} onKeyDown={(event) => { if (event.key === 'Enter') openAlert(alert); }}>
        <span style={{ width: 8, height: 8, borderRadius: '50%', marginTop: 6, flex: 'none', background: alert.read_at ? 'transparent' : 'var(--accent)' }} />
        <div><div>{alert.title}</div><div className="small muted num">{dateTime.format(new Date(alert.created_at))}</div></div>
      </div>)}
      {!items.length && <p className="small muted" style={{ padding: '6px 10px' }}>Chưa có cảnh báo nào.</p>}
      <div style={{ padding: '6px 10px' }}><button className="btn sm" type="button" onClick={() => { setOpen(false); navigate('/alerts'); }}>Xem tất cả và quy tắc</button></div>
    </div>}
  </div>;
}

// Clicking the box opens suggestions from the cached symbol list (code or name match); Enter still opens any typed code.
export function SymbolSearch() {
  const [value, setValue] = useState('');
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    api.market.symbols().then((result) => setItems(result.items)).catch(() => setItems([]));
    const close = (event) => { if (!ref.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const query = value.trim().toUpperCase();
  const matches = items.filter((item) => !query || item.symbol.includes(query) || item.name?.toUpperCase().includes(query)).slice(0, 8);
  function pick(item) { openSymbol(item.symbol, item.analysisEnabled); setValue(''); setOpen(false); }
  function submit(event) {
    if (event.key === 'Escape') { setOpen(false); return; }
    if (event.key !== 'Enter') return;
    if (/^[A-Z0-9.-]{1,12}$/.test(query)) { openSymbol(query); setValue(''); setOpen(false); }
  }
  return <label className="search" ref={ref} onClick={() => setOpen(true)}><Icon name="search" /><input id="q" value={value} onChange={(event) => { setValue(event.target.value); setOpen(true); }} onKeyDown={submit} placeholder="Tìm mã, ví dụ FPT" autoComplete="off" aria-label="Tìm mã cổ phiếu" aria-expanded={open && matches.length > 0} />
    {open && matches.length > 0 && <div className="search-suggest" role="listbox" aria-label="Gợi ý mã cổ phiếu">
      {matches.map((item) => <span key={item.symbol} role="option" aria-selected="false" tabIndex={-1} onClick={(event) => { event.preventDefault(); event.stopPropagation(); pick(item); }}><b className="num">{item.symbol}</b><small>{item.name}</small></span>)}
    </div>}
  </label>;
}

// Short notice raised by openSymbol for display-only symbols.
export function NoticeToast() {
  const [message, setMessage] = useState('');
  useEffect(() => {
    let timer;
    const show = (event) => { setMessage(event.detail.message); window.clearTimeout(timer); timer = window.setTimeout(() => setMessage(''), 4000); };
    window.addEventListener('stocksense:notice', show);
    return () => { window.clearTimeout(timer); window.removeEventListener('stocksense:notice', show); };
  }, []);
  if (!message) return null;
  return <div className="toast" role="status" aria-live="polite"><span>{message}</span><button type="button" className="btn sm" onClick={() => setMessage('')} aria-label="Đóng thông báo"><Icon name="close" /></button></div>;
}

// Round quick-chat button in the corner of every page; the panel is the chat page's own conversation (compact).
export function ChatFab() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  return <>
    {open && <div className="chat-fab-panel" role="dialog" aria-label="Chat nhanh">
      <div className="chat-fab-head"><b>Chat nhanh</b>
        <button type="button" className="text-button" onClick={() => { setOpen(false); navigate('/chat'); }}>Mở toàn trang</button>
        <button type="button" className="chat-fab-close" aria-label="Đóng chat nhanh" onClick={() => setOpen(false)}><Icon name="close" /></button></div>
      <ChatPage compact />
    </div>}
    <button type="button" className="chat-fab" aria-label={open ? 'Đóng chat nhanh' : 'Mở chat nhanh'} aria-expanded={open} onClick={() => setOpen(!open)}><Icon name={open ? 'close' : 'chat'} /></button>
  </>;
}
