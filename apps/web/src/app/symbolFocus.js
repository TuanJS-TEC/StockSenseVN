import { useSyncExternalStore } from 'react';

// Focus layout: the symbol shown in the context column (`selected`) and the symbol whose detail pop-up is open
// (`modal`). Kept outside React so any page, the search box or an alert can select or open a symbol.
const SELECTED_KEY = 'ss-selected';
let state = { selected: readSelected(), modal: null };
const listeners = new Set();

function readSelected() {
  try { return sessionStorage.getItem(SELECTED_KEY); } catch { return null; }
}

function set(patch) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

export const symbolFocus = {
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  getSnapshot: () => state,
};

export function useSymbolFocus() {
  return useSyncExternalStore(symbolFocus.subscribe, symbolFocus.getSnapshot);
}

export function selectSymbol(symbol) {
  if (state.selected === symbol) return;
  set({ selected: symbol });
  try { sessionStorage.setItem(SELECTED_KEY, symbol); } catch { /* not remembered */ }
}

export function showSymbolModal(symbol) {
  selectSymbol(symbol);
  set({ modal: symbol });
}

export function closeSymbolModal() {
  if (state.modal) set({ modal: null });
}

// The context column is only shown on wide screens (see focus.css) and when the user has not collapsed it; otherwise a
// single click opens the pop-up.
export const contextColumnVisible = () => (document.querySelector('.fx-ctx')?.getClientRects().length ?? 0) > 0;
