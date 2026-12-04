import { API_BASE_URL, download, request } from './client.js';
import { cached } from './cache.js';

const toQuery = (filters = {}) => new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value != null).map(([key, value]) => [key, String(value)]));

export const realApi = {
  auth: {
    me: () => request('/me'),
    login: ({ email, password }) => request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
    logout: () => request('/auth/logout', { method: 'POST' }),
    changePassword: ({ current_password, new_password }) => request('/auth/change-password', {
      method: 'POST', body: JSON.stringify({ current_password, new_password }),
    }),
    forgotPassword: (email) => request('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
    resetPassword: ({ token, new_password }) => request('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, new_password }) }),
    register: (payload) => request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
    verifyEmail: (token) => request('/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) }),
    resendVerification: (email) => request('/auth/resend-verification', { method: 'POST', body: JSON.stringify({ email }) }),
  },
  account: {
    upgradeToTrader: (payload) => request('/me/upgrade/trader', { method: 'POST', body: JSON.stringify(payload) }),
    downgradeToRetail: () => request('/me/downgrade/retail', { method: 'POST' }),
    requestAnalyst: (payload) => request('/me/role-requests', { method: 'POST', body: JSON.stringify(payload) }),
    myRoleRequests: () => request('/me/role-requests'),
    consents: () => request('/me/consents'),
    deleteAccount: (password) => request('/me', { method: 'DELETE', body: JSON.stringify({ password }) }),
  },
  market: {
    status: () => cached('market.status', 30_000, () => request('/market/status')),
    summary: () => request('/market/summary'),
    board: () => cached('market.board', 15_000, () => request('/market/board')),
    // Electronic board: every listed stock with bid/ask depth, plus index cards ({ updatedAt, vn30, indices, rows }).
    live: () => request('/market/live'),
    // Server-sent events: `board` carries { updatedAt, rows (changed only), indices? }. `open` also fires on
    // reconnects (missed events are lost), so onOpen should refetch the snapshot. Closed while the tab is hidden.
    liveStream(onUpdate, onOpen) {
      let source = null;
      const sync = () => {
        if (document.visibilityState === 'hidden') { source?.close(); source = null; return; }
        if (source) return;
        source = new EventSource(`${API_BASE_URL}/api/v1/market/live/stream`, { withCredentials: true });
        source.addEventListener('open', onOpen);
        source.addEventListener('board', (event) => onUpdate(JSON.parse(event.data)));
      };
      document.addEventListener('visibilitychange', sync);
      sync();
      return () => { document.removeEventListener('visibilitychange', sync); source?.close(); source = null; };
    },
    symbols: () => cached('market.symbols', 60_000, () => request('/symbols')),
    industries: () => request('/industries'),
    // NV1: forecast bands of the tracked symbols in VND (they change once a day, after the AI-Core batch).
    bands: () => cached('market.bands', 60_000, () => request('/market/bands')),
    // NV2: settlement calendar of a buy order placed now, with the bands on their target sessions.
    settlement: (symbol) => request(`/market/settlement?symbol=${encodeURIComponent(symbol)}`),
    pulseProfiles: () => cached('market.pulseProfiles', 300_000, () => request('/market/pulse-profiles')),
  },
  screener: {
    run: (filters) => request(`/screener?${toQuery(filters)}`),
    saved: () => request('/screener/saved-filters'),
    save: (payload) => request('/screener/saved-filters', { method: 'POST', body: JSON.stringify(payload) }),
    remove: (id) => request(`/screener/saved-filters/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  portfolio: {
    snapshot: () => request('/portfolio'),
    add: (payload) => request('/portfolio/transactions', { method: 'POST', body: JSON.stringify(payload) }),
    importMany: (transactions) => request('/portfolio/transactions/import', { method: 'POST', body: JSON.stringify({ transactions }) }),
    update: (id, payload) => request(`/portfolio/transactions/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    remove: (id) => request(`/portfolio/transactions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    clear: (confirm) => request('/portfolio', { method: 'DELETE', body: JSON.stringify({ confirm }) }),
  },
  plans: {
    calculate: (payload) => request('/plans/calc', { method: 'POST', body: JSON.stringify(payload) }),
    list: () => request('/plans'),
    create: (payload) => request('/plans', { method: 'POST', body: JSON.stringify(payload) }),
    updateStatus: (id, status) => request(`/plans/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    update: (id, payload) => request(`/plans/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    close: (id, payload) => request(`/plans/${encodeURIComponent(id)}/close`, { method: 'POST', body: JSON.stringify(payload) }),
    // NV2: where the levels sit against the bands (descriptions only) and the newest band for an open plan.
    bandPreview: (payload) => request('/plans/band-preview', { method: 'POST', body: JSON.stringify(payload) }),
    addBandSnapshot: (id) => request(`/plans/${encodeURIComponent(id)}/band-snapshots`, { method: 'POST' }),
  },
  journal: {
    list: (filters = {}) => request(`/journal?${toQuery({ limit: 50, ...filters })}`),
    update: (id, payload) => request(`/journal/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    createManual: (payload) => request('/journal', { method: 'POST', body: JSON.stringify(payload) }),
    stats: (period = 'month') => request(`/journal/stats?period=${encodeURIComponent(period)}`),
    habits: () => request('/journal/habits'),
  },
  profile: {
    get: () => request('/me/profile'),
    save: (payload) => request('/me/profile', { method: 'PUT', body: JSON.stringify(payload) }),
  },
  chat: {
    sessions: () => request('/chat/sessions'),
    beta: () => request('/chat/beta'),
    betaAsk: (content, contextSymbol = null) => request('/chat/beta/messages', { method: 'POST', body: JSON.stringify({ content, ...(contextSymbol ? { context: { symbol: contextSymbol } } : {}) }) }),
    createSession: (title = 'Cuộc trò chuyện mới') => request('/chat/sessions', { method: 'POST', body: JSON.stringify({ title }) }),
    messages: (sessionId, limit = 100) => request(`/chat/sessions/${encodeURIComponent(sessionId)}/messages?limit=${limit}`),
    // clientMessageId: one per press of Send, reused when the same question is sent again after a failure.
    sendMessage: (sessionId, content, contextSymbol = null, clientMessageId = null) => request(`/chat/sessions/${encodeURIComponent(sessionId)}/messages`, { method: 'POST', body: JSON.stringify({ content, ...(contextSymbol ? { context: { symbol: contextSymbol } } : {}), ...(clientMessageId ? { clientMessageId } : {}) }) }),
    deleteSession: (sessionId) => request(`/chat/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' }),
  },
  notifications: {
    getPreferences: () => request('/me/notification-preferences'),
    savePreferences: (payload) => request('/me/notification-preferences', { method: 'PUT', body: JSON.stringify(payload) }),
    channels: () => request('/notify/channels'),
    linkEmail: () => request('/notify/email/link', { method: 'POST' }),
    verifyEmail: (code) => request('/notify/email/verify', { method: 'POST', body: JSON.stringify({ code }) }),
    linkTelegram: () => request('/notify/telegram/link', { method: 'POST' }),
    test: (channel) => request(`/notify/channels/${encodeURIComponent(channel)}/test`, { method: 'POST' }),
    unlink: (channel) => request(`/notify/channels/${encodeURIComponent(channel)}`, { method: 'DELETE' }),
  },
  symbols: {
    detail: (symbol) => request(`/symbols/${encodeURIComponent(symbol)}`),
    // NV1: σ/β over 250 sessions and 15-minute volume marks for the session pulse (profile null until the worker ran).
    pulseProfile: (symbol) => cached(`pulse.${symbol}`, 300_000, () => request(`/symbols/${encodeURIComponent(symbol)}/pulse-profile`)),
    prices: (symbol, range = '6m') => request(`/symbols/${encodeURIComponent(symbol)}/prices?range=${encodeURIComponent(range)}`),
    // Intraday candles from DNSE: resolution 1, 5, 15, 30 (minutes) or 1H; { items: [{ time (unix s), open, high, low, close, volume }] }.
    intraday: (symbol, resolution) => request(`/symbols/${encodeURIComponent(symbol)}/intraday?resolution=${encodeURIComponent(resolution)}`),
    nlpNews: (symbol, { from, to } = {}) => request(`/symbols/${encodeURIComponent(symbol)}/nlp-news${from && to ? `?from=${from}&to=${to}` : ''}`),
    nlpNewsTimes: (symbol) => request(`/symbols/${encodeURIComponent(symbol)}/nlp-news/times`),
    // Past bands of the served model scored on their target session close: { modelVersion, items: [{ status: hit|miss|pending|no_base, ... }] }.
    forecastHistory: (symbol) => request(`/symbols/${encodeURIComponent(symbol)}/forecast-history`),
    // Server-sent events: `news` fires when this symbol's news changed. `open` also fires on automatic reconnects,
    // where events sent meanwhile are lost, so onUpdate runs on both. A non-2xx answer (expired session) ends the stream silently.
    // The stream is closed while the tab is hidden (many symbol pages would exhaust the browser's per-host HTTP/1.1
    // connection pool) and reopened when visible again; the `open` event then refetches what was missed.
    newsStream(symbol, onUpdate) {
      let source = null;
      const sync = () => {
        if (document.visibilityState === 'hidden') { source?.close(); source = null; return; }
        if (source) return;
        source = new EventSource(`${API_BASE_URL}/api/v1/symbols/${encodeURIComponent(symbol)}/nlp-news/stream`, { withCredentials: true });
        source.addEventListener('open', onUpdate);
        source.addEventListener('news', onUpdate);
      };
      document.addEventListener('visibilitychange', sync);
      sync();
      return () => { document.removeEventListener('visibilitychange', sync); source?.close(); source = null; };
    },
    historyCsv: (symbol, range = '6m') => download(`/symbols/${encodeURIComponent(symbol)}/history.csv?range=${encodeURIComponent(range)}`, `stocksense-${symbol}-history.csv`, 'text/csv'),
  },
  watchlist: {
    list: () => request('/watchlist'),
    add: (symbol, note = '') => request(`/watchlist/${encodeURIComponent(symbol)}`, { method: 'PUT', body: JSON.stringify({ note }) }),
    updateNote: (symbol, note) => request(`/watchlist/${encodeURIComponent(symbol)}`, { method: 'PATCH', body: JSON.stringify({ note }) }),
    remove: (symbol) => request(`/watchlist/${encodeURIComponent(symbol)}`, { method: 'DELETE' }),
  },
  alerts: {
    rules: () => request('/alert-rules'),
    createRule: (payload) => request('/alert-rules', { method: 'POST', body: JSON.stringify(payload) }),
    updateRule: (id, payload) => request(`/alert-rules/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    deleteRule: (id) => request(`/alert-rules/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    list: () => request('/alerts?limit=50'),
    markRead: (id) => request(`/alerts/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ read: true }) }),
    markAllRead: () => request('/alerts/read-all', { method: 'POST' }),
    unreadCount: () => request('/alerts/unread-count'),
  },
  reports: {
    symbol: (symbol) => download(`/reports/symbols/${encodeURIComponent(symbol)}.pdf`, `stocksense-${symbol}.pdf`),
    portfolio: () => download('/reports/portfolio.pdf', 'stocksense-portfolio.pdf'),
    plan: (id, symbol = 'plan') => download(`/reports/plans/${encodeURIComponent(id)}.pdf`, `stocksense-plan-${symbol}.pdf`),
    journal: (period = {}) => download(`/reports/journal.pdf?${toQuery(period)}`, 'stocksense-journal.pdf'),
  },
  admin: {
    users: {
      list: ({ q = '' } = {}) => request(`/admin/users?q=${encodeURIComponent(q)}`),
      create: (payload) => request('/admin/users', { method: 'POST', body: JSON.stringify(payload) }),
      update: (id, payload) => request(`/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),
      resetPassword: (id) => request(`/admin/users/${encodeURIComponent(id)}/reset-password`, { method: 'POST' }),
      revokeSessions: (id) => request(`/admin/users/${encodeURIComponent(id)}/revoke-sessions`, { method: 'POST' }),
    },
    audit: ({ limit = 50, cursor, eventType, from, to, actor, target } = {}) =>
      request(`/admin/audit?${toQuery({ limit, cursor, event_type: eventType, from, to, actor, target })}`),
    ingestionRuns: () => request('/admin/ingestion-runs?limit=50'),
    notifications: () => request('/admin/notifications?limit=50'),
    opsEvents: () => request('/admin/ops-events?limit=50'),
    chatLog: ({ status = '' } = {}) => request(`/admin/chat-log?limit=200&status=${encodeURIComponent(status)}`),
    jobs: () => request('/admin/jobs'),
    enqueueJob: (job) => request(`/admin/jobs/${encodeURIComponent(job)}/run`, { method: 'POST' }),
    roleRequests: {
      list: (status) => request(`/admin/role-requests${status ? `?status=${encodeURIComponent(status)}` : ''}`),
      approve: (id) => request(`/admin/role-requests/${encodeURIComponent(id)}/approve`, { method: 'POST' }),
      reject: (id, note) => request(`/admin/role-requests/${encodeURIComponent(id)}/reject`, { method: 'POST', body: JSON.stringify({ note }) }),
    },
  },
};
