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

test('has:note uses the cached annotation-note count, not disk reads', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-note-count-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const config = loadConfig({ DSH_READING_INBOX_DIR: dir })
  const inbox = new ReadingInbox(config)
  const withNote = await inbox.saveText({ title: '带笔记的批注', text: '这是一段正文，用于建立批注锚点。' })
  const withQuoteOnly = await inbox.saveText({ title: '只有引文的批注', text: '这是一段正文，用于建立批注锚点。' })

  const noted = await inbox.addAnnotation(withNote.id, {
    quote: '这是一段正文',
    note: '批注笔记：需要复核这里的统计口径。',
  })
  await inbox.addAnnotation(withQuoteOnly.id, { quote: '用于建立批注锚点' })

  // Only the clip with an annotation *note* matches; a quote-only annotation
  // must not. Both clips have annotationCount > 0, so has:highlight sees 2.
  assert.equal((await inbox.list({ q: 'has:highlight' })).total, 2)
  assert.equal((await inbox.list({ q: 'has:note' })).total, 1)
  assert.equal((await inbox.list({ q: 'has:note' })).items[0].id, withNote.id)

  // The count is part of meta, so a fresh instance answers without re-reading
  // annotations.json for every clip.
  const reopened = new ReadingInbox(config)
  assert.equal((await reopened.list({ q: 'has:note' })).total, 1)

  // Clearing the note moves the clip out of the result on both the live
  // instance and a reopened one.
  await reopened.updateAnnotation(withNote.id, noted.id, { note: '   ' })
  assert.equal((await reopened.list({ q: 'has:note' })).total, 0)

  // Restoring a note brings it back.
  await inbox.updateAnnotation(withNote.id, noted.id, { note: '恢复的笔记。' })
  assert.equal((await inbox.list({ q: 'has:note' })).total, 1)
  const third = new ReadingInbox(config)
  assert.equal((await third.list({ q: 'has:note' })).total, 1)
})

test('verify reports a stale annotation-note count', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-note-verify-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const config = loadConfig({ DSH_READING_INBOX_DIR: dir })
  const inbox = new ReadingInbox(config)
  const clip = await inbox.saveText({ title: '校验用文章', text: '用于校验批注笔记计数的正文。' })
  await inbox.addAnnotation(clip.id, { quote: '校验批注笔记计数', note: '有笔记。' })
  assert.equal((await inbox.audit()).issues.length, 0)

  // Simulate an index written by an older version that never tracked notes.
  delete inbox._byId.get(clip.id).annotationNoteCount
  const report = await inbox.audit()
  assert.ok(report.issues.some(issue => issue.type === 'annotation-note-count-mismatch'))
})
