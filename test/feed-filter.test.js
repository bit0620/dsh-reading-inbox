import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { loadConfig } from '../src/config.js'
import { ReadingInbox } from '../src/store.js'

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve(server.address().port))
  })
}

const feedXml = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0"><channel><title>过滤测试订阅</title><link>https://example.com</link>
<item><title>AI 与机器学习</title><link>https://example.com/ai</link><description>AI 文章摘要</description></item>
<item><title>普通新闻</title><link>https://example.com/news</link><description>普通新闻摘要</description></item>
</channel></rss>`

test('feed keyword filters apply to imported entries', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-feed-filter-'))
  const server = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8' })
    res.end(feedXml)
  })
  const port = await listen(server)
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    await rm(dir, { recursive: true, force: true })
  })
  const inbox = new ReadingInbox(loadConfig({
    DSH_READING_INBOX_DIR: dir,
    DSH_READING_INBOX_ALLOW_PRIVATE: '1',
  }))
  const result = await inbox.importFeed(`http://127.0.0.1:${port}/feed.xml`, {
    limit: 10,
    includeKeywords: ['AI'],
    excludeKeywords: ['新闻'],
  })
  assert.equal(result.imported, 1)
  assert.equal(result.skipped, 1)
  const clips = await inbox.list({ limit: 10 })
  assert.equal(clips.total, 1)
  assert.equal(clips.items[0].title, 'AI 与机器学习')
  const reopened = new ReadingInbox(loadConfig({
    DSH_READING_INBOX_DIR: dir,
    DSH_READING_INBOX_ALLOW_PRIVATE: '1',
  }))
  await reopened.ready()
  const feed = (await reopened.listFeeds())[0]
  assert.deepEqual(feed.includeKeywords, ['ai'])
  assert.deepEqual(feed.excludeKeywords, ['新闻'])
  await reopened.updateFeed(feed.id, { refreshMinutes: 30 })
  assert.equal((await reopened.listFeeds())[0].refreshMinutes, 30)
  const scheduled = []
  reopened.refreshFeeds = async options => {
    scheduled.push(options)
    return {}
  }
  reopened._feeds[0].lastFetchedAt = '2000-01-01T00:00:00.000Z'
  const due = await reopened.refreshDueFeeds()
  assert.equal(due.refreshed, 1)
  assert.deepEqual(scheduled, [{ id: feed.id }])
  reopened._feeds[0].lastFetchedAt = '2000-01-01T00:00:00.000Z'
  reopened.refreshFeeds = async () => ({ results: [{ error: 'network' }] })
  const failed = await reopened.refreshDueFeeds()
  assert.equal(failed.failed, 1)
  assert.equal(feed.unread, 1)
  const marked = await reopened.markFeedRead(feed.id)
  assert.equal(marked.affected, 1)
  assert.equal((await reopened.listFeeds())[0].unread, 0)
  const after = await reopened.list({ limit: 10 })
  assert.equal(after.items[0].status, 'read')
  const reopenedAgain = new ReadingInbox(loadConfig({
    DSH_READING_INBOX_DIR: dir,
    DSH_READING_INBOX_ALLOW_PRIVATE: '1',
  }))
  await reopenedAgain.ready()
  const afterRestart = await reopenedAgain.list({ limit: 10 })
  assert.equal(afterRestart.items[0].status, 'read')
})
