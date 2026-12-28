import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageShell, { styles } from '../components/PageShell';
import { useAuth } from '../hooks/useAuth';

export default function Settings() {
  const { apiClient, logout } = useAuth();
  const navigate = useNavigate();
  const [org, setOrg] = useState(null);
  const [members, setMembers] = useState([]);
  const [error, setError] = useState(null);
  const [msg, setMsg] = useState(null);
  const [newKey, setNewKey] = useState(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [o, m] = await Promise.all([apiClient.get('/organizations/settings'), apiClient.get('/organizations/members')]);
      setOrg(o.data.data); setMembers(m.data.data || []);
    } catch (e) { setError(e.response?.data?.message || 'Failed to load settings'); }
  }, [apiClient]);
  useEffect(() => { load(); }, [load]);
  if (!org && !error) return <PageShell title="SETTINGS"><p style={styles.muted}>Loading…</p></PageShell>;
  if (!org) return <PageShell title="SETTINGS"><div style={styles.error}>{error}</div></PageShell>;
  const s = org.settings || {};
  const set = (k, v) => setOrg({ ...org, settings: { ...org.settings, [k]: v } });
  const save = async () => {
    setError(null); setMsg(null);
    try { const r = await apiClient.put('/organizations/settings', { name: org.name, settings: org.settings }); setOrg(r.data.data); setMsg('Settings saved.'); }
    catch (e) { setError(e.response?.data?.message || e.response?.data?.details || 'Save failed'); }
  };
  const rotate = async () => {
    if (!window.confirm('Rotate the organization API key? Integrations using the old key will break.')) return;
    try { const r = await apiClient.post('/organizations/api-key/rotate'); setNewKey(r.data.data.apiKey); await load(); }
    catch (e) { setError(e.response?.data?.message || 'Rotation failed'); }
  };
  const Toggle = ({ label, desc, value, onChange }) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '13px 0', borderBottom: '1px solid #1e293b' }}>
      <div><div style={{ fontSize: 13 }}>{label}</div><div style={styles.muted}>{desc}</div></div>
      <button type="button" role="switch" aria-checked={!!value} aria-label={label} onClick={() => onChange(!value)}
        style={{ width: 46, height: 25, borderRadius: 999, border: '1px solid #334155', background: value ? '#2563eb' : '#1e293b', position: 'relative', cursor: 'pointer', flexShrink: 0 }}>
        <span style={{ position: 'absolute', top: 2, left: value ? 24 : 2, width: 18, height: 18, borderRadius: '50%', background: '#e2e8f0' }} />
      </button>
    </div>);

  return (
    <PageShell title="SETTINGS" sub="Organization settings persist on the server and apply to new detection behavior">
      {error && <div style={{ ...styles.error, marginBottom: 14 }}>{error}</div>}
      {msg && <div style={{ ...styles.card, marginBottom: 14, borderColor: '#166534', color: '#86efac' }}>{msg}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(340px,1fr))', gap: 16 }}>
        <div style={styles.card}>
          <h3 style={{ marginTop: 0 }}>Organization</h3>
          <label style={{ fontSize: 12, color: '#94a3b8' }}>Name<input style={{ ...styles.input, marginTop: 4 }} value={org.name || ''} onChange={e => setOrg({ ...org, name: e.target.value })} /></label>
          <Toggle label="Real-time alerts" desc="Push new events to connected dashboards over Socket.IO" value={s.enableRealTimeAlerts} onChange={v => set('enableRealTimeAlerts', v)} />
          <Toggle label="ML detection" desc="Send events to the optional ML inference service for scoring" value={s.enableMLDetection} onChange={v => set('enableMLDetection', v)} />
          <label style={{ display: 'block', fontSize: 12, color: '#94a3b8', marginTop: 12 }}>Alert threshold (0–1)
            <input style={{ ...styles.input, marginTop: 4 }} type="number" min="0" max="1" step="0.05" value={s.alertThreshold ?? 0.7} onChange={e => set('alertThreshold', parseFloat(e.target.value))} /></label>
          <label style={{ display: 'block', fontSize: 12, color: '#94a3b8', marginTop: 12 }}>Event retention (days)
            <input style={{ ...styles.input, marginTop: 4 }} type="number" min="1" max="3650" value={s.eventRetentionDays ?? 30} onChange={e => set('eventRetentionDays', parseInt(e.target.value, 10))} /></label>
          <button style={{ ...styles.btn, marginTop: 16 }} onClick={save}>Save settings</button>
        </div>
        <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
          <div style={styles.card}>
            <h3 style={{ marginTop: 0 }}>Organization API key</h3>
            <p style={styles.muted}>{org.hasApiKey ? 'A key exists (stored hashed). Rotate to issue a new one; the old key stops working.' : 'No key issued yet.'}</p>
            {newKey && <div style={{ marginTop: 8 }}><code style={{ color: '#93c5fd', wordBreak: 'break-all' }}>{newKey}</code></div>}
            <button style={{ ...styles.btnGhost, marginTop: 10 }} onClick={rotate}>Rotate API key</button>
          </div>
          <div style={styles.card}>
            <h3 style={{ marginTop: 0 }}>Members</h3>
            {members.length === 0 ? <p style={styles.muted}>No members found.</p> : members.map(m => (
              <div key={m._id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '6px 0', borderBottom: '1px solid #1e293b' }}>
                <span>{m.username} <span style={styles.muted}>{m.email}</span></span><span>{m.role}{m.isActive ? '' : ' (inactive)'}</span>
              </div>))}
          </div>
          <div style={styles.card}>
            <h3 style={{ marginTop: 0 }}>Session</h3>
            <button style={{ ...styles.btnGhost, color: '#fca5a5', borderColor: '#991b1b' }} onClick={async () => { await logout(); navigate('/login'); }}>Log out everywhere (revoke refresh token)</button>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
