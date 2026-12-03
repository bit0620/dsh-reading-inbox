import assert from 'node:assert/strict'
import test from 'node:test'
import { makeSnippet, parseQuery, queryTerms } from '../src/search.js'

test('parseQuery separates field filters from free text', () => {
  const parsed = parseQuery('tag:security is:unread site:example.com after:2026-01-01 before:2026-12-31 has:highlight SSRF node')
  assert.equal(parsed.text, 'SSRF node')
  assert.deepEqual(parsed.tags, ['security'])
  assert.deepEqual(parsed.statuses, ['unread'])
  assert.deepEqual(parsed.sites, ['example.com'])
  assert.equal(parsed.after, '2026-01-01')
  assert.equal(parsed.before, '2026-12-31')
  assert.equal(parsed.hasHighlight, true)
})

test('parseQuery recognizes feed filters', () => {
  const parsed = parseQuery('feed:"测试订阅" feed:feed-123 正文')
  assert.deepEqual(parsed.feeds, ['测试订阅', 'feed-123'])
  assert.equal(parsed.text, '正文')
})

test('parseQuery recognizes title and author filters', () => {
  const parsed = parseQuery('title:"阅读 收件箱" author:Alice 正文')
  assert.deepEqual(parsed.title, ['阅读 收件箱'])
  assert.deepEqual(parsed.author, ['alice'])
  assert.equal(parsed.text, '正文')
})

test('parseQuery recognizes collection filters', () => {
  const parsed = parseQuery('collection:"AI 论文" col:阅读清单 主体正文')
  assert.deepEqual(parsed.collections, ['AI 论文', '阅读清单'])
  assert.equal(parsed.text, '主体正文')
})

test('parseQuery keeps unknown colon tokens as free text', () => {
  const parsed = parseQuery('https://example.com/a?x=1 tag:阅读')
  assert.equal(parsed.text, 'https://example.com/a?x=1')
  assert.deepEqual(parsed.tags, ['阅读'])
  assert.equal(parsed.hasHighlight, false)
})

test('parseQuery accepts is:highlight and quoted status values', () => {
  const parsed = parseQuery('is:"read" is:highlight')
  assert.deepEqual(parsed.statuses, ['read'])
  assert.equal(parsed.hasHighlight, true)
})

test('parseQuery recognizes is:pinned', () => {
  const parsed = parseQuery('is:pinned 待读')
  assert.equal(parsed.pinnedOnly, true)
  assert.equal(parsed.text, '待读')
})

test('parseQuery recognizes bookmark and image filters', () => {
  const parsed = parseQuery('is:bookmark has:image 图文')
  assert.equal(parsed.bookmarkOnly, true)
  assert.equal(parsed.hasImage, true)
  assert.equal(parsed.text, '图文')
  assert.equal(parseQuery('is:pending').bookmarkOnly, true)
})

test('parseQuery recognizes an exact date filter', () => {
  const parsed = parseQuery('date:2026-12-01 收藏')
  assert.equal(parsed.date, '2026-12-01')
  assert.equal(parsed.text, '收藏')
  assert.equal(parseQuery('date:2026-13-99').date, '')
})

test('parseQuery recognizes has:note', () => {
  const parsed = parseQuery('has:note 关键段落')
  assert.equal(parsed.hasNote, true)
  assert.equal(parsed.hasHighlight, false)
  assert.equal(parsed.text, '关键段落')
})

test('queryTerms and makeSnippet use the free-text terms', () => {
  const parsed = parseQuery('is:read reading inbox')
  assert.deepEqual(queryTerms(parsed), ['reading', 'inbox'])
  const snippet = makeSnippet('前面一段。阅读收件箱是把网页存下来的地方。后面一段。', ['收件箱'])
  assert.match(snippet, /收件箱/)
})

test('makeSnippet falls back to the beginning when no term matches', () => {
  const text = '这是一段没有任何匹配词的正文内容。'
  const snippet = makeSnippet(text, ['不存在的词'])
  assert.equal(snippet, text)
})