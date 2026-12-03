import assert from 'node:assert/strict'
import test from 'node:test'
import { chunkSpeechText } from '../web/tts.js'

test('chunkSpeechText splits Chinese sentences and keeps punctuation', () => {
  const chunks = chunkSpeechText('第一句话。第二句话！第三句话？最后一段…')
  assert.deepEqual(chunks, ['第一句话。', '第二句话！', '第三句话？', '最后一段…'])
})

test('chunkSpeechText returns no chunks for blank text', () => {
  assert.deepEqual(chunkSpeechText('   \n\t '), [])
  assert.deepEqual(chunkSpeechText(null), [])
})

test('chunkSpeechText caps long chunks at word boundaries', () => {
  const text = 'word '.repeat(80).trim()
  const chunks = chunkSpeechText(text, 60)
  assert.ok(chunks.length > 1)
  for (const chunk of chunks) assert.ok(chunk.length <= 60, chunk)
  assert.equal(chunks.join(' '), text)
})

test('chunkSpeechText hard-cuts long unbroken CJK text', () => {
  const text = '汉'.repeat(500)
  const chunks = chunkSpeechText(text, 100)
  assert.equal(chunks.length, 5)
  for (const chunk of chunks) assert.ok(chunk.length <= 100)
  assert.equal(chunks.join(''), text)
})