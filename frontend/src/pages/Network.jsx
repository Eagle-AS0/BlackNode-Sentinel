import React, { useEffect, useState } from 'react';
import PageShell, { styles } from '../components/PageShell';
import { useAuth } from '../hooks/useAuth';

export default function Network() {
  const { apiClient } = useAuth();
  const [apps, setApps] = useState([]);
  const [appId, setAppId] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    apiClient.get('/applications', { params: { limit: 100 } })
      .then(r => { const list = r.data.data || []; setApps(list); if (list[0]) setAppId(list[0]._id); })
      .catch(e => setError(e.response?.data?.message || 'Failed to load applications'));
  }, [apiClient]);

  const run = async () => {
    if (!appId) return;
    setBusy(true); setError(null); setResult(null);
    try { const r = await apiClient.get(`/network/scan/${appId}`); setResult(r.data.data); }
    catch (e) { setError(e.response?.data?.message || 'Network check failed'); }
    finally { setBusy(false); }
  };
  const Row = ({ k, v }) => <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '5px 0', borderBottom: '1px solid #1e293b' }}><span style={{ color: '#94a3b8' }}>{k}</span><span>{String(v ?? '—')}</span></div>;
  const openPorts = result?.ports?.ports?.filter(p => p.state === 'open') || [];

  return (
    <PageShell title="NETWORK MONITORING" sub="DNS, TLS, HTTP and authorized port checks for applications owned by your organization. Non-public targets are blocked by design.">
      <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
        <select style={{ ...styles.input, width: 280 }} value={appId} onChange={e => setAppId(e.target.value)} aria-label="Application">
          <option value="">Select an application…</option>{apps.map(a => <option key={a._id} value={a._id}>{a.name} — {a.url || 'no URL'}</option>)}
        </select>
        <button style={styles.btn} onClick={run} disabled={busy || !appId}>{busy ? 'Checking…' : 'Run network check'}</button>
      </div>
      {error && <div style={styles.error}>{error}</div>}
      {!result && !error && <div style={styles.card}><p style={styles.muted}>Choose one of your applications and run a check. Results are fetched live; history is not stored yet.</p></div>}
      {result && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 16 }}>
          <div style={styles.card}><h3 style={{ marginTop: 0 }}>DNS · {result.domain}</h3>
            <Row k="A" v={(result.dns?.a || []).join(', ')} /><Row k="AAAA" v={(result.dns?.aaaa || []).join(', ')} /><Row k="MX" v={(result.dns?.mx || []).map(m => m.exchange).join(', ')} /><Row k="ERROR" v={result.dns?.error} /></div>
          <div style={styles.card}><h3 style={{ marginTop: 0 }}>TLS</h3>
            <Row k="Subject" v={result.ssl?.subject} /><Row k="Issuer" v={result.ssl?.issuer} /><Row k="Valid to" v={result.ssl?.validTo && new Date(result.ssl.validTo).toLocaleDateString()} /><Row k="Days to expiry" v={result.ssl?.daysUntilExpiry} /><Row k="Protocol" v={result.ssl?.protocol} /><Row k="Error" v={result.ssl?.error} /></div>
          <div style={styles.card}><h3 style={{ marginTop: 0 }}>HTTP</h3>
            <Row k="Status" v={result.http?.status} /><Row k="Response time (ms)" v={result.http?.responseTime} /><Row k="Server" v={result.http?.server} /><Row k="Security headers" v={result.http?.securityScore} /><Row k="Error" v={result.http?.error} /></div>
          <div style={styles.card}><h3 style={{ marginTop: 0 }}>Open ports (authorized subset)</h3>
            {result.ports?.error ? <p style={styles.muted}>{result.ports.error}</p> : openPorts.length === 0 ? <p style={styles.muted}>No open ports in the checked subset (80/443).</p> : openPorts.map(p => <Row key={p.port} k={`${p.port} ${p.service}`} v={p.state} />)}</div>
        </div>)}
    </PageShell>
  );
}
