import React from 'react';
import { Link } from 'react-router-dom';
const shell = { minHeight: '100vh', background: '#0a0e17', color: '#e2e8f0', fontFamily: 'JetBrains Mono, monospace', padding: '40px 24px' };
const col = { maxWidth: 760, margin: '0 auto', lineHeight: 1.7, fontSize: 14 };
export function Privacy() {
  return <div style={shell}><div style={col}>
    <h1>Privacy Policy</h1>
    <p>BlackNode Sentinel processes the telemetry your embedded agent sends (request method, path, query, headers, redacted body summaries, IP and user-agent) to detect attacks. Secret-looking fields are redacted by the agent before transmission; detected payload evidence is truncated and retained per your organization's retention setting.</p>
    <p>Account data (username, email, hashed password, organization membership) is stored in the deployment's MongoDB. Refresh-token and password-reset hashes — never the plaintext secrets — are stored to manage sessions. Threat-intelligence lookups may query public feeds (NVD, OTX) and IP-geolocation services with the queried IP.</p>
    <p>This is a template for the open-source deployment; operators must publish their own legally reviewed policy before offering a hosted service. <Link style={{ color: '#93c5fd' }} to="/">Back home</Link></p>
  </div></div>;
}
export function Terms() {
  return <div style={shell}><div style={col}>
    <h1>Terms of Service</h1>
    <p>The agent and active scanning features must only be used on systems you own or are explicitly authorized to test. BlackNode Sentinel's scanner refuses non-public targets and targets outside your organization by design; circumventing those controls is prohibited.</p>
    <p>This software is provided under the MIT License, “as is”, without warranty. Detection is heuristic and does not guarantee prevention of any attack; operators remain responsible for their applications' security. <Link style={{ color: '#93c5fd' }} to="/">Back home</Link></p>
  </div></div>;
}
