import assert from 'node:assert/strict'
import test from 'node:test'
import { buildAnnotationAnchor, resolveAnnotation, resolveAnnotations } from '../src/annotations.js'

test('buildAnnotationAnchor records quote, offsets and context', () => {
  const text = '甲。重点一。乙。重点二。丙。'
  const anchor = buildAnnotationAnchor(text, { quote: '重点一' })
  assert.equal(anchor.quote, '重点一')
  assert.equal(anchor.startOffset, 2)
  assert.equal(anchor.endOffset, 5)
  assert.match(anchor.prefix, /甲。$/)
  assert.match(anchor.suffix, /^。乙。/)
})

test('resolveAnnotation re-anchors by quote when text shifts', () => {
  const text = '甲。重点一。乙。'
  const anchor = buildAnnotationAnchor(text, { quote: '重点一' })
  const resolved = resolveAnnotation(`新增。${text}`, { ...anchor, id: 'hl-1', color: 'yellow', note: '' })
  assert.equal(resolved.status, 'active')
  assert.equal(resolved.startOffset, anchor.startOffset + 3)
  assert.equal(resolved.endOffset, anchor.endOffset + 3)
})

test('resolveAnnotation uses context to disambiguate repeated quotes', () => {
  const text = '开头。重点。中间。重点。结尾。'
  const first = buildAnnotationAnchor(text, { quote: '重点' })
  const second = buildAnnotationAnchor(text, {
    quote: '重点',
    startOffset: 9,
    endOffset: 11,
    prefix: '中间。',
    suffix: '。结尾。',
  })
  assert.notEqual(first.startOffset, second.startOffset)

  const shifted = `新。${text}`
  const resolvedFirst = resolveAnnotation(shifted, { ...first, id: 'hl-1', color: 'yellow', note: '' })
  const resolvedSecond = resolveAnnotation(shifted, { ...second, id: 'hl-2', color: 'blue', note: '' })
  assert.equal(resolvedFirst.startOffset, first.startOffset + 2)
  assert.equal(resolvedSecond.startOffset, second.startOffset + 2)
})

test('resolveAnnotation marks removed text as stale and never invents offsets', () => {
  const anchor = buildAnnotationAnchor('甲。重点。', { quote: '重点' })
  const resolved = resolveAnnotation('完全不同的正文', { ...anchor, id: 'hl-1', color: 'yellow', note: '' })
  assert.equal(resolved.status, 'stale')
  assert.equal(resolved.startOffset, -1)
  assert.equal(resolved.endOffset, -1)
})

test('offsets use Unicode code points, not UTF-16 units', () => {
  const text = '😀开头，重点。'
  const anchor = buildAnnotationAnchor(text, { quote: '重点' })
  assert.equal(anchor.startOffset, 4)
  assert.equal(anchor.endOffset, 6)

  const resolved = resolveAnnotation(text, { ...anchor, id: 'hl-1', color: 'yellow', note: '' })
  assert.equal(resolved.status, 'active')
  assert.equal(resolved.startOffset, 4)
  assert.equal(resolved.endOffset, 6)
})

test('buildAnnotationAnchor accepts a valid offset pair without a quote', () => {
  const text = '😀开头，重点。'
  const anchor = buildAnnotationAnchor(text, { startOffset: 4, endOffset: 6 })
  assert.equal(anchor.quote, '重点')
  assert.equal(anchor.startOffset, 4)
  assert.equal(anchor.endOffset, 6)
})

test('buildAnnotationAnchor rejects empty or unlocatable selections', () => {
  assert.throws(() => buildAnnotationAnchor('正文', {}), /quote/)
  assert.throws(() => buildAnnotationAnchor('正文', { quote: '不存在的句子' }), /找不到引文/)
  assert.throws(() => buildAnnotationAnchor('正文', { startOffset: 0, endOffset: 99 }), /quote/)
})

test('buildAnnotationAnchor accepts Markdown-formatted agent quotes', () => {
  const text = 'This domain is for use in documentation examples.'
  const anchor = buildAnnotationAnchor(text, { quote: '**This domain** is for use' })
  assert.equal(anchor.quote, 'This domain is for use')
  assert.equal(anchor.startOffset, 0)
  assert.equal(anchor.endOffset, 22)
})

test('plain-text fallback strips links and inline code', () => {
  const text = 'Use reading_highlight to mark this passage.'
  const anchor = buildAnnotationAnchor(text, {
    quote: 'Use `reading_highlight` to [mark](https://example.com) this passage.',
  })
  assert.equal(anchor.quote, 'Use reading_highlight to mark this passage.')
  assert.equal(anchor.startOffset, 0)
  assert.equal(anchor.endOffset, text.length)
})

test('resolveAnnotations filters invalid records and preserves order', () => {
  const text = '甲。重点。'
  const anchor = buildAnnotationAnchor(text, { quote: '重点' })
  const list = resolveAnnotations(text, [
    null,
    { id: 'hl-1', ...anchor, color: 'yellow', note: '' },
    { id: 'hl-2', ...anchor, color: 'green', note: '' },
  ])
  assert.equal(list.length, 2)
  assert.deepEqual(list.map(item => item.id), ['hl-1', 'hl-2'])
  assert.ok(list.every(item => item.status === 'active'))
})