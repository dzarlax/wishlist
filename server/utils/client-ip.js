const proxyaddr = require('proxy-addr');

// Production path: client -> Cloudflare -> Traefik (docker network) -> app.
// Express keeps the default `trust proxy = false` so req.ip/req.protocol stay
// unchanged elsewhere; only the IP rate limiters resolve the client through
// X-Forwarded-For, walking it right to left past these trusted hops.
//
// Cloudflare edge ranges: GET https://api.cloudflare.com/client/v4/ips
// (etag 38f79d050aa027e3be3865e495dcc9bc, 2026-12-08).
const CLOUDFLARE_RANGES = [
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22',
  '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
  '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
  '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
  '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32',
  '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32'
];

// Reverse proxies on the host's docker networks and loopback.
const LOCAL_PROXIES = ['loopback', 'linklocal', 'uniquelocal'];

function parseExtra(value) {
  return String(value || '')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);
}

function createClientIp(extra = process.env.TRUSTED_PROXIES) {
  const trust = proxyaddr.compile([...LOCAL_PROXIES, ...CLOUDFLARE_RANGES, ...parseExtra(extra)]);
  return req => proxyaddr(req, trust);
}

const clientIp = createClientIp();

module.exports = { clientIp, createClientIp, CLOUDFLARE_RANGES };
