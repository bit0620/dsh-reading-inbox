// Only the standalone HTTP server loads this module. The DSH iframe keeps
// its host's authentication and does not receive standalone credentials.
const key = 'reading-inbox.web'
const dialog = document.createElement('dialog')
dialog.className = 'local-login'
dialog.innerHTML = `
  <form autocomplete="off">
    <h1>连接本机阅读箱</h1>
    <p>在启动阅读箱的终端复制 <strong>Web code</strong> 后面的内容。每次启动都会换码。</p>
    <label for="local-code">网页连接码</label>
    <input id="local-code" type="password" autocomplete="off" required autofocus spellcheck="false">
    <button class="button primary" type="submit">打开阅读箱</button>
    <p role="status" aria-live="polite"></p>
    <small>扩展请在扩展设置中单独填写 Extension code。请勿分享连接码。</small>
  </form>`
const form = dialog.querySelector('form')
const input = form.querySelector('input')
const status = form.querySelector('[role=status]')
const button = form.querySelector('button')
document.body.append(dialog)
dialog.addEventListener('cancel', event => event.preventDefault())
let code = ''
let loaded = false

function lock(message) {
  code = ''
  try { sessionStorage.removeItem(key) } catch { /* session storage is optional */ }
  status.textContent = message
  if (!dialog.open) dialog.showModal()
  input.focus()
}

async function localFetch(path, options = {}) {
  const target = new URL(path, location.href)
  if (target.origin !== location.origin || !/^\/dsh-reading-inbox\/(api|asset)\//.test(target.pathname)) {
    throw new Error('仅允许访问当前阅读箱')
  }
  const headers = new Headers(options.headers)
  headers.set('Authorization', 'Bearer ' + code)
  const response = await fetch(target, { ...options, headers, credentials: 'omit', redirect: 'error', cache: 'no-store' })
  if (response.status === 401) lock('连接码已失效，请从当前终端重新复制 Web code。')
  return response
}

async function connect(value) {
  code = value.trim()
  input.value = ''
  button.disabled = true
  try {
    const response = await localFetch('./api/health')
    if (response.status === 401) return
    if (!response.ok || (await response.json()).extension) return lock('请使用网页专用的 Web code。')
    try { sessionStorage.setItem(key, code) } catch { /* keep in memory */ }
    if (loaded) return location.reload()
    window.readingInboxLocal = Object.freeze({ fetch: localFetch })
    await import('./app.js')
    const lockPage = document.createElement('button')
    lockPage.id = 'local-lock'
    lockPage.type = 'button'
    lockPage.className = 'button'
    lockPage.textContent = '锁定本页'
    lockPage.addEventListener('click', () => {
      if (!window.confirm('锁定本页会清除本页连接码和未保存的草稿。确认已经保存？')) return
      lock('')
      location.replace(location.pathname)
    })
    document.querySelector('.topbar').append(lockPage)
    loaded = true
    dialog.close()
  } catch {
    lock('连接失败，请确认终端仍在运行，并使用该终端显示的地址。')
  } finally {
    button.disabled = false
  }
}
form.addEventListener('submit', event => {
  event.preventDefault()
  void connect(input.value)
})
let saved
try { saved = sessionStorage.getItem(key) } catch { /* ask for a fresh code */ }
document.body.hidden = false
dialog.showModal()
if (saved) void connect(saved)
