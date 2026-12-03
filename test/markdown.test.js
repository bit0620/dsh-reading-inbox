import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { exportMarkdown, parseArticle, parseFrontmatter, renderMarkdown } from '../src/markdown.js'

const fixture = await readFile(new URL('./fixtures/article.html', import.meta.url), 'utf8')

test('parseFrontmatter reads scalar and inline-array fields', () => {
  const parsed = parseFrontmatter(`---
title: "笔记标题"
tags: [阅读, "技术"]
url: https://example.com/a
---

正文`)
  assert.equal(parsed.data.title, '笔记标题')
  assert.deepEqual(parsed.data.tags, ['阅读', '技术'])
  assert.equal(parsed.data.url, 'https://example.com/a')
  assert.equal(parsed.body, '正文')
  assert.deepEqual(parseFrontmatter('没有 frontmatter').data, {})
})

test('parseArticle extracts metadata and clean Markdown', () => {
  const article = parseArticle(fixture, { url: 'https://example.com/articles/reading-inbox' })

  assert.equal(article.ok, true)
  assert.equal(article.title, '测试文章：阅读收件箱')
  assert.equal(article.byline, '测试作者')
  assert.equal(article.siteName, '示例站')
  assert.equal(article.canonicalUrl, 'https://example.com/articles/reading-inbox')
  assert.match(article.markdown, /## 为什么需要收件箱/)
  assert.match(article.markdown, /\[相对链接\]\(https:\/\/example\.com\/relative-page\)/)
  assert.match(article.markdown, /!\[示意图\]\(https:\/\/example\.com\/image\.png\)/)
  assert.match(article.markdown, /```/)
  assert.match(article.markdown, /\| 能力 \| 说明 \|/)
  assert.match(article.markdown, /> 阅读不是收藏/)
  assert.doesNotMatch(article.markdown, /alert\('should not survive'\)/)
  assert.doesNotMatch(article.markdown, /<script/)
  assert.ok(article.wordCount > 0)
  assert.ok(article.excerpt.length > 0)
})

test('parseArticle normalizes lazy-loaded image attributes', () => {
  const text = '这是文章正文，用来验证懒加载图片能恢复成真实地址。'.repeat(12)
  const html = `<!doctype html><html><head><title>懒加载图片</title></head><body><article>
    <h1>懒加载图片</h1><p>${text}</p>
    <img src="data:image/gif;base64,R0lGOD" data-src="https://mmbiz.qpic.cn/mmbiz_jpg/example/640?wx_fmt=jpeg" alt="data-src">
    <img data-original="https://example.com/lazy-original.jpg" alt="data-original">
    <img data-actualsrc="https://example.com/lazy-actual.jpg" alt="data-actualsrc">
    <img srcset="https://example.com/small.jpg 480w, https://example.com/large.jpg 1200w" alt="srcset">
    <img src="https://example.com/real.jpg" data-src="https://example.com/preview.jpg" alt="real">
    <img class="lazy" src="https://example.com/thumb.jpg" data-src="https://example.com/full.jpg" alt="lazy-class">
    <picture><source srcset="https://example.com/picture.webp 1x"><img alt="picture"></picture>
    <img src="/blank.gif" data-lazy="true" alt="trap">
    <img src="/blank.gif" data-url="https://example.com/article-page" alt="not-image">
    <img src="about:blank" alt="blank">
  </article></body></html>`

  const article = parseArticle(html, { url: 'https://example.com/post' })
  assert.equal(article.ok, true)
  assert.match(article.markdown, /!\[data-src\]\(https:\/\/mmbiz\.qpic\.cn\/mmbiz_jpg\/example\/640\?wx_fmt=jpeg\)/)
  assert.match(article.markdown, /!\[data-original\]\(https:\/\/example\.com\/lazy-original\.jpg\)/)
  assert.match(article.markdown, /!\[data-actualsrc\]\(https:\/\/example\.com\/lazy-actual\.jpg\)/)
  assert.match(article.markdown, /!\[srcset\]\(https:\/\/example\.com\/large\.jpg\)/)
  assert.match(article.markdown, /!\[real\]\(https:\/\/example\.com\/real\.jpg\)/)
  assert.match(article.markdown, /!\[lazy-class\]\(https:\/\/example\.com\/full\.jpg\)/)
  assert.doesNotMatch(article.markdown, /thumb\.jpg/)
  assert.match(article.markdown, /!\[picture\]\(https:\/\/example\.com\/picture\.webp\)/)
  assert.doesNotMatch(article.markdown, /preview\.jpg/)
  assert.doesNotMatch(article.markdown, /small\.jpg/)
  assert.doesNotMatch(article.markdown, /\/post\/true\)/)
  assert.doesNotMatch(article.markdown, /article-page/)
  assert.doesNotMatch(article.markdown, /about:blank/)
})

test('parseArticle uses Chinese site content roots and drops page chrome', () => {
  const text = '这是正文段落，用来验证站点专用容器只保留文章主体。'.repeat(8)
  const cases = [
    {
      url: 'https://mp.weixin.qq.com/s/example',
      container: '<div id="js_content"><h2>公众号小标题</h2><p>正文段落</p></div>',
      title: '公众号小标题',
    },
    {
      url: 'https://www.zhihu.com/question/1/answer/2',
      container: '<div class="RichText"><h2>知乎小标题</h2><p>正文段落</p></div>',
      title: '知乎小标题',
    },
    {
      url: 'https://blog.csdn.net/user/article/details/1',
      container: '<div id="content_views"><h2>CSDN 小标题</h2><p>正文段落</p></div>',
      title: 'CSDN 小标题',
    },
  ]
  for (const item of cases) {
    const bodyText = `${text}（${item.title} 正文标记）`
    const html = `<!doctype html><html><head><title>${item.title}</title></head><body>
      <nav>导航噪声</nav>
      ${item.container.replace('<p>正文段落</p>', `<p>${bodyText}</p>`)}
      <footer>页脚噪声</footer>
    </body></html>`
    const article = parseArticle(html, { url: item.url })
    assert.equal(article.ok, true, item.url)
    assert.match(article.markdown, /正文标记/, item.url)
    assert.doesNotMatch(article.markdown, /导航噪声|页脚噪声/, item.url)
  }
})

test('parseArticle keeps the noscript fallback image for lazy pages', () => {
  const text = '这是文章正文，用来验证 noscript 里的真实图片不会丢失。'.repeat(12)
  const html = `<!doctype html><html><head><title>noscript 图片</title></head><body><article>
    <h1>noscript 图片</h1>
    <p>${text}</p>
    <img src="data:image/gif;base64,R0lGOD" data-src="https://example.com/real-image.jpg" alt="配对图">
    <noscript><img src="https://example.com/real-image.jpg" alt="配对图"></noscript>
    <p>${text}</p>
    <img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="占位图">
    <noscript><img src="https://example.com/regression-image.jpg" alt="占位回退"></noscript>
    <p>${text}</p>
    <noscript><img src="https://example.com/standalone-image.jpg" alt="独立回退"></noscript>
    <img alt="裸图"><noscript><img src="https://example.com/bare-image.jpg" alt="裸图"></noscript>
    <p>${text} 说明 <img src="https://example.com/repeated-image.jpg"></p>
    <noscript><img src="https://example.com/repeated-image.jpg" alt="重复"></noscript>
    <div><img src="https://example.com/pair-a.jpg"></div>
    <noscript><img src="https://example.com/pair-a.jpg"><img src="https://example.com/pair-b.jpg" alt="配对补图"></noscript>
    <noscript><img width="1" height="1" src="https://analytics.example.com/pixel.gif" alt="pixel"></noscript>
  </article></body></html>`

  const article = parseArticle(html, { url: 'https://example.com/post' })
  assert.equal(article.ok, true)
  assert.match(article.markdown, /!\[配对图\]\(https:\/\/example\.com\/real-image\.jpg\)/)
  assert.match(article.markdown, /!\[占位回退\]\(https:\/\/example\.com\/regression-image\.jpg\)/)
  assert.match(article.markdown, /!\[独立回退\]\(https:\/\/example\.com\/standalone-image\.jpg\)/)
  assert.match(article.markdown, /!\[裸图\]\(https:\/\/example\.com\/bare-image\.jpg\)/)
  assert.equal((article.markdown.match(/repeated-image\.jpg/g) || []).length, 1)
  assert.equal((article.markdown.match(/pair-a\.jpg/g) || []).length, 1)
  assert.match(article.markdown, /!\[配对补图\]\(https:\/\/example\.com\/pair-b\.jpg\)/)
  assert.doesNotMatch(article.markdown, /pixel\.gif/)
})

test('parseArticle clamps oversized metadata from hostile pages', () => {
  const long = '汉'.repeat(5_000)
  const html = `<!doctype html><html><head><title>${long}</title>
    <meta name="author" content="${long}">
    <meta property="og:site_name" content="${long}">
    <meta name="keywords" content="${'词,'.repeat(5_000)}">
    </head><body><article><p>${'正文内容。'.repeat(50)}</p></article></body></html>`

  const article = parseArticle(html, { url: 'https://example.com/hostile' })
  assert.equal(article.ok, true)
  assert.ok(article.title.length <= 300, `title ${article.title.length}`)
  assert.ok(article.byline.length <= 200, `byline ${article.byline.length}`)
  assert.ok(article.siteName.length <= 200, `siteName ${article.siteName.length}`)
  assert.ok(article.published.length <= 64)
  assert.ok(article.keywords.length <= 10)
  for (const keyword of article.keywords) assert.ok(keyword.length <= 40)
})

test('renderMarkdown removes scripts and unsafe links', () => {
  const html = renderMarkdown('# 标题\n\n<script>alert(1)</script>\n\n[坏链接](javascript:alert(1))\n\n[好链接](https://example.com)\n\n<img src="data:image/png;base64,xx">')
  assert.doesNotMatch(html, /<script/)
  assert.doesNotMatch(html, /javascript:/i)
  assert.doesNotMatch(html, /data:image/i)
  assert.match(html, /href="https:\/\/example\.com"/)
  assert.match(html, /target="_blank"/)
  assert.match(html, /rel="noopener noreferrer"/)
})

test('exportMarkdown appends active annotations when provided', () => {
  const markdown = exportMarkdown({
    title: '带批注的文章',
    url: 'https://example.com/a',
    site: '示例站',
    author: '',
    published: '',
    clippedAt: '2026-11-29T00:00:00.000Z',
    tags: [],
  }, '正文内容', [
    { quote: '重点句', note: '这里要回看', status: 'active' },
    { quote: '失效句', note: '', status: 'stale' },
  ])

  assert.match(markdown, /## 批注/)
  assert.match(markdown, /> 重点句/)
  assert.match(markdown, /这里要回看/)
  assert.doesNotMatch(markdown, /失效句/)
})

test('exportMarkdown includes YAML frontmatter and a title heading', () => {
  const markdown = exportMarkdown({
    title: '测试文章',
    url: 'https://example.com/a',
    site: '示例站',
    author: '作者',
    published: '2026-11-20',
    clippedAt: '2026-11-28T00:00:00.000Z',
    tags: ['阅读', '测试'],
  }, '正文内容')

  assert.match(markdown, /^---\n/)
  assert.match(markdown, /title: 测试文章/)
  assert.match(markdown, /tags:\n {2}- 阅读/)
  assert.match(markdown, /# 测试文章/)
  assert.match(markdown, /> 来源：\[示例站\]\(https:\/\/example\.com\/a\) · 作者/)
  assert.match(markdown, /正文内容/)
})
