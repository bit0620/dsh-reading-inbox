import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

export const PREFIX = '/dsh-reading-inbox'
const API_PREFIX = `${PREFIX}/api`

const STATIC_FILES = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/tts.js', ['tts.js', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/favicon.svg', ['favicon.svg', 'image/svg+xml']],
])

const CSP = [
  "default-src 'self'",
  "img-src 'self' https: data:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'self'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ')

function isLoopbackRequest(req, options = {}) {
  const address = req.socket?.remoteAddress
  if (address !== '127.0.0.1' && address !== '::1' && address !== '::ffff:127.0.0.1') return false
  const host = req.headers?.host
  if (typeof host !== 'string') return false
  let parsedHost
  try {
    parsedHost = new URL(`http://${host}`)
  } catch {
    return false
  }
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(parsedHost.hostname)) return false
  if (req.headers['sec-fetch-site'] === 'cross-site' && options.allowExtension !== true) return false
  const origin = req.headers.origin
  if (origin === undefined) return true
  try {
    const originUrl = new URL(origin)
    if (originUrl.host === parsedHost.host) return true
    // The optional unpacked extension needs to POST rendered HTML directly.
    // Keep this exception scoped to that one endpoint in the caller.
    return options.allowExtension === true && originUrl.protocol === 'chrome-extension:'
  } catch {
    return false
  }
}

function commonHeaders(contentType) {
  return {
    'content-type': contentType,
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
    'content-security-policy': CSP,
  }
}

function writeJson(res, status, body) {
  res.writeHead(status, commonHeaders('application/json; charset=utf-8'))
  res.end(JSON.stringify(body))
}

function writeError(res, status, message) {
  writeJson(res, status, { ok: false, error: message })
}

async function readJsonBody(req, maxBytes = 64 * 1024) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > maxBytes) throw new Error('请求体过大')
    chunks.push(chunk)
  }
  if (chunks.length === 0) return {}
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    return parsed !== null && typeof parsed === 'object' ? parsed : {}
  } catch {
    throw new Error('请求体不是合法 JSON')
  }
}

async function readBufferBody(req, maxBytes = 200 * 1024 * 1024) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > maxBytes) throw new Error('请求体过大')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

function decodeSegment(value) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

async function serveStatic(res, webDir, rest) {
  const file = STATIC_FILES.get(rest)
  if (file === undefined) {
    writeError(res, 404, 'not found')
    return
  }
  const [name, contentType] = file
  try {
    const body = await readFile(join(webDir, name))
    res.writeHead(200, commonHeaders(contentType))
    res.end(body)
  } catch (error) {
    writeError(res, 500, `读取界面文件失败：${error instanceof Error ? error.message : String(error)}`)
  }
}

async function handleApi(req, res, url, inbox, extensionInstance) {
  const rest = url.pathname.slice(API_PREFIX.length)
  const segments = rest.split('/').filter(Boolean)
  const method = req.method ?? 'GET'

  if (segments.length === 0) {
    writeError(res, 404, 'not found')
    return
  }

  if (segments[0] === 'health' && segments.length === 1) {
    if (method !== 'GET') return writeError(res, 405, 'method not allowed')
    if (extensionInstance) return writeJson(res, 200, { ok: true, name: 'dsh-reading-inbox', extension: true, instance: extensionInstance })
    return writeJson(res, 200, {
      ok: true,
      name: 'dsh-reading-inbox',
      dir: inbox.dir,
      ai: inbox.aiEnabled === true,
      warnings: inbox.warnings,
    })
  }

  if (segments[0] === 'links' && segments.length === 2 && segments[1] === 'check') {
    if (method !== 'POST') return writeError(res, 405, 'method not allowed')
    const body = await readJsonBody(req)
    return writeJson(res, 200, { ok: true, ...await inbox.checkLinks({ ids: body.ids, limit: body.limit }) })
  }

  if (segments[0] === 'rules' && segments.length === 1) {
    if (method === 'GET') {
      const rules = await inbox.listRules()
      return writeJson(res, 200, { ok: true, rules, total: rules.length })
    }
    if (method === 'POST') {
      const body = await readJsonBody(req)
      return writeJson(res, 200, { ok: true, rule: await inbox.createRule(body) })
    }
    return writeError(res, 405, 'method not allowed')
  }

  if (segments[0] === 'rules' && segments.length === 2 && segments[1] === 'preview') {
    if (method !== 'GET') return writeError(res, 405, 'method not allowed')
    return writeJson(res, 200, { ok: true, ...await inbox.previewRules() })
  }

  if (segments[0] === 'rules' && segments.length === 2 && segments[1] === 'apply') {
    if (method !== 'POST') return writeError(res, 405, 'method not allowed')
    const body = await readJsonBody(req)
    return writeJson(res, 200, { ok: true, ...await inbox.applyRulesToExisting({ dryRun: body.dryRun === true }) })
  }

  if (segments[0] === 'rules' && segments.length === 2) {
    const id = decodeSegment(segments[1])
    if (method === 'PATCH') {
      return writeJson(res, 200, { ok: true, rule: await inbox.updateRule(id, await readJsonBody(req)) })
    }
    if (method === 'DELETE') {
      return writeJson(res, 200, { ok: true, ...await inbox.deleteRule(id) })
    }
    return writeError(res, 405, 'method not allowed')
  }

  if (segments[0] === 'import-html' && segments.length === 1) {
    if (method !== 'POST') return writeError(res, 405, 'method not allowed')
    const body = await readJsonBody(req, 8 * 1024 * 1024)
    const url = typeof body.url === 'string' ? body.url.trim() : ''
    const html = typeof body.html === 'string' ? body.html.trim() : ''
    if (url === '' || html === '') return writeError(res, 400, 'url 和 html 不能为空')
    if (!/^https?:\/\//i.test(url)) return writeError(res, 400, 'url 必须是 http/https 地址')
    const clip = await inbox.saveText({
      url,
      title: typeof body.title === 'string' ? body.title : '',
      html,
    })
    if (extensionInstance) return writeJson(res, 200, { ok: true, duplicate: clip.duplicate === true })
    return writeJson(res, 200, { ok: true, clip })
  }

  if (segments[0] === 'stats' && segments.length === 1) {
    if (method !== 'GET') return writeError(res, 405, 'method not allowed')
    const stats = await inbox.stats()
    // Other internal readers (listTags, reading_stats) also call stats(); only
    // the HTTP stats response may consume the one-time startup warnings.
    return writeJson(res, 200, { ok: true, ...stats, warnings: inbox.takeWarnings() })
  }

  if (segments[0] === 'review' && segments.length === 1) {
    if (method !== 'GET') return writeError(res, 405, 'method not allowed')
    const result = await inbox.dailyReview({
      limit: url.searchParams.get('limit') ?? undefined,
      seed: url.searchParams.get('seed') ?? undefined,
      date: url.searchParams.get('date') ?? undefined,
    })
    return writeJson(res, 200, { ok: true, ...result })
  }

  if (segments[0] === 'highlights' && segments.length === 1) {
    if (method !== 'GET') return writeError(res, 405, 'method not allowed')
    const highlights = await inbox.listHighlights({
      color: url.searchParams.get('color') ?? '',
      q: url.searchParams.get('q') ?? '',
    })
    return writeJson(res, 200, { ok: true, highlights, total: highlights.length })
  }

  if (segments[0] === 'highlights' && segments.length === 2 && segments[1] === 'review') {
    if (method !== 'GET') return writeError(res, 405, 'method not allowed')
    const result = await inbox.reviewHighlights({
      limit: url.searchParams.get('limit') ?? undefined,
      seed: url.searchParams.get('seed') ?? undefined,
      date: url.searchParams.get('date') ?? undefined,
    })
    return writeJson(res, 200, { ok: true, ...result })
  }

  if (segments[0] === 'highlights' && segments.length === 4 && segments[3] === 'review' && method === 'POST') {
    const annotation = await inbox.markHighlightReviewed(
      decodeSegment(segments[1]),
      decodeSegment(segments[2]),
      await readJsonBody(req),
    )
    return writeJson(res, 200, { ok: true, annotation })
  }

  if (segments[0] === 'audit' && segments.length === 1) {
    if (method !== 'GET') return writeError(res, 405, 'method not allowed')
    return writeJson(res, 200, { ok: true, audit: await inbox.audit() })
  }

  if (segments[0] === 'digest' && segments.length === 1) {
    if (method !== 'POST') return writeError(res, 405, 'method not allowed')
    const body = await readJsonBody(req)
    const result = await inbox.digest({ ids: body.ids, limit: body.limit })
    return writeJson(res, 200, { ok: true, ...result })
  }

  if (segments[0] === 'reports' && segments.length === 2 && segments[1] === 'weekly') {
    if (method !== 'GET') return writeError(res, 405, 'method not allowed')
    const days = Number(url.searchParams.get('days')) || 7
    return writeJson(res, 200, { ok: true, ...await inbox.weeklyReport({ days }) })
  }

  if (segments[0] === 'evidence' && segments.length === 1) {
    if (method !== 'POST') return writeError(res, 405, 'method not allowed')
    const { query } = await readJsonBody(req)
    if (typeof query !== 'string' || !query.trim()) return writeError(res, 400, '请输入检索关键词')
    return writeJson(res, 200, { ok: true, ...await inbox.evidence({ query }) })
  }

  if (segments[0] === 'answer' && segments.length === 1) {
    if (method !== 'POST') return writeError(res, 405, 'method not allowed')
    const body = await readJsonBody(req)
    if (typeof body.question !== 'string' || body.question.trim() === '') {
      return writeError(res, 400, '缺少 question')
    }
    const result = await inbox.answer(body.question, {
      limit: body.limit,
      maxChars: body.maxChars,
    })
    return writeJson(res, 200, { ok: true, ...result })
  }

  if (segments[0] === 'backup' && segments.length === 1) {
    if (method !== 'POST') return writeError(res, 405, 'method not allowed')
    const body = await readJsonBody(req)
    return writeJson(res, 200, await inbox.backupNow({ includeOriginal: body.includeOriginal === true }))
  }

  if (segments[0] === 'backups' && segments.length === 1) {
    if (method !== 'GET') return writeError(res, 405, 'method not allowed')
    const backups = await inbox.listBackups()
    return writeJson(res, 200, { ok: true, backups, total: backups.length })
  }

  if (segments[0] === 'backups' && segments.length === 2 && segments[1] === 'restore' && method === 'POST') {
    const body = await readJsonBody(req)
    if (typeof body.name !== 'string' || body.name.trim() === '') {
      return writeError(res, 400, '缺少 name')
    }
    const result = await inbox.restoreBackup(body.name)
    return writeJson(res, 200, { ok: true, ...result })
  }

  if (segments[0] === 'backups' && segments.length === 2 && method === 'GET') {
    const backup = await inbox.readBackup(decodeSegment(segments[1]))
    res.writeHead(200, {
      ...commonHeaders('application/json; charset=utf-8'),
      'content-disposition': `attachment; filename="${backup.name}"`,
    })
    res.end(backup.buffer)
    return
  }

  if (segments[0] === 'backups' && segments.length === 2 && method === 'DELETE') {
    const result = await inbox.removeBackup(decodeSegment(segments[1]))
    return writeJson(res, 200, { ok: true, ...result })
  }

  if (segments[0] === 'trash') {
    if (segments.length === 1) {
      if (method === 'GET') {
        const items = await inbox.listTrash()
        return writeJson(res, 200, { ok: true, items, total: items.length })
      }
      if (method === 'DELETE') {
        const result = await inbox.emptyTrash()
        return writeJson(res, 200, { ok: true, ...result })
      }
      return writeError(res, 405, 'method not allowed')
    }
    if (segments.length === 2 && method === 'DELETE') {
      const result = await inbox.purgeTrashItem(decodeSegment(segments[1]))
      return writeJson(res, 200, { ok: true, ...result })
    }
    if (segments.length === 3 && segments[2] === 'restore' && method === 'POST') {
      const result = await inbox.restoreClip(decodeSegment(segments[1]))
      return writeJson(res, 200, { ok: true, ...result })
    }
    return writeError(res, 405, 'method not allowed')
  }

  if (segments[0] === 'export' && segments.length === 1) {
    if (method !== 'GET') return writeError(res, 405, 'method not allowed')
    const format = url.searchParams.get('format') || 'json'
    const ids = (url.searchParams.get('ids') ?? '').split(',').map(value => value.trim()).filter(Boolean)
    if (format === 'zip') {
      const buffer = await inbox.exportBackupZip({ ids })
      res.writeHead(200, {
        ...commonHeaders('application/zip'),
        'content-disposition': 'attachment; filename="dsh-reading-inbox-backup.zip"',
      })
      res.end(buffer)
      return
    }
    if (format === 'markdown') {
      const markdown = await inbox.exportAllMarkdown({ ids })
      res.writeHead(200, {
        ...commonHeaders('text/markdown; charset=utf-8'),
        'content-disposition': 'attachment; filename="dsh-reading-inbox.md"',
      })
      res.end(markdown)
      return
    }
    if (format === 'csv') {
      const csv = await inbox.exportCsv({ ids })
      res.writeHead(200, {
        ...commonHeaders('text/csv; charset=utf-8'),
        'content-disposition': 'attachment; filename="dsh-reading-inbox.csv"',
      })
      res.end(csv)
      return
    }
    if (format === 'epub') {
      const buffer = await inbox.exportEpub({ ids })
      res.writeHead(200, {
        ...commonHeaders('application/epub+zip'),
        'content-disposition': 'attachment; filename="dsh-reading-inbox.epub"',
      })
      res.end(buffer)
      return
    }
    if (format === 'obsidian') {
      const buffer = await inbox.exportObsidianVault({ ids })
      res.writeHead(200, {
        ...commonHeaders('application/zip'),
        'content-disposition': 'attachment; filename="dsh-reading-inbox-obsidian.zip"',
      })
      res.end(buffer)
      return
    }
    if (format !== 'json') return writeError(res, 400, 'format 只支持 json、markdown、csv、epub、obsidian 或 zip')
    const bundle = await inbox.exportBundle({
      includeOriginal: url.searchParams.get('originals') === '1',
      ids,
    })
    res.writeHead(200, {
      ...commonHeaders('application/json; charset=utf-8'),
      'content-disposition': 'attachment; filename="dsh-reading-inbox.json"',
    })
    res.end(JSON.stringify(bundle, null, 2))
    return
  }

  if (segments[0] === 'import' && segments.length === 1) {
    if (method !== 'POST') return writeError(res, 405, 'method not allowed')
    const body = await readJsonBody(req, 20 * 1024 * 1024)
    const result = await inbox.importBundle(body)
    return writeJson(res, 200, { ok: true, ...result })
  }

  if (segments[0] === 'import-backup' && segments.length === 1) {
    if (method !== 'POST') return writeError(res, 405, 'method not allowed')
    const buffer = await readBufferBody(req)
    const result = await inbox.importBackupZip(buffer)
    return writeJson(res, 200, { ok: true, ...result })
  }

  if (segments[0] === 'import-bookmarks' && segments.length === 1) {
    if (method !== 'POST') return writeError(res, 405, 'method not allowed')
    const body = await readJsonBody(req, 20 * 1024 * 1024)
    if (typeof body.html !== 'string' || body.html.trim() === '') {
      return writeError(res, 400, '缺少 html')
    }
    const result = await inbox.importBookmarks(body.html)
    return writeJson(res, 200, { ok: true, ...result })
  }

  if (segments[0] === 'import-readlater' && segments.length === 1) {
    if (method !== 'POST') return writeError(res, 405, 'method not allowed')
    const body = await readJsonBody(req, 20 * 1024 * 1024)
    if (typeof body.text !== 'string' || body.text.trim() === '') {
      return writeError(res, 400, '缺少 text')
    }
    const result = await inbox.importReadingList(body.text, typeof body.filename === 'string' ? body.filename : '')
    return writeJson(res, 200, { ok: true, ...result })
  }

  if (segments[0] === 'save-text' && segments.length === 1) {
    if (method !== 'POST') return writeError(res, 405, 'method not allowed')
    const body = await readJsonBody(req, 2 * 1024 * 1024)
    const result = await inbox.saveText(body)
    return writeJson(res, 200, { ok: true, clip: result })
  }

  if (segments[0] === 'feeds') {
    if (segments.length === 1 && method === 'GET') {
      const feeds = await inbox.listFeeds()
      return writeJson(res, 200, { ok: true, feeds, total: feeds.length })
    }
    if (segments.length === 2 && segments[1] === 'import' && method === 'POST') {
      const body = await readJsonBody(req)
      if (typeof body.url !== 'string' || body.url.trim() === '') {
        return writeError(res, 400, '缺少 url')
      }
      const options = {
        limit: body.limit,
        tags: Array.isArray(body.tags) ? body.tags : [],
      }
      if (typeof body.fullText === 'boolean') options.fullText = body.fullText
      const result = await inbox.importFeed(body.url, options)
      return writeJson(res, 200, { ok: true, ...result })
    }
    if (segments.length === 2 && segments[1] === 'opml') {
      if (method === 'GET') {
        const xml = await inbox.exportOpml()
        res.writeHead(200, {
          ...commonHeaders('application/xml; charset=utf-8'),
          'content-disposition': 'attachment; filename="dsh-reading-inbox-subscriptions.opml"',
        })
        res.end(xml)
        return
      }
      if (method === 'POST') {
        const body = await readJsonBody(req, 2 * 1024 * 1024)
        if (typeof body.xml !== 'string' || body.xml.trim() === '') {
          return writeError(res, 400, '缺少 xml')
        }
        const result = await inbox.importOpml(body.xml)
        return writeJson(res, 200, { ok: true, ...result })
      }
      return writeError(res, 405, 'method not allowed')
    }
    if (segments.length === 2 && segments[1] === 'refresh' && method === 'POST') {
      const body = await readJsonBody(req)
      const result = await inbox.refreshFeeds({ id: body.id, limit: body.limit })
      return writeJson(res, 200, { ok: true, ...result })
    }
    if (segments.length === 2 && segments[1] === 'fetch-pending' && method === 'POST') {
      const body = await readJsonBody(req)
      const result = await inbox.fetchPending({ limit: body.limit })
      return writeJson(res, 200, { ok: true, ...result })
    }
    if (segments.length === 2 && method === 'PATCH') {
      const body = await readJsonBody(req)
      const patch = {}
      if (typeof body.fullText === 'boolean') patch.fullText = body.fullText
      if (Number.isInteger(body.refreshMinutes)) patch.refreshMinutes = body.refreshMinutes
      if (typeof body.title === 'string') patch.title = body.title
      if (Array.isArray(body.tags)) patch.tags = body.tags
      if (Array.isArray(body.includeKeywords) || typeof body.includeKeywords === 'string') {
        patch.includeKeywords = body.includeKeywords
      }
      if (Array.isArray(body.excludeKeywords) || typeof body.excludeKeywords === 'string') {
        patch.excludeKeywords = body.excludeKeywords
      }
      const feed = await inbox.updateFeed(decodeSegment(segments[1]), patch)
      return writeJson(res, 200, { ok: true, feed })
    }
    if (segments.length === 2 && method === 'DELETE') {
      const result = await inbox.removeFeed(decodeSegment(segments[1]))
      return writeJson(res, 200, { ok: true, ...result })
    }
    if (segments.length === 3 && segments[2] === 'read' && method === 'POST') {
      const result = await inbox.markFeedRead(decodeSegment(segments[1]))
      return writeJson(res, 200, { ok: true, ...result })
    }
    return writeError(res, 405, 'method not allowed')
  }

  if (segments[0] === 'tags') {
    if (segments.length === 1 && method === 'GET') {
      return writeJson(res, 200, { ok: true, tags: await inbox.listTags() })
    }
    if (segments.length === 2 && segments[1] === 'rename' && method === 'POST') {
      const body = await readJsonBody(req)
      if (typeof body.from !== 'string' || body.from.trim() === '' || typeof body.to !== 'string' || body.to.trim() === '') {
        return writeError(res, 400, '缺少 from 或 to')
      }
      const result = await inbox.renameTag(body.from, body.to)
      return writeJson(res, 200, { ok: true, ...result })
    }
    if (segments.length === 2 && method === 'DELETE') {
      const result = await inbox.deleteTag(decodeSegment(segments[1]))
      return writeJson(res, 200, { ok: true, ...result })
    }
    return writeError(res, 405, 'method not allowed')
  }

  if (segments[0] === 'views') {
    if (segments.length === 1) {
      if (method === 'GET') {
        return writeJson(res, 200, { ok: true, views: await inbox.listViews() })
      }
      if (method === 'POST') {
        const body = await readJsonBody(req)
        if (typeof body.name !== 'string' || typeof body.query !== 'string') {
          return writeError(res, 400, '缺少 name 或 query')
        }
        const view = await inbox.saveView(body.name, body.query)
        return writeJson(res, 200, { ok: true, view })
      }
      return writeError(res, 405, 'method not allowed')
    }
    if (segments.length === 2 && method === 'DELETE') {
      const result = await inbox.deleteView(decodeSegment(segments[1]))
      return writeJson(res, 200, { ok: true, ...result })
    }
    return writeError(res, 405, 'method not allowed')
  }

  if (segments[0] === 'collections') {
    if (segments.length === 1) {
      if (method === 'GET') {
        return writeJson(res, 200, { ok: true, collections: await inbox.listCollections() })
      }
      if (method === 'POST') {
        const body = await readJsonBody(req)
        if (typeof body.name !== 'string' || body.name.trim() === '') {
          return writeError(res, 400, '缺少 name')
        }
        const collection = await inbox.createCollection(body.name, body.description)
        return writeJson(res, 200, { ok: true, collection })
      }
      return writeError(res, 405, 'method not allowed')
    }
    if (segments.length === 2) {
      const collectionId = decodeSegment(segments[1])
      if (method === 'PATCH') {
        const body = await readJsonBody(req)
        const patch = {}
        if (body.name !== undefined) patch.name = body.name
        if (body.description !== undefined) patch.description = body.description
        const collection = await inbox.updateCollection(collectionId, patch)
        return writeJson(res, 200, { ok: true, collection })
      }
      if (method === 'DELETE') {
        const result = await inbox.deleteCollection(collectionId)
        return writeJson(res, 200, { ok: true, ...result })
      }
      return writeError(res, 405, 'method not allowed')
    }
    if (segments.length === 3 && segments[2] === 'items' && method === 'POST') {
      const body = await readJsonBody(req)
      if (typeof body.itemId !== 'string' || body.itemId.trim() === '') {
        return writeError(res, 400, '缺少 itemId')
      }
      const result = await inbox.addItemToCollection(decodeSegment(segments[1]), body.itemId)
      return writeJson(res, 200, { ok: true, ...result })
    }
    if (segments.length === 4 && segments[2] === 'items' && method === 'DELETE') {
      const result = await inbox.removeItemFromCollection(
        decodeSegment(segments[1]),
        decodeSegment(segments[3]),
      )
      return writeJson(res, 200, { ok: true, ...result })
    }
    return writeError(res, 405, 'method not allowed')
  }

  if (segments[0] === 'clip' && segments.length === 1) {
    if (method !== 'POST') return writeError(res, 405, 'method not allowed')
    const body = await readJsonBody(req)
    if (typeof body.url !== 'string' || body.url.trim() === '') {
      return writeError(res, 400, '缺少 url')
    }
    const tags = Array.isArray(body.tags) ? body.tags : []
    const render = body.render === 'browser' || body.render === 'auto' ? body.render : undefined
    const renderOption = render === undefined ? {} : { render }
    const result = body.background === true
      ? await inbox.clipDeferred(body.url, { tags, assets: body.assets, ...renderOption })
      : await inbox.clip(body.url, {
          tags,
          force: body.force === true,
          assets: body.assets,
          ...renderOption,
        })
    return writeJson(res, 200, { ok: true, clip: result })
  }

  if (segments[0] === 'items') {
    if (segments.length === 1) {
      if (method === 'GET') {
        const result = await inbox.list({
          q: url.searchParams.get('q') ?? '',
          status: url.searchParams.get('status') ?? 'all',
          tag: url.searchParams.get('tag') ?? '',
          collection: url.searchParams.get('collection') ?? '',
          feed: url.searchParams.get('feed') ?? '',
          sort: url.searchParams.get('sort') ?? undefined,
          limit: url.searchParams.get('limit') ?? undefined,
          offset: url.searchParams.get('offset') ?? undefined,
          includeTagSources: true,
        })
        return writeJson(res, 200, { ok: true, ...result })
      }
      if (method === 'PATCH') {
        const body = await readJsonBody(req)
        const patch = {}
        if (body.status !== undefined) patch.status = body.status
        if (body.addTags !== undefined) patch.addTags = body.addTags
        if (body.removeTags !== undefined) patch.removeTags = body.removeTags
        if (body.pinned !== undefined) patch.pinned = body.pinned
        if (body.collectionId !== undefined) patch.collectionId = body.collectionId
        if (body.collectionAction !== undefined) patch.collectionAction = body.collectionAction
        const result = await inbox.bulkUpdate(body.ids, patch)
        return writeJson(res, 200, { ok: true, ...result })
      }
      return writeError(res, 405, 'method not allowed')
    }

    if (segments.length === 2 && segments[1] === 'bulk-trash') {
      if (method !== 'POST') return writeError(res, 405, 'method not allowed')
      const body = await readJsonBody(req)
      const result = await inbox.bulkTrash(body.ids)
      return writeJson(res, 200, { ok: true, ...result })
    }

    if (segments.length === 2 && segments[1] === 'bulk-enrich') {
      if (method !== 'POST') return writeError(res, 405, 'method not allowed')
      const body = await readJsonBody(req)
      const result = await inbox.bulkEnrich(body.ids)
      return writeJson(res, 200, { ok: true, ...result })
    }

    const id = decodeSegment(segments[1])
    if (segments.length === 2) {
      if (method === 'GET') {
        return writeJson(res, 200, { ok: true, item: await inbox.get(id) })
      }
      if (method === 'PATCH') {
        const body = await readJsonBody(req)
        const patch = {}
        if (body.status !== undefined) patch.status = body.status
        if (body.tags !== undefined) patch.tags = body.tags
        if (body.pinned !== undefined) patch.pinned = body.pinned
        return writeJson(res, 200, { ok: true, item: await inbox.update(id, patch) })
      }
      if (method === 'DELETE') {
        const result = await inbox.trashClip(id)
        return writeJson(res, 200, { ok: true, ...result })
      }
      return writeError(res, 405, 'method not allowed')
    }

    if (segments.length === 3 && segments[2] === 'related') {
      if (method !== 'GET') return writeError(res, 405, 'method not allowed')
      const items = await inbox.related(id, { limit: url.searchParams.get('limit') ?? undefined })
      return writeJson(res, 200, { ok: true, items, total: items.length })
    }

    if (segments.length === 3 && segments[2] === 'fetch-status') {
      if (method !== 'GET') return writeError(res, 405, 'method not allowed')
      return writeJson(res, 200, { ok: true, ...await inbox.fetchStatus(id) })
    }

    if (segments.length === 3 && segments[2] === 'progress-reset' && method === 'POST') {
      const item = await inbox.resetProgress(id)
      return writeJson(res, 200, { ok: true, item })
    }

    if (segments.length === 3 && segments[2] === 'progress') {
      if (method !== 'PATCH') return writeError(res, 405, 'method not allowed')
      const body = await readJsonBody(req)
      const item = await inbox.saveProgress(id, body)
      return writeJson(res, 200, { ok: true, item })
    }

    if (segments.length === 3 && segments[2] === 'note') {
      if (method !== 'PATCH') return writeError(res, 405, 'method not allowed')
      const body = await readJsonBody(req)
      if (typeof body.note !== 'string') return writeError(res, 400, '缺少 note')
      const result = await inbox.saveNote(id, body.note)
      return writeJson(res, 200, { ok: true, ...result })
    }

    if (segments.length === 3 && segments[2] === 'content') {
      if (method !== 'PATCH') return writeError(res, 405, 'method not allowed')
      const body = await readJsonBody(req)
      if (body.markdown === undefined && body.text === undefined && body.html === undefined) {
        return writeError(res, 400, '缺少 markdown、text 或 html')
      }
      const result = await inbox.updateManualContent(id, body)
      return writeJson(res, 200, { ok: true, ...result })
    }

    if (segments.length === 3 && segments[2] === 'enrich') {
      if (method !== 'POST') return writeError(res, 405, 'method not allowed')
      const item = await inbox.enrich(id)
      return writeJson(res, 200, { ok: true, item })
    }

    if (segments.length === 3 && segments[2] === 'translate') {
      if (method !== 'POST') return writeError(res, 405, 'method not allowed')
      const body = await readJsonBody(req)
      const result = await inbox.translate(id, { force: body.force === true })
      return writeJson(res, 200, { ok: true, ...result })
    }

    if (segments.length === 3 && segments[2] === 'repair') {
      if (method !== 'POST') return writeError(res, 405, 'method not allowed')
      const body = await readJsonBody(req)
      const result = await inbox.repairClip(id, { dryRun: body.dryRun === true })
      return writeJson(res, 200, result)
    }

    if (segments.length === 3 && segments[2] === 'annotations') {
      if (method === 'GET') {
        const annotations = await inbox.listAnnotations(id)
        return writeJson(res, 200, { ok: true, annotations, count: annotations.length })
      }
      if (method === 'POST') {
        const body = await readJsonBody(req)
        const annotation = await inbox.addAnnotation(id, body)
        const annotations = await inbox.listAnnotations(id)
        return writeJson(res, 200, { ok: true, annotation, annotations, count: annotations.length })
      }
      return writeError(res, 405, 'method not allowed')
    }

    if (segments.length === 4 && segments[2] === 'annotations') {
      const annotationId = decodeSegment(segments[3])
      if (method === 'PATCH') {
        const body = await readJsonBody(req)
        const annotation = await inbox.updateAnnotation(id, annotationId, body)
        return writeJson(res, 200, { ok: true, annotation })
      }
      if (method === 'DELETE') {
        const result = await inbox.deleteAnnotation(id, annotationId)
        return writeJson(res, 200, { ok: true, ...result })
      }
      return writeError(res, 405, 'method not allowed')
    }

    if (segments.length === 3 && segments[2] === 'originals') {
      if (method !== 'GET') return writeError(res, 405, 'method not allowed')
      const versions = await inbox.listOriginalVersions(id)
      return writeJson(res, 200, { ok: true, versions })
    }

    if (segments.length === 3 && segments[2] === 'original') {
      if (method !== 'GET') return writeError(res, 405, 'method not allowed')
      const version = url.searchParams.get('version') ?? ''
      if (version !== '') {
        const archived = await inbox.readOriginalVersion(id, version)
        res.writeHead(200, {
          ...commonHeaders(archived.contentType),
          'content-disposition': `attachment; filename="${id}.html"`,
          'content-security-policy': "default-src 'none'; sandbox",
        })
        res.end(archived.buffer)
        return
      }
      const html = await inbox.readOriginal(id)
      res.writeHead(200, {
        ...commonHeaders('text/html; charset=utf-8'),
        'content-disposition': `attachment; filename="${id}.html"`,
        'content-security-policy': "default-src 'none'; sandbox",
      })
      res.end(html)
      return
    }

    if (segments.length === 3 && segments[2] === 'export') {
      if (method !== 'GET') return writeError(res, 405, 'method not allowed')
      const result = await inbox.export(id)
      res.writeHead(200, {
        ...commonHeaders('text/markdown; charset=utf-8'),
        'content-disposition': `attachment; filename="${result.meta.id}.md"`,
      })
      res.end(result.markdown)
      return
    }

    if (segments.length === 3 && segments[2] === 'epub') {
      if (method !== 'GET') return writeError(res, 405, 'method not allowed')
      const buffer = await inbox.exportEpub({ ids: [id] })
      res.writeHead(200, {
        ...commonHeaders('application/epub+zip'),
        'content-disposition': `attachment; filename="${id}.epub"`,
      })
      res.end(buffer)
      return
    }
  }

  writeError(res, 404, 'not found')
}

export function createRoutes({ inbox, webDir, extensionInstance = '' }) {
  return [{
    kind: 'prefix',
    path: PREFIX,
    handler: async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://localhost')
      const allowExtension =
        (req.method === 'POST' && url.pathname === `${API_PREFIX}/import-html`)
        || (req.method === 'GET' && url.pathname === `${API_PREFIX}/health`)
      if ((extensionInstance && !allowExtension) || !isLoopbackRequest(req, { allowExtension })) {
        writeError(res, 403, 'forbidden: loopback-only')
        return
      }

      if (url.pathname === API_PREFIX || url.pathname.startsWith(`${API_PREFIX}/`)) {
        try {
          await handleApi(req, res, url, inbox, extensionInstance)
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          writeError(res, 500, extensionInstance ? '剪藏失败，请检查网页内容' : message)
        }
        return
      }

      if (url.pathname.startsWith(`${PREFIX}/asset/`)) {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          writeError(res, 405, 'method not allowed')
          return
        }
        const assetPath = url.pathname.slice(`${PREFIX}/asset/`.length)
        const segments = assetPath.split('/').filter(Boolean)
        if (segments.length !== 2) {
          writeError(res, 404, 'not found')
          return
        }
        try {
          const asset = await inbox.readAsset(decodeSegment(segments[0]), decodeSegment(segments[1]))
          res.writeHead(200, {
            'content-type': asset.contentType,
            'cache-control': 'private, max-age=3600',
            'x-content-type-options': 'nosniff',
            // SVG is active content. Sandboxing the response blocks scripts
            // and same-origin access if a hostile SVG is opened directly;
            // loading it through <img> is unaffected.
            'content-security-policy': "default-src 'none'; sandbox",
          })
          res.end(asset.buffer)
        } catch {
          writeError(res, 404, 'not found')
        }
        return
      }

      // Relative assets and API calls in web/index.html assume the trailing
      // slash. Redirect the bare prefix instead of serving a page that would
      // resolve ./style.css and ./api against the DSH root.
      if (url.pathname === PREFIX) {
        res.writeHead(302, { location: `${PREFIX}/${url.search}` })
        res.end()
        return
      }

      const rest = url.pathname.slice(PREFIX.length) || '/'
      await serveStatic(res, webDir, rest)
    },
  }]
}
