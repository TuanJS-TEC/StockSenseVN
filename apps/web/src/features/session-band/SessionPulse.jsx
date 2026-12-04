// NV1 / UC-33: is today's move normal for this symbol? Level against its own σ over 250 sessions, volume against the
// same time of day, the part not explained by VN-Index (β), and the model's volatility level when there is a band.
import { useEffect, useState } from 'react';
import { excessMove, pulseLevel, pulseVersusModel, PULSE_TEXT, relativeVolume, vnMinutes, volumeMark } from '@stocksense/core/session-band';
import { api } from '../../api/index.js';
import { liveBoard, useLiveBoard } from '../price-board/liveBoardStore.js';
import { NV1 } from './flags.js';
import './session-band.css';

const pct = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const one = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const int = new Intl.NumberFormat('vi-VN');
const signed = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${pct.format(Math.abs(v))}%`;
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const LEVEL_TEXT = { low: 'thấp', normal: 'bình thường', high: 'cao' };

export function usePulseProfile(symbol) {
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!NV1 || !symbol) return undefined;
    let alive = true;
    setData(null);
    api.symbols.pulseProfile(symbol).then((value) => { if (alive) setData(value); }, (error) => { if (alive) setData({ profile: null, reason: error.message }); });
    return () => { alive = false; };
  }, [symbol]);
  return data;
}

// Pulse of one symbol from its live board row; null fields when an input is missing.
export function computePulse(row, data, indexChangePct, now = Date.now()) {
  const profile = data?.profile ?? null;
  const minutes = vnMinutes(now);
  const level = pulseLevel({ price: row?.price, reference: row?.reference, ceiling: row?.ceiling, floor: row?.floor, minutes, session: row?.session,
    sigma250Pct: profile?.sigma250Pct, adv20Value: profile?.adv20Value, minAdv20Value: data?.minAdv20Value, sessions: profile?.sessions ?? 0 });
  const changePct = row?.price > 0 && row?.reference > 0 ? (row.price / row.reference - 1) * 100 : null;
  const volume = level.key === 'warming' ? null : relativeVolume(row?.volume, minutes, profile);
  const excess = profile?.betaSessions >= 60 ? excessMove(changePct, profile.beta250, indexChangePct) : null;
  return { level, changePct, volume, excess, profile, minutes };
}

export function PulseLabel({ pulse }) {
  const { key, z } = pulse.level;
  return <span className={`nv-pl is-${key}`}>{PULSE_TEXT[key]}{z != null ? ` · ${one.format(z)}σ` : ''}</span>;
}

export function SessionPulse({ symbol, riskLevel = null, detailed = true }) {
  const { board } = useLiveBoard();
  useEffect(() => liveBoard.retain(), []);
  const data = usePulseProfile(symbol);
  if (!NV1) return null;
  const row = board?.rows.get(symbol);
  const vnIndex = board?.indices?.find((ix) => ix.code === 'VNINDEX');
  if (!row) return <p className="nv-reason">Chưa có dòng bảng giá của {symbol} để tính nhịp phiên.</p>;
  if (!data) return <p className="nv-note">Đang tải hồ sơ nhịp…</p>;
  const pulse = computePulse(row, data, vnIndex?.changePercent ?? null);
  const versus = pulseVersusModel(pulse.level.key, riskLevel);
  const bigMarket = Math.abs(vnIndex?.changePercent ?? 0) >= 3;
  const profile = pulse.profile;
  const callout = versus === 'above_model'
    ? <div className="nv-callout is-warn">Mô hình xếp mức biến động <b>thấp</b> nhưng hôm nay nhịp <b>rất mạnh</b>: biến động vượt mức mô hình dự kiến — nên đọc thêm tin của {symbol}.</div>
    : versus && riskLevel ? <div className="nv-callout">Mức biến động mô hình dự kiến cho T+2: <b>{LEVEL_TEXT[riskLevel]}</b>; nhịp hôm nay: <b>{PULSE_TEXT[pulse.level.key]}</b>.</div> : null;
  const levelNote = {
    warming: '15 phút đầu phiên và phiên ATO không xếp mức.',
    limit_up: `Giá bị chặn ở trần nên % thay đổi đánh giá thấp áp lực thật; dư mua bước 1: ${int.format(row.bids?.[0]?.[1] ?? 0)} cp.`,
    limit_down: `Giá bị chặn ở sàn nên % thay đổi đánh giá thấp áp lực thật; dư bán bước 1: ${int.format(row.asks?.[0]?.[1] ?? 0)} cp.`,
    illiquid: 'Giá trị giao dịch bình quân 20 phiên dưới ngưỡng cấu hình: không xếp mức.',
    no_history: profile ? `Mới có ${profile.sessions} phiên giá, cần 250 phiên để so với chính mã.` : data.reason,
    no_trade: 'Chưa khớp lệnh hôm nay.',
  }[pulse.level.key];
  if (!detailed) {
    return (
      <div>
        <p style={{ margin: 0 }}>Nhịp hôm nay so với chính {symbol}: <PulseLabel pulse={pulse} /></p>
        {levelNote && <p className="nv-note">{levelNote}</p>}
        {callout}
      </div>
    );
  }
  const volumeText = pulse.volume ? `${one.format(pulse.volume.ratio)}×` : '—';
  const volumeNote = !pulse.volume ? (pulse.level.key === 'warming' ? 'đang tích lũy dữ liệu' : 'chưa có hồ sơ khối lượng')
    : pulse.volume.basis === 'same_time' ? `so với TB 20 phiên tới ${hhmm(volumeMark(pulse.minutes))}`
      : `so với cả ngày (mới có ${profile?.minuteSessions ?? 0}/20 phiên nến phút)`;
  return (
    <div>
      <div className="nv-pulse">
        <div style={bigMarket ? { opacity: 0.6 } : undefined}>
          <small>Nhịp so với chính mã</small>
          <b><PulseLabel pulse={pulse} /></b>
          <span>{pulse.level.z != null ? `${signed(pulse.level.changePct)} ÷ σ₂₅₀ ${pct.format(profile.sigma250Pct)}%` : levelNote}</span>
        </div>
        <div><small>KL so với cùng giờ</small><b>{volumeText}</b><span>{volumeNote}</span></div>
        <div style={bigMarket ? { background: 'color-mix(in srgb, var(--accent) 10%, transparent)' } : undefined}>
          <small>Lệch riêng so với VN-Index</small>
          <b className={pulse.excess > 0 ? 'tone-up' : pulse.excess < 0 ? 'tone-down' : undefined}>{pulse.excess == null ? '—' : signed(pulse.excess)}</b>
          <span>{pulse.excess == null ? (profile ? 'chưa đủ phiên VN-Index để tính β' : 'chưa có hồ sơ') : `${signed(pulse.changePct)} − β ${pct.format(profile.beta250)} × VN-Index ${signed(vnIndex.changePercent)}`}</span>
        </div>
        <div>
          <small>Mô hình dự kiến (T+2)</small>
          <b>{riskLevel ? LEVEL_TEXT[riskLevel] : '—'}</b>
          <span>{riskLevel ? 'mức biến động so với 250 phiên của mã' : 'chưa có dải — nhịp vẫn tính được'}</span>
        </div>
      </div>
      {callout}
      <p className="nv-note">Hồ sơ nhịp phiên {profile ? `ngày ${profile.tradeDate.slice(8, 10)}/${profile.tradeDate.slice(5, 7)}` : '—'} · σ, β từ giá điều chỉnh 250 phiên; KL cùng giờ từ nến 1 phút DNSE. Không phải khuyến nghị.</p>
    </div>
  );
}
