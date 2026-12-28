import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
export default function Register() {
  const { register } = useAuth(); const navigate = useNavigate();
  const [form, setForm] = useState({ username: '', email: '', password: '', firstName: '', lastName: '' });
  const [error, setError] = useState(null); const [busy, setBusy] = useState(false);
  const set = k => e => setForm({ ...form, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError(null);
    const payload = { ...form };
    if (!payload.firstName) delete payload.firstName; if (!payload.lastName) delete payload.lastName;
    const r = await register(payload); setBusy(false);
    if (r.success) navigate('/dashboard'); else setError(r.error || 'Registration failed');
  };
  const input = { width: '100%', padding: '10px 12px', background: '#0f172a', border: '1px solid #1e293b', borderRadius: 4, color: '#e2e8f0', fontSize: 13, marginTop: 4, boxSizing: 'border-box' };
  const label = { fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 12 };
  return (
    <div style={{ minHeight: '100vh', background: '#0a0e17', color: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'JetBrains Mono, monospace', padding: 20 }}>
      <form onSubmit={submit} style={{ width: 420, maxWidth: '100%', background: '#0f172a', border: '1px solid #1e293b', borderRadius: 8, padding: 28 }}>
        <h1 style={{ fontSize: 20, marginTop: 0 }}>Create your organization</h1>
        <p style={{ color: '#94a3b8', fontSize: 13 }}>Registering creates your account and a personal organization. Password: at least 12 characters with letters and numbers.</p>
        {error && <div role="alert" style={{ color: '#fca5a5', fontSize: 13, marginBottom: 10 }}>{error}</div>}
        <label style={label} htmlFor="username">Username<input id="username" style={input} autoComplete="username" required minLength={3} maxLength={50} value={form.username} onChange={set('username')} /></label>
        <label style={label} htmlFor="email">Email<input id="email" style={input} type="email" autoComplete="email" required value={form.email} onChange={set('email')} /></label>
        <label style={label} htmlFor="password">Password<input id="password" style={input} type="password" autoComplete="new-password" required minLength={12} value={form.password} onChange={set('password')} /></label>
        <div style={{ display: 'flex', gap: 10 }}>
          <label style={{ ...label, flex: 1 }}>First name<input style={input} autoComplete="given-name" value={form.firstName} onChange={set('firstName')} /></label>
          <label style={{ ...label, flex: 1 }}>Last name<input style={input} autoComplete="family-name" value={form.lastName} onChange={set('lastName')} /></label>
        </div>
        <button style={{ width: '100%', padding: '10px', background: '#2563eb', border: 'none', borderRadius: 4, color: '#fff', cursor: 'pointer' }} type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
        <p style={{ fontSize: 12, marginTop: 16 }}><Link style={{ color: '#93c5fd' }} to="/login">Already have an account? Sign in</Link></p>
      </form>
    </div>
  );
}
