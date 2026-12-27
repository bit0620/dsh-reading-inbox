// Keep this in sync with manifest host_permissions. [::1] is intentionally not
// accepted: the manifest grants 127.0.0.1/localhost only, and accepting an
// address the extension cannot fetch would surface as a false "unreachable".
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost'])

/**
 * Normalize the user's inbox address to the plugin prefix. Only loopback hosts
 * are accepted: the extension opens the local web UI, never a remote service.
 */
export function normalizeBaseUrl(value) {
  const text = String(value ?? '').trim()
  if (text === '') return ''
  let url
  try {
    url = new URL(text)
  } catch {
    return ''
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return ''
  if (url.username || url.password) return ''
  if (!LOOPBACK_HOSTS.has(url.hostname.toLowerCase())) return ''
  const trimmed = url.pathname.replace(/\/+$/, '')
  if (trimmed === '') url.pathname = '/dsh-reading-inbox/'
  else if (trimmed.endsWith('/dsh-reading-inbox')) url.pathname = `${trimmed}/`
  else url.pathname = `${trimmed}/dsh-reading-inbox/`
  url.search = ''
  url.hash = ''
  return url.toString()
}

/**
 * Build the web UI URL that the existing bookmarklet flow already understands:
 * ?clip=<url>&title=<page title>&selection=<selected text>.
 */
export function buildImportHtmlUrl(baseUrl) {
  const base = normalizeBaseUrl(baseUrl)
  return base === '' ? '' : `${base}api/import-html`
}

/**
 * The PDF viewer exposes a chrome PDF extension page, not the document markup.
 * Send PDF tabs through the normal URL clip flow so the server can extract text.
 */
export function shouldUseRenderedDom(value) {
  const text = String(value ?? '').trim()
  if (!/^https?:\/\//i.test(text)) return false
  try {
    const url = new URL(text)
    return !/\.pdf$/i.test(url.pathname)
  } catch {
    return false
  }
}

export function buildClipUrl(baseUrl, { url = '', title = '', selection = '' } = {}) {
  const base = normalizeBaseUrl(baseUrl)
  if (base === '') return ''
  const target = String(url ?? '').trim()
  if (target === '' || !/^https?:\/\//i.test(target)) return ''
  const params = new URLSearchParams()
  params.set('clip', target)
  if (String(title ?? '').trim() !== '') params.set('title', String(title).trim().slice(0, 300))
  if (String(selection ?? '').trim() !== '') params.set('selection', String(selection).trim().slice(0, 8_000))
  return `${base}?${params.toString()}`
}
