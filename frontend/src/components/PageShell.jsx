import React from 'react';
import Navbar from './Navbar';
export const styles = {
  page: { display: 'flex', minHeight: '100vh', background: '#0a0e17', color: '#e2e8f0', fontFamily: 'JetBrains Mono, monospace' },
  main: { flex: 1, padding: 32, overflow: 'auto', minWidth: 0 },
  title: { fontSize: 26, fontWeight: 700, margin: 0 },
  sub: { color: '#64748b', fontSize: 13, marginTop: 8 },
  card: { background: '#0f172a', border: '1px solid #1e293b', borderRadius: 8, padding: 20 },
  input: { width: '100%', padding: '10px 12px', background: '#0f172a', border: '1px solid #1e293b', borderRadius: 4, color: '#e2e8f0', fontSize: 13, fontFamily: 'JetBrains Mono, monospace', boxSizing: 'border-box' },
  btn: { padding: '9px 16px', background: '#2563eb', border: 'none', borderRadius: 4, color: '#fff', fontSize: 13, fontFamily: 'JetBrains Mono, monospace', cursor: 'pointer' },
  btnGhost: { padding: '8px 14px', background: 'transparent', border: '1px solid #334155', borderRadius: 4, color: '#e2e8f0', fontSize: 12, fontFamily: 'JetBrains Mono, monospace', cursor: 'pointer' },
  error: { color: '#fca5a5', background: '#450a0a', border: '1px solid #991b1b', padding: '10px 14px', borderRadius: 6, fontSize: 13 },
  muted: { color: '#64748b', fontSize: 12 },
};
export const sevColor = { critical: '#ef4444', high: '#f97316', medium: '#eab308', low: '#38bdf8', info: '#94a3b8' };
export function SevChip({ s }) {
  const c = sevColor[s] || '#94a3b8';
  return <span style={{ color: c, border: `1px solid ${c}`, borderRadius: 999, padding: '1px 8px', fontSize: 11 }}>{String(s || '-').toUpperCase()}</span>;
}
export default function PageShell({ title, sub, children, actions }) {
  return (
    <div style={styles.page}>
      <Navbar />
      <div style={styles.main}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', marginBottom: 24 }}>
          <div><h1 style={styles.title}>{title}</h1>{sub && <p style={styles.sub}>{sub}</p>}</div>
          {actions}
        </div>
        {children}
      </div>
    </div>
  );
}
