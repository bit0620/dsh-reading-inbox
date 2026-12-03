import assert from 'node:assert/strict'
import test from 'node:test'
import {
  parseInstapaperCsv,
  parsePocketCsv,
  parseReadLaterExport,
  parseWallabagJson,
} from '../src/readlater.js'

const pocketCsv = `title,url,time_added,tags,status
"带,逗号的标题",https://example.com/a,1700000000,"技术,阅读",unread
旧文章,https://example.com/b,1600000000,,archived
坏链接,not-a-url,1600000000,,unread
`

const instapaperCsv = `URL,Title,Selection,Timestamp,Folder
https://example.com/i1,Instapaper 文章,,1700000000,Archive
https://example.com/i2,稍后读文章,,1600000000,Unread
`

test('parsePocketCsv handles quotes, tags, timestamps and archive status', () => {
  const entries = parsePocketCsv(pocketCsv)
  assert.equal(entries.length, 2)
  assert.equal(entries[0].title, '带,逗号的标题')
  assert.deepEqual(entries[0].tags, ['技术', '阅读'])
  assert.equal(entries[0].addedAt, new Date(1_700_000_000_000).toISOString())
  assert.equal(entries[0].status, 'unread')
  assert.equal(entries[1].status, 'archived')
})

test('parseInstapaperCsv maps folders to tags and archive status', () => {
  const entries = parseInstapaperCsv(instapaperCsv)
  assert.equal(entries.length, 2)
  assert.equal(entries[0].status, 'archived')
  assert.deepEqual(entries[0].tags, [])
  assert.equal(entries[1].status, 'unread')
})

test('parseWallabagJson supports arrays and _embedded.items', () => {
  const items = [{
    title: 'Wallabag 文章',
    url: 'https://example.com/w1',
    created_at: '2026-01-02T03:04:05+00:00',
    tags: [{ label: '技术' }, '稍后读'],
    is_archived: true,
  }]
  const direct = parseWallabagJson(items)
  assert.equal(direct.length, 1)
  assert.equal(direct[0].title, 'Wallabag 文章')
  assert.deepEqual(direct[0].tags, ['技术', '稍后读'])
  assert.equal(direct[0].status, 'archived')
  assert.equal(parseWallabagJson({ _embedded: { items } }).length, 1)
})

test('parseReadLaterExport detects CSV and Wallabag JSON formats', () => {
  assert.equal(parseReadLaterExport(pocketCsv, 'pocket.csv').format, 'pocket')
  assert.equal(parseReadLaterExport(instapaperCsv, 'instapaper.csv').format, 'instapaper')
  assert.equal(parseReadLaterExport('[]', 'wallabag.json').format, 'wallabag')
  assert.equal(parseReadLaterExport('unknown', 'notes.txt').format, '')
})