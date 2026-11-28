// NV1 / UC-32 on the symbol pages: the large fan (closes before the data date, both bands, the live price), the live
// price's position, and the band's notes (stale, ex-rights restatement, cumulative limit). Without a band: the reason.
import { bandPositionOf, FanChart, FanLegend } from './BandFan.jsx';
import './session-band.css';

const dm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
const vnd = new Intl.NumberFormat('vi-VN');

export function BandForecast({ entry, row, closes = [], compact = false }) {
  if (!entry) return null;
  if (!entry.bands) return <p className="nv-reason">{entry.forecastReason}</p>;
  const t2 = entry.bands.t2;
  const quote = row ? { price: row.price, ceiling: row.ceiling, floor: row.floor } : null;
  const notes = [];
  if (t2?.stale) notes.push(`Dải ngày ${dm(t2.dataDate)} — chưa cập nhật (batch mới chưa về).`);
  if (t2?.adjusted) notes.push(`Dải đã điều chỉnh do GDKHQ: tham chiếu ${vnd.format(t2.adjusted.to)} so với đóng cửa ${vnd.format(t2.adjusted.from)} ngày ${dm(t2.dataDate)}.`);
  for (const b of [entry.bands.t2, entry.bands.t5].filter(Boolean)) {
    if (b.clippedHigh || b.clippedLow) notes.push(`Dải ${b.horizon === 't2' ? 'T+2' : 'T+5'} chạm giới hạn biên độ lũy kế ${b.sessions} phiên: phần vượt đã cắt (nét đứt).`);
  }
  return (
    <div className="nv-bandforecast">
      <FanChart entry={entry} quote={quote} closes={closes.map((bar) => ({ date: bar.date, close: bar.close }))} compact={compact} />
      <FanLegend />
      <p className="small" style={{ margin: '6px 0 0' }}>
        Giá khớp so với dải T+2: <b className={`nv-pos is-${bandPositionOf(entry, quote, 't2').key}`}>{bandPositionOf(entry, quote, 't2').text}</b>
        {' · '}so với dải T+5: <b className={`nv-pos is-${bandPositionOf(entry, quote, 't5').key}`}>{bandPositionOf(entry, quote, 't5').text}</b>
        <span className="muted"> · {t2?.modelVersion} · dải dành cho giá đóng cửa ở phiên đích, không phải giá trong phiên.</span>
      </p>
      {notes.map((note) => <p key={note} className="nv-note">{note}</p>)}
    </div>
  );
}
