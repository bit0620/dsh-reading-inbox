import assert from 'node:assert/strict'
import dns from 'node:dns/promises'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { browserLaunchCandidates, renderBrowserPage } from '../src/browser.js'
import { loadConfig } from '../src/config.js'
import { ReadingInbox } from '../src/store.js'

const fixture = await readFile(new URL('./fixtures/article.html', import.meta.url), 'utf8')
const pdfFixture = await readFile(new URL('./fixtures/dummy.pdf', import.meta.url))
const shell = '<!doctype html><html><head><title>Shell</title></head><body><div id="app"></div></body></html>'

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve(server.address().port))
  })
}

async function setup(t, handler, env = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-browser-'))
  const server = createServer(handler)
  const port = await listen(server)
  t.after(async () => {
    server.closeAllConnections?.()
    await new Promise(resolve => server.close(resolve))
    await rm(dir, { recursive: true, force: true })
  })
  const config = loadConfig({
    DSH_READING_INBOX_DIR: dir,
    DSH_READING_INBOX_ALLOW_PRIVATE: '1',
    DSH_READING_INBOX_TIMEOUT_MS: '5000',
    ...env,
  })
  return { dir, port, config, url: `http://127.0.0.1:${port}/article` }
}

function fakeRenderer(calls) {
  return async (url, _config, options) => {
    calls.push({ url, signal: options?.signal })
    return {
      html: fixture,
      finalUrl: url,
      contentType: 'text/html',
      charset: 'utf-8',
      status: 200,
      bytes: Buffer.byteLength(fixture, 'utf8'),
      browser: { name: 'fake', blockedRequests: [] },
    }
  }
}

function htmlHandler(body) {
  return (_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(body)
  }
}

test('browserLaunchCandidates prefers a path, then a channel, then Chrome/Edge', () => {
  assert.deepEqual(
    browserLaunchCandidates({ browserPath: 'C:/Chrome/chrome.exe' }),
    [{ name: 'custom', executablePath: 'C:/Chrome/chrome.exe' }],
  )
  assert.deepEqual(
    browserLaunchCandidates({ browserChannel: 'edge' }),
    [{ name: 'edge', channel: 'msedge' }],
  )
  assert.deepEqual(
    browserLaunchCandidates({}),
    [
      { name: 'chrome', channel: 'chrome' },
      { name: 'edge', channel: 'msedge' },
    ],
  )
})

test('browser rendering rejects private targets before launching a browser', async () => {
  await assert.rejects(() => renderBrowserPage('http://127.0.0.1:1/', {}), /内网|本机/)
  await assert.rejects(() => renderBrowserPage('http://localhost/', {}), /内网|本机/)
})

test('clip render=browser forces the local browser path', async (t) => {
  const { dir, config, url } = await setup(t, htmlHandler(shell))
  const calls = []
  const inbox = new ReadingInbox(config, { renderBrowser: fakeRenderer(calls) })

  const clip = await inbox.clip(url, { render: 'browser' })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, url)
  assert.match(clip.preview, /第一段正文/)

  const meta = JSON.parse(await readFile(join(dir, 'clips', clip.id, 'meta.json'), 'utf8'))
  assert.equal(meta.provenance.extractor, 'browser+readability+turndown')
  assert.equal(meta.provenance.browser.name, 'fake')
})

test('automatic fallback renders when the normal fetch yields no article', async (t) => {
  const { dir, config, url } = await setup(t, htmlHandler(shell), {
    DSH_READING_INBOX_BROWSER_FALLBACK: '1',
  })
  const calls = []
  const inbox = new ReadingInbox(config, { renderBrowser: fakeRenderer(calls) })

  const clip = await inbox.clip(url)
  assert.equal(calls.length, 1)
  assert.match(clip.preview, /第一段正文/)

  const meta = JSON.parse(await readFile(join(dir, 'clips', clip.id, 'meta.json'), 'utf8'))
  assert.equal(meta.provenance.extractor, 'browser+readability+turndown')
  assert.match(meta.provenance.browser.fallbackReason, /没有提取到正文/)
})

test('automatic fallback renders after an HTTP error', async (t) => {
  const { dir, config, url } = await setup(t, (_req, res) => {
    res.writeHead(403, { 'content-type': 'text/plain' })
    res.end('blocked')
  }, {
    DSH_READING_INBOX_BROWSER_FALLBACK: 'auto',
  })
  const calls = []
  const inbox = new ReadingInbox(config, { renderBrowser: fakeRenderer(calls) })

  const clip = await inbox.clip(url)
  assert.equal(calls.length, 1)
  assert.match(clip.preview, /第一段正文/)

  const meta = JSON.parse(await readFile(join(dir, 'clips', clip.id, 'meta.json'), 'utf8'))
  assert.match(meta.provenance.browser.fallbackReason, /HTTP 403/)
})

test('automatic fallback does not render ordinary HTTP errors', async (t) => {
  const { config, url } = await setup(t, (_req, res) => {
    res.writeHead(404, { 'content-type': 'text/plain' })
    res.end('not found')
  }, {
    DSH_READING_INBOX_BROWSER_FALLBACK: '1',
  })
  const calls = []
  const inbox = new ReadingInbox(config, { renderBrowser: fakeRenderer(calls) })

  await assert.rejects(() => inbox.clip(url), /HTTP 404/)
  assert.equal(calls.length, 0)
})

test('browser render does not intercept PDF clipping', async (t) => {
  const { config, url } = await setup(t, (_req, res) => {
    res.writeHead(200, {
      'content-type': 'application/pdf',
      'content-length': pdfFixture.length,
    })
    res.end(pdfFixture)
  })
  const calls = []
  const inbox = new ReadingInbox(config, { renderBrowser: fakeRenderer(calls) })
  const target = url.replace('/article', '/paper.pdf')

  const clip = await inbox.clip(target, { render: 'browser' })
  assert.equal(calls.length, 0)
  assert.match(clip.preview, /Dummy PDF file/)
  assert.match(clip.preview, /第 1 页/)
})

test('browser fallback stays off by default and reports the original extraction error', async (t) => {
  const { config, url } = await setup(t, htmlHandler(shell))
  const calls = []
  const inbox = new ReadingInbox(config, { renderBrowser: fakeRenderer(calls) })

  await assert.rejects(() => inbox.clip(url), /没有提取到正文/)
  assert.equal(calls.length, 0)
})

test('clip render=auto retries in the browser without a global setting', async (t) => {
  const { config, url } = await setup(t, htmlHandler(shell))
  const calls = []
  const inbox = new ReadingInbox(config, { renderBrowser: fakeRenderer(calls) })

  const clip = await inbox.clip(url, { render: 'auto' })
  assert.equal(calls.length, 1)
  assert.match(clip.preview, /第一段正文/)
})

test('deferred clipping forwards the browser render option', async (t) => {
  const { dir, config, url } = await setup(t, htmlHandler(shell))
  const calls = []
  const inbox = new ReadingInbox(config, { renderBrowser: fakeRenderer(calls) })

  const placeholder = await inbox.clipDeferred(url, { render: 'browser' })
  assert.equal(placeholder.pending, true)
  const pendingMeta = JSON.parse(await readFile(join(dir, 'clips', placeholder.id, 'meta.json'), 'utf8'))
  assert.equal(pendingMeta.render, 'browser')
  await inbox.waitForDeferredFetches()
  assert.equal(calls.length, 1)

  const meta = JSON.parse(await readFile(join(dir, 'clips', placeholder.id, 'meta.json'), 'utf8'))
  assert.equal(meta.bookmark, undefined)
  assert.equal(meta.render, undefined)
  assert.equal(meta.provenance.extractor, 'browser+readability+turndown')
})

test('real Chrome blocks workers that could bypass request routing', {
  skip: process.env.DSH_READING_INBOX_TEST_BROWSER !== '1',
}, async (t) => {
  let workerHits = 0
  const workerServer = createServer((_req, res) => {
    workerHits += 1
    res.writeHead(200, { 'content-type': 'text/plain' })
    res.end('worker reached')
  })
  const workerPort = await listen(workerServer)
  t.after(async () => {
    workerServer.closeAllConnections?.()
    await new Promise(resolve => workerServer.close(resolve))
  })
  const page = `<!doctype html><html><head><title>Network API guard</title></head><body>
<script>
const blocked = []
try {
  const source = 'fetch("http://127.0.0.1:${workerPort}/worker")'
  new Worker(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })))
} catch (error) {
  blocked.push('worker-blocked')
}
try {
  new WebSocket('ws://127.0.0.1:${workerPort}/socket')
} catch (error) {
  blocked.push('ws-blocked')
}
document.body.textContent = blocked.join(',')
</script></body></html>`
  const { config, url } = await setup(t, htmlHandler(page), {
    DSH_READING_INBOX_BROWSER_SETTLE_MS: '300',
  })
  const result = await renderBrowserPage(url, config)
  assert.match(result.html, /worker-blocked/)
  assert.match(result.html, /ws-blocked/)
  assert.equal(workerHits, 0)
})

test('real Chrome blocks a public-page redirect to a private URL', {
  skip: process.env.DSH_READING_INBOX_TEST_BROWSER !== '1',
}, async (t) => {
  // Keep both legs on the test server. The preflight sees a documentation
  // address, while Chrome maps this reserved test host to the fixture.
  t.mock.method(dns, 'lookup', async name => {
    if (name !== 'redirect-fixture.invalid') throw new Error('unexpected hostname')
    return [{ address: '203.0.113.10', family: 4 }]
  })
  let startHits = 0
  let privateHits = 0
  let privatePort = 0
  const { config, port } = await setup(t, (req, res) => {
    if (req.url === '/start') {
      startHits += 1
      res.writeHead(302, { location: `http://127.0.0.1:${privatePort}/private` })
      res.end()
      return
    }
    if (req.url === '/private') privateHits += 1
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end('<html><body>PRIVATE SECRET</body></html>')
  }, {
    DSH_READING_INBOX_ALLOW_PRIVATE: '0',
  })
  privatePort = port
  let result = null
  try {
    result = await renderBrowserPage(`http://redirect-fixture.invalid:${port}/start`, config, {
      browserArgs: [
        '--no-proxy-server',
        '--disable-features=HttpsUpgrades',
        '--host-resolver-rules=MAP redirect-fixture.invalid 127.0.0.1',
      ],
    })
  } catch {
    // A blocked redirect may surface as a navigation error; the assertion
    // below checks that the private target was never reached.
  }
  assert.ok(startHits > 0, 'the browser must actually see the fixture redirect')
  assert.equal(privateHits, 0)
  assert.doesNotMatch(result?.html ?? '', /PRIVATE SECRET/)
})

test('real Chrome does not save its own navigation error page', {
  skip: process.env.DSH_READING_INBOX_TEST_BROWSER !== '1',
}, async (t) => {
  const { config } = await setup(t, htmlHandler(shell))
  await assert.rejects(
    () => renderBrowserPage('http://127.0.0.1:1/', {
      ...config,
      browserSettleMs: 0,
      browserTimeoutMs: 5_000,
    }),
    /浏览器打开页面失败|ERR_CONNECTION_REFUSED/,
  )
})

test('real Chrome renders a JavaScript-only page', {
  skip: process.env.DSH_READING_INBOX_TEST_BROWSER !== '1',
}, async (t) => {
  const page = `<!doctype html><html><head><title>SPA</title></head><body>
<div id="app">正在加载…</div>
<script>
setTimeout(() => {
  document.getElementById('app').innerHTML =
    '<article><h1>浏览器渲染成功</h1><p>' +
    '这是 JavaScript 动态生成的正文，用来验证阅读箱的浏览器回退。'.repeat(8) +
    '</p></article>'
}, 300)
</script></body></html>`
  const { dir, config, url } = await setup(t, htmlHandler(page), {
    DSH_READING_INBOX_BROWSER_FALLBACK: '1',
    DSH_READING_INBOX_BROWSER_SETTLE_MS: '300',
  })
  const inbox = new ReadingInbox(config)

  const clip = await inbox.clip(url)
  assert.match(clip.preview, /浏览器渲染成功/)
  const meta = JSON.parse(await readFile(join(dir, 'clips', clip.id, 'meta.json'), 'utf8'))
  assert.equal(meta.provenance.extractor, 'browser+readability+turndown')
  assert.ok(['chrome', 'edge'].includes(meta.provenance.browser.name))
})
