const dns = require('dns').promises;
const net = require('net');
const { AppError } = require('./errors');

function ipv4ToInt(ip) {
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return ((p[0] * 256 + p[1]) * 256 + p[2]) * 256 + p[3];
}
function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const v = ipv4ToInt(ip);
    if (v === null) return true;
    const ranges = [
      ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
      ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
      ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.51.100.0', 24], ['198.18.0.0', 15],
      ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4], ['255.255.255.255', 32],
    ];
    for (const [base, bits] of ranges) {
      const b = ipv4ToInt(base);
      const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
      if (((v & mask) >>> 0) === ((b & mask) >>> 0)) return true;
    }
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) return true; // fe80::/10
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // unique local (approx: fc00::/7 first-hextet check)
    const first = parseInt(lower.split(':')[0] || '0', 16);
    if (Number.isFinite(first) && (first & 0xffc0) === 0xfc00) return true;
    if (lower.startsWith('::ffff:')) { // mapped v4
      const mapped = lower.slice('::ffff:'.length);
      if (net.isIPv4(mapped)) return isPrivateIp(mapped);
    }
    return false;
  }
  return true; // not an IP literal => treat as unsafe until resolved
}

async function assertHostPublic(hostname) {
  if (!hostname || typeof hostname !== 'string') throw new AppError('Invalid host', 400);
  const host = hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new AppError('Target resolves to a non-public address', 400, 'SSRF_BLOCKED');
    return [host];
  }
  if (!/^[a-zA-Z0-9.-]+$/.test(host) || host.includes('..')) throw new AppError('Invalid hostname', 400);
  let addresses = [];
  try {
    addresses = await dns.lookup(host, { all: true });
  } catch { throw new AppError('Target hostname could not be resolved', 400, 'SSRF_BLOCKED'); }
  if (!addresses.length || addresses.some(a => isPrivateIp(a.address))) {
    throw new AppError('Target resolves to a non-public address', 400, 'SSRF_BLOCKED');
  }
  return addresses.map(a => a.address);
}

async function assertPublicUrl(urlStr, { allowedPorts = [80, 443, 8080, 8443] } = {}) {
  let url;
  try { url = new URL(urlStr); } catch { throw new AppError('Invalid URL', 400); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new AppError('Only http/https targets are allowed', 400);
  if (url.username || url.password) throw new AppError('URLs with embedded credentials are not allowed', 400);
  const port = url.port ? parseInt(url.port, 10) : (url.protocol === 'https:' ? 443 : 80);
  if (!allowedPorts.includes(port)) throw new AppError(`Port ${port} is not allowed for scanning`, 400);
  await assertHostPublic(url.hostname);
  return url;
}
module.exports = { isPrivateIp, assertHostPublic, assertPublicUrl };
