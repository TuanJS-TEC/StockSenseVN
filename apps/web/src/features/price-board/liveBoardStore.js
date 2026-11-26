import { useSyncExternalStore } from 'react';
import { api } from '../../api/index.js';
import { applyUpdate, fromSnapshot, toSnapshot } from './boardRows.js';

// App-wide electronic board, like the broker boards (SmartOne, FireAnt): the snapshot and the SSE stream outlive the
// price board page, so going back to it renders at once from memory while the stream keeps it current.
// - retain(): the board page (or a live chart) needs updates: load the snapshot, open the stream.
// - release (the function retain returns): the stream stays open KEEP_ALIVE_MS more for a quick return.
// - prefetch(): load the snapshot ahead (hovering the menu entry, idle overview page) without a stream.
// The last board is kept in sessionStorage when the tab is hidden, so a reload also paints at once, then refreshes.
const KEEP_ALIVE_MS = 3 * 60_000;
const PREFETCH_FRESH_MS = 30_000;
const STORAGE_KEY = 'stocksense:live-board';

function restore() {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? 'null');
    return saved?.rows ? fromSnapshot(saved) : null;
  } catch { return null; }
}

let state = { board: typeof window === 'undefined' ? null : restore(), error: '', loadedAt: 0, tracked: new Map() };
const listeners = new Set();
const updateListeners = new Set();
let users = 0;
let stopStream = null;
let stopTimer = null;
let loading = null;
let trackedAt = 0;

function set(patch) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}

function load() {
  loading ??= api.market.live()
    .then((snapshot) => set({ board: fromSnapshot(snapshot), error: '', loadedAt: Date.now() }),
      (error) => set({ error: error.message || 'Không tải được bảng giá.' }))
    .finally(() => { loading = null; });
  return loading;
}

// Symbols the database tracks (analysis flag, forecasts): the "Mã phân tích" tab and the • marks.
function loadTracked() {
  if (Date.now() - trackedAt < 60_000) return;
  trackedAt = Date.now();
  api.market.board().then((result) => set({ tracked: new Map(result.items.map((item) => [item.symbol, { analysisEnabled: item.analysisEnabled, forecasts: item.forecasts }])) }))
    .catch(() => { trackedAt = 0; });
}

function save() {
  if (!state.board) return;
  try { window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(toSnapshot(state.board))); } catch { /* storage full or blocked */ }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
}

export const liveBoard = {
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  getSnapshot: () => state,
  // Raw stream updates ({ updatedAt, rows }), for a chart that folds its symbol's trades into the last candle.
  onUpdate(fn) { updateListeners.add(fn); return () => updateListeners.delete(fn); },
  prefetch() {
    loadTracked();
    if (!stopStream && !loading && Date.now() - state.loadedAt > PREFETCH_FRESH_MS) load();
  },
  retain() {
    users += 1;
    clearTimeout(stopTimer);
    loadTracked();
    if (!stopStream) {
      // Events sent while no stream was open are lost: start from a fresh snapshot (the old board shows meanwhile).
      if (Date.now() - state.loadedAt > 2_000) load();
      let connected = false; // the first `open` follows the load above; later ones are reconnects that missed events
      stopStream = api.market.liveStream((update) => {
        set({ board: applyUpdate(state.board, update) });
        updateListeners.forEach((fn) => fn(update));
      }, () => { if (connected) load(); connected = true; });
    }
    let released = false;
    return () => {
      if (released) return;
      released = true;
      users -= 1;
      if (users === 0) stopTimer = setTimeout(() => { stopStream?.(); stopStream = null; }, KEEP_ALIVE_MS);
    };
  },
};

export function useLiveBoard() {
  return useSyncExternalStore(liveBoard.subscribe, liveBoard.getSnapshot);
}
