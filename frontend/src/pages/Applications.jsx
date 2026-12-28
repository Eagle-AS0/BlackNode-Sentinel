import React, { useCallback, useEffect, useState } from 'react';
import PageShell, { styles } from '../components/PageShell';
import { useAuth } from '../hooks/useAuth';

const emptyForm = { name: '', url: '', description: '', environment: 'development', language: 'javascript', framework: '' };
export default function Applications() {
  const { apiClient } = useAuth();
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [newKey, setNewKey] = useState(null);
  const [selected, setSelected] = useState(null);
  const [scanMsg, setScanMsg] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    try { setError(null); const r = await apiClient.get('/applications', { params: { limit: 100 } }); setApps(r.data.data || []); }
    catch (e) { setError(e.response?.data?.message || 'Failed to load applications'); }
    finally { setLoading(false); }
  }, [apiClient]);
  useEffect(() => { load(); }, [load]);

  const create = async (ev) => {
    ev.preventDefault(); setError(null);
    try {
      const payload = { ...form };
      if (!payload.url) delete payload.url; if (!payload.framework) delete payload.framework; if (!payload.description) delete payload.description;
      const r = await apiClient.post('/applications', payload);
      setNewKey({ app: r.data.data.name, agentKey: r.data.data.agentKey });
      setForm(emptyForm); setShowForm(false); await load();
    } catch (e) { setError(e.response?.data?.message || e.response?.data?.details || 'Create failed'); }
  };
  const rotate = async (app) => {
    if (!window.confirm(`Rotate the agent key for ${app.name}? The old key stops working immediately.`)) return;
    try { const r = await apiClient.post(`/applications/${app._id}/rotate-agent-key`); setNewKey({ app: app.name, agentKey: r.data.data.agentKey }); await load(); }
    catch (e) { setError(e.response?.data?.message || 'Rotation failed'); }
  };
  const revoke = async (app) => {
    if (!window.confirm(`Revoke the agent key for ${app.name}?`)) return;
    try { await apiClient.post(`/applications/${app._id}/revoke-agent-key`); await load(); } catch (e) { setError(e.response?.data?.message || 'Revoke failed'); }
  };
  const remove = async (app) => {
    if (!window.confirm(`Delete application ${app.name}?`)) return;
    try { await apiClient.delete(`/applications/${app._id}`); await load(); } catch (e) { setError(e.response?.data?.message || 'Delete failed'); }
  };
  const scan = async (app) => {
    setScanMsg(m => ({ ...m, [app._id]: 'Scanning…' }));
    try {
      const r = await apiClient.post(`/scan/${app._id}`);
      setScanMsg(m => ({ ...m, [app._id]: `Done: ${r.data.data.threatsFound} threat(s) found, risk ${r.data.data.riskLevel}` }));
      await load();
    } catch (e) { setScanMsg(m => ({ ...m, [app._id]: e.response?.data?.message || 'Scan failed (only public http(s) targets can be scanned)' })); }
  };
  const snippet = (app) => `const BlackNodeAgent = require('blacknode-agent');\nconst agent = new BlackNodeAgent({\n  serverUrl: '${window.location.origin}/api',\n  agentKey: '${newKey && newKey.app === app.name ? newKey.agentKey : '<rotate-key-to-view>'}',\n  appUrl: '${app.url || ''}',\n});\napp.use(express.json()); // before the agent, so bodies can be inspected\napp.use(agent.middleware());`;
  const field = (label, node) => (<label style={{ display: 'block', fontSize: 12, color: '#94a3b8', marginBottom: 10 }}>{label}{node}</label>);
  const inp = (keyName, type = 'text') => <input style={{ ...styles.input, marginTop: 4 }} type={type} value={form[keyName]} onChange={e => setForm({ ...form, [keyName]: e.target.value })} required={keyName === 'name'} />;

  return (
    <PageShell title="APPLICATIONS" sub="Monitored applications and their RASP agent credentials"
      actions={<button style={styles.btn} onClick={() => setShowForm(s => !s)}>{showForm ? 'Cancel' : '+ Register application'}</button>}>
      {error && <div style={{ ...styles.error, marginBottom: 14 }}>{error}</div>}
      {newKey && (
        <div style={{ ...styles.card, marginBottom: 16, borderColor: '#2563eb' }}>
          <strong>Agent key for {newKey.app} (shown once — store it now):</strong>
          <div style={{ display: 'flex', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
            <code style={{ flex: 1, wordBreak: 'break-all', color: '#93c5fd' }}>{newKey.agentKey}</code>
            <button style={styles.btnGhost} onClick={() => navigator.clipboard.writeText(newKey.agentKey)}>Copy</button>
            <button style={styles.btnGhost} onClick={() => setNewKey(null)}>Dismiss</button>
          </div>
        </div>)}
      {showForm && (
        <form style={{ ...styles.card, marginBottom: 16 }} onSubmit={create}>
          {field('Name *', inp('name'))}
          {field('URL (public http/https)', inp('url', 'url'))}
          {field('Description', inp('description'))}
          {field('Framework', inp('framework'))}
          <div style={{ display: 'flex', gap: 10 }}>
            <label style={{ flex: 1, fontSize: 12, color: '#94a3b8' }}>Environment
              <select style={{ ...styles.input, marginTop: 4 }} value={form.environment} onChange={e => setForm({ ...form, environment: e.target.value })}><option>development</option><option>staging</option><option>production</option></select></label>
            <label style={{ flex: 1, fontSize: 12, color: '#94a3b8' }}>Language
              <select style={{ ...styles.input, marginTop: 4 }} value={form.language} onChange={e => setForm({ ...form, language: e.target.value })}><option>javascript</option><option>python</option><option>java</option><option>php</option><option>go</option><option>other</option></select></label>
          </div>
          <button style={{ ...styles.btn, marginTop: 14 }} type="submit">Create application</button>
        </form>)}
      {loading ? <p style={styles.muted}>Loading…</p> : apps.length === 0 ? <div style={styles.card}><p style={styles.muted}>No applications yet. Register one to receive its agent key and install snippet.</p></div> : (
        <div style={{ display: 'grid', gap: 14 }}>{apps.map(app => (
          <div key={app._id} style={styles.card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <strong>{app.name}</strong> <span style={styles.muted}>· {app.environment} · {app.status}</span>
                <div style={styles.muted}>{app.url || 'no URL'} · agent key {app.agentKeyMasked || 'bn_••••'} · last seen {app.lastSeenAt ? new Date(app.lastSeenAt).toLocaleString() : 'never'}</div>
                {scanMsg[app._id] && <div style={{ fontSize: 12, marginTop: 6, color: '#93c5fd' }}>{scanMsg[app._id]}</div>}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                <button style={styles.btnGhost} onClick={() => setSelected(selected === app._id ? null : app._id)}>Install agent</button>
                <button style={styles.btnGhost} onClick={() => scan(app)}>Run scan</button>
                <button style={styles.btnGhost} onClick={() => rotate(app)}>Rotate key</button>
                <button style={styles.btnGhost} onClick={() => revoke(app)}>Revoke key</button>
                <button style={{ ...styles.btnGhost, color: '#fca5a5', borderColor: '#991b1b' }} onClick={() => remove(app)}>Delete</button>
              </div>
            </div>
            {selected === app._id && <pre style={{ marginTop: 12, background: '#020617', padding: 14, borderRadius: 6, overflowX: 'auto', fontSize: 12 }}>{snippet(app)}</pre>}
          </div>))}</div>)}
    </PageShell>
  );
}
