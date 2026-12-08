import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildCitation,
  cleanInlineMarkdown,
  clipDeepLink,
  extractParagraphs,
  matchTerms,
  packEvidence,
  rankEvidenceForClip,
  scoreTerms,
} from '../src/evidence.js'

test('extractParagraphs tracks headings and strips inline Markdown', () => {
  const markdown = [
    '# 阅读箱',
    '',
    '## 为什么需要收件箱',
    '',
    '第一段正文提到**本地副本**和阅读效率。',
    '',
    '- 列表项 A',
    '- 列表项 B',
    '',
    '![示意图](https://example.com/a.png)',
    '',
    '[链接文字](https://example.com/page) 后面还有正文。',
    '',
    '> 引用句也是正文。',
    '',
    '```js',
    'const answer = 42',
    '```',
    '',
    '### 小节',
    '',
    '<div></div>',
    '',
    '这是结尾的具体段落。',
  ].join('\n')
  const paragraphs = extractParagraphs(markdown)
  const texts = paragraphs.map(block => block.text)
  assert.ok(texts.includes('第一段正文提到本地副本和阅读效率。'))
  assert.equal(texts.includes('示意图'), false)
  assert.equal(texts.includes('只有标签的行应被跳过'), false)
  const list = paragraphs.find(block => block.text.includes('列表项 A'))
  assert.match(list.text, /列表项 B/)
  const link = paragraphs.find(block => block.text.includes('链接文字'))
  assert.equal(link.text, '链接文字 后面还有正文。')
  assert.ok(paragraphs.some(block => block.text.includes('引用句也是正文。')))
  const code = paragraphs.find(block => block.code === true)
  assert.equal(code.text, 'const answer = 42')
  assert.equal(code.heading, '阅读箱 > 为什么需要收件箱')
  const tail = paragraphs.find(block => block.text === '这是结尾的具体段落。')
  assert.equal(tail.heading, '阅读箱 > 为什么需要收件箱 > 小节')
})

test('cleanInlineMarkdown removes markup and decodes common entities', () => {
  assert.equal(
    cleanInlineMarkdown('**粗体** 和 _斜体_ `代码` [链接](https://x.test) &amp; &lt;文本&gt;'),
    '粗体 和 斜体 代码 链接 & <文本>',
  )
  assert.equal(cleanInlineMarkdown('1. 第一项\n2. 第二项'), '第一项 第二项')
  assert.equal(cleanInlineMarkdown('| 列一 | 列二 |'), '列一 列二')
})

test('matchTerms keeps Latin words and turns CJK runs into bigrams', () => {
  const terms = matchTerms('如何提高阅读效率，RSS 全文抓取')
  assert.ok(terms.includes('阅读'))
  assert.ok(terms.includes('效率'))
  assert.ok(terms.includes('抓取'))
  assert.ok(terms.includes('rss'))
  assert.equal(terms.includes('如何'), false)
  assert.equal(terms.includes('的'), false)
})

test('scoreTerms rewards repeated matches and longer Latin words', () => {
  const terms = matchTerms('阅读 效率')
  assert.ok(scoreTerms('阅读效率很重要', terms) > 0)
  assert.equal(scoreTerms('完全无关的一段话', terms), 0)
  const latin = matchTerms('security')
  assert.ok(scoreTerms('security matters', latin) > scoreTerms('secure matters', latin))
  const short = matchTerms('AI')
  assert.ok(scoreTerms('AI 摘要', short) > 0)
  assert.equal(scoreTerms('said maintain again', short), 0)
})

test('rankEvidenceForClip ranks paragraphs and attaches annotations', () => {
  const meta = { id: 'clip-1', title: '阅读收件箱设计', site: 'example.com', url: 'https://example.com/a' }
  const paragraphs = [
    { text: '这一节讲缓存策略，和搜索无关。', heading: '缓存', code: false },
    { text: '全文检索使用 MiniSearch，支持本地段落检索。', heading: '检索', code: false },
    { text: '重复的一段：全文检索使用 MiniSearch。', heading: '检索', code: false },
  ]
  const annotations = [{
    id: 'hl-1',
    quote: '全文检索使用 MiniSearch',
    note: '检索方案',
    color: 'yellow',
    status: 'active',
    updatedAt: '2026-12-03T00:00:00.000Z',
  }]
  const ranked = rankEvidenceForClip({
    meta,
    paragraphs,
    annotations,
    terms: matchTerms('全文检索用了什么'),
  })
  assert.ok(ranked.paragraphItems.length >= 2)
  const top = ranked.paragraphItems.sort((a, b) => b.score - a.score)[0]
  assert.match(top.text, /MiniSearch/)
  assert.equal(top.heading, '检索')
  assert.equal(top.annotations[0].annotationId, 'hl-1')
  assert.ok(top.quote.includes('MiniSearch'))
  assert.equal(ranked.annotationItems.length, 0)
})

test('rankEvidenceForClip emits annotation evidence for note-only matches', () => {
  const meta = { id: 'clip-1', title: '文章', site: '', url: 'https://example.com' }
  const paragraphs = [{ text: '正文完全不提那个词。', heading: '', code: false }]
  const annotations = [{
    id: 'hl-2',
    quote: '另一段引文',
    note: '这里讲了降级策略',
    color: 'green',
    status: 'active',
    updatedAt: '2026-12-03T00:00:00.000Z',
  }]
  const ranked = rankEvidenceForClip({
    meta,
    paragraphs,
    annotations,
    terms: matchTerms('降级策略'),
  })
  assert.equal(ranked.paragraphItems.length, 0)
  assert.equal(ranked.annotationItems.length, 1)
  assert.equal(ranked.annotationItems[0].kind, 'annotation')
  assert.equal(ranked.annotationItems[0].annotationId, 'hl-2')
  assert.match(ranked.annotationItems[0].text, /降级策略/)
})

test('cleanInlineMarkdown preserves angle brackets, code and snake_case identifiers', () => {
  const comparison = '在代码里要检查 x < y and y > z 这个条件是否成立。'
  assert.equal(cleanInlineMarkdown(comparison), comparison)
  assert.equal(cleanInlineMarkdown('Use `Array<T>` in TypeScript.'), 'Use Array<T> in TypeScript.')
  const identifiers = 'Set user_id and api_key before deploying this service.'
  assert.equal(cleanInlineMarkdown(identifiers), identifiers)
  assert.ok(scoreTerms(identifiers, matchTerms('user')) > 0)
})

test('matchTerms drops filler-only Chinese questions', () => {
  assert.deepEqual(matchTerms('为什么'), [])
  assert.deepEqual(matchTerms('请告诉我'), [])
  assert.ok(matchTerms('如何提高阅读效率').includes('提高'))
})

test('rankEvidenceForClip positions excerpts on whole-word matches', () => {
  const text = `${'x'.repeat(400)} said ${'y'.repeat(2_000)} AI deployment matters`
  const ranked = rankEvidenceForClip({
    meta: { id: 'clip-1', title: '文章', site: '', url: 'https://example.com' },
    paragraphs: [{ text, heading: '', code: false }],
    annotations: [],
    terms: matchTerms('AI'),
  })
  assert.equal(ranked.paragraphItems.length, 1)
  assert.match(ranked.paragraphItems[0].text, /AI deployment/)
  assert.match(ranked.paragraphItems[0].quote, /AI deployment/)
})

test('rankEvidenceForClip emits surrogate-safe quotes', () => {
  const text = `${'😀'.repeat(10)}xxx${'检索'.repeat(100)}`
  const ranked = rankEvidenceForClip({
    meta: { id: 'clip-1', title: '文章', site: '', url: 'https://example.com' },
    paragraphs: [{ text, heading: '', code: false }],
    annotations: [],
    terms: matchTerms('检索'),
  })
  const quote = ranked.paragraphItems[0].quote
  assert.equal(typeof quote.toWellFormed === 'function' ? quote.toWellFormed() : quote, quote)
  assert.doesNotThrow(() => encodeURIComponent(quote))
})

test('rankEvidenceForClip keeps annotation boosts scoped to the annotated paragraph', () => {
  const ranked = rankEvidenceForClip({
    meta: { id: 'clip-a', title: '文章', site: '', url: 'https://example.com' },
    paragraphs: [
      { text: '这是一段与主题毫无关系的引文内容，用来做批注。', heading: '', code: false },
      { text: '这一段只是顺带提到缓存一次而已。', heading: '', code: false },
    ],
    annotations: [{
      id: 'hl-3',
      quote: '这是一段与主题毫无关系的引文内容',
      note: '缓存笔记',
      color: 'yellow',
      status: 'active',
      updatedAt: '2026-12-03T00:00:00.000Z',
    }],
    terms: matchTerms('缓存'),
  })
  const weak = ranked.paragraphItems.find(item => item.text.includes('顺带提到缓存'))
  assert.ok(weak)
  assert.equal(weak.annotations.length, 0)
  assert.ok(weak.score < 3.5)
})

test('extractParagraphs keeps short answers and short code lines', () => {
  const blocks = extractParagraphs('## 结论\n\n使用缓存。\n\n```\nnpm i\n```')
  assert.ok(blocks.some(block => block.text === '使用缓存。'))
  assert.ok(blocks.some(block => block.code === true && block.text === 'npm i'))
})

test('packEvidence dedupes, sorts by score and enforces the character budget', () => {
  const items = [
    { kind: 'paragraph', clipId: 'a', title: 'A', site: '', text: '重复段落内容。', quote: '重复段落内容。', score: 5, annotations: [] },
    { kind: 'paragraph', clipId: 'b', title: 'B', site: '', text: '重复段落内容。', quote: '重复段落内容。', score: 3, annotations: [{ annotationId: 'hl-9', quote: 'q', note: 'n', color: 'yellow' }] },
    { kind: 'paragraph', clipId: 'c', title: 'C', site: '', text: '第二段匹配内容。', quote: '第二段匹配内容。', score: 4, annotations: [] },
    { kind: 'paragraph', clipId: 'd', title: 'D', site: '', text: '第三段匹配内容。', quote: '第三段匹配内容。', score: 2, annotations: [] },
  ]
  const packed = packEvidence(items, { limit: 2, maxChars: 100 })
  assert.equal(packed.items.length, 2)
  assert.equal(packed.items[0].title, 'A')
  assert.equal(packed.items[0].annotations[0].annotationId, 'hl-9')
  assert.equal(packed.items[1].title, 'C')
  assert.equal(packed.clipped, true)
  const tight = packEvidence([{ kind: 'paragraph', clipId: 'x', title: 'X', site: '', text: 'x'.repeat(600), quote: 'x', score: 1, annotations: [] }], { limit: 5, maxChars: 500 })
  assert.equal(tight.items.length, 0)
  assert.equal(tight.clipped, true)
})

test('clipDeepLink encodes clip ids, quotes and annotation ids', () => {
  assert.equal(clipDeepLink('clip-1'), '/dsh-reading-inbox/?open=clip-1')
  assert.equal(
    clipDeepLink('clip 1', { quote: '一句话 & 符号' }),
    '/dsh-reading-inbox/?open=clip%201&quote=%E4%B8%80%E5%8F%A5%E8%AF%9D%20%26%20%E7%AC%A6%E5%8F%B7',
  )
  assert.equal(
    clipDeepLink('clip-1', { quote: 'ignored', annotationId: 'hl 1' }),
    '/dsh-reading-inbox/?open=clip-1&annotation=hl%201',
  )
  assert.equal(clipDeepLink(''), '')
})

test('buildCitation keeps the quote, source and deep link', () => {
  const citation = buildCitation({
    title: '文章标题',
    site: 'example.com',
    text: '引文内容',
    deepLink: '/dsh-reading-inbox/?open=clip-1',
  })
  assert.match(citation, /> 引文内容/)
  assert.match(citation, /《文章标题》 · example\.com/)
  assert.match(citation, /\/dsh-reading-inbox\/\?open=clip-1/)
})

test('buildCitation escapes Markdown links and raw HTML from clip metadata', () => {
  const citation = buildCitation({
    title: '![x](https://evil.example/pixel)',
    site: 'example.com',
    text: '![x](https://evil.example/pixel) <img src=x onerror=1>',
    deepLink: '/dsh-reading-inbox/?open=clip-1',
  })
  assert.equal(citation.includes('![x](https://evil.example/pixel)'), false)
  assert.equal(citation.includes('<img src=x'), false)
  assert.match(citation, /!\\\[x\\\]/)
  assert.match(citation, /&lt;img src=x/)
})

test('buildCitation includes the note for annotation evidence', () => {
  const citation = buildCitation({
    kind: 'annotation',
    title: '文章',
    site: '',
    text: '这里讲了降级策略',
    deepLink: '/dsh-reading-inbox/?open=clip-1&annotation=hl-1',
    annotations: [{ annotationId: 'hl-1', quote: '某段引文', note: '这里讲了降级策略', color: 'green' }],
  })
  assert.match(citation, /批注：这里讲了降级策略/)
})

test('packEvidence keeps distinct long paragraphs with a shared prefix', () => {
  const prefix = '相同的开头'.repeat(90)
  const packed = packEvidence([
    { kind: 'paragraph', clipId: 'a', title: 'A', site: '', text: `${prefix}结尾甲`, quote: '',
      score: 3, annotations: [] },
    { kind: 'paragraph', clipId: 'b', title: 'B', site: '', text: `${prefix}结尾乙`, quote: '',
      score: 2, annotations: [] },
  ], { limit: 5, maxChars: 20_000 })
  assert.equal(packed.items.length, 2)
})