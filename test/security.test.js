import assert from 'node:assert/strict'
import test from 'node:test'
import { assertPublicUrl, isPrivateIp } from '../src/security.js'

test('isPrivateIp covers loopback, private, link-local, CGNAT and IPv6 ranges', () => {
  for (const ip of [
    '0.0.0.0', '10.1.2.3', '100.64.0.1', '127.0.0.1', '169.254.169.254',
    '172.16.0.1', '172.31.255.255', '192.168.1.1', '224.0.0.1',
    '::1', '::', 'fc00::1', 'fd12:3456::1', 'fe80::1', '::ffff:127.0.0.1',
    '::ffff:7f00:1', '::ffff:a9fe:a9fe', '::ffff:c0a8:101',
    '0:0:0:0:0:ffff:7f00:1', '64:ff9b::a9fe:a9fe',
  ]) {
    assert.equal(isPrivateIp(ip), true, ip)
  }
  for (const ip of ['8.8.8.8', '1.1.1.1', '203.0.113.10', '2606:4700:4700::1111', '198.18.3.219', '::ffff:808:808']) {
    assert.equal(isPrivateIp(ip), false, ip)
  }
})

test('IPv4-mapped IPv6 literals cannot bypass the SSRF fence', async () => {
  await assert.rejects(() => assertPublicUrl('http://[::ffff:127.0.0.1]/'), /内网|本机/)
  await assert.rejects(() => assertPublicUrl('http://[::ffff:a9fe:a9fe]/'), /内网|本机/)
  const publicUrl = await assertPublicUrl('http://[::ffff:808:808]/')
  assert.equal(publicUrl.hostname, '[::ffff:808:808]')
})

test('blockFakeIp is an explicit opt-in for strict SSRF checks', async () => {
  assert.equal(isPrivateIp('198.18.0.7'), false)
  assert.equal(isPrivateIp('198.18.0.7', { blockFakeIp: true }), true)
  await assert.rejects(
    () => assertPublicUrl('http://198.18.0.7/', { blockFakeIp: true }),
    /内网|本机/,
  )
})

test('assertPublicUrl blocks localhost and non-http protocols', async () => {
  await assert.rejects(() => assertPublicUrl('http://127.0.0.1/'), /内网|本机/)
  await assert.rejects(() => assertPublicUrl('http://localhost/'), /内网|本机/)
  await assert.rejects(() => assertPublicUrl('file:///etc/passwd'), /协议/)
  await assert.rejects(() => assertPublicUrl('ftp://example.com/file'), /协议/)
})

test('allowPrivate is an explicit escape hatch for local tests', async () => {
  const url = await assertPublicUrl('http://127.0.0.1:1234/local', { allowPrivate: true })
  assert.equal(url.hostname, '127.0.0.1')
})
