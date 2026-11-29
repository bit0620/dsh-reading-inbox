import assert from 'node:assert/strict'
import test from 'node:test'
import { createCompletion, parseAiResult } from '../src/ai.js'

test('parseAiResult accepts fenced JSON and normalizes summary and tags', () => {
  const parsed = parseAiResult('```json\n{"summary":" 第一行\\n第二行 ","tags":["架构","架构"," AI ",""]}\n```')
  assert.equal(parsed.summary, '第一行 第二行')
  assert.deepEqual(parsed.tags, ['架构', 'AI'])
})

test('parseAiResult tolerates surrounding prose and rejects empty results', () => {
  const parsed = parseAiResult('结果如下：{"summary":"摘要","tags":["a"]} 以上。')
  assert.equal(parsed.summary, '摘要')
  assert.deepEqual(parsed.tags, ['a'])
  assert.throws(() => parseAiResult('{"summary":"","tags":[]}'), /没有返回摘要或标签/)
  assert.throws(() => parseAiResult('not json'), /不是合法 JSON/)
})

test('createCompletion is optional and maps the DSH stream to text', async () => {
  assert.equal(createCompletion({ get: () => undefined }), null)
  assert.equal(createCompletion({
    get(name) {
      if (name === 'llm') return { stream: () => [] }
      if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: '', model: '' }) }
      return undefined
    },
  }), null)

  let received
  const ctx = {
    get(name) {
      if (name === 'llm') {
        return {
          stream(options) {
            received = options
            return (async function* stream() {
              yield { type: 'text-delta', index: 0, text: '{"summary":"摘要",' }
              yield { type: 'text-delta', index: 0, text: '"tags":["标签"]}' }
              yield { type: 'finish', reason: { kind: 'stop' } }
            })()
          },
        }
      }
      if (name === 'agentDefaultModel') {
        return { currentSelection: () => ({ provider: 'fake', model: 'fake-1' }) }
      }
      return undefined
    },
  }
  const complete = createCompletion(ctx)
  const result = await complete('prompt', { system: 'system', signal: new AbortController().signal })
  assert.equal(result.text, '{"summary":"摘要","tags":["标签"]}')
  assert.equal(result.provider, 'fake')
  assert.equal(result.model, 'fake-1')
  assert.equal(received.system, 'system')
  assert.equal(received.maxTokens, 800)
  assert.equal(received.messages[0].content[0].text, 'prompt')
  assert.ok(received.signal instanceof AbortSignal)
})

test('createCompletion surfaces provider failures', async () => {
  const ctx = {
    get(name) {
      if (name === 'llm') {
        return {
          stream() {
            return (async function* stream() {
              yield { type: 'finish', reason: { kind: 'error', failure: { code: 'EMPTY_RESPONSE' } } }
            })()
          },
        }
      }
      if (name === 'agentDefaultModel') {
        return { currentSelection: () => ({ provider: 'p', model: 'm' }) }
      }
      return undefined
    },
  }
  await assert.rejects(() => createCompletion(ctx)('x'), /EMPTY_RESPONSE/)
})