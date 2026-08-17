/**
 * D2 Step 12 — V-11-7
 * Reject private, loopback, link-local, and non-http(s) URLs before outbound fetch.
 */
const dns = require('dns');
const net = require('net');
const { URL } = require('url');

const BLOCKED_HOSTNAMES = new Set([
    'localhost',
    'localhost.localdomain',
    'metadata.google.internal'
]);

function ipv4FromMapped(ip) {
    const lower = String(ip || '').toLowerCase();
    if (lower.startsWith('::ffff:')) {
        return lower.slice(7);
    }
    return lower;
}

function isBlockedIpv4(ip) {
    const parts = ip.split('.').map((p) => Number(p));
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
        return false;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    return false;
}

function isBlockedIp(ip) {
    const normalized = ipv4FromMapped(ip);
    if (!normalized) return true;
    if (normalized === '::1' || normalized === '0.0.0.0' || normalized === '127.0.0.1') return true;
    if (normalized === '169.254.169.254') return true;
    if (net.isIP(normalized) === 4 && isBlockedIpv4(normalized)) return true;
    if (net.isIP(normalized) === 6) {
        const lower = normalized.toLowerCase();
        if (lower === '::1') return true;
        if (lower.startsWith('fe80:')) return true;
        if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
        if (lower.startsWith('::ffff:') && isBlockedIpv4(ipv4FromMapped(lower))) return true;
    }
    return false;
}

function assertSafeExternalUrlSync(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') {
        throw new Error('Invalid URL');
    }
    let parsed;
    try {
        parsed = new URL(rawUrl);
    } catch (_) {
        throw new Error('Invalid URL');
    }
    const protocol = String(parsed.protocol || '').toLowerCase();
    if (protocol !== 'http:' && protocol !== 'https:') {
        throw new Error('Only http and https URLs are allowed');
    }
    const hostname = String(parsed.hostname || '').replace(/^\[|\]$/g, '').toLowerCase();
    if (!hostname || BLOCKED_HOSTNAMES.has(hostname)) {
        throw new Error('URL host is not allowed');
    }
    if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
        throw new Error('URL host is not allowed');
    }
    if (net.isIP(hostname) && isBlockedIp(hostname)) {
        throw new Error('URL host is not allowed');
    }
    return parsed;
}

async function assertSafeExternalUrl(rawUrl, { lookup = dns.promises.lookup } = {}) {
    const parsed = assertSafeExternalUrlSync(rawUrl);
    const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(hostname)) {
        return parsed;
    }
    let records;
    try {
        records = await lookup(hostname, { all: true });
    } catch (_) {
        throw new Error('URL host is not allowed');
    }
    const list = Array.isArray(records) ? records : [records];
    if (list.length === 0) {
        throw new Error('URL host is not allowed');
    }
    for (const record of list) {
        const address = record && record.address ? record.address : record;
        if (isBlockedIp(address)) {
            throw new Error('URL host is not allowed');
        }
    }
    return parsed;
}

module.exports = {
    assertSafeExternalUrl,
    assertSafeExternalUrlSync,
    isBlockedIp
};
