import assert from 'node:assert/strict'
import test from 'node:test'
import { registerTools } from '../src/tools.js'

const annotation = {
  id: 'hl-test',
  quote: '重点句',
  prefix: '前文',
  suffix: '后文',
  startOffset: 3,
  endOffset: 6,
  color: 'yellow',
  note: '笔记',
  status: 'active',
  createdAt: '2026-11-29T00:00:00.000Z',
  updatedAt: '2026-11-29T00:00:00.000Z',
}

function collectTools() {
  const tools = new Map()
  registerTools({
    tools: {
      register(definition) {
        tools.set(definition.name, definition)
      },
    },
  }, {
    inbox: {
      async addAnnotation() { return annotation },
      async listAnnotations() { return [annotation] },
      async updateAnnotation() { return annotation },
      async deleteAnnotation() { return { count: 0 } },
      async enrich(id) {
        return { id, summary: '摘要', aiTags: ['AI标签'], provider: 'fake', model: 'fake-1' }
      },
    },
  })
  return tools
}

test('reading_enrich requires an id and forwards the execution signal', async () => {
  const tools = collectTools()
  const tool = tools.get('reading_enrich')
  assert.ok(tool)
  assert.deepEqual(tool.parameters.required, ['id'])
  assert.ok(tool.output.schema.required.includes('summary'))
  assert.ok(tool.output.schema.required.includes('aiTags'))

  const result = await tool.execute({ id: 'clip' }, { signal: new AbortController().signal })
  assert.equal(result.summary, '摘要')
  assert.deepEqual(result.aiTags, ['AI标签'])
  await assert.rejects(() => tool.execute({}, {}), /requires `id`/)
})

test('reading_views lists views and search/list forward view filters', async () => {
  const views = [{
    id: 'view-1',
    name: '未读',
    query: 'is:unread',
    createdAt: '2026-11-29T00:00:00.000Z',
    updatedAt: '2026-11-29T00:00:00.000Z',
  }]
  const calls = []
  const tools = new Map()
  registerTools({
    tools: {
      register(definition) {
        tools.set(definition.name, definition)
      },
    },
  }, {
    inbox: {
      async list(options) {
        calls.push(options)
        return { total: 0, offset: 0, limit: 20, items: [] }
      },
      async listViews() {
        return views
      },
    },
  })

  const search = tools.get('reading_search')
  await search.execute({ query: '', view: '未读' }, {})
  assert.equal(calls[0].view, '未读')

  const list = tools.get('reading_list')
  await list.execute({ view: 'view-1' }, {})
  assert.equal(calls[1].view, 'view-1')

  const viewTool = tools.get('reading_views')
  assert.ok(viewTool)
  assert.deepEqual(viewTool.parameters.required, [])
  const result = await viewTool.execute({}, {})
  assert.deepEqual(result.views, views)
})

test('reading_highlight exposes a single action-based tool with a stable output shape', async () => {
  const tools = collectTools()
  const tool = tools.get('reading_highlight')
  assert.ok(tool)
  assert.deepEqual(tool.parameters.required, ['id', 'action'])
  assert.deepEqual(tool.parameters.properties.action.enum, ['create', 'list', 'update', 'delete'])
  assert.deepEqual(tool.output.schema.required, ['ok', 'count'])

  const created = await tool.execute({ id: 'clip', action: 'create', quote: '重点句' }, {})
  assert.equal(created.ok, true)
  assert.equal(created.annotation.annotationId, 'hl-test')
  assert.equal(created.count, 1)

  const listed = await tool.execute({ id: 'clip', action: 'list' }, {})
  assert.equal(listed.annotations[0].annotationId, 'hl-test')
  assert.equal(listed.annotations[0].startOffset, 3)

  const updated = await tool.execute({ id: 'clip', action: 'update', annotationId: 'hl-test', note: '新笔记' }, {})
  assert.equal(updated.annotation.note, '笔记')

  const deleted = await tool.execute({ id: 'clip', action: 'delete', annotationId: 'hl-test' }, {})
  assert.equal(deleted.count, 0)
  assert.equal(deleted.ok, true)
})