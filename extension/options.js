import { normalizeBaseUrl } from './urls.js'

const input = document.querySelector('#base-url')
const save = document.querySelector('#save')
const test = document.querySelector('#test')
const open = document.querySelector('#open')
const status = document.querySelector('#status')

function showStatus(text, error = false) {
  status.textContent = text
  status.style.color = error ? '#dc2626' : ''
}

async function load() {
  const stored = await chrome.storage.local.get('baseUrl')
  const normalized = normalizeBaseUrl(stored.baseUrl)
  if (normalized !== '') input.value = normalized
}

save.addEventListener('click', async () => {
  const normalized = normalizeBaseUrl(input.value)
  if (normalized === '') {
    showStatus('请填写 127.0.0.1 或 localhost 的阅读箱地址', true)
    return
  }
  input.value = normalized
  await chrome.storage.local.set({ baseUrl: normalized })
  showStatus('已保存')
})

test.addEventListener('click', async () => {
  const normalized = normalizeBaseUrl(input.value)
  if (normalized === '') {
    showStatus('请先填写有效地址', true)
    return
  }
  input.value = normalized
  showStatus('正在连接…')
  try {
    const response = await fetch(new URL('api/health', normalized), { cache: 'no-store' })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()
    if (data?.name !== 'dsh-reading-inbox') throw new Error('返回的不是阅读箱服务')
    showStatus('连接成功')
  } catch (error) {
    showStatus(`连接失败：${error instanceof Error ? error.message : String(error)}`, true)
  }
})

open.addEventListener('click', async () => {
  const normalized = normalizeBaseUrl(input.value)
  if (normalized === '') {
    showStatus('请先填写有效地址', true)
    return
  }
  await chrome.storage.local.set({ baseUrl: normalized })
  chrome.tabs.create({ url: normalized })
})

void load()