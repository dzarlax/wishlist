const assert = require('node:assert/strict');
const test = require('node:test');
const { createClientIp } = require('../server/utils/client-ip');

const clientIp = createClientIp('172.19.0.0/16');
const defaults = createClientIp('');

function req(remoteAddress, xff) {
  return {
    connection: { remoteAddress },
    socket: { remoteAddress },
    headers: xff === undefined ? {} : { 'x-forwarded-for': xff }
  };
}

const TRAEFIK = '172.19.0.3';
const CF_EDGE = '162.158.10.20';
const CLIENT = '89.216.90.39';

test('client behind Cloudflare and Traefik is resolved', () => {
  assert.equal(clientIp(req(TRAEFIK, `${CLIENT}, ${CF_EDGE}`)), CLIENT);
});

test('direct client via Traefik (DNS-only host) is resolved', () => {
  assert.equal(clientIp(req(TRAEFIK, CLIENT)), CLIENT);
});

test('spoofed X-Forwarded-For prefix does not override the real client', () => {
  assert.equal(clientIp(req(TRAEFIK, `1.2.3.4, ${CLIENT}, ${CF_EDGE}`)), CLIENT);
});

test('untrusted peer cannot set its own X-Forwarded-For', () => {
  assert.equal(clientIp(req(CLIENT, '1.2.3.4')), CLIENT);
});

test('IPv6 Cloudflare edge is trusted', () => {
  assert.equal(clientIp(req(TRAEFIK, '2a02:aa::1, 2606:4700:10::6816:1')), '2a02:aa::1');
});

test('distinct clients get distinct keys', () => {
  const a = clientIp(req(TRAEFIK, `203.0.113.7, ${CF_EDGE}`));
  const b = clientIp(req(TRAEFIK, `198.51.100.9, ${CF_EDGE}`));
  assert.notEqual(a, b);
});

test('extra trusted proxies come from TRUSTED_PROXIES', () => {
  const withExtra = createClientIp('172.19.0.0/16, 203.0.113.0/24');
  assert.equal(withExtra(req(TRAEFIK, `${CLIENT}, 203.0.113.5`)), CLIENT);
  assert.equal(clientIp(req(TRAEFIK, `${CLIENT}, 203.0.113.5`)), '203.0.113.5');
});

test('LAN client on a published port cannot choose its key by default', () => {
  assert.equal(defaults(req('192.168.1.50', '1.2.3.4')), '192.168.1.50');
  assert.equal(defaults(req('10.0.0.8', `1.2.3.4, ${CF_EDGE}`)), '10.0.0.8');
  assert.equal(defaults(req('fe80::1', '1.2.3.4')), 'fe80::1');
});

test('proxy network is untrusted unless configured', () => {
  assert.equal(defaults(req(TRAEFIK, `${CLIENT}, ${CF_EDGE}`)), TRAEFIK);
});

test('loopback proxy is trusted by default', () => {
  assert.equal(defaults(req('127.0.0.1', `${CLIENT}, ${CF_EDGE}`)), CLIENT);
});
