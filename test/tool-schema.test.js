import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { loadConfig } from '../src/config.js'
import { ReadingInbox } from '../src/store.js'
import { registerTools } from '../src/tools.js'

// Keep output schemas honest: strict DSH runtimes reject a successful tool
// result when it contains a property the output schema does not declare.
// These calls cover the local, deterministic tools; AI/network tools are
// covered by their own tests because they need a model or a live endpoint.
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

function collectTools(inbox) {
  const tools = new Map()
  registerTools({ tools: { register(definition) { tools.set(definition.name, definition) } } }, { inbox })
  return tools
}

test('every deterministic reading tool returns only fields declared by its output schema', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-tool-schema-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  await mkdir(join(dir, 'imports'), { recursive: true })
  await writeFile(join(dir, 'imports', 'empty.json'), '{"version":1,"clips":[]}', 'utf8')

  const inbox = new ReadingInbox(loadConfig({ DSH_READING_INBOX_DIR: dir }))
  const tools = collectTools(inbox)
  const clip = await inbox.saveText({ title: 'schema audit', text: 'hello world schema audit' })
  await inbox.upsertFeed('https://example.com/feed.xml', 'schema feed', 'https://example.com', [])
  await inbox.createCollection('schema collection')

  const calls = {
    reading_save_text: { title: 'schema audit 2', text: 'hello again' },
    reading_search: { query: 'hello' },
    reading_list: {},
    reading_views: {},
    reading_tags: { action: 'list' },
    reading_rules: { action: 'list' },
    reading_stats: {},
    reading_report: { days: 7 },
    reading_collections: { action: 'list' },
    reading_export: { format: 'json' },
    reading_import: { path: 'imports/empty.json' },
    reading_feeds: { action: 'list' },
    reading_read: { id: clip.id },
    reading_evidence: { query: 'hello' },
    reading_note: { id: clip.id, note: 'schema note' },
    reading_update: { id: clip.id, status: 'read' },
    reading_trash: { action: 'list' },
    reading_bulk: { action: 'update', ids: [clip.id], status: 'read' },
    reading_repair: { id: clip.id, dryRun: true },
    reading_audit: {},
    reading_highlight: { id: clip.id, action: 'list' },
  }

  for (const [name, args] of Object.entries(calls)) {
    const tool = tools.get(name)
    assert.ok(tool, `${name} should be registered`)
    const result = await tool.execute(args, { signal: new AbortController().signal })
    assertMatchesSchema(tool.output.schema, result, name)
  }
})
