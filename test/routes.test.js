import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { createRoutes } from '../src/routes.js'

function call(handler, req) {
  return new Promise((resolve, reject) => {
    const res = {
      status: 0,
      headers: {},
      body: '',
      writeHead(status, headers) {
        this.status = status
        this.headers = headers
      },
      end(body = '') {
        this.body = body
        resolve(this)
      },
    }
    Promise.resolve(handler(req, res)).catch(reject)
  })
}

function request(pathname, overrides = {}) {
  return {
    url: pathname,
    method: 'GET',
    headers: { host: '127.0.0.1:4191' },
    socket: { remoteAddress: '127.0.0.1' },
    ...overrides,
  }
}

function jsonRequest(pathname, method, body) {
  const payload = Buffer.from(JSON.stringify(body))
  let sent = false
  const req = request(pathname, { method })
  req[Symbol.asyncIterator] = function iterator() {
    return {
      next: async () => {
        if (sent) return { done: true, value: undefined }
        sent = true
        return { done: false, value: payload }
      },
    }
  }
  return req
}

test('redirects the bare prefix to the trailing-slash URL', async () => {
  const [route] = createRoutes({ inbox: {}, webDir: 'unused' })
  const res = await call(route.handler, request('/dsh-reading-inbox?x=1'))
  assert.equal(res.status, 302)
  assert.equal(res.headers.location, '/dsh-reading-inbox/?x=1')
})

test('serves the TTS segmentation module', async () => {
  const webDir = fileURLToPath(new URL('../web/', import.meta.url))
  const [route] = createRoutes({ inbox: {}, webDir })
  const res = await call(route.handler, request('/dsh-reading-inbox/tts.js'))
  assert.equal(res.status, 200)
  assert.match(res.headers['content-type'], /javascript/)
  assert.match(String(res.body), /chunkSpeechText/)
})

test('rejects non-loopback requests before routing', async () => {
  const [route] = createRoutes({ inbox: {}, webDir: 'unused' })
  const res = await call(route.handler, request('/dsh-reading-inbox/', {
    socket: { remoteAddress: '192.168.1.20' },
  }))
  assert.equal(res.status, 403)
  assert.match(res.body, /loopback-only/)
})

test('extension origin is rejected outside import-html', async () => {
  const [route] = createRoutes({ inbox: {}, webDir: 'unused' })
  const response = await call(route.handler, request('/dsh-reading-inbox/api/highlights', {
    headers: { host: '127.0.0.1:4191', origin: 'chrome-extension://abc123' },
  }))
  assert.equal(response.status, 403)
  assert.match(response.body, /loopback-only/)
  const dotSegment = await call(route.handler, request('/dsh-reading-inbox/api/import-html/../rules', {
    method: 'POST',
    headers: { host: '127.0.0.1:4191', origin: 'chrome-extension://abc123' },
  }))
  assert.equal(dotSegment.status, 403)
})

test('link check API forwards ids and limit', async () => {
  let received
  const inbox = {
    async checkLinks(options) {
      received = options
      return { checked: 2, broken: 1, results: [] }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const response = await call(route.handler, jsonRequest('/dsh-reading-inbox/api/links/check', 'POST', {
    ids: ['clip-1'],
    limit: 5,
  }))
  assert.equal(response.status, 200)
  assert.equal(JSON.parse(response.body).broken, 1)
  assert.deepEqual(received, { ids: ['clip-1'], limit: 5 })
})

test('rules API lists, creates, updates and deletes rules', async () => {
  const calls = []
  const inbox = {
    async listRules() { return [{ id: 'rule-1', name: 'AI', keywords: ['AI'], actions: { addTags: [] } }] },
    async createRule(input) { calls.push(['create', input]); return { id: 'rule-2', ...input } },
    async updateRule(id, patch) { calls.push(['update', id, patch]); return { id, ...patch } },
    async deleteRule(id) { calls.push(['delete', id]); return { count: 0 } },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const listed = await call(route.handler, request('/dsh-reading-inbox/api/rules'))
  assert.equal(listed.status, 200)
  assert.equal(JSON.parse(listed.body).total, 1)
  const created = await call(route.handler, jsonRequest('/dsh-reading-inbox/api/rules', 'POST', { name: 'AI', keywords: ['AI'] }))
  assert.equal(created.status, 200)
  assert.equal(JSON.parse(created.body).rule.id, 'rule-2')
  const updated = await call(route.handler, jsonRequest('/dsh-reading-inbox/api/rules/rule-2', 'PATCH', { enabled: false }))
  assert.equal(updated.status, 200)
  assert.equal(JSON.parse(updated.body).rule.enabled, false)
  const deleted = await call(route.handler, request('/dsh-reading-inbox/api/rules/rule-2', { method: 'DELETE' }))
  assert.equal(deleted.status, 200)
  assert.deepEqual(calls.map(call => call[0]), ['create', 'update', 'delete'])
})

test('health API accepts the extension origin for the connection test', async () => {
  const inbox = {
    async health() {
      return { ok: true, name: 'dsh-reading-inbox', ai: false, warnings: [] }
    },
    aiEnabled: false,
    dir: 'C:/inbox',
    warnings: [],
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const req = request('/dsh-reading-inbox/api/health', {
    headers: {
      host: '127.0.0.1:4191',
      origin: 'chrome-extension://abc123',
      'sec-fetch-site': 'cross-site',
    },
  })
  const response = await call(route.handler, req)
  assert.equal(response.status, 200)
  assert.equal(JSON.parse(response.body).name, 'dsh-reading-inbox')
})

test('import-html API accepts rendered DOM from the extension origin', async () => {
  let received
  const inbox = {
    async saveText(input) {
      received = input
      return { id: 'clip-1', title: input.title, url: input.url }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const req = jsonRequest('/dsh-reading-inbox/api/import-html', 'POST', {
    url: 'https://example.com/article',
    title: '示例',
    html: '<html><body><article>正文</article></body></html>',
  })
  req.headers.origin = 'chrome-extension://abc123'
  const response = await call(route.handler, req)
  assert.equal(response.status, 200)
  assert.equal(JSON.parse(response.body).clip.id, 'clip-1')
  assert.equal(received.url, 'https://example.com/article')
  assert.match(received.html, /正文/)
})

test('annotation API lists and creates annotations', async () => {
  const annotation = {
    id: 'hl-1',
    quote: '重点句',
    prefix: '',
    suffix: '',
    startOffset: 0,
    endOffset: 3,
    color: 'yellow',
    note: '笔记',
    status: 'active',
    createdAt: '2026-11-29T00:00:00.000Z',
    updatedAt: '2026-11-29T00:00:00.000Z',
  }
  let received
  const inbox = {
    async listAnnotations() { return [annotation] },
    async addAnnotation(id, body) {
      received = { id, body }
      return annotation
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })

  const listed = await call(route.handler, request('/dsh-reading-inbox/api/items/clip-1/annotations'))
  assert.equal(listed.status, 200)
  const listBody = JSON.parse(listed.body)
  assert.equal(listBody.ok, true)
  assert.equal(listBody.count, 1)
  assert.equal(listBody.annotations[0].id, 'hl-1')

  const created = await call(route.handler, jsonRequest(
    '/dsh-reading-inbox/api/items/clip-1/annotations',
    'POST',
    { quote: '重点句', note: '笔记' },
  ))
  assert.equal(created.status, 200)
  assert.equal(received.id, 'clip-1')
  assert.equal(received.body.quote, '重点句')
  assert.equal(JSON.parse(created.body).annotation.id, 'hl-1')
})

test('clip API forwards the image policy and force flag', async () => {
  let received
  const inbox = {
    async clip(url, options) {
      received = { url, options }
      return { id: 'clip-1', title: 't', tags: [], url }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const res = await call(route.handler, jsonRequest(
    '/dsh-reading-inbox/api/clip',
    'POST',
    { url: 'https://example.com/a', assets: 'local', force: true, render: 'browser' },
  ))
  assert.equal(res.status, 200)
  assert.equal(received.url, 'https://example.com/a')
  assert.equal(received.options.assets, 'local')
  assert.equal(received.options.force, true)
  assert.equal(received.options.render, 'browser')
})

test('clip API supports deferred background clipping', async () => {
  let received
  const inbox = {
    async clipDeferred(url, options) {
      received = { url, options }
      return { id: 'clip-1', pending: true, duplicate: false, bookmark: true }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const res = await call(route.handler, jsonRequest(
    '/dsh-reading-inbox/api/clip',
    'POST',
    { url: 'https://example.com/a', tags: ['延迟'], background: true, render: 'browser' },
  ))
  assert.equal(res.status, 200)
  assert.equal(received.url, 'https://example.com/a')
  assert.deepEqual(received.options, { tags: ['延迟'], assets: undefined, render: 'browser' })
  assert.equal(JSON.parse(res.body).clip.pending, true)
})

test('fetch status API returns background state', async () => {
  const inbox = {
    async fetchStatus(id) {
      return { bookmark: true, pending: false, error: 'HTTP 500', startedAt: '' , id }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const res = await call(route.handler, request('/dsh-reading-inbox/api/items/clip-1/fetch-status'))
  assert.equal(res.status, 200)
  const body = JSON.parse(res.body)
  assert.equal(body.bookmark, true)
  assert.equal(body.pending, false)
  assert.equal(body.error, 'HTTP 500')
})

test('review API returns daily picks', async () => {
  let received
  const inbox = {
    async dailyReview(options) {
      received = options
      return {
        date: '2026-12-03',
        seed: 3,
        limit: 2,
        total: 3,
        items: [{ id: 'clip-1', title: '文章', reason: '收藏 10 天' }],
      }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const res = await call(route.handler, request('/dsh-reading-inbox/api/review?limit=2&seed=3&date=2026-12-03'))
  assert.equal(res.status, 200)
  assert.deepEqual(received, { limit: '2', seed: '3', date: '2026-12-03' })
  const body = JSON.parse(res.body)
  assert.equal(body.items.length, 1)
  assert.equal(body.items[0].reason, '收藏 10 天')
})

test('read-later import API forwards text and filename', async () => {
  let received
  const inbox = {
    async importReadingList(text, filename) {
      received = { text, filename }
      return { format: 'pocket', formatLabel: 'Pocket', imported: 2, skipped: 0, errors: [], total: 2 }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const res = await call(route.handler, jsonRequest(
    '/dsh-reading-inbox/api/import-readlater',
    'POST',
    { text: 'title,url\n文章,https://example.com/a', filename: 'pocket.csv' },
  ))
  assert.equal(res.status, 200)
  assert.match(received.text, /title,url/)
  assert.equal(received.filename, 'pocket.csv')
  assert.equal(JSON.parse(res.body).formatLabel, 'Pocket')
})

test('bookmark import API forwards the HTML and validates input', async () => {
  let received
  const inbox = {
    async importBookmarks(html) {
      received = html
      return { imported: 1, skipped: 0, errors: [], total: 1 }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const html = '<!DOCTYPE NETSCAPE-Bookmark-file-1><a href="https://example.com">Example</a>'

  const imported = await call(route.handler, jsonRequest(
    '/dsh-reading-inbox/api/import-bookmarks',
    'POST',
    { html },
  ))
  assert.equal(imported.status, 200)
  assert.equal(received, html)
  assert.equal(JSON.parse(imported.body).imported, 1)

  const missing = await call(route.handler, jsonRequest(
    '/dsh-reading-inbox/api/import-bookmarks',
    'POST',
    {},
  ))
  assert.equal(missing.status, 400)
})

test('progress API forwards the reading position and rejects GET', async () => {
  let received
  const inbox = {
    async saveProgress(id, body) {
      received = { id, body }
      return { id, progress: { percent: 42, offset: 10, anchor: '读到', updatedAt: '2026-11-29T00:00:00.000Z' } }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })

  const saved = await call(route.handler, jsonRequest(
    '/dsh-reading-inbox/api/items/clip-1/progress',
    'PATCH',
    { percent: 42, offset: 10, anchor: '读到' },
  ))
  assert.equal(saved.status, 200)
  assert.equal(received.id, 'clip-1')
  assert.equal(received.body.percent, 42)
  assert.equal(JSON.parse(saved.body).item.progress.percent, 42)

  const rejected = await call(route.handler, request('/dsh-reading-inbox/api/items/clip-1/progress'))
  assert.equal(rejected.status, 405)
})

test('article note API saves plain text and rejects GET', async () => {
  let received
  const inbox = {
    async saveNote(id, note) {
      received = { id, note }
      return { id, note }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const saved = await call(route.handler, jsonRequest(
    '/dsh-reading-inbox/api/items/clip-1/note',
    'PATCH',
    { note: '我的笔记' },
  ))
  assert.equal(saved.status, 200)
  assert.deepEqual(received, { id: 'clip-1', note: '我的笔记' })
  assert.equal(JSON.parse(saved.body).note, '我的笔记')

  const rejected = await call(route.handler, request('/dsh-reading-inbox/api/items/clip-1/note'))
  assert.equal(rejected.status, 405)
  const missing = await call(route.handler, jsonRequest(
    '/dsh-reading-inbox/api/items/clip-1/note',
    'PATCH',
    {},
  ))
  assert.equal(missing.status, 400)
})

test('manual note content API updates markdown and validates input', async () => {
  let received
  const inbox = {
    async updateManualContent(id, body) {
      received = { id, body }
      return { id, markdown: body.markdown }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const saved = await call(route.handler, jsonRequest(
    '/dsh-reading-inbox/api/items/clip-1/content',
    'PATCH',
    { markdown: '新的正文' },
  ))
  assert.equal(saved.status, 200)
  assert.deepEqual(received, { id: 'clip-1', body: { markdown: '新的正文' } })
  assert.equal(JSON.parse(saved.body).markdown, '新的正文')

  const missing = await call(route.handler, jsonRequest(
    '/dsh-reading-inbox/api/items/clip-1/content',
    'PATCH',
    {},
  ))
  assert.equal(missing.status, 400)
  const rejected = await call(route.handler, request('/dsh-reading-inbox/api/items/clip-1/content'))
  assert.equal(rejected.status, 405)
})

test('repair API forwards dryRun and returns the report', async () => {
  let received
  const inbox = {
    async repairClip(id, options) {
      received = { id, options }
      return { ok: true, id, assets: 2, missing: 1, repaired: 1, remoteImages: 0, dryRun: options.dryRun, warnings: [] }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const res = await call(route.handler, jsonRequest(
    '/dsh-reading-inbox/api/items/clip-1/repair',
    'POST',
    { dryRun: true },
  ))
  assert.equal(res.status, 200)
  assert.deepEqual(received, { id: 'clip-1', options: { dryRun: true } })
  assert.equal(JSON.parse(res.body).repaired, 1)
})

test('asset route serves sandboxed images and rejects writes', async () => {
  const image = Buffer.from([0x89, 0x50, 0x4e, 0x47])
  const inbox = {
    async readAsset(id, file) {
      assert.equal(id, 'clip-1')
      assert.equal(file, 'abc.png')
      return { buffer: image, contentType: 'image/png' }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })

  const served = await call(route.handler, request('/dsh-reading-inbox/asset/clip-1/abc.png'))
  assert.equal(served.status, 200)
  assert.equal(served.headers['content-type'], 'image/png')
  assert.equal(served.headers['x-content-type-options'], 'nosniff')
  assert.match(served.headers['content-security-policy'], /sandbox/)

  const posted = await call(route.handler, request('/dsh-reading-inbox/asset/clip-1/abc.png', {
    method: 'POST',
  }))
  assert.equal(posted.status, 405)

  const nested = await call(route.handler, request('/dsh-reading-inbox/asset/clip-1/nested/abc.png'))
  assert.equal(nested.status, 404)
})

test('health reports AI availability and enrich API forwards the clip id', async () => {
  let enriched
  const inbox = {
    aiEnabled: true,
    warnings: [],
    dir: 'C:/inbox',
    async enrich(id) {
      enriched = id
      return { id, title: 't', summary: '摘要', aiTags: ['AI标签'] }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })

  const health = await call(route.handler, request('/dsh-reading-inbox/api/health'))
  assert.equal(health.status, 200)
  assert.equal(JSON.parse(health.body).ai, true)

  const posted = await call(route.handler, request('/dsh-reading-inbox/api/items/clip-1/enrich', {
    method: 'POST',
  }))
  assert.equal(posted.status, 200)
  assert.equal(enriched, 'clip-1')
  assert.equal(JSON.parse(posted.body).item.summary, '摘要')

  const rejected = await call(route.handler, request('/dsh-reading-inbox/api/items/clip-1/enrich'))
  assert.equal(rejected.status, 405)
})

test('collections API covers CRUD and membership', async () => {
  const calls = []
  const collection = {
    id: 'col-1',
    name: '阅读清单',
    description: '',
    count: 0,
    createdAt: '2026-11-29T00:00:00.000Z',
    updatedAt: '2026-11-29T00:00:00.000Z',
  }
  const inbox = {
    async listCollections() { return [collection] },
    async createCollection(name, description) {
      calls.push(['create', name, description])
      return collection
    },
    async updateCollection(id, patch) {
      calls.push(['update', id, patch])
      return { ...collection, ...patch }
    },
    async deleteCollection(id) {
      calls.push(['delete', id])
      return { deleted: true, id, affectedClips: 2 }
    },
    async addItemToCollection(id, itemId) {
      calls.push(['add', id, itemId])
      return { collection, item: { id: itemId } }
    },
    async removeItemFromCollection(id, itemId) {
      calls.push(['remove', id, itemId])
      return { collection, item: { id: itemId } }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })

  const listed = await call(route.handler, request('/dsh-reading-inbox/api/collections'))
  assert.equal(listed.status, 200)
  assert.equal(JSON.parse(listed.body).collections[0].id, 'col-1')

  const created = await call(route.handler, jsonRequest(
    '/dsh-reading-inbox/api/collections',
    'POST',
    { name: '阅读清单', description: '说明' },
  ))
  assert.equal(created.status, 200)
  assert.deepEqual(calls.at(-1), ['create', '阅读清单', '说明'])

  const updated = await call(route.handler, jsonRequest(
    '/dsh-reading-inbox/api/collections/col-1',
    'PATCH',
    { name: '新名字' },
  ))
  assert.equal(updated.status, 200)
  assert.equal(JSON.parse(updated.body).collection.name, '新名字')

  const added = await call(route.handler, jsonRequest(
    '/dsh-reading-inbox/api/collections/col-1/items',
    'POST',
    { itemId: 'clip-1' },
  ))
  assert.equal(added.status, 200)
  assert.deepEqual(calls.at(-1), ['add', 'col-1', 'clip-1'])

  const removed = await call(route.handler, request('/dsh-reading-inbox/api/collections/col-1/items/clip-1', {
    method: 'DELETE',
  }))
  assert.equal(removed.status, 200)
  assert.deepEqual(calls.at(-1), ['remove', 'col-1', 'clip-1'])

  const deleted = await call(route.handler, request('/dsh-reading-inbox/api/collections/col-1', {
    method: 'DELETE',
  }))
  assert.equal(deleted.status, 200)
  assert.equal(JSON.parse(deleted.body).affectedClips, 2)
})

test('views API lists and saves views', async () => {
  let received
  const inbox = {
    async listViews() {
      return [{ id: 'view-1', name: '未读', query: 'is:unread' }]
    },
    async saveView(name, query) {
      received = { name, query }
      return { id: 'view-2', name, query }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })

  const listed = await call(route.handler, request('/dsh-reading-inbox/api/views'))
  assert.equal(listed.status, 200)
  assert.equal(JSON.parse(listed.body).views.length, 1)

  const saved = await call(route.handler, jsonRequest(
    '/dsh-reading-inbox/api/views',
    'POST',
    { name: '已读', query: 'is:read' },
  ))
  assert.equal(saved.status, 200)
  assert.deepEqual(received, { name: '已读', query: 'is:read' })
  assert.equal(JSON.parse(saved.body).view.id, 'view-2')
})

test('trash API lists, restores, purges and empties', async () => {
  const calls = []
  const inbox = {
    async listTrash() {
      return [{ id: 'clip-1', title: '文章', url: '', site: '', tags: [], status: 'unread', wordCount: 1, excerpt: '', deletedAt: '2026-12-01T00:00:00.000Z' }]
    },
    async trashClip(id) {
      calls.push(['trash', id])
      return { id, title: '文章', deletedAt: '2026-12-01T00:00:00.000Z' }
    },
    async restoreClip(id) {
      calls.push(['restore', id])
      return { item: { id, title: '文章' }, urlConflict: false }
    },
    async purgeTrashItem(id) {
      calls.push(['purge', id])
      return { count: 0 }
    },
    async emptyTrash() {
      calls.push(['empty'])
      return { count: 2 }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })

  const listed = await call(route.handler, request('/dsh-reading-inbox/api/trash'))
  assert.equal(listed.status, 200)
  assert.equal(JSON.parse(listed.body).total, 1)

  const moved = await call(route.handler, request('/dsh-reading-inbox/api/items/clip-1', { method: 'DELETE' }))
  assert.equal(moved.status, 200)
  assert.deepEqual(calls.at(-1), ['trash', 'clip-1'])

  const restored = await call(route.handler, request('/dsh-reading-inbox/api/trash/clip-1/restore', { method: 'POST' }))
  assert.equal(restored.status, 200)
  assert.equal(JSON.parse(restored.body).item.id, 'clip-1')
  assert.deepEqual(calls.at(-1), ['restore', 'clip-1'])

  const purged = await call(route.handler, request('/dsh-reading-inbox/api/trash/clip-1', { method: 'DELETE' }))
  assert.equal(purged.status, 200)
  assert.deepEqual(calls.at(-1), ['purge', 'clip-1'])

  const emptied = await call(route.handler, request('/dsh-reading-inbox/api/trash', { method: 'DELETE' }))
  assert.equal(emptied.status, 200)
  assert.equal(JSON.parse(emptied.body).count, 2)
  assert.deepEqual(calls.at(-1), ['empty'])
})

test('bulk item API updates and trashes selected clips', async () => {
  const calls = []
  const inbox = {
    async bulkUpdate(ids, patch) {
      calls.push(['bulkUpdate', ids, patch])
      return { requested: ids.length, updated: ids.length, missing: [], warnings: [] }
    },
    async bulkTrash(ids) {
      calls.push(['bulkTrash', ids])
      return {
        requested: ids.length,
        trashed: ids.map(id => ({ id, title: id, deletedAt: '2026-12-01T00:00:00.000Z' })),
        missing: [],
        failed: [],
        count: ids.length,
      }
    },
    async bulkEnrich(ids) {
      calls.push(['bulkEnrich', ids])
      return { requested: ids.length, enriched: ids.length, failed: 0, results: [] }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })

  const updated = await call(route.handler, jsonRequest('/dsh-reading-inbox/api/items', 'PATCH', {
    ids: ['clip-1', 'clip-2'],
    status: 'read',
    addTags: ['批量'],
    removeTags: ['旧标签'],
    collectionId: 'col-1',
  }))
  assert.equal(updated.status, 200)
  assert.equal(JSON.parse(updated.body).updated, 2)
  assert.deepEqual(calls.at(-1), [
    'bulkUpdate',
    ['clip-1', 'clip-2'],
    { status: 'read', addTags: ['批量'], removeTags: ['旧标签'], collectionId: 'col-1' },
  ])

  const trashed = await call(route.handler, jsonRequest('/dsh-reading-inbox/api/items/bulk-trash', 'POST', {
    ids: ['clip-1', 'clip-2'],
  }))
  assert.equal(trashed.status, 200)
  assert.equal(JSON.parse(trashed.body).trashed.length, 2)
  assert.deepEqual(calls.at(-1), ['bulkTrash', ['clip-1', 'clip-2']])

  const enriched = await call(route.handler, jsonRequest('/dsh-reading-inbox/api/items/bulk-enrich', 'POST', {
    ids: ['clip-1', 'clip-2'],
  }))
  assert.equal(enriched.status, 200)
  assert.deepEqual(calls.at(-1), ['bulkEnrich', ['clip-1', 'clip-2']])
})

test('fetch pending API forwards the limit', async () => {
  let received
  const inbox = {
    async fetchPending(options) {
      received = options
      return { requested: 2, fetched: 1, failed: 1, remaining: 0, results: [] }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const response = await call(route.handler, jsonRequest('/dsh-reading-inbox/api/feeds/fetch-pending', 'POST', { limit: 5 }))
  assert.equal(response.status, 200)
  const body = JSON.parse(response.body)
  assert.equal(body.ok, true)
  assert.equal(body.fetched, 1)
  assert.deepEqual(received, { limit: 5 })
})

test('feed import API forwards url, limit and tags', async () => {
  let received
  const inbox = {
    async importFeed(url, options) {
      received = { url, options }
      return {
        feed: { title: '测试订阅', site: 'https://example.com', url, entries: 2 },
        imported: 2,
        skipped: 0,
        limit: options.limit,
        errors: [],
      }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const response = await call(route.handler, jsonRequest('/dsh-reading-inbox/api/feeds/import', 'POST', {
    url: 'https://example.com/feed.xml',
    limit: 10,
    tags: ['订阅'],
  }))
  assert.equal(response.status, 200)
  assert.equal(JSON.parse(response.body).imported, 2)
  assert.deepEqual(received, {
    url: 'https://example.com/feed.xml',
    options: { limit: 10, tags: ['订阅'] },
  })
})

test('tags API lists, renames and deletes tags', async () => {
  const calls = []
  const inbox = {
    async listTags() {
      return [{ name: '旧标签', count: 2 }]
    },
    async renameTag(from, to) {
      calls.push(['rename', from, to])
      return { from, to, affected: 2 }
    },
    async deleteTag(tag) {
      calls.push(['delete', tag])
      return { tag, affected: 2 }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })

  const listed = await call(route.handler, request('/dsh-reading-inbox/api/tags'))
  assert.equal(listed.status, 200)
  assert.equal(JSON.parse(listed.body).tags[0].count, 2)

  const renamed = await call(route.handler, jsonRequest('/dsh-reading-inbox/api/tags/rename', 'POST', {
    from: '旧标签',
    to: '新标签',
  }))
  assert.equal(renamed.status, 200)
  assert.deepEqual(calls.at(-1), ['rename', '旧标签', '新标签'])

  const deleted = await call(route.handler, request('/dsh-reading-inbox/api/tags/新标签', { method: 'DELETE' }))
  assert.equal(deleted.status, 200)
  assert.deepEqual(calls.at(-1), ['delete', '新标签'])
})

test('feeds API lists, refreshes and removes subscriptions', async () => {
  const calls = []
  const feed = {
    id: 'feed-1',
    url: 'https://example.com/feed.xml',
    title: '测试订阅',
    site: 'https://example.com',
    tags: [],
    fullText: false,
    count: 2,
    lastFetchedAt: '',
    lastImportedAt: '',
    lastImported: 0,
    lastSkipped: 0,
    lastError: '',
  }
  const inbox = {
    async listFeeds() {
      return [feed]
    },
    async refreshFeeds(options) {
      calls.push(['refresh', options])
      return { results: [], imported: 0, skipped: 0, fullTextFetched: 0, fullTextFailed: 0, feeds: [feed] }
    },
    async updateFeed(id, patch) {
      calls.push(['update', id, patch])
      return { ...feed, ...patch }
    },
    async removeFeed(id) {
      calls.push(['remove', id])
      return { count: 0 }
    },
    async markFeedRead(id) {
      calls.push(['markRead', id])
      return { feedId: id, affected: 2 }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })

  const listed = await call(route.handler, request('/dsh-reading-inbox/api/feeds'))
  assert.equal(listed.status, 200)
  assert.equal(JSON.parse(listed.body).total, 1)

  const refreshed = await call(route.handler, jsonRequest('/dsh-reading-inbox/api/feeds/refresh', 'POST', { id: 'feed-1', limit: 5 }))
  assert.equal(refreshed.status, 200)
  assert.deepEqual(calls.at(-1), ['refresh', { id: 'feed-1', limit: 5 }])

  const updated = await call(route.handler, jsonRequest('/dsh-reading-inbox/api/feeds/feed-1', 'PATCH', {
    fullText: true,
    includeKeywords: ['AI'],
    excludeKeywords: ['广告'],
  }))
  assert.equal(updated.status, 200)
  assert.deepEqual(calls.at(-1), ['update', 'feed-1', {
    fullText: true,
    includeKeywords: ['AI'],
    excludeKeywords: ['广告'],
  }])
  assert.equal(JSON.parse(updated.body).feed.fullText, true)

  const marked = await call(route.handler, request('/dsh-reading-inbox/api/feeds/feed-1/read', { method: 'POST' }))
  assert.equal(marked.status, 200)
  assert.deepEqual(calls.at(-1), ['markRead', 'feed-1'])
  assert.equal(JSON.parse(marked.body).affected, 2)

  const removed = await call(route.handler, request('/dsh-reading-inbox/api/feeds/feed-1', { method: 'DELETE' }))
  assert.equal(removed.status, 200)
  assert.deepEqual(calls.at(-1), ['remove', 'feed-1'])
})

test('OPML API imports and exports feed subscriptions', async () => {
  let received
  const inbox = {
    async importOpml(xml) {
      received = xml
      return { imported: 2, skipped: 0, total: 2 }
    },
    async exportOpml() {
      return '<?xml version="1.0"?><opml version="2.0"><body/></opml>'
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })

  const exported = await call(route.handler, request('/dsh-reading-inbox/api/feeds/opml'))
  assert.equal(exported.status, 200)
  assert.match(exported.headers['content-type'], /application\/xml/)
  assert.match(exported.body, /<opml/)

  const imported = await call(route.handler, jsonRequest('/dsh-reading-inbox/api/feeds/opml', 'POST', {
    xml: '<opml><body><outline xmlUrl="https://example.com/a.xml"/></body></opml>',
  }))
  assert.equal(imported.status, 200)
  assert.equal(JSON.parse(imported.body).imported, 2)
  assert.match(received, /example.com\/a.xml/)
})

test('audit API returns integrity results', async () => {
  const inbox = {
    async audit() {
      return { ok: false, checked: 1, trashChecked: 0, issues: [{ type: 'missing-article', id: 'clip-1', message: 'missing' }] }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const response = await call(route.handler, request('/dsh-reading-inbox/api/audit'))
  assert.equal(response.status, 200)
  const body = JSON.parse(response.body)
  assert.equal(body.ok, true)
  assert.equal(body.audit.ok, false)
  assert.equal(body.audit.issues[0].type, 'missing-article')
})

test('original HTML route returns an attachment', async () => {
  const inbox = {
    async readOriginal(id) {
      return `<!doctype html><html><body>${id}</body></html>`
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const response = await call(route.handler, request('/dsh-reading-inbox/api/items/clip-1/original'))
  assert.equal(response.status, 200)
  assert.equal(response.headers['content-type'], 'text/html; charset=utf-8')
  assert.match(response.headers['content-disposition'], /clip-1\.html/)
  assert.match(response.body, /clip-1/)
})

test('original versions API lists snapshots and serves an archived file', async () => {
  const inbox = {
    async listOriginalVersions(id) {
      return [
        { kind: 'current', version: '', path: 'clips/x/original.html', bytes: 10 },
        { kind: 'archived', version: 'originals/old.html', path: 'originals/old.html', bytes: 10 },
      ]
    },
    async readOriginalVersion(id, version) {
      return { buffer: Buffer.from(`archived:${id}:${version}`), contentType: 'text/html; charset=utf-8' }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const listed = await call(route.handler, request('/dsh-reading-inbox/api/items/clip-1/originals'))
  assert.equal(listed.status, 200)
  assert.equal(JSON.parse(listed.body).versions.length, 2)
  const archived = await call(route.handler, request('/dsh-reading-inbox/api/items/clip-1/original?version=originals%2Fold.html'))
  assert.equal(archived.status, 200)
  assert.equal(String(archived.body), 'archived:clip-1:originals/old.html')
})

test('related API forwards the limit', async () => {
  let received
  const inbox = {
    async related(id, options) {
      received = [id, options]
      return [{ id: 'clip-2', title: '相关文章', score: 3 }]
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const response = await call(route.handler, request('/dsh-reading-inbox/api/items/clip-1/related?limit=3'))
  assert.equal(response.status, 200)
  assert.equal(JSON.parse(response.body).total, 1)
  assert.deepEqual(received, ['clip-1', { limit: '3' }])
})

test('item PATCH forwards pinned state', async () => {
  let received
  const inbox = {
    async update(id, patch) {
      received = [id, patch]
      return { id, title: '文章', pinned: patch.pinned }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const response = await call(route.handler, jsonRequest('/dsh-reading-inbox/api/items/clip-1', 'PATCH', { pinned: true }))
  assert.equal(response.status, 200)
  assert.deepEqual(received, ['clip-1', { pinned: true }])
  assert.equal(JSON.parse(response.body).item.pinned, true)
})

test('highlights API aggregates annotations with filters', async () => {
  let received
  const inbox = {
    async listHighlights(options) {
      received = options
      return [{
        id: 'hl-1',
        clipId: 'clip-1',
        clipTitle: '第一篇',
        quote: '第一段正文',
        note: '重点甲',
        color: 'yellow',
      }]
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const response = await call(route.handler, request('/dsh-reading-inbox/api/highlights?color=yellow&q=%E9%87%8D%E7%82%B9'))
  assert.equal(response.status, 200)
  const body = JSON.parse(response.body)
  assert.equal(body.ok, true)
  assert.equal(body.total, 1)
  assert.equal(body.highlights[0].clipId, 'clip-1')
  assert.deepEqual(received, { color: 'yellow', q: '重点' })
})

test('highlight review API lists the daily queue and marks a review', async () => {
  const calls = []
  const inbox = {
    async reviewHighlights(options) {
      calls.push(['review', options])
      return { date: '2026-12-03', seed: 0, limit: 5, total: 1, items: [{ id: 'hl-1', clipId: 'clip-1', quote: '第一段正文', note: '重点' }] }
    },
    async markHighlightReviewed(clipId, annotationId, options) {
      calls.push(['mark', clipId, annotationId, options])
      return { id: annotationId, clipId, quote: '第一段正文', reviewCount: 1, lastReviewedAt: '2026-12-03T00:00:00.000Z' }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const queueResponse = await call(route.handler, request('/dsh-reading-inbox/api/highlights/review?limit=5'))
  assert.equal(queueResponse.status, 200)
  const queueBody = JSON.parse(queueResponse.body)
  assert.equal(queueBody.items.length, 1)
  assert.equal(queueBody.items[0].clipId, 'clip-1')
  assert.deepEqual(calls[0], ['review', { limit: '5', seed: undefined, date: undefined }])

  const markResponse = await call(route.handler, jsonRequest('/dsh-reading-inbox/api/highlights/clip-1/hl-1/review', 'POST', { result: 'kept' }))
  assert.equal(markResponse.status, 200)
  assert.equal(JSON.parse(markResponse.body).annotation.reviewCount, 1)
  assert.deepEqual(calls[1], ['mark', 'clip-1', 'hl-1', { result: 'kept' }])
})

test('backup API writes a local backup', async () => {
  let received
  const inbox = {
    async backupNow(options) {
      received = options
      return { ok: true, path: '/tmp/backup.json', relativePath: 'exports/backup.json', bytes: 10, sha256: 'abc', clips: 2 }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const response = await call(route.handler, jsonRequest('/dsh-reading-inbox/api/backup', 'POST', { includeOriginal: true }))
  assert.equal(response.status, 200)
  assert.equal(JSON.parse(response.body).clips, 2)
  assert.deepEqual(received, { includeOriginal: true })
})

test('JSON export route passes selected ids', async () => {
  let received
  const inbox = {
    async exportBundle(options) {
      received = options
      return { version: 1, clips: [] }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const response = await call(route.handler, request('/dsh-reading-inbox/api/export?format=json&ids=clip-1,clip-2&originals=1'))
  assert.equal(response.status, 200)
  assert.deepEqual(received, { includeOriginal: true, ids: ['clip-1', 'clip-2'] })
  assert.equal(JSON.parse(response.body).version, 1)
})

test('markdown and EPUB export routes pass selected ids', async () => {
  const received = []
  const inbox = {
    async exportAllMarkdown(options) {
      received.push(['markdown', options])
      return '# markdown'
    },
    async exportEpub(options) {
      received.push(['epub', options])
      return Buffer.from('PK-epub')
    },
    async exportCsv(options) {
      received.push(['csv', options])
      return `title,url
测试,https://example.com
`
    },
    async exportObsidianVault(options) {
      received.push(['obsidian', options])
      return Buffer.from('PK-obsidian')
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })

  const markdown = await call(route.handler, request('/dsh-reading-inbox/api/export?format=markdown&ids=clip-1'))
  assert.equal(markdown.status, 200)
  assert.match(markdown.headers['content-type'], /text\/markdown/)
  assert.deepEqual(received[0], ['markdown', { ids: ['clip-1'] }])

  const epub = await call(route.handler, request('/dsh-reading-inbox/api/export?format=epub&ids=clip-1,clip-2'))
  assert.equal(epub.status, 200)
  assert.equal(epub.headers['content-type'], 'application/epub+zip')
  assert.deepEqual(received[1], ['epub', { ids: ['clip-1', 'clip-2'] }])

  const csv = await call(route.handler, request('/dsh-reading-inbox/api/export?format=csv&ids=clip-1'))
  assert.equal(csv.status, 200)
  assert.match(csv.headers['content-type'], /text\/csv/)
  assert.match(csv.body, /title,url/)
  assert.deepEqual(received[2], ['csv', { ids: ['clip-1'] }])

  const obsidian = await call(route.handler, request('/dsh-reading-inbox/api/export?format=obsidian&ids=clip-2'))
  assert.equal(obsidian.status, 200)
  assert.equal(obsidian.headers['content-type'], 'application/zip')
  assert.match(obsidian.headers['content-disposition'], /obsidian\.zip/)
  assert.deepEqual(received[3], ['obsidian', { ids: ['clip-2'] }])
})

test('digest API forwards limit and returns markdown', async () => {
  let received
  const inbox = {
    async digest(options) {
      received = options
      return { markdown: '# 简报', articles: [{ id: 'clip-1', title: '文章' }], provider: 'fake', model: 'fake-1' }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const response = await call(route.handler, jsonRequest('/dsh-reading-inbox/api/digest', 'POST', { limit: 5 }))
  assert.equal(response.status, 200)
  assert.equal(JSON.parse(response.body).markdown, '# 简报')
  assert.deepEqual(received, { ids: undefined, limit: 5 })
})

test('answer API validates the question and returns citations', async () => {
  const received = []
  const inbox = {
    async answer(question, options) {
      received.push([question, options])
      return {
        answer: '本地优先让数据留在本机。',
        citations: [{ number: 1, title: '本地优先', deepLink: '/dsh-reading-inbox/?open=clip-1', text: '证据' }],
        provider: 'fake',
        model: 'fake-1',
        evidenceCount: 1,
      }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const missing = await call(route.handler, jsonRequest('/dsh-reading-inbox/api/answer', 'POST', {}))
  assert.equal(missing.status, 400)
  const response = await call(route.handler, jsonRequest('/dsh-reading-inbox/api/answer', 'POST', {
    question: '为什么？',
    limit: 5,
    maxChars: 2000,
  }))
  assert.equal(response.status, 200)
  const body = JSON.parse(response.body)
  assert.equal(body.answer, '本地优先让数据留在本机。')
  assert.equal(body.citations.length, 1)
  assert.deepEqual(received, [['为什么？', { limit: 5, maxChars: 2000 }]])
})

test('weekly report API forwards the requested range', async () => {
  let received
  const inbox = {
    async weeklyReport(options) {
      received = options
      return { start: '2026-11-28', end: '2026-12-04', days: 7, clipped: 2, readArticles: 1, activeDays: 1, topTags: [], topSites: [], markdown: '# 阅读箱周报' }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const response = await call(route.handler, request('/dsh-reading-inbox/api/reports/weekly?days=14'))
  assert.equal(response.status, 200)
  assert.equal(JSON.parse(response.body).markdown, '# 阅读箱周报')
  assert.deepEqual(received, { days: 14 })
})

test('backups API lists and restores backups', async () => {
  let restoredName
  const inbox = {
    async listBackups() {
      return [{ name: 'backup-1.json', relativePath: 'exports/backup-1.json', bytes: 10, modifiedAt: '2026-12-01T00:00:00.000Z' }]
    },
    async restoreBackup(name) {
      restoredName = name
      return { backup: name, imported: 1, skipped: 0 }
    },
    async readBackup(name) {
      return { name, buffer: Buffer.from('{"clips":[]}') }
    },
    async removeBackup(name) {
      return { name }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const listed = await call(route.handler, request('/dsh-reading-inbox/api/backups'))
  assert.equal(listed.status, 200)
  assert.equal(JSON.parse(listed.body).total, 1)
  const restored = await call(route.handler, jsonRequest('/dsh-reading-inbox/api/backups/restore', 'POST', { name: 'backup-1.json' }))
  assert.equal(restored.status, 200)
  assert.equal(JSON.parse(restored.body).imported, 1)
  assert.equal(restoredName, 'backup-1.json')
  const downloaded = await call(route.handler, request('/dsh-reading-inbox/api/backups/backup-1.json'))
  assert.equal(downloaded.status, 200)
  assert.match(downloaded.headers['content-disposition'], /backup-1\.json/)
  const deleted = await call(route.handler, request('/dsh-reading-inbox/api/backups/backup-1.json', { method: 'DELETE' }))
  assert.equal(deleted.status, 200)
  assert.equal(JSON.parse(deleted.body).name, 'backup-1.json')
})

test('ZIP backup export and import routes', async () => {
  let receivedBuffer = null
  const inbox = {
    async exportBackupZip(options) {
      assert.deepEqual(options, { ids: [] })
      return Buffer.from('PK-zip')
    },
    async importBackupZip(buffer) {
      receivedBuffer = buffer
      return { imported: 1, skipped: 0, assets: 2 }
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const zip = await call(route.handler, request('/dsh-reading-inbox/api/export?format=zip'))
  assert.equal(zip.status, 200)
  assert.equal(zip.headers['content-type'], 'application/zip')
  assert.match(zip.headers['content-disposition'], /\.zip/)
  const imported = await call(route.handler, jsonRequest('/dsh-reading-inbox/api/import-backup', 'POST', {}))
  assert.equal(imported.status, 200)
  const body = JSON.parse(imported.body)
  assert.equal(body.imported, 1)
  assert.equal(body.assets, 2)
  assert.ok(receivedBuffer.length > 0)
})

test('single item EPUB export route passes that id', async () => {
  let received
  const inbox = {
    async exportEpub(options) {
      received = options
      return Buffer.from('PK-epub-single')
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const response = await call(route.handler, request('/dsh-reading-inbox/api/items/clip-1/epub'))
  assert.equal(response.status, 200)
  assert.equal(response.headers['content-type'], 'application/epub+zip')
  assert.match(response.headers['content-disposition'], /clip-1\.epub/)
  assert.deepEqual(received, { ids: ['clip-1'] })
})

test('EPUB export route returns an attachment', async () => {
  const inbox = {
    async exportEpub() {
      return Buffer.from('PK-epub')
    },
  }
  const [route] = createRoutes({ inbox, webDir: 'unused' })
  const response = await call(route.handler, request('/dsh-reading-inbox/api/export?format=epub'))
  assert.equal(response.status, 200)
  assert.equal(response.headers['content-type'], 'application/epub+zip')
  assert.match(response.headers['content-disposition'], /\.epub/)
})
