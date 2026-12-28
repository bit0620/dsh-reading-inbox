import { buildClipUrl, buildImportHtmlUrl, shouldUseRenderedDom } from './urls.js'
import { destination, localRequest, getPairing, PairingError } from './connection.js'

const DEFAULT_ACTION_TITLE = '保存当前页面到阅读箱'
const UNREACHABLE_TITLE = '阅读箱未连接，请确认 DSH 正在运行'
const UNSUPPORTED_PAGE_TITLE = '这个页面不支持剪藏；请复制正文后用“粘贴文本”保存'

function createMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'inbox-page',
      title: '保存当前页面到阅读箱（渲染后正文）',
      contexts: ['page'],
    })
    chrome.contextMenus.create({
      id: 'inbox-link',
      title: '保存链接到阅读箱',
      contexts: ['link'],
    })
    chrome.contextMenus.create({
      id: 'inbox-selection',
      title: '保存选中文字到阅读箱',
      contexts: ['selection'],
    })
    chrome.contextMenus.create({
      id: 'inbox-options',
      title: '阅读箱设置',
      contexts: ['action'],
    })
  })
}

chrome.runtime.onInstalled.addListener(createMenus)
chrome.runtime.onStartup.addListener(createMenus)

async function flashBadge(text) {
  await chrome.action.setBadgeText({ text })
  setTimeout(() => { void chrome.action.setBadgeText({ text: '' }) }, 3_000)
}

async function resetActionTitle() {
  await chrome.action.setTitle({ title: DEFAULT_ACTION_TITLE })
}

async function flashError(title) {
  await chrome.action.setBadgeText({ text: '!' })
  await chrome.action.setTitle({ title })
  setTimeout(() => {
    void chrome.action.setBadgeText({ text: '' })
    void chrome.action.setTitle({ title: DEFAULT_ACTION_TITLE })
  }, 6_000)
}

/**
 * Read the DOM as the browser rendered it (including SPA/lazy content) and
 * POST it to the local inbox. This avoids a second server-side fetch that may
 * hit a login wall or anti-bot page.
 */
async function readRenderedPage(tab, standalone) {
  if (tab?.id === undefined) throw new Error('没有可读取的标签页')
  if (!shouldUseRenderedDom(tab.url)) throw new Error('这个页面改用链接抓取')
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    args: [standalone],
    func: (privateMode) => {
      const root = privateMode ? document.documentElement.cloneNode(true) : document.documentElement
      if (privateMode) {
        root.querySelectorAll('script, input, textarea, select, [hidden], meta, iframe').forEach(node => node.remove())
      }
      return { html: root.outerHTML, title: document.title, url: location.href }
    },
  })
  const snapshot = injection?.result
  if (snapshot === undefined || typeof snapshot.html !== 'string' || snapshot.html.trim() === '') {
    throw new Error('没有读到页面内容')
  }
  return snapshot
}

async function saveRenderedPage(tab, base) {
  const snapshot = await readRenderedPage(tab, false)
  const options = {
    method: 'POST',
    redirect: 'error',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      url: snapshot.url,
      title: snapshot.title,
      html: snapshot.html,
    }),
  }
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    // saveText queues behind other store mutations (imports, repairs, local
    // image downloads), which can legitimately take longer than a ping. A
    // timeout is not proof that the inbox is down.
    options.signal = AbortSignal.timeout(30_000)
  }
  let response
  try {
    response = await fetch(buildImportHtmlUrl(base), options)
  } catch (error) {
    // AbortSignal.timeout() rejects with a TimeoutError DOMException. The
    // server may still commit the queued save, so use the URL fallback rather
    // than claiming the inbox is unreachable.
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new Error('阅读箱响应超时')
    }
    if (error?.name !== 'TypeError') throw error
    const failure = new Error('阅读箱未连接')
    failure.code = 'INBOX_UNREACHABLE'
    throw failure
  }
  if (!response.ok) throw new Error(`阅读箱返回 HTTP ${response.status}`)
  return response.json()
}

function selectedText(info, tab) {
  const escaped = info.selectionText.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  return { title: tab.title, url: info.pageUrl || tab.url, html: '<p>' + escaped + '</p>' }
}

async function clipStandalone(tab, info, base) {
  if (info.menuItemId === 'inbox-link' || !shouldUseRenderedDom(tab?.url)) {
    return flashError('请复制链接或正文，打开阅读箱后粘贴保存')
  }
  const pairing = await getPairing(base)
  if (!pairing) return chrome.runtime.openOptionsPage()
  try {
    // Check the session before reading any content. A restarted server
    // invalidates old credentials. Never fall back to a URL carrying data.
    await localRequest(pairing)
    const snapshot = info.menuItemId === 'inbox-selection'
      ? selectedText(info, tab)
      : await readRenderedPage(tab, true)
    const url = new URL(snapshot.url)
    if (!shouldUseRenderedDom(url.href) || url.origin === new URL(base).origin || url.username || url.password) {
      return flashError(UNSUPPORTED_PAGE_TITLE)
    }
    url.hash = ''
    for (const key of [...url.searchParams.keys()]) {
      if (/(token|password|signature|session|auth|secret)|^(api[-_]?key|key|code|jwt|ticket|passwd)$/i.test(key)) {
        url.searchParams.delete(key)
      }
    }
    snapshot.url = url.href
    const current = await getPairing(base)
    if (current?.instance !== pairing.instance || current.code !== pairing.code) return
    const saved = await localRequest(pairing, snapshot)
    await resetActionTitle()
    await flashBadge(saved.duplicate ? '已有' : '✓')
  } catch (error) {
    if (error instanceof PairingError) {
      if ((await getPairing(base))?.instance === pairing.instance) await chrome.storage.session.remove('pairing')
      await flashError(error.message)
      return chrome.runtime.openOptionsPage()
    }
    await flashError('未确认保存，请检查阅读箱连接或改用粘贴文本')
  }
}

async function clipCurrentTab(tab, info = {}) {
  const { baseUrl: base, standalone } = await destination()
  if (base === '') return chrome.runtime.openOptionsPage()
  if (standalone) return clipStandalone(tab, info, base)
  if (!info.menuItemId || info.menuItemId === 'inbox-page') {
    try {
      await saveRenderedPage(tab, base)
      await resetActionTitle()
      await flashBadge('✓')
      return
    } catch (error) {
      if (error?.code === 'INBOX_UNREACHABLE') {
        await flashError(UNREACHABLE_TITLE)
        return
      }
      // DSH keeps its existing link flow for restricted pages and PDFs.
    }
  }
  const target = buildClipUrl(base, {
    url: info.linkUrl || info.pageUrl || tab?.url || '',
    title: tab?.title ?? '',
    selection: info.selectionText ?? '',
  })
  if (target === '') {
    await flashError(UNSUPPORTED_PAGE_TITLE)
    return
  }
  if (!info.menuItemId) await flashBadge('↗')
  await chrome.tabs.create({ url: target })
}

chrome.action.onClicked.addListener(tab => {
  void clipCurrentTab(tab).catch(() => flashBadge('!'))
})

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'inbox-options') return chrome.runtime.openOptionsPage()
  await clipCurrentTab(tab, info)
})
