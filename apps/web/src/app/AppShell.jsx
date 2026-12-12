import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import { api } from '../api/index.js';
import { ROLE_LABELS, hasCapability } from '@stocksense/core/access';
import { navigate } from './navigation.js';
import { rememberSymbols } from './symbolAccess.js';
import { Icon } from './icons.jsx';
import { AlertBell, ChatFab, NAV, NoticeToast, PriceTicker, SymbolSearch, WorldClock, isActive, prefetchBoard } from './shellParts.jsx';
import { UI_FOCUS } from './uiTheme.js';
import { FocusShell } from './FocusShell.jsx';

function ClassicShell({ children }) {
  const { user, logout } = useAuth();
  const [more, setMore] = useState(false);
  useEffect(() => { if (hasCapability(user.role, 'symbols.read')) api.market.symbols().then((result) => rememberSymbols(result.items)).catch(() => {}); }, [user.role]);
  const pathname = window.location.pathname;
  const items = NAV.filter((item) => item.allow(user.role));
  const groups = [...new Set(items.map((item) => item.group))];
  const admin = !hasCapability(user.role, 'symbols.read');
  const tabs = admin
    ? [['/admin', 'Quản trị', 'shield'], ['/settings', 'Cài đặt', 'gear']]
    : [['/overview', 'Tổng quan', 'home'], ['/watchlist', 'Watchlist', 'star'], ['/portfolio', 'Portfolio', 'pie'], ['/plans', 'Trade Plan', 'target'], [null, 'Thêm', 'more']];
  const go = (path) => { setMore(false); navigate(path); window.scrollTo(0, 0); };

  return <>
    <div className="app">
      <aside className="side">
        <a className="brand" href="/overview" onClick={(event) => { event.preventDefault(); go(admin ? '/admin' : '/overview'); }} aria-label="StockSense VN, trang chính">
          <div className="brand-mark"><img src="/logo.svg" alt="" /></div><div><b>StockSense VN</b><small>IDSS · dự báo T+2 / T+5</small></div>
        </a>
        {groups.map((group) => <div className="navgrp" key={group}><h3>{group}</h3>
          {items.filter((item) => item.group === group).map((item) => <button key={item.label} type="button" className={`nav ${item.path && isActive(item, pathname) ? 'on' : ''}`}
            disabled={!item.path} title={item.path ? '' : 'Cần mô hình AI, sẽ triển khai ở giai đoạn sau'} onClick={() => item.path && go(item.path)}
            {...(item.path === '/board' ? prefetchBoard : {})}>
            <Icon name={item.icon} /><span>{item.label}</span>{item.tag && <span className="tag">{item.tag}</span>}
          </button>)}
        </div>)}
        <div className="side-foot">
          <div><b style={{ color: 'var(--ink)' }}>{user.full_name || user.email}</b><br />{ROLE_LABELS[user.role]}</div>
          <button className="btn sm" type="button" onClick={logout}>Đăng xuất</button>
        </div>
      </aside>
      <div className="main">
        <header className="top">
          <WorldClock />
          <PriceTicker />
          {hasCapability(user.role, 'symbols.read') && <SymbolSearch />}
          {hasCapability(user.role, 'alerts.inbox.read.self') && <AlertBell />}
        </header>
        {children}
      </div>
    </div>
    <div className={`more-sheet ${more ? 'open' : ''}`}>
      {items.filter((item) => item.path && !['/overview', '/watchlist', '/portfolio', '/plans'].includes(item.path)).map((item) => <button key={item.label} className="nav" type="button" onClick={() => go(item.path)} {...(item.path === '/board' ? prefetchBoard : {})}><Icon name={item.icon} /><span>{item.label}</span></button>)}
      <button className="nav" type="button" onClick={logout}>Đăng xuất</button>
    </div>
    <NoticeToast />
    {hasCapability(user.role, 'chat.use.self') && pathname !== '/chat' && <ChatFab />}
    <nav className="bottombar" style={admin ? { gridTemplateColumns: '1fr 1fr' } : undefined} aria-label="Điều hướng nhanh">
      {tabs.map(([path, label, icon]) => <button key={label} type="button" className={path && (pathname === path || pathname.startsWith(`${path}/`)) ? 'on' : ''} onClick={() => (path ? go(path) : setMore(!more))}><Icon name={icon} /><span>{label}</span></button>)}
    </nav>
  </>;
}

export const AppShell = UI_FOCUS ? FocusShell : ClassicShell;
