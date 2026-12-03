import { buildClipUrl, normalizeBaseUrl } from './urls.js'

function createMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'inbox-page',
      title: '保存到阅读箱',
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
  })
}

chrome.runtime.onInstalled.addListener(createMenus)
chrome.runtime.onStartup.addListener(createMenus)
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage())

async function inboxBaseUrl() {
  const stored = await chrome.storage.local.get('baseUrl')
  return normalizeBaseUrl(stored.baseUrl)
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const base = await inboxBaseUrl()
  if (base === '') {
    chrome.runtime.openOptionsPage()
    return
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