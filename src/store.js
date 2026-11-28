import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import MiniSearch from 'minisearch'
import { fetchHtml } from './fetch.js'
import { exportMarkdown, parseArticle, renderMarkdown } from './markdown.js'

const INDEX_VERSION = 1
const STATUSES = new Set(['unread', 'reading', 'read', 'archived'])
const MAX_TAGS = 20
const MAX_TAG_LENGTH = 40

function nowIso() {
  return new Date().toISOString()
}

function digest(value, length = 12) {
  return createHash('sha256').update(String(value)).digest('hex').slice(0, length)
}

function slugify(value) {
  const ascii = String(value ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return ascii === '' ? 'clip' : ascii
}

export function normalizeTags(tags = []) {
  const seen = new Set()
  const result = []
  for (const raw of Array.isArray(tags) ? tags : [tags]) {
    const value = String(raw ?? '')
      .replace(/^#/, '')
      .replace(/[\r\n,，]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (value === '' || value.length > MAX_TAG_LENGTH) continue
    const key = value.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(value)
    if (result.length >= MAX_TAGS) break
  }
  return result
}

export function normalizeUrl(rawUrl) {
  let url
  try {
    url = new URL(String(rawUrl ?? '').trim())
  } catch {
    throw new Error('URL 格式不正确，需要以 http:// 或 https:// 开头')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`不支持的协议：${url.protocol}；只允许 http/https`)
  }
  url.hash = ''
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_|fbclid$|gclid$|spm$)/i.test(key)) url.searchParams.delete(key)
  }
  return url.toString()
}

function tokenize(text) {
  const normalized = String(text ?? '').toLowerCase()
  const chunks = normalized.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+|[a-z0-9_]+/gu) || []
  const tokens = []
  for (const chunk of chunks) {
    if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(chunk)) {
      for (let index = 0; index < chunk.length; index += 1) {
        tokens.push(chunk[index])
        if (index + 1 < chunk.length) tokens.push(chunk.slice(index, index + 2))
      }
    } else {
      tokens.push(chunk)
    }
  }
  return tokens
}

function createSearchIndex() {
  return new MiniSearch({
    fields: ['title', 'excerpt', 'body', 'tags', 'site'],
    storeFields: ['id'],
    idField: 'id',
    tokenize,
    searchOptions: {
      boost: { title: 3, tags: 2, site: 1.5 },
      prefix: true,
      fuzzy: 0.2,
      combineWith: 'AND',
    },
  })
}

function toSearchDoc(meta, body) {
  return {
    id: meta.id,
    title: meta.title,
    excerpt: meta.excerpt,
    body: String(body ?? '').slice(0, 40_000),
    tags: (meta.tags ?? []).join(' '),
    site: meta.site,
  }
}

function publicMeta(meta) {
  return {
    id: meta.id,
    title: meta.title,
    url: meta.url,
    site: meta.site,
    author: meta.author,
    published: meta.published,
    clippedAt: meta.clippedAt,
    tags: meta.tags,
    status: meta.status,
    excerpt: meta.excerpt,
    wordCount: meta.wordCount,
    charCount: meta.charCount,
    lang: meta.lang,
    images: meta.images,
    truncated: meta.truncated === true,
  }
}

async function writeJsonAtomic(path, value) {
  const temporary = `${path}.tmp`
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  await rename(temporary, path)
}

export class ReadingInbox {
  constructor(config, options = {}) {
    this.config = config
    // Leave this undefined unless a caller explicitly injects a fetch. fetch.js
    // uses its own validating dispatcher (or ProxyAgent) when no override is
    // present; defaulting to globalThis.fetch here used to bypass both.
    this.fetchImpl = options.fetchImpl
    this.dir = config.dir
    this.clipsDir = join(this.dir, 'clips')
    this.indexPath = join(this.dir, 'index.json')
    this.warnings = []
    this._ready = null
    this._clips = []
    this._byId = new Map()
    this._byUrl = new Map()
    this._search = null
    this._writeChain = Promise.resolve()
    this._mutationChain = Promise.resolve()
    this._inflight = new Map()
  }

  ready() {
    this._ready ??= this.init()
    return this._ready
  }

  async init() {
    await mkdir(this.clipsDir, { recursive: true })
    try {
      const raw = await readFile(this.indexPath, 'utf8')
      const parsed = JSON.parse(raw)
      const clips = Array.isArray(parsed?.clips) ? parsed.clips : []
      const byId = new Map()
      for (const item of clips) {
        if (item !== null && typeof item === 'object' && typeof item.id === 'string' && !byId.has(item.id)) {
          byId.set(item.id, item)
        }
      }
      this._clips = [...byId.values()]
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        const backup = `${this.indexPath}.corrupt-${Date.now()}`
        await rename(this.indexPath, backup).catch(() => {})
        this.warnings.push(`索引读取失败，已备份到 ${backup}：${error instanceof Error ? error.message : String(error)}`)
      }
      this._clips = []
    }
    this._byId = new Map(this._clips.map(item => [item.id, item]))
    this._byUrl = new Map()
    for (const item of this._clips) {
      if (typeof item.url === 'string') this._byUrl.set(item.url, item)
      if (typeof item.canonicalUrl === 'string') this._byUrl.set(item.canonicalUrl, item)
    }
    this._search = createSearchIndex()
    for (const item of this._clips) {
      const body = await this.readBody(item.id).catch(() => '')
      try {
        this._search.add(toSearchDoc(item, body))
      } catch (error) {
        this.warnings.push(
          `索引条目 ${item.id} 重复或损坏，已跳过：${error instanceof Error ? error.message : String(error)}`,
        )
      }
    }
    return this
  }

  async readBody(id) {
    const meta = this._byId.get(id)
    if (meta === undefined) throw new Error(`找不到文章：${id}`)
    return readFile(join(this.dir, meta.articlePath), 'utf8')
  }

  async clip(rawUrl, options = {}) {
    await this.ready()
    const url = normalizeUrl(rawUrl)
    const pending = this._inflight.get(url)
    if (pending !== undefined) return pending
    let task
    task = this._clipOnce(url, options).finally(() => {
      if (this._inflight.get(url) === task) this._inflight.delete(url)
    })
    this._inflight.set(url, task)
    return task
  }

  _withMutation(fn) {
    const run = this._mutationChain.then(() => fn(), () => fn())
    this._mutationChain = run.then(() => undefined, () => undefined)
    return run
  }

  async _clipOnce(url, options = {}) {
    const existing = this._byUrl.get(url)
    if (existing !== undefined && options.force !== true) {
      const body = await this.readBody(existing.id).catch(() => '')
      return { ...publicMeta(existing), duplicate: true, preview: body.slice(0, 500) }
    }

    const fetched = await fetchHtml(url, this.config, {
      fetchImpl: this.fetchImpl,
      signal: options.signal,
    })
    const parsed = parseArticle(fetched.html, {
      url: fetched.finalUrl,
      maxMarkdownChars: this.config.maxMarkdownChars,
    })
    if (parsed.ok !== true) throw new Error(parsed.reason)

    const canonicalUrl = parsed.canonicalUrl || fetched.finalUrl

    return this._withMutation(async () => {
      // Re-check after the network await: another request may have committed
      // the same URL, or a different URL resolving to the same canonical URL,
      // while this one was fetching. This is the serialization point that
      // prevents duplicate ids and a corrupted index.
      const current =
        this._byUrl.get(url) ??
        this._byUrl.get(fetched.finalUrl) ??
        this._byUrl.get(canonicalUrl)
      if (current !== undefined && options.force !== true) {
        const body = await this.readBody(current.id).catch(() => '')
        return { ...publicMeta(current), duplicate: true, preview: body.slice(0, 500) }
      }
      if (current !== undefined && options.force === true) {
        return this.refreshClip(current, parsed, fetched, options)
      }

      const id = this.uniqueId(parsed.title, canonicalUrl)
      const explicitTags = normalizeTags([
        ...(Array.isArray(options.tags) ? options.tags : []),
        ...(this.config.defaultTags ?? []),
      ])
      // Page keywords are often SEO noise. Use them only when the user gave no
      // tags at all, so a careful reader's own taxonomy always wins.
      const tags = explicitTags.length > 0
        ? explicitTags
        : normalizeTags((parsed.keywords ?? []).slice(0, 3))
      const meta = {
        id,
        url: fetched.finalUrl,
        canonicalUrl,
        title: parsed.title,
        site: parsed.siteName,
        author: parsed.byline,
        published: parsed.published,
        clippedAt: nowIso(),
        tags,
        status: 'unread',
        excerpt: parsed.excerpt,
        wordCount: parsed.wordCount,
        charCount: parsed.charCount,
        lang: parsed.lang,
        images: parsed.images,
        truncated: parsed.truncated === true,
        contentHash: digest(parsed.markdown, 16),
        articlePath: `clips/${id}/article.md`,
        htmlPath: `clips/${id}/original.html`,
        metaPath: `clips/${id}/meta.json`,
      }

      const clipDir = join(this.clipsDir, id)
      await mkdir(clipDir, { recursive: true })
      await writeFile(join(this.dir, meta.articlePath), `${parsed.markdown.trim()}\n`, 'utf8')
      await writeFile(join(this.dir, meta.htmlPath), fetched.html, 'utf8')
      await writeFile(join(this.dir, meta.metaPath), `${JSON.stringify(meta, null, 2)}\n`, 'utf8')

      this._clips.push(meta)
      this._byId.set(meta.id, meta)
      this._byUrl.set(meta.url, meta)
      this._byUrl.set(meta.canonicalUrl, meta)
      this._search.add(toSearchDoc(meta, parsed.markdown))
      await this.persist()

      return {
        ...publicMeta(meta),
        duplicate: false,
        preview: parsed.markdown.slice(0, 1_500),
      }
    })
  }

  async refreshClip(meta, parsed, fetched, options = {}) {
    const canonicalUrl = parsed.canonicalUrl || fetched.finalUrl
    meta.url = fetched.finalUrl
    meta.canonicalUrl = canonicalUrl
    meta.title = parsed.title
    meta.site = parsed.siteName
    meta.author = parsed.byline
    meta.published = parsed.published
    meta.excerpt = parsed.excerpt
    meta.wordCount = parsed.wordCount
    meta.charCount = parsed.charCount
    meta.lang = parsed.lang
    meta.images = parsed.images
    meta.truncated = parsed.truncated === true
    meta.updatedAt = nowIso()
    meta.contentHash = digest(parsed.markdown, 16)
    if (Array.isArray(options.tags) && options.tags.length > 0) {
      meta.tags = normalizeTags(options.tags)
    }

    await writeFile(join(this.dir, meta.articlePath), `${parsed.markdown.trim()}\n`, 'utf8')
    await writeFile(join(this.dir, meta.htmlPath), fetched.html, 'utf8')
    await writeFile(join(this.dir, meta.metaPath), `${JSON.stringify(meta, null, 2)}\n`, 'utf8')

    this._byUrl.set(meta.url, meta)
    this._byUrl.set(meta.canonicalUrl, meta)
    try {
      this._search.discard(meta.id)
    } catch {
      // The id may be absent after a manual index edit; adding it back is enough.
    }
    this._search.add(toSearchDoc(meta, parsed.markdown))
    await this.persist()

    return {
      ...publicMeta(meta),
      duplicate: false,
      preview: parsed.markdown.slice(0, 1_500),
    }
  }

  uniqueId(title, url) {
    const base = `${slugify(title)}-${digest(url, 8)}`
    let id = base
    let counter = 2
    while (this._byId.has(id)) {
      id = `${base}-${counter}`
      counter += 1
    }
    return id
  }

  async search(query) {
    await this.ready()
    const q = String(query ?? '').trim()
    if (q === '') return null
    try {
      return this._search.search(q).map(result => ({ id: result.id, score: result.score }))
    } catch {
      return []
    }
  }

  async list(options = {}) {
    await this.ready()
    const status = options.status ?? 'all'
    const tag = String(options.tag ?? '').trim().toLowerCase()
    const limit = Math.max(1, Math.min(200, Number(options.limit) || 50))
    const offset = Math.max(0, Number(options.offset) || 0)

    let source
    const ranked = await this.search(options.q)
    if (ranked !== null) {
      const scoreById = new Map(ranked.map(item => [item.id, item.score]))
      source = this._clips
        .filter(item => scoreById.has(item.id))
        .sort((a, b) => (scoreById.get(b.id) ?? 0) - (scoreById.get(a.id) ?? 0))
    } else {
      source = [...this._clips].sort((a, b) => String(b.clippedAt).localeCompare(String(a.clippedAt)))
    }

    const filtered = source.filter(item => {
      if (status !== 'all' && item.status !== status) return false
      if (tag !== '' && !(item.tags ?? []).some(value => String(value).toLowerCase() === tag)) return false
      return true
    })

    return {
      total: filtered.length,
      offset,
      limit,
      items: filtered.slice(offset, offset + limit).map(publicMeta),
    }
  }

  async get(id) {
    await this.ready()
    const meta = this._byId.get(String(id))
    if (meta === undefined) throw new Error(`找不到文章：${id}`)
    const body = await this.readBody(meta.id)
    return {
      ...publicMeta(meta),
      content: body,
      html: renderMarkdown(body),
    }
  }

  async read(id, options = {}) {
    await this.ready()
    const meta = this._byId.get(String(id))
    if (meta === undefined) throw new Error(`找不到文章：${id}`)
    const body = await this.readBody(meta.id)
    const offset = Math.max(0, Number(options.offset) || 0)
    const limit = Math.max(1, Math.min(40_000, Number(options.limit) || 12_000))
    const content = body.slice(offset, offset + limit)
    const nextOffset = offset + content.length
    return {
      ...publicMeta(meta),
      content,
      offset,
      totalChars: body.length,
      nextOffset,
      hasMore: nextOffset < body.length,
    }
  }

  async update(id, patch = {}) {
    await this.ready()
    const meta = this._byId.get(String(id))
    if (meta === undefined) throw new Error(`找不到文章：${id}`)
    if (patch.status !== undefined) {
      if (!STATUSES.has(patch.status)) {
        throw new Error(`无效状态：${patch.status}；可选 unread/reading/read/archived`)
      }
      meta.status = patch.status
    }
    if (patch.tags !== undefined) meta.tags = normalizeTags(patch.tags)
    await writeFile(join(this.dir, meta.metaPath), `${JSON.stringify(meta, null, 2)}\n`, 'utf8')
    const body = await this.readBody(meta.id).catch(() => '')
    try {
      this._search.discard(meta.id)
    } catch {
      // MiniSearch throws when the id is absent; a missing doc needs no discard.
    }
    this._search.add(toSearchDoc(meta, body))
    await this.persist()
    return publicMeta(meta)
  }

  async stats() {
    await this.ready()
    const counts = { all: this._clips.length, unread: 0, reading: 0, read: 0, archived: 0 }
    const tags = new Map()
    for (const item of this._clips) {
      if (counts[item.status] !== undefined) counts[item.status] += 1
      for (const tag of item.tags ?? []) tags.set(tag, (tags.get(tag) ?? 0) + 1)
    }
    return {
      ...counts,
      tags: [...tags.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 40)
        .map(([name, count]) => ({ name, count })),
      warnings: this.warnings,
    }
  }

  async export(id) {
    await this.ready()
    const meta = this._byId.get(String(id))
    if (meta === undefined) throw new Error(`找不到文章：${id}`)
    const body = await this.readBody(meta.id)
    return { meta: publicMeta(meta), markdown: exportMarkdown(meta, body) }
  }

  async persist() {
    const snapshot = { version: INDEX_VERSION, clips: this._clips }
    this._writeChain = this._writeChain
      .catch(() => {})
      .then(() => writeJsonAtomic(this.indexPath, snapshot))
    await this._writeChain
  }
}
