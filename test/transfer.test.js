import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import test from 'node:test'
import { loadConfig } from '../src/config.js'
import { exportInbox, importInbox } from '../src/transfer.js'
import { ReadingInbox } from '../src/store.js'

test('exports to a file and imports it back with selections', async (t) => {
  const dirA = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-transfer-a-'))
  const dirB = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-transfer-b-'))
  t.after(async () => {
    await rm(dirA, { recursive: true, force: true })
    await rm(dirB, { recursive: true, force: true })
  })
  const source = new ReadingInbox(loadConfig({ DSH_READING_INBOX_DIR: dirA }))
  const first = await source.saveText({ title: '导出文章一', text: '第一篇文章。', tags: ['导出'] })
  await source.saveText({ title: '导出文章二', text: '第二篇文章。' })
  await source.createCollection('导出合集')

  const all = await exportInbox(source, { format: 'json', includeOriginal: true })
  assert.equal(all.ok, true)
  assert.equal(all.clips, 2)
  assert.equal(all.collections, 1)
  assert.equal(all.skippedCount, 0)
  assert.deepEqual(all.skipped, [])
  assert.equal(all.includeOriginal, true)
  assert.ok(all.bytes > 0)
  assert.match(all.sha256, /^[a-f0-9]{64}$/)
  assert.ok(all.path.endsWith('.json'))
  const raw = await readFile(all.path, 'utf8')
  assert.equal(raw.trim().endsWith('}'), true)

  const selected = await exportInbox(source, { format: 'json', ids: [first.id] })
  assert.equal(selected.clips, 1)
  assert.equal(selected.skippedCount, 0)
  assert.equal(selected.includeOriginal, false)
  const selectedBundle = JSON.parse(await readFile(selected.path, 'utf8'))
  assert.equal(selectedBundle.clips.length, 1)
  assert.equal(selectedBundle.clips[0].meta.id, first.id)

  const markdown = await exportInbox(source, { format: 'markdown', includeOriginal: true })
  assert.equal(markdown.format, 'markdown')
  // Markdown never contains original.html, so it must not claim it does.
  assert.equal(markdown.includeOriginal, false)
  assert.ok((await readFile(markdown.path, 'utf8')).includes('# 导出文章一'))

  const targetImports = join(dirB, 'imports')
  await mkdir(targetImports, { recursive: true })
  const copied = join(targetImports, 'bundle.json')
  await writeFile(copied, await readFile(all.path))
  const target = new ReadingInbox(loadConfig({ DSH_READING_INBOX_DIR: dirB }))
  const imported = await importInbox(target, 'imports/bundle.json')
  assert.equal(imported.imported, 2)
  assert.equal(imported.collectionsImported, 1)
  assert.equal((await target.list()).total, 2)
  assert.equal((await target.listCollections()).length, 1)

  await assert.rejects(() => importInbox(target, join(dirA, 'index.json')), /exports\/ 或 imports\//)
  await assert.rejects(() => importInbox(target, 'imports/missing.json'), /找不到导入文件/)
})

test('exportInbox reports and filters skipped clips and discloses original snapshots', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-transfer-skipped-'))
  t.after(async () => rm(dir, { recursive: true, force: true }))
  const calls = []
  const inbox = {
    dir,
    async exportBundle(options) {
      calls.push(options)
      return {
        clips: [{ meta: { id: 'clip-1' } }, { meta: { id: 'clip-2' } }],
        views: [],
        collections: [],
        skipped: [
          { id: 'clip-1', title: '失败一', message: '正文读取失败' },
          { id: 'clip-2', title: '失败二', message: '正文读取失败' },
        ],
      }
    },
  }
  const selected = await exportInbox(inbox, { format: 'json', ids: ['clip-1'] })
  assert.equal(selected.clips, 1)
  assert.equal(selected.skippedCount, 1)
  assert.deepEqual(selected.skipped, [{ id: 'clip-1', title: '失败一', message: '正文读取失败' }])
  assert.equal(selected.includeOriginal, false)
  assert.deepEqual(calls.at(-1), { includeOriginal: false })
  const raw = JSON.parse(await readFile(selected.path, 'utf8'))
  assert.equal(raw.skipped.length, 1)
  assert.equal(raw.skipped[0].id, 'clip-1')

  const all = await exportInbox(inbox, { format: 'json', includeOriginal: true })
  assert.equal(all.clips, 2)
  assert.equal(all.skippedCount, 2)
  assert.equal(all.skipped.length, 2)
  assert.equal(all.includeOriginal, true)
  assert.deepEqual(calls.at(-1), { includeOriginal: true })
})

test('exportInbox tolerates an export bundle without a skipped list', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-transfer-noskip-'))
  t.after(async () => rm(dir, { recursive: true, force: true }))
  const inbox = {
    dir,
    async exportBundle() {
      return { clips: [], views: [], collections: [] }
    },
  }
  const result = await exportInbox(inbox, { format: 'json' })
  assert.equal(result.ok, true)
  assert.equal(result.skippedCount, 0)
  assert.deepEqual(result.skipped, [])
  assert.equal(result.includeOriginal, false)
})

test('import accepts a bundle placed in the imports directory', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-transfer-import-'))
  t.after(async () => rm(dir, { recursive: true, force: true }))
  const inbox = new ReadingInbox(loadConfig({ DSH_READING_INBOX_DIR: dir }))
  const imports = join(dir, 'imports')
  await mkdir(imports, { recursive: true })
  const bundle = {
    version: 1,
    clips: [{ meta: { title: '导入文件', url: '' }, article: '从 imports 目录导入。', annotations: [] }],
    views: [],
    collections: [],
  }
  await writeFile(join(imports, 'bundle.json'), JSON.stringify(bundle), 'utf8')
  const result = await importInbox(inbox, 'imports/bundle.json')
  assert.equal(result.imported, 1)
  assert.equal((await inbox.list()).items[0].title, '导入文件')
})
