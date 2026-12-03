import { normalizeBaseUrl } from './urls.js'

const input = document.querySelector('#base-url')
const save = document.querySelector('#save')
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