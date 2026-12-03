import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { loadConfig } from '../src/config.js'
import { ReadingInbox } from '../src/store.js'

test('article notes persist, search and export', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-note-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const config = loadConfig({ DSH_READING_INBOX_DIR: dir })
  const inbox = new ReadingInbox(config)
  const clip = await inbox.saveText({ title: '笔记测试', text: '这是一篇普通文章。' })

  const saved = await inbox.saveNote(clip.id, '我的独特笔记关键词：海风与灯塔。')
  assert.match(saved.note, /海风与灯塔/)
  assert.equal((await inbox.get(clip.id)).note, saved.note)
  assert.equal((await inbox.list({ q: '海风与灯塔' })).total, 1)
  assert.equal((await inbox.list({ q: 'has:note' })).total, 1)
  assert.equal((await inbox.stats()).notes, 1)
  assert.match((await inbox.export(clip.id)).markdown, /## 我的笔记/)

  const reopened = new ReadingInbox(config)
  await reopened.ready()
  assert.equal((await reopened.get(clip.id)).note, saved.note)
  assert.equal((await reopened.list({ q: '海风与灯塔' })).total, 1)
  const bundle = await reopened.exportBundle()
  assert.equal(bundle.clips[0].meta.note, saved.note)

  const cleared = await reopened.saveNote(clip.id, '   ')
  assert.equal(cleared.note, '')
  assert.equal((await reopened.list({ q: '海风与灯塔' })).total, 0)
  assert.equal((await reopened.list({ q: 'has:note' })).total, 0)
  assert.equal((await reopened.stats()).notes, 0)
})
