import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, mkdir, writeFile } from 'node:fs/promises'
import JSZip from 'jszip'
import manifest from '../package.json' with { type: 'json' }
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const enabled = process.env.DSH_READING_INBOX_TEST_EXTENSION === '1'

// Opt in on a machine with an Edge build that accepts unpacked extensions.
// The empty profile is temporary. Only existing loopback host permissions
// are used. No human profile, credentials, remote fixtures or model calls.
test('MS Edge MV3: pair, save rendered DOM, reconnect after restart', { skip: !enabled, timeout: 60_000 }, async t => {
  const { chromium } = await import('playwright-core')
  const { startLocal } = await import('../src/local-server.js')
  const dataDir = await mkdtemp(join(tmpdir(), 'inbox-extension-test-'))
  let service, context
  const fixture = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(`<title>扩展合成页</title><input value="form-secret"><p hidden>hidden-secret</p>
      <article></article><script>document.querySelector('article').textContent = '辉石晶格的剪藏样本'</script>`)
  })
  t.after(async () => {
    await context?.close()
    await new Promise(resolve => fixture.close(resolve))
    await service?.close()
    await rm(dataDir, { recursive: true, force: true, maxRetries: 5 })
  })
  await new Promise((resolve, reject) => fixture.once('error', reject).listen(0, '127.0.0.1', resolve))
  service = await startLocal({ dataDir, port: 0 })
  const port = Number(new URL(service.url).port)
  let extension = fileURLToPath(new URL('../extension/', import.meta.url))
  if (process.env.DSH_READING_INBOX_TEST_PACKED_EXTENSION === '1') {
    const zip = await JSZip.loadAsync(await readFile(new URL(
      '../dist/dsh-reading-inbox-extension-' + manifest.version + '.zip', import.meta.url,
    )), { checkCRC32: true })
    extension = join(dataDir, 'extension')
    await mkdir(join(extension, 'icons'), { recursive: true })
    for (const entry of Object.values(zip.files)) {
      if (entry.dir) continue
      assert.match(entry.name, /^(?:icons\/icon\d+\.png|[a-z-]+\.(?:js|json|html)|LICENSE)$/)
      await writeFile(join(extension, entry.name), await entry.async('nodebuffer'))
    }
    assert.equal(JSON.parse(await readFile(join(extension, 'manifest.json'))).version, manifest.version)
    t.diagnostic('Loaded extension from release ZIP ' + manifest.version)
  }
  context = await chromium.launchPersistentContext('', {
    channel: 'msedge', headless: true, chromiumSandbox: true, timeout: 15_000,
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension, '--disable-background-networking'],
  })
  t.diagnostic('MS Edge ' + context.browser().version())
  context.setDefaultTimeout(5_000)
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker')
  const page = await context.newPage()
  await page.goto(new URL('/options.html', worker.url()).href)
  await page.locator('#base-url').fill(service.url)
  const expectStatus = text => page.locator('#status').filter({ hasText: text }).waitFor()
  async function pair(code, result) {
    // Avoid including credentials in locator timeout logs.
    await page.evaluate(value => { document.querySelector('#extension-code').value = value }, code)
    await page.locator('#save').click()
    await expectStatus(result)
  }
  await pair('X'.repeat(43), '重新配对')
  assert.equal(await worker.evaluate(async () => !!(await chrome.storage.session.get('pairing')).pairing), false)
  await pair(service.extensionCode, '已配对')
  assert.ok(!await page.locator('#extension-code').inputValue())
  const stored = await worker.evaluate(async () => Object.keys(await chrome.storage.local.get()))
  assert.deepEqual(stored.sort(), ['baseUrl', 'standalone'])

  const fixtureUrl = 'http://127.0.0.1:' + fixture.address().port + '/article'
  const article = await context.newPage()
  await article.goto(fixtureUrl + '?token=url-secret#fragment-secret')
  // Dispatch the toolbar event to the real service worker. Playwright
  // shortcuts in a headless tab do not activate the browser toolbar.
  await worker.evaluate(async url => {
    const tab = (await chrome.tabs.query({})).find(tab => tab.url === url)
    if (!tab) throw new Error('Missing local fixture')
    chrome.action.onClicked.dispatch(tab)
  }, article.url())
  let badge = ''
  for (let i = 0; i < 60 && !badge; i++) {
    await delay(80)
    badge = await worker.evaluate(() => chrome.action.getBadgeText({}))
  }
  assert.equal(badge, '✓')
  async function read(path) {
    const response = await fetch(service.url + 'api/' + path, {
      headers: { authorization: 'Bearer ' + service.webCode },
    })
    assert.equal(response.status, 200)
    return response
  }
  const found = await (await read('items?q=' + encodeURIComponent('辉石晶格'))).json()
  assert.equal(found.total, 1)
  assert.equal(found.items[0].url, fixtureUrl)
  const original = await (await read('items/' + found.items[0].id + '/original')).text()
  assert.match(original, /辉石晶格的剪藏样本/)
  assert.doesNotMatch(original, /secret|<script/i)

  await service.close()
  await page.locator('#test').click()
  await expectStatus('连接失败')
  service = await startLocal({ dataDir, port })
  await page.locator('#test').click()
  await expectStatus('重新配对')
  await pair(service.extensionCode, '已配对')
  await page.locator('#test').click()
  await expectStatus('连接成功')
  assert.equal((await (await read('items')).json()).total, 1)
  await page.locator('#disconnect').click()
  await expectStatus('已断开')
  assert.equal(await worker.evaluate(async () => !!(await chrome.storage.session.get('pairing')).pairing), false)
  await page.locator('#test').click()
  await expectStatus('重新配对')
})
