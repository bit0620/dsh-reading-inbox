import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { loadConfig } from '../src/config.js'
import { ReadingInbox } from '../src/store.js'
import { normalizeRule, ruleHaystack, ruleMatches } from '../src/rules.js'

test('rule matching supports title/url/site/content and any/all', () => {
  const rule = normalizeRule({
    name: 'AI 文章',
    keywords: ['AI', '机器学习'],
    field: 'title',
    match: 'all',
    actions: { addTags: ['AI'] },
  })
  const haystack = ruleHaystack({ title: 'AI 与机器学习', content: '正文' })
  assert.equal(ruleMatches(rule, haystack), true)
  assert.equal(ruleMatches(rule, ruleHaystack({ title: '只有 AI', content: '机器学习在正文' })), false)
  assert.equal(ruleMatches(normalizeRule({ name: '内容', keywords: ['缓存'], field: 'content' }), ruleHaystack({ content: '缓存策略' })), true)
})

test('rules apply tags, status, pin and collection to new clips', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-rules-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const inbox = new ReadingInbox(loadConfig({ DSH_READING_INBOX_DIR: dir }))
  const collection = await inbox.createCollection('AI 精选')
  const rule = await inbox.createRule({
    name: 'AI 自动归档',
    keywords: ['AI'],
    field: 'title',
    actions: {
      addTags: ['AI', '自动'],
      status: 'read',
      pin: true,
      collectionId: collection.id,
    },
  })
  assert.match(rule.id, /^rule-/)
  assert.equal((await inbox.listRules()).length, 1)

  const clip = await inbox.saveText({ title: 'AI 自动规则测试', text: '正文。' })
  const item = await inbox.get(clip.id)
  assert.deepEqual(item.tags, ['AI', '自动'])
  assert.equal(item.status, 'read')
  assert.equal(item.pinned, true)
  assert.deepEqual(item.collectionIds, [collection.id])

  const ordinary = await inbox.saveText({ title: '普通文章', text: '正文。' })
  const ordinaryItem = await inbox.get(ordinary.id)
  assert.deepEqual(ordinaryItem.tags, [])
  assert.equal(ordinaryItem.status, 'unread')

  await inbox.updateRule(rule.id, { enabled: false })
  const disabled = await inbox.saveText({ title: 'AI 但规则关闭', text: '正文。' })
  assert.deepEqual((await inbox.get(disabled.id)).tags, [])
  assert.equal((await inbox.deleteRule(rule.id)).count, 0)
})

test('rules preview and apply can update existing clips', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-rules-existing-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const inbox = new ReadingInbox(loadConfig({ DSH_READING_INBOX_DIR: dir }))
  const clip = await inbox.saveText({ title: '旧文章：缓存策略', text: '正文。' })
  await inbox.createRule({
    name: '缓存归档',
    keywords: ['缓存'],
    field: 'title',
    actions: { addTags: ['缓存'], status: 'archived' },
  })
  const preview = await inbox.previewRules()
  assert.equal(preview.total, 1)
  assert.equal(preview.rules[0].count, 1)
  const dryRun = await inbox.applyRulesToExisting({ dryRun: true })
  assert.deepEqual(dryRun, { matched: 1, updated: 0, dryRun: true })
  assert.deepEqual((await inbox.get(clip.id)).tags, [])
  const applied = await inbox.applyRulesToExisting()
  assert.deepEqual(applied, { matched: 1, updated: 1, dryRun: false })
  const updated = await inbox.get(clip.id)
  assert.deepEqual(updated.tags, ['缓存'])
  assert.equal(updated.status, 'archived')
  const afterApply = await inbox.previewRules()
  assert.equal(afterApply.total, 0)
})

test('rules persist across reopen and can target feed placeholders', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-rules-persist-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const inbox = new ReadingInbox(loadConfig({ DSH_READING_INBOX_DIR: dir }))
  await inbox.createRule({
    name: '订阅源标记',
    keywords: ['example.com'],
    field: 'url',
    actions: { addTags: ['订阅'] },
  })
  const placeholder = await inbox.saveText({
    bookmark: true,
    title: 'Feed entry',
    url: 'https://example.com/a',
    text: '尚未抓取正文。\n\nhttps://example.com/a',
  })
  const reopened = new ReadingInbox(loadConfig({ DSH_READING_INBOX_DIR: dir }))
  await reopened.ready()
  assert.equal((await reopened.listRules()).length, 1)
  const item = await reopened.get(placeholder.id)
  assert.deepEqual(item.tags, ['订阅'])
})

test('rules preview reads each body once and skips bodies for metadata-only rules', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-rules-reads-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const inbox = new ReadingInbox(loadConfig({ DSH_READING_INBOX_DIR: dir }))
  for (let index = 0; index < 3; index += 1) {
    await inbox.saveText({ title: `规则文章 ${index}`, text: `第 ${index} 段正文。` })
  }
  await inbox.createRule({
    name: '标题规则一',
    keywords: ['规则文章'],
    field: 'title',
    actions: { addTags: ['标题'] },
  })
  await inbox.createRule({
    name: '标题规则二',
    keywords: ['规则'],
    field: 'title',
    actions: { addTags: ['规则'] },
  })

  let reads = 0
  const original = inbox.readBody.bind(inbox)
  inbox.readBody = (...args) => {
    reads += 1
    return original(...args)
  }
  const metadataOnly = await inbox.previewRules()
  assert.equal(metadataOnly.total, 6)
  assert.equal(reads, 0)

  await inbox.createRule({
    name: '正文规则',
    keywords: ['正文'],
    field: 'content',
    actions: { addTags: ['正文'] },
  })
  reads = 0
  const withContent = await inbox.previewRules()
  assert.equal(withContent.total, 9)
  assert.equal(reads, 3)
})
