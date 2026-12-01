import { createHash } from 'node:crypto'
import JSZip from 'jszip'

function escapeXml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function asXhtml(html) {
  return String(html ?? '')
    // EPUB requires well-formed XHTML; marked emits HTML void tags without a slash.
    .replace(/<(br|hr|img)(\b[^>]*?)\s*\/?>/gi, '<$1$2/>')
}

/**
 * Build a small EPUB 3 book from rendered article HTML snippets.
 * The mimetype entry is stored uncompressed as required by the EPUB spec.
 */
export async function buildEpub({ title, author = '', language = 'zh', items = [], assets = [] }) {
  const list = Array.isArray(items) ? items : []
  const assetList = Array.isArray(assets) ? assets : []
  const bookTitle = String(title || 'dsh-reading-inbox').slice(0, 300)
  const identifier = `urn:dsh-reading-inbox:${createHash('sha256')
    .update(`${bookTitle}\n${list.map(item => item.title ?? '').join('\n')}`)
    .digest('hex')
    .slice(0, 32)}`
  const zip = new JSZip()
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' })
  zip.file('META-INF/container.xml', `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>
`)
  const manifest = []
  const spine = []
  const nav = []
  const assetManifest = []
  assetList.forEach((asset, index) => {
    const path = String(asset.path ?? '').replace(/^\/+/, '')
    if (path === '' || asset.data === undefined) return
    zip.file(`OEBPS/${path}`, asset.data)
    assetManifest.push(`    <item id="asset-${index + 1}" href="${escapeXml(path)}" media-type="${escapeXml(asset.contentType || 'application/octet-stream')}"/>`)
  })
  list.forEach((item, index) => {
    const filename = `item-${String(index + 1).padStart(3, '0')}.xhtml`
    const itemTitle = String(item.title || `文章 ${index + 1}`).slice(0, 300)
    const source = typeof item.url === 'string' && item.url !== ''
      ? `<p class="source"><a href="${escapeXml(item.url)}">${escapeXml(item.url)}</a></p>`
      : ''
    zip.file(`OEBPS/${filename}`, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="${escapeXml(language)}">
<head><title>${escapeXml(itemTitle)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body><h1>${escapeXml(itemTitle)}</h1>${source}${asXhtml(item.html)}</body>
</html>
`)
    manifest.push(`    <item id="item-${index + 1}" href="${filename}" media-type="application/xhtml+xml"/>`)
    spine.push(`    <itemref idref="item-${index + 1}"/>`)
    nav.push(`      <li><a href="${filename}">${escapeXml(itemTitle)}</a></li>`)
  })
  zip.file('OEBPS/style.css', `body { font-family: serif; line-height: 1.65; margin: 5%; }
h1 { font-size: 1.5em; margin-bottom: 0.6em; }
.source { font-size: 0.8em; color: #666; word-break: break-all; }
img { max-width: 100%; height: auto; }
`)
  zip.file('OEBPS/nav.xhtml', `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(language)}">
<head><title>目录</title></head>
<body><nav epub:type="toc" id="toc"><h1>目录</h1><ol>
${nav.join('\n')}
</ol></nav></body>
</html>
`)
  zip.file('OEBPS/content.opf', `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="book-id">${identifier}</dc:identifier>
    <dc:title>${escapeXml(bookTitle)}</dc:title>
    <dc:language>${escapeXml(language)}</dc:language>${author ? `\n    <dc:creator>${escapeXml(author)}</dc:creator>` : ''}
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="style" href="style.css" media-type="text/css"/>
${manifest.join('\n')}
${assetManifest.join('\n')}
  </manifest>
  <spine>
${spine.join('\n')}
  </spine>
</package>
`)
  return zip.generateAsync({
    type: 'nodebuffer',
    mimeType: 'application/epub+zip',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  })
}
