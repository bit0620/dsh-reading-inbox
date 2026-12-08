const HEADING_RE = /^(#{1,6})\s+(.*?)\s*#*\s*$/
const FENCE_RE = /^\s*(`{3,}|~{3,})(.*)$/
const HR_RE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/
const TABLE_SEPARATOR_RE = /^\s*\|?[\s:|-]+\|?\s*$/
const CJK_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u

const MAX_BLOCK_CHARS = 20_000
const MAX_TERM_LENGTH = 64

const STOPWORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'what', 'how', 'why', 'which', 'who', 'when', 'where', 'of', 'to', 'in',
  'on', 'at', 'and', 'or', 'for', 'with', 'about', 'my', 'me', 'i', 'you',
  'we', 'it', 'this', 'that', 'these', 'those', 'do', 'does', 'did', 'can',
  'could', 'should', 'would', 'please', 'tell', 'give', 'find', 'show', 'say',
  '哪些', '什么', '怎么', '如何', '为何', '为什么', '是否', '可以', '需要',
  '关于', '请', '帮', '帮我', '告诉', '我', '我的', '的', '了', '吗', '呢',
  '与', '和', '及', '或', '以及', '这个', '那个', '这些', '那些', '一下',
])

const CJK_STOP_CHARS = new Set([...STOPWORDS].filter(word => CJK_RE.test(word)).join(''))

const ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
}

function wellFormedText(value) {
  const text = String(value ?? '')
  return typeof text.toWellFormed === 'function' ? text.toWellFormed() : text
}

function decodeEntities(value) {
  return value.replace(/&(#x?[a-f0-9]+|[a-z]+);/gi, (match, code) => {
    if (code[0] === '#') {
      const hex = code[1]?.toLowerCase() === 'x'
      const number = Number.parseInt(hex ? code.slice(2) : code.slice(1), hex ? 16 : 10)
      if (Number.isFinite(number) && number > 0 && number <= 0x10ffff && (number < 0xd800 || number > 0xdfff)) {
        try {
          return String.fromCodePoint(number)
        } catch {
          return match
        }
      }
      return match
    }
    return ENTITIES[code.toLowerCase()] ?? match
  })
}

function collapseWhitespace(value) {
  return wellFormedText(value).replace(/\s+/g, ' ').trim()
}

/**
 * Pull inline code spans out before any Markdown/HTML cleanup so generic
 * syntax such as `Array<T>` or `x < y` survives exactly as the reader shows it.
 */
function protectCodeSpans(text) {
  const store = []
  let output = ''
  let index = 0
  while (index < text.length) {
    if (text[index] !== '`') {
      output += text[index]
      index += 1
      continue
    }
    let run = 0
    while (index + run < text.length && text[index + run] === '`') run += 1
    const fence = '`'.repeat(run)
    const close = text.indexOf(fence, index + run)
    if (close === -1) {
      output += fence
      index += run
      continue
    }
    const token = `\u0000C${store.length}\u0000`
    store.push(text.slice(index + run, close))
    output += token
    index = close + run
  }
  return { text: output, store }
}

function restoreCodeSpans(text, store) {
  let output = text
  for (let index = 0; index < store.length; index += 1) {
    output = output.split(`\u0000C${index}\u0000`).join(store[index])
  }
  return output
}

/**
 * Read `[label](target)` / `[label][ref]` starting at a `[`. The scanner is
 * bounded so hostile input with thousands of unmatched brackets stays linear.
 */
function readBracketLink(text, start) {
  let index = start + 1
  let depth = 1
  const bracketLimit = start + 2_000
  while (index < text.length && index <= bracketLimit) {
    const char = text[index]
    if (char === '\\') {
      index += 2
      continue
    }
    if (char === '[') depth += 1
    else if (char === ']') {
      depth -= 1
      if (depth === 0) break
    }
    index += 1
  }
  if (index >= text.length || depth !== 0) return null
  const label = text.slice(start + 1, index)
  const after = index + 1
  if (text[after] === '(') {
    const parenLimit = after + 2_000
    let cursor = after + 1
    let parens = 1
    let quote = ''
    while (cursor < text.length && cursor <= parenLimit) {
      const char = text[cursor]
      if (char === '\\') {
        cursor += 2
        continue
      }
      if (quote !== '') {
        if (char === quote) quote = ''
        cursor += 1
        continue
      }
      if (char === '"' || char === "'") {
        quote = char
        cursor += 1
        continue
      }
      if (char === '(') parens += 1
      else if (char === ')') {
        parens -= 1
        if (parens === 0) return { label, end: cursor + 1 }
      }
      cursor += 1
    }
    return null
  }
  if (text[after] === '[') {
    const close = text.indexOf(']', after + 1)
    if (close === -1 || close - after > 2_000) return null
    return { label, end: close + 1 }
  }
  return null
}

function stripMarkdownLinks(text) {
  let output = ''
  let index = 0
  const lastBracket = text.lastIndexOf(']')
  const lastParen = text.lastIndexOf(')')
  while (index < text.length) {
    const char = text[index]
    if (char === '[' && lastBracket >= index) {
      if (lastParen < index) {
        output += text.slice(index)
        break
      }
      const link = readBracketLink(text, index)
      if (link !== null) {
        output += stripMarkdownLinks(link.label)
        index = link.end
        continue
      }
    }
    if (char === '!' && text[index + 1] === '[' && lastBracket > index) {
      const link = readBracketLink(text, index + 1)
      if (link !== null) {
        output += ' '
        index = link.end
        continue
      }
    }
    output += char
    index += 1
  }
  return output
}

function findHtmlTagEnd(text, start) {
  let index = start + 1
  if (index >= text.length) return -1
  if (text[index] === '/') index += 1
  if (!/[A-Za-z]/.test(text[index] ?? '')) return -1
  while (index < text.length && /[A-Za-z0-9-]/.test(text[index])) index += 1
  const afterName = text[index] ?? ''
  if (afterName !== '>' && afterName !== '/' && !/\s/.test(afterName)) return -1
  const limit = Math.min(text.length, start + 500)
  while (index < limit) {
    const char = text[index]
    if (char === '>') return index
    if (char === '<') return -1
    index += 1
  }
  return -1
}

function stripHtmlTags(text) {
  let output = ''
  let index = 0
  const lastTagEnd = text.lastIndexOf('>')
  while (index < text.length) {
    if (text[index] === '<' && lastTagEnd > index) {
      const end = findHtmlTagEnd(text, index)
      if (end !== -1) {
        output += ' '
        index = end + 1
        continue
      }
    }
    output += text[index]
    index += 1
  }
  return output
}

/**
 * Strip inline Markdown so evidence text matches the reader's rendered text.
 * Images are dropped because they contribute no text to the rendered article.
 */
export function cleanInlineMarkdown(value) {
  let text = String(value ?? '').replace(/\r\n?/g, '\n')
  if (text.length > MAX_BLOCK_CHARS * 2) text = text.slice(0, MAX_BLOCK_CHARS * 2)
  text = text.replace(/^[ \t]*(?:>[ \t]*)+/gm, '')
  text = text.replace(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+/gm, '')

  const protectedCode = protectCodeSpans(text)
  text = stripMarkdownLinks(protectedCode.text)
  text = text.replace(/<(https?:\/\/[^\s<>]+)>/g, '$1')
  text = stripHtmlTags(text)

  text = text.replace(/\*\*([\s\S]+?)\*\*/g, '$1')
  text = text.replace(/(^|[^A-Za-z0-9_])__([\s\S]+?)__(?=[^A-Za-z0-9_]|$)/g, '$1$2')
  text = text.replace(/(^|[^*])\*(?!\s)([^*\n]+?)\*(?!\*)/g, '$1$2')
  text = text.replace(/(^|[^A-Za-z0-9_])_(?!_)([^_\n]+?)_(?![A-Za-z0-9_])/g, '$1$2')
  text = text.replace(/~~([\s\S]+?)~~/g, '$1')
  text = text.replace(/\|/g, ' ')
  text = decodeEntities(text)
  text = restoreCodeSpans(text, protectedCode.store)
  return collapseWhitespace(text)
}

function meaningfulCharCount(value) {
  return (String(value ?? '').match(/[\p{L}\p{N}]/gu) ?? []).length
}

function splitLongBlock(value, maxChars = MAX_BLOCK_CHARS) {
  const text = String(value ?? '')
  if (text.length <= maxChars) return [text]
  const chunks = []
  let rest = text
  while (rest.length > maxChars) {
    let cut = maxChars
    for (let index = maxChars - 1; index > maxChars * 0.4; index -= 1) {
      if (/[。！？.!?；;\n]/.test(rest[index])) {
        cut = index + 1
        break
      }
    }
    chunks.push(rest.slice(0, cut))
    rest = rest.slice(cut)
  }
  if (rest !== '') chunks.push(rest)
  return chunks
}

function pushBlock(blocks, raw, heading, options = {}) {
  const maxBlocks = options.maxBlocks ?? 1_200
  const rawChunks = splitLongBlock(raw)
  for (const rawChunk of rawChunks) {
    if (blocks.length >= maxBlocks) return
    const cleaned = options.code ? collapseWhitespace(rawChunk) : cleanInlineMarkdown(rawChunk)
    if (meaningfulCharCount(cleaned) < 2) continue
    blocks.push({
      text: cleaned,
      heading,
      code: options.code === true,
    })
  }
}

/**
 * Split Markdown into readable blocks while tracking the heading path. Fenced
 * code is kept as its own block because technical answers often live in code.
 */
export function extractParagraphs(markdown, options = {}) {
  const maxBlocks = Math.max(1, Math.min(10_000, Number(options.maxBlocks) || 1_200))
  const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n')
  const blocks = []
  const headingStack = []
  let buffer = []
  let inFence = false
  let fenceLines = []

  const heading = () => headingStack.join(' > ')

  const flush = () => {
    if (buffer.length === 0) return
    pushBlock(blocks, buffer.join('\n'), heading(), { maxBlocks })
    buffer = []
  }

  for (const line of lines) {
    if (blocks.length >= maxBlocks) break
    const fence = FENCE_RE.exec(line)
    if (fence !== null) {
      if (!inFence) {
        flush()
        inFence = true
        fenceLines = []
      } else {
        inFence = false
        pushBlock(blocks, fenceLines.join('\n'), heading(), { code: true, maxBlocks })
        fenceLines = []
      }
      continue
    }
    if (inFence) {
      fenceLines.push(line)
      continue
    }
    const headingMatch = HEADING_RE.exec(line)
    if (headingMatch !== null) {
      flush()
      const level = headingMatch[1].length
      while (headingStack.length >= level) headingStack.pop()
      const title = cleanInlineMarkdown(headingMatch[2])
      if (title !== '') headingStack.push(title)
      continue
    }
    if (line.trim() === '' || HR_RE.test(line) || TABLE_SEPARATOR_RE.test(line)) {
      flush()
      continue
    }
    if (/^\s*<[^>]+>\s*$/.test(line)) {
      flush()
      continue
    }
    buffer.push(line)
  }
  flush()
  if (inFence && fenceLines.length > 0 && blocks.length < maxBlocks) {
    pushBlock(blocks, fenceLines.join('\n'), heading(), { code: true, maxBlocks })
  }
  return blocks
}

function isCjkFiller(chunk) {
  return Array.from(chunk).every(char => CJK_STOP_CHARS.has(char))
}

/**
 * Turn a question into comparable terms: Latin words stay whole, CJK runs
 * become bigrams so a question phrased differently from the article still hits.
 */
export function matchTerms(text) {
  const chunks = String(text ?? '').toLowerCase().match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+|[a-z0-9][a-z0-9_'-]*/gu) ?? []
  const terms = []
  const seen = new Set()
  const add = value => {
    let term = value.trim()
    if (term === '' || STOPWORDS.has(term) || seen.has(term)) return
    if (term.length > MAX_TERM_LENGTH) term = term.slice(0, MAX_TERM_LENGTH)
    if (seen.has(term)) return
    seen.add(term)
    terms.push(term)
  }
  for (const chunk of chunks) {
    if (CJK_RE.test(chunk)) {
      if (STOPWORDS.has(chunk) || isCjkFiller(chunk)) continue
      const chars = Array.from(chunk)
      if (chars.length === 1) add(chunk)
      else for (let index = 0; index < chars.length - 1; index += 1) add(chars[index] + chars[index + 1])
    } else {
      add(chunk)
    }
  }
  return terms.slice(0, 32)
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const TERM_PATTERN_CACHE = new Map()

function latinTermPattern(term) {
  let pattern = TERM_PATTERN_CACHE.get(term)
  if (pattern === undefined) {
    pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(term)}(?=[^a-z0-9]|$)`, 'g')
    if (TERM_PATTERN_CACHE.size > 200) TERM_PATTERN_CACHE.clear()
    TERM_PATTERN_CACHE.set(term, pattern)
  }
  return pattern
}

/**
 * Find one occurrence. Latin terms must stand as whole words so a short query
 * like "ai" does not match "said" or "maintain"; CJK terms match as substrings
 * because Chinese prose has no word separators.
 */
function findOccurrence(haystack, term, fromIndex = 0) {
  if (!/^[a-z0-9]/i.test(term)) return haystack.indexOf(term, fromIndex)
  const pattern = latinTermPattern(term)
  pattern.lastIndex = 0
  let match
  while ((match = pattern.exec(haystack)) !== null) {
    const found = match.index + match[1].length
    if (found >= fromIndex) return found
    pattern.lastIndex = match.index + 1
  }
  return -1
}

function findFirstTermIndex(haystack, terms) {
  let best = -1
  for (const term of terms) {
    if (term === '') continue
    const found = findOccurrence(haystack, term)
    if (found !== -1 && (best === -1 || found < best)) best = found
  }
  return best
}

function countOccurrences(haystack, term) {
  let count = 0
  let index = 0
  while (count < 3) {
    const found = findOccurrence(haystack, term, index)
    if (found === -1) break
    count += 1
    index = found + term.length
  }
  return count
}

export function scoreTerms(text, terms) {
  const haystack = String(text ?? '').toLowerCase()
  if (haystack === '') return 0
  let score = 0
  for (const term of terms) {
    if (term === '') continue
    const count = countOccurrences(haystack, term)
    if (count === 0) continue
    const weight = /^[a-z0-9]/i.test(term)
      ? (term.length >= 5 ? 1.6 : term.length >= 3 ? 1.2 : 0.8)
      : 1
    score += count * weight
  }
  return score
}

function roundScore(value) {
  return Math.round(value * 100) / 100
}

function normalizeForMatch(value) {
  return collapseWhitespace(value).toLowerCase()
}

function codePointIndexFromUtf16(value, utf16Index) {
  return Array.from(value.slice(0, Math.max(0, utf16Index))).length
}

function excerptText(text, terms, maxChars = 900) {
  const normalized = collapseWhitespace(text)
  const chars = Array.from(normalized)
  if (chars.length <= maxChars) return normalized
  const haystack = normalized.toLowerCase()
  const found = findFirstTermIndex(haystack, terms)
  let index = found === -1 ? 0 : codePointIndexFromUtf16(normalized, found)
  let start = Math.max(0, index - Math.floor(maxChars * 0.25))
  if (start > 0) {
    const space = chars.indexOf(' ', start)
    if (space !== -1 && space < start + 60) start = space + 1
  }
  const end = Math.min(chars.length, start + maxChars)
  return `${start > 0 ? '…' : ''}${chars.slice(start, end).join('')}${end < chars.length ? '…' : ''}`
}

function quoteForLink(text, terms, maxChars = 80) {
  const normalized = wellFormedText(collapseWhitespace(text)).replace(/^…|…$/g, '')
  if (normalized === '') return ''
  const haystack = normalized.toLowerCase()
  const found = findFirstTermIndex(haystack, terms)
  const chars = Array.from(normalized)
  const index = found === -1 ? 0 : codePointIndexFromUtf16(normalized, found)
  const start = index === -1 ? 0 : Math.max(0, index - 20)
  return chars.slice(start, start + maxChars).join('')
}

function annotationBrief(annotation) {
  return {
    annotationId: String(annotation.id ?? annotation.annotationId ?? ''),
    quote: collapseWhitespace(annotation.quote ?? '').slice(0, 500),
    note: collapseWhitespace(annotation.note ?? '').slice(0, 800),
    color: String(annotation.color ?? 'yellow'),
  }
}

function quoteCoveredNormalized(paragraphNorm, quoteNorm) {
  if (quoteNorm.length < 8) return false
  return paragraphNorm.includes(quoteNorm.slice(0, Math.min(quoteNorm.length, 160)))
}

function dedupeKey(text) {
  return normalizeForMatch(text).replace(/[\s\p{P}\p{S}]+/gu, '')
}

function mergeAnnotations(target, incoming) {
  const byId = new Map()
  for (const annotation of [...(target ?? []), ...(incoming ?? [])]) {
    const id = annotation.annotationId
    if (id !== undefined && id !== '' && !byId.has(id)) byId.set(id, annotation)
  }
  return [...byId.values()].slice(0, 3)
}

/**
 * Rank paragraphs and annotations inside one clip. Pure so the ranking rules
 * can be tested without touching disk.
 */
export function rankEvidenceForClip({ meta, paragraphs, annotations = [], terms }) {
  const clip = {
    clipId: String(meta.id ?? ''),
    title: String(meta.title ?? ''),
    site: String(meta.site ?? ''),
    url: String(meta.url ?? ''),
  }
  const usableAnnotations = annotations.filter(annotation =>
    annotation !== null && typeof annotation === 'object' && annotation.status !== 'stale')
  const scoredAnnotations = usableAnnotations.map(annotation => ({
    annotation,
    quoteNorm: normalizeForMatch(annotation.quote),
    quoteScore: scoreTerms(annotation.quote, terms),
    noteScore: scoreTerms(annotation.note, terms),
  }))
  const titleScore = scoreTerms(meta.title, terms)
  const paragraphItems = []
  const attached = new Set()

  for (const paragraph of paragraphs) {
    const textScore = scoreTerms(paragraph.text, terms)
    const headingScore = scoreTerms(paragraph.heading, terms)
    if (textScore <= 0 && headingScore <= 0) continue
    const paragraphNorm = normalizeForMatch(paragraph.text)
    let boost = 0
    const matched = []
    for (const scored of scoredAnnotations) {
      if (!quoteCoveredNormalized(paragraphNorm, scored.quoteNorm)) continue
      matched.push(scored.annotation)
      if (scored.noteScore > 0) boost = Math.max(boost, 2.5)
      if (scored.quoteScore > 0) boost = Math.max(boost, 1)
      boost = Math.max(boost, 1.5)
    }
    const score = textScore + headingScore * 0.8 + titleScore * 0.5 + boost
    for (const annotation of matched) attached.add(String(annotation.id ?? annotation.annotationId ?? ''))
    paragraphItems.push({
      kind: 'paragraph',
      ...clip,
      heading: String(paragraph.heading ?? ''),
      code: paragraph.code === true,
      text: excerptText(paragraph.text, terms),
      quote: quoteForLink(paragraph.text, terms),
      score: roundScore(score),
      annotations: matched.slice(0, 3).map(annotationBrief),
    })
  }

  // A title-only match still deserves one excerpt, otherwise an article whose
  // paragraphs paraphrase its title would silently return no evidence.
  if (paragraphItems.length === 0 && titleScore > 0 && paragraphs.length > 0) {
    const first = paragraphs.find(paragraph => paragraph.text !== '')
    if (first !== undefined) {
      paragraphItems.push({
        kind: 'paragraph',
        ...clip,
        heading: String(first.heading ?? ''),
        code: first.code === true,
        text: excerptText(first.text, terms),
        quote: quoteForLink(first.text, terms),
        score: roundScore(titleScore * 0.5),
        annotations: [],
      })
    }
  }

  const annotationItems = []
  for (const scored of scoredAnnotations) {
    const annotation = scored.annotation
    const id = String(annotation.id ?? annotation.annotationId ?? '')
    if (id === '' || attached.has(id)) continue
    const quote = collapseWhitespace(annotation.quote ?? '')
    const note = collapseWhitespace(annotation.note ?? '')
    if (scored.quoteScore <= 0 && scored.noteScore <= 0) continue
    // When only the note matched, quoting the unrelated article passage would
    // mislead the model; show the note itself as the evidence text.
    const primary = scored.quoteScore > 0 ? quote : note
    annotationItems.push({
      kind: 'annotation',
      ...clip,
      heading: '',
      code: false,
      text: excerptText(primary || quote || note, terms),
      quote: quoteForLink(quote || note, terms),
      annotationId: id,
      score: roundScore(scored.quoteScore + scored.noteScore + 2 + (note !== '' ? 1 : 0)),
      annotations: [annotationBrief(annotation)],
    })
  }

  paragraphItems.sort((a, b) => b.score - a.score)
  annotationItems.sort((a, b) => b.score - a.score)
  return {
    paragraphItems: paragraphItems.slice(0, 80),
    annotationItems: annotationItems.slice(0, 2),
  }
}

function itemCharWeight(item) {
  let annotationChars = 0
  for (const annotation of item.annotations ?? []) {
    annotationChars += String(annotation.quote ?? '').length + String(annotation.note ?? '').length + 40
  }
  const text = String(item.text ?? '').length
  return text * 2
    + String(item.quote ?? '').length
    + annotationChars
    + String(item.title ?? '').length
    + String(item.site ?? '').length
    + 160
}

/**
 * Sort, deduplicate and enforce the per-call limit and character budget.
 */
export function packEvidence(items, options = {}) {
  const limit = Math.max(1, Math.min(20, Number(options.limit) || 8))
  const maxChars = Math.max(500, Math.min(20_000, Number(options.maxChars) || 6000))
  const weightOf = typeof options.weightOf === 'function' ? options.weightOf : itemCharWeight
  const ordered = [...items].sort((a, b) => {
    const byScore = (Number(b.score) || 0) - (Number(a.score) || 0)
    if (byScore !== 0) return byScore
    if (a.kind !== b.kind) return a.kind === 'paragraph' ? -1 : 1
    return String(a.title ?? '').localeCompare(String(b.title ?? ''), 'zh-CN')
  })

  const unique = []
  const byKey = new Map()
  for (const item of ordered) {
    const key = dedupeKey(item.text)
    if (key === '') continue
    const existing = byKey.get(key)
    if (existing !== undefined) {
      existing.annotations = mergeAnnotations(existing.annotations, item.annotations)
      continue
    }
    byKey.set(key, item)
    unique.push(item)
  }

  const picked = []
  let totalChars = 0
  let clipped = false
  for (const item of unique) {
    if (picked.length >= limit) {
      clipped = true
      break
    }
    const weight = weightOf(item)
    if (totalChars + weight > maxChars) {
      clipped = true
      continue
    }
    picked.push(item)
    totalChars += weight
  }
  return { items: picked, totalChars, clipped }
}

function escapeCitationText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .replace(/`/g, '\\`')
}

/**
 * Build the relative inbox deep link used by tool output and the web UI.
 * Annotation links jump to one highlight; paragraph evidence carries the quote
 * so the reader can scroll back to the matched passage.
 */
export function clipDeepLink(clipId, { quote = '', annotationId = '' } = {}) {
  const encode = value => encodeURIComponent(wellFormedText(value))
  const id = encode(clipId)
  if (id === '') return ''
  if (wellFormedText(annotationId) !== '') {
    return `/dsh-reading-inbox/?open=${id}&annotation=${encode(annotationId)}`
  }
  if (wellFormedText(quote) !== '') {
    return `/dsh-reading-inbox/?open=${id}&quote=${encode(quote)}`
  }
  return `/dsh-reading-inbox/?open=${id}`
}

export function buildCitation(item) {
  const text = escapeCitationText(String(item.text ?? '').replace(/\r\n?/g, '\n')).replace(/\n/g, '\n> ')
  const title = escapeCitationText(collapseWhitespace(item.title ?? ''))
  const site = escapeCitationText(collapseWhitespace(item.site ?? ''))
  const source = site !== '' ? `《${title}》 · ${site}` : `《${title}》`
  const lines = [`> ${text}`, '>', `> — ${source}`]
  if (item.kind === 'annotation') {
    for (const annotation of item.annotations ?? []) {
      const note = collapseWhitespace(annotation.note ?? '')
      if (note !== '') lines.push(`> 批注：${escapeCitationText(note)}`)
    }
  }
  lines.push(`> ${item.deepLink ?? ''}`)
  return lines.join('\n')
}
