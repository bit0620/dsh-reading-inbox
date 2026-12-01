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
