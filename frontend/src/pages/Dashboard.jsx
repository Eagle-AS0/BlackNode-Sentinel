import React, { useCallback, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import PageShell, { styles, SevChip, sevColor } from '../components/PageShell';
import { useAuth } from '../hooks/useAuth';

export default function Dashboard() {
  const { apiClient, token } = useAuth();
  const [stats, setStats] = useState(null);
  const [apps, setApps] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [s, a, e] = await Promise.all([
        apiClient.get('/events/stats/overview'),
        apiClient.get('/applications', { params: { limit: 100 } }),
        apiClient.get('/events', { params: { limit: 10 } }),
      ]);
      setStats(s.data.data); setApps(a.data.data || []); setEvents(e.data.data || []);
    } catch (err) { setError(err.response?.data?.message || 'Failed to load dashboard data'); }
    finally { setLoading(false); }
  }, [apiClient]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const fallback = setInterval(load, 30000);
    if (!token) return () => clearInterval(fallback);
    let socket;
    try {
      socket = io(window.location.origin, { auth: { token }, transports: ['websocket', 'polling'] });
      socket.on('security-event', () => load());
      socket.on('connect_error', () => {});
    } catch { /* polling fallback remains active */ }
    return () => { clearInterval(fallback); socket?.disconnect(); };
  }, [token, load]);

  const total = stats?.total ?? events.length;
  const blocked = stats?.blocked ?? 0;
  const bySev = {};
  (stats?.bySeverity || []).forEach(r => { bySev[r._id] = r.count; });
  const card = (label, value) => (
    <div style={styles.card}><div style={{ fontSize: 12, color: '#64748b' }}>{label}</div><div style={{ fontSize: 30, fontWeight: 700, marginTop: 6 }}>{value}</div></div>
  );
  return (
    <PageShell title="DASHBOARD" sub="Live overview from your organization's monitored applications" actions={<button style={styles.btnGhost} onClick={load}>Refresh</button>}>
      {error && <div style={styles.error}>{error}</div>}
      {loading ? <p style={styles.muted}>Loading…</p> : (<>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 16, marginBottom: 20 }}>
          {card('TOTAL EVENTS', total)}{card('BLOCKED', blocked)}{card('APPLICATIONS', apps.length)}{card('CRITICAL', bySev.critical || 0)}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 16 }}>
          <div style={styles.card}>
            <h3 style={{ marginTop: 0 }}>Severity breakdown</h3>
            {Object.keys(sevColor).map(k => (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '5px 0' }}>
                <span style={{ color: sevColor[k] }}>{k.toUpperCase()}</span><span>{bySev[k] || 0}</span>
              </div>))}
          </div>
          <div style={styles.card}>
            <h3 style={{ marginTop: 0 }}>Recent events</h3>
            {events.length === 0 ? <p style={styles.muted}>No security events yet. Connect the agent to a monitored application to see live detections here.</p>
              : events.map(e => (
                <div key={e._id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '7px 0', borderBottom: '1px solid #1e293b', fontSize: 12 }}>
                  <span>{e.eventType}<span style={styles.muted}> · {e.source?.path || ''}</span></span><SevChip s={e.severity} />
                </div>))}
          </div>
        </div>
      </>)}
    </PageShell>
  );
}
