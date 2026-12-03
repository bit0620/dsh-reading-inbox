import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { loadConfig } from '../src/config.js'
import { ReadingInbox } from '../src/store.js'

test('weeklyReport summarizes saved and read clips', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-report-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const inbox = new ReadingInbox(loadConfig({ DSH_READING_INBOX_DIR: dir }))
  const first = await inbox.saveText({ title: 'AI 周报', text: '本地优先', tags: ['AI'] })
  await inbox.saveText({ title: '新闻周报', text: '本周新闻', tags: ['新闻'] })
  await inbox.update(first.id, { status: 'read' })
  await inbox.saveNote(first.id, '周报笔记')

  const report = await inbox.weeklyReport({ days: 7 })
  assert.equal(report.clipped, 2)
  assert.equal(report.readArticles, 1)
  assert.equal(report.activeDays, 1)
  assert.equal(report.notes, 1)
  assert.deepEqual(report.topTags.map(item => item.name).sort(), ['AI', '新闻'].sort())
  assert.match(report.markdown, /阅读箱周报/)
  assert.match(report.markdown, /新增收藏：2 篇/)
  assert.match(report.markdown, /读完文章：1 篇/)
})
