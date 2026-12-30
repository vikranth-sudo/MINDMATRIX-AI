import dns from 'dns/promises';
import net from 'net';

const BLOCKED_HOSTNAMES = new Set(['localhost', 'localhost.localdomain', 'metadata.google.internal', 'metadata']);

export function isPrivateOrReservedIp(ip) {
  if (!net.isIP(ip)) return true;

  // Normalize IPv4-mapped IPv6 (e.g., ::ffff:127.0.0.1)
  const normalized = ip.startsWith('::ffff:') ? ip.slice(7) : ip;

  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }

  // IPv6 checks
  const lower = normalized.toLowerCase();
  if (lower === '::1' || lower === '::') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA fc00::/7
  if (lower.startsWith('fe80')) return true; // Link-local
  return false;
}

export async function validateSafeUrl(rawUrl, { resolveDns = true } = {}) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS URLs are permitted.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not permitted.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Access to internal or metadata hostnames is blocked.');
  }

  if (net.isIP(hostname) && isPrivateOrReservedIp(hostname)) {
    throw new Error('Access to private, loopback, or reserved IP addresses is blocked.');
  }

  if (resolveDns && !net.isIP(hostname)) {
    const records = await dns.lookup(hostname, { all: true });
    if (!records || records.length === 0) {
      throw new Error('Hostname could not be resolved.');
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        throw new Error('Hostname resolves to a private or reserved IP address (DNS rebinding blocked).');
      }
    }
  }

  return parsed;
}

export async function safeServerFetch(rawUrl, { maxBytes = 2 * 1024 * 1024, timeoutMs = 8000 } = {}) {
  let currentUrl = rawUrl;
  for (let redirects = 0; redirects < 3; redirects++) {
    const parsed = await validateSafeUrl(currentUrl, { resolveDns: true });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
      });

      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        currentUrl = new URL(res.headers.get('location'), parsed).toString();
        continue;
      }

      const contentLength = Number(res.headers.get('content-length') || 0);
      if (contentLength > maxBytes) {
        throw new Error('Remote response exceeds maximum allowed size.');
      }

      const buffer = await res.arrayBuffer();
      if (buffer.byteLength > maxBytes) {
        throw new Error('Remote response exceeds maximum allowed size.');
      }
      return Buffer.from(buffer);
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Too many redirects.');
}
