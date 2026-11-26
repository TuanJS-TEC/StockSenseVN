// NV2 / UC-35: the plan's levels next to the T+2 / T+5 bands and the settlement date. The server works out every
// statement (only positions, never a suggested level: BR-M16-04) and runs the same rules again when the plan is saved.
import { useEffect, useState } from 'react';
import { api } from '../../api/index.js';
import { FanChart, FanLegend } from './BandFan.jsx';
import { SessionTimeline, settlementSentences } from './SettlementCard.jsx';
import { useBands } from './bandStore.js';
import { NV2 } from './flags.js';
import { useLiveBoard } from '../price-board/liveBoardStore.js';
import './session-band.css';

const num = (value) => (value === '' || value == null ? null : Number(value));

export function PlanBandPanel({ form }) {
  const [context, setContext] = useState(null);
  const [error, setError] = useState('');
  const [closes, setCloses] = useState([]);
  const { board } = useLiveBoard();
  const bands = useBands();
  const symbol = form.symbol.trim().toUpperCase();
  const key = JSON.stringify([symbol, form.side, form.entry_price, form.entry_price_max, form.stop_price, form.target_price, form.expires_on]);

  useEffect(() => {
    if (!NV2 || symbol.length < 2) { setContext(null); return undefined; }
    let alive = true;
    const timer = setTimeout(() => {
      api.plans.bandPreview({ symbol, side: form.side, entry_price: num(form.entry_price), entry_price_max: num(form.entry_price_max),
        stop_price: num(form.stop_price), target_price: num(form.target_price), expires_on: form.expires_on || null })
        .then((value) => { if (alive) { setContext(value); setError(''); } }, (e) => { if (alive) { setContext(null); setError(e.message || 'Không kiểm tra được kế hoạch với dải.'); } });
    }, 350);
    return () => { alive = false; clearTimeout(timer); };
  }, [key]);

  useEffect(() => {
    if (!NV2 || symbol.length < 2) return undefined;
    let alive = true;
    api.symbols.prices(symbol, '3m').then((value) => { if (alive) setCloses(value.items.map((bar) => ({ date: bar.date, close: bar.close }))); }, () => { if (alive) setCloses([]); });
    return () => { alive = false; };
  }, [symbol]);

  if (!NV2 || symbol.length < 2) return null;
  if (error) return <p className="nv-reason">{error}</p>;
  if (!context) return <p className="nv-note">Đang đặt các mức cạnh dải…</p>;
  const row = board?.rows.get(symbol);
  const entry = context.bands ? { symbol, bands: context.bands, forecastReason: context.forecastReason } : null;
  const plan = { from: num(form.entry_price), to: num(form.entry_price_max) ?? num(form.entry_price), stop: num(form.stop_price), target: num(form.target_price) };
  const stale = bands.items.get(symbol)?.forecastStatus === 'stale' || context.forecastStatus === 'stale';
  return (
    <div className="nv-planband">
      {entry ? <>
        <FanChart entry={entry} quote={row ? { price: row.price, ceiling: row.ceiling, floor: row.floor } : null} closes={closes} plan={plan}
          offsets={context.offsets} settlement={context.settlement} history={10} width={600} height={260} />
        <FanLegend plan />
      </> : <p className="nv-reason">{context.forecastReason} Khung dải được ẩn; R:R, lịch thanh toán và biên độ lũy kế vẫn có.</p>}
      {stale && <p className="nv-note">Dải đang dùng chưa phải của phiên gần nhất.</p>}
      <ul className="nv-stmts">{context.statements.map((s) => <li key={s.code} className={s.level === 'info' ? undefined : `is-${s.level}`}><span>{s.text}</span></li>)}</ul>
      <h3 className="nv-sub">Lịch thanh toán</h3>
      <SessionTimeline context={context} />
      <ul className="nv-stmts">{settlementSentences(context, { compact: true }).map(([level, text], i) => <li key={i} className={level ? `is-${level}` : undefined}><span>{text}</span></li>)}</ul>
      <p className="nv-note">{context.bands ? 'Khi lưu, kế hoạch giữ lại dải đang dùng (band snapshot) để đối chiếu và thống kê thói quen sau này.' : 'Kế hoạch lưu lúc này sẽ không kèm dải.'} Chỉ mô tả vị trí các mức, không gợi ý mức đặt.</p>
    </div>
  );
}

// BR-M16-06: the bands a plan was checked against. A newer batch can be added; earlier ones stay.
export function PlanBandSnapshots({ plan, onUpdated }) {
  const bands = useBands();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  if (!NV2) return null;
  const list = plan.band_snapshots ?? [];
  const latest = list.at(-1);
  const current = bands.items.get(plan.symbol)?.bands?.t2;
  const newer = current?.batchId && latest && current.batchId !== latest.batch_id;
  const open = ['draft', 'planned', 'active'].includes(plan.status);
  const dm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
  const money = new Intl.NumberFormat('vi-VN');
  async function addNewest() {
    setBusy(true); setMessage('');
    try { onUpdated(await api.plans.addBandSnapshot(plan.id)); setMessage('Đã lưu thêm dải mới; dải cũ vẫn giữ.'); }
    catch (e) { setMessage(e.message || 'Không cập nhật được dải.'); }
    finally { setBusy(false); }
  }
  if (!list.length) return <p className="small muted">Kế hoạch lưu khi chưa có dải dự báo cho {plan.symbol}: không có band snapshot.</p>;
  return (
    <div>
      {list.map((snap) => (
        <div key={snap.id} className="small" style={{ padding: '4px 0' }}>
          <b>Dải ngày {dm(snap.data_date)}</b> <span className="muted">· {snap.model_version}{snap.stale ? ' · dải cũ lúc lưu' : ''}</span><br />
          <span className="num">T+2 {money.format(snap.band.t2?.low)} – {money.format(snap.band.t2?.high)} · T+5 {money.format(snap.band.t5?.low)} – {money.format(snap.band.t5?.high)}</span>
        </div>
      ))}
      {open && newer && <button className="btn sm" type="button" disabled={busy} onClick={addNewest}>Cập nhật theo dải mới (ngày {dm(current.dataDate)})</button>}
      {message && <p className="small muted">{message}</p>}
    </div>
  );
}
