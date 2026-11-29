const MAX_QUOTE_CHARS = 2_000
const MAX_NOTE_CHARS = 2_000
const CONTEXT_CHARS = 32
const MAX_OCCURRENCES = 100

export const ANNOTATION_COLORS = ['yellow', 'green', 'blue', 'red']

export function normalizeQuote(value) {
  return String(value ?? '').trim().slice(0, MAX_QUOTE_CHARS)
}

/**
 * Agent tools read Markdown, not rendered text. If a model quotes a passage
 * with **bold**, a [link](url), inline code, or a list marker, the exact quote
 * will not exist in the article's rendered text. This produces a plain-text
 * fallback that still matches the visible sentence.
 */
export function plainQuote(value) {
  return String(value ?? '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`+([^`]+)`+/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/_([^_\n]+)_/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/^\s{0,3}(?:#{1,6}\s+|>\s?|(?:[-*+]|\d+\.)\s+)/gm, '')
    .trim()
    .slice(0, MAX_QUOTE_CHARS)
}

export function normalizeNote(value) {
  return String(value ?? '').trim().slice(0, MAX_NOTE_CHARS)
}

export function normalizeColor(value) {
  return ANNOTATION_COLORS.includes(value) ? value : 'yellow'
}

function codePoints(text) {
  return Array.from(String(text ?? ''))
}

function validRange(start, end, length) {
  return Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end > start && end <= length
}

function utf16IndexToCodePoint(text, index) {
  let count = 0
  for (let i = 0; i < index; i += 1) {
    const code = text.charCodeAt(i)
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < index) i += 1
    count += 1
  }
  return count
}

function commonPrefixLength(a, b) {
  const left = codePoints(a)
  const right = codePoints(b)
  const limit = Math.min(left.length, right.length)
  let index = 0
  while (index < limit && left[index] === right[index]) index += 1
  return index
}

function commonSuffixLength(a, b) {
  const left = codePoints(a)
  const right = codePoints(b)
  const limit = Math.min(left.length, right.length)
  let index = 0
  while (index < limit && left[left.length - 1 - index] === right[right.length - 1 - index]) index += 1
  return index
}

function contextOf(chars, start, end) {
  return {
    prefix: chars.slice(Math.max(0, start - CONTEXT_CHARS), start).join(''),
    suffix: chars.slice(end, end + CONTEXT_CHARS).join(''),
  }
}

function occurrences(text, quote) {
  const found = []
  let from = 0
  while (found.length < MAX_OCCURRENCES) {
    const index = text.indexOf(quote, from)
    if (index === -1) break
    const start = utf16IndexToCodePoint(text, index)
    found.push({ start, end: start + codePoints(quote).length })
    from = index + Math.max(1, quote.length)
  }
  return found
}

function chooseOccurrence(chars, text, quote, annotation) {
  const candidates = occurrences(text, quote)
  if (candidates.length === 0) return null
  const hint = Number.isInteger(annotation.startOffset) ? annotation.startOffset : -1
  let best = null
  for (const candidate of candidates) {
    const around = contextOf(chars, candidate.start, candidate.end)
    const score =
      (annotation.prefix ? commonSuffixLength(annotation.prefix, around.prefix) : 0) +
      (annotation.suffix ? commonPrefixLength(annotation.suffix, around.suffix) : 0)
    const distance = hint >= 0 ? Math.abs(candidate.start - hint) : 0
    if (
      best === null ||
      score > best.score ||
      (score === best.score && distance < best.distance)
    ) {
      best = { ...candidate, score, distance }
    }
  }
  return best
}

/**
 * Return an annotation with offsets resolved against the current article text.
 * Stored offsets are a hint; quote + prefix/suffix is the source of truth when
 * the article has been re-extracted. A missing quote yields status "stale"
 * instead of silently highlighting the wrong text.
 */
export function resolveAnnotation(text, annotation) {
  const chars = codePoints(text)
  const quote = normalizeQuote(annotation?.quote)
  const start = annotation?.startOffset
  const end = annotation?.endOffset

  if (quote === '') {
    if (validRange(start, end, chars.length)) {
      const fallback = chars.slice(start, end).join('')
      if (fallback !== '') {
        const around = contextOf(chars, start, end)
        return {
          ...annotation,
          quote: fallback,
          ...around,
          startOffset: start,
          endOffset: end,
          status: 'active',
        }
      }
    }
    return { ...annotation, startOffset: -1, endOffset: -1, status: 'stale' }
  }

  if (validRange(start, end, chars.length) && chars.slice(start, end).join('') === quote) {
    const around = contextOf(chars, start, end)
    return { ...annotation, ...around, startOffset: start, endOffset: end, status: 'active' }
  }

  const match = chooseOccurrence(chars, String(text), quote, annotation)
  if (match === null) {
    return { ...annotation, startOffset: -1, endOffset: -1, status: 'stale' }
  }
  const around = contextOf(chars, match.start, match.end)
  return { ...annotation, ...around, startOffset: match.start, endOffset: match.end, status: 'active' }
}

/**
 * Validate a user/agent supplied quote or offset pair and compute the context
 * that will be persisted. Throws when the quote cannot be located, so the UI
 * never stores an annotation that cannot be rendered.
 */
export function buildAnnotationAnchor(text, input = {}) {
  const chars = codePoints(text)
  const quote = normalizeQuote(input.quote)
  const hintStart = Number.isInteger(input.startOffset) ? input.startOffset : -1
  const hintEnd = Number.isInteger(input.endOffset) ? input.endOffset : -1

  let resolved
  if (quote === '') {
    if (!validRange(hintStart, hintEnd, chars.length)) {
      throw new Error('需要 quote，或有效的 startOffset/endOffset')
    }
    const selected = chars.slice(hintStart, hintEnd).join('')
    if (selected.trim() === '') throw new Error('选区为空')
    resolved = { start: hintStart, end: hintEnd, quote: selected }
  } else if (validRange(hintStart, hintEnd, chars.length) && chars.slice(hintStart, hintEnd).join('') === quote) {
    resolved = { start: hintStart, end: hintEnd, quote }
  } else {
    const attempts = [quote, plainQuote(quote)]
      .filter((value, index, values) => value !== '' && values.indexOf(value) === index)
    let match = null
    let matchedQuote = quote
    for (const attempt of attempts) {
      if (validRange(hintStart, hintEnd, chars.length) && chars.slice(hintStart, hintEnd).join('') === attempt) {
        match = { start: hintStart, end: hintEnd }
        matchedQuote = attempt
        break
      }
      const found = chooseOccurrence(chars, String(text), attempt, {
        quote: attempt,
        prefix: input.prefix,
        suffix: input.suffix,
        startOffset: hintStart,
      })
      if (found !== null) {
        match = found
        matchedQuote = attempt
        break
      }
    }
    if (match === null) throw new Error('找不到引文；文章可能已更新')
    resolved = { start: match.start, end: match.end, quote: matchedQuote }
  }

  const around = contextOf(chars, resolved.start, resolved.end)
  return {
    quote: resolved.quote,
    startOffset: resolved.start,
    endOffset: resolved.end,
    prefix: around.prefix,
    suffix: around.suffix,
  }
}

export function resolveAnnotations(text, annotations = []) {
  return (Array.isArray(annotations) ? annotations : [])
    .filter(annotation => annotation !== null && typeof annotation === 'object' && typeof annotation.id === 'string')
    .map(annotation => resolveAnnotation(text, annotation))
}
