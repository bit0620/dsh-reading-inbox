import { normalizeBaseUrl } from './urls.js'
import { DEFAULT_LOCAL, destination, localAddress, localRequest, getPairing, PairingError } from './connection.js'

const input = document.querySelector('#base-url')
const mode = document.querySelector('#mode')
const code = document.querySelector('#extension-code')
const save = document.querySelector('#save')
const test = document.querySelector('#test')
const open = document.querySelector('#open')
const disconnect = document.querySelector('#disconnect')
const status = document.querySelector('#status')

function showStatus(text, error = false) {
  status.textContent = text
  status.style.color = error ? '#dc2626' : ''
}

function updateMode() {
  const standalone = mode.value === 'standalone'
  document.querySelector('#pairing').hidden = !standalone
  disconnect.hidden = !standalone
  save.textContent = standalone ? '配对并保存' : '保存'
  input.placeholder = standalone ? DEFAULT_LOCAL : 'http://127.0.0.1:4191/dsh-reading-inbox/'
  code.value = ''
  showStatus('')
}

mode.addEventListener('change', () => {
  input.value = mode.value === 'standalone' ? DEFAULT_LOCAL : ''
  updateMode()
})
input.addEventListener('input', () => { code.value = ''; showStatus('') })

async function load() {
  const { baseUrl, standalone } = await destination()
  mode.value = standalone ? 'standalone' : 'dsh'
  input.value = baseUrl || DEFAULT_LOCAL
  updateMode()
  if (standalone && baseUrl && !await getPairing(baseUrl)) showStatus('本次浏览器会话需要重新配对')
}

async function connect(persist) {
  const standalone = mode.value === 'standalone'
  const baseUrl = standalone ? localAddress(input.value) : normalizeBaseUrl(input.value)
  if (!baseUrl) {
    showStatus(standalone ? '请复制终端的 http://127.0.0.1 地址，不要附带配对码' : '请填写 127.0.0.1 或 localhost 的阅读箱地址', true)
    return
  }
  input.value = baseUrl
  for (const item of [save, test, mode, input, code, disconnect]) item.disabled = true
  try {
    showStatus('正在连接…')
    if (standalone) {
      const entered = code.value.trim()
      const pairing = entered ? { baseUrl, code: entered } : await getPairing(baseUrl)
      if (!pairing) throw new PairingError()
      const { instance } = await localRequest(pairing)
      if (persist) {
        await chrome.storage.session.set({ pairing: { ...pairing, instance } })
        code.value = ''
      }
    } else if (!persist) {
      const response = await fetch(baseUrl + 'api/health', {
        cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5_000),
      })
      if (!response.ok || (await response.json())?.name !== 'dsh-reading-inbox') throw new Error()
    } else {
      await chrome.storage.session?.remove('pairing')
    }
    if (persist) await chrome.storage.local.set({ baseUrl, standalone })
    showStatus(persist ? (standalone ? '已配对，可剪藏当前网页' : '已保存') : '连接成功')
  } catch (error) {
    showStatus(error instanceof PairingError ? error.message : '连接失败，请检查服务是否运行、地址和端口是否一致', true)
  } finally {
    for (const item of [save, test, mode, input, code, disconnect]) item.disabled = false
  }
}

disconnect.addEventListener('click', async () => {
  await chrome.storage.session.remove('pairing')
  code.value = ''
  showStatus('已断开，扩展码已从本次会话移除')
})

save.addEventListener('click', () => connect(true))
test.addEventListener('click', () => connect(false))
open.addEventListener('click', () => {
  const url = mode.value === 'standalone' ? localAddress(input.value) : normalizeBaseUrl(input.value)
  if (!url) return showStatus('请先填写有效地址', true)
  chrome.tabs.create({ url })
})

void load()
