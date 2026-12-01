const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
}

function decodeEntities(value) {
  return String(value).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : match
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : match
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match
  })
}

function stripTags(value) {
  return String(value).replace(/<[^>]*>/g, ' ')
}

function cleanXmlText(value) {
  let text = String(value ?? '').trim()
  const cdata = /^<!\[CDATA\[([\s\S]*?)\]\]>$/.exec(text)
  if (cdata !== null) text = cdata[1]
  text = stripTags(text)
  return decodeEntities(text).replace(/\s+/g, ' ').trim()
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function rawTag(block, names) {
  for (const name of names) {
    const pattern = new RegExp(`<${escapeRegExp(name)}(?:\\s[^>]*)?>([\\s\\S]*?)</${escapeRegExp(name)}>`, 'i')
    const match = pattern.exec(block)
    if (match !== null) return match[1]
  }
  return ''
}

function textTag(block, names) {
  return cleanXmlText(rawTag(block, names))
}

function attributeLinks(block) {
  const links = []
  const pattern = /<link\b([^>]*)\/?>/gi
  let match
  while ((match = pattern.exec(block)) !== null) {
    const attributes = match[1]
    const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(attributes)
    if (href === null) continue
    const rel = /\brel\s*=\s*["']([^"']+)["']/i.exec(attributes)
    links.push({ href: href[1], rel: rel === null ? '' : rel[1].toLowerCase() })
  }
  return links
}

function entryLink(entry, baseUrl) {
  const textLink = textTag(entry, ['link'])
  if (textLink !== '') {
    try {
      return new URL(textLink, baseUrl).toString()
    } catch {
      return ''
    }
  }
  const links = attributeLinks(entry)
  const preferred = links.find(link => link.rel === '' || link.rel === 'alternate')
    ?? links.find(link => link.rel !== 'self')
    ?? links[0]
  if (preferred === undefined) return ''
  try {
    return new URL(preferred.href, baseUrl).toString()
  } catch {
    return ''
  }
}

function entryTags(entry) {
  const tags = []
  const pattern = /<category\b([^>]*)>([\s\S]*?)<\/category>|<category\b([^>]*)\/>/gi
  let match
  while ((match = pattern.exec(entry)) !== null) {
    const attributes = match[1] ?? match[3] ?? ''
    const value = cleanXmlText(match[2] ?? '')
      || cleanXmlText(/\bterm\s*=\s*["']([^"']+)["']/i.exec(attributes)?.[1] ?? '')
    if (value !== '') tags.push(value)
  }
  return [...new Set(tags)].slice(0, 6)
}

function publishedDate(value) {
  const text = cleanXmlText(value)
  if (text === '') return ''
  const timestamp = Date.parse(text)
  if (Number.isNaN(timestamp)) return ''
  return new Date(timestamp).toISOString().slice(0, 10)
}

/**
 * Parse an RSS 2.0 / Atom XML document. The parser is intentionally dependency
 * free and tolerant: feeds are frequently malformed, use CDATA, and omit
 * optional fields. It returns entries with absolute URLs, plain-text summaries
 * and normalized dates.
 */
export function parseFeed(source, baseUrl = '') {
  const text = String(source ?? '')
  const channel = /<channel\b[^>]*>([\s\S]*?)<\/channel>/i.exec(text)?.[1] ?? text
  const title = textTag(channel, ['title']) || ''
  const site = textTag(channel, ['link']) || baseUrl
  const itemBlocks = [...text.matchAll(/<item\b[\s\S]*?<\/item>/gi)].map(match => match[0])
  const blocks = itemBlocks.length > 0
    ? itemBlocks
    : [...text.matchAll(/<entry\b[\s\S]*?<\/entry>/gi)].map(match => match[0])
  const entries = []
  for (const block of blocks) {
    const url = entryLink(block, baseUrl)
    if (url === '') continue
    const summary = textTag(block, ['description', 'summary', 'content:encoded', 'content'])
    entries.push({
      title: textTag(block, ['title']).slice(0, 300),
      url,
      summary: summary.slice(0, 4_000),
      author: textTag(block, ['author', 'dc:creator', 'creator']).slice(0, 200),
      published: publishedDate(rawTag(block, ['pubDate', 'published', 'updated', 'dc:date'])),
      tags: entryTags(block),
    })
  }
  return { title: title.slice(0, 200) || 'RSS', site: site.slice(0, 300), entries }
}
