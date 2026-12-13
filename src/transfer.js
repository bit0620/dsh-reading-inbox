import { createHash } from 'node:crypto'
import { mkdir, readFile, realpath, stat, writeFile } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'

const MAX_TRANSFER_BYTES = 64 * 1024 * 1024

function stamp(date) {
  const pad = value => String(value).padStart(2, '0')
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    '-',
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join('')
}

function isWithin(root, target) {
  const normalizedRoot = resolve(root)
  const normalizedTarget = resolve(target)
  const fold = value => (process.platform === 'win32' ? value.toLowerCase() : value)
  const rootKey = fold(normalizedRoot.endsWith(sep) ? normalizedRoot : `${normalizedRoot}${sep}`)
  return fold(normalizedTarget) === fold(normalizedRoot) || fold(normalizedTarget).startsWith(rootKey)
}

function transferRoots(inbox) {
  return [join(inbox.dir, 'exports'), join(inbox.dir, 'imports')]
}

async function fileExists(path) {
  try {
    await stat(path)
    return true
  } catch (error) {
    if (error?.code === 'ENOENT') return false
    throw error
  }
}

export function resolveImportPath(inbox, input) {
  const value = String(input ?? '').trim()
  if (value === '') throw new Error('导入路径不能为空')
  const target = resolve(inbox.dir, value)
  if (!transferRoots(inbox).some(root => isWithin(root, target))) {
    throw new Error('导入文件必须放在数据目录的 exports/ 或 imports/ 下')
  }
  return target
}

async function selectedClipIds(inbox, view) {
  if (typeof view !== 'string' || view.trim() === '') return null
  const ids = new Set()
  let offset = 0
  for (;;) {
    const page = await inbox.list({ view, limit: 200, offset })
    for (const item of page.items) ids.add(item.id)
    offset += page.items.length
    if (page.items.length === 0 || offset >= page.total) break
  }
  return ids
}

export async function exportInbox(inbox, options = {}) {
  const format = options.format === 'markdown' ? 'markdown' : 'json'
  // Markdown exports never contain original.html snapshots, so do not claim
  // they do even when the caller passes includeOriginal.
  const includeOriginal = format === 'json' && options.includeOriginal === true
  const requestedIds = Array.isArray(options.ids) ? options.ids.filter(value => typeof value === 'string' && value.trim() !== '') : []
  const idFilter = requestedIds.length > 0
    ? new Set(requestedIds)
    : await selectedClipIds(inbox, options.view)
  const bundle = await inbox.exportBundle({ includeOriginal })
  if (idFilter !== null) bundle.clips = bundle.clips.filter(item => idFilter.has(item.meta.id))
  const skippedSource = Array.isArray(bundle.skipped) ? bundle.skipped : []
  const skippedId = item => String(item?.id ?? item?.clipId ?? item?.meta?.id ?? '')
  const skipped = idFilter === null
    ? skippedSource.slice()
    : skippedSource.filter(item => idFilter.has(skippedId(item)))
  if (Array.isArray(bundle.skipped)) bundle.skipped = skipped

  let content
  if (format === 'markdown') {
    if (idFilter === null) {
      content = await inbox.exportAllMarkdown()
    } else {
      const parts = []
      for (const item of bundle.clips) {
        const exported = await inbox.export(item.meta.id)
        parts.push(exported.markdown)
      }
      content = parts.join('\n\n---\n\n')
    }
  } else {
    content = `${JSON.stringify(bundle, null, 2)}\n`
  }

  const bytes = Buffer.byteLength(content, 'utf8')
  if (bytes > MAX_TRANSFER_BYTES) {
    throw new Error(`导出内容超过 ${MAX_TRANSFER_BYTES} 字节上限，请按合集或视图分批导出`)
  }

  const dir = join(inbox.dir, 'exports')
  await mkdir(dir, { recursive: true })
  const extension = format === 'markdown' ? 'md' : 'json'
  let filename = `dsh-reading-inbox-${stamp(new Date())}.${extension}`
  let path = join(dir, filename)
  let counter = 2
  while (await fileExists(path)) {
    filename = `dsh-reading-inbox-${stamp(new Date())}-${counter}.${extension}`
    path = join(dir, filename)
    counter += 1
  }
  await writeFile(path, content, 'utf8')
  return {
    ok: true,
    path,
    relativePath: `exports/${filename}`,
    bytes,
    sha256: createHash('sha256').update(content).digest('hex'),
    format,
    clips: bundle.clips.length,
    views: bundle.views.length,
    collections: bundle.collections.length,
    skippedCount: skipped.length,
    skipped,
    includeOriginal,
  }
}

export async function importInbox(inbox, input) {
  const path = resolveImportPath(inbox, input)
  let info
  try {
    info = await stat(path)
  } catch (error) {
    if (error?.code === 'ENOENT') throw new Error(`找不到导入文件：${path}`)
    throw error
  }
  if (!info.isFile()) throw new Error('导入路径不是文件')
  if (info.size > MAX_TRANSFER_BYTES) {
    throw new Error(`导入文件超过 ${MAX_TRANSFER_BYTES} 字节上限`)
  }
  const real = await realpath(path)
  const realRoots = await Promise.all(transferRoots(inbox).map(root => realpath(root).catch(() => root)))
  if (!realRoots.some(root => isWithin(root, real))) {
    throw new Error('导入文件必须放在数据目录的 exports/ 或 imports/ 下')
  }
  let bundle
  try {
    const raw = await readFile(path, 'utf8')
    bundle = JSON.parse(raw.replace(/^﻿/, ''))
  } catch {
    throw new Error('导入文件不是合法 JSON')
  }
  const result = await inbox.importBundle(bundle)
  return { ok: true, path, ...result }
}
