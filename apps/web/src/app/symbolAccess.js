import { NOT_ANALYSED } from '@stocksense/core/symbol-groups';
import { navigate } from './navigation.js';
import { UI_FOCUS } from './uiTheme.js';
import { contextColumnVisible, selectSymbol, showSymbolModal } from './symbolFocus.js';

// Group logic and the notice text live in packages/core so the mobile app uses the same rules and wording.
export { NOT_ANALYSED, SYMBOL_GROUPS, inGroup } from '@stocksense/core/symbol-groups';

// symbol -> analysisEnabled, filled by the app shell so pages without that flag (watchlist, search) can check it.
let analysis = new Map();
export function rememberSymbols(items) {
  analysis = new Map(items.map((item) => [item.symbol, item.analysisEnabled !== false]));
}

export function showNotice(message) {
  window.dispatchEvent(new CustomEvent('stocksense:notice', { detail: { message } }));
}

// Every symbol opens the detail page (chart, indicators, news); only the forecasts are reserved for model symbols.
// VITE_NON_MODEL_CHART=false restores the earlier rule: display-only symbols raise a notice instead of opening.
export const NON_MODEL_CHART = import.meta.env.VITE_NON_MODEL_CHART !== 'false';

// Unknown codes still open so the detail view can report "not found". The focus layout shows the detail in a
// pop-up over the current page (like SmartOne); the classic layout navigates to the detail page.
export function openSymbol(symbol, analysisEnabled) {
  const code = symbol.toUpperCase();
  if (!NON_MODEL_CHART && (analysisEnabled ?? analysis.get(code)) === false) { showNotice(`${code}: ${NOT_ANALYSED}.`); return false; }
  if (UI_FOCUS) showSymbolModal(code); else navigate(`/symbols/${code}`);
  return true;
}

// A single click on a row: in the focus layout it selects the symbol for the context column (when that column is
// on screen); everywhere else it opens the symbol as before.
export function pickSymbol(symbol, analysisEnabled) {
  if (UI_FOCUS && contextColumnVisible()) { selectSymbol(symbol.toUpperCase()); return true; }
  return openSymbol(symbol, analysisEnabled);
}
