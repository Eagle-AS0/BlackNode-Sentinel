import React, { useEffect, useState } from 'react';
import PageShell, { styles } from '../components/PageShell';
import { useAuth } from '../hooks/useAuth';
export default function Reports() {
  const { apiClient } = useAuth();
  const [summary, setSummary] = useState(null); const [error, setError] = useState(null); const [busy, setBusy] = useState(false);
  useEffect(() => { apiClient.get('/reports/summary').then(r => setSummary(r.data.data)).catch(e => setError(e.response?.data?.message || 'Failed to load report')); }, [apiClient]);
  const csv = async () => {
    setBusy(true);
    try {
      const r = await apiClient.get('/reports/export.csv', { responseType: 'blob', params: { limit: 1000 } });
      const url = URL.createObjectURL(r.data); const a = document.createElement('a'); a.href = url; a.download = 'blacknode-events.csv'; a.click(); URL.revokeObjectURL(url);
    } catch { setError('CSV export failed'); } finally { setBusy(false); }
  };
  const Row = ({ k, v }) => <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid #1e293b', fontSize: 13 }}><span style={{ color: '#94a3b8' }}>{k}</span><span>{v}</span></div>;
  return (
    <PageShell title="REPORTS" sub="Organization security summary (PDF export is not implemented yet — CSV is available)">
      {error && <div style={styles.error}>{error}</div>}
      {!summary && !error && <p style={styles.muted}>Loading…</p>}
      {summary && <div style={{ display: 'grid', gap: 16, maxWidth: 640 }}>
        <div style={styles.card}>
          <Row k="Applications" v={summary.applications} /><Row k="Total events" v={summary.total} /><Row k="Blocked" v={summary.blocked} />
          {(summary.bySeverity || []).map(r => <Row key={r._id} k={`Severity: ${r._id}`} v={r.count} />)}
          {(summary.byType || []).map(r => <Row key={r._id} k={`Type: ${r._id}`} v={r.count} />)}
          <p style={styles.muted}>Generated {new Date(summary.generatedAt).toLocaleString()}</p>
        </div>
        <button style={{ ...styles.btn, justifySelf: 'start' }} onClick={csv} disabled={busy}>{busy ? 'Preparing…' : 'Export events as CSV (up to 1000)'}</button>
      </div>}
    </PageShell>
  );
}
