import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext.jsx';
import { api } from '../../api/index.js';
import { ROLE_LABELS } from '@stocksense/core/access';

const dateTime = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });

const CONSENT_LABELS = { terms_of_service: 'Điều khoản sử dụng', privacy_notice: 'Thông báo xử lý dữ liệu cá nhân', trader_terms: 'Điều khoản sử dụng chuyên nghiệp (Trader)' };

function endSession() {
  window.dispatchEvent(new Event('stocksense:unauthorized'));
}

export function AccountPage() {
  const { user } = useAuth();
  const [consents, setConsents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.account.consents().then((result) => { if (active) setConsents(result.items); })
      .catch((requestError) => { if (active) setError(requestError.message || 'Không tải được dữ liệu tài khoản.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function deleteAccount(event) {
    event.preventDefault();
    setBusy('delete'); setError('');
    try {
      await api.account.deleteAccount(deletePassword);
      endSession();
    } catch (requestError) {
      setError(requestError.message || 'Không thể xóa tài khoản.');
      setBusy('');
    }
  }

  if (loading) return <section className="content"><p className="loading-card">Đang tải…</p></section>;

  return <section className="content account-page">
    <header className="pagehead"><div><h1>Quản lý tài khoản</h1><p>Vai trò hiện tại: <strong>{ROLE_LABELS[user.role] ?? user.role}</strong></p></div></header>
    {error && <div className="note bad" role="alert">{error}</div>}

    <section className="card">
      <div className="card-h"><div><h2>Đồng ý đã lưu</h2><p className="small muted">Lịch sử đồng ý điều khoản và chính sách dữ liệu cá nhân.</p></div></div>
      {!consents.length ? <p className="small muted">Chưa có bản ghi đồng ý.</p> : <ul>{consents.map((item, index) => (
        <li key={index} className="small">{CONSENT_LABELS[item.doc_type] || item.doc_type} · phiên bản {item.version} · {dateTime.format(new Date(item.accepted_at))}</li>
      ))}</ul>}
    </section>

    {user.role !== 'admin' && <section className="card danger-zone">
      <div className="card-h"><div><h2>Xóa tài khoản</h2><p className="small muted">Xóa toàn bộ watchlist, danh mục, kế hoạch giao dịch, nhật ký, phiên chat và kênh thông báo. Không thể hoàn tác.</p></div></div>
      {!confirmingDelete
        ? <button className="btn bad" type="button" onClick={() => setConfirmingDelete(true)}>Xóa tài khoản của tôi</button>
        : <form onSubmit={deleteAccount}>
          <label className="field"><span>Nhập mật khẩu để xác nhận</span><input type="password" autoComplete="current-password" required value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} /></label>
          <div className="admin-row-actions">
            <button className="btn bad" type="submit" disabled={busy === 'delete'}>{busy === 'delete' ? 'Đang xóa…' : 'Xác nhận xóa vĩnh viễn'}</button>
            <button className="btn" type="button" onClick={() => { setConfirmingDelete(false); setDeletePassword(''); }}>Hủy</button>
          </div>
        </form>}
    </section>}
  </section>;
}
