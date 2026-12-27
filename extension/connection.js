import { normalizeBaseUrl } from './urls.js'

export const DEFAULT_LOCAL = 'http://127.0.0.1:4173/dsh-reading-inbox/'

// The CLI serves a single literal host and prefix. Never forward credentials
// to an alternate host, arbitrary path, redirect, or address from page data.
export function localAddress(value) {
  const input = String(value ?? '').trim()
  if (!/^http:\/\/127\.0\.0\.1(?::[1-9]\d{0,4})?(?:\/dsh-reading-inbox)?\/?$/.test(input)) return ''
  return normalizeBaseUrl(input)
}

export async function destination() {
  const stored = await chrome.storage.local.get(['baseUrl', 'standalone'])
  // Existing installations stored only a DSH address.
  const standalone = stored.standalone ?? !stored.baseUrl
  const baseUrl = standalone ? localAddress(stored.baseUrl) : normalizeBaseUrl(stored.baseUrl)
  return { baseUrl, standalone }
}

export async function getPairing(baseUrl) {
  const { pairing } = await chrome.storage.session.get('pairing')
  if (pairing?.baseUrl === baseUrl && validInstance(pairing.instance)) return pairing
  return null
}

export class PairingError extends Error {
  constructor() { super('请用终端的 Extension code 重新配对') }
}

function validInstance(value) {
  return typeof value === 'string' && /^[\w-]{22}$/.test(value)
}

// The instance identifier is returned by the service, never sent to it.
// A replacement process on the same port must not receive page content
// simply by answering a generic "health" message with a known shape.
export async function localRequest({ baseUrl, code, instance }, clip) {
  if (!baseUrl || baseUrl !== localAddress(baseUrl) || typeof code !== 'string' || !/^[\w-]{43}$/.test(code)) {
    throw new PairingError()
  }
  const headers = { authorization: 'Bearer ' + code }
  if (clip) headers['content-type'] = 'application/json'
  const response = await fetch(baseUrl + (clip ? 'api/import-html' : 'api/health'), {
    method: clip ? 'POST' : 'GET',
    headers,
    body: clip ? JSON.stringify(clip) : undefined,
    credentials: 'omit',
    cache: 'no-store',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(clip ? 30_000 : 5_000),
  })
  if (response.status === 401 || response.status === 403) throw new PairingError()
  if (!response.ok) throw new Error('请求失败')
  const data = await response.json()
  if (data?.ok !== true) throw new Error('请求失败')
  if (!clip && (data.name !== 'dsh-reading-inbox' || data.extension !== true || !validInstance(data.instance)
    || (instance !== undefined && instance !== data.instance))) {
    throw new PairingError()
  }
  return data
}
