import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/index.js';
import { navigate } from '../app/navigation.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [signedOutReason, setSignedOutReason] = useState('');

  useEffect(() => {
    let active = true;
    const clearSession = (event) => {
      if (!active) return;
      setUser(null);
      if (!event.detail) return;
      setSignedOutReason(event.detail);
      if (window.location.pathname === '/') navigate('/login');   // "/" is the landing page, without the login form
    };
    window.addEventListener('stocksense:unauthorized', clearSession);
    // Only a 401 means "signed out". Rate limiting (429), network or server errors are retried with
    // backoff so a valid session is not mistaken for a logged-out one.
    const loadSession = async () => {
      for (let attempt = 0; ; attempt += 1) {
        try {
          const session = await api.auth.me();
          return session?.user ?? null;
        } catch (error) {
          if (error.status === 401 || attempt >= 4) return null;
          await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
        }
      }
    };
    loadSession()
      .then((sessionUser) => { if (active) setUser(sessionUser); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; window.removeEventListener('stocksense:unauthorized', clearSession); };
  }, []);

  // Coming back to this window: find out at once that another login ended the session (a 401 clears it, see above).
  useEffect(() => {
    if (!user) return undefined;
    const recheck = () => { api.auth.me().catch(() => {}); };
    window.addEventListener('focus', recheck);
    return () => window.removeEventListener('focus', recheck);
  }, [user]);

  const value = useMemo(() => ({
    user,
    loading,
    signedOutReason,
    // Returns { otp_required, challenge_id } when the server mailed a login code; the page then calls verifyLogin.
    async login(credentials) {
      setSignedOutReason('');
      const session = await api.auth.login(credentials);
      if (session.otp_required) return session;
      setUser(session.user);
      return session;
    },
    async verifyLogin(challenge) {
      const session = await api.auth.verifyLogin(challenge);
      setUser(session.user);
      return session;
    },
    async changePassword(credentials) {
      const session = await api.auth.changePassword(credentials);
      setUser(session.user);
      return session.user;
    },
    async logout() {
      await api.auth.logout();
      setUser(null);
    },
  }), [user, loading, signedOutReason]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
