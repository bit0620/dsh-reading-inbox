import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { buildClipUrl, buildImportHtmlUrl, normalizeBaseUrl, shouldUseRenderedDom } from '../extension/urls.js'

test('extension manifest is a module service worker with required permissions', async () => {
  const manifest = JSON.parse(await readFile(new URL('../extension/manifest.json', import.meta.url), 'utf8'))
  assert.equal(manifest.manifest_version, 3)
  assert.equal(manifest.background.type, 'module')
  assert.deepEqual(manifest.permissions, ['activeTab', 'contextMenus', 'scripting', 'storage'])
  assert.deepEqual(manifest.host_permissions, [
    'http://127.0.0.1/*',
    'http://localhost/*',
    'https://127.0.0.1/*',
    'https://localhost/*',
  ])
  assert.equal(manifest.options_page, 'options.html')
})

test('extension action clips the current tab and keeps settings reachable', async () => {
  const manifest = JSON.parse(await readFile(new URL('../extension/manifest.json', import.meta.url), 'utf8'))
  assert.equal(manifest.action.default_title, '保存当前页面到阅读箱')
  assert.equal(manifest.commands._execute_action.suggested_key.default, 'Ctrl+Shift+Y')
  assert.equal(manifest.commands._execute_action.suggested_key.mac, 'Command+Shift+Y')

  const source = await readFile(new URL('../extension/background.js', import.meta.url), 'utf8')
  assert.match(source, /async function clipCurrentTab\(tab, info = \{\}\)/)
  assert.match(source, /chrome\.action\.onClicked\.addListener\(tab =>/)
  assert.match(source, /await saveRenderedPage\(tab, base\)/)
  assert.match(source, /id: 'inbox-options'/)
  assert.match(source, /chrome\.runtime\.openOptionsPage\(\)/)
})

test('extension ships valid 16/32/48/128 icons', async () => {
  const manifest = JSON.parse(await readFile(new URL('../extension/manifest.json', import.meta.url), 'utf8'))
  for (const size of ['16', '32', '48', '128']) {
    const buffer = await readFile(new URL(`../extension/icons/icon${size}.png`, import.meta.url))
    assert.deepEqual([...buffer.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10])
    assert.equal(buffer.readUInt32BE(16), Number(size))
    assert.equal(buffer.readUInt32BE(20), Number(size))
    assert.equal(manifest.icons[size], `icons/icon${size}.png`)
    assert.equal(manifest.action.default_icon[size], `icons/icon${size}.png`)
  }
})

test('extension reports an unreachable inbox in place instead of opening a tab', async () => {
  const source = await readFile(new URL('../extension/background.js', import.meta.url), 'utf8')
  assert.match(source, /INBOX_UNREACHABLE/)
  assert.match(source, /error\?\.code === 'INBOX_UNREACHABLE'/)
  assert.match(source, /throw error/)
  assert.match(source, /typeof AbortSignal !== 'undefined' && typeof AbortSignal\.timeout === 'function'/)
  assert.match(source, /AbortSignal\.timeout\(30_000\)/)
  // The network branch returns before the URL-fallback tab creation.
  const networkBranch = source.slice(source.indexOf("error?.code === 'INBOX_UNREACHABLE'"))
  assert.match(networkBranch.slice(0, networkBranch.indexOf('}')), /flashError\(UNREACHABLE_TITLE\)/)
  assert.match(networkBranch.slice(0, networkBranch.indexOf('}')), /return/)
})

test('extension flashes error states through the action title', async () => {
  const source = await readFile(new URL('../extension/background.js', import.meta.url), 'utf8')
  assert.match(source, /const DEFAULT_ACTION_TITLE = '保存当前页面到阅读箱'/)
  assert.match(source, /async function resetActionTitle\(\)/)
  assert.match(source, /async function flashError\(title\)/)
  assert.match(source, /chrome\.action\.setTitle/)
  assert.match(source, /await resetActionTitle\(\)/)
  assert.match(source, /await flashError\(UNREACHABLE_TITLE\)/)
  assert.match(source, /await flashError\(UNSUPPORTED_PAGE_TITLE\)/)
  // A timeout is not proof that the inbox is down: only TypeError (network
  // refusal) may suppress the URL fallback.
  assert.match(source, /error\?\.name === 'TimeoutError'/)
  assert.match(source, /AbortSignal\.timeout\(30_000\)/)
  assert.match(source, /阅读箱未连接，请确认 DSH 正在运行/)
  assert.match(source, /这个页面不支持剪藏；请复制正文后用“粘贴文本”保存/)
})

test('extension accepts only loopback inbox addresses', () => {
  assert.equal(normalizeBaseUrl('http://127.0.0.1:4191'), 'http://127.0.0.1:4191/dsh-reading-inbox/')
  assert.equal(normalizeBaseUrl('http://localhost:4191/dsh-reading-inbox'), 'http://localhost:4191/dsh-reading-inbox/')
  assert.equal(
    normalizeBaseUrl('https://127.0.0.1:8443/dsh-reading-inbox/?x=1#frag'),
    'https://127.0.0.1:8443/dsh-reading-inbox/',
  )
  assert.equal(normalizeBaseUrl('http://192.168.1.5:4191'), '')
  assert.equal(normalizeBaseUrl('https://example.com/dsh-reading-inbox/'), '')
  // Not in manifest host_permissions; rejecting it here avoids a false
  // "unreachable" diagnosis later.
  assert.equal(normalizeBaseUrl('http://[::1]:4191'), '')
  assert.equal(normalizeBaseUrl('not a url'), '')
})

test('extension builds the rendered-HTML import endpoint', () => {
  assert.equal(buildImportHtmlUrl('http://127.0.0.1:4191/'), 'http://127.0.0.1:4191/dsh-reading-inbox/api/import-html')
  assert.equal(buildImportHtmlUrl('https://example.com'), '')
})

test('extension routes PDF tabs through link clipping', () => {
  assert.equal(shouldUseRenderedDom('https://example.com/article'), true)
  assert.equal(shouldUseRenderedDom('https://example.com/paper.pdf'), false)
  assert.equal(shouldUseRenderedDom('https://example.com/paper.pdf?download=1'), false)
  assert.equal(shouldUseRenderedDom('chrome://extensions'), false)
})

test('extension builds bookmarklet-compatible clip URLs', () => {
  const href = buildClipUrl('http://127.0.0.1:4191/', {
    url: 'https://example.com/article?a=1',
    title: '示例 标题',
    selection: '选中的一句话',
  })
  const parsed = new URL(href)
  assert.equal(parsed.pathname, '/dsh-reading-inbox/')
  assert.equal(parsed.searchParams.get('clip'), 'https://example.com/article?a=1')
  assert.equal(parsed.searchParams.get('title'), '示例 标题')
  assert.equal(parsed.searchParams.get('selection'), '选中的一句话')
  assert.equal(buildClipUrl('http://127.0.0.1:4191/', { url: 'chrome://extensions' }), '')
})

test('extension action saves the rendered DOM and falls back to the URL flow', async () => {
  const actionListeners = []
  const menuListeners = []
  const createdTabs = []
  const fetched = []
  const badges = []
  const titles = []
  let optionsOpened = 0

  globalThis.chrome = {
    runtime: {
      onInstalled: { addListener() {} },
      onStartup: { addListener() {} },
      openOptionsPage() { optionsOpened += 1 },
    },
    action: {
      onClicked: { addListener(listener) { actionListeners.push(listener) } },
      async setBadgeText({ text }) { badges.push(text) },
      async setTitle({ title }) { titles.push(title) },
    },
    contextMenus: {
      removeAll(callback) { callback() },
      create() {},
      onClicked: { addListener(listener) { menuListeners.push(listener) } },
    },
    storage: {
      local: {
        async get() { return { baseUrl: 'http://127.0.0.1:4174/' } },
        async set() {},
      },
    },
    scripting: {
      async executeScript() {
        return [{
          result: {
            html: '<html><body>Rendered page</body></html>',
            title: '示例页面',
            url: 'https://example.com/article',
          },
        }]
      },
    },
    tabs: {
      async create(options) { createdTabs.push(options) },
    },
  }
  globalThis.fetch = async (url, options) => {
    fetched.push({ url: String(url), options })
    return { ok: true, json: async () => ({ id: 'clip-1' }) }
  }

  try {
    await import(new URL('../extension/background.js', import.meta.url).href)
    assert.equal(actionListeners.length, 1)
    assert.equal(menuListeners.length, 1)

    await actionListeners[0]({ id: 1, url: 'https://example.com/article', title: '示例页面' })
    await new Promise(resolve => setTimeout(resolve, 30))
    assert.equal(fetched.length, 1)
    assert.match(fetched[0].url, /\/dsh-reading-inbox\/api\/import-html$/)
    assert.match(fetched[0].options.body, /Rendered page/)
    assert.equal(createdTabs.length, 0)
    assert.ok(badges.includes('✓'))

    chrome.scripting.executeScript = async () => { throw new Error('restricted page') }
    await actionListeners[0]({ id: 2, url: 'https://example.com/restricted', title: '受限页' })
    await new Promise(resolve => setTimeout(resolve, 30))
    assert.equal(createdTabs.length, 1)
    assert.match(createdTabs[0].url, /\?clip=https%3A%2F%2Fexample.com%2Frestricted/)

    // A network failure is reported in place (badge + title), without opening
    // a tab that would hit the same unreachable inbox.
    chrome.scripting.executeScript = async () => [{
      result: {
        html: '<html><body>Rendered page</body></html>',
        title: '示例页面',
        url: 'https://example.com/article',
      },
    }]
    globalThis.fetch = async () => { throw new TypeError('Failed to fetch') }
    await actionListeners[0]({ id: 3, url: 'https://example.com/article', title: '示例页面' })
    await new Promise(resolve => setTimeout(resolve, 30))
    assert.equal(createdTabs.length, 1)
    assert.equal(badges.at(-1), '!')
    assert.equal(titles.at(-1), '阅读箱未连接，请确认 DSH 正在运行')

    // Unsupported pages explain how to clip instead of silently returning.
    await actionListeners[0]({ id: 4, url: 'chrome://extensions', title: '扩展程序' })
    await new Promise(resolve => setTimeout(resolve, 30))
    assert.equal(createdTabs.length, 1)
    assert.equal(badges.at(-1), '!')
    assert.equal(titles.at(-1), '这个页面不支持剪藏；请复制正文后用“粘贴文本”保存')

    await menuListeners[0]({ menuItemId: 'inbox-options' }, {})
    assert.equal(optionsOpened, 1)

    // The context-menu page clip takes the same in-place unreachable path.
    const tabsBeforeMenu = createdTabs.length
    await menuListeners[0]({ menuItemId: 'inbox-page' }, { id: 5, url: 'https://example.com/article', title: '示例页面' })
    await new Promise(resolve => setTimeout(resolve, 30))
    assert.equal(createdTabs.length, tabsBeforeMenu)
    assert.equal(badges.at(-1), '!')
    assert.equal(titles.at(-1), '阅读箱未连接，请确认 DSH 正在运行')

    // A timeout is not a network refusal: the URL fallback still opens so the
    // user can retry in the UI.
    globalThis.fetch = async () => {
      const timeout = new Error('timeout')
      timeout.name = 'TimeoutError'
      throw timeout
    }
    await actionListeners[0]({ id: 6, url: 'https://example.com/article', title: '示例页面' })
    await new Promise(resolve => setTimeout(resolve, 30))
    assert.equal(createdTabs.length, tabsBeforeMenu + 1)
    assert.match(createdTabs.at(-1).url, /\?clip=https%3A%2F%2Fexample.com%2Farticle/)

    // flashError clears the badge and restores the default action title after
    // 6 s; let those timers finish before removing the chrome mock so they do
    // not throw after the test ends.
    await new Promise(resolve => setTimeout(resolve, 6_200))
    assert.equal(badges.at(-1), '')
    assert.equal(titles.at(-1), '保存当前页面到阅读箱')
  } finally {
    delete globalThis.chrome
    delete globalThis.fetch
  }
})
