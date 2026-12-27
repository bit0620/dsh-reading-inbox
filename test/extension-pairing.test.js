import assert from 'node:assert/strict'
import test from 'node:test'
import { localAddress } from '../extension/connection.js'
import { normalizeBaseUrl } from '../extension/urls.js'

const baseUrl = 'http://127.0.0.1:4173/dsh-reading-inbox/'
const code = 'E'.repeat(43)
const instance = 'B'.repeat(22)

test('standalone codes only go to canonical CLI addresses', () => {
  assert.equal(localAddress('http://127.0.0.1:4173/'), baseUrl)
  for (const bad of ['http://localhost:4173/', 'https://127.0.0.1:4173/', 'http://127.1:4173/',
    'http://user@127.0.0.1:4173/', 'http://127.0.0.1:65536/', baseUrl + '?code=secret',
    baseUrl + '#secret', baseUrl + 'api/health', 'http://127.0.0.1:4173/fake/../']) {
    assert.equal(localAddress(bad), '')
  }
})

test('inbox URLs never retain HTTP credentials', () => {
  assert.equal(normalizeBaseUrl('http://user:password@127.0.0.1:4173/'), '')
})

test('standalone extension verifies the address and session before reading a page, and fails closed on restart', async t => {
  const local = { standalone: true, baseUrl }
  const session = {}
  const requests = []
  const opened = []
  const titles = []
  const badges = []
  let menu, paired = true, reads = 0, options = 0, activeInstance = instance
  const tab = { id: 1, title: '本文', url: 'https://example.org/fixture?keyword=reading&access_token=secret#secret' }
  const originalFetch = globalThis.fetch
  t.after(() => { delete globalThis.chrome; globalThis.fetch = originalFetch })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  globalThis.chrome = {
    runtime: {
      onInstalled: { addListener() {} }, onStartup: { addListener() {} },
      openOptionsPage() { options++ },
    },
    storage: {
      local: { async get() { return local } },
      session: { async get() { return session }, async remove(key) { delete session[key] } },
    },
    contextMenus: { onClicked: { addListener(fn) { menu = fn } } },
    action: {
      onClicked: { addListener() {} },
      async setTitle({ title }) { titles.push(title) },
      async setBadgeText({ text }) { badges.push(text) },
    },
    scripting: { async executeScript() {
      reads++
      return [{ result: { html: '<p>独立模式正文</p>', title: tab.title, url: tab.url } }]
    } },
    tabs: { async create({ url }) { opened.push(url) } },
  }
  globalThis.fetch = async (url, init) => {
    requests.push({ url: String(url), ...init })
    if (!paired) return new Response('{}', { status: 401 })
    return Response.json({ ok: true, name: 'dsh-reading-inbox', extension: true, instance: activeInstance })
  }
  await import('../extension/background.js')
  const clip = () => menu({ menuItemId: 'inbox-page' }, tab)
  await clip()
  assert.equal(reads, 0, 'the page must remain unread until paired')
  assert.equal(options, 1)
  session.pairing = { baseUrl, code, instance }
  local.baseUrl = baseUrl.replace('4173', '4174')
  await clip()
  assert.equal(requests.length, 0, 'a code must never follow a port change')
  local.baseUrl = baseUrl
  session.pairing = { baseUrl, code, instance }
  activeInstance = 'C'.repeat(22)
  await clip()
  assert.equal(reads, 0, 'the process occupying a reused port must not receive content')
  assert.equal(requests.length, 1)
  assert.equal(JSON.stringify(requests).includes(instance), false)
  assert.equal(session.pairing, undefined)
  requests.length = 0
  activeInstance = instance
  session.pairing = { baseUrl, code, instance }
  await clip()
  assert.equal(reads, 1)
  assert.deepEqual(requests.map(r => r.url), [baseUrl + 'api/health', baseUrl + 'api/import-html'])
  assert.equal(requests[0].body, undefined)
  assert.match(requests[1].body, /独立模式正文/)
  assert.doesNotMatch(requests[1].body, /secret/)
  assert.match(requests[1].body, /keyword=reading/)
  assert.equal(badges.at(-1), '✓')
  for (const request of requests) {
    assert.equal(request.redirect, 'error')
    assert.equal(request.credentials, 'omit')
    assert.equal(new Headers(request.headers).get('authorization'), 'Bearer ' + code)
    assert.equal((request.body ?? '').includes(code), false)
  }
  await menu({ menuItemId: 'inbox-selection', selectionText: '<img> & 引文', pageUrl: tab.url }, tab)
  assert.equal(reads, 1, 'selection must not read the full page')
  assert.match(requests.at(-1).body, /&lt;img&gt; &amp; 引文/)
  assert.doesNotMatch(requests.at(-1).body, /独立模式正文/)
  paired = false
  await clip()
  assert.equal(reads, 1)
  assert.equal(requests.at(-1).url, baseUrl + 'api/health')
  assert.equal(session.pairing, undefined)
  assert.match(titles.at(-1), /重新配对/)
  assert.deepEqual(opened, [])
  assert.equal(JSON.stringify({ local, titles, opened }).includes(code), false)
})
