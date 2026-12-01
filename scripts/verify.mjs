import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadConfig } from '../src/config.js'
import { ReadingInbox } from '../src/store.js'
import { exportInbox } from '../src/transfer.js'

const fixture = await readFile(new URL('../test/fixtures/article.html', import.meta.url), 'utf8')
const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-verify-'))
const server = createServer((_req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
  res.end(fixture)
})

const port = await new Promise((resolve, reject) => {
  server.once('error', reject)
  server.listen(0, '127.0.0.1', () => resolve(server.address().port))
})

let failed = false
try {
  const config = loadConfig({
    DSH_READING_INBOX_DIR: dir,
    DSH_READING_INBOX_ALLOW_PRIVATE: '1',
    DSH_READING_INBOX_TIMEOUT_MS: '5000',
  })
  const inbox = new ReadingInbox(config)
  const clip = await inbox.clip(`http://127.0.0.1:${port}/article`, { tags: ['verify'] })
  const list = await inbox.list({ q: '收件箱' })
  const read = await inbox.read(clip.id, { limit: 200 })
  const annotation = await inbox.addAnnotation(clip.id, {
    quote: '这是第一段正文',
    note: 'verify annotation',
    color: 'green',
  })
  const annotations = await inbox.listAnnotations(clip.id)
  const exported = await inbox.export(clip.id)
  const collection = await inbox.createCollection('verify-list')
  await inbox.addItemToCollection(collection.id, clip.id)
  const collectionList = await inbox.list({ collection: 'verify-list' })
  const backup = await exportInbox(inbox, { format: 'json' })
  await inbox.trashClip(clip.id)
  const trashedList = await inbox.list({})
  const trashList = await inbox.listTrash()
  const restored = await inbox.restoreClip(clip.id)
  const afterRestore = await inbox.list({})
  const second = await inbox.saveText({ title: '批量验证', text: '第二篇用于验证批量操作的文章。' })
  const bulkUpdated = await inbox.bulkUpdate([clip.id, second.id], { status: 'read', addTags: ['bulk'] })
  const bulkList = await inbox.list({ tag: 'bulk' })
  const bulkTrashed = await inbox.bulkTrash([second.id])
  const trashAfterBulk = await inbox.listTrash()
  const checks = {
    clip: clip.duplicate === false && clip.title.length > 0,
    search: list.total === 1 && list.items[0].id === clip.id,
    read: read.content.length > 0 && read.totalChars >= read.content.length,
    highlight: annotation.status === 'active' && annotations.length === 1,
    export: exported.markdown.startsWith('---\n') && exported.markdown.includes('## 批注'),
    collection: collectionList.total === 1 && collectionList.items[0].id === clip.id,
    backup: backup.ok === true && backup.clips === 1 && backup.bytes > 0,
    trash: trashedList.total === 0
      && trashList.length === 1
      && trashList[0].id === clip.id
      && restored.item.id === clip.id
      && afterRestore.total === 1,
    bulk: bulkUpdated.updated === 2
      && bulkList.total === 2
      && bulkTrashed.trashed.length === 1
      && trashAfterBulk.length === 1,
  }
  const result = {
    ok: Object.values(checks).every(Boolean),
    checks,
    clip: {
      id: clip.id,
      title: clip.title,
      site: clip.site,
      tags: clip.tags,
      wordCount: clip.wordCount,
      annotations: annotations.length,
    },
    dir,
  }
  console.log(JSON.stringify(result, null, 2))
  failed = result.ok !== true
} catch (error) {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error))
  failed = true
} finally {
  await new Promise(resolve => server.close(resolve))
  await rm(dir, { recursive: true, force: true })
}

process.exit(failed ? 1 : 0)
