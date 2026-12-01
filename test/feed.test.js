import assert from 'node:assert/strict'
import test from 'node:test'
import { buildOpml, discoverFeedUrl, parseFeed, parseOpml } from '../src/feed.js'

test('discoverFeedUrl finds RSS and Atom alternate links', () => {
  const html = `<html><head>
    <link rel="stylesheet" href="/style.css">
    <link rel="alternate" type="application/rss+xml" href="/feed.xml">
  </head></html>`
  assert.equal(discoverFeedUrl(html, 'https://example.com/blog'), 'https://example.com/feed.xml')
  const atom = '<link href="https://example.com/atom.xml" type="application/atom+xml" rel="alternate">'
  assert.equal(discoverFeedUrl(atom, 'https://example.com'), 'https://example.com/atom.xml')
  const json = '<link href="https://example.com/feed.json" type="application/feed+json" rel="alternate">'
  assert.equal(discoverFeedUrl(json, 'https://example.com'), 'https://example.com/feed.json')
  assert.equal(discoverFeedUrl('<html></html>', 'https://example.com'), '')
})

test('parseFeed reads JSON Feed documents', () => {
  const json = JSON.stringify({
    version: 'https://jsonfeed.org/version/1.1',
    title: 'JSON 订阅',
    home_page_url: 'https://example.com',
    items: [{
      id: '1',
      url: '/json-post',
      title: 'JSON 文章',
      summary: 'JSON 摘要',
      date_published: '2026-12-01T00:00:00Z',
      authors: [{ name: 'Bob' }],
      tags: ['json', '阅读'],
    }],
  })
  const parsed = parseFeed(json, 'https://example.com/feed.json')
  assert.equal(parsed.title, 'JSON 订阅')
  assert.equal(parsed.entries.length, 1)
  assert.equal(parsed.entries[0].url, 'https://example.com/json-post')
  assert.equal(parsed.entries[0].title, 'JSON 文章')
  assert.equal(parsed.entries[0].summary, 'JSON 摘要')
  assert.equal(parsed.entries[0].author, 'Bob')
  assert.equal(parsed.entries[0].published, '2026-12-01')
  assert.deepEqual(parsed.entries[0].tags, ['json', '阅读'])
})

test('parseFeed reads RSS titles, CDATA summaries, dates and tags', () => {
  const xml = `<?xml version="1.0"?>
    <rss version="2.0">
      <channel>
        <title>技术周刊</title>
        <link>https://example.com</link>
        <item>
          <title><![CDATA[RSS 文章]]></title>
          <link>https://example.com/rss-one</link>
          <description><![CDATA[<p>摘要 <b>内容</b> &amp; more</p>]]></description>
          <pubDate>Mon, 01 Dec 2025 10:00:00 GMT</pubDate>
          <author>张三</author>
          <category>技术</category>
        </item>
        <item>
          <title>Second</title>
          <link>https://example.com/rss-two</link>
          <description>Second summary</description>
        </item>
      </channel>
    </rss>`
  const feed = parseFeed(xml, 'https://example.com/feed.xml')
  assert.equal(feed.title, '技术周刊')
  assert.equal(feed.site, 'https://example.com')
  assert.equal(feed.entries.length, 2)
  assert.equal(feed.entries[0].title, 'RSS 文章')
  assert.equal(feed.entries[0].url, 'https://example.com/rss-one')
  assert.match(feed.entries[0].summary, /摘要 内容 & more/)
  assert.equal(feed.entries[0].published, '2025-12-01')
  assert.equal(feed.entries[0].author, '张三')
  assert.deepEqual(feed.entries[0].tags, ['技术'])
})

test('parseFeed reads Atom alternate links and relative URLs', () => {
  const xml = `<?xml version="1.0"?>
    <feed xmlns="http://www.w3.org/2005/Atom">
      <title>Atom Feed</title>
      <entry>
        <title>Entry One</title>
        <link rel="self" href="/feed.xml"/>
        <link rel="alternate" href="/one"/>
        <summary>Summary &amp; more</summary>
        <updated>2025-12-02T08:00:00Z</updated>
        <author><name>Bob</name></author>
        <category term="news"/>
      </entry>
    </feed>`
  const feed = parseFeed(xml, 'https://example.com/feed.xml')
  assert.equal(feed.title, 'Atom Feed')
  assert.equal(feed.site, 'https://example.com/feed.xml')
  assert.equal(feed.entries.length, 1)
  assert.equal(feed.entries[0].url, 'https://example.com/one')
  assert.equal(feed.entries[0].summary, 'Summary & more')
  assert.equal(feed.entries[0].published, '2025-12-02')
  assert.equal(feed.entries[0].author, 'Bob')
  assert.deepEqual(feed.entries[0].tags, ['news'])
})

test('parseOpml and buildOpml round-trip feed subscriptions', () => {
  const xml = `<?xml version="1.0"?><opml version="2.0"><body>
    <outline text="技术周刊" xmlUrl="https://example.com/tech.xml" htmlUrl="https://example.com" category="技术,阅读"/>
    <outline text="重复" xmlUrl="https://example.com/tech.xml"/>
    <outline text="News" xmlUrl="https://example.com/news.xml"/>
    <outline text="文件夹"><outline text="嵌套" xmlUrl="https://example.com/nested.xml"/></outline>
  </body></opml>`
  const feeds = parseOpml(xml)
  assert.equal(feeds.length, 3)
  assert.deepEqual(feeds[1], { title: 'News', url: 'https://example.com/news.xml', site: '', tags: [] })
  assert.deepEqual(feeds[0].tags, ['技术', '阅读'])
  const exported = buildOpml(feeds)
  assert.match(exported, /<opml version="2.0">/)
  assert.match(exported, /xmlUrl="https:\/\/example.com\/tech.xml"/)
  assert.match(exported, /text="技术周刊"/)
  assert.match(exported, /category="技术,阅读"/)
})
