import { extractText, getDocumentProxy } from 'unpdf'

/**
 * Extract readable Markdown-ish text from a PDF. Each page gets a heading so
 * long documents keep some structure; page count is bounded before parsing.
 */
export async function extractPdfDocument(buffer, options = {}) {
  const maxPages = Math.max(1, Math.min(500, Number(options.maxPages) || 200))
  const data = Uint8Array.from(buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer))
  const document = await getDocumentProxy(data, { maxImageSize: 16_777_216 })
  if (document.numPages > maxPages) throw new Error(`PDF 页数超过 ${maxPages} 页`)
  const { text } = await extractText(document, { mergePages: false })
  const pages = Array.isArray(text) ? text : [text]
  const markdown = pages
    .map((page, index) => {
      const content = String(page ?? '').trim()
      return content === '' ? '' : `## 第 ${index + 1} 页\n\n${content}`
    })
    .filter(Boolean)
    .join('\n\n')
  const plain = pages.map(page => String(page ?? '')).join('\n').replace(/\s+/g, ' ').trim()
  return {
    markdown,
    plain,
    pageCount: document.numPages,
  }
}
