const STATUS_VALUES = new Set(['unread', 'reading', 'read', 'archived'])
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function cleanValue(value) {
  return String(value ?? '').replace(/^["']|["']$/g, '').trim()
}

function isDate(value) {
  return DATE_RE.test(value) && !Number.isNaN(Date.parse(value))
}

/**
 * Split a search string into free text and field filters:
 *   tag:security  is:unread  site:example.com  after:2026-01-01
 *   before:2026-12-31  has:highlight  has:annotation  has:note
 *
 * Unknown `field:value` tokens stay part of the free-text query so a URL or
 * colon in normal prose is not silently swallowed.
 */
export function parseQuery(raw) {
  const parsed = {
    text: '',
    statuses: [],
    tags: [],
    collections: [],
    sites: [],
    feeds: [],
    title: [],
    author: [],
    after: '',
    before: '',
    date: '',
    hasHighlight: false,
    hasNote: false,
    hasImage: false,
    bookmarkOnly: false,
    pinnedOnly: false,
  }
  const tokens = String(raw ?? '').match(/(?:[^\s"]+|"[^"]*")+/g) ?? []
  const text = []

  for (const token of tokens) {
    const tag = /^tag:(.+)$/i.exec(token)
    if (tag !== null) {
      const value = cleanValue(tag[1]).toLowerCase()
      if (value !== '') parsed.tags.push(value)
      continue
    }
    const collection = /^(?:collection|col):(.+)$/i.exec(token)
    if (collection !== null) {
      const value = cleanValue(collection[1])
      if (value !== '') parsed.collections.push(value)
      continue
    }
    const is = /^is:(.+)$/i.exec(token)
    if (is !== null) {
      const value = cleanValue(is[1]).toLowerCase()
      if (STATUS_VALUES.has(value)) {
        parsed.statuses.push(value)
      } else if (value === 'highlight' || value === 'annotated' || value === 'annotation') {
        parsed.hasHighlight = true
      } else if (value === 'pinned') {
        parsed.pinnedOnly = true
      } else if (value === 'bookmark' || value === 'placeholder' || value === 'pending') {
        parsed.bookmarkOnly = true
      } else {
        text.push(token)
      }
      continue
    }
    const site = /^site:(.+)$/i.exec(token)
    if (site !== null) {
      const value = cleanValue(site[1]).toLowerCase()
      if (value !== '') parsed.sites.push(value)
      continue
    }
    const title = /^title:(.+)$/i.exec(token)
    if (title !== null) {
      const value = cleanValue(title[1]).toLowerCase()
      if (value !== '') parsed.title.push(value)
      continue
    }
    const author = /^author:(.+)$/i.exec(token)
    if (author !== null) {
      const value = cleanValue(author[1]).toLowerCase()
      if (value !== '') parsed.author.push(value)
      continue
    }
    const feed = /^feed:(.+)$/i.exec(token)
    if (feed !== null) {
      const value = cleanValue(feed[1])
      if (value !== '') parsed.feeds.push(value)
      continue
    }
    const after = /^after:(.+)$/i.exec(token)
    if (after !== null && isDate(cleanValue(after[1]))) {
      parsed.after = cleanValue(after[1])
      continue
    }
    const before = /^before:(.+)$/i.exec(token)
    if (before !== null && isDate(cleanValue(before[1]))) {
      parsed.before = cleanValue(before[1])
      continue
    }
    const date = /^date:(.+)$/i.exec(token)
    if (date !== null && isDate(cleanValue(date[1]))) {
      parsed.date = cleanValue(date[1])
      continue
    }
    const has = /^has:(highlight|annotation|annotations|note|notes|image|images)$/i.exec(token)
    if (has !== null) {
      if (/^note/i.test(has[1])) parsed.hasNote = true
      else if (/^image/i.test(has[1])) parsed.hasImage = true
      else parsed.hasHighlight = true
      continue
    }
    text.push(token)
  }

  parsed.text = text.join(' ').trim()
  return parsed
}

export function queryTerms(parsed) {
  const terms = []
  for (const term of String(parsed?.text ?? '').split(/\s+/)) {
    const value = term.replace(/^["']|["']$/g, '').trim()
    if (value !== '' && !terms.includes(value)) terms.push(value)
  }
  return terms
}

/**
 * Return a short plain-text window around the first matched term. The UI
 * escapes this text; it is not HTML and must never be injected as markup.
 */
export function makeSnippet(text, terms, maxLength = 180) {
  const normalized = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (normalized === '') return ''
  const haystack = normalized.toLowerCase()
  let index = -1
  for (const term of terms) {
    const candidate = String(term ?? '').toLowerCase()
    if (candidate === '') continue
    const found = haystack.indexOf(candidate)
    if (found !== -1 && (index === -1 || found < index)) index = found
  }
  if (index === -1) {
    return normalized.length > maxLength ? `${normalized.slice(0, maxLength).trimEnd()}…` : normalized
  }
  const before = Math.floor(maxLength * 0.38)
  const start = Math.max(0, index - before)
  const end = Math.min(normalized.length, start + maxLength)
  const prefix = start > 0 ? '…' : ''
  const suffix = end < normalized.length ? '…' : ''
  return `${prefix}${normalized.slice(start, end)}${suffix}`
}