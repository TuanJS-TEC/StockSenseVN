import { useEffect, useState } from 'react';
import { api } from '../../api/index.js';

const dateTime = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' });
const FILTER_LABELS = { pass: 'Đạt', input_blocked: 'Chặn đầu vào', output_blocked: 'Chặn đầu ra' };

// FR-M12-07: chat log for analysts and admins. The API sends approved metadata only, never message content (spec 2026-11-30 §10.2).
export function AdminChatLogPage() {
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.admin.chatLog({ status })
      .then((result) => { if (active) { setItems(result.items); setError(''); } })
      .catch((requestError) => { if (active) setError(requestError.message || 'Không tải được nhật ký Chat.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [status]);

  const blocked = items.filter((item) => item.status === 'blocked').length;

  return <section className="content admin-users-page">
    <header className="pagehead"><div><span className="eyebrow">QUẢN TRỊ | CHAT</span><h1>Nhật ký Chat</h1>
      <p>Mỗi lượt hỏi đáp kèm mã yêu cầu, ý định, cách tạo câu trả lời, kết quả lọc, độ trễ và kết quả từng phần.</p></div>
      <span className="chip info">CHỈ METADATA</span></header>
    <div className="note info">Nhật ký không chứa nội dung câu hỏi, câu trả lời hay email người dùng.</div>
    {error && <div className="note bad" role="alert">{error}</div>}
    <section className="card">
      <div className="card-h"><div><h2>Lượt hỏi đáp gần đây</h2><p className="small muted">{items.length} lượt · {blocked} câu trả lời bị chặn</p></div>
        <div className="seg">{[['', 'Tất cả'], ['blocked', 'Bị chặn'], ['complete', 'Hoàn tất']].map(([value, label]) => <button key={label} type="button" className={status === value ? 'on' : ''} onClick={() => setStatus(value)}>{label}</button>)}</div></div>
      {loading ? <p className="loading-card">Đang tải nhật ký…</p> : <div className="tw"><table><thead><tr>
        <th>Thời gian</th><th>Mã yêu cầu</th><th>Vai trò</th><th>Ý định</th><th>Lọc</th><th>Bộ trả lời</th><th>Độ trễ</th><th>Từng phần</th>
      </tr></thead><tbody>{items.map((item, i) => <tr key={item.request_id ?? `${item.created_at}-${i}`}>
        <td className="num">{dateTime.format(new Date(item.created_at))}</td>
        <td className="small">{item.request_id ?? '—'}</td>
        <td>{item.user_role}</td>
        <td>{item.intent ?? '—'}{item.personal && <> <span className="chip hold">cá nhân</span></>}</td>
        <td><span className={`chip ${item.status === 'blocked' ? 'down' : 'up'}`}>{FILTER_LABELS[item.filter_result] ?? item.filter_result ?? '—'}</span></td>
        <td className="small">{item.engine ?? '—'}{item.planner_fallback && <><br /><span className="muted">Bonsai không dùng: {item.planner_fallback}</span></>}</td>
        <td className="num">{item.latency_ms == null ? '—' : `${item.latency_ms} ms`}</td>
        <td className="small">{item.parts.length ? item.parts.map((part) => `${part.intent}: ${part.status}`).join(', ') : '—'}</td>
      </tr>)}{!items.length && <tr><td colSpan="8" className="empty-row">Chưa có lượt hỏi đáp nào.</td></tr>}
      </tbody></table></div>}
    </section>
  </section>;
}
