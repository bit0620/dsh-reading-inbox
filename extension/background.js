import { buildClipUrl, buildImportHtmlUrl, normalizeBaseUrl, shouldUseRenderedDom } from './urls.js'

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

async function inboxBaseUrl() {
  const stored = await chrome.storage.local.get('baseUrl')
  return normalizeBaseUrl(stored.baseUrl)
}

async function flashBadge(text) {
  await chrome.action.setBadgeText({ text })
  setTimeout(() => { void chrome.action.setBadgeText({ text: '' }) }, 3_000)
}

/**
 * Read the DOM as the browser rendered it (including SPA/lazy content) and
 * POST it to the local inbox. This avoids a second server-side fetch that may
 * hit a login wall or anti-bot page.
 */
async function saveRenderedPage(tab) {
  if (tab?.id === undefined) throw new Error('没有可读取的标签页')
  if (!shouldUseRenderedDom(tab.url)) throw new Error('这个页面改用链接抓取')
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => ({
      html: document.documentElement.outerHTML,
      title: document.title,
      url: location.href,
    }),
  })
  const snapshot = injection?.result
  if (snapshot === undefined || typeof snapshot.html !== 'string' || snapshot.html.trim() === '') {
    throw new Error('没有读到页面内容')
  }
  const base = await inboxBaseUrl()
  if (base === '') throw new Error('还没有设置阅读箱地址')
  const response = await fetch(buildImportHtmlUrl(base), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      url: snapshot.url,
      title: snapshot.title,
      html: snapshot.html,
    }),
  })
  if (!response.ok) throw new Error(`阅读箱返回 HTTP ${response.status}`)
  return response.json()
}

/**
 * Toolbar action and its keyboard shortcut: save the current tab immediately.
 * Restricted pages (chrome://, the PDF viewer, …) fall back to the URL flow,
 * which opens the inbox UI with the URL prefilled. Settings stay reachable from
 * the action context menu and the first-run path when no base URL is stored.
 */
async function clipCurrentTab(tab) {
  const base = await inboxBaseUrl()
  if (base === '') {
    chrome.runtime.openOptionsPage()
    return
  }
  try {
    await saveRenderedPage(tab)
    await flashBadge('✓')
  } catch {
    const target = buildClipUrl(base, {
      url: tab?.url ?? '',
      title: tab?.title ?? '',
    })
    if (target === '') {
      await flashBadge('!')
      return
    }
    await flashBadge('↗')
    await chrome.tabs.create({ url: target })
  }
}

chrome.action.onClicked.addListener(tab => {
  void clipCurrentTab(tab).catch(() => flashBadge('!'))
})

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'inbox-options') {
    chrome.runtime.openOptionsPage()
    return
  }
  const base = await inboxBaseUrl()
  if (base === '') {
    chrome.runtime.openOptionsPage()
    return
  }
  if (info.menuItemId === 'inbox-page') {
    try {
      await saveRenderedPage(tab)
      await flashBadge('✓')
      return
    } catch {
      // Restricted pages (chrome://, PDF viewer, …) fall back to the URL flow.
    }
  }
  const selection = info.selectionText ?? ''
  const url = info.linkUrl || info.pageUrl || tab?.url || ''
  const target = buildClipUrl(base, {
    url,
    title: tab?.title ?? '',
    selection,
  })
  if (target === '') return
  await chrome.tabs.create({ url: target })
})