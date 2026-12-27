import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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

function assertMatchesSchema(schema, value, path = 'value') {
  if (schema === null || typeof schema !== 'object') return
  if (schema.type === 'object') {
    assert.ok(value !== null && typeof value === 'object' && !Array.isArray(value), `${path} must be an object`)
    for (const key of schema.required ?? []) {
      assert.ok(Object.hasOwn(value, key) && value[key] !== undefined, `${path}.${key} is required by the output schema`)
    }
    for (const [key, child] of Object.entries(schema.properties ?? {})) {
      if (value[key] !== undefined) assertMatchesSchema(child, value[key], `${path}.${key}`)
    }
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(value)) {
        assert.ok(Object.hasOwn(schema.properties ?? {}, key), `${path}.${key} is not declared in the output schema`)
      }
    }
    return
  }
  if (schema.type === 'array') {
    assert.ok(Array.isArray(value), `${path} must be an array`)
    if (schema.items !== undefined) {
      value.forEach((entry, index) => assertMatchesSchema(schema.items, entry, `${path}[${index}]`))
    }
    return
  }
  if (schema.type === 'integer') {
    assert.ok(Number.isInteger(value), `${path} must be an integer`)
    return
  }
  if (schema.type === 'number') {
    assert.ok(typeof value === 'number' && Number.isFinite(value), `${path} must be a number`)
    return
  }
  if (schema.type === 'boolean') {
    assert.ok(typeof value === 'boolean', `${path} must be a boolean`)
    return
  }
  if (schema.type === 'string') assert.ok(typeof value === 'string', `${path} must be a string`)
}

function collectTools() {
  const tools = new Map()
  const clipCalls = []
  let feedFullText = false
  let feedTitle = '测试订阅'
  let storedNote = ''
  registerTools({
    tools: {
      register(definition) {
        tools.set(definition.name, definition)
      },
    },
  }, {
    inbox: {
      async clip(url, options) {
        clipCalls.push({ url, options })
        return {
          id: 'clip-1',
          title: '文章',
          url,
          site: 'example.com',
          author: '',
          published: '',
          clippedAt: '2026-12-07T00:00:00.000Z',
          tags: [],
          status: 'unread',
          excerpt: '摘要',
          wordCount: 10,
          charCount: 10,
          lang: 'zh',
          images: 0,
          truncated: false,
          annotationCount: 0,
          summary: '',
          aiTags: [],
          progress: { percent: 0, offset: 0, anchor: '', updatedAt: '' },
          bookmark: false,
          pinned: false,
          collectionIds: [],
          originalBytes: 10,
          originalSha256: '',
          originalVersions: 0,
          duplicate: false,
          preview: '正文',
        }
      },
      async addAnnotation() { return annotation },
      async listAnnotations() { return [annotation] },
      async updateAnnotation() { return annotation },
      async deleteAnnotation() { return { count: 0 } },
      async listRules() { return [] },
      async createRule(input) { return { id: 'rule-1', ...input } },
      async updateRule(id, patch) { return { id, ...patch } },
      async deleteRule() { return { count: 0 } },
      async checkLinks() {
        return { checked: 2, broken: 1, results: [{ id: 'clip-1', title: '坏链接', url: 'https://example.com', ok: false, status: 404, error: 'HTTP 404' }] }
      },
      async enrich(id) {
        return {
          id,
          title: '文章',
          url: 'https://example.com/article',
          site: 'example.com',
          author: '',
          published: '',
          clippedAt: '2026-12-07T00:00:00.000Z',
          tags: [],
          status: 'unread',
          excerpt: '摘要',
          wordCount: 10,
          charCount: 10,
          lang: 'zh',
          images: 0,
          truncated: false,
          annotationCount: 0,
          summary: '摘要',
          aiTags: ['AI标签'],
          progress: { percent: 0, offset: 0, anchor: '', updatedAt: '' },
          bookmark: false,
          pinned: false,
          collectionIds: [],
          originalBytes: 10,
          originalSha256: '',
          originalVersions: 0,
          provider: 'fake',
          model: 'fake-1',
        }
      },
      async translate(id) {
        return {
          markdown: `# 译文 ${id}`,
          html: `<h1>译文 ${id}</h1>`,
          provider: 'fake',
          model: 'fake-1',
          generatedAt: '2026-12-04T00:00:00.000Z',
        }
      },
      async digest(options) {
        return { markdown: '# 简报', articles: [{ id: 'clip-1', title: '文章' }], provider: 'fake', model: 'fake-1' }
      },
      async repairClip(id, options) {
        return {
          ok: true,
          id,
          assets: 2,
          missing: 1,
          repaired: 1,
          remoteImages: 0,
          dryRun: options.dryRun === true,
          warnings: [],
        }
      },
      async listTrash() {
        return [{
          id: 'clip-1',
          title: '文章',
          url: 'https://example.com',
          site: 'example.com',
          tags: ['标签'],
          status: 'unread',
          wordCount: 10,
          excerpt: '摘要',
          deletedAt: '2026-12-01T00:00:00.000Z',
        }]
      },
      async trashClip(id) {
        return { id, title: '文章', deletedAt: '2026-12-01T00:00:00.000Z' }
      },
      async restoreClip(id) {
        return { item: { id, title: '文章' }, urlConflict: false }
      },
      async purgeTrashItem() {
        return { count: 0 }
      },
      async emptyTrash() {
        return { count: 1 }
      },
      async bulkUpdate(ids) {
        return { requested: ids.length, updated: ids.length, missing: [], warnings: [] }
      },
      async bulkTrash(ids) {
        return {
          requested: ids.length,
          trashed: ids.map(id => ({ id, title: id, deletedAt: '2026-12-01T00:00:00.000Z' })),
          missing: [],
          failed: [],
          count: ids.length,
        }
      },
      async importFeed(url, options) {
        const auto = options.fullText === true
        if (auto) feedFullText = true
        return {
          feed: { title: '测试订阅', site: 'https://example.com', url, entries: 2 },
          imported: 2,
          skipped: 0,
          fullTextFetched: auto ? 2 : 0,
          fullTextFailed: 0,
          fullTextDeferred: 0,
          limit: options.limit ?? 20,
          errors: [],
        }
      },
      async getNote(id) {
        return { id, note: storedNote }
      },
      async saveNote(id, note) {
        storedNote = String(note ?? '').trim()
        return { id, note: storedNote }
      },
      async listTags() {
        return [{ name: '旧标签', count: 2 }]
      },
      async listFeeds() {
        return [{
          id: 'feed-1',
          url: 'https://example.com/feed.xml',
          title: feedTitle,
          site: 'https://example.com',
          tags: [],
          fullText: feedFullText,
          refreshMinutes: 30,
          includeKeywords: [],
          excludeKeywords: [],
          count: 2,
          unread: 1,
          addedAt: '2026-01-01T00:00:00.000Z',
          lastFetchedAt: '',
          lastImportedAt: '',
          lastImported: 0,
          lastSkipped: 0,
          lastError: '',
        }]
      },
      async refreshFeeds() {
        return {
          results: [{ id: 'feed-1', title: '测试订阅', imported: 2, skipped: 0, fullTextFetched: 0, fullTextFailed: 0, fullTextDeferred: 0, error: '' }],
          imported: 2,
          skipped: 0,
          fullTextFetched: 0,
          fullTextFailed: 0,
          fullTextDeferred: 0,
          feeds: [],
        }
      },
      async updateFeed(id, patch) {
        feedFullText = patch.fullText === true
        if (typeof patch.title === 'string' && patch.title.trim() !== '') feedTitle = patch.title
        return {
          id,
          url: 'https://example.com/feed.xml',
          title: feedTitle,
          site: 'https://example.com',
          tags: [],
          fullText: feedFullText,
          count: 2,
          lastFetchedAt: '',
          lastImportedAt: '',
          lastImported: 0,
          lastSkipped: 0,
          lastError: '',
        }
      },
      async markFeedRead(id) {
        return { feedId: id, affected: 2 }
      },
      async removeFeed() {
        return { count: 0 }
      },
      async weeklyReport(options) {
        return {
          start: '2026-11-28',
          end: '2026-12-04',
          days: options.days ?? 7,
          clipped: 2,
          words: 120,
          readArticles: 1,
          notes: 1,
          activeDays: 1,
          topTags: [{ name: '标签', count: 2 }],
          topSites: [{ name: 'example.com', count: 2 }],
          markdown: '# 阅读箱周报',
        }
      },
      async audit() {
        return { ok: true, checked: 2, trashChecked: 0, issues: [] }
      },
      async stats() {
        return {
          all: 2,
          unread: 1,
          reading: 0,
          read: 1,
          archived: 0,
          words: 120,
          annotations: 3,
          notes: 1,
          activity: [{ date: '2026-12-01', count: 2 }],
          readActivity: [{ date: '2026-12-01', count: 1 }],
          readToday: 0,
          readStreak: 0,
          dailyGoal: 3,
          collections: 1,
          trash: 0,
          tags: [{ name: '标签', count: 2 }],
          sites: [{ name: 'example.com', count: 2 }],
          warnings: [],
        }
      },
      async renameTag(from, to) {
        return { from, to, affected: 2 }
      },
      async deleteTag(tag) {
        return { tag, affected: 2 }
      },
      async read(id) {
        return { id, content: '正文', note: '文章笔记', offset: 0, totalChars: 2, nextOffset: 2, hasMore: false, annotations: [annotation] }
      },
    },
  })
  tools.clipCalls = clipCalls
  return tools
}

test('reading_clip forwards the browser render policy', async () => {
  const tools = collectTools()
  const tool = tools.get('reading_clip')
  assert.ok(tool)
  assert.deepEqual(tool.parameters.properties.render.enum, ['auto', 'browser'])
  const result = await tool.execute(
    { url: 'https://example.com/article', render: 'browser' },
    { signal: new AbortController().signal },
  )
  assertMatchesSchema(tool.output.schema, result)
  assert.equal(result.id, 'clip-1')
  assert.equal(tools.clipCalls.length, 1)
  assert.equal(tools.clipCalls[0].options.render, 'browser')
})

test('reading_enrich requires an id and forwards the execution signal', async () => {
  const tools = collectTools()
  const tool = tools.get('reading_enrich')
  assert.ok(tool)
  assert.deepEqual(tool.parameters.required, ['id'])
  assert.ok(tool.output.schema.required.includes('summary'))
  assert.ok(tool.output.schema.required.includes('aiTags'))

  const result = await tool.execute({ id: 'clip' }, { signal: new AbortController().signal })
  assertMatchesSchema(tool.output.schema, result)
  assert.equal(result.summary, '摘要')
  assert.deepEqual(result.aiTags, ['AI标签'])
  await assert.rejects(() => tool.execute({}, {}), /requires `id`/)
})

test('reading_translate forwards id and renders translated Markdown', async () => {
  const tools = collectTools()
  const tool = tools.get('reading_translate')
  assert.ok(tool)
  assert.deepEqual(tool.parameters.required, ['id'])
  const result = await tool.execute({ id: 'clip-1' }, { signal: new AbortController().signal })
  assertMatchesSchema(tool.output.schema, result)
  assert.equal(result.markdown, '# 译文 clip-1')
  assert.equal(result.provider, 'fake')
  assert.match(tool.output.render({}, result)[0].text, /译文 clip-1/)
  await assert.rejects(() => tool.execute({}, {}), /requires `id`/)
})

test('reading_rules lists, creates and deletes rules', async () => {
  const tools = collectTools()
  const tool = tools.get('reading_rules')
  assert.ok(tool)
  const listed = await tool.execute({ action: 'list' })
  assert.deepEqual(listed.rules, [])
  const created = await tool.execute({ action: 'create', name: 'AI', keywords: ['AI'], actions: { addTags: ['AI'] } })
  assert.equal(created.rule.id, 'rule-1')
  const deleted = await tool.execute({ action: 'delete', ruleId: 'rule-1' })
  assert.equal(deleted.ok, true)
  await assert.rejects(() => tool.execute({ action: 'create', keywords: ['x'] }), /requires `name`/)
})

test('reading_links reports broken saved links', async () => {
  const tools = collectTools()
  const tool = tools.get('reading_links')
  assert.ok(tool)
  const result = await tool.execute({})
  assertMatchesSchema(tool.output.schema, result)
  assert.equal(result.checked, 2)
  assert.equal(result.broken, 1)
  assert.match(tool.output.render({}, result)[0].text, /坏链接/)
})

test('reading_digest exposes AI digest generation', async () => {
  const tools = collectTools()
  const tool = tools.get('reading_digest')
  assert.ok(tool)
  const result = await tool.execute({ limit: 5 })
  assertMatchesSchema(tool.output.schema, result)
  assert.equal(result.markdown, '# 简报')
  assert.equal(result.articles.length, 1)
  assert.equal(result.provider, 'fake')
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

test('reading_collections covers CRUD and membership actions', async () => {
  const collections = [{
    id: 'col-1',
    name: '阅读清单',
    description: '',
    count: 1,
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
      async listCollections() { return collections },
      async createCollection(name, description) {
        calls.push(['create', name, description])
        return collections[0]
      },
      async updateCollection(id, patch) {
        calls.push(['update', id, patch])
        return { ...collections[0], ...patch }
      },
      async deleteCollection(id) {
        calls.push(['delete', id])
        return { affectedClips: 1 }
      },
      async addItemToCollection(id, itemId) {
        calls.push(['add', id, itemId])
        return { collection: collections[0], item: { id: itemId } }
      },
      async removeItemFromCollection(id, itemId) {
        calls.push(['remove', id, itemId])
        return { collection: collections[0], item: { id: itemId } }
      },
      async list(options) {
        calls.push(['list', options])
        return { total: 0, offset: 0, limit: 20, items: [] }
      },
    },
  })

  const tool = tools.get('reading_collections')
  assert.ok(tool)
  assert.deepEqual(tool.parameters.required, ['action'])
  assert.deepEqual(tool.parameters.properties.action.enum, ['list', 'create', 'update', 'delete', 'add', 'remove'])

  const listed = await tool.execute({ action: 'list' }, {})
  assert.equal(listed.count, 1)
  assert.equal(listed.collections[0].name, '阅读清单')

  await tool.execute({ action: 'create', name: '新合集', description: '说明' }, {})
  assert.deepEqual(calls.at(-1), ['create', '新合集', '说明'])

  const added = await tool.execute({ action: 'add', id: 'col-1', itemId: 'clip-1' }, {})
  assert.equal(added.ok, true)
  assert.equal(added.collection.id, 'col-1')
  assert.deepEqual(calls.at(-1), ['add', 'col-1', 'clip-1'])

  await tool.execute({ action: 'remove', id: 'col-1', itemId: 'clip-1' }, {})
  assert.deepEqual(calls.at(-1), ['remove', 'col-1', 'clip-1'])

  const deleted = await tool.execute({ action: 'delete', id: 'col-1' }, {})
  assert.equal(deleted.affectedClips, 1)

  const search = tools.get('reading_search')
  await search.execute({ query: '', collection: '阅读清单' }, {})
  assert.equal(calls.at(-1)[1].collection, '阅读清单')
  const list = tools.get('reading_list')
  await list.execute({ collection: 'col-1' }, {})
  assert.equal(calls.at(-1)[1].collection, 'col-1')

  await assert.rejects(() => tool.execute({ action: 'create' }, {}), /requires `name`/)
})

test('reading_export and reading_import expose file-first backup tools', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-tools-transfer-'))
  t.after(async () => rm(dir, { recursive: true, force: true }))
  const tools = new Map()
  const exportCalls = []
  const inbox = {
    dir,
    async exportBundle(options) {
      exportCalls.push(options)
      return { clips: [{ meta: { id: 'clip-1' }, article: '正文' }], views: [], collections: [], skipped: [] }
    },
    async exportAllMarkdown() { return '# 备份' },
    async export(id) { return { markdown: `# ${id}` } },
    async list() { return { total: 1, offset: 0, limit: 200, items: [{ id: 'clip-1' }] } },
    async importBundle() {
      return { imported: 1, skipped: 0, viewsImported: 0, collectionsImported: 0, feedsImported: 0, rulesImported: 0, errors: [] }
    },
  }
  registerTools({
    tools: { register(definition) { tools.set(definition.name, definition) } },
  }, { inbox })

  const exportTool = tools.get('reading_export')
  assert.ok(exportTool)
  assert.match(exportTool.description, /omits original\.html snapshots/)
  assert.match(exportTool.description, /includeOriginal:true for full backups or migration/)
  assert.ok(exportTool.output.schema.required.includes('skippedCount'))
  assert.ok(exportTool.output.schema.required.includes('skipped'))
  assert.ok(exportTool.output.schema.required.includes('includeOriginal'))
  const exported = await exportTool.execute({ format: 'json', includeOriginal: true }, {})
  assert.equal(exported.ok, true)
  assert.equal(exported.clips, 1)
  assert.equal(exported.skippedCount, 0)
  assert.deepEqual(exported.skipped, [])
  assert.equal(exported.includeOriginal, true)
  assert.deepEqual(exportCalls.at(-1), { includeOriginal: true })
  assert.ok((await readFile(exported.path, 'utf8')).includes('clip-1'))
  const exportedText = exportTool.output.render({}, exported)[0].text
  assert.match(exportedText, /原文存档：已包含/)
  assert.match(exportedText, /sha256: [a-f0-9]{64}/)
  assert.doesNotMatch(exportedText, /正文读取失败/)

  const plain = await exportTool.execute({ format: 'json' }, {})
  assert.equal(plain.includeOriginal, false)
  assert.deepEqual(exportCalls.at(-1), { includeOriginal: false })
  assert.match(
    exportTool.output.render({}, plain)[0].text,
    /原文存档：未包含（完整备份\/迁移请加 includeOriginal:true）/,
  )
  assert.match(
    exportTool.output.render({}, { ...plain, skippedCount: 2 })[0].text,
    /注意：2 篇正文读取失败，未写入备份/,
  )
  assert.match(
    exportTool.output.render({ format: 'markdown' }, { ...plain, format: 'markdown', includeOriginal: false })[0].text,
    /Markdown 格式不包含 original.html/,
  )

  const importTool = tools.get('reading_import')
  assert.ok(importTool)
  const imports = join(dir, 'imports')
  await mkdir(imports, { recursive: true })
  await writeFile(join(imports, 'bundle.json'), '{"version":1,"clips":[]}', 'utf8')
  const imported = await importTool.execute({ path: 'imports/bundle.json' }, {})
  assertMatchesSchema(importTool.output.schema, imported)
  assert.equal(imported.imported, 1)
  await assert.rejects(() => importTool.execute({}, {}), /requires `path`/)
})

test('reading_read returns annotations in the tool shape', async () => {
  const tools = collectTools()
  const tool = tools.get('reading_read')
  assert.ok(tool)
  assert.ok(tool.output.schema.required.includes('annotations'))
  const result = await tool.execute({ id: 'clip' }, {})
  assert.equal(result.content, '正文')
  assert.equal(result.annotations[0].annotationId, 'hl-test')
  assert.equal(result.annotations[0].quote, '重点句')
  assert.match(tool.output.render({}, result)[0].text, /\[我的笔记\]/)
})

test('reading_repair forwards the clip id and dryRun', async () => {
  const tools = collectTools()
  const tool = tools.get('reading_repair')
  assert.ok(tool)
  const result = await tool.execute({ id: 'clip', dryRun: true }, { signal: new AbortController().signal })
  assert.equal(result.ok, true)
  assert.equal(result.dryRun, true)
  assert.equal(result.repaired, 1)
  await assert.rejects(() => tool.execute({}, {}), /requires `id`/)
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
test('reading_trash covers list, delete, restore, purge and empty', async () => {
  const tool = collectTools().get('reading_trash')
  assert.ok(tool)

  const listed = await tool.execute({ action: 'list' }, {})
  assert.equal(listed.count, 1)
  assert.equal(listed.items[0].id, 'clip-1')
  assert.match(tool.output.render({ action: 'list' }, listed)[0].text, /回收站：1 篇/)

  const deleted = await tool.execute({ action: 'delete', id: 'clip-1' }, {})
  assert.equal(deleted.title, '文章')
  assert.match(tool.output.render({ action: 'delete' }, deleted)[0].text, /移入回收站/)

  const restored = await tool.execute({ action: 'restore', id: 'clip-1' }, {})
  assert.equal(restored.id, 'clip-1')
  assert.match(tool.output.render({ action: 'restore' }, restored)[0].text, /已恢复/)

  const purged = await tool.execute({ action: 'purge', id: 'clip-1' }, {})
  assert.equal(purged.count, 0)
  assert.match(tool.output.render({ action: 'purge' }, purged)[0].text, /彻底删除/)

  const emptied = await tool.execute({ action: 'empty' }, {})
  assert.equal(emptied.count, 1)
  assert.match(tool.output.render({ action: 'empty' }, emptied)[0].text, /清空回收站/)

  await assert.rejects(() => tool.execute({ action: 'delete' }, {}), /requires `id`/)
})

test('reading_bulk updates and trashes multiple ids', async () => {
  const tool = collectTools().get('reading_bulk')
  assert.ok(tool)

  const updated = await tool.execute({ action: 'update', ids: ['clip-1', 'clip-2'], status: 'read', addTags: ['批量'] }, {})
  assert.equal(updated.updated, 2)
  assert.match(tool.output.render({ action: 'update' }, updated)[0].text, /批量更新：2/)

  const trashed = await tool.execute({ action: 'trash', ids: ['clip-1', 'clip-2'] }, {})
  assert.equal(trashed.trashed.length, 2)
  assert.match(tool.output.render({ action: 'trash' }, trashed)[0].text, /批量移入回收站：2/)

  await assert.rejects(() => tool.execute({ action: 'trash', ids: [] }, {}), /non-empty `ids`/)
})

test('reading_import_feed imports a feed and reports counts', async () => {
  const tool = collectTools().get('reading_import_feed')
  assert.ok(tool)
  const result = await tool.execute({ url: 'https://example.com/feed.xml', limit: 5, tags: ['订阅'] }, {})
  assertMatchesSchema(tool.output.schema, result)
  assert.equal(result.ok, true)
  assert.equal(result.feed.title, '测试订阅')
  assert.equal(result.imported, 2)
  assert.equal(result.fullTextFetched, 0)
  assert.match(tool.output.render({}, result)[0].text, /导入 2 条/)

  const withFullText = await tool.execute({ url: 'https://example.com/feed.xml', fullText: true }, {})
  assertMatchesSchema(tool.output.schema, withFullText)
  assert.equal(withFullText.fullTextFetched, 2)
  assert.match(tool.output.render({}, withFullText)[0].text, /自动抓取正文：成功 2 条/)
})

test('reading_tags lists, renames and deletes tags', async () => {
  const tool = collectTools().get('reading_tags')
  assert.ok(tool)
  const listed = await tool.execute({ action: 'list' }, {})
  assert.equal(listed.tags[0].name, '旧标签')
  assert.match(tool.output.render({ action: 'list' }, listed)[0].text, /旧标签/)

  const renamed = await tool.execute({ action: 'rename', from: '旧标签', to: '新标签' }, {})
  assert.equal(renamed.affected, 2)
  assert.match(tool.output.render({ action: 'rename' }, renamed)[0].text, /已重命名/)

  const deleted = await tool.execute({ action: 'delete', tag: '新标签' }, {})
  assert.equal(deleted.affected, 2)
  assert.match(tool.output.render({ action: 'delete' }, deleted)[0].text, /已删除/)
})

test('reading_feeds lists, refreshes and removes subscriptions', async () => {
  const tool = collectTools().get('reading_feeds')
  assert.ok(tool)
  const listed = await tool.execute({ action: 'list' }, {})
  assertMatchesSchema(tool.output.schema, listed)
  assert.equal(listed.feeds[0].title, '测试订阅')
  assert.match(tool.output.render({ action: 'list' }, listed)[0].text, /订阅源：1 个/)
  assert.match(tool.output.render({ action: 'list' }, listed)[0].text, /每 30 分钟刷新/)

  const updated = await tool.execute({ action: 'update', id: 'feed-1', fullText: true }, {})
  assertMatchesSchema(tool.output.schema, updated)
  assert.equal(updated.feeds[0].fullText, true)
  assert.match(tool.output.render({ action: 'update', id: 'feed-1' }, updated)[0].text, /已开启「测试订阅」自动抓取正文/)
  const renamed = await tool.execute({ action: 'update', id: 'feed-1', title: '新订阅名' }, {})
  assert.equal(renamed.feeds[0].title, '新订阅名')
  await assert.rejects(() => tool.execute({ action: 'update', id: 'feed-1' }, {}), /fullText/)

  const refreshed = await tool.execute({ action: 'refresh' }, {})
  assertMatchesSchema(tool.output.schema, refreshed)
  assert.equal(refreshed.imported, 2)
  assert.match(tool.output.render({ action: 'refresh' }, refreshed)[0].text, /刷新完成/)

  const marked = await tool.execute({ action: 'markRead', id: 'feed-1' }, {})
  assert.equal(marked.affected, 2)
  assert.match(tool.output.render({ action: 'markRead' }, marked)[0].text, /2 篇未读文章标为已读/)
  await assert.rejects(() => tool.execute({ action: 'markRead' }, {}), /requires `id`/)

  const removed = await tool.execute({ action: 'remove', id: 'feed-1' }, {})
  assert.equal(removed.ok, true)
  assert.match(tool.output.render({ action: 'remove' }, removed)[0].text, /已删除订阅源/)
})

test('reading_stats summarizes the inbox', async () => {
  const tool = collectTools().get('reading_stats')
  assert.ok(tool)
  const stats = await tool.execute({}, {})
  assertMatchesSchema(tool.output.schema, stats)
  assert.equal(stats.all, 2)
  assert.equal(stats.words, 120)
  assert.match(tool.output.render({}, stats)[0].text, /共 2 篇/)
  assert.match(tool.output.render({}, stats)[0].text, /120 字/)
})

test('reading_note saves, appends and clears an article note', async () => {
  const tool = collectTools().get('reading_note')
  assert.ok(tool)
  assert.deepEqual(tool.parameters.properties.mode.enum, ['replace', 'append'])
  assert.match(tool.description, /REPLACES the whole existing note/)
  assert.ok(tool.output.schema.required.includes('previousLength'))

  const saved = await tool.execute({ id: 'clip-1', note: '我的笔记' }, {})
  assert.equal(saved.note, '我的笔记')
  assert.equal(saved.previousLength, 0)
  assert.match(tool.output.render({}, saved)[0].text, /已保存文章笔记（4 字）/)

  const appended = await tool.execute({ id: 'clip-1', note: ' 追加一句 ', mode: 'append' }, {})
  assert.equal(appended.note, '我的笔记\n追加一句')
  assert.equal(appended.previousLength, 4)
  assert.match(
    tool.output.render({ mode: 'append' }, appended)[0].text,
    /已追加笔记（原 4 字 → 新 9 字）/,
  )

  const replaced = await tool.execute({ id: 'clip-1', note: '整篇重写' }, {})
  assert.equal(replaced.note, '整篇重写')
  assert.equal(replaced.previousLength, 9)
  assert.match(
    tool.output.render({}, replaced)[0].text,
    /已替换原笔记（原 9 字 → 新 4 字）/,
  )

  const cleared = await tool.execute({ id: 'clip-1', note: '' }, {})
  assert.equal(cleared.note, '')
  assert.equal(cleared.previousLength, 4)
  assert.match(tool.output.render({}, cleared)[0].text, /已清空文章笔记/)

  const fresh = collectTools().get('reading_note')
  const appendedFresh = await fresh.execute({ id: 'clip-2', note: '第一句', mode: 'append' }, {})
  assert.equal(appendedFresh.note, '第一句')
  assert.equal(appendedFresh.previousLength, 0)
  assert.match(
    fresh.output.render({ mode: 'append' }, appendedFresh)[0].text,
    /已追加笔记（原 0 字 → 新 3 字）/,
  )

  await assert.rejects(() => tool.execute({ id: 'clip-1' }, {}), /requires `note`/)
  await assert.rejects(() => tool.execute({ id: 'clip-1', note: 'x', mode: 'APPEND' }, {}), /mode 只能是/)
  await assert.rejects(() => tool.execute({ id: 'clip-1', note: '   ', mode: 'append' }, {}), /不能只有空白/)
  await assert.rejects(
    () => tool.execute({ id: 'clip-1', note: 'x'.repeat(20_001) }, {}),
    /20000 字上限/,
  )
  // CRLF text is measured after normalization; a raw 20,004-char note that
  // becomes 15,003 chars on disk is accepted.
  const crlf = await tool.execute({ id: 'clip-1', note: 'ab\r\n'.repeat(5_001) }, {})
  assert.ok(crlf.note.length > 14_000)
  assert.doesNotMatch(crlf.note, /\r/)
})

test('reading_report returns the weekly report markdown', async () => {
  const tool = collectTools().get('reading_report')
  assert.ok(tool)
  const report = await tool.execute({ days: 14 }, {})
  assert.equal(report.days, 14)
  assert.equal(report.clipped, 2)
  assert.match(tool.output.render({}, report)[0].text, /阅读箱周报/)
})

test('reading_audit reports a clean data directory', async () => {
  const tool = collectTools().get('reading_audit')
  assert.ok(tool)
  const result = await tool.execute({}, {})
  assert.equal(result.ok, true)
  assert.equal(result.checked, 2)
  assert.match(tool.output.render({}, result)[0].text, /数据检查通过/)
})

test('reading_evidence forwards the evidence options and renders citations', async () => {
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
      async evidence(options) {
        calls.push(options)
        return {
          query: options.query,
          totalChars: 12,
          clipped: false,
          items: [{
            kind: 'paragraph',
            clipId: options.clipId ?? 'clip-1',
            title: '文章',
            site: 'example.com',
            url: 'https://example.com',
            heading: '检索',
            code: false,
            text: '证据段落引文',
            quote: '证据段落引文',
            score: 6,
            annotations: [],
            deepLink: '/dsh-reading-inbox/?open=clip-1&quote=evidence',
            markdownCitation: '> 证据段落引文\n>\n> — 《文章》 · example.com\n> /dsh-reading-inbox/?open=clip-1&quote=evidence',
          }],
        }
      },
    },
  })

  const tool = tools.get('reading_evidence')
  assert.ok(tool)
  assert.deepEqual(tool.parameters.required, ['query'])
  assert.ok(tool.output.schema.properties.items.items.required.includes('markdownCitation'))

  const result = await tool.execute({ query: '检索', limit: 3, maxChars: 800, clipId: 'clip-1' }, {})
  assert.equal(result.items[0].clipId, 'clip-1')
  assert.deepEqual(calls.at(-1), { query: '检索', limit: 3, maxChars: 800, clipId: 'clip-1' })

  const rendered = tool.output.render({}, result)
  assert.match(rendered[0].text, /read-later evidence: 1 quote/)
  assert.match(rendered[0].text, /证据段落引文/)
  assert.match(rendered[0].text, /dsh-reading-inbox/)

  await assert.rejects(() => tool.execute({ query: '   ' }, {}), /requires a non-empty `query`/)
})

test('read/search outputs carry inbox deep links and quoted answer citations', async () => {
  const tools = new Map()
  const item = {
    id: 'clip-1',
    deepLink: '/dsh-reading-inbox/?open=clip-1',
    title: '文章',
    url: 'https://example.com/article',
    site: 'example.com',
    status: 'unread',
    clippedAt: '2026-12-07T00:00:00.000Z',
    tags: ['测试'],
  }
  registerTools({
    tools: {
      register(definition) {
        tools.set(definition.name, definition)
      },
    },
  }, {
    inbox: {
      async list() {
        return { total: 1, offset: 0, limit: 20, items: [item] }
      },
      async answer() {
        return {
          answer: '只根据证据回答。',
          citations: [{
            number: 1,
            clipId: 'clip-1',
            title: '文章',
            heading: '证据小节',
            quote: '证据原句',
            deepLink: '/dsh-reading-inbox/?open=clip-1&quote=evidence',
          }],
          provider: 'fake',
          model: 'fake-1',
          evidenceCount: 1,
        }
      },
    },
  })

  const search = tools.get('reading_search')
  const searched = search.output.render({}, await search.execute({ query: '证据' }, {}))[0].text
  assert.match(searched, /inbox: \/dsh-reading-inbox\/\?open=clip-1/)

  const answer = tools.get('reading_answer')
  const answeredValue = await answer.execute({ question: '证据？' }, {})
  assertMatchesSchema(answer.output.schema, answeredValue)
  const answered = answer.output.render({}, answeredValue)[0].text
  assert.match(answered, /《文章》 — 证据小节/)
  assert.match(answered, /> 证据原句/)
  assert.match(answered, /\/dsh-reading-inbox\/\?open=clip-1&quote=evidence/)
})
