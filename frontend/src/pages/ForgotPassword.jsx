import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
export default function ForgotPassword() {
  const { apiClient } = useAuth();
  const [email, setEmail] = useState(''); const [msg, setMsg] = useState(null); const [error, setError] = useState(null); const [devToken, setDevToken] = useState(null);
  const submit = async (e) => {
    e.preventDefault(); setError(null);
    try {
      const r = await apiClient.post('/auth/forgot-password', { email });
      setMsg(r.data.data.message);
      if (r.data.data.devResetToken) setDevToken(r.data.data.devResetToken);
    } catch { setError('Unable to process the request right now.'); }
  };
  const input = { width: '100%', padding: '10px 12px', background: '#0f172a', border: '1px solid #1e293b', borderRadius: 4, color: '#e2e8f0', fontSize: 13, marginTop: 4, boxSizing: 'border-box' };
  return (
    <div style={{ minHeight: '100vh', background: '#0a0e17', color: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'JetBrains Mono, monospace', padding: 20 }}>
      <form onSubmit={submit} style={{ width: 400, maxWidth: '100%', background: '#0f172a', border: '1px solid #1e293b', borderRadius: 8, padding: 28 }}>
        <h1 style={{ fontSize: 20, marginTop: 0 }}>Reset your password</h1>
        <p style={{ color: '#94a3b8', fontSize: 13 }}>Enter your account email. If it exists, a single-use reset link valid for 30 minutes is issued (email delivery requires SMTP configuration in production).</p>
        {error && <div style={{ color: '#fca5a5', fontSize: 13, marginBottom: 10 }}>{error}</div>}
        {msg && <div style={{ color: '#86efac', fontSize: 13, marginBottom: 10 }}>{msg}</div>}
        {devToken && <div style={{ fontSize: 12, marginBottom: 10 }}>Local development only — your reset token: <code style={{ color: '#93c5fd', wordBreak: 'break-all' }}>{devToken}</code> <Link style={{ color: '#93c5fd' }} to={`/reset-password?token=${encodeURIComponent(devToken)}`}>Open reset form</Link></div>}
        <label style={{ fontSize: 12, color: '#94a3b8' }}>Email<input style={input} type="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
        <button style={{ width: '100%', marginTop: 16, padding: '10px', background: '#2563eb', border: 'none', borderRadius: 4, color: '#fff', cursor: 'pointer' }} type="submit">Request reset link</button>
        <p style={{ fontSize: 12, marginTop: 14 }}><Link style={{ color: '#93c5fd' }} to="/login">Back to login</Link></p>
      </form>
    </div>
  );
}
