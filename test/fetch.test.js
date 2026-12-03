import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import test from 'node:test'
import { loadConfig } from '../src/config.js'
import { fetchBinary, refererFor } from '../src/fetch.js'

const image = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nJ8AAAAASUVORK5CYII=',
  'base64',
)

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve(server.address().port))
  })
}

test('fetchBinary sends a browser-style Referer', async (t) => {
  const referers = []
  const server = createServer((req, res) => {
    referers.push(String(req.headers.referer ?? ''))
    res.writeHead(200, { 'content-type': 'image/png' })
    res.end(image)
  })
  const port = await listen(server)
  t.after(async () => {
    server.closeAllConnections?.()
    await new Promise(resolve => server.close(resolve))
  })

  const config = loadConfig({
    DSH_READING_INBOX_ALLOW_PRIVATE: '1',
    DSH_READING_INBOX_TIMEOUT_MS: '5000',
  })
  const asset = `http://127.0.0.1:${port}/image.png`

  await fetchBinary(asset, config, { referer: `http://127.0.0.1:${port}/article?x=1#frag` })
  await fetchBinary(asset, config, { referer: 'https://example.com/path?token=1#frag' })
  await fetchBinary(asset, config, { referer: 'http://example.com/path?token=1#frag' })
  await fetchBinary(asset, config, { referer: 'http://127.0.0.1:1/article' })
  const noRefererConfig = loadConfig({
    DSH_READING_INBOX_ALLOW_PRIVATE: '1',
    DSH_READING_INBOX_TIMEOUT_MS: '5000',
    DSH_READING_INBOX_IMAGE_REFERER: 'off',
  })
  await fetchBinary(asset, noRefererConfig, { referer: `http://127.0.0.1:${port}/article` })

  assert.deepEqual(referers, [
    `http://127.0.0.1:${port}/article?x=1`,
    '',
    'http://example.com/',
    '',
    '',
  ])
})

test('refererFor follows a browser-style privacy policy', () => {
  assert.equal(
    refererFor('https://example.com/a?x=1#frag', 'https://example.com/img.png'),
    'https://example.com/a?x=1',
  )
  assert.equal(
    refererFor('https://user@example.com/a#frag', 'https://example.com/img.png'),
    'https://example.com/a',
  )
  assert.equal(
    refererFor('https://example.com/a', 'https://cdn.example.com/img.png'),
    'https://example.com/',
  )
  assert.equal(refererFor('https://example.com/a', 'http://cdn.example.com/img.png'), '')
  assert.equal(refererFor('http://127.0.0.1:1/a', 'http://127.0.0.1:2/img.png'), '')
  assert.equal(refererFor('http://127.0.0.1:1/a', 'http://127.0.0.1:1/img.png'), 'http://127.0.0.1:1/a')
  assert.equal(
    refererFor(`https://example.com/${'a'.repeat(2_100)}`, 'https://example.com/img.png'),
    'https://example.com/',
  )
  assert.equal(refererFor('file:///etc/passwd', 'https://example.com/img.png'), '')
})

test('fetchBinary recomputes Referer after a cross-origin redirect', async (t) => {
  let redirectedReferer = ''
  const target = createServer((req, res) => {
    redirectedReferer = String(req.headers.referer ?? '')
    res.writeHead(200, { 'content-type': 'image/png' })
    res.end(image)
  })
  const targetPort = await listen(target)
  let firstReferer = ''
  const start = createServer((req, res) => {
    firstReferer = String(req.headers.referer ?? '')
    res.writeHead(302, { location: `http://127.0.0.1:${targetPort}/image.png` })
    res.end()
  })
  const startPort = await listen(start)
  t.after(async () => {
    start.closeAllConnections?.()
    target.closeAllConnections?.()
    await new Promise(resolve => start.close(resolve))
    await new Promise(resolve => target.close(resolve))
  })

  const config = loadConfig({
    DSH_READING_INBOX_ALLOW_PRIVATE: '1',
    DSH_READING_INBOX_TIMEOUT_MS: '5000',
  })
  const result = await fetchBinary(`http://127.0.0.1:${startPort}/start`, config, {
    referer: 'http://example.com/article',
  })
  assert.equal(result.bytes, image.length)
  assert.equal(firstReferer, 'http://example.com/')
  assert.equal(redirectedReferer, 'http://example.com/')
})

test('fetchBinary omits Referer for invalid article URLs', async (t) => {
  const referers = []
  const server = createServer((req, res) => {
    referers.push(String(req.headers.referer ?? ''))
    res.writeHead(200, { 'content-type': 'image/png' })
    res.end(image)
  })
  const port = await listen(server)
  t.after(async () => {
    server.closeAllConnections?.()
    await new Promise(resolve => server.close(resolve))
  })
  const config = loadConfig({
    DSH_READING_INBOX_ALLOW_PRIVATE: '1',
    DSH_READING_INBOX_TIMEOUT_MS: '5000',
  })
  await fetchBinary(`http://127.0.0.1:${port}/image.png`, config, { referer: 'file:///etc/passwd' })
  await fetchBinary(`http://127.0.0.1:${port}/image.png`, config, { referer: 'not a url' })
  assert.deepEqual(referers, ['', ''])
})