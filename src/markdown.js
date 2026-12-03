import { Readability } from '@mozilla/readability'
import { dump as dumpYaml } from 'js-yaml'
import { parseHTML } from 'linkedom'
import { marked } from 'marked'
import sanitizeHtml from 'sanitize-html'
import TurndownService from 'turndown'
import { gfm } from 'turndown-plugin-gfm'

function escapeHtmlAttribute(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

function withBaseHref(html, baseUrl) {
  const base = `<base href="${escapeHtmlAttribute(baseUrl)}">`
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head([^>]*)>/i, `<head$1>${base}`)
  if (/<html[^>]*>/i.test(html)) return html.replace(/<html([^>]*)>/i, `<html$1><head>${base}</head>`)
  return `<!doctype html><html><head>${base}</head><body>${html}</body></html>`
}

function metaContent(document, selectors) {
  for (const selector of selectors) {
    const element = document.querySelector(selector)
    if (element === null) continue
    const value = element.getAttribute('content') ?? element.getAttribute('href') ?? element.textContent
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return ''
}

function absoluteUrl(value, baseUrl) {
  const raw = String(value ?? '').trim()
  if (raw === '') return ''
  if (raw.startsWith('#')) return raw
  try {
    return new URL(raw, baseUrl).toString()
  } catch {
    return ''
  }
}

function isSafeHref(value) {
  if (value.startsWith('#')) return true
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:'
  } catch {
    return false
  }
}

const LAZY_IMAGE_ATTRIBUTES = [
  'data-src',
  'data-actualsrc',
  'data-original',
  'data-lazy-src',
  'data-original-src',
  'data-url',
  'data-echo',
  'data-lazy',
]

// Placeholder files commonly used by lazy-loading libraries. A real URL is
// preferred through the data-* attributes when src points at one of these.
const PLACEHOLDER_IMAGE_PATTERN = /(?:^|[/_.-])(?:blank|spacer|loading|placeholder|transparent|grey|pixel)\.(?:gif|png|jpe?g|svg)(?:[?#]|$)/i
const GENERIC_LAZY_ATTRIBUTES = new Set(['data-url', 'data-echo', 'data-lazy'])
const MAX_PICTURE_SOURCES = 8

function looksLikeImageUrl(value) {
  try {
    const url = new URL(String(value), 'https://example.invalid/')
    return /\.(?:jpe?g|png|gif|webp|avif|svg|bmp|ico)(?:$|[?#])/i.test(url.pathname)
      || /(?:[?&](?:wx_fmt|format|fm|image|img|type)=)/i.test(url.search)
  } catch {
    return false
  }
}

function usableImageSource(value) {
  const text = String(value ?? '').trim()
  if (text === '' || /^data:/i.test(text)) return false
  if (/^(?:true|false|null|undefined|0|1)$/i.test(text)) return false
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(text)
  return scheme === null || /^https?:/i.test(text)
}

function plausibleImageUrl(value) {
  const text = String(value ?? '').trim()
  if (!usableImageSource(text)) return false
  if (/^(?:https?:)?\/\//i.test(text) || text.startsWith('/')) return true
  return text.includes('/') || /\.[a-z0-9]{2,5}(?:[?#]|$)/i.test(text)
}

function bestSrcsetUrl(value) {
  const entries = String(value ?? '').split(',').map(part => part.trim()).filter(Boolean)
  let bestWidth = -1
  let bestWidthUrl = ''
  let bestDensity = -1
  let bestDensityUrl = ''
  for (const entry of entries) {
    const [source, descriptor = ''] = entry.split(/\s+/)
    if (!plausibleImageUrl(source)) continue
    const width = /^(\d+)w$/i.exec(descriptor)
    if (width !== null) {
      if (Number(width[1]) >= bestWidth) {
        bestWidth = Number(width[1])
        bestWidthUrl = source
      }
      continue
    }
    const density = /^([\d.]+)x$/i.exec(descriptor)
    const score = density ? Number(density[1]) : 0
    if (score >= bestDensity) {
      bestDensity = score
      bestDensityUrl = source
    }
  }
  return bestWidthUrl !== '' ? bestWidthUrl : bestDensityUrl
}

function sourceFromImageNode(node) {
  const src = String(node.getAttribute?.('src') ?? '').trim()
  const lazyClass = /\blazy\b/i.test(String(node.getAttribute?.('class') ?? ''))
  if (!lazyClass && usableImageSource(src) && !PLACEHOLDER_IMAGE_PATTERN.test(src)) return src
  for (const attribute of LAZY_IMAGE_ATTRIBUTES) {
    const value = node.getAttribute?.(attribute)
    if (!plausibleImageUrl(value)) continue
    const text = String(value).trim()
    if (GENERIC_LAZY_ATTRIBUTES.has(attribute) && !looksLikeImageUrl(text)) continue
    return text
  }
  const srcset = bestSrcsetUrl(node.getAttribute?.('data-srcset') ?? node.getAttribute?.('srcset'))
  if (srcset !== '') return srcset
  const picture = node.closest?.('picture')
  if (picture !== undefined && picture !== null) {
    const sources = picture.querySelectorAll('source')
    const limit = Math.min(sources.length, MAX_PICTURE_SOURCES)
    for (let index = 0; index < limit; index += 1) {
      const source = sources[index]
      const candidate = bestSrcsetUrl(source.getAttribute?.('srcset') ?? source.getAttribute?.('data-srcset'))
      if (candidate !== '') return candidate
    }
  }
  return usableImageSource(src) ? src : ''
}

function isSingleImageElement(node) {
  if (node === null) return false
  const tag = String(node.tagName ?? '').toLowerCase()
  if (tag === 'img' || tag === 'picture') return sourceFromImageNode(node) !== ''
  const images = [...node.querySelectorAll?.('img') ?? []]
  if (images.length !== 1) return false
  if (sourceFromImageNode(images[0]) === '') return false
  return String(node.textContent ?? '').replace(/\s+/g, '') === ''
}

function isTinyOrHiddenImage(node) {
  const width = Number(node.getAttribute?.('width'))
  const height = Number(node.getAttribute?.('height'))
  if (Number.isFinite(width) && width > 0 && width <= 2) return true
  if (Number.isFinite(height) && height > 0 && height <= 2) return true
  const style = String(node.getAttribute?.('style') ?? '').toLowerCase()
  return style.includes('display:none') || style.includes('visibility:hidden')
}

function hoistStandaloneNoscriptImages(document) {
  const existingSources = new Set(
    [...document.querySelectorAll('img')]
      .filter(node => !node.closest?.('noscript'))
      .map(node => sourceFromImageNode(node))
      .filter(Boolean),
  )
  for (const noscript of [...document.querySelectorAll('noscript')]) {
    const images = [...noscript.querySelectorAll('img')].filter(image => !isTinyOrHiddenImage(image))
    if (images.length === 0) {
      noscript.remove()
      continue
    }
    // Readability already pairs one fallback image with a single preceding image.
    if (images.length === 1 && isSingleImageElement(noscript.previousElementSibling)) continue
    const additions = []
    for (const image of images) {
      const source = sourceFromImageNode(image)
      if (source === '' || PLACEHOLDER_IMAGE_PATTERN.test(source) || existingSources.has(source)) continue
      existingSources.add(source)
      additions.push({ source, alt: image.getAttribute?.('alt') })
    }
    if (additions.length > 0) {
      const wrapper = document.createElement('div')
      for (const item of additions) {
        const copy = document.createElement('img')
        copy.setAttribute('src', item.source)
        if (item.alt) copy.setAttribute('alt', item.alt)
        wrapper.appendChild(copy)
      }
      noscript.parentNode?.insertBefore(wrapper, noscript)
    }
    noscript.remove()
  }
}

function normalizeLazyImages(document) {
  for (const node of document.querySelectorAll('img')) {
    const source = sourceFromImageNode(node)
    // Keep a data: placeholder when no real candidate exists: Readability's
    // noscript handling uses the placeholder's presence to pair the fallback.
    if (source !== '') node.setAttribute('src', source)
  }
}

const SITE_CONTENT_PROFILES = [
  { hosts: ['mp.weixin.qq.com'], selectors: ['#js_content', '.rich_media_content'] },
  {
    hosts: ['www.zhihu.com', 'zhuanlan.zhihu.com'],
    selectors: ['.Post-RichTextContainer', '.RichText', '.Post-RichText'],
  },
  { hosts: ['blog.csdn.net'], selectors: ['#content_views', '.article_content'] },
  { hosts: ['juejin.cn'], selectors: ['#article-content', '.article-content'] },
  { hosts: ['www.jianshu.com'], selectors: ['article'] },
]

function applySiteContentRoot(document, url) {
  let hostname = ''
  try { hostname = new URL(url).hostname.toLowerCase() } catch { return }
  const profile = SITE_CONTENT_PROFILES.find(item => item.hosts.includes(hostname))
  if (profile === undefined) return
  for (const selector of profile.selectors) {
    const node = document.querySelector(selector)
    if (node === null) continue
    if (String(node.textContent ?? '').replace(/\s+/g, '').length < 80) continue
    const body = document.body
    if (body === null) return
    while (body.firstChild) body.removeChild(body.firstChild)
    body.appendChild(node)
    return
  }
}

function makeTurndown(baseUrl) {
  const turndown = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    bulletListMarker: '-',
    emDelimiter: '*',
  })
  turndown.use(gfm)
  turndown.remove(['script', 'style', 'noscript', 'iframe', 'form', 'button', 'input', 'select', 'textarea', 'svg', 'canvas'])

  turndown.addRule('absoluteLinks', {
    filter: 'a',
    replacement(content, node) {
      const href = absoluteUrl(node.getAttribute?.('href'), baseUrl)
      const text = content.trim()
      if (href === '' || !isSafeHref(href)) return text
      if (text === '') return ''
      return `[${text}](${href})`
    },
  })

  turndown.addRule('absoluteImages', {
    filter: 'img',
    replacement(_content, node) {
      const src = absoluteUrl(node.getAttribute?.('src') ?? node.getAttribute?.('data-src'), baseUrl)
      if (src === '' || !/^https?:/i.test(src)) return ''
      const alt = String(node.getAttribute?.('alt') ?? '').replace(/\s+/g, ' ').trim()
      const title = String(node.getAttribute?.('title') ?? '').trim()
      return `![${alt}](${src}${title === '' ? '' : ` "${title.replaceAll('"', '\\"')}"`})`
    },
  })

  return turndown
}

/**
 * Parse a simple YAML-style frontmatter block at the top of a Markdown note.
 * Supports scalar strings and inline arrays; unknown keys are ignored.
 */
export function parseFrontmatter(source) {
  const text = String(source ?? '')
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)
  if (match === null) return { data: {}, body: text }
  const data = {}
  for (const line of match[1].split(/\r?\n/)) {
    const pair = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line.trim())
    if (pair === null) continue
    let value = pair[2].trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (value.startsWith('[') && value.endsWith(']')) {
      value = value.slice(1, -1).split(',').map(item => item.trim().replace(/^["']|["']$/g, '')).filter(Boolean)
    }
    data[pair[1].toLowerCase()] = value
  }
  return { data, body: text.slice(match[0].length).trimStart() }
}

export function countWords(text) {
  const cjk = (text.match(/[぀-ヿ㐀-䶿一-鿿가-힯]/g) || []).length
  const latin = (text.replace(/[぀-ヿ㐀-䶿一-鿿가-힯]/g, ' ').match(/[A-Za-z0-9_]+/g) || []).length
  return { wordCount: cjk + latin, charCount: text.length, cjk }
}

function detectLanguage(document, text, cjk) {
  const declared = String(document?.documentElement?.getAttribute?.('lang') ?? '').trim().toLowerCase()
  if (declared !== '') return declared.split('-')[0]
  return cjk > 0 && cjk >= text.length * 0.05 ? 'zh' : 'en'
}

function cleanMarkdown(markdown) {
  return markdown
    .replace(/\]\((?:javascript|data|vbscript|file):[^)\s]*\)/gi, '](#)')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function clampText(value, maxLength) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim()
  return text.length > maxLength ? text.slice(0, maxLength) : text
}

export function htmlToMarkdown(html, baseUrl = '') {
  const document = parseHTML(`<!doctype html><html><body><div id="manual-root">${String(html ?? '')}</div></body></html>`).document
  const root = document.getElementById('manual-root')
  if (root === null) return ''
  return cleanMarkdown(makeTurndown(baseUrl).turndown(root.innerHTML))
}

/**
 * Turn raw HTML into a clean article: metadata, a Turndown Markdown body, and
 * a safe rendered HTML fragment. Readability runs on a fresh document so meta
 * extraction and the fallback path cannot see a half-mutated DOM.
 */
export function parseArticle(html, options = {}) {
  const url = options.url ?? 'https://example.invalid/'
  const maxMarkdownChars = options.maxMarkdownChars ?? 400_000
  const withBase = withBaseHref(String(html ?? ''), url)

  const metaDocument = parseHTML(withBase).document
  const metaTitle = metaContent(metaDocument, [
    'meta[property="og:title"]',
    'meta[name="twitter:title"]',
    'meta[name="title"]',
  ]) || String(metaDocument.title ?? '').trim()
  const byline = metaContent(metaDocument, [
    'meta[name="author"]',
    'meta[property="article:author"]',
    'meta[name="byl"]',
  ])
  const siteName = metaContent(metaDocument, [
    'meta[property="og:site_name"]',
    'meta[name="application-name"]',
  ]) || (() => {
    try { return new URL(url).hostname } catch { return '' }
  })()
  const published = metaContent(metaDocument, [
    'meta[property="article:published_time"]',
    'meta[name="date"]',
    'meta[name="pubdate"]',
    'meta[name="publishdate"]',
    'meta[name="dc.date"]',
  ])
  const keywords = metaContent(metaDocument, [
    'meta[name="keywords"]',
    'meta[name="news_keywords"]',
  ])
  const canonicalRaw = absoluteUrl(
    metaContent(metaDocument, ['link[rel="canonical"]']),
    url,
  )
  // A hostile page can put megabytes in <link rel=canonical>. Keep the URL
  // usable as a base, but do not persist an unbounded value.
  const canonical = canonicalRaw.length <= 2_048 ? canonicalRaw : ''

  // Relative links and images should survive the archive. Prefer the page's
  // declared canonical URL over the URL we happened to fetch through, so a
  // mirror/local server does not bake its own origin into the saved copy.
  const articleBase = canonical !== '' ? canonical : url
  const articleDocument = parseHTML(withBaseHref(String(html ?? ''), articleBase)).document
  applySiteContentRoot(articleDocument, url)
  hoistStandaloneNoscriptImages(articleDocument)
  normalizeLazyImages(articleDocument)
  let article = null
  try {
    article = new Readability(articleDocument, {
      charThreshold: 80,
      keepClasses: false,
      disableJSONLD: true,
    }).parse()
  } catch {
    article = null
  }

  const body = articleDocument.body
  const fallbackText = String(body?.textContent ?? '').replace(/\s+/g, ' ').trim()
  const contentHtml = article?.content ?? body?.innerHTML ?? ''
  const textContent = String(article?.textContent ?? fallbackText).replace(/\s+/g, ' ').trim()

  if (contentHtml.trim() === '' || textContent.length < 40) {
    return {
      ok: false,
      reason: '没有提取到正文。页面可能是登录页、SPA 或反爬页；请用浏览器打开后复制正文，或换一个来源。',
    }
  }

  const title = clampText(article?.title ?? metaTitle ?? '', 300) || (() => {
    try { return new URL(url).hostname } catch { return '未命名文章' }
  })()
  const turndown = makeTurndown(articleBase)
  let markdown = cleanMarkdown(
    turndown.turndown(contentHtml)
      .replace(/^#\s+.*\n+/, ''),
  )
  let truncated = false
  if (markdown.length > maxMarkdownChars) {
    markdown = `${markdown.slice(0, maxMarkdownChars)}\n\n> 内容过长，已截断。`
    truncated = true
  }

  const excerptSource = String(article?.excerpt ?? textContent).replace(/\s+/g, ' ').trim()
  const excerpt = excerptSource.length > 240 ? `${excerptSource.slice(0, 240)}…` : excerptSource
  const counts = countWords(textContent)
  const images = (markdown.match(/!\[[^\]]*\]\([^)]*\)/g) || []).length
  const keywordList = clampText(keywords, 1_000)
    .split(',')
    .map(value => clampText(value, 40))
    .filter(Boolean)
    .slice(0, 10)

  return {
    ok: true,
    title,
    byline: clampText(article?.byline ?? byline, 200),
    siteName: clampText(article?.siteName ?? siteName, 200),
    published: clampText(published, 64),
    excerpt,
    markdown,
    textContent,
    canonicalUrl: canonical,
    keywords: keywordList,
    wordCount: counts.wordCount,
    charCount: counts.charCount,
    lang: detectLanguage(articleDocument, textContent, counts.cjk),
    images,
    truncated,
  }
}

const RENDER_ALLOWED_TAGS = [
  'a', 'abbr', 'b', 'blockquote', 'br', 'caption', 'code', 'col', 'colgroup', 'dd', 'del',
  'details', 'div', 'dl', 'dt', 'em', 'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5',
  'h6', 'hr', 'i', 'img', 'ins', 'kbd', 'li', 'mark', 'ol', 'p', 'pre', 'q', 's', 'section',
  'small', 'span', 'strong', 'sub', 'summary', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th',
  'thead', 'tr', 'u', 'ul',
]

export function renderMarkdown(markdown) {
  const raw = marked.parse(String(markdown ?? ''), { gfm: true, breaks: false, async: false })
  return sanitizeHtml(raw, {
    allowedTags: RENDER_ALLOWED_TAGS,
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'loading'],
      code: ['class'],
      th: ['align'],
      td: ['align'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: { img: ['http', 'https'] },
    transformTags: {
      a: (tagName, attribs) => ({
        tagName,
        attribs: {
          ...attribs,
          target: '_blank',
          rel: 'noopener noreferrer',
        },
      }),
      img: (tagName, attribs) => ({
        tagName,
        attribs: { ...attribs, loading: 'lazy' },
      }),
    },
  })
}

export function exportMarkdown(meta, body, annotations = [], note = '') {
  const frontmatter = dumpYaml({
    title: meta.title,
    url: meta.url,
    site: meta.site,
    author: meta.author,
    published: meta.published,
    clipped: meta.clippedAt,
    tags: meta.tags,
  }, {
    lineWidth: 120,
    noRefs: true,
    quotingType: '"',
  }).trimEnd()
  const safeTitle = String(meta.title ?? '').replaceAll('\n', ' ').trim()
  const source = meta.author
    ? `> 来源：[${meta.site || meta.url}](${meta.url}) · ${meta.author}`
    : `> 来源：[${meta.site || meta.url}](${meta.url})`

  const usable = (Array.isArray(annotations) ? annotations : [])
    .filter(annotation => annotation !== null && typeof annotation === 'object' && annotation.status !== 'stale')
  const annotationBlock = usable.length === 0 ? '' : `\n## 批注\n\n${usable.map(annotation => {
    const quote = String(annotation.quote ?? '').replaceAll('\n', '\n> ')
    const annotationNote = String(annotation.note ?? '').trim()
    return `> ${quote}${annotationNote === '' ? '' : `\n\n**笔记：** ${annotationNote}`}`
  }).join('\n\n')}\n`
  const noteText = String(note ?? '').trim()
  const noteBlock = noteText === '' ? '' : `\n## 我的笔记\n\n${noteText}\n`

  return `---\n${frontmatter}\n---\n\n# ${safeTitle}\n\n${source}\n\n${String(body ?? '').trim()}\n${noteBlock}${annotationBlock}`
}

/**
 * The plain text a reader sees in the rendered article. Highlight offsets are
 * stored against this projection, not against Markdown source, so UI selections
 * and server-side validation use the same coordinates.
 */
export function renderedText(markdown) {
  const html = renderMarkdown(markdown)
  const document = parseHTML(`<!doctype html><html><body>${html}</body></html>`).document
  return String(document.body?.textContent ?? '')
}
