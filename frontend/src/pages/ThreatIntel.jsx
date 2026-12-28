import React, { useCallback, useEffect, useState } from 'react';
import PageShell, { styles, SevChip } from '../components/PageShell';
import { useAuth } from '../hooks/useAuth';

export default function ThreatIntel() {
  const { apiClient } = useAuth();
  const [tab, setTab] = useState('cves');
  const [feed, setFeed] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try { setError(null); const r = await apiClient.get('/threat-intel/feed'); setFeed(r.data.data); }
    catch (e) { setError(e.response?.data?.message || 'Threat intelligence feed unavailable'); }
    finally { setLoading(false); }
  }, [apiClient]);
  useEffect(() => { load(); }, [load]);

  const refreshRemote = async () => {
    setBusy(true); setError(null);
    try { await apiClient.get(tab === 'cves' ? '/threat-intel/cves' : '/threat-intel/pulses'); await load(); }
    catch (e) { setError(e.response?.data?.message || 'Upstream refresh failed; showing cached data.'); }
    finally { setBusy(false); }
  };

  const cves = (feed?.cves || []).map(x => x.data || x);
  const pulses = (feed?.pulses || []).map(x => x.data || x);
  return (
    <PageShell title="THREAT INTELLIGENCE" sub="CVE and OTX feed data cached by the backend poller (7-day CVE / 3-day pulse retention)"
      actions={<><button style={{ ...styles.btnGhost, marginRight: 8 }} onClick={() => setTab('cves')}>CVEs</button><button style={{ ...styles.btnGhost, marginRight: 8 }} onClick={() => setTab('pulses')}>OTX pulses</button><button style={styles.btn} onClick={refreshRemote} disabled={busy}>{busy ? 'Refreshing…' : 'Refresh from upstream'}</button></>}>
      {error && <div style={styles.error}>{error}</div>}
      {loading ? <p style={styles.muted}>Loading…</p> : (
        <div style={styles.card}>
          {tab === 'cves' ? (cves.length === 0 ? <p style={styles.muted}>No CVEs cached yet. The poller runs every 60s; use “Refresh from upstream” to fetch now.</p> : (
            <div style={{ display: 'grid', gap: 12 }}>{cves.map((c, i) => (
              <div key={c.id || i} style={{ borderBottom: '1px solid #1e293b', paddingBottom: 10 }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}><strong>{c.id}</strong><SevChip s={c.severity} /><span style={styles.muted}>CVSS {c.cvssScore ?? 'n/a'} · {c.published || ''}</span></div>
                <div style={{ fontSize: 13, marginTop: 4 }}>{c.description}</div>
              </div>))}</div>))
          : (pulses.length === 0 ? <p style={styles.muted}>No OTX pulses cached yet.</p> : (
            <div style={{ display: 'grid', gap: 12 }}>{pulses.map((p, i) => (
              <div key={p.id || i} style={{ borderBottom: '1px solid #1e293b', paddingBottom: 10 }}>
                <strong>{p.name}</strong> <span style={styles.muted}>· {(p.tags || []).join(', ')}</span>
                <div style={{ fontSize: 13, marginTop: 4 }}>{p.description}</div>
                <div style={styles.muted}>{(p.indicators || []).length} indicators shown · {p.created || ''}</div>
              </div>))}</div>))}
        </div>)}
    </PageShell>
  );
}
