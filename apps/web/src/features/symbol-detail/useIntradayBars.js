import { useEffect, useState } from 'react';
import { api } from '../../api/index.js';
import { applyTick, inTradingSession, isIntraday } from '@stocksense/core/intraday';
import { liveBoard } from '../price-board/liveBoardStore.js';

const IDLE = { bars: null, error: '', version: 0 };
// During the session the candles are re-read from DNSE this often, to correct anything the tick folding missed.
const RESYNC_MS = 30_000;

// Intraday candles of a symbol (latest session plus warm-up, from DNSE through the API), kept live: every trade seen
// on the price board stream (every few seconds) moves the last candle or opens the next one, and a periodic re-read
// keeps them aligned with DNSE. `version` changes only when the first history arrives (the chart rebuilds then);
// ticks and re-reads only move `bars`.
export function useIntradayBars(symbol, resolution) {
  const key = `${symbol}:${resolution}`;
  const [state, setState] = useState({ key: null, ...IDLE });

  useEffect(() => {
    if (!symbol || !isIntraday(resolution)) return undefined;
    let active = true;
    let bars = null;
    let lastTotal = null;
    const publish = () => setState((current) => (current.key === key ? { ...current, bars, error: '' } : current));
    setState({ key, ...IDLE });

    api.symbols.intraday(symbol, resolution).then((result) => {
      if (!active) return;
      bars = result.items;
      lastTotal ??= liveBoard.getSnapshot().board?.rows.get(symbol)?.volume ?? null;
      setState((current) => ({ key, bars, error: '', version: current.version + 1 }));
    }, (error) => { if (active) setState({ key, ...IDLE, bars: [], error: error.message || 'Không tải được dữ liệu trong phiên.' }); });

    const resync = window.setInterval(() => {
      if (!bars || !inTradingSession() || document.visibilityState === 'hidden') return;
      api.symbols.intraday(symbol, resolution).then((result) => {
        if (!active || !result.items.length) return;
        bars = result.items;
        lastTotal = liveBoard.getSnapshot().board?.rows.get(symbol)?.volume ?? lastTotal;
        publish();
      }, () => {}); // keep the live candles; the next re-read tries again
    }, RESYNC_MS);

    const release = liveBoard.retain();
    const stop = liveBoard.onUpdate((update) => {
      const row = update.rows.find((item) => item.symbol === symbol);
      if (!row) return;
      if (!bars) { lastTotal = row.volume ?? lastTotal; return; }
      const time = Math.floor((Date.parse(update.updatedAt) || Date.now()) / 1000);
      const next = applyTick(bars, { time, price: row.price, totalVolume: row.volume }, resolution, lastTotal);
      lastTotal = next.lastTotal;
      if (next.bars === bars) return;
      bars = next.bars;
      publish();
    });
    return () => { active = false; window.clearInterval(resync); stop(); release(); };
  }, [key, symbol, resolution]);

  return state.key === key ? state : IDLE;
}
