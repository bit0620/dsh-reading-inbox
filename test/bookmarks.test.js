import assert from 'node:assert/strict'
import test from 'node:test'
import { MAX_BOOKMARKS, parseBookmarksHtml, parseBookmarksHtmlDetailed } from '../src/bookmarks.js'

const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>
  <DT><H3>技术</H3>
  <DL><p>
    <DT><A HREF="https://example.com/a" TAGS="阅读,架构">A 文章</A>
    <DT><A HREF="https://example.com/a">重复 A</A>
    <DT><A HREF="javascript:alert(1)">脚本</A>
    <DT><A HREF="https://example.com/b">B 文章</A>
  </DL><p>
  <DT><H3>新闻</H3>
  <DL><p>
    <DT><A HREF="https://example.com/c">C 文章</A>
  </DL><p>
</DL><p>`

test('parseBookmarksHtml keeps http links, folders and tags', () => {
  const bookmarks = parseBookmarksHtml(html)
  assert.equal(bookmarks.length, 3)
  assert.deepEqual(bookmarks[0], {
    url: 'https://example.com/a',
    title: 'A 文章',
    tags: ['技术', '阅读', '架构'],
  })
  assert.equal(bookmarks[1].url, 'https://example.com/b')
  assert.deepEqual(bookmarks[1].tags, ['技术'])
  assert.equal(bookmarks[2].url, 'https://example.com/c')
  assert.deepEqual(bookmarks[2].tags, ['新闻'])
})

test('parseBookmarksHtml rejects empty or non-bookmark input', () => {
  assert.deepEqual(parseBookmarksHtml(''), [])
  assert.deepEqual(parseBookmarksHtml('<p>not a bookmark file</p>'), [])
  assert.deepEqual(parseBookmarksHtmlDetailed(''), { bookmarks: [], total: 0 })
})

test('parseBookmarksHtmlDetailed keeps the full total beyond the cap', () => {
  const links = Array.from(
    { length: 600 },
    (_, index) => `<DT><A HREF="https://example.com/bookmark-${index}">书签 ${index}</A>`,
  ).join('\n')
  const html600 = `<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><p>${links}</DL><p>`

  const detailed = parseBookmarksHtmlDetailed(html600)
  assert.equal(detailed.bookmarks.length, MAX_BOOKMARKS)
  assert.equal(detailed.bookmarks.length, 500)
  assert.equal(detailed.total, 600)
  assert.equal(parseBookmarksHtml(html600).length, MAX_BOOKMARKS)

  const capped = parseBookmarksHtmlDetailed(html600, { limit: 10 })
  assert.equal(capped.bookmarks.length, 10)
  assert.equal(capped.total, 600)

  const small = parseBookmarksHtmlDetailed(html)
  assert.equal(small.bookmarks.length, 3)
  assert.equal(small.total, 3)
})