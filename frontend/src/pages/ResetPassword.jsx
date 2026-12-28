import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
export default function ResetPassword() {
  const { apiClient } = useAuth();
  const [params] = useSearchParams(); const navigate = useNavigate();
  const [token, setToken] = useState(params.get('token') || '');
  const [password, setPassword] = useState(''); const [error, setError] = useState(null); const [msg, setMsg] = useState(null);
  const submit = async (e) => {
    e.preventDefault(); setError(null);
    try { const r = await apiClient.post('/auth/reset-password', { token, password }); setMsg(r.data.message); setTimeout(() => navigate('/login'), 800); }
    catch (err) { setError(err.response?.data?.message || err.response?.data?.details || 'Reset failed'); }
  };
  const input = { width: '100%', padding: '10px 12px', background: '#0f172a', border: '1px solid #1e293b', borderRadius: 4, color: '#e2e8f0', fontSize: 13, marginTop: 4, boxSizing: 'border-box' };
  return (
    <div style={{ minHeight: '100vh', background: '#0a0e17', color: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'JetBrains Mono, monospace', padding: 20 }}>
      <form onSubmit={submit} style={{ width: 400, maxWidth: '100%', background: '#0f172a', border: '1px solid #1e293b', borderRadius: 8, padding: 28 }}>
        <h1 style={{ fontSize: 20, marginTop: 0 }}>Set a new password</h1>
        <p style={{ color: '#94a3b8', fontSize: 13 }}>At least 12 characters with letters and numbers. All existing sessions are revoked.</p>
        {error && <div style={{ color: '#fca5a5', fontSize: 13, marginBottom: 10 }}>{error}</div>}
        {msg && <div style={{ color: '#86efac', fontSize: 13, marginBottom: 10 }}>{msg}</div>}
        <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 10 }}>Reset token<input style={input} value={token} onChange={e => setToken(e.target.value)} required /></label>
        <label style={{ fontSize: 12, color: '#94a3b8' }}>New password<input style={input} type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={12} /></label>
        <button style={{ width: '100%', marginTop: 16, padding: '10px', background: '#2563eb', border: 'none', borderRadius: 4, color: '#fff', cursor: 'pointer' }} type="submit">Update password</button>
        <p style={{ fontSize: 12, marginTop: 14 }}><Link style={{ color: '#93c5fd' }} to="/login">Back to login</Link></p>
      </form>
    </div>
  );
}
