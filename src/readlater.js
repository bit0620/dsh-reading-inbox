/**
 * Parsers for read-later export files. Pocket and Instapaper use CSV; Wallabag
 * v2 exports JSON. The result is a uniform placeholder entry list.
 */

function unixToIso(value) {
  const seconds = Number(value)
  if (!Number.isFinite(seconds) || seconds <= 0) return ''
  const date = new Date(seconds * 1000)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString()
}

function httpUrl(value) {
  const text = String(value ?? '').trim()
  if (!/^https?:\/\//i.test(text)) return ''
  try {
    return new URL(text).toString()
  } catch {
    return ''
  }
}

function cleanTags(value) {
  const list = Array.isArray(value) ? value : String(value ?? '').split(',')
  return list
    .map(tag => String(tag ?? '').trim())
    .filter(tag => tag !== '')
    .slice(0, 20)
}

function cleanTitle(value, url) {
  const title = String(value ?? '').replace(/\s+/g, ' ').trim()
  if (title !== '') return title.slice(0, 300)
  try { return new URL(url).hostname } catch { return url.slice(0, 300) }
}

export function parseCsvRows(text) {
  const input = String(text ?? '').replace(/^﻿/, '')
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index]
    if (quoted) {
      if (char === '"') {
        if (input[index + 1] === '"') {
          field += '"'
          index += 1
        } else {
          quoted = false
        }
      } else {
        field += char
      }
    } else if (char === '"') {
      quoted = true
    } else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (char !== '\r') {
      field += char
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter(item => item.some(cell => cell.trim() !== ''))
}

function headerIndex(header, names) {
  for (const name of names) {
    const index = header.indexOf(name)
    if (index >= 0) return index
  }
  return -1
}

export function parsePocketCsv(text) {
  const rows = parseCsvRows(text)
  if (rows.length < 2) return []
  const header = rows[0].map(value => value.trim().toLowerCase())
  const urlIndex = headerIndex(header, ['url'])
  if (urlIndex < 0) return []
  const titleIndex = headerIndex(header, ['title'])
  const timeIndex = headerIndex(header, ['time_added', 'time added', 'created_at'])
  const tagsIndex = headerIndex(header, ['tags'])
  const statusIndex = headerIndex(header, ['status'])
  const entries = []
  for (const row of rows.slice(1)) {
    const url = httpUrl(row[urlIndex])
    if (url === '') continue
    entries.push({
      url,
      title: cleanTitle(row[titleIndex], url),
      tags: cleanTags(row[tagsIndex]),
      addedAt: timeIndex >= 0 ? unixToIso(row[timeIndex]) : '',
      status: statusIndex >= 0 && String(row[statusIndex] ?? '').trim().toLowerCase() === 'archived'
        ? 'archived'
        : 'unread',
    })
  }
  return entries
}

export function parseInstapaperCsv(text) {
  const rows = parseCsvRows(text)
  if (rows.length < 2) return []
  const header = rows[0].map(value => value.trim().toLowerCase())
  const urlIndex = headerIndex(header, ['url'])
  if (urlIndex < 0) return []
  const titleIndex = headerIndex(header, ['title'])
  const timeIndex = headerIndex(header, ['timestamp', 'time_added'])
  const folderIndex = headerIndex(header, ['folder'])
  const entries = []
  for (const row of rows.slice(1)) {
    const url = httpUrl(row[urlIndex])
    if (url === '') continue
    const folder = folderIndex >= 0 ? String(row[folderIndex] ?? '').trim().toLowerCase() : ''
    entries.push({
      url,
      title: cleanTitle(row[titleIndex], url),
      tags: folder !== '' && folder !== 'unread' && folder !== 'archive' ? [folder] : [],
      addedAt: timeIndex >= 0 ? unixToIso(row[timeIndex]) : '',
      status: folder === 'archive' ? 'archived' : 'unread',
    })
  }
  return entries
}

export function parseWallabagJson(value) {
  let root = value
  if (typeof root === 'string') {
    try { root = JSON.parse(root) } catch { return [] }
  }
  const items = Array.isArray(root)
    ? root
    : (Array.isArray(root?._embedded?.items) ? root._embedded.items : [])
  const entries = []
  for (const item of items) {
    if (item === null || typeof item !== 'object') continue
    const url = httpUrl(item.url || item.given_url)
    if (url === '') continue
    const tags = Array.isArray(item.tags)
      ? item.tags.map(tag => (typeof tag === 'string' ? tag : tag?.label)).filter(Boolean)
      : []
    entries.push({
      url,
      title: cleanTitle(item.title, url),
      tags: cleanTags(tags),
      addedAt: typeof item.created_at === 'string' && !Number.isNaN(Date.parse(item.created_at))
        ? new Date(item.created_at).toISOString()
        : '',
      status: item.is_archived === true ? 'archived' : 'unread',
    })
  }
  return entries
}

/**
 * Detect and parse a read-later export. Returns { format, entries } where
 * format is 'pocket' | 'instapaper' | 'wallabag' | ''.
 */
export function parseReadLaterExport(text, filename = '') {
  const source = String(text ?? '').trim()
  if (source === '') return { format: '', entries: [] }
  const extension = String(filename ?? '').toLowerCase()
  if (extension.endsWith('.csv') || /^[^\n]*\burl\b[^\n]*\n/i.test(source)) {
    const rows = parseCsvRows(source)
    const header = rows.length > 0 ? rows[0].map(value => value.trim().toLowerCase()) : []
    if (header.includes('time_added') || header.includes('status')) {
      return { format: 'pocket', entries: parsePocketCsv(source) }
    }
    if (header.includes('folder') || header.includes('timestamp')) {
      return { format: 'instapaper', entries: parseInstapaperCsv(source) }
    }
    return { format: '', entries: [] }
  }
  if (extension.endsWith('.json') || source.startsWith('[') || source.startsWith('{')) {
    let parsed
    try { parsed = JSON.parse(source) } catch { return { format: '', entries: [] } }
    if (Array.isArray(parsed) || Array.isArray(parsed?._embedded?.items)) {
      return { format: 'wallabag', entries: parseWallabagJson(parsed) }
    }
  }
  return { format: '', entries: [] }
}

export const READ_LATER_FORMAT_LABELS = {
  pocket: 'Pocket',
  instapaper: 'Instapaper',
  wallabag: 'Wallabag',
}