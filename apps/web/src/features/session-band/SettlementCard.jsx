// NV2 / UC-34: buy now → which session the shares arrive and can be sold, and which band covers that session.
// Everything is computed by the API from the exchange holidays; without a band only the calendar and limits show.
import { useEffect, useState } from 'react';
import { api } from '../../api/index.js';
import { px } from '../../components/boardFormat.js';
import { NV2 } from './flags.js';
import './session-band.css';

const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const WDL = ['Chủ nhật', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy'];
const dm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
const full = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
const weekday = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const shift = (iso, days) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const pct = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (v) => `${v > 0 ? '+' : '−'}${pct.format(Math.abs(v * 100))}%`;

export function useSettlement(symbol) {
  const [state, setState] = useState({ data: null, error: '' });
  useEffect(() => {
    if (!NV2 || !symbol) return undefined;
    let alive = true;
    setState({ data: null, error: '' });
    api.market.settlement(symbol).then((data) => { if (alive) setState({ data, error: '' }); },
      (error) => { if (alive) setState({ data: null, error: error.message || 'Không tải được lịch thanh toán.' }); });
    return () => { alive = false; };
  }, [symbol]);
  return state;
}

// Timeline of sessions with the band data date, today, the trade, the T+2 / T+5 target sessions and the sell session.
export function SessionTimeline({ context }) {
  const { settlement, bands } = context;
  const holidays = new Map((context.holidays ?? []).map((h) => [h.date, h.name]));
  const cols = [];
  let weekend = false;
  for (let day = context.range.from; day <= context.range.to; day = shift(day, 1)) {
    const wd = weekday(day);
    if (wd === 0 || wd === 6) { weekend = true; continue; }
    if (weekend && cols.length) cols.push(<span key={`g${day}`} className="nv-gap">cuối tuần</span>);
    weekend = false;
    const marks = [];
    if (holidays.has(day)) marks.push(<span key="h" className="nv-mk is-hol">Nghỉ{holidays.get(day) ? `: ${holidays.get(day)}` : ''}</span>);
    if (bands?.t2 && day === bands.t2.dataDate) marks.push(<span key="d" className="nv-mk">Ngày dữ liệu dải</span>);
    if (day === context.today) marks.push(<span key="n" className="nv-mk">Hôm nay</span>);
    if (day === settlement.trade) marks.push(<span key="b" className="nv-mk is-buy">Khớp lệnh mua</span>);
    if (bands?.t2 && day === bands.t2.due) marks.push(<span key="t2" className="nv-mk is-due">Đích dải T+2</span>);
    if (bands?.t5 && day === bands.t5.due) marks.push(<span key="t5" className="nv-mk is-due">Đích dải T+5</span>);
    if (day === settlement.sell) marks.push(<span key="s" className="nv-mk is-sell">Cổ phiếu về · bán được từ chiều</span>);
    const cls = holidays.has(day) ? 'is-hol' : day === settlement.sell ? 'is-sell' : day === settlement.trade ? 'is-trade' : day > settlement.trade && day < settlement.sell ? 'is-lock' : '';
    cols.push(<div key={day} className={`nv-session ${cls}`}><b>{dm(day)}</b><small>{WD[weekday(day)]}</small>{marks}</div>);
  }
  return <div className="nv-sessions" role="list" aria-label="Trục phiên giao dịch">{cols}</div>;
}

// Sentences of UC-34: when the shares arrive, where that sits against the bands, the cumulative limit until then.
export function settlementSentences(context, { compact = false } = {}) {
  const { settlement, bands, relations, limit, reference } = context;
  const out = [];
  const rel = (h) => {
    const n = relations?.[h]; const label = h === 't2' ? 'T+2' : 'T+5';
    if (!bands[h].due) return `so với dải ${label}: phiên đích chưa xác nhận lịch`;
    const due = dm(bands[h].due);
    return n === 0 ? `trùng phiên đích của dải ${label}` : n > 0 ? `nằm sau dải ${label} (${due}) ${n} phiên` : `nằm trước dải ${label} (${due}) ${-n} phiên — dải ${label} bao trùm phiên này`;
  };
  const tradeWord = settlement.trade === context.today ? 'hôm nay' : 'phiên';
  out.push(['', <>Nếu khớp lệnh mua {tradeWord} ({WDL[weekday(settlement.trade)]} {dm(settlement.trade)}), cổ phiếu về tài khoản trước phiên chiều <b>{WDL[weekday(settlement.sell)]} {full(settlement.sell)}</b>{context.settlementStatus && context.settlementStatus !== 'ok' ? ' (ước tính, chưa xác nhận)' : ''} — phiên sớm nhất bán được.
    {bands?.t2 && bands?.t5 ? <> Phiên này {rel('t2')}; {rel('t5')}.</> : null}</>]);
  if (settlement.trade !== context.today) out.push(['warn', <>Lệnh đặt sau {context.cutoffTime} hoặc ngoài giờ không khớp hôm nay → ngày khớp dự kiến là phiên kế tiếp.</>]);
  if (!bands) out.push(['', <>{context.forecastReason ?? 'Không có dải dự báo.'} Lịch thanh toán và biên độ vẫn tính đầy đủ.</>]);
  if (reference > 0) out.push(['', <>Từ giá tham chiếu {px(reference)}, qua {limit.sessions} phiên ({dm(settlement.trade)} → {dm(settlement.sell)}) giá chỉ có thể đi trong biên độ tích lũy <b>{signed(limit.up)} / {signed(limit.down)}</b>: <b>{px(reference * (1 + limit.down))} – {px(reference * (1 + limit.up))}</b>.</>]);
  for (const b of context.longBreaks ?? []) out.push(['warn', <>Trục tính theo phiên: {dm(b.from)} → {dm(b.to)} nghỉ {b.days} ngày{b.names.length ? ` (${b.names.join(', ')})` : ''}. Tin trong kỳ nghỉ chưa phản ánh vào dải.</>]);
  if (context.settlementStatus === 'symbol_exception') out.push(['warn', <>Mã có ngày tạm ngừng giao dịch trong kỳ: ngày cổ phiếu về chưa xác định.</>]);
  else if (!context.calendarComplete) out.push(['warn', context.calendarConfirmedThrough
    ? <>Lịch giao dịch sau {dm(context.calendarConfirmedThrough)} chưa được xác nhận: các ngày phía sau có thể thay đổi.</>
    : <>Lịch giao dịch chưa được xác nhận.</>]);
  out.push(['', <>Ngày cổ phiếu về được ước tính theo lịch phiên giao dịch, chưa đối chiếu lịch thanh toán VSDC.</>]);
  if (!compact) out.push(['', <>Ứng trước tiền bán không làm cổ phiếu về sớm hơn; hệ thống không nối với tài khoản chứng khoán nên không biết tình trạng tài khoản của bạn.</>]);
  return out;
}

export function SettlementCard({ symbol }) {
  const { data, error } = useSettlement(symbol);
  if (!NV2) return null;
  if (error) return <p className="nv-reason">{error}</p>;
  if (!data) return <p className="nv-note">Đang tải lịch thanh toán…</p>;
  return (
    <div>
      <SessionTimeline context={data} />
      <ul className="nv-stmts">{settlementSentences(data).map(([level, text], i) => <li key={i} className={level ? `is-${level}` : undefined}><span>{text}</span></li>)}</ul>
    </div>
  );
}
