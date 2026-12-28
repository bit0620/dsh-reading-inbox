import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { loadConfig } from '../src/config.js'
import { createRoutes } from '../src/routes.js'
import { ReadingInbox } from '../src/store.js'

const fixture = { title: '论文摘录', text: '第一段介绍研究背景。\n\n蓝铜矿的光谱数据保存在附录中，可用于校准仪器。' }

const sessions = new Map()
async function temporary(t) {
  const dir = await mkdtemp(join(tmpdir(), 'reading-inbox-local-'))
  const opened = []
  sessions.set(dir, opened)
  t.after(async () => {
    sessions.delete(dir)
    await Promise.all(opened.map(server => server.close()))
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  })
  return dir
}

test('local evidence returns the saved paragraph without a model', async t => {
  const inbox = new ReadingInbox(loadConfig({ DSH_READING_INBOX_DIR: await temporary(t) }))
  const { id } = await inbox.saveText(fixture)
  await inbox.finishWrites()
  const [route] = createRoutes({ inbox })
  const req = { url: '/dsh-reading-inbox/api/evidence', method: 'POST',
    headers: { host: '127.0.0.1:4173' }, socket: { remoteAddress: '127.0.0.1' },
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify({ query: '蓝铜矿' })) } }
  let status, body
  await route.handler(req, { writeHead(code) { status = code }, end(data) { body = JSON.parse(data) } })
  assert.equal(status, 200)
  assert.equal(body.items[0].clipId, id)
  assert.match(body.items[0].text, /附录/)
  assert.match(body.items[0].deepLink, /&quote=/)
})

test('the package installs an independent executable with explicit data directory and no bind override', async () => {
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url)))
  assert.equal(pkg.bin?.['reading-inbox'], 'bin/reading-inbox.js')
  const help = execFileSync(process.execPath, [pkg.bin['reading-inbox'], '--help'], { encoding: 'utf8' })
  assert.match(help, /--data-dir/)
  assert.match(help, /127\.0\.0\.1/)
  for (const args of [['--host', '0.0.0.0'], ['--port', '-1'], ['--port', '65536'], ['--port','']]) {
    assert.throws(() => execFileSync(process.execPath, [pkg.bin['reading-inbox'], ...args],
      { stdio: 'pipe', timeout: 4000 }), error => error.status === 1)
  }
})

async function start(t, dir, port = 0) {
  const { startLocal } = await import('../src/local-server.js')
  const server = await startLocal({ dataDir: dir, port })
  sessions.get(dir).push(server)
  return server
}

function send(server, path, { method = 'GET', code = server.webCode, headers = {}, data } = {}) {
  const base = new URL(server.url)
  return new Promise((resolve, reject) => {
    const requestHeaders = { ...(code ? { authorization: 'Bearer ' + code } : {}),
      ...(method === 'GET' ? {} : { origin: base.origin, 'content-type': 'application/json' }), ...headers }
    if (headers.origin === null) delete requestHeaders.origin
    const req = request(base, { path: base.pathname + path, method, headers: requestHeaders }, res => {
      const chunks = []
      res.on('data', chunk => chunks.push(chunk))
      res.on('end', () => {
        const body = Buffer.concat(chunks)
        resolve({ status: res.statusCode, headers: res.headers, body, json: () => JSON.parse(body) })
      })
    })
    req.on('error', reject)
    req.end(Buffer.isBuffer(data) ? data : JSON.stringify(data))
  })
}
const post = (server, path, data) => send(server, 'api/' + path, { method: 'POST', data })

test('authentication protects reads, attachments and writes even on loopback', async t => {
  const s = await start(t, await temporary(t))
  assert.match(s.url, /^http:\/\/127\.0\.0\.1:\d+\/dsh-reading-inbox\/$/)
  const shell = await send(s, '', { code: null })
  assert.equal(shell.status, 200)
  assert.match(shell.headers['content-security-policy'], /frame-ancestors 'none'/)
  assert.doesNotMatch(shell.headers['content-security-policy'], /https:/)
  assert.ok(!shell.body.includes(s.webCode) && !shell.body.includes(s.extensionCode))
  for (const path of ['api/health', 'api/items', 'api/export', 'api/backups', 'asset/id/image.png']) {
    assert.equal((await send(s, path, { code: null })).status, 401, path)
  }
  assert.equal((await send(s, 'api/health?token=' + s.webCode, { code: null })).status, 401)
  assert.equal((await send(s, 'api/items', { code: 'wrong' })).status, 401)
  for (const headers of [{ host: 'localhost:4173' }, { host: 'inbox.invalid' },
    { origin: 'null' }, { origin: 'https://' + new URL(s.url).host },
    { origin: 'http://127.0.0.1:1' }, { 'sec-fetch-site': 'same-site' }, { 'sec-fetch-site': 'cross-site' }]) {
    assert.equal((await send(s, 'api/items', { headers })).status, 403)
  }
  for (const override of [{ code: null }, { headers: { origin: 'https://example.invalid' } },
    { headers: { origin: null } }, { headers: { origin: '' } }, { headers: { 'sec-fetch-site': 'cross-site' } }]) {
    const result = await send(s, 'api/save-text', { method: 'POST', data: fixture, ...override })
    assert.ok([401,403].includes(result.status))
  }
  assert.equal((await send(s, 'api/items')).json().total, 0)
})

test('extension bearer can only ping and submit, without reading existing content', async t => {
  const s = await start(t, await temporary(t))
  const ext = { code: s.extensionCode, headers: { origin: 'chrome-extension://' + 'a'.repeat(32), 'sec-fetch-site': 'cross-site' } }
  const ping = await send(s, 'api/health', ext)
  const { instance, ...publicHealth } = ping.json()
  assert.match(instance, /^[\w-]{22}$/)
  assert.deepEqual(publicHealth, { ok: true, name: 'dsh-reading-inbox', extension: true })
  assert.equal((await send(s, 'api/health', { code: s.extensionCode })).status, 200)
  assert.equal((await send(s, 'api/health', { headers: ext.headers })).status, 403)
  for (const path of ['api/items', 'api/export', 'api/import-html/../items', 'asset/foo/image']) {
    assert.equal((await send(s, path, ext)).status, 403)
  }
  const payload = { ...ext, method: 'POST', data: { url: 'https://example.invalid/page', html: '<p>合成网页内容</p>' } }
  assert.equal((await send(s, 'api/import-html', { ...payload, headers: {} })).status, 403)
  assert.equal((await send(s, 'api/import-html', { ...payload, code: null })).status, 401)
  assert.equal((await send(s, 'api/import-html', { ...payload, headers: { origin: 'chrome-extension://bad' } })).status, 403)
  assert.deepEqual((await send(s, 'api/import-html', payload)).json(), { ok: true, duplicate: false })
  assert.deepEqual((await send(s, 'api/import-html', payload)).json(), { ok: true, duplicate: true })
  assert.equal((await send(s, 'api/items')).json().total, 1)
})

test('no-key library survives restart and ZIP recovery with searchable, exportable evidence', async t => {
  const dir = await temporary(t)
  const s = await start(t, dir)
  const health = (await send(s, 'api/health')).json()
  assert.equal(health.ai, false)
  assert.equal(health.dir, dir)
  assert.equal((await post(s, 'evidence', { query: ' ' })).status, 400)
  const { id } = (await post(s, 'save-text', fixture)).json().clip
  const blocked = await post(s, 'clip', { url: 'http://127.0.0.1:9/no-private-access' })
  assert.match(blocked.json().error, /本机|内网/)
  const annotation = { quote: '光谱数据', note: '请核对数据' }
  const marks = 'api/items/' + id + '/annotations'
  assert.equal((await post(s, 'items/' + id + '/annotations', annotation)).status, 200)
  const before = (await send(s, marks)).json().annotations
  assert.equal(before[0].note, annotation.note)
  const backup = (await post(s, 'backup', { includeOriginal: true })).json()
  assert.equal(backup.clips, 1)
  const name = backup.relativePath.split('/').at(-1)
  const snapshot = await send(s, 'api/backups/' + name)
  assert.ok(!snapshot.body.includes(s.webCode) && !snapshot.body.includes(s.extensionCode))
  assert.equal(snapshot.json().clips.length, 1)
  const merged = (await post(s, 'backups/restore', { name })).json()
  assert.equal(merged.skipped, 1)
  const zip = await send(s, 'api/export?format=zip')
  assert.equal(zip.status, 200)
  const exported = await send(s, 'api/items/' + id + '/export')
  assert.match(exported.body.toString(), /蓝铜矿/)
  await assert.rejects(start(t, dir), /正在使用/)
  await s.close()
  const reopened = await start(t, dir)
  assert.equal((await send(reopened, 'api/items', { code: s.webCode })).status, 401)
  const restored = await start(t, await temporary(t))
  const jsonTarget = await start(t, await temporary(t))
  assert.equal((await post(jsonTarget, 'import', snapshot.body)).status, 200)
  const result = await post(restored, 'import-backup', zip.body)
  assert.equal(result.status, 200)
  assert.equal((await post(restored, 'import-backup', Buffer.from('invalid'))).json().ok, false)
  for (const server of [reopened, restored, jsonTarget]) {
    const after = (await send(server, marks)).json().annotations
    assert.deepEqual(after.map(({ id, quote, note }) => ({ id, quote, note })),
      before.map(({ id, quote, note }) => ({ id, quote, note })))
    const found = (await send(server, 'api/items?q=' + encodeURIComponent('蓝铜矿'))).json()
    assert.equal(found.total, 1)
    assert.equal(found.items[0].id, id)
    const evidence = (await post(server, 'evidence', { query: '蓝铜矿' })).json()
    assert.match(evidence.items[0].markdownCitation, /蓝铜矿/)
    assert.equal(evidence.items[0].clipId, id)
    const md = await send(server, 'api/items/' + id + '/export')
    assert.deepEqual(md.body, exported.body)
  }
})

test('a redirected console cannot leave credentials in a log by default', async t => {
  const dir = await temporary(t)
  assert.throws(() => execFileSync(process.execPath, ['bin/reading-inbox.js', '--data-dir', dir, '--port', '0'],
    { stdio: 'pipe', timeout: 4500 }), error => error.status === 1 && !error.stdout.includes('Web code:'))
})

test('an occupied port never initializes a second library and an interrupted process can restart', async t => {
  const { existsSync } = await import('node:fs')
  const { writeFile } = await import('node:fs/promises')
  const s = await start(t, await temporary(t))
  const other = await temporary(t)
  await assert.rejects(start(t, other, Number(new URL(s.url).port)), { code: 'EADDRINUSE' })
  assert.equal(existsSync(join(other, 'clips')), false)
  const pid = execFileSync(process.execPath, ['-p', 'process.pid'], { encoding: 'utf8' }).trim()
  await writeFile(join(other, '.reading-inbox.lock'), pid)
  const recovered = await start(t, other)
  assert.equal((await send(recovered, 'api/health')).status, 200)
  await recovered.close()
  assert.equal(existsSync(join(other, '.reading-inbox.lock')), false)
})

test('port 80 uses the canonical authority without an explicit port', async () => {
  const { authorityForPort } = await import('../src/local-server.js')
  assert.equal(authorityForPort?.(80), '127.0.0.1')
  assert.equal(authorityForPort?.(4173), '127.0.0.1:4173')
})
