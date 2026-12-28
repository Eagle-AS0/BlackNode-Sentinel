import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
export default function Login() {
  const { login } = useAuth(); const navigate = useNavigate();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [error, setError] = useState(null); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError(null);
    const r = await login(email, password); setBusy(false);
    if (r.success) navigate('/dashboard'); else setError(r.error || 'Login failed');
  };
  const input = { width: '100%', padding: '10px 12px', background: '#0f172a', border: '1px solid #1e293b', borderRadius: 4, color: '#e2e8f0', fontSize: 13, marginTop: 4, boxSizing: 'border-box' };
  const label = { fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 12 };
  return (
    <div style={{ minHeight: '100vh', background: '#0a0e17', color: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'JetBrains Mono, monospace', padding: 20 }}>
      <form onSubmit={submit} style={{ width: 400, maxWidth: '100%', background: '#0f172a', border: '1px solid #1e293b', borderRadius: 8, padding: 28 }}>
        <h1 style={{ fontSize: 20, marginTop: 0 }}>BlackNode Sentinel</h1>
        <p style={{ color: '#94a3b8', fontSize: 13 }}>Sign in to your security operations dashboard</p>
        {error && <div role="alert" style={{ color: '#fca5a5', fontSize: 13, marginBottom: 10 }}>{error}</div>}
        <label style={label} htmlFor="email">Email<input id="email" style={input} type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label style={label} htmlFor="password">Password<input id="password" style={input} type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
        <button style={{ width: '100%', padding: '10px', background: '#2563eb', border: 'none', borderRadius: 4, color: '#fff', cursor: 'pointer' }} type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <p style={{ fontSize: 12, marginTop: 16, display: 'flex', justifyContent: 'space-between' }}>
          <Link style={{ color: '#93c5fd' }} to="/register">Create account</Link>
          <Link style={{ color: '#93c5fd' }} to="/forgot-password">Forgot password?</Link>
        </p>
      </form>
    </div>
  );
}
