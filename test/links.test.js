import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { loadConfig } from '../src/config.js'
import { fetchLinkStatus } from '../src/fetch.js'
import { ReadingInbox } from '../src/store.js'

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve(server.address().port))
  })
}

test('fetchLinkStatus distinguishes live and missing links', async (t) => {
  const server = createServer((req, res) => {
    if (req.url === '/live') {
      res.writeHead(200, { 'content-type': 'text/html' })
      res.end('ok')
      return
    }
    res.writeHead(404, { 'content-type': 'text/plain' })
    res.end('missing')
  })
  const port = await listen(server)
  t.after(() => new Promise(resolve => server.close(resolve)))
  const config = loadConfig({ DSH_READING_INBOX_ALLOW_PRIVATE: '1' })
  assert.deepEqual(
    await fetchLinkStatus(`http://127.0.0.1:${port}/live`, config),
    { ok: true, status: 200, finalUrl: `http://127.0.0.1:${port}/live`, redirected: false, error: '' },
  )
  const missing = await fetchLinkStatus(`http://127.0.0.1:${port}/missing`, config)
  assert.equal(missing.ok, false)
  assert.equal(missing.status, 404)
  assert.match(missing.error, /404/)
})

test('checkLinks reports broken saved links', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-links-'))
  const server = createServer((req, res) => {
    if (req.url === '/ok') {
      res.writeHead(200)
      res.end('ok')
      return
    }
    res.writeHead(404)
    res.end('missing')
  })
  const port = await listen(server)
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    await rm(dir, { recursive: true, force: true })
  })
  const inbox = new ReadingInbox(loadConfig({
    DSH_READING_INBOX_DIR: dir,
    DSH_READING_INBOX_ALLOW_PRIVATE: '1',
  }))
  await inbox.saveText({ title: '正常链接', url: `http://127.0.0.1:${port}/ok`, text: '正文' })
  await inbox.saveText({ title: '坏链接', url: `http://127.0.0.1:${port}/bad`, text: '正文' })
  const result = await inbox.checkLinks({ limit: 10 })
  assert.equal(result.checked, 2)
  assert.equal(result.broken, 1)
  assert.equal(result.results.find(item => item.title === '坏链接').ok, false)
})
