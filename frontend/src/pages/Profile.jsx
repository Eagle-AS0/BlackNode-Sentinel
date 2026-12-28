import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageShell, { styles } from '../components/PageShell';
import { useAuth } from '../hooks/useAuth';
export default function Profile() {
  const { apiClient } = useAuth();
  const [profile, setProfile] = useState(null); const [error, setError] = useState(null);
  useEffect(() => { apiClient.get('/auth/profile').then(r => setProfile(r.data.data)).catch(e => setError(e.response?.data?.message || 'Failed to load profile')); }, [apiClient]);
  const Row = ({ k, v }) => <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #1e293b', fontSize: 13 }}><span style={{ color: '#94a3b8' }}>{k}</span><span>{v || '—'}</span></div>;
  return (
    <PageShell title="PROFILE" sub="Your account (loaded from the database on every request)">
      {error && <div style={styles.error}>{error}</div>}
      {!profile && !error && <p style={styles.muted}>Loading…</p>}
      {profile && <div style={{ ...styles.card, maxWidth: 560 }}>
        <Row k="Username" v={profile.username} /><Row k="Email" v={profile.email} /><Row k="Name" v={`${profile.firstName || ''} ${profile.lastName || ''}`.trim()} />
        <Row k="Role" v={profile.role} /><Row k="Organization" v={profile.organization?.name || profile.organization} />
        <p style={{ ...styles.muted, marginTop: 14 }}>To change your password, use <Link style={{ color: '#93c5fd' }} to="/forgot-password">password recovery</Link> (a signed, expiring reset link is issued). Role and activation changes are made by an organization administrator.</p>
      </div>}
    </PageShell>
  );
}
