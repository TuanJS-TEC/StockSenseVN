import { dueLabel, getVolatilityLabel, LEVELS_CAPTION, levelPrices, newsContext, rangePrices, signedPct, volatilityRegime } from '@stocksense/core/labels';
import { RISK_TEXT } from '@stocksense/core/news';

// Forecast display pieces. A forecast is the model's volatility level and 80% price range (AI_Core rangecast): it says
// how far the price may move, never which way.
const formatDay = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('vi-VN') : '—');
const price = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
export const rangeText = (range) => (range ? `${signedPct(range.lowPct)} / ${signedPct(range.highPct)}` : '—');

export function MiniLab({ forecast }) {
  if (!forecast?.riskLevel) return <span className="muted">—</span>;
  const level = getVolatilityLabel(forecast.riskLevel);
  return <><span className={`chip ${level.tone}`} title={`${level.text}; dải giá 80%: ${rangeText(forecast.range)}`}>{level.symbol} {level.short}</span>{forecast.stale && <span className="muted small" title={`Dự báo cũ ngày ${formatDay(forecast.dataDate)}`}> · cũ</span>}</>;
}

// The 20/50/80% levels on a bar spanning the band, in neutral colours: they describe spread, not a direction or a target.
function Levels({ band, prices }) {
  const at = (v) => `${band.high > band.low ? ((v - band.low) / (band.high - band.low)) * 100 : 50}%`;
  // The 50% level is the median of the forecast close distribution (AI_Core levels.py, z50 on the calibration block).
  const names = ['20%', 'Mức 50% — trung vị của phân phối giá dự báo', '80%'];
  return <div className="lv">
    <div className="lv-bar" aria-hidden="true">{prices.map((v, i) => <i key={i} className={i === 1 ? 'mid' : ''} style={{ left: at(v) }} />)}</div>
    <div className="small num">{prices.map((v, i) => <span key={i}>{i > 0 && ' · '}{names[i]}: <b>{price.format(v)}</b></span>)}</div>
    <div className="small muted">{LEVELS_CAPTION}</div>
  </div>;
}

// changePercent is the page's day change (news context). The band is stored as returns on the close of the forecast's
// own session (forecast.baseClose), never on the page's latest price, which may be a later session or intraday.
export function ForecastCard({ horizon, forecast, target, changePercent }) {
  const level = getVolatilityLabel(forecast?.riskLevel);
  const band = rangePrices(forecast?.baseClose, forecast?.range);
  const levels = band && levelPrices(forecast.baseClose, forecast.range);
  const regime = volatilityRegime(forecast?.sigmaPct ?? null);
  const flags = forecast?.news?.riskFlags ?? [];
  return <div className="fc">
    <div className="fc-h"><span className="hz">{horizon === 't2' ? 'T+2' : 'T+5'}</span><span className="small muted">{dueLabel(target)}</span></div>
    <div className="fc-label c-hold">{level.symbol} {level.text}</div>
    {forecast?.range ? <>
      <div className="num">Dải giá {Math.round(forecast.range.coverage * 100)}%: {band ? <b>{price.format(band.low)} – {price.format(band.high)}</b> : '—'} <span className="muted small">({rangeText(forecast.range)})</span></div>
      <div className="small muted">{band ? <>Tính trên giá đóng cửa <span className="num">{price.format(forecast.baseClose)}</span> phiên {formatDay(forecast.dataDate)}</>
        : <>Chờ cập nhật giá phiên {formatDay(forecast.dataDate)} để quy ra giá</>}</div>
      {levels && <Levels band={band} prices={levels} />}
      <div className="small muted">{newsContext(forecast.news, changePercent)}</div>
      <div className="fc-f">{regime && <span className="chip" title={`σ̂ ở phân vị ${Math.round(forecast.sigmaPct)} so với 250 phiên gần nhất của chính mã`}>{regime.text}</span>}{flags.length > 0 && <span className="chip down">Cờ rủi ro trong tin: {flags.map((flag) => RISK_TEXT[flag] ?? flag).join(', ')}</span>}{forecast.stale && <span className="chip down">Dự báo cũ · {formatDay(forecast.dataDate)}</span>}</div>
    </> : <div className="small muted">Chưa có dự báo cho kỳ hạn này.</div>}
  </div>;
}
