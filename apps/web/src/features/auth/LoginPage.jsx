import { useState } from 'react';
import { useAuth } from '../../auth/AuthContext.jsx';
import { navigate } from '../../app/navigation.js';

export function LoginPage() {
  const { login, verifyLogin, signedOutReason } = useAuth();
  const isMockMode = import.meta.env.VITE_API_MODE !== 'real';
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [challengeId, setChallengeId] = useState(null);
  const [code, setCode] = useState('');

  async function run(action) {
    setError('');
    setSubmitting(true);
    try {
      await action();
    } catch (loginError) {
      setError(loginError.message || 'Không thể đăng nhập.');
    } finally {
      setSubmitting(false);
    }
  }

  // Also "send a new code": the password step again opens a fresh challenge.
  const sendPassword = () => run(async () => {
    const session = await login(form);
    if (session.otp_required) { setChallengeId(session.challenge_id); setCode(''); }
  });

  if (challengeId) {
    return (
      <form className="login-form" onSubmit={(event) => { event.preventDefault(); run(() => verifyLogin({ challenge_id: challengeId, code })); }}>
        <h1>Nhập mã đăng nhập</h1>
        <p className="muted">Mã 6 chữ số đã được gửi tới {form.email}. Mã hết hạn sau 10 phút.</p>
        <div className="field">
          <label htmlFor="lg-c">Mã đăng nhập</label>
          <input id="lg-c" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus
            value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} />
        </div>
        {error && <div className="note bad" role="alert">{error}</div>}
        <button className="btn pri" type="submit" style={{ justifyContent: 'center', padding: 10 }} disabled={submitting}>
          {submitting ? 'Đang kiểm tra…' : 'Xác nhận'}
        </button>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <button className="text-button" type="button" disabled={submitting} onClick={sendPassword}>Gửi lại mã</button>
          <button className="text-button" type="button" onClick={() => { setChallengeId(null); setError(''); }}>Quay lại</button>
        </div>
      </form>
    );
  }

  return (
    <form className="login-form" onSubmit={(event) => { event.preventDefault(); sendPassword(); }}>
      <h1>Đăng nhập</h1>
      {signedOutReason && <div className="note warn" role="alert">{signedOutReason}</div>}
      <div className="field">
        <label htmlFor="lg-e">Email</label>
        <input id="lg-e" type="email" placeholder="ban@example.com" autoComplete="username" required
          value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="lg-p">Mật khẩu</label>
        <input id="lg-p" type="password" autoComplete="current-password" required
          value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
      </div>
      {error && <div className="note bad" role="alert">{error}</div>}
      <button className="btn pri" type="submit" style={{ justifyContent: 'center', padding: 10 }} disabled={submitting}>
        {submitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
      </button>
      {!isMockMode && <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        {import.meta.env.VITE_PASSWORD_RESET_ENABLED === 'true' && <button className="text-button" type="button" onClick={() => navigate('/forgot-password')}>Quên mật khẩu?</button>}
        <button className="text-button" type="button" onClick={() => navigate('/register')}>Chưa có tài khoản? Đăng ký</button>
      </div>}
    </form>
  );
}
