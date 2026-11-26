// NV2 / UC-36: how the user's own levels sat against the band saved with each closed plan, and what happened next.
// Only plans that carry a band snapshot count; below 10 the panel says how many there are (BR-M16-07). No ranking,
// no comparison with other users.
import { useEffect, useState } from 'react';
import { api } from '../../api/index.js';
import { NV2 } from './flags.js';
import './session-band.css';

const money = new Intl.NumberFormat('vi-VN');
const rate = (part) => (part.count ? Math.round((part.hits / part.count) * 100) : 0);
const dm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—');
const REASONS = { target_hit: 'Chạm mục tiêu', stop_hit: 'Chạm cắt lỗ', expired: 'Hết hạn', manual: 'Đóng thủ công', cancelled: 'Đã hủy' };

function Bar({ label, part, color }) {
  return (
    <div className="nv-hbar"><span>{label}</span><div className="t"><i style={{ width: `${rate(part)}%`, background: color }} /></div>
      <span>{part.hits}/{part.count} · {rate(part)}%</span></div>
  );
}

export function HabitsPanel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!NV2) return;
    api.journal.habits().then(setData, (e) => setError(e.message || 'Không tải được thống kê thói quen.'));
  }, []);
  if (!NV2) return null;
  return (
    <section className="card">
      <div className="card-h"><h2>Thói quen đặt mức</h2><span className="small muted">NV2 · UC-36 · chỉ kế hoạch của bạn</span></div>
      {error && <div className="note bad" role="alert">{error}</div>}
      {!data && !error && <p className="muted">Đang tải…</p>}
      {data && !data.enough && <p className="muted">Có <b>{data.total}</b> kế hoạch đã đóng kèm dải lúc lập (trên {data.closedPlans} kế hoạch đã đóng).
        Cần ít nhất {data.minPlans} kế hoạch để thống kê; kế hoạch lập khi chưa có dải dự báo không được tính.</p>}
      {data?.enough && <>
        <div className="grid g2">
          <div>
            <h3 className="nv-sub" style={{ marginTop: 0 }}>Cắt lỗ so với dải T+2 lúc lập</h3>
            <Bar label="Cắt lỗ trong dải → bị chạm" part={data.stopInsideT2} color="var(--down)" />
            <Bar label="Cắt lỗ ngoài dải → bị chạm" part={data.stopOutsideT2} color="var(--hold, #9A6E00)" />
          </div>
          <div>
            <h3 className="nv-sub" style={{ marginTop: 0 }}>Mục tiêu so với dải T+5 lúc lập</h3>
            <Bar label="Mục tiêu trong dải → đạt" part={data.targetInsideT5} color="var(--up)" />
            <Bar label="Mục tiêu ngoài dải → đạt" part={data.targetOutsideT5} color="var(--accent)" />
          </div>
        </div>
        <div className="tw" style={{ marginTop: 12 }}><table><thead><tr><th>Mã</th><th>Ngày dải</th><th className="r">Dải T+2</th><th className="r">Cắt lỗ</th><th className="r">Dải T+5</th><th className="r">Mục tiêu</th><th>Kết quả</th></tr></thead>
          <tbody>{data.items.map((item) => (
            <tr key={item.id}><td><b>{item.symbol}</b></td><td className="num">{dm(item.dataDate)}</td>
              <td className="r num">{money.format(item.band.t2.low)} – {money.format(item.band.t2.high)}</td><td className="r num">{money.format(item.stop)}</td>
              <td className="r num">{money.format(item.band.t5.low)} – {money.format(item.band.t5.high)}</td><td className="r num">{money.format(item.target)}</td>
              <td>{REASONS[item.closeReason] ?? '—'}{item.stopTouched ? ' · giá đã chạm CL' : ''}{item.targetReached ? ' · giá đã chạm MT' : ''}</td></tr>
          ))}</tbody></table></div>
        <p className="nv-note">"Bị chạm" / "đạt" tính theo giá cao, thấp thật từ ngày khớp dự kiến tới ngày đóng kế hoạch (và lý do đóng). Mỗi dòng dùng dải đã lưu lúc lập, không dùng dải hôm nay.</p>
      </>}
    </section>
  );
}
