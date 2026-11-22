// Intraday candles (1, 5, 15, 30 minutes, 1 hour): bucket arithmetic and live ticks folded into the last candle.
// Times are unix seconds; Vietnam (UTC+7) is a whole number of hours from UTC, so every bucket aligns in both.
export const INTRADAY_SECONDS = { 1: 60, 5: 300, 15: 900, 30: 1800, '1H': 3600 };
export const VN_OFFSET_SECONDS = 7 * 3600;

export const isIntraday = (resolution) => Object.hasOwn(INTRADAY_SECONDS, resolution);

export function bucketStart(time, resolution) {
  const size = INTRADAY_SECONDS[resolution];
  return Math.floor(time / size) * size;
}

// Folds a board quote ({ time, price, totalVolume }, totalVolume = the day's cumulative volume) into the candles.
// Only a trade (a rise of the cumulative volume) moves them, so bid/ask-only changes and the lunch break add no
// empty candles; the first quote seen just records the volume it starts counting from.
export function applyTick(bars, tick, resolution, lastTotal = null) {
  const total = tick.totalVolume ?? lastTotal;
  const traded = lastTotal != null && tick.totalVolume != null ? tick.totalVolume - lastTotal : 0;
  if (!bars.length || !(tick.price > 0) || traded <= 0) return { bars, lastTotal: total };
  const start = bucketStart(tick.time, resolution);
  const last = bars.at(-1);
  if (start < last.time) return { bars, lastTotal: total }; // older than the newest candle
  if (start > last.time) return { bars: [...bars, { time: start, open: tick.price, high: tick.price, low: tick.price, close: tick.price, volume: traded }], lastTotal: total };
  const merged = { ...last, high: Math.max(last.high, tick.price), low: Math.min(last.low, tick.price), close: tick.price, volume: (last.volume ?? 0) + traded };
  return { bars: [...bars.slice(0, -1), merged], lastTotal: total };
}

const vnDay = (bar) => Math.floor((bar.time + VN_OFFSET_SECONDS) / 86_400);

// Index of the first candle of the latest session (Vietnam calendar day): the chart shows from there, the candles
// before it only warm up the indicators. When a new day's first trade arrives, the previous day becomes warm-up.
export function sessionStartIndex(bars) {
  if (!bars.length) return 0;
  const day = vnDay(bars.at(-1));
  let start = bars.length - 1;
  while (start > 0 && vnDay(bars[start - 1]) === day) start -= 1;
  return start;
}

// Weekday 08:55-15:10 Vietnam time: the board streams trades (ATO, continuous matching, ATC), same window as the API poller.
export function inTradingSession(now = new Date()) {
  const vn = new Date(now.getTime() + VN_OFFSET_SECONDS * 1000);
  const day = vn.getUTCDay();
  const minutes = vn.getUTCHours() * 60 + vn.getUTCMinutes();
  return day >= 1 && day <= 5 && minutes >= 8 * 60 + 55 && minutes <= 15 * 60 + 10;
}
