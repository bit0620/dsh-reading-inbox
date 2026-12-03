import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import JSZip from 'jszip'
import { loadConfig } from '../src/config.js'
import { ReadingInbox } from '../src/store.js'
import { obsidianFileName, rewriteObsidianAssetPaths, uniqueObsidianName } from '../src/obsidian.js'

test('obsidianFileName sanitizes path characters and Windows device names', () => {
  assert.equal(obsidianFileName('a/b:c*?"<>|d'), 'a b c d')
  assert.equal(obsidianFileName('  ...  '), '未命名')
  assert.equal(obsidianFileName('CON'), '_CON')
  assert.equal(obsidianFileName('x'.repeat(120)).length, 80)
})

test('uniqueObsidianName keeps note names distinct', () => {
  const used = new Set()
  assert.equal(uniqueObsidianName('同名', used), '同名')
  assert.equal(uniqueObsidianName('同名', used), '同名 2')
  assert.equal(uniqueObsidianName('同名', used), '同名 3')
})

test('rewriteObsidianAssetPaths rewrites local image links only', () => {
  const markdown = '![图](assets/abc.png)\n\n[外链](https://example.com/assets/x.png)'
  assert.equal(
    rewriteObsidianAssetPaths(markdown, 'clip-1'),
    '![图](attachments/clip-1-abc.png)\n\n[外链](https://example.com/assets/x.png)',
  )
})

test('exportObsidianVault writes notes, index and attachments', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-obsidian-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const inbox = new ReadingInbox(loadConfig({ DSH_READING_INBOX_DIR: dir }))
  const first = await inbox.saveText({
    title: 'Obsidian 笔记',
    tags: ['知识'],
    markdown: '## 第一段\n\n这是正文。',
  })
  await inbox.addAnnotation(first.id, { quote: '这是正文', note: '重点' })
  const second = await inbox.saveText({
    title: 'Obsidian 笔记',
    markdown: '同名标题也要生成不同文件名。',
  })
  const buffer = await inbox.exportObsidianVault()
  const zip = await JSZip.loadAsync(buffer)
  const names = Object.keys(zip.files).filter(name => !zip.files[name].dir)
  assert.ok(names.includes('阅读箱/Obsidian 笔记.md'))
  assert.ok(names.includes('阅读箱/Obsidian 笔记 2.md'))
  assert.ok(names.includes('阅读箱/阅读箱索引.md'))
  const note = await zip.file('阅读箱/Obsidian 笔记.md').async('string')
  assert.match(note, /tags:/)
  assert.match(note, /## 批注/)
  const index = await zip.file('阅读箱/阅读箱索引.md').async('string')
  assert.match(index, /\[\[Obsidian 笔记\]\]/)
  assert.match(index, /\[\[Obsidian 笔记 2\]\]/)
})
