import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { apply } from '../index.js'
import { ReadingInbox } from '../src/store.js'

// Only the host services are fixtures. Exercise plugin registration, storage,
// tools, host admission and HTTP routes together without a DSH installation.
for (const admission of ['requestRejection', 'admit']) {
  test('DSH apply: ' + admission + ' protects Web access and shares offline tool evidence', async t => {
    const dir = await mkdtemp(join(tmpdir(), 'inbox-plugin-test-'))
    const tools = new Map()
    const routes = new Set()
    const dispose = []
    const auth = 'Bearer test-peer'
    const connection = {
      [admission]({ headers }) {
        const accepted = headers.authorization === auth
        if (admission === 'requestRejection') return accepted ? undefined : 401
        return accepted ? { peer: { id: 'fixture' } } : { rejection: 401 }
      },
    }
    const ctx = {
      tools: { register(tool) { tools.set(tool.name, tool) } },
      webServer: { register(route) { routes.add(route); return () => routes.delete(route) } },
      commands: { register() {} },
      systemPrompt: { section() {} },
      effect(start) {
        const stop = start()
        if (typeof stop === 'function') dispose.push(stop)
      },
      get(name) {
        if (name === 'connection' && admission === 'requestRejection') return connection
      },
    }
    // Newer DSH exposes admission through the scoped authentication context.
    if (admission === 'admit') {
      ctx.inject = (deps, mount) => {
        if (!deps.includes('connection.authentication')) return
        return { dispose: mount({ get: name => name === 'connection' ? connection : undefined }) }
      }
    }

    // Observe the original init promise only to drain delayed index writes
    // during teardown. Do not replace the store or stub any of its methods.
    const init = t.mock.method(ReadingInbox.prototype, 'init')
    let ready, server
    t.after(async () => {
      try {
        if (server?.listening) await new Promise(resolve => server.close(resolve))
        for (const stop of dispose.reverse()) await stop()
        if (ready) await (await ready).finishWrites()
        assert.equal(routes.size, 0)
      } finally {
        await rm(dir, { recursive: true, force: true, maxRetries: 5 })
      }
    })

    const previous = process.env.DSH_READING_INBOX_DIR
    try {
      process.env.DSH_READING_INBOX_DIR = dir
      apply(ctx)
    } finally {
      ready = init.mock.calls[0]?.result
      if (previous === undefined) delete process.env.DSH_READING_INBOX_DIR
      else process.env.DSH_READING_INBOX_DIR = previous
    }
    assert.equal((await ready).dir, dir)
    assert.equal(routes.size, 1)
    const [route] = routes
    assert.equal(route.auth, 'required')
    assert.equal(route.path, '/dsh-reading-inbox')
    server = createServer(route.handler)
    await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
    const base = 'http://127.0.0.1:' + server.address().port + route.path + '/'
    const call = (path, data, headers = {}) => fetch(base + path, {
      method: data ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(data), redirect: 'error',
    })
    const loggedIn = { authorization: auth }
    for (const response of [
      await call(''),
      await call('api/health'),
      await call('api/save-text', { text: '未登录写入' }),
      await call('api/import-html', { url: 'https://example.invalid', html: '<p>拒绝</p>' },
        { origin: 'chrome-extension://' + 'a'.repeat(32) }),
    ]) {
      assert.equal(response.status, 401)
      assert.equal(response.headers.get('cache-control'), 'no-store')
      assert.equal(await response.text(), 'unauthorized')
    }
    const health = await (await call('api/health', undefined, loggedIn)).json()
    assert.equal(health.dir, dir)
    assert.equal(health.ai, false)
    assert.equal((await (await call('api/items', undefined, loggedIn)).json()).total, 0)

    const clip = await tools.get('reading_save_text').execute({
      title: '离线试验记录', text: '背景说明。\n\n石英砂样本的筛分结果列于附录三。',
    })
    const query = '石英砂'
    await assert.rejects(tools.get('reading_answer').execute({ question: query }, {}), /没有默认模型/)
    const denied = await call('api/evidence', { query })
    assert.equal(denied.status, 401)
    assert.equal(await denied.text(), 'unauthorized')
    const response = await call('api/evidence', { query }, loggedIn)
    assert.equal(response.status, 200)
    const [evidence] = (await response.json()).items
    assert.equal(evidence.clipId, clip.id)
    assert.match(evidence.markdownCitation, /石英砂样本的筛分结果列于附录三/)
    const link = new URL(evidence.deepLink, base)
    assert.equal(link.searchParams.get('open'), clip.id)
    assert.match(link.searchParams.get('quote'), /石英砂/)
  })
}
