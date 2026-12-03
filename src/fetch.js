import dns from 'node:dns'
import iconv from 'iconv-lite'
import { Agent, ProxyAgent, fetch as undiciFetch } from 'undici'
import { assertPublicUrl, isPrivateHostname, isPrivateIp } from './security.js'

const proxyAgents = new Map()
const validatingAgents = new Map()

function proxyDispatcher(proxyUrl) {
  if (!proxyUrl) return undefined
  let agent = proxyAgents.get(proxyUrl)
  if (agent === undefined) {
    agent = new ProxyAgent(proxyUrl)
    proxyAgents.set(proxyUrl, agent)
  }
  return agent
}

function validatingAgent(blockFakeIp) {
  const key = blockFakeIp ? 'block-fake-ip' : 'allow-fake-ip'
  let agent = validatingAgents.get(key)
  if (agent !== undefined) return agent
  agent = new Agent({
    connect: {
      // assertPublicUrl checks the hostname once, but the socket resolves it
      // again. This lookup is the enforcement point that closes the DNS
      // rebinding window: a second answer pointing at a private address is
      // rejected here, not just at URL validation time.
      lookup(hostname, options, callback) {
        dns.lookup(hostname, { all: true, verbatim: true }, (error, addresses) => {
          if (error) {
            callback(error)
            return
          }
          const allowed = addresses.filter(({ address }) => !isPrivateIp(address, { blockFakeIp }))
          if (allowed.length === 0) {
            callback(new Error(`拒绝连接：${hostname} 解析到内网地址`))
            return
          }
          if (options?.all === true) callback(null, allowed)
          else callback(null, allowed[0].address, allowed[0].family)
        })
      },
    },
  })
  validatingAgents.set(key, agent)
  return agent
}

function dispatcherFor(config, hasInjectedFetch) {
  if (hasInjectedFetch) return undefined
  if (config.allowPrivate === true) return undefined
  if (config.proxy) return proxyDispatcher(config.proxy)
  return validatingAgent(config.blockFakeIp === true)
}

const REDIRECT_STATUS = new Set([301, 302, 303, 307, 308])
const HTML_TYPES = ['text/html', 'application/xhtml+xml']
const FEED_TYPES = ['application/rss+xml', 'application/atom+xml', 'application/xml', 'text/xml']

function signalWithTimeout(signal, timeoutMs) {
  const timeout = AbortSignal.timeout(timeoutMs)
  if (signal === undefined || signal === null) return timeout
  return AbortSignal.any([signal, timeout])
}

// Mirrors the browser's default referrer policy: the full article URL for
// same-origin assets, and only the origin for third-party image CDNs.
export function refererFor(articleUrl, assetUrl) {
  if (typeof articleUrl !== 'string' || articleUrl === '') return ''
  try {
    const article = new URL(articleUrl)
    if (article.protocol !== 'http:' && article.protocol !== 'https:') return ''
    const asset = new URL(String(assetUrl))
    if (article.protocol === 'https:' && asset.protocol === 'http:') return ''
    // Never disclose a loopback/intranet article origin to a third-party host.
    if (article.origin !== asset.origin && isPrivateHostname(article.hostname)) return ''
    const origin = `${article.protocol}//${article.host}`
    if (article.origin !== asset.origin) return `${origin}/`
    const full = `${origin}${article.pathname}${article.search}`
    return full.length <= 2_048 ? full : `${origin}/`
  } catch {
    return ''
  }
}

function charsetFromContentType(contentType) {
  const match = /charset\s*=\s*["']?([^;"'\s]+)/i.exec(contentType || '')
  return match ? match[1].toLowerCase() : undefined
}

function charsetFromHtml(buffer) {
  const head = buffer.subarray(0, 4096).toString('latin1')
  const meta = /<meta[^>]+charset\s*=\s*["']?([^"'\s/>]+)/i.exec(head)
  if (meta !== null) return meta[1].toLowerCase()
  const httpEquiv = /<meta[^>]+http-equiv\s*=\s*["']?content-type["']?[^>]+content\s*=\s*["'][^"']*charset=([^"'\s;]+)/i.exec(head)
  return httpEquiv !== null ? httpEquiv[1].toLowerCase() : undefined
}

function charsetFromXml(buffer) {
  const head = buffer.subarray(0, 1024).toString('latin1')
  const declaration = /<\?xml[^>]+encoding\s*=\s*["']([^"']+)["']/i.exec(head)
  return declaration ? declaration[1].toLowerCase() : undefined
}

function decodeBody(buffer, contentType) {
  const charset = charsetFromContentType(contentType)
    || charsetFromXml(buffer)
    || charsetFromHtml(buffer)
    || 'utf-8'
  try {
    return { text: iconv.decode(buffer, charset), charset }
  } catch {
    return { text: buffer.toString('utf8'), charset: 'utf-8' }
  }
}

async function readCapped(response, maxBytes) {
  if (response.body === null) return Buffer.alloc(0)
  const reader = response.body.getReader()
  const chunks = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel().catch(() => {})
        throw new Error(`页面超过大小上限（${Math.floor(maxBytes / 1024)} KB）`)
      }
      chunks.push(Buffer.from(value))
    }
  } finally {
    reader.releaseLock?.()
  }
  return Buffer.concat(chunks, total)
}

function escapeHtml(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

/**
 * Fetch an article with a manual redirect loop, per-hop SSRF validation, a
 * byte cap, and charset detection (GBK/Big5 pages are common in the Chinese
 * web). Returns HTML plus the final URL after redirects.
 */
export async function fetchHtml(rawUrl, config, options = {}) {
  const dispatcher = dispatcherFor(config, options.fetchImpl !== undefined)
  const fetchImpl = options.fetchImpl ?? undiciFetch
  const signal = signalWithTimeout(options.signal, config.timeoutMs)
  let current = rawUrl

  for (let hop = 0; hop <= config.maxRedirects; hop += 1) {
    const url = await assertPublicUrl(current, config)
    const response = await fetchImpl(url, {
      redirect: 'manual',
      signal,
      ...(dispatcher === undefined ? {} : { dispatcher }),
      headers: {
        'user-agent': config.userAgent,
        accept: 'text/html,application/xhtml+xml,application/rss+xml,application/atom+xml,application/xml,text/xml,text/plain;q=0.9,*/*;q=0.1',
        'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
      },
    })

    if (REDIRECT_STATUS.has(response.status)) {
      const location = response.headers.get('location')
      if (location === null) throw new Error(`HTTP ${response.status} 重定向缺少 Location`)
      current = new URL(location, url).toString()
      if (hop === config.maxRedirects) throw new Error('重定向次数过多')
      continue
    }

    if (!response.ok) {
      throw new Error(`抓取失败：HTTP ${response.status} ${response.statusText}`.trim())
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase()
    const buffer = await readCapped(response, config.maxBytes)
    const finalUrl = response.url || url.toString()

    if (options.acceptPdf === true && contentType.includes('application/pdf')) {
      return {
        pdf: buffer,
        finalUrl,
        contentType,
        charset: '',
        status: response.status,
        bytes: buffer.length,
      }
    }
    if (HTML_TYPES.some(type => contentType.includes(type)) || contentType === '') {
      const decoded = decodeBody(buffer, contentType)
      return {
        html: decoded.text,
        finalUrl,
        contentType,
        charset: decoded.charset,
        status: response.status,
        bytes: buffer.length,
      }
    }
    if (FEED_TYPES.some(type => contentType.includes(type))) {
      const decoded = decodeBody(buffer, contentType)
      return {
        html: decoded.text,
        finalUrl,
        contentType,
        charset: decoded.charset,
        status: response.status,
        bytes: buffer.length,
      }
    }
    if (contentType.includes('text/plain')) {
      const decoded = decodeBody(buffer, contentType)
      return {
        html: `<!doctype html><html><head><meta charset="utf-8"></head><body><pre>${escapeHtml(decoded.text)}</pre></body></html>`,
        finalUrl,
        contentType,
        charset: decoded.charset,
        status: response.status,
        bytes: buffer.length,
      }
    }
    throw new Error(`不支持的内容类型：${contentType.split(';')[0]}；目前支持 HTML、纯文本、PDF 和 RSS/Atom`)
  }

  throw new Error('重定向次数过多')
}

/**
 * Check a saved link's HTTP status without downloading its body. HEAD is used
 * first; a few servers reject HEAD, so a ranged GET retry is attempted.
 */
export async function fetchLinkStatus(rawUrl, config, options = {}) {
  const dispatcher = dispatcherFor(config, options.fetchImpl !== undefined)
  const fetchImpl = options.fetchImpl ?? undiciFetch
  const signal = signalWithTimeout(options.signal, config.timeoutMs)
  let current = rawUrl
  for (let hop = 0; hop <= config.maxRedirects; hop += 1) {
    const url = await assertPublicUrl(current, config)
    let response = await fetchImpl(url, {
      method: 'HEAD',
      redirect: 'manual',
      signal,
      ...(dispatcher === undefined ? {} : { dispatcher }),
      headers: { 'user-agent': config.userAgent, accept: '*/*' },
    })
    if (response.status === 405 || response.status === 501) {
      response = await fetchImpl(url, {
        method: 'GET',
        redirect: 'manual',
        signal,
        ...(dispatcher === undefined ? {} : { dispatcher }),
        headers: { 'user-agent': config.userAgent, accept: '*/*', range: 'bytes=0-0' },
      })
      await response.body?.cancel?.().catch?.(() => {})
    }
    if (REDIRECT_STATUS.has(response.status)) {
      const location = response.headers.get('location')
      if (location === null) return { ok: false, status: response.status, finalUrl: url.toString(), error: 'redirect without location' }
      current = new URL(location, url).toString()
      if (hop === config.maxRedirects) return { ok: false, status: response.status, finalUrl: current, error: 'too many redirects' }
      continue
    }
    return {
      ok: response.ok,
      status: response.status,
      finalUrl: response.url || url.toString(),
      redirected: current !== rawUrl,
      error: response.ok ? '' : `HTTP ${response.status}`,
    }
  }
  return { ok: false, status: 0, finalUrl: current, error: 'too many redirects' }
}

/**
 * Fetch an image with the same SSRF, redirect, timeout and byte-cap policy as
 * article fetches. Used only when local asset archiving is enabled.
 */
export async function fetchBinary(rawUrl, config, options = {}) {
  const dispatcher = dispatcherFor(config, options.fetchImpl !== undefined)
  const fetchImpl = options.fetchImpl ?? undiciFetch
  const signal = signalWithTimeout(options.signal, config.timeoutMs)
  const maxBytes = Math.min(config.assetMaxBytes ?? config.maxBytes, config.maxBytes)
  let current = rawUrl

  for (let hop = 0; hop <= config.maxRedirects; hop += 1) {
    const url = await assertPublicUrl(current, config)
    const referer = config.imageReferer === false ? '' : refererFor(options.referer, url)
    const response = await fetchImpl(url, {
      redirect: 'manual',
      signal,
      ...(dispatcher === undefined ? {} : { dispatcher }),
      headers: {
        'user-agent': config.userAgent,
        accept: 'image/*,*/*;q=0.8',
        ...(referer === '' ? {} : { referer }),
      },
    })

    if (REDIRECT_STATUS.has(response.status)) {
      const location = response.headers.get('location')
      if (location === null) throw new Error(`HTTP ${response.status} 重定向缺少 Location`)
      current = new URL(location, url).toString()
      if (hop === config.maxRedirects) throw new Error('重定向次数过多')
      continue
    }
    if (!response.ok) {
      throw new Error(`图片抓取失败：HTTP ${response.status} ${response.statusText}`.trim())
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase()
    if (!contentType.startsWith('image/')) {
      throw new Error(`不是图片内容：${contentType.split(';')[0] || 'unknown'}`)
    }
    const buffer = await readCapped(response, maxBytes)
    return {
      buffer,
      contentType,
      finalUrl: response.url || url.toString(),
      status: response.status,
      bytes: buffer.length,
    }
  }

  throw new Error('重定向次数过多')
}
