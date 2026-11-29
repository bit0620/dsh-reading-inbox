import assert from 'node:assert/strict'
import test from 'node:test'
import { parseBookmarksHtml } from '../src/bookmarks.js'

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
})