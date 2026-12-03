import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadConfig } from '../src/config.js'
import { ReadingInbox } from '../src/store.js'
import { exportInbox } from '../src/transfer.js'

const fixture = await readFile(new URL('../test/fixtures/article.html', import.meta.url), 'utf8')
const feedXml = `<?xml version="1.0"?><rss version="2.0"><channel><title>验证订阅</title>
  <item><title>订阅条目</title><link>/verify-feed-entry</link><description>订阅摘要</description></item>
</channel></rss>`
const autoFeedXml = `<?xml version="1.0"?><rss version="2.0"><channel><title>自动订阅</title>
  <item><title>自动正文条目</title><link>/verify-auto-entry</link><description>自动摘要</description></item>
</channel></rss>`
const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-verify-'))
const assetImage = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nJ8AAAAASUVORK5CYII=',
  'base64',
)
const server = createServer((req, res) => {
  if ((req.url ?? '').startsWith('/image.png')) {
    res.writeHead(200, { 'content-type': 'image/png' })
    res.end(assetImage)
    return
  }
  if ((req.url ?? '').startsWith('/feed.xml')) {
    res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8' })
    res.end(feedXml)
    return
  }
  if ((req.url ?? '').startsWith('/auto-feed.xml')) {
    res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8' })
    res.end(autoFeedXml)
    return
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
  res.end(fixture.replace(
    'https://example.com/articles/reading-inbox',
    `http://127.0.0.1:${port}${req.url}`,
  ))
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
  const evidence = await inbox.evidence({ query: '收件箱 第一段正文', limit: 3 })
  const highlights = await inbox.listHighlights()
  const reviewQueue = await inbox.reviewHighlights({ limit: 2 })
  const reviewed = await inbox.markHighlightReviewed(clip.id, annotation.id)
  const annotationSearch = await inbox.list({ q: 'verify annotation' })
  const noteFilter = await inbox.list({ q: 'has:note' })
  const exported = await inbox.export(clip.id)
  const selectedExport = await inbox.exportBundle({ ids: [clip.id] })
  const selectedMarkdown = await inbox.exportAllMarkdown({ ids: [clip.id] })
  const selectedEpub = await inbox.exportEpub({ ids: [clip.id] })
  const originalHtml = await inbox.readOriginal(clip.id)
  const epub = await inbox.exportEpub()
  const obsidian = await inbox.exportObsidianVault({ ids: [clip.id] })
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
  const bulkUntagged = await inbox.bulkUpdate([clip.id, second.id], { removeTags: ['bulk'] })
  const bulkListAfterRemove = await inbox.list({ tag: 'bulk' })
  const bulkTrashed = await inbox.bulkTrash([second.id])
  const trashAfterBulk = await inbox.listTrash()
  const feed = await inbox.importFeed(`http://127.0.0.1:${port}/feed.xml`, { limit: 10, tags: ['feed'] })
  const feedList = await inbox.list({ tag: 'feed' })
  const pendingFetched = await inbox.fetchPending({ limit: 10 })
  const subscriptions = await inbox.listFeeds()
  const autoFeed = await inbox.importFeed(`http://127.0.0.1:${port}/auto-feed.xml`, {
    limit: 10,
    tags: ['auto'],
    fullText: true,
  })
  const autoFeedList = await inbox.list({ tag: 'auto' })
  const subscriptionsAfterAuto = await inbox.listFeeds()
  const opml = await inbox.exportOpml()
  const opmlAgain = await inbox.importOpml(opml)
  const tagRenamed = await inbox.renameTag('verify', 'verify-renamed')
  const renamedTagList = await inbox.list({ tag: 'verify-renamed' })
  const tagDeleted = await inbox.deleteTag('verify-renamed')
  const localBackup = await inbox.backupNow()
  const backupList = await inbox.listBackups()
  const assetClip = await inbox.clip(`http://127.0.0.1:${port}/asset-article`, {
    tags: ['assets'],
    assets: 'local',
  })
  const assetMeta = JSON.parse(await readFile(join(dir, 'clips', assetClip.id, 'meta.json'), 'utf8'))
  const deferred = await inbox.clipDeferred(`http://127.0.0.1:${port}/deferred-article`, { tags: ['deferred'] })
  const deferredPending = deferred.pending === true
  await inbox.waitForDeferredFetches()
  const deferredItem = await inbox.get(deferred.id)
  const review = await inbox.dailyReview({ limit: 3 })
  const pocket = await inbox.importReadingList(
    'title,url,time_added,tags,status\nPocket 验证,http://127.0.0.1:9999/pocket-entry,1700000000,"pocket",unread\n',
    'pocket.csv',
  )
  const pocketList = await inbox.list({ tag: 'pocket' })
  const audit = await inbox.audit()
  const checks = {
    clip: clip.duplicate === false && clip.title.length > 0,
    search: list.total === 1 && list.items[0].id === clip.id,
    read: read.content.length > 0 && read.totalChars >= read.content.length,
    highlight: annotation.status === 'active' && annotations.length === 1,
    evidence: evidence.items.length > 0
      && evidence.items[0].clipId === clip.id
      && evidence.items[0].deepLink.includes('open=')
      && evidence.items[0].markdownCitation.length > 0,
    highlights: highlights.length === 1 && highlights[0].clipId === clip.id,
    highlightReview: reviewQueue.items.some(item => item.id === annotation.id && item.clipId === clip.id)
      && reviewed.reviewCount === 1,
    annotationSearch: annotationSearch.total === 1 && noteFilter.total === 1,
    export: exported.markdown.startsWith('---\n') && exported.markdown.includes('## 批注')
      && originalHtml.includes('<html') && epub.subarray(0, 2).toString() === 'PK'
      && obsidian.subarray(0, 2).toString() === 'PK',
    selectedExport: selectedExport.clips.length === 1 && selectedExport.clips[0].meta.id === clip.id
      && selectedMarkdown.includes('## 批注')
      && selectedEpub.subarray(0, 2).toString() === 'PK',
    collection: collectionList.total === 1 && collectionList.items[0].id === clip.id,
    backup: backup.ok === true && backup.clips === 1 && backup.bytes > 0,
    trash: trashedList.total === 0
      && trashList.length === 1
      && trashList[0].id === clip.id
      && restored.item.id === clip.id
      && afterRestore.total === 1,
    bulk: bulkUpdated.updated === 2
      && bulkList.total === 2
      && bulkUntagged.updated === 2
      && bulkListAfterRemove.total === 0
      && bulkTrashed.trashed.length === 1
      && trashAfterBulk.length === 1,
    feed: feed.imported === 1 && feed.feed.title === '验证订阅' && feedList.total === 1
      && subscriptions.length === 1 && subscriptions[0].count === 1,
    fetchPending: pendingFetched.requested >= 1 && pendingFetched.fetched >= 1
      && pendingFetched.failed === 0 && pendingFetched.remaining === 0,
    feedFullText: autoFeed.imported === 1
      && autoFeed.fullTextFetched === 1
      && autoFeed.fullTextFailed === 0
      && autoFeed.fullTextDeferred === 0
      && autoFeedList.total === 1
      && autoFeedList.items[0].bookmark === false
      && subscriptionsAfterAuto.some(feed => feed.title === '自动订阅' && feed.fullText === true),
    opml: opml.includes('<opml version="2.0">') && opmlAgain.skipped === subscriptionsAfterAuto.length,
    tags: tagRenamed.affected === 1 && renamedTagList.total === 1 && tagDeleted.affected === 1,
    audit: audit.ok === true && audit.checked >= 1,
    localBackup: localBackup.ok === true && localBackup.clips >= 1 && localBackup.bytes > 0
      && backupList.some(item => item.name === localBackup.relativePath.split('/').pop()),
    assets: assetClip.images === 1 && assetMeta.assets.length === 1
      && assetMeta.assets[0].path.startsWith('assets/'),
    deferred: deferredPending && deferredItem.bookmark === false
      && deferredItem.content.includes('第一段正文') && deferredItem.tags.includes('deferred'),
    review: review.total >= 1 && review.items.length === Math.min(3, review.total)
      && review.items.every(item => item.bookmark === false && typeof item.reason === 'string'),
    readlater: pocket.format === 'pocket' && pocket.imported === 1
      && pocketList.total === 1 && pocketList.items[0].bookmark === true,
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
  server.closeAllConnections?.()
  await new Promise(resolve => server.close(resolve))
  await rm(dir, { recursive: true, force: true })
}

process.exitCode = failed ? 1 : 0
