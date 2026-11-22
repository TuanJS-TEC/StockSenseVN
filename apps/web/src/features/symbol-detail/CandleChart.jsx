import { useEffect, useMemo, useRef, useState } from 'react';
import { createChart, CrosshairMode } from 'lightweight-charts';
import { aggregateBars, sma, rsi, macd } from '@stocksense/core/indicators';
import { inTradingSession, isIntraday, sessionStartIndex, VN_OFFSET_SECONDS } from '@stocksense/core/intraday';
import { useIntradayBars } from './useIntradayBars.js';

const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const clock = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
const sessionDay = new Intl.DateTimeFormat('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });
// Intraday intervals (DNSE candles of the latest session, need a symbol) then the daily-based ones.
const INTRADAY_INTERVALS = [['1', '1p'], ['5', '5p'], ['15', '15p'], ['30', '30p'], ['1H', '1G']];
const DAILY_INTERVALS = [['day', 'Ngày'], ['week', 'Tuần'], ['month', 'Tháng']];
const RANGES = [['1m', '1T', 1], ['3m', '3T', 3], ['6m', '6T', 6], ['1y', '1N', 12], ['3y', '3N', 36], ['all', 'Tất cả', null]];
const MA = [['ma20', 20], ['ma50', 50]];
const MA_COLORS = { ma20: '#E3A008', ma50: '#7C5CDB' };
const MACD_COLORS = { macd: '#2962FF', signal: '#FF6D00' };

const cssVar = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
// Chart time of a bar: the session date for daily bars; for intraday candles the unix time shifted to Vietnam time,
// because the library draws its axis in UTC.
const timeOf = (bar) => (bar.date ?? bar.time + VN_OFFSET_SECONDS);
const point = (bar, value) => (value == null ? { time: timeOf(bar) } : { time: timeOf(bar), value });
const series = (bars, values) => bars.map((bar, i) => point(bar, values[i]));
const candle = (bar) => ({ time: timeOf(bar), open: bar.open, high: bar.high, low: bar.low, close: bar.close });
const volumePoint = (bar, previous, colors) => ({ time: timeOf(bar), value: bar.volume ?? 0, color: `${previous && bar.close < previous.close ? colors.down : colors.up}66` });
const histPoint = (bar, value, colors) => (value == null ? { time: timeOf(bar) } : { time: timeOf(bar), value, color: value >= 0 ? `${colors.up}99` : `${colors.down}99` });

// Indicator values over every bar (warm-up included), cut to the shown ones.
function indicators(all, start) {
  const closes = all.map((bar) => bar.close);
  const cut = (values) => values.slice(start);
  const { macd: macdLine, signal, histogram } = macd(closes);
  return { ma20: cut(sma(closes, 20)), ma50: cut(sma(closes, 50)), rsi: cut(rsi(closes, 14)), macd: cut(macdLine), signal: cut(signal), histogram: cut(histogram) };
}

// Indicator panes hide the time axis and the TradingView logo (shown once on the main chart);
// a fixed price-axis width keeps their bars aligned with the candles above.
function baseOptions(colors, { showTime = true, intraday = false } = {}) {
  return {
    autoSize: true,
    layout: { background: { color: 'transparent' }, textColor: colors.muted, fontFamily: 'IBM Plex Mono, ui-monospace, monospace', fontSize: 11, attributionLogo: showTime },
    grid: { vertLines: { color: colors.line }, horzLines: { color: colors.line } },
    rightPriceScale: { borderColor: colors.line, minimumWidth: 84 },
    timeScale: { borderColor: colors.line, visible: showTime, rightOffset: 3, timeVisible: intraday, secondsVisible: false },
    crosshair: { mode: CrosshairMode.Normal },
    localization: { locale: 'vi-VN', priceFormatter: (value) => number.format(value) },
  };
}

// Every series' full data (initial build, a re-read of the candles, a new session).
function fill(refs, data, values) {
  const { colors } = refs;
  refs.candles.setData(data.map(candle));
  refs.volume.setData(data.map((bar, i) => volumePoint(bar, data[i - 1], colors)));
  for (const [key] of MA) refs.ma[key]?.setData(series(data, values[key]));
  refs.rsi?.setData(series(data, values.rsi));
  refs.hist?.setData(data.map((bar, i) => histPoint(bar, values.histogram[i], colors)));
  refs.macd?.setData(series(data, values.macd));
  refs.signal?.setData(series(data, values.signal));
}

// FR-M2-06: candlestick chart (TradingView Lightweight Charts) with volume, moving averages, RSI and MACD.
// Daily bars come from the page. With a `symbol`, the 1-minute to 1-hour intervals show the latest trading session
// only (earlier candles just warm up the indicators) and update live while the market is open.
export function CandleChart({ bars = [], newsDays = [], symbol = null }) {
  const mainRef = useRef(null);
  const rsiRef = useRef(null);
  const macdRef = useRef(null);
  const chartRef = useRef(null);
  const seriesRef = useRef(null);
  const [barInterval, setBarInterval] = useState('day');
  const [range, setRange] = useState('6m');
  const [show, setShow] = useState({ ma20: true, ma50: true, news: true, rsi: true, macd: true });
  const [hover, setHover] = useState(null);

  const intraday = isIntraday(barInterval);
  const live = useIntradayBars(intraday ? symbol : null, barInterval);
  const all = useMemo(() => (intraday ? live.bars ?? []
    : aggregateBars(bars.filter((bar) => bar.open != null && bar.high != null && bar.low != null), barInterval)), [intraday, live.bars, bars, barInterval]);
  const start = intraday ? sessionStartIndex(all) : 0;
  const data = useMemo(() => all.slice(start), [all, start]);
  const view = useRef({ all, start, data });
  view.current = { all, start, data };
  // Live ticks only change `all`; the charts are rebuilt for a new history, interval or option.
  const buildKey = intraday ? `${barInterval}:${live.version}` : all;

  useEffect(() => {
    const { all, start, data } = view.current;
    if (!mainRef.current || data.length < 1 || (!intraday && data.length < 2)) return undefined;
    const colors = { up: cssVar('--up', '#0B8445'), down: cssVar('--down', '#C9352A'), line: cssVar('--line', '#DADFD8'), muted: cssVar('--muted', '#5A6660'), accent: cssVar('--accent', '#0B5D52') };
    const charts = [];
    const refs = { all, start, colors, ma: {} };

    const main = createChart(mainRef.current, baseOptions(colors, { intraday }));
    charts.push(main);
    refs.candles = main.addCandlestickSeries({ upColor: colors.up, downColor: colors.down, wickUpColor: colors.up, wickDownColor: colors.down, borderVisible: false });
    refs.candles.priceScale().applyOptions({ scaleMargins: { top: 0.06, bottom: 0.26 } });
    refs.volume = main.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'volume', lastValueVisible: false, priceLineVisible: false });
    refs.volume.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    for (const [key] of MA) {
      if (show[key]) refs.ma[key] = main.addLineSeries({ color: MA_COLORS[key], lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
    }

    const subs = [];
    if (show.rsi && rsiRef.current) {
      const chart = createChart(rsiRef.current, baseOptions(colors, { showTime: false, intraday }));
      refs.rsi = chart.addLineSeries({ color: colors.accent, lineWidth: 1, priceLineVisible: false, lastValueVisible: true });
      for (const level of [70, 30]) refs.rsi.createPriceLine({ price: level, color: colors.muted, lineWidth: 1, lineStyle: 2, axisLabelVisible: false });
      charts.push(chart); subs.push(chart);
    }
    if (show.macd && macdRef.current) {
      const chart = createChart(macdRef.current, baseOptions(colors, { showTime: false, intraday }));
      refs.hist = chart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });
      refs.macd = chart.addLineSeries({ color: MACD_COLORS.macd, lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
      refs.signal = chart.addLineSeries({ color: MACD_COLORS.signal, lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
      charts.push(chart); subs.push(chart);
    }
    fill(refs, data, indicators(all, start));
    if (show.news && !intraday) refs.candles.setMarkers(newsMarkers(data, newsDays, barInterval, colors.accent));

    // Keep the indicator panes scrolled and zoomed together with the price chart.
    main.timeScale().subscribeVisibleLogicalRangeChange((logical) => {
      if (logical) subs.forEach((chart) => chart.timeScale().setVisibleLogicalRange(logical));
    });
    main.subscribeCrosshairMove((param) => {
      const bar = param.time ? view.current.data.find((item) => timeOf(item) === param.time) : null;
      setHover(bar ?? null);
    });
    chartRef.current = main;
    seriesRef.current = refs;
    applyRange(main, data, intraday ? 'all' : range);
    return () => { chartRef.current = null; seriesRef.current = null; charts.forEach((chart) => chart.remove()); };
    // `range` is applied separately so changing it does not rebuild the charts; live ticks go through the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildKey, show, newsDays]);

  // Live candles: a tick that moved the last candle or opened the next one updates the last point of every series in
  // place; anything larger (a re-read from DNSE, a new session starting) refills the series and refits the session.
  useEffect(() => {
    const refs = seriesRef.current;
    if (!intraday || !refs || refs.all === all || !data.length) return;
    const previous = refs.all;
    const tick = start === refs.start && all.length - previous.length <= 1 && all.length >= previous.length
      && previous.length >= 2 && all[previous.length - 2] === previous[previous.length - 2];
    refs.all = all; refs.start = start;
    if (!tick) {
      fill(refs, data, indicators(all, start));
      chartRef.current?.timeScale().fitContent();
      return;
    }
    const last = data.at(-1);
    const values = indicators(all, all.length - 1); // last value only (EMA/RSI need the whole run, a few hundred bars)
    refs.candles.update(candle(last));
    refs.volume.update(volumePoint(last, data.at(-2), refs.colors));
    for (const [key] of MA) refs.ma[key]?.update(point(last, values[key][0]));
    refs.rsi?.update(point(last, values.rsi[0]));
    refs.hist?.update(histPoint(last, values.histogram[0], refs.colors));
    refs.macd?.update(point(last, values.macd[0]));
    refs.signal?.update(point(last, values.signal[0]));
  }, [all, start, data, intraday]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (chartRef.current && !intraday) applyRange(chartRef.current, view.current.data, range); }, [range, buildKey]);

  // Re-render once a minute so the "live" badge follows the session window.
  const [, setMinute] = useState(0);
  useEffect(() => {
    if (!intraday) return undefined;
    const timer = window.setInterval(() => setMinute((value) => value + 1), 60_000);
    return () => window.clearInterval(timer);
  }, [intraday]);

  function pickInterval(value) {
    setHover(null);
    setBarInterval(value);
  }

  const intervals = symbol ? [...INTRADAY_INTERVALS, ...DAILY_INTERVALS] : DAILY_INTERVALS;
  const toolbar = <div className="candle-toolbar">
    <div className="seg" role="group" aria-label="Khung thời gian">{intervals.map(([value, label]) => <button key={value} type="button" className={barInterval === value ? 'on' : ''} onClick={() => pickInterval(value)}>{label}</button>)}</div>
    {!intraday && <div className="seg" role="group" aria-label="Khoảng hiển thị">{RANGES.map(([value, label]) => <button key={value} type="button" className={range === value ? 'on' : ''} onClick={() => setRange(value)}>{label}</button>)}</div>}
    <div className="seg" role="group" aria-label="Chỉ báo">{[['ma20', 'MA20'], ['ma50', 'MA50'], ['news', 'Tin'], ['rsi', 'RSI'], ['macd', 'MACD']].map(([key, label]) => <button key={key} type="button" aria-pressed={show[key]} className={show[key] ? 'on' : ''} onClick={() => setShow((current) => ({ ...current, [key]: !current[key] }))}>{label}</button>)}</div>
  </div>;

  if (data.length < 1 || (!intraday && data.length < 2)) {
    const message = !intraday ? 'Chưa có đủ dữ liệu giá để vẽ biểu đồ nến.'
      : live.error || (live.bars === null ? 'Đang tải dữ liệu trong phiên…' : 'Chưa có giao dịch trong phiên cho mã này.');
    return <div className="candle-chart">{symbol && toolbar}<div className="chart-empty" role={live.error ? 'alert' : undefined}>{message}</div></div>;
  }
  const last = (hover && data.includes(hover) ? hover : null) ?? data.at(-1);
  const index = data.indexOf(last);
  const previous = index > 0 ? data[index - 1] : intraday ? all[start - 1] : undefined;
  const change = previous ? last.close - previous.close : 0;
  const when = (bar) => (intraday ? clock.format(new Date(bar.time * 1000)) : new Date(`${bar.date}T00:00:00`).toLocaleDateString('vi-VN'));
  const vnDate = (ms) => new Date(ms + VN_OFFSET_SECONDS * 1000).toISOString().slice(0, 10);
  const open = intraday && inTradingSession();
  const today = open && vnDate(data.at(-1).time * 1000) === vnDate(Date.now());

  return <div className="candle-chart">
    {toolbar}
    {intraday && <div className="candle-session small">
      <span>Phiên {sessionDay.format(new Date(data[0].time * 1000))} · nến {INTRADAY_INTERVALS.find(([value]) => value === barInterval)[1]} · DNSE</span>
      {today ? <span className="live-badge" title="Nến cập nhật theo từng lệnh khớp trên bảng giá">● Trực tiếp</span>
        : open ? <span className="muted">Đang chờ lệnh khớp đầu tiên của phiên hôm nay</span>
        : <span className="muted">Ngoài giờ giao dịch: hiển thị phiên gần nhất</span>}
    </div>}
    <div className="candle-legend num">
      <span>{when(last)}</span>
      <span>O <b>{number.format(last.open)}</b></span><span>H <b>{number.format(last.high)}</b></span>
      <span>L <b>{number.format(last.low)}</b></span><span>C <b className={change > 0 ? 'c-up' : change < 0 ? 'c-down' : 'c-hold'}>{number.format(last.close)}</b></span>
      <span>KL <b>{last.volume == null ? '—' : number.format(last.volume)}</b></span>
      {show.ma20 && <span style={{ color: MA_COLORS.ma20 }}>MA20</span>}{show.ma50 && <span style={{ color: MA_COLORS.ma50 }}>MA50</span>}
    </div>
    <div ref={mainRef} className="candle-main" role="img" aria-label={`Biểu đồ nến từ ${when(data[0])} đến ${when(data.at(-1))}`} />
    {show.rsi && <><div className="candle-sub-title">RSI (14)</div><div ref={rsiRef} className="candle-sub" /></>}
    {show.macd && <><div className="candle-sub-title">MACD (12, 26, 9) <span style={{ color: MACD_COLORS.macd }}>MACD</span> <span style={{ color: MACD_COLORS.signal }}>Signal</span></div><div ref={macdRef} className="candle-sub" /></>}
  </div>;
}

// FR-M2-06: mark sessions that have linked news. newsDays holds the session each article counts for
// (articles after 15:00 count for the next session); weekly/monthly bars collect the news inside them.
function newsMarkers(data, newsDays, interval, color) {
  const counts = new Map();
  for (const day of newsDays) {
    const index = interval === 'day'
      ? data.findIndex((bar) => bar.date >= day)
      : data.findLastIndex((bar) => bar.date <= day);
    if (index >= 0) counts.set(data[index].date, (counts.get(data[index].date) ?? 0) + 1);
  }
  return [...counts].sort(([a], [b]) => a.localeCompare(b))
    .map(([time, count]) => ({ time, position: 'belowBar', color, shape: 'circle', text: `${count} tin` }));
}

function applyRange(chart, data, range) {
  const months = RANGES.find(([value]) => value === range)?.[2];
  if (!months) { chart.timeScale().fitContent(); return; }
  const to = new Date(`${data.at(-1).date}T00:00:00Z`);
  const from = new Date(to);
  from.setUTCMonth(from.getUTCMonth() - months);
  const fromDate = from.toISOString().slice(0, 10);
  if (fromDate <= data[0].date) chart.timeScale().fitContent();
  else chart.timeScale().setVisibleRange({ from: fromDate, to: data.at(-1).date });
}
