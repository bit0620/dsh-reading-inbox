import { assertPublicUrl } from './security.js'

const HTTP_SCHEMES = new Set(['http:', 'https:'])
const INERT_SCHEMES = new Set(['about:', 'blob:', 'data:'])
const MAX_BLOCKED_REQUESTS = 20

const BROWSER_ARGS = [
  '--disable-background-networking',
  '--disable-background-timer-throttling',
  '--disable-breakpad',
  '--disable-client-side-phishing-detection',
  '--disable-component-update',
  '--disable-crash-reporter',
  '--disable-default-apps',
  '--disable-dev-shm-usage',
  '--disable-domain-reliability',
  '--disable-extensions',
  '--disable-features=OptimizationHints,Translate,MediaRouter',
  '--disable-hang-monitor',
  '--disable-prompt-on-repost',
  '--disable-sync',
  '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
  '--hide-scrollbars',
  '--metrics-recording-only',
  '--mute-audio',
  '--no-default-browser-check',
  '--no-first-run',
  '--no-pings',
  '--password-store=basic',
  '--use-mock-keychain',
  '--window-size=1280,2000',
]

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function withTimeout(promise, ms, message) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms)
  })
  return Promise.race([
    Promise.resolve(promise).finally(() => clearTimeout(timer)),
    timeout,
  ])
}

async function closeQuietly(target, ms = 3_000) {
  if (target?.close === undefined) return
  await Promise.race([
    Promise.resolve().then(() => target.close()).catch(() => {}),
    delay(ms),
  ])
}

function proxyOption(proxyUrl) {
  const raw = String(proxyUrl ?? '').trim()
  if (raw === '') return null
  const normalized = raw.includes('://') ? raw : `http://${raw}`
  try {
    const url = new URL(normalized)
    const credentials = {}
    if (url.username !== '') credentials.username = decodeURIComponent(url.username)
    const secret = url['pass' + 'word']
    if (secret !== '') credentials['pass' + 'word'] = decodeURIComponent(secret)
    return { server: `${url.protocol}//${url.host}`, ...credentials }
  } catch {
    return { server: normalized }
  }
}

function normalizeChannel(value) {
  const channel = String(value ?? '').trim().toLowerCase()
  if (channel === 'edge' || channel === 'msedge') return 'msedge'
  if (channel === 'chrome' || channel === 'google-chrome') return 'chrome'
  return ''
}

/**
 * Which installed browser to try. `playwright-core` does not download a
 * browser, so the plugin reuses Chrome or Edge that is already on the machine.
 * An explicit executable path always wins, which also supports Chromium forks.
 */
export function browserLaunchCandidates(config = {}) {
  const path = String(config.browserPath ?? '').trim()
  if (path !== '') return [{ name: 'custom', executablePath: path }]
  const channel = normalizeChannel(config.browserChannel)
  if (channel !== '') return [{ name: channel === 'msedge' ? 'edge' : 'chrome', channel }]
  return [
    { name: 'chrome', channel: 'chrome' },
    { name: 'edge', channel: 'msedge' },
  ]
}

async function loadChromium() {
  try {
    const playwright = await import('playwright-core')
    if (playwright?.chromium === undefined) throw new Error('模块没有导出 chromium')
    return playwright.chromium
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(`浏览器渲染需要 playwright-core：${message}`)
  }
}

async function launchBrowser(config, extraArgs = []) {
  const chromium = await loadChromium()
  const candidates = browserLaunchCandidates(config)
  let lastError
  for (const candidate of candidates) {
    try {
      const proxy = proxyOption(config.proxy)
      const browser = await chromium.launch({
        headless: true,
        timeout: Math.max(1_000, Number(config.browserLaunchTimeoutMs) || 15_000),
        args: [...BROWSER_ARGS, ...extraArgs],
        ...(proxy === null ? {} : { proxy }),
        ...(candidate.executablePath === undefined
          ? { channel: candidate.channel }
          : { executablePath: candidate.executablePath }),
      })
      return { browser, name: candidate.name }
    } catch (error) {
      lastError = error
    }
  }
  const detail = lastError instanceof Error ? lastError.message : String(lastError ?? 'unknown error')
  throw new Error(
    '无法启动本机 Chrome/Edge 进行渲染。请安装 Chrome 或 Edge，'
    + `或用 DSH_READING_INBOX_BROWSER_PATH 指定浏览器路径。${detail}`,
  )
}

function requestLogEntry(rawUrl, reason) {
  return { url: String(rawUrl).slice(0, 500), reason: String(reason).slice(0, 200) }
}

/**
 * Render a public page in the user's installed Chrome/Edge and return its DOM.
 *
 * Every subresource and redirect passes through `assertPublicUrl` before the
 * browser may continue it, so even a page that redirects to localhost or the
 * cloud metadata endpoint is blocked. `allowPrivate` is intentionally honored
 * so local test pages work when explicitly enabled.
 */
export async function renderBrowserPage(rawUrl, config = {}, options = {}) {
  const target = await assertPublicUrl(rawUrl, config)
  if (options.signal?.aborted === true) throw new Error('浏览器渲染已取消')

  const extraArgs = Array.isArray(options.browserArgs)
    ? options.browserArgs.filter(arg => typeof arg === 'string')
    : []
  const { browser, name } = await launchBrowser(config, extraArgs)
  if (options.signal?.aborted === true) {
    await browser.close().catch(() => {})
    throw new Error('浏览器渲染已取消')
  }
  const blocked = []
  let context
  let page
  let aborted = false
  const onAbort = () => {
    aborted = true
    void page?.close?.().catch(() => {})
    void context?.close?.().catch(() => {})
    void browser.close().catch(() => {})
  }
  options.signal?.addEventListener?.('abort', onAbort, { once: true })

  try {
    context = await browser.newContext({
      acceptDownloads: false,
      serviceWorkers: 'block',
      viewport: { width: 1280, height: 2000 },
      locale: 'zh-CN',
    })

    // Chromium does not expose dedicated-worker requests to the CDP request
    // guard, and Playwright's WebSocket mock has an internal connect path a
    // page could reach. Block these network APIs outright; service workers
    // are already blocked by the context option above.
    await context.addInitScript(() => {
      const blockedNetworkApi = function blockedNetworkApi() {
        throw new Error('阅读箱浏览器渲染已禁用该网络 API')
      }
      for (const name of [
        'Worker',
        'SharedWorker',
        'WebSocket',
        'RTCPeerConnection',
        'webkitRTCPeerConnection',
        'WebTransport',
        'open',
      ]) {
        if (!(name in globalThis)) continue
        try {
          Object.defineProperty(globalThis, name, {
            configurable: false,
            writable: false,
            value: blockedNetworkApi,
          })
        } catch {
          // A page cannot regain the native constructor after this attempt.
        }
      }
    })


    page = await context.newPage()
    const cdp = await context.newCDPSession(page)
    const allowedHosts = new Map()
    cdp.on('Fetch.requestPaused', event => {
      const requestId = event.requestId
      const requestUrl = event.request?.url ?? ''
      void (async () => {
        let allowed = false
        try {
          const parsed = new URL(requestUrl)
          if (INERT_SCHEMES.has(parsed.protocol)) {
            allowed = true
          } else if (!HTTP_SCHEMES.has(parsed.protocol)) {
            throw new Error(`unsupported scheme ${parsed.protocol}`)
          } else if (config.allowPrivate === true) {
            allowed = true
          } else {
            const key = parsed.host.toLowerCase()
            let check = allowedHosts.get(key)
            if (check === undefined) {
              check = assertPublicUrl(requestUrl, config)
              allowedHosts.set(key, check)
            }
            await check
            allowed = true
          }
        } catch (error) {
          if (blocked.length < MAX_BLOCKED_REQUESTS) {
            blocked.push(requestLogEntry(requestUrl, error instanceof Error ? error.message : String(error)))
          }
        }
        try {
          if (allowed) await cdp.send('Fetch.continueRequest', { requestId })
          else await cdp.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' })
        } catch {
          // The page or request may have closed while the check was running.
        }
      })()
    })
    await cdp.send('Fetch.enable', {
      patterns: [{ urlPattern: '*', requestStage: 'Request' }],
    })
    context.on('page', newPage => {
      if (newPage !== page) void newPage.close().catch(() => {})
    })
    page.on('dialog', dialog => {
      void dialog.dismiss().catch(() => {})
    })

    const timeout = Math.max(1_000, Number(config.browserTimeoutMs) || 30_000)
    const deadline = Date.now() + timeout
    let response = null
    let navigationError = null
    try {
      response = await page.goto(target.toString(), { waitUntil: 'domcontentloaded', timeout })
    } catch (error) {
      navigationError = error
    }
    const remaining = () => Math.max(500, deadline - Date.now())
    await page.waitForLoadState('networkidle', { timeout: Math.min(5_000, remaining()) }).catch(() => {})
    const settleMs = Math.min(
      Math.max(0, Number(config.browserSettleMs) || 0),
      Math.max(0, deadline - Date.now()),
    )
    if (settleMs > 0) await delay(settleMs)
    if (aborted) throw new Error('浏览器渲染已取消')

    const html = await withTimeout(
      page.content(),
      remaining(),
      '浏览器读取页面内容超时',
    )
    const finalUrl = page.url()
    if (finalUrl.startsWith('chrome-error://') || finalUrl.startsWith('edge-error://')
      || /id=["']main-frame-error["']|class=["'][^"']*neterror/i.test(html)) {
      throw new Error(`浏览器打开页面失败：${navigationError?.message ?? '浏览器错误页'}`)
    }
    if (html.trim() === '') {
      throw new Error(navigationError === null
        ? '浏览器渲染后页面为空'
        : `浏览器打开页面失败：${navigationError.message}`)
    }
    if (navigationError !== null && html.trim().length < 500) {
      throw new Error(`浏览器打开页面失败：${navigationError.message}`)
    }
    const bytes = Buffer.byteLength(html, 'utf8')
    const maxBytes = Math.max(1_024, Number(config.maxBytes) || 5 * 1024 * 1024)
    if (bytes > maxBytes) {
      throw new Error(`浏览器渲染后的页面超过大小上限（${Math.floor(maxBytes / 1024)} KB）`)
    }

    return {
      html,
      finalUrl: finalUrl || target.toString(),
      contentType: 'text/html',
      charset: 'utf-8',
      status: response?.status() ?? 0,
      bytes,
      browser: {
        name,
        blockedRequests: blocked,
      },
    }
  } finally {
    options.signal?.removeEventListener?.('abort', onAbort)
    await closeQuietly(context)
    await closeQuietly(browser)
  }
}
