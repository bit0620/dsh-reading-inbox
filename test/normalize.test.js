import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeTags, normalizeUrl } from '../src/store.js'

test('normalizeTags dedupes case-insensitively and caps length/count', () => {
  assert.deepEqual(
    normalizeTags(['#AI', 'ai', 'Machine   Learning', 'a,b', '', 'x'.repeat(41)]),
    ['AI', 'Machine Learning', 'a b'],
  )
  assert.equal(normalizeTags(Array.from({ length: 25 }, (_, index) => `tag-${index}`)).length, 20)
})

test('normalizeUrl drops fragments and tracking parameters', () => {
  assert.equal(
    normalizeUrl('https://example.com/a?utm_source=x&q=1#section'),
    'https://example.com/a?q=1',
  )
  assert.throws(() => normalizeUrl('ftp://example.com/file'), /只允许 http\/https/)
  assert.throws(() => normalizeUrl('not a url'), /URL 格式不正确/)
})