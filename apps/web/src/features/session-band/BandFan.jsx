// NV1 / UC-32: the live price next to the T+2 / T+5 bands, drawn as a fan over sessions (instead of a horizontal bar).
// x = sessions after the band's data date (base close at 0, T+2 and T+5 on their target sessions), y = price.
import { bandPosition, POSITION_TEXT } from '@stocksense/core/session-band';
import { px as fmtPrice } from '../../components/boardFormat.js';
import './session-band.css';

const vnd = new Intl.NumberFormat('vi-VN');
const dm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
// A band's due date is null until the calendar confirms it; then only the horizon is named.
const dueText = (band) => (band.due ? dm(band.due) : `T+${band.sessions} (lịch chưa xác nhận)`);

// What to say about the live price against the band of `horizon`.
export function bandPositionOf(entry, quote, horizon = 't2') {
  const band = entry?.bands?.[horizon];
  if (!band) return { key: 'none', text: '—', title: entry?.forecastReason ?? 'Không có dải' };
  const price = quote?.price > 0 ? quote.price : null;
  if (!price) return { key: 'none', text: 'chưa khớp', title: 'Chưa có giá khớp hôm nay.' };
  if (quote.ceiling > 0 && price >= quote.ceiling) return { key: 'ceil', text: 'chạm trần' };
  if (quote.floor > 0 && price <= quote.floor) return { key: 'floor', text: 'chạm sàn' };
  const key = bandPosition(price, band);
  return { key: band.stale ? 'stale' : key, text: band.stale ? `${POSITION_TEXT[key]} · dải cũ` : POSITION_TEXT[key] };
}

export function bandTitle(entry, quote, horizon = 't2') {
  const band = entry?.bands?.[horizon];
  if (!band) return entry?.forecastReason ?? '';
  const pos = bandPositionOf(entry, quote, horizon);
  return [`Dải ${horizon === 't2' ? 'T+2' : 'T+5'} · ${band.modelVersion ?? ''}`,
    `Theo mô hình, trong khoảng 8/10 trường hợp tương tự, giá đóng cửa phiên ${dueText(band)} nằm trong ${vnd.format(band.low)} – ${vnd.format(band.high)}.`,
    quote?.price > 0 ? `Giá khớp ${vnd.format(quote.price)}: ${pos.text}.` : '',
    band.stale ? `Dải ngày ${dm(band.dataDate)} — chưa cập nhật.` : '',
    band.adjusted ? `Đã điều chỉnh do GDKHQ (tham chiếu ${vnd.format(band.adjusted.to)} so với đóng cửa ${vnd.format(band.adjusted.from)}).` : '',
    band.clippedHigh || band.clippedLow ? `Phần dải vượt biên độ lũy kế ${band.sessions} phiên đã cắt: chạm giới hạn biên độ.` : '',
    'Dải dành cho giá đóng cửa, không phải giá trong phiên. Không phải khuyến nghị.'].filter(Boolean).join('\n');
}

const dotColor = (quote) => (quote?.ceiling > 0 && quote.price >= quote.ceiling ? 'var(--ceil)' : quote?.floor > 0 && quote.price <= quote.floor ? 'var(--floor)' : 'var(--ink)');

// Compact fan for the board, the watchlist and cards.
export function BandFan({ entry, quote, horizon = 't2', width = 150, height = 30 }) {
  const t2 = entry?.bands?.t2; const t5 = entry?.bands?.t5;
  if (!t2 || !t5) return null;
  const price = quote?.price > 0 ? quote.price : null;
  const today = t2.todayOffset ?? 1;
  const x0 = -0.6; const x1 = Math.max(5, today) + 0.6;
  const values = [t2.rawLow, t2.rawHigh, t5.rawLow, t5.rawHigh, t2.base, ...(price ? [price] : [])];
  const lo = Math.min(...values); const hi = Math.max(...values); const pad = (hi - lo) * 0.08 || 1;
  const X = (v) => 3 + ((v - x0) / (x1 - x0)) * (width - 6);
  const Y = (v) => 3 + (1 - (v - lo + pad) / (hi - lo + 2 * pad)) * (height - 6);
  const fan = [[0, t2.base], [2, t2.high], [5, t5.high], [5, t5.low], [2, t2.low]].map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
  const interval = (b, x) => {
    const selected = b.horizon === horizon;
    return (
      <g key={b.horizon}>
        {b.clippedHigh && <line x1={X(x)} x2={X(x)} y1={Y(b.rawHigh)} y2={Y(b.high)} className="nv-clip" />}
        {b.clippedLow && <line x1={X(x)} x2={X(x)} y1={Y(b.low)} y2={Y(b.rawLow)} className="nv-clip" />}
        <line x1={X(x)} x2={X(x)} y1={Y(b.high)} y2={Y(b.low)} className="nv-interval" strokeWidth={selected ? 3 : 2} opacity={selected ? 1 : 0.5} />
      </g>
    );
  };
  return (
    <svg className={`nv-fan${t2.stale ? ' is-stale' : ''}`} viewBox={`0 0 ${width} ${height}`} style={{ maxWidth: width }} role="img"
      aria-label={bandTitle(entry, quote, horizon).split('\n').slice(0, 3).join(' ')}>
      <title>{bandTitle(entry, quote, horizon)}</title>
      <polygon points={fan} className="nv-fan-area" />
      <circle cx={X(0)} cy={Y(t2.base)} r="2" className="nv-base" />
      {interval(t2, 2)}{interval(t5, 5)}
      {price && <>
        <line x1={X(today)} x2={width - 1} y1={Y(price)} y2={Y(price)} stroke={dotColor(quote)} strokeWidth="1" strokeDasharray="2 2" />
        <circle cx={X(today)} cy={Y(price)} r="3.4" fill={dotColor(quote)} className="nv-dot" />
      </>}
    </svg>
  );
}

// Board / watchlist cell: fan plus position text, or "—" with the reason (BR-M15-06: no substitute band).
export function BandCell({ entry, quote, horizon = 't2', width = 132, height = 26 }) {
  const pos = bandPositionOf(entry, quote, horizon);
  if (!entry?.bands) return <span className="nv-pos is-none" title={entry?.forecastReason ?? ''}>—</span>;
  return (
    <span className="nv-bandcell">
      <BandFan entry={entry} quote={quote} horizon={horizon} width={width} height={height} />
      <span className={`nv-pos is-${pos.key}`} title={bandTitle(entry, quote, horizon)}>{pos.text}</span>
    </span>
  );
}

// Large fan: closing prices before the data date, the fan, the live price and, for a plan, its levels and settlement.
// closes: [{ date, close }] ascending. plan: { from, to, stop, target }. offsets: { trade, sell } (sessions after data date).
export function FanChart({ entry, quote, closes = [], horizon = 't2', plan = null, offsets = null, settlement = null, width = 760, height = 240, history = 22, compact = false }) {
  const t2 = entry?.bands?.t2; const t5 = entry?.bands?.t5;
  if (!t2 || !t5) return null;
  const price = quote?.price > 0 ? quote.price : null;
  const baseIndex = closes.findIndex((bar) => bar.date === t2.dataDate);
  const end = baseIndex >= 0 ? baseIndex : closes.length - 1;
  const past = closes.slice(Math.max(0, end - history), closes.length).map((bar, i) => ({ x: i - Math.min(end, history), ...bar }));
  const today = t2.todayOffset ?? 1;
  const sell = offsets?.sell ?? null; const trade = offsets?.trade ?? null;
  const x0 = -Math.min(end, history) - 0.4; const x1 = Math.max(5, today, sell ?? 0) + 0.6;
  const values = [...past.map((p) => p.close), t2.rawLow, t2.rawHigh, t5.rawLow, t5.rawHigh, ...(price ? [price] : []),
    ...(plan ? [plan.stop, plan.target, plan.from, plan.to].filter((v) => v > 0) : [])];
  const lo = Math.min(...values); const hi = Math.max(...values); const pad = (hi - lo) * 0.07 || 100;
  const L = 50; const R = compact ? 64 : 122; const T = 24; const B = 22;
  const X = (v) => L + ((v - x0) / (x1 - x0)) * (width - L - R);
  const Y = (v) => T + (1 - (v - lo + pad) / (hi - lo + 2 * pad)) * (height - T - B);
  const xr = width - R;
  const raw = (hi - lo + 2 * pad) / (compact ? 3 : 4); const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) * mag;
  const grid = []; for (let v = Math.ceil((lo - pad) / step) * step; v <= hi + pad; v += step) grid.push(v);
  const placed = [];
  const xLabel = (x, text, strong) => {
    const px = X(x);
    if (!text || placed.some((p) => Math.abs(p - px) < 34)) return null;
    placed.push(px);
    return <text key={`x${x}`} x={px} y={height - 6} textAnchor="middle" className={strong ? 'nv-strong' : undefined}>{text}</text>;
  };
  const labels = [xLabel(0, dm(t2.dataDate), true), xLabel(2, t2.due ? dm(t2.due) : 'T+2', true), xLabel(5, t5.due ? dm(t5.due) : 'T+5', true),
    sell != null && settlement ? xLabel(sell, dm(settlement.sell), true) : null,
    ...past.filter((p) => p.x < 0 && p.x % 5 === 0).map((p) => xLabel(p.x, dm(p.date)))];
  const right = [[Y(t5.high), compact ? fmtPrice(t5.high) : `T+5 trên ${fmtPrice(t5.high)}`, 'var(--accent)'],
    [Y(t5.low), compact ? fmtPrice(t5.low) : `T+5 dưới ${fmtPrice(t5.low)}`, 'var(--accent)'],
    ...(price ? [[Y(price), compact ? `Giá ${fmtPrice(price)}` : `Giá khớp ${fmtPrice(price)}`, dotColor(quote)]] : []),
    ...(plan?.stop > 0 ? [[Y(plan.stop), `CL ${fmtPrice(plan.stop)}`, 'var(--down)']] : []),
    ...(plan?.target > 0 ? [[Y(plan.target), `MT ${fmtPrice(plan.target)}`, 'var(--up)']] : [])].sort((a, b) => a[0] - b[0]);
  right.forEach((r, i) => { r[3] = i ? Math.max(r[0], right[i - 1][3] + 13) : r[0]; });
  const over = right.length ? right.at(-1)[3] - (height - B) : 0;
  if (over > 0) right.forEach((r) => { r[3] -= over; });
  const fan = [[0, t2.base], [2, t2.high], [5, t5.high], [5, t5.low], [2, t2.low]].map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
  const interval = (b, x) => (
    <g key={b.horizon} className="nv-hover"><title>{bandTitle(entry, quote, b.horizon)}</title>
      <rect x={X(x) - 12} y={Y(b.rawHigh) - 6} width="24" height={Y(b.rawLow) - Y(b.rawHigh) + 12} fill="transparent" />
      {b.clippedHigh && <line x1={X(x)} x2={X(x)} y1={Y(b.rawHigh)} y2={Y(b.high)} className="nv-clip" strokeWidth="2" />}
      {b.clippedLow && <line x1={X(x)} x2={X(x)} y1={Y(b.low)} y2={Y(b.rawLow)} className="nv-clip" strokeWidth="2" />}
      <line x1={X(x)} x2={X(x)} y1={Y(b.high)} y2={Y(b.low)} className="nv-interval" strokeWidth={b.horizon === horizon ? 4 : 3} opacity={b.horizon === horizon ? 1 : 0.6} />
      <line x1={X(x) - 5} x2={X(x) + 5} y1={Y(b.high)} y2={Y(b.high)} className="nv-interval" strokeWidth="2" />
      <line x1={X(x) - 5} x2={X(x) + 5} y1={Y(b.low)} y2={Y(b.low)} className="nv-interval" strokeWidth="2" />
      <text x={X(x)} y={Y(b.rawHigh) - 9} textAnchor="middle" className="nv-head">{b.horizon === 't2' ? 'T+2' : 'T+5'}</text>
      {!compact && b.horizon === 't2' && <>
        <text x={X(x) + 7} y={Y(b.high) + 4} className="nv-val">{fmtPrice(b.high)}</text>
        <text x={X(x) + 7} y={Y(b.low) + 4} className="nv-val">{fmtPrice(b.low)}</text>
      </>}
    </g>
  );
  const hatch = `nv-hatch-${entry.symbol}-${width}`;
  return (
    <svg className={`nv-fanbig${t2.stale ? ' is-stale' : ''}`} viewBox={`0 0 ${width} ${height}`} role="img"
      aria-label={`${entry.symbol}: dải T+2 ${fmtPrice(t2.low)} – ${fmtPrice(t2.high)} đến ${dueText(t2)}, dải T+5 ${fmtPrice(t5.low)} – ${fmtPrice(t5.high)} đến ${dueText(t5)}${price ? `, giá khớp ${fmtPrice(price)}` : ''}`}>
      <defs><pattern id={hatch} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" className="nv-hatch" /></pattern></defs>
      <rect x={X(0)} y={T} width={Math.max(0, xr - X(0))} height={height - T - B} className="nv-future" />
      {grid.map((v) => <g key={v}><line x1={L} x2={xr} y1={Y(v)} y2={Y(v)} className="nv-grid" /><text x={L - 6} y={Y(v) + 3.5} textAnchor="end">{fmtPrice(v)}</text></g>)}
      {plan && trade != null && sell != null && <>
        <rect x={X(trade)} y={T} width={Math.max(0, X(sell) - X(trade))} height={height - T - B} fill={`url(#${hatch})`} />
        <text x={(X(trade) + X(sell)) / 2} y={height - B - 6} textAnchor="middle" className="nv-small">chưa bán được</text>
      </>}
      {plan?.from > 0 && <rect x={X(today)} y={Y(Math.max(plan.from, plan.to || plan.from))} width={Math.max(0, xr - X(today))}
        height={Math.max(2, Math.abs(Y(plan.from) - Y(plan.to || plan.from)))} className="nv-entry" />}
      {plan?.stop > 0 && <line x1={X(today)} x2={xr} y1={Y(plan.stop)} y2={Y(plan.stop)} className="nv-stop" />}
      {plan?.target > 0 && <line x1={X(today)} x2={xr} y1={Y(plan.target)} y2={Y(plan.target)} className="nv-target" />}
      {plan && sell != null && <>
        <line x1={X(sell)} x2={X(sell)} y1={T - 6} y2={height - B} className="nv-sell" />
        <text x={X(sell) + 4} y={T - 10} className="nv-head nv-up">CP về {dm(settlement?.sell)} · bán được từ chiều</text>
      </>}
      <polygon points={fan} className="nv-fan-area nv-fan-edge" />
      {past.length > 1 && <polyline points={past.map((p) => `${X(p.x).toFixed(1)},${Y(p.close).toFixed(1)}`).join(' ')} className="nv-history" />}
      <circle cx={X(0)} cy={Y(t2.base)} r="3" className="nv-base" />
      {interval(t2, 2)}{interval(t5, 5)}
      <line x1={X(today)} x2={X(today)} y1={T} y2={height - B} className="nv-today" />
      <text x={X(today) - 4} y={T - 10} textAnchor="end">{plan ? 'Mua hôm nay' : 'Hôm nay'}</text>
      {price && <>
        <line x1={X(today)} x2={xr} y1={Y(price)} y2={Y(price)} stroke={dotColor(quote)} strokeWidth="1.25" strokeDasharray="3 3" />
        <circle cx={X(today)} cy={Y(price)} r="4.5" fill={dotColor(quote)} className="nv-dot" />
      </>}
      {right.map(([y, text, color, ly]) => (
        <g key={text}>
          {Math.abs(ly - y) > 1 && <line x1={xr + 1} x2={xr + 5} y1={y} y2={ly - 3.5} stroke={color} opacity=".6" />}
          <text x={xr + 7} y={ly + 3.5} className="nv-val" style={{ fill: color }}>{text}</text>
        </g>
      ))}
      {labels}
    </svg>
  );
}

export function FanLegend({ plan = false }) {
  return (
    <div className="nv-legend">
      <span><i className="nv-lg-line" />Giá đóng cửa</span>
      <span><i className="nv-lg-area" />Quạt dải 80%</span>
      <span><i className="nv-lg-bar" />Khoảng giá đóng cửa ở phiên đích</span>
      <span><i className="nv-lg-dot" />Giá khớp hôm nay</span>
      {plan && <>
        <span><i className="nv-lg-stop" />Cắt lỗ</span>
        <span><i className="nv-lg-target" />Mục tiêu</span>
        <span><i className="nv-lg-entry" />Vùng giá vào</span>
        <span><i className="nv-lg-hatch" />Chưa bán được (chờ cổ phiếu về)</span>
      </>}
    </div>
  );
}
