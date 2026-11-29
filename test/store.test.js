import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { loadConfig } from '../src/config.js'
import { ReadingInbox } from '../src/store.js'

const fixture = await readFile(new URL('./fixtures/article.html', import.meta.url), 'utf8')

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve(server.address().port))
  })
}

test('clip -> list -> search -> read -> update -> export', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-'))
  const server = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(fixture)
  })
  const port = await listen(server)

  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    await rm(dir, { recursive: true, force: true })
  })

  const config = loadConfig({
    DSH_READING_INBOX_DIR: dir,
    DSH_READING_INBOX_ALLOW_PRIVATE: '1',
    DSH_READING_INBOX_TIMEOUT_MS: '5000',
  })
  const inbox = new ReadingInbox(config)
  const url = `http://127.0.0.1:${port}/article`

  const clip = await inbox.clip(url, { tags: ['阅读', '测试'] })
  assert.equal(clip.duplicate, false)
  assert.equal(clip.title, '测试文章：阅读收件箱')
  assert.deepEqual(clip.tags.slice(0, 2), ['阅读', '测试'])
  assert.match(clip.preview, /第一段正文/)

  const articlePath = join(dir, 'clips', clip.id, 'article.md')
  const markdown = await readFile(articlePath, 'utf8')
  assert.match(markdown, /## 为什么需要收件箱/)
  assert.match(markdown, /\[相对链接\]\(https:\/\/example\.com\/relative-page\)/)

  const duplicate = await inbox.clip(url)
  assert.equal(duplicate.duplicate, true)
  assert.equal(duplicate.id, clip.id)

  const refreshed = await inbox.clip(url, { force: true, tags: ['刷新'] })
  assert.equal(refreshed.duplicate, false)
  assert.equal(refreshed.id, clip.id)
  assert.deepEqual(refreshed.tags, ['刷新'])

  const list = await inbox.list({ q: '收件箱' })
  assert.equal(list.total, 1)
  assert.equal(list.items[0].id, clip.id)

  const searchBody = await inbox.list({ q: '本地副本' })
  assert.equal(searchBody.total, 1)

  const read = await inbox.read(clip.id, { limit: 60 })
  assert.match(read.content, /第一段正文/)
  assert.ok(read.totalChars > read.content.length)
  assert.equal(typeof read.nextOffset, 'number')

  const updated = await inbox.update(clip.id, { status: 'read', tags: ['已读'] })
  assert.equal(updated.status, 'read')
  assert.deepEqual(updated.tags, ['已读'])

  const readList = await inbox.list({ status: 'read' })
  assert.equal(readList.total, 1)
  const tagList = await inbox.list({ tag: '已读' })
  assert.equal(tagList.total, 1)

  const statusQuery = await inbox.list({ q: 'is:read' })
  assert.equal(statusQuery.total, 1)
  const tagQuery = await inbox.list({ q: 'tag:已读' })
  assert.equal(tagQuery.total, 1)
  const view = await inbox.saveView('已读收件箱', 'is:read tag:已读')
  assert.equal(view.name, '已读收件箱')
  assert.equal((await inbox.listViews()).length, 1)

  const exported = await inbox.export(clip.id)
  assert.match(exported.markdown, /^---\n/)
  assert.match(exported.markdown, /# 测试文章：阅读收件箱/)
  assert.match(exported.markdown, /来源：\[示例站\]/)

  const annotation = await inbox.addAnnotation(clip.id, {
    quote: '这是第一段正文',
    note: '关键段落',
    color: 'blue',
  })
  assert.equal(annotation.status, 'active')
  assert.equal(annotation.note, '关键段落')
  assert.equal(annotation.color, 'blue')
  assert.ok(annotation.startOffset >= 0)

  const withAnnotations = await inbox.get(clip.id)
  assert.equal(withAnnotations.annotations.length, 1)
  assert.equal(withAnnotations.annotationCount, 1)

  const highlightQuery = await inbox.list({ q: 'has:highlight 收件箱' })
  assert.equal(highlightQuery.total, 1)
  assert.match(highlightQuery.items[0].snippet, /收件箱/)

  const listWithAnnotations = await inbox.list()
  assert.equal(listWithAnnotations.items[0].annotationCount, 1)

  const annotatedExport = await inbox.export(clip.id)
  assert.match(annotatedExport.markdown, /## 批注/)
  assert.match(annotatedExport.markdown, /关键段落/)

  await assert.rejects(
    () => inbox.addAnnotation(clip.id, { quote: '这篇文章里不存在的句子' }),
    /找不到引文/,
  )

  const refreshedWithAnnotation = await inbox.clip(url, { force: true })
  assert.equal(refreshedWithAnnotation.annotationCount, 1)
  const reanchored = await inbox.listAnnotations(clip.id)
  assert.equal(reanchored.length, 1)
  assert.equal(reanchored[0].status, 'active')

  const changedAnnotation = await inbox.updateAnnotation(clip.id, annotation.id, {
    note: '更新后的批注',
    color: 'green',
  })
  assert.equal(changedAnnotation.note, '更新后的批注')
  assert.equal(changedAnnotation.color, 'green')

  const reopened = new ReadingInbox(config)
  await reopened.ready()
  const persisted = await reopened.listAnnotations(clip.id)
  assert.equal(persisted.length, 1)
  assert.equal(persisted[0].note, '更新后的批注')
  assert.equal((await reopened.listViews()).length, 1)
  assert.equal((await reopened.deleteView(view.id)).count, 0)

  const deleted = await reopened.deleteAnnotation(clip.id, annotation.id)
  assert.equal(deleted.count, 0)
  assert.equal((await reopened.listAnnotations(clip.id)).length, 0)

  const stats = await inbox.stats()
  assert.equal(stats.all, 1)
  assert.equal(stats.read, 1)
})

test('concurrent clips of the same URL keep a single index entry', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-'))
  const server = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(fixture)
  })
  const port = await listen(server)

  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    await rm(dir, { recursive: true, force: true })
  })

  const config = loadConfig({
    DSH_READING_INBOX_DIR: dir,
    DSH_READING_INBOX_ALLOW_PRIVATE: '1',
    DSH_READING_INBOX_TIMEOUT_MS: '5000',
  })
  const inbox = new ReadingInbox(config)
  const url = `http://127.0.0.1:${port}/race`

  const [first, second] = await Promise.all([inbox.clip(url), inbox.clip(url)])
  assert.equal(first.id, second.id)
  assert.equal((await inbox.list()).total, 1)
  assert.equal((await inbox.stats()).all, 1)

  const reopened = new ReadingInbox(config)
  await reopened.ready()
  assert.equal((await reopened.list()).total, 1)
})

test('refuses private hosts unless explicitly allowed', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-'))
  t.after(async () => rm(dir, { recursive: true, force: true }))
  const config = loadConfig({ DSH_READING_INBOX_DIR: dir })
  const inbox = new ReadingInbox(config)
  await assert.rejects(() => inbox.clip('http://127.0.0.1:9/private'), /内网|本机/)
})
