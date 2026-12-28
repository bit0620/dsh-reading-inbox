import { randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadConfig } from './config.js'
import { PREFIX, createRoutes } from './routes.js'
import { ReadingInbox } from './store.js'
import { lockLibrary } from './local-lock.js'

const host = '127.0.0.1'
const webDir = fileURLToPath(new URL('../web/', import.meta.url))
const publicFiles = new Set(['/favicon.svg', '/style.css', '/app.js', '/tts.js'])
const policy = [
  "default-src 'none'", "img-src 'self' data: blob:", "style-src 'self' 'unsafe-inline'",
  "script-src 'self'", "connect-src 'self'", "frame-ancestors 'none'", "base-uri 'none'",
  "form-action 'none'", "object-src 'none'",
].join('; ')

export function authorityForPort(port) {
  return port === 80 ? host : host + ':' + port
}

function reject(res, status) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify({ ok: false, error: status === 401 ? '请使用当前终端的连接码' : '请求被拒绝' }))
}

function matches(header, code) {
  const expected = Buffer.from('Bearer ' + code)
  const actual = Buffer.from(header || '')
  return actual.length === expected.length && timingSafeEqual(expected, actual)
}

// The static shell contains no library state. Only explicit bearer headers can
// reach the shared routes. Cookies would be sent to unrelated loopback ports.
function localHandler({ web, extension, webCode, extensionCode, html, login }) {
  return (req, res) => {
    const authority = authorityForPort(req.socket.localPort)
    const { origin, authorization, 'sec-fetch-site': site } = req.headers
    const raw = req.url
    res.setHeader('cache-control', 'no-store')
    res.setHeader('referrer-policy', 'no-referrer')
    res.setHeader('x-content-type-options', 'nosniff')
    res.setHeader('x-frame-options', 'DENY')
    res.setHeader('cross-origin-opener-policy', 'same-origin')
    res.setHeader('cross-origin-resource-policy', 'same-origin')
    if (req.socket.remoteAddress !== host || req.headers.host !== authority ||
        ['host', 'origin', 'authorization'].some(name => req.headersDistinct[name]?.length > 1) ||
        !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return reject(res, 403)
    const path = raw.split('?')[0]
    const get = req.method === 'GET'
    const rest = path.slice(PREFIX.length)
    if (get && (path === '/' || path === PREFIX)) {
      res.writeHead(302, { location: PREFIX + '/' })
      return res.end()
    }
    if (!path.startsWith(PREFIX + '/')) return reject(res, 404)

    const extensionOrigin = /^chrome-extension:\/\/[a-p]{32}$/.test(origin)
    if (matches(authorization, extensionCode)) {
      const ping = get && raw === PREFIX + '/api/health'
      const save = req.method === 'POST' && raw === PREFIX + '/api/import-html'
      if (!(ping || save) || !(extensionOrigin || (ping && origin === undefined))) return reject(res, 403)
      return extension.handler(req, res)
    }
    if (extensionOrigin && !authorization) return reject(res, 401)
    if (origin !== undefined && origin !== 'http://' + authority) return reject(res, 403)
    if (get && (rest === '/' || rest === '/index.html' || rest === '/local.js')) {
      const script = rest === '/local.js'
      res.writeHead(200, { 'content-security-policy': policy,
        'content-type': (script ? 'text/javascript' : 'text/html') + '; charset=utf-8' })
      return res.end(script ? login : html)
    }
    if (site !== undefined && site !== 'same-origin' && site !== 'none') return reject(res, 403)
    if (get && publicFiles.has(rest)) return web.handler(req, res)
    if (!matches(authorization, webCode)) return reject(res, 401)
    if (!get && origin === undefined) return reject(res, 403)
    return web.handler(req, res)
  }
}

export async function startLocal({ dataDir = join(homedir(), '.reading-inbox'), port = 4173 } = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('端口范围为 0–65535')
  if (!dataDir.trim()) throw new Error('请指定独立的阅读箱目录')
  // Never inherit a DSH profile, LLM settings, private-network exceptions,
  // automatic background jobs or proxy variables from the parent shell.
  const config = loadConfig({ DSH_READING_INBOX_DIR: resolve(dataDir), DSH_READING_INBOX_BLOCK_FAKE_IP: '1' })
  const inbox = new ReadingInbox(config)
  const [web] = createRoutes({ inbox, webDir })
  const [extension] = createRoutes({ inbox, webDir, extensionInstance: randomBytes(16).toString('base64url') })
  const webCode = randomBytes(32).toString('base64url')
  const extensionCode = randomBytes(32).toString('base64url')
  const template = await readFile(join(webDir, 'index.html'), 'utf8')
  const html = template.replace('<body>', '<body hidden>').replace('src="./app.js"', 'src="./local.js"')
  if (!html.includes('src="./local.js"')) throw new Error('独立版登录组件缺失，请检查安装包')
  const login = await readFile(join(webDir, 'local.js'))
  const handle = localHandler({ web, extension, webCode, extensionCode, html, login })
  let ready = false
  const server = createServer({ requestTimeout: 60_000, headersTimeout: 10_000 }, async (req, res) => {
    if (!ready) return reject(res, 503)
    try {
      await handle(req, res)
    } catch {
      if (!res.headersSent) reject(res, 500)
      else res.destroy()
    }
  })
  await new Promise((accept, fail) => {
    server.once('error', fail)
    server.listen(port, host, accept)
  })
  let unlock
  try {
    await mkdir(config.dir, { recursive: true, mode: 0o700 })
    unlock = await lockLibrary(config.dir)
    await inbox.ready()
    ready = true
  } catch (error) {
    server.close()
    await unlock?.()
    throw error
  }
  let shuttingDown
  async function stop() {
    ready = false
    await new Promise(resolve => server.close(resolve))
    try {
      await inbox.finishWrites()
    } finally {
      await unlock()
    }
  }
  return {
    url: 'http://' + authorityForPort(server.address().port) + PREFIX + '/',
    webCode, extensionCode, dir: config.dir,
    close: () => shuttingDown ??= stop(),
  }
}
