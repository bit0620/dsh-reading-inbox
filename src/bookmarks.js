import { parseHTML } from 'linkedom'

export const MAX_BOOKMARKS = 500

function folderOf(anchor) {
  let list = anchor.closest('dl')
  while (list !== null) {
    const heading = list.previousElementSibling
    if (heading !== null && heading.tagName === 'H3') {
      return String(heading.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)
    }
    list = list.parentElement?.closest('dl') ?? null
  }
  return ''
}

/**
 * Parse a Netscape bookmark file (the HTML export used by Chrome, Edge,
 * Firefox and Safari) into URLs, titles and folder/tag hints. Only http(s)
 * links are kept; duplicates and missing hrefs are skipped, and the result is
 * capped so one import cannot flood the inbox.
 */
export function parseBookmarksHtml(html) {
  const source = String(html ?? '')
  if (source.trim() === '') return []
  const document = parseHTML(source).document
  if (document === null) return []
  const seen = new Set()
  const bookmarks = []
  for (const anchor of document.querySelectorAll('a')) {
    // Netscape bookmark files are parsed with their source attribute casing,
    // so exported HREF/TAGS attributes may not match the lowercase DOM API.
    const href = anchor.getAttribute('href') ?? anchor.getAttribute('HREF')
    if (typeof href !== 'string' || href.trim() === '') continue
    let url
    try {
      url = new URL(href.trim())
    } catch {
      continue
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') continue
    const key = url.toString()
    if (seen.has(key)) continue
    seen.add(key)
    const title = String(anchor.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 300)
    const folder = folderOf(anchor)
    const tags = [folder, ...String(anchor.getAttribute('tags') ?? anchor.getAttribute('TAGS') ?? '').split(',')]
      .map(value => value.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
    bookmarks.push({ url: key, title, tags })
    if (bookmarks.length >= MAX_BOOKMARKS) break
  }
  return bookmarks
}