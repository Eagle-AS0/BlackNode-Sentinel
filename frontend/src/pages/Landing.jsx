import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
export default function Landing() {
  const { isAuthenticated } = useAuth();
  const features = [
    ['Runtime protection agent', 'Express middleware that inspects requests before your handler runs and blocks SQLi, XSS, command injection and path traversal.'],
    ['Real-time SOC dashboard', 'Agent telemetry lands in MongoDB and streams to org-scoped dashboards over authenticated Socket.IO.'],
    ['Tenant isolation', 'Organization-scoped data, hashed agent keys, rotating refresh sessions and role checks loaded from the database.'],
    ['Safe scanning', 'Authenticated, SSRF-guarded scans against applications your organization owns — never arbitrary hosts.'],
    ['Threat intelligence', 'NVD CVEs and OTX pulses cached by the backend poller with graceful upstream failure.'],
    ['Honest ML baseline', 'The optional detection service is a transparent weighted-rule baseline (v2), not a pretend AI model.'],
  ];
  return (
    <div style={{ minHeight: '100vh', background: '#0a0e17', color: '#e2e8f0', fontFamily: 'JetBrains Mono, monospace' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', padding: '18px 32px', borderBottom: '1px solid #1e293b', flexWrap: 'wrap', gap: 12 }}>
        <strong>BLACKNODE SENTINEL</strong>
        <nav style={{ display: 'flex', gap: 18, fontSize: 13 }}>
          <Link style={{ color: '#cbd5e1', textDecoration: 'none' }} to="/privacy">Privacy</Link>
          <Link style={{ color: '#cbd5e1', textDecoration: 'none' }} to="/terms">Terms</Link>
          {isAuthenticated ? <Link style={{ color: '#93c5fd' }} to="/dashboard">Open dashboard</Link> : <><Link style={{ color: '#cbd5e1' }} to="/login">Sign in</Link><Link style={{ color: '#93c5fd' }} to="/register">Get started</Link></>}
        </nav>
      </header>
      <main style={{ maxWidth: 1080, margin: '0 auto', padding: '56px 24px' }}>
        <h1 style={{ fontSize: 40, lineHeight: 1.15, margin: '0 0 16px' }}>Runtime application protection, from signal to SOC.</h1>
        <p style={{ color: '#94a3b8', fontSize: 16, maxWidth: 760 }}>Install the agent in your Node.js app, send telemetry to BlackNode Sentinel, and watch detections stream into a multi-tenant security dashboard — with tenant isolation and scanner guardrails engineered in, not bolted on.</p>
        <div style={{ display: 'flex', gap: 12, margin: '26px 0 44px', flexWrap: 'wrap' }}>
          <Link style={{ background: '#2563eb', color: '#fff', padding: '12px 20px', borderRadius: 6, textDecoration: 'none' }} to={isAuthenticated ? '/dashboard' : '/register'}>{isAuthenticated ? 'Open dashboard' : 'Create free account'}</Link>
          <Link style={{ border: '1px solid #334155', color: '#e2e8f0', padding: '12px 20px', borderRadius: 6, textDecoration: 'none' }} to="/login">Sign in</Link>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 16 }}>
          {features.map(([t, d]) => (
            <section key={t} style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 8, padding: 20 }}>
              <h2 style={{ fontSize: 16, marginTop: 0 }}>{t}</h2><p style={{ color: '#94a3b8', fontSize: 13, lineHeight: 1.6 }}>{d}</p>
            </section>))}
        </div>
        <p style={{ color: '#64748b', fontSize: 12, marginTop: 40 }}>Open-source (MIT). See the repository documentation for architecture, agent integration and known limitations.</p>
      </main>
    </div>
  );
}
