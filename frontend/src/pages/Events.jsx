import React, { useCallback, useEffect, useState } from 'react';
import PageShell, { styles, SevChip } from '../components/PageShell';
import { useAuth } from '../hooks/useAuth';

export default function Events() {
  const { apiClient } = useAuth();
  const [events, setEvents] = useState([]);
  const [apps, setApps] = useState([]);
  const [severity, setSeverity] = useState('');
  const [eventType, setEventType] = useState('');
  const [applicationId, setApplicationId] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setError(null);
      const params = { page, limit: 20 };
      if (severity) params.severity = severity;
      if (eventType) params.eventType = eventType;
      if (applicationId) params.applicationId = applicationId;
      const r = await apiClient.get('/events', { params });
      setEvents(r.data.data || []); setPages(r.data.pagination?.pages || 1);
    } catch (e) { setError(e.response?.data?.message || 'Failed to load events'); }
    finally { setLoading(false); }
  }, [apiClient, page, severity, eventType, applicationId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { apiClient.get('/applications', { params: { limit: 100 } }).then(r => setApps(r.data.data || [])).catch(() => {}); }, [apiClient]);

  return (
    <PageShell title="SECURITY EVENTS" sub="Detections reported by your RASP agents"
      actions={<button style={styles.btnGhost} onClick={load}>Refresh</button>}>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
        <select style={{ ...styles.input, width: 180 }} value={severity} onChange={e => { setSeverity(e.target.value); setPage(1); }} aria-label="Severity">
          <option value="">All severities</option>{['critical','high','medium','low','info'].map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <select style={{ ...styles.input, width: 200 }} value={eventType} onChange={e => { setEventType(e.target.value); setPage(1); }} aria-label="Type">
          <option value="">All types</option>{['sql_injection','xss','path_traversal','command_injection','brute_force','ddos','port_scan','malware','suspicious','anomaly'].map(s => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
        </select>
        <select style={{ ...styles.input, width: 220 }} value={applicationId} onChange={e => { setApplicationId(e.target.value); setPage(1); }} aria-label="Application">
          <option value="">All applications</option>{apps.map(a => <option key={a._id} value={a._id}>{a.name}</option>)}
        </select>
      </div>
      {error && <div style={styles.error}>{error}</div>}
      <div style={styles.card}>
        {loading ? <p style={styles.muted}>Loading…</p> : events.length === 0 ? <p style={styles.muted}>No events match. Events appear here once an agent reports suspicious traffic.</p> : (
          <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead><tr>{['Time','Type','Severity','Application','Source','Path','Blocked'].map(h => <th key={h} style={{ textAlign: 'left', padding: '8px 6px', color: '#64748b' }}>{h}</th>)}</tr></thead>
            <tbody>{events.map(e => (
              <tr key={e._id} style={{ borderTop: '1px solid #1e293b' }}>
                <td style={{ padding: '8px 6px', whiteSpace: 'nowrap' }}>{new Date(e.createdAt).toLocaleString()}</td>
                <td style={{ padding: '8px 6px' }}>{e.eventType}<div style={{ color: '#64748b', maxWidth: 320 }}>{e.description}</div></td>
                <td style={{ padding: '8px 6px' }}><SevChip s={e.severity} /></td>
                <td style={{ padding: '8px 6px' }}>{e.application?.name || '—'}</td>
                <td style={{ padding: '8px 6px' }}>{e.source?.ip || '—'}</td>
                <td style={{ padding: '8px 6px', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.source?.path || '—'}</td>
                <td style={{ padding: '8px 6px' }}>{e.blocked ? 'Yes' : 'No'}</td>
              </tr>))}</tbody>
          </table></div>)}
        <div style={{ display: 'flex', gap: 10, marginTop: 14, alignItems: 'center' }}>
          <button style={styles.btnGhost} disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</button>
          <span style={styles.muted}>Page {page} / {pages}</span>
          <button style={styles.btnGhost} disabled={page >= pages} onClick={() => setPage(p => p + 1)}>Next</button>
        </div>
      </div>
    </PageShell>
  );
}
