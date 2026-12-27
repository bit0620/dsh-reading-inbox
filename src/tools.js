import { exportInbox, importInbox } from './transfer.js'

const progressSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    percent: { type: 'number' },
    offset: { type: 'integer' },
    anchor: { type: 'string' },
    updatedAt: { type: 'string' },
  },
  required: ['percent', 'offset', 'anchor', 'updatedAt'],
}

const metaProperties = {
  id: { type: 'string' },
  deepLink: { type: 'string' },
  title: { type: 'string' },
  url: { type: 'string' },
  site: { type: 'string' },
  author: { type: 'string' },
  published: { type: 'string' },
  clippedAt: { type: 'string' },
  tags: { type: 'array', items: { type: 'string' } },
  status: { type: 'string' },
  excerpt: { type: 'string' },
  wordCount: { type: 'integer' },
  charCount: { type: 'integer' },
  lang: { type: 'string' },
  images: { type: 'integer' },
  truncated: { type: 'boolean' },
  annotationCount: { type: 'integer' },
  note: { type: 'string' },
  summary: { type: 'string' },
  aiTags: { type: 'array', items: { type: 'string' } },
  progress: progressSchema,
  bookmark: { type: 'boolean' },
  pinned: { type: 'boolean' },
  collectionIds: { type: 'array', items: { type: 'string' } },
  originalBytes: { type: 'integer' },
  originalSha256: { type: 'string' },
  originalVersions: { type: 'integer' },
}

const metaRequired = [
  'id', 'title', 'url', 'site', 'author', 'published', 'clippedAt',
  'tags', 'status', 'excerpt', 'wordCount', 'charCount', 'lang', 'images', 'truncated',
  'annotationCount', 'summary', 'aiTags', 'progress', 'bookmark', 'pinned', 'collectionIds',
  'originalBytes', 'originalSha256', 'originalVersions',
]

const collectionSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'string' },
    name: { type: 'string' },
    description: { type: 'string' },
    count: { type: 'integer' },
    createdAt: { type: 'string' },
    updatedAt: { type: 'string' },
  },
  required: ['id', 'name', 'description', 'count', 'createdAt', 'updatedAt'],
}

const trashItemSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'string' },
    title: { type: 'string' },
    url: { type: 'string' },
    site: { type: 'string' },
    tags: { type: 'array', items: { type: 'string' } },
    status: { type: 'string' },
    wordCount: { type: 'integer' },
    excerpt: { type: 'string' },
    deletedAt: { type: 'string' },
  },
  required: ['id', 'title', 'url', 'site', 'tags', 'status', 'wordCount', 'excerpt', 'deletedAt'],
}

const annotationProperties = {
  annotationId: { type: 'string' },
  quote: { type: 'string' },
  prefix: { type: 'string' },
  suffix: { type: 'string' },
  startOffset: { type: 'integer' },
  endOffset: { type: 'integer' },
  color: { type: 'string' },
  note: { type: 'string' },
  status: { type: 'string' },
  createdAt: { type: 'string' },
  updatedAt: { type: 'string' },
}

const annotationRequired = [
  'annotationId', 'quote', 'prefix', 'suffix', 'startOffset', 'endOffset',
  'color', 'note', 'status', 'createdAt', 'updatedAt',
]

const annotationSchema = {
  type: 'object',
  additionalProperties: false,
  properties: annotationProperties,
  required: annotationRequired,
}

const evidenceAnnotationSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    annotationId: { type: 'string' },
    quote: { type: 'string' },
    note: { type: 'string' },
    color: { type: 'string' },
  },
  required: ['annotationId', 'quote', 'note', 'color'],
}

const evidenceItemSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    kind: { type: 'string', enum: ['paragraph', 'annotation'] },
    clipId: { type: 'string' },
    title: { type: 'string' },
    site: { type: 'string' },
    url: { type: 'string' },
    heading: { type: 'string' },
    code: { type: 'boolean' },
    text: { type: 'string' },
    quote: { type: 'string' },
    score: { type: 'number' },
    annotationId: { type: 'string' },
    annotations: { type: 'array', items: evidenceAnnotationSchema },
    deepLink: { type: 'string' },
    markdownCitation: { type: 'string' },
  },
  required: [
    'kind', 'clipId', 'title', 'site', 'url', 'heading', 'code', 'text', 'quote',
    'score', 'annotations', 'deepLink', 'markdownCitation',
  ],
}

function toolAnnotation(annotation) {
  return {
    annotationId: annotation.id,
    quote: annotation.quote,
    prefix: annotation.prefix ?? '',
    suffix: annotation.suffix ?? '',
    startOffset: Number.isInteger(annotation.startOffset) ? annotation.startOffset : -1,
    endOffset: Number.isInteger(annotation.endOffset) ? annotation.endOffset : -1,
    color: annotation.color ?? 'yellow',
    note: annotation.note ?? '',
    status: annotation.status ?? 'active',
    createdAt: annotation.createdAt,
    updatedAt: annotation.updatedAt,
  }
}

const clipProperties = {
  ...metaProperties,
  duplicate: { type: 'boolean' },
  preview: { type: 'string' },
}

const clipRequired = [...metaRequired, 'duplicate', 'preview']

const clipListSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    total: { type: 'integer' },
    offset: { type: 'integer' },
    limit: { type: 'integer' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: { ...metaProperties, snippet: { type: 'string' } },
        required: metaRequired,
      },
    },
  },
  required: ['total', 'offset', 'limit', 'items'],
}

function text(value) {
  return [{ type: 'text', text: value }]
}

function renderMeta(meta, lines = []) {
  lines.push(`《${meta.title}》`)
  lines.push(`id: ${meta.id}`)
  if (meta.deepLink) lines.push(`deepLink: ${meta.deepLink}`)
  lines.push(`source: ${meta.site || meta.url}`)
  lines.push(`url: ${meta.url}`)
  if (meta.author) lines.push(`author: ${meta.author}`)
  if (meta.published) lines.push(`published: ${meta.published}`)
  lines.push(`clipped: ${meta.clippedAt}`)
  lines.push(`tags: ${meta.tags.length > 0 ? meta.tags.join(', ') : '(none)'}`)
  lines.push(`status: ${meta.status}`)
  lines.push(`size: ${meta.wordCount} words / ${meta.charCount} chars${meta.truncated ? ' (truncated)' : ''}`)
  return lines
}

export function registerTools(ctx, { inbox }) {
  ctx.tools.register({
    name: 'reading_clip',
    description:
      'Save a web page to the local read-later library. Fetches the URL, extracts the main article, ' +
      'stores a Markdown copy plus the original HTML, and indexes it for full-text search. ' +
      'Use this when the user asks to clip, save, bookmark, or read a page later. Returns the clip id ' +
      'and a short preview. Duplicate URLs return the existing clip unless force is true.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        url: { type: 'string', description: 'http/https URL of the article.' },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional tags; up to 20, each at most 40 characters.',
        },
        force: {
          type: 'boolean',
          description: 'Re-clip and refresh an existing URL instead of returning the existing clip.',
        },
        assets: {
          type: 'string',
          enum: ['remote', 'local'],
          description: 'Image policy for this clip: local downloads images into the clip assets directory; remote keeps original URLs.',
        },
        render: {
          type: 'string',
          enum: ['auto', 'browser'],
          description: 'Rendering policy: browser opens the page in the local Chrome/Edge before extraction (for SPA or login-shell pages); auto first uses the normal fetch and retries in the browser only when extraction fails.',
        },
      },
      required: ['url'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: clipProperties,
        required: clipRequired,
      },
      render: (_args, value) => {
        const lines = renderMeta(value, [])
        if (value.duplicate) lines.push('note: this URL is already in the inbox; returning the existing clip.')
        lines.push('', 'preview:', value.preview)
        return text(lines.join('\n'))
      },
    },
    timeoutMs: 60_000,
    isConcurrencySafe: () => false,
    async execute(args, exec) {
      if (args === null || typeof args !== 'object' || typeof args.url !== 'string' || args.url.trim() === '') {
        throw new Error('reading_clip requires a non-empty `url`')
      }
      return inbox.clip(args.url, {
        tags: Array.isArray(args.tags) ? args.tags : [],
        force: args.force === true,
        assets: args.assets,
        render: args.render,
        signal: exec.signal,
      })
    },
  })

  ctx.tools.register({
    name: 'reading_save_text',
    description:
      'Save pasted text, Markdown, or HTML as a local reading-inbox clip when there is no fetchable URL. ' +
      'Use this for login-walled pages, paywalled snippets, selections, or notes the user wants to keep. ' +
      'Provide at least one of text, markdown, or html; title, url and tags are optional.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        title: { type: 'string', description: 'Optional title; first non-empty line is used otherwise.' },
        text: { type: 'string', description: 'Plain text content.' },
        markdown: { type: 'string', description: 'Markdown content; takes precedence over text.' },
        html: { type: 'string', description: 'HTML content; converted to Markdown and archived as original.html.' },
        url: { type: 'string', description: 'Optional source URL for attribution and duplicate detection.' },
        tags: { type: 'array', items: { type: 'string' } },
      },
      required: [],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: clipProperties,
        required: clipRequired,
      },
      render: (_args, value) => {
        const lines = renderMeta(value, [])
        if (value.duplicate) lines.push('note: this URL is already in the inbox; returning the existing clip.')
        lines.push('', 'preview:', value.preview)
        return text(lines.join('\n'))
      },
    },
    timeoutMs: 15_000,
    isConcurrencySafe: () => false,
    async execute(args) {
      return inbox.saveText({
        title: args?.title,
        text: args?.text,
        markdown: args?.markdown,
        html: args?.html,
        url: args?.url,
        tags: Array.isArray(args?.tags) ? args.tags : [],
      })
    },
  })

  ctx.tools.register({
    name: 'reading_search',
    description:
      'Search the local read-later library by full-text query, status, tag, and/or collection. ' +
      'Query filters: tag:security, is:unread, collection:AI-论文, site:example.com, after:2026-01-01, ' +
      'before:2026-12-31, has:highlight. Returns clip metadata plus a short snippet, not full bodies. ' +
      'Use reading_read to load an article.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        query: { type: 'string', description: 'Full-text query; empty means list by date.' },
        view: { type: 'string', description: 'Saved view name or id; overrides query. Use reading_views to discover names.' },
        status: {
          type: 'string',
          enum: ['all', 'unread', 'reading', 'read', 'archived'],
          description: 'Filter by reading status.',
        },
        tag: { type: 'string', description: 'Filter by one tag (case-insensitive).' },
        collection: { type: 'string', description: 'Filter by one collection name or id.' },
        sort: { type: 'string', enum: ['recent', 'oldest', 'title', 'words', 'progress', 'published'], description: 'Sort order; default recent.' },
        limit: { type: 'integer', description: '1-200, default 20.' },
        offset: { type: 'integer', description: 'Pagination offset, default 0.' },
      },
      required: [],
    },
    output: {
      schema: clipListSchema,
      render: (_args, value) => {
        const lines = [`read-later library: ${value.total} result(s)`, '']
        for (const item of value.items) {
          lines.push(`- [${item.id}] ${item.title}`)
          lines.push(`  ${item.site || item.url} · ${item.status} · ${item.clippedAt.slice(0, 10)} · ${item.tags.join(', ') || 'no tags'}`)
          if (item.deepLink) lines.push(`  inbox: ${item.deepLink}`)
          if (item.snippet) lines.push(`  ${item.snippet}`)
        }
        return text(lines.join('\n'))
      },
    },
    timeoutMs: 15_000,
    isConcurrencySafe: () => true,
    async execute(args) {
      const query = typeof args?.query === 'string' ? args.query : ''
      return inbox.list({
        q: query,
        view: args?.view,
        status: args?.status ?? 'all',
        tag: args?.tag ?? '',
        collection: args?.collection ?? '',
        sort: args?.sort,
        limit: args?.limit ?? 20,
        offset: args?.offset ?? 0,
      })
    },
  })

  ctx.tools.register({
    name: 'reading_list',
    description:
      'List clips in the local read-later library by status/tag/collection, newest first. ' +
      'Use reading_search when you need full-text relevance.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        view: { type: 'string', description: 'Saved view name or id. Use reading_views to discover names.' },
        status: {
          type: 'string',
          enum: ['all', 'unread', 'reading', 'read', 'archived'],
        },
        tag: { type: 'string' },
        collection: { type: 'string', description: 'Filter by one collection name or id.' },
        sort: { type: 'string', enum: ['recent', 'oldest', 'title', 'words', 'progress', 'published'], description: 'Sort order; default recent.' },
        limit: { type: 'integer', description: '1-200, default 50.' },
        offset: { type: 'integer', description: 'Pagination offset, default 0.' },
      },
      required: [],
    },
    output: {
      schema: clipListSchema,
      render: (_args, value) => {
        const lines = [`read-later library: ${value.total} clip(s)`, '']
        for (const item of value.items) {
          lines.push(`- [${item.id}] ${item.title} (${item.status}) — ${item.site || item.url}`)
          if (item.deepLink) lines.push(`  inbox: ${item.deepLink}`)
        }
        return text(lines.join('\n'))
      },
    },
    timeoutMs: 15_000,
    isConcurrencySafe: () => true,
    async execute(args) {
      return inbox.list({
        view: args?.view,
        status: args?.status ?? 'all',
        tag: args?.tag ?? '',
        collection: args?.collection ?? '',
        sort: args?.sort,
        limit: args?.limit ?? 50,
        offset: args?.offset ?? 0,
      })
    },
  })

  ctx.tools.register({
    name: 'reading_views',
    description:
      'List saved search views. Pass a returned name or id as `view` to reading_search or reading_list ' +
      'to reuse that query. Use this when the user refers to a view they saved in the inbox UI.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {},
      required: [],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          views: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'string' },
                name: { type: 'string' },
                query: { type: 'string' },
                createdAt: { type: 'string' },
                updatedAt: { type: 'string' },
              },
              required: ['id', 'name', 'query', 'createdAt', 'updatedAt'],
            },
          },
        },
        required: ['views'],
      },
      render: (_args, value) => {
        if (value.views.length === 0) return text('还没有保存视图。')
        const lines = [`保存视图：${value.views.length} 个`, '']
        for (const view of value.views) {
          lines.push(`- [${view.id}] ${view.name}: ${view.query}`)
        }
        return text(lines.join('\n'))
      },
    },
    timeoutMs: 15_000,
    isConcurrencySafe: () => true,
    async execute() {
      return { views: await inbox.listViews() }
    },
  })

  ctx.tools.register({
    name: 'reading_tags',
    description:
      'Manage tags across the inbox. action list shows tags with counts; rename changes one tag everywhere ' +
      '(merging into an existing tag when the new name already exists); delete removes one tag from every clip. ' +
      'Use this when the user asks to rename, merge, or clean up tags.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['list', 'rename', 'delete'] },
        from: { type: 'string', description: 'Current tag name for rename.' },
        to: { type: 'string', description: 'New tag name for rename.' },
        tag: { type: 'string', description: 'Tag name for delete.' },
      },
      required: ['action'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          tags: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                name: { type: 'string' },
                count: { type: 'integer' },
              },
              required: ['name', 'count'],
            },
          },
          from: { type: 'string' },
          to: { type: 'string' },
          tag: { type: 'string' },
          affected: { type: 'integer' },
        },
        required: ['ok'],
      },
      render: (args, value) => {
        if (Array.isArray(value.tags)) {
          if (value.tags.length === 0) return text('（还没有标签）')
          return text([
            `标签：${value.tags.length} 个`,
            ...value.tags.slice(0, 30).map(tag => `- ${tag.name}（${tag.count}）`),
          ].join('\n'))
        }
        if (args?.action === 'rename') return text(`已重命名标签「${value.from}」→「${value.to}」，影响 ${value.affected} 篇`)
        if (args?.action === 'delete') return text(`已删除标签「${value.tag}」，影响 ${value.affected} 篇`)
        return text('操作完成')
      },
    },
    timeoutMs: 30_000,
    isConcurrencySafe: () => false,
    async execute(args) {
      if (args?.action === 'list') {
        const tags = await inbox.listTags()
        return { ok: true, tags }
      }
      if (args?.action === 'rename') {
        if (typeof args.from !== 'string' || typeof args.to !== 'string') {
          throw new Error('reading_tags rename requires `from` and `to`')
        }
        return { ok: true, ...await inbox.renameTag(args.from, args.to) }
      }
      if (args?.action === 'delete') {
        if (typeof args.tag !== 'string' || args.tag.trim() === '') {
          throw new Error('reading_tags delete requires `tag`')
        }
        return { ok: true, ...await inbox.deleteTag(args.tag) }
      }
      throw new Error(`未知 action：${args?.action}`)
    },
  })

  ctx.tools.register({
    name: 'reading_rules',
    description:
      'Manage automatic organisation rules. Rules match new clips by keywords in title/url/site/body and can add tags, ' +
      'set status, pin, or add the clip to a collection. action list/create/update/delete; use this when the user asks ' +
      'to automatically tag, archive or group newly clipped articles.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['list', 'create', 'update', 'delete', 'preview', 'apply'] },
        ruleId: { type: 'string', description: 'Rule id for update/delete.' },
        dryRun: { type: 'boolean', description: 'For apply: count matches without changing clips.' },
        name: { type: 'string', description: 'Rule name.' },
        keywords: { type: 'array', items: { type: 'string' }, description: 'Keywords to match, max 20.' },
        field: { type: 'string', enum: ['all', 'title', 'url', 'site', 'content'], description: 'Field to search; default all.' },
        match: { type: 'string', enum: ['any', 'all'], description: 'Match any or all keywords; default any.' },
        actions: {
          type: 'object',
          additionalProperties: true,
          properties: {
            addTags: { type: 'array', items: { type: 'string' } },
            status: { type: 'string', enum: ['unread', 'reading', 'read', 'archived'] },
            pin: { type: 'boolean' },
            collectionId: { type: 'string' },
          },
        },
      },
      required: ['action'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          rules: { type: 'array', items: { type: 'object', additionalProperties: true } },
          rule: { type: 'object', additionalProperties: true },
          count: { type: 'integer' },
          total: { type: 'integer' },
          matched: { type: 'integer' },
          updated: { type: 'integer' },
          dryRun: { type: 'boolean' },
        },
        required: ['ok'],
      },
      render: (args, value) => {
        if (args?.action === 'preview') {
          return text(`规则预览：预计影响 ${value.total ?? 0} 篇\n${(value.rules ?? []).map(rule => `- ${rule.name}: ${rule.count}`).join('\n')}`)
        }
        if (args?.action === 'apply') return text(`规则应用：匹配 ${value.matched ?? 0} 篇，更新 ${value.updated ?? 0} 篇${value.dryRun ? '（dry-run）' : ''}`)
        if (Array.isArray(value.rules)) {
          if (value.rules.length === 0) return text('（还没有自动规则）')
          return text([
            `自动规则：${value.rules.length} 条`,
            ...value.rules.map(rule => `- [${rule.enabled ? 'x' : ' '}] ${rule.name} (${rule.id}): ${rule.keywords.join(' / ')}`),
          ].join('\n'))
        }
        if (value.rule) return text(`规则已保存：${value.rule.name}（${value.rule.id}）`)
        return text(`规则已删除；剩余 ${value.count ?? 0} 条`)
      },
    },
    timeoutMs: 15_000,
    isConcurrencySafe: () => false,
    async execute(args) {
      const action = args?.action
      if (action === 'list') return { ok: true, rules: await inbox.listRules() }
      if (action === 'preview') return { ok: true, ...await inbox.previewRules() }
      if (action === 'apply') return { ok: true, ...await inbox.applyRulesToExisting({ dryRun: args.dryRun === true }) }
      if (action === 'create') {
        if (typeof args.name !== 'string' || args.name.trim() === '') throw new Error('reading_rules create requires `name`')
        return { ok: true, rule: await inbox.createRule({
          name: args.name,
          keywords: args.keywords,
          field: args.field,
          match: args.match,
          actions: args.actions,
        }) }
      }
      if (action === 'update') {
        if (typeof args.ruleId !== 'string' || args.ruleId.trim() === '') throw new Error('reading_rules update requires `ruleId`')
        const patch = {}
        for (const key of ['name', 'keywords', 'field', 'match', 'actions']) {
          if (args[key] !== undefined) patch[key] = args[key]
        }
        return { ok: true, rule: await inbox.updateRule(args.ruleId, patch) }
      }
      if (action === 'delete') {
        if (typeof args.ruleId !== 'string' || args.ruleId.trim() === '') throw new Error('reading_rules delete requires `ruleId`')
        return { ok: true, ...await inbox.deleteRule(args.ruleId) }
      }
      throw new Error(`未知 action：${action}`)
    },
  })

  ctx.tools.register({
    name: 'reading_links',
    description:
      'Check the HTTP status of saved clip URLs to find link rot. Returns checked count, broken count and per-clip status. ' +
      'Use this when the user asks which saved links are dead or before exporting a reading list.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        ids: { type: 'array', items: { type: 'string' }, description: 'Optional clip ids; defaults to recent clips.' },
        limit: { type: 'integer', minimum: 1, maximum: 200, description: 'Maximum links to check, default 100.' },
      },
      required: [],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          checked: { type: 'integer' },
          broken: { type: 'integer' },
          results: { type: 'array', items: { type: 'object', additionalProperties: true } },
        },
        required: ['checked', 'broken', 'results'],
      },
      render: (_args, value) => {
        const broken = value.results.filter(result => result.ok !== true)
        const lines = [`检查 ${value.checked} 个链接，${value.broken} 个异常`, '']
        for (const result of broken.slice(0, 30)) {
          lines.push(`- ${result.status || 'ERR'} ${result.title || result.url}：${result.error || ''}`)
        }
        if (broken.length === 0) lines.push('所有链接均可访问。')
        return text(lines.join('\n'))
      },
    },
    timeoutMs: 600_000,
    isConcurrencySafe: () => false,
    async execute(args, exec) {
      return inbox.checkLinks({ ids: args?.ids, limit: args?.limit, signal: exec?.signal })
    },
  })

  ctx.tools.register({
    name: 'reading_stats',
    description:
      'Show an overview of the read-later library: clip counts by status, total words, annotations, collections, ' +
      'trash size, top tags and top sites. Use this when the user asks how much they have saved or for a reading summary.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {},
      required: [],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          all: { type: 'integer' },
          unread: { type: 'integer' },
          reading: { type: 'integer' },
          read: { type: 'integer' },
          archived: { type: 'integer' },
          words: { type: 'integer' },
          annotations: { type: 'integer' },
          notes: { type: 'integer' },
          activity: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: { date: { type: 'string' }, count: { type: 'integer' } },
              required: ['date', 'count'],
            },
          },
          readActivity: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: { date: { type: 'string' }, count: { type: 'integer' } },
              required: ['date', 'count'],
            },
          },
          readToday: { type: 'integer' },
          readStreak: { type: 'integer' },
          dailyGoal: { type: 'integer' },
          collections: { type: 'integer' },
          trash: { type: 'integer' },
          tags: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: { name: { type: 'string' }, count: { type: 'integer' } },
              required: ['name', 'count'],
            },
          },
          sites: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: { name: { type: 'string' }, count: { type: 'integer' } },
              required: ['name', 'count'],
            },
          },
        },
        required: ['ok', 'all', 'unread', 'reading', 'read', 'archived', 'words', 'annotations', 'notes', 'activity', 'readActivity', 'readToday', 'readStreak', 'dailyGoal', 'collections', 'trash', 'tags', 'sites'],
      },
      render: (_args, value) => {
        const lines = [
          `共 ${value.all} 篇：未读 ${value.unread} / 在读 ${value.reading} / 已读 ${value.read} / 归档 ${value.archived}`,
          `约 ${value.words} 字 · ${value.annotations} 批注 · ${value.notes ?? 0} 篇笔记 · ${value.collections} 合集 · 回收站 ${value.trash} 篇`,
          `今日已读 ${value.readToday ?? 0} / ${value.dailyGoal ?? 3} 篇 · 连续阅读 ${value.readStreak ?? 0} 天`,
        ]
        if (value.tags.length > 0) lines.push(`热门标签：${value.tags.slice(0, 8).map(tag => `${tag.name}(${tag.count})`).join('、')}`)
        if (value.sites.length > 0) lines.push(`主要来源：${value.sites.slice(0, 5).map(site => `${site.name}(${site.count})`).join('、')}`)
        return text(lines.join('\n'))
      },
    },
    timeoutMs: 15_000,
    isConcurrencySafe: () => true,
    async execute() {
      // warnings are a UI concern and are not part of this tool's schema.
      const { warnings, ...stats } = await inbox.stats()
      return { ok: true, ...stats }
    },
  })

  ctx.tools.register({
    name: 'reading_report',
    description:
      'Generate a local reading report for the last N days (default 7): new clips, words, read articles, ' +
      'active reading days, top tags and source sites. This is computed from local data and does not call AI. ' +
      'Use this when the user asks for a weekly reading summary or progress report.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        days: { type: 'integer', minimum: 1, maximum: 90, description: 'Report window in days; default 7.' },
      },
      required: [],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          start: { type: 'string' },
          end: { type: 'string' },
          days: { type: 'integer' },
          clipped: { type: 'integer' },
          words: { type: 'integer' },
          readArticles: { type: 'integer' },
          notes: { type: 'integer' },
          activeDays: { type: 'integer' },
          topTags: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: { name: { type: 'string' }, count: { type: 'integer' } },
              required: ['name', 'count'],
            },
          },
          topSites: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: { name: { type: 'string' }, count: { type: 'integer' } },
              required: ['name', 'count'],
            },
          },
          markdown: { type: 'string' },
        },
        required: ['ok', 'start', 'end', 'days', 'clipped', 'words', 'readArticles', 'notes', 'activeDays', 'topTags', 'topSites', 'markdown'],
      },
      render: (_args, value) => text(value.markdown),
    },
    timeoutMs: 30_000,
    isConcurrencySafe: () => true,
    async execute(args) {
      return { ok: true, ...await inbox.weeklyReport({ days: args?.days }) }
    },
  })

  ctx.tools.register({
    name: 'reading_collections',
    description:
      'Manage collections (user-defined lists of clips) in the read-later library. ' +
      'Actions: list all collections, create a collection, update its name/description, delete it, ' +
      'or add/remove a clip by itemId. Use this when the user asks to group articles into lists, ' +
      'reading queues, projects, or folders.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['list', 'create', 'update', 'delete', 'add', 'remove'] },
        id: { type: 'string', description: 'Collection id (update/delete/add/remove).' },
        name: { type: 'string', description: 'Collection name (create/update), max 60 characters.' },
        description: { type: 'string', description: 'Optional description, max 200 characters.' },
        itemId: { type: 'string', description: 'Clip id (add/remove).' },
      },
      required: ['action'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          collections: { type: 'array', items: collectionSchema },
          collection: collectionSchema,
          count: { type: 'integer' },
          affectedClips: { type: 'integer' },
        },
        required: ['ok', 'count'],
      },
      render: (_args, value) => {
        if (Array.isArray(value.collections)) {
          if (value.collections.length === 0) return text('还没有合集。')
          const lines = [`合集：${value.collections.length} 个`, '']
          for (const collection of value.collections) {
            lines.push(`- [${collection.id}] ${collection.name}（${collection.count} 篇）`)
            if (collection.description) lines.push(`  ${collection.description}`)
          }
          return text(lines.join('\n'))
        }
        if (value.collection) {
          return text(`合集已更新：${value.collection.name}（${value.collection.count} 篇，${value.collection.id}）`)
        }
        if (value.affectedClips !== undefined) {
          return text(`合集已删除；${value.affectedClips} 篇文章已移出。剩余合集：${value.count} 个`)
        }
        return text(`操作完成；剩余合集：${value.count} 个`)
      },
    },
    timeoutMs: 15_000,
    isConcurrencySafe: () => false,
    async execute(args) {
      const action = args?.action
      if (action === 'list') {
        const collections = await inbox.listCollections()
        return { ok: true, collections, count: collections.length }
      }
      if (action === 'create') {
        if (typeof args?.name !== 'string' || args.name.trim() === '') {
          throw new Error('reading_collections create requires `name`')
        }
        const collection = await inbox.createCollection(args.name, args.description)
        return { ok: true, collection, count: (await inbox.listCollections()).length }
      }
      if (action === 'update') {
        if (typeof args?.id !== 'string' || args.id.trim() === '') {
          throw new Error('reading_collections update requires `id`')
        }
        const collection = await inbox.updateCollection(args.id, {
          name: args.name,
          description: args.description,
        })
        return { ok: true, collection, count: (await inbox.listCollections()).length }
      }
      if (action === 'delete') {
        if (typeof args?.id !== 'string' || args.id.trim() === '') {
          throw new Error('reading_collections delete requires `id`')
        }
        const result = await inbox.deleteCollection(args.id)
        return { ok: true, count: (await inbox.listCollections()).length, affectedClips: result.affectedClips }
      }
      if (action === 'add' || action === 'remove') {
        if (typeof args?.id !== 'string' || args.id.trim() === '') {
          throw new Error(`reading_collections ${action} requires \`id\``)
        }
        if (typeof args?.itemId !== 'string' || args.itemId.trim() === '') {
          throw new Error(`reading_collections ${action} requires \`itemId\``)
        }
        const result = action === 'add'
          ? await inbox.addItemToCollection(args.id, args.itemId)
          : await inbox.removeItemFromCollection(args.id, args.itemId)
        return { ok: true, collection: result.collection, count: (await inbox.listCollections()).length }
      }
      throw new Error(`未知 action：${action}`)
    },
  })

  ctx.tools.register({
    name: 'reading_export',
    description:
      'Export the read-later library to a backup file under the plugin data directory (exports/). ' +
      'JSON contains clips, annotations, views, collections and provenance; Markdown is a single readable file and never contains original.html snapshots. ' +
      'By default JSON exports all clips but omits original.html snapshots; pass includeOriginal:true for full backups or migration. ' +
      'Pass ids or a saved view to export a subset. Returns a manifest with the ' +
      'file path, byte size and sha256 instead of putting the whole archive into model context.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        format: { type: 'string', enum: ['json', 'markdown'], description: 'Backup format; default json.' },
        ids: { type: 'array', items: { type: 'string' }, description: 'Optional clip ids to export.' },
        view: { type: 'string', description: 'Optional saved view name or id; exports only its clips.' },
        includeOriginal: {
          type: 'boolean',
          description: 'Include original.html snapshots in a JSON backup. False by default to keep the file small.',
        },
      },
      required: [],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          path: { type: 'string' },
          relativePath: { type: 'string' },
          bytes: { type: 'integer' },
          sha256: { type: 'string' },
          format: { type: 'string' },
          clips: { type: 'integer' },
          views: { type: 'integer' },
          collections: { type: 'integer' },
          skippedCount: { type: 'integer' },
          skipped: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: true,
              properties: {
                id: { type: 'string' },
                title: { type: 'string' },
                message: { type: 'string' },
              },
            },
          },
          includeOriginal: { type: 'boolean' },
        },
        required: ['ok', 'path', 'relativePath', 'bytes', 'sha256', 'format', 'clips', 'views', 'collections', 'skippedCount', 'skipped', 'includeOriginal'],
      },
      render: (_args, value) => {
        const lines = [`导出完成：${value.relativePath}（${value.clips} 篇，${value.bytes} 字节）`]
        if (value.format === 'markdown') {
          lines.push('原文存档：Markdown 格式不包含 original.html；完整备份请用 format:"json" 并传 includeOriginal:true')
        } else {
          lines.push(value.includeOriginal ? '原文存档：已包含' : '原文存档：未包含（完整备份/迁移请加 includeOriginal:true）')
        }
        if (value.skippedCount > 0) lines.push(`注意：${value.skippedCount} 篇正文读取失败，未写入备份`)
        lines.push(`sha256: ${value.sha256}`)
        lines.push(`path: ${value.path}`)
        return text(lines.join('\n'))
      },
    },
    timeoutMs: 120_000,
    isConcurrencySafe: () => false,
    async execute(args) {
      return exportInbox(inbox, {
        format: args?.format,
        ids: Array.isArray(args?.ids) ? args.ids : [],
        view: args?.view,
        includeOriginal: args?.includeOriginal === true,
      })
    },
  })

  ctx.tools.register({
    name: 'reading_import',
    description:
      'Import a reading-inbox JSON backup from a file under the plugin data directory (exports/ or imports/). ' +
      'Use this to restore a backup or move the inbox between machines. Copy the file into <data dir>/imports/ first. ' +
      'Duplicate URLs and ids are skipped; the result reports imported/skipped counts and per-clip errors.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        path: { type: 'string', description: 'Path relative to the data directory, e.g. imports/backup.json.' },
      },
      required: ['path'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          path: { type: 'string' },
          imported: { type: 'integer' },
          skipped: { type: 'integer' },
          viewsImported: { type: 'integer' },
          collectionsImported: { type: 'integer' },
          feedsImported: { type: 'integer' },
          rulesImported: { type: 'integer' },
          errors: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                index: { type: 'integer' },
                message: { type: 'string' },
              },
              required: ['index', 'message'],
            },
          },
        },
        required: ['ok', 'path', 'imported', 'skipped', 'viewsImported', 'collectionsImported', 'feedsImported', 'rulesImported', 'errors'],
      },
      render: (_args, value) => {
        const lines = [
          `导入完成：${value.imported} 篇，跳过 ${value.skipped} 篇`,
          `视图 +${value.viewsImported}，合集 +${value.collectionsImported}`,
          `path: ${value.path}`,
        ]
        if (value.errors.length > 0) lines.push(`错误 ${value.errors.length} 条：${value.errors[0].message}`)
        return text(lines.join('\n'))
      },
    },
    timeoutMs: 120_000,
    isConcurrencySafe: () => false,
    async execute(args) {
      if (typeof args?.path !== 'string' || args.path.trim() === '') {
        throw new Error('reading_import requires `path`')
      }
      return importInbox(inbox, args.path)
    },
  })

  ctx.tools.register({
    name: 'reading_import_feed',
    description:
      'Import the latest entries from an RSS or Atom feed into the read-later library. Each entry is saved as a ' +
      'placeholder clip with its feed summary, title, author and date; the full article can be fetched later ' +
      'from the detail view. Set fullText to true to also fetch full article bodies for new and pending ' +
      'placeholder entries and keep doing so on every refresh of this subscription. Duplicate URLs are skipped. ' +
      'Use this when the user gives a blog or news feed URL.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        url: { type: 'string', description: 'RSS/Atom feed URL (http or https).' },
        limit: { type: 'integer', description: 'Maximum entries to import, default 20, max 100.' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Optional tags applied to every imported entry.' },
        fullText: {
          type: 'boolean',
          description: 'Fetch full article bodies for new and pending placeholder entries and enable auto full-text on future refreshes. Default false.',
        },
      },
      required: ['url'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          feed: {
            type: 'object',
            additionalProperties: false,
            properties: {
              title: { type: 'string' },
              site: { type: 'string' },
              url: { type: 'string' },
              entries: { type: 'integer' },
            },
            required: ['title', 'site', 'url', 'entries'],
          },
          feedId: { type: 'string' },
          imported: { type: 'integer' },
          skipped: { type: 'integer' },
          fullTextFetched: { type: 'integer' },
          fullTextFailed: { type: 'integer' },
          fullTextDeferred: { type: 'integer' },
          limit: { type: 'integer' },
          errors: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                index: { type: 'integer' },
                url: { type: 'string' },
                message: { type: 'string' },
              },
              required: ['index', 'url', 'message'],
            },
          },
        },
        required: ['ok', 'feed', 'imported', 'skipped', 'fullTextFetched', 'fullTextFailed', 'fullTextDeferred', 'limit', 'errors'],
      },
      render: (_args, value) => {
        const lines = [
          `订阅：${value.feed.title}`,
          `共 ${value.feed.entries} 条，导入 ${value.imported} 条，跳过 ${value.skipped} 条`,
        ]
        if (value.fullTextFetched > 0 || value.fullTextFailed > 0 || value.fullTextDeferred > 0) {
          lines.push(`自动抓取正文：成功 ${value.fullTextFetched} 条，失败 ${value.fullTextFailed} 条，剩余 ${value.fullTextDeferred} 条待抓`)
        }
        if (value.errors.length > 0) lines.push(`错误 ${value.errors.length} 条：${value.errors[0].message}`)
        if (value.fullTextFetched > 0) lines.push('抓取到的条目已保存完整正文。')
        else if (value.fullTextFailed > 0) lines.push('部分条目仍是占位，可在详情页点“抓取正文”重试。')
        else lines.push('完整正文可在阅读箱详情页点“抓取正文”获取。')
        return text(lines.join('\n'))
      },
    },
    timeoutMs: 300_000,
    isConcurrencySafe: () => false,
    async execute(args, exec) {
      if (typeof args?.url !== 'string' || args.url.trim() === '') {
        throw new Error('reading_import_feed requires `url`')
      }
      const result = await inbox.importFeed(args.url, {
        limit: args.limit,
        tags: Array.isArray(args.tags) ? args.tags : [],
        fullText: typeof args.fullText === 'boolean' ? args.fullText : undefined,
        signal: exec.signal,
      })
      return { ok: true, ...result }
    },
  })

  ctx.tools.register({
    name: 'reading_feeds',
    description:
      'Manage saved RSS/Atom subscriptions. action list shows saved feeds and their last refresh status; ' +
      'refresh fetches new entries for one feed (with id) or all feeds; update turns automatic full-text ' +
      'fetching on or off or changes keyword filters; markRead marks every unread clip in a subscription as read; ' +
      'remove deletes a subscription but keeps already imported clips. ' +
      'Use this after the user has imported a feed and asks to refresh, change settings, clear unread items, or unsubscribe.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['list', 'refresh', 'update', 'markRead', 'remove'] },
        id: { type: 'string', description: 'Feed id for refresh/update/markRead/remove; omit to refresh all feeds.' },
        limit: { type: 'integer', description: 'Maximum entries per feed when refreshing, default 20.' },
        fullText: {
          type: 'boolean',
          description: 'For update: true to fetch full article bodies automatically on every refresh, false to keep summaries only.',
        },
        title: {
          type: 'string',
          description: 'For update: new subscription display title.',
        },
        refreshMinutes: {
          type: 'integer',
          minimum: 0,
          maximum: 10080,
          description: 'For update: automatic refresh interval in minutes; 0 disables per-feed scheduling.',
        },
        includeKeywords: {
          type: 'array',
          items: { type: 'string' },
          description: 'For update: only import entries whose title/summary contains one of these keywords; empty means all.',
        },
        excludeKeywords: {
          type: 'array',
          items: { type: 'string' },
          description: 'For update: skip entries whose title/summary contains one of these keywords.',
        },
      },
      required: ['action'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          feeds: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'string' },
                url: { type: 'string' },
                title: { type: 'string' },
                site: { type: 'string' },
                tags: { type: 'array', items: { type: 'string' } },
                fullText: { type: 'boolean' },
                refreshMinutes: { type: 'integer' },
                includeKeywords: { type: 'array', items: { type: 'string' } },
                excludeKeywords: { type: 'array', items: { type: 'string' } },
                count: { type: 'integer' },
                unread: { type: 'integer' },
                addedAt: { type: 'string' },
                lastFetchedAt: { type: 'string' },
                lastImportedAt: { type: 'string' },
                lastImported: { type: 'integer' },
                lastSkipped: { type: 'integer' },
                lastError: { type: 'string' },
              },
              required: ['id', 'url', 'title', 'site', 'tags', 'fullText', 'count', 'lastFetchedAt', 'lastImportedAt', 'lastImported', 'lastSkipped', 'lastError'],
            },
          },
          imported: { type: 'integer' },
          skipped: { type: 'integer' },
          affected: { type: 'integer' },
          feedId: { type: 'string' },
          fullTextFetched: { type: 'integer' },
          fullTextFailed: { type: 'integer' },
          fullTextDeferred: { type: 'integer' },
          results: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'string' },
                title: { type: 'string' },
                imported: { type: 'integer' },
                skipped: { type: 'integer' },
                fullTextFetched: { type: 'integer' },
                fullTextFailed: { type: 'integer' },
                fullTextDeferred: { type: 'integer' },
                error: { type: 'string' },
              },
              required: ['id', 'title', 'imported', 'skipped', 'fullTextFetched', 'fullTextFailed', 'fullTextDeferred', 'error'],
            },
          },
        },
        required: ['ok'],
      },
      render: (args, value) => {
        if (args?.action === 'list') {
          const lines = [`订阅源：${value.feeds.length} 个`, '']
          for (const feed of value.feeds) {
            const auto = feed.fullText ? '，自动抓正文' : ''
            const filters = []
            if (Array.isArray(feed.includeKeywords) && feed.includeKeywords.length > 0) {
              filters.push(`包含 ${feed.includeKeywords.join('/')}`)
            }
            if (Array.isArray(feed.excludeKeywords) && feed.excludeKeywords.length > 0) {
              filters.push(`排除 ${feed.excludeKeywords.join('/')}`)
            }
            const filterText = filters.length > 0 ? `，过滤：${filters.join('；')}` : ''
            const schedule = Number(feed.refreshMinutes) > 0 ? `，每 ${feed.refreshMinutes} 分钟刷新` : ''
            lines.push(`- [${feed.id}] ${feed.title}（${feed.count} 篇${auto}${schedule}${filterText}，${feed.url}）`)
            if (feed.lastError) lines.push(`  最近错误：${feed.lastError}`)
          }
          if (value.feeds.length === 0) lines.push('（还没有订阅源）')
          return text(lines.join('\n'))
        }
        if (args?.action === 'refresh') {
          const auto = (value.fullTextFetched ?? 0) > 0 || (value.fullTextFailed ?? 0) > 0 || (value.fullTextDeferred ?? 0) > 0
            ? `，自动抓正文 ${value.fullTextFetched ?? 0} 条（失败 ${value.fullTextFailed ?? 0}，剩余 ${value.fullTextDeferred ?? 0}）`
            : ''
          const lines = [`刷新完成：导入 ${value.imported ?? 0} 条，跳过 ${value.skipped ?? 0} 条${auto}`]
          for (const result of value.results ?? []) {
            const fetched = (result.fullTextFetched ?? 0) > 0 || (result.fullTextFailed ?? 0) > 0 || (result.fullTextDeferred ?? 0) > 0
              ? `，自动抓正文 ${result.fullTextFetched ?? 0}（失败 ${result.fullTextFailed ?? 0}，剩余 ${result.fullTextDeferred ?? 0}）`
              : ''
            lines.push(`- ${result.title}: 导入 ${result.imported}，跳过 ${result.skipped}${fetched}${result.error ? `，错误：${result.error}` : ''}`)
          }
          return text(lines.join('\n'))
        }
        if (args?.action === 'update') {
          const feed = (value.feeds ?? []).find(item => item.id === args.id)
          return text(feed === undefined
            ? '已更新订阅设置'
            : `已${feed.fullText ? '开启' : '关闭'}「${feed.title || feed.url}」自动抓取正文`)
        }
        if (args?.action === 'markRead') {
          return text(`已把该订阅的 ${value.affected ?? 0} 篇未读文章标为已读`)
        }
        return text(`已删除订阅源；剩余 ${value.feeds?.length ?? 0} 个`)
      },
    },
    timeoutMs: 300_000,
    isConcurrencySafe: () => false,
    async execute(args, exec) {
      if (args?.action === 'list') {
        return { ok: true, feeds: await inbox.listFeeds() }
      }
      if (args?.action === 'refresh') {
        return { ok: true, ...await inbox.refreshFeeds({ id: args.id, limit: args.limit, signal: exec.signal }) }
      }
      if (args?.action === 'update') {
        if (typeof args.id !== 'string' || args.id.trim() === '') throw new Error('reading_feeds update requires `id`')
        const patch = {}
        if (typeof args.fullText === 'boolean') patch.fullText = args.fullText
        if (typeof args.title === 'string' && args.title.trim() !== '') patch.title = args.title
        if (Number.isInteger(args.refreshMinutes)) patch.refreshMinutes = args.refreshMinutes
        if (Array.isArray(args.includeKeywords)) patch.includeKeywords = args.includeKeywords
        if (Array.isArray(args.excludeKeywords)) patch.excludeKeywords = args.excludeKeywords
        if (Object.keys(patch).length === 0) throw new Error('reading_feeds update requires `fullText`, `title`, `refreshMinutes`, `includeKeywords` or `excludeKeywords`')
        await inbox.updateFeed(args.id, patch)
        return { ok: true, feeds: await inbox.listFeeds() }
      }
      if (args?.action === 'markRead') {
        if (typeof args.id !== 'string' || args.id.trim() === '') throw new Error('reading_feeds markRead requires `id`')
        return { ok: true, ...await inbox.markFeedRead(args.id) }
      }
      if (args?.action === 'remove') {
        if (typeof args.id !== 'string' || args.id.trim() === '') throw new Error('reading_feeds remove requires `id`')
        await inbox.removeFeed(args.id)
        return { ok: true, feeds: await inbox.listFeeds() }
      }
      throw new Error(`未知 action：${args?.action}`)
    },
  })

  ctx.tools.register({
    name: 'reading_read',
    description:
      'Read a clipped article by id. Returns a bounded Markdown slice plus the article note and annotations; use offset/nextOffset to page ' +
      'through long articles. Check hasMore/totalChars before assuming the first slice is complete.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        id: { type: 'string' },
        offset: { type: 'integer', description: 'Character offset, default 0.' },
        limit: { type: 'integer', description: 'Characters to return, 1-40000, default 12000.' },
      },
      required: ['id'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ...metaProperties,
          content: { type: 'string' },
          offset: { type: 'integer' },
          totalChars: { type: 'integer' },
          nextOffset: { type: 'integer' },
          hasMore: { type: 'boolean' },
          annotations: { type: 'array', items: annotationSchema },
        },
        required: [...metaRequired, 'content', 'offset', 'totalChars', 'nextOffset', 'hasMore', 'annotations'],
      },
      render: (_args, value) => {
        const header = [
          `《${value.title}》`,
          `source: ${value.url}`,
          ...(value.deepLink ? [`inbox: ${value.deepLink}`] : []),
          `chars: ${value.offset}-${value.offset + value.content.length} / ${value.totalChars}`,
          value.hasMore ? `nextOffset: ${value.nextOffset}` : 'complete: true',
          `annotations: ${value.annotations.length}`,
          '',
        ].join('\n')
        const note = String(value.note ?? '').trim()
        return text(`${header}${value.content}${note === '' ? '' : `\n\n[我的笔记]\n${note}`}`)
      },
    },
    timeoutMs: 15_000,
    isConcurrencySafe: () => true,
    async execute(args) {
      if (typeof args?.id !== 'string' || args.id.trim() === '') throw new Error('reading_read requires `id`')
      const result = await inbox.read(args.id, { offset: args.offset ?? 0, limit: args.limit ?? 12_000 })
      return { ...result, annotations: (result.annotations ?? []).map(toolAnnotation) }
    },
  })

  ctx.tools.register({
    name: 'reading_evidence',
    description:
      'Retrieve paragraph-level evidence from the local read-later library for a question. ' +
      'Searches across clips, paragraphs and annotations, returns the best matching passages with ' +
      'title, source, heading, Markdown citation and a deep link into the inbox. Use this before ' +
      'reading_search plus reading_read when the user asks what their saved articles say. ' +
      'Runs locally and never calls a model. Query filters such as tag:, is:, collection:, site: ' +
      'and after:/before: are supported.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        query: { type: 'string', description: 'Question or keywords to find evidence for.' },
        limit: { type: 'integer', description: 'Number of evidence passages, 1-20, default 8.' },
        maxChars: {
          type: 'integer',
          description: 'Total character budget for returned text, 500-20000, default 6000.',
        },
        clipId: { type: 'string', description: 'Optional clip id to restrict evidence to one article.' },
      },
      required: ['query'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          query: { type: 'string' },
          totalChars: { type: 'integer' },
          clipped: { type: 'boolean' },
          items: { type: 'array', items: evidenceItemSchema },
        },
        required: ['query', 'totalChars', 'clipped', 'items'],
      },
      render: (_args, value) => {
        const suffix = value.clipped ? ' (budget capped)' : ''
        const lines = [`read-later evidence: ${value.items.length} quote(s), ${value.totalChars} chars${suffix}`, '']
        value.items.forEach((item, index) => {
          const source = item.site ? `${item.title} · ${item.site}` : item.title
          const label = item.kind === 'annotation' ? 'annotation' : (item.code ? 'code' : 'paragraph')
          lines.push(`${index + 1}. ${source}${item.heading ? ` — ${item.heading}` : ''} [${label}]`)
          lines.push(item.markdownCitation)
          lines.push('')
        })
        if (value.items.length === 0) lines.push('No matching passages in the local library.')
        return text(lines.join('\n'))
      },
    },
    timeoutMs: 20_000,
    isConcurrencySafe: () => true,
    async execute(args) {
      if (typeof args?.query !== 'string' || args.query.trim() === '') {
        throw new Error('reading_evidence requires a non-empty `query`')
      }
      return inbox.evidence({
        query: args.query,
        limit: args.limit ?? 8,
        maxChars: args.maxChars ?? 6000,
        clipId: args.clipId,
      })
    },
  })

  ctx.tools.register({
    name: 'reading_note',
    description:
      'Save, replace, append to, or clear the per-article note (up to 20,000 characters) for a clip. ' +
      'A non-empty note REPLACES the whole existing note by default; pass mode:"append" to append it on a new line. ' +
      'An empty string clears the note. Notes are indexed for full-text search and included in Markdown/EPUB exports.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        id: { type: 'string', description: 'Clip id.' },
        note: { type: 'string', description: 'Note text; a non-empty note replaces the existing note by default; empty string clears the note.' },
        mode: {
          type: 'string',
          enum: ['replace', 'append'],
          default: 'replace',
          description: 'replace (default) rewrites the whole note; append adds the text on a new line.',
        },
      },
      required: ['id', 'note'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          id: { type: 'string' },
          note: { type: 'string' },
          previousLength: { type: 'integer' },
        },
        required: ['ok', 'id', 'note', 'previousLength'],
      },
      render: (args, value) => {
        if (value.note === '') return text('已清空文章笔记')
        const previous = Number(value.previousLength) || 0
        const next = value.note.length
        if (args?.mode === 'append') return text(`已追加笔记（原 ${previous} 字 → 新 ${next} 字）`)
        if (previous > 0) return text(`已替换原笔记（原 ${previous} 字 → 新 ${next} 字）`)
        return text(`已保存文章笔记（${next} 字）`)
      },
    },
    timeoutMs: 15_000,
    isConcurrencySafe: () => false,
    async execute(args) {
      if (typeof args?.id !== 'string' || args.id.trim() === '') throw new Error('reading_note requires `id`')
      if (typeof args.note !== 'string') throw new Error('reading_note requires `note`')
      if (args.mode !== undefined && args.mode !== 'replace' && args.mode !== 'append') {
        throw new Error('mode 只能是 replace 或 append')
      }
      const mode = args.mode === 'append' ? 'append' : 'replace'
      const raw = String(args.note)
      const input = raw.trim()
      if (raw !== '' && input === '') throw new Error('笔记内容不能只有空白')
      const current = String((await inbox.getNote(args.id))?.note ?? '')
      let note
      if (raw === '') {
        note = ''
      } else if (mode === 'append') {
        const existing = current.trim()
        note = existing === '' ? input : `${existing}\n${input}`
      } else {
        note = input
      }
      // Measure after the same CRLF normalization saveNote applies, otherwise
      // a CRLF-heavy note is rejected even though the stored form fits.
      const normalized = note.replace(/\r\n?/g, '\n')
      // saveNote truncates at 20,000 characters; refuse instead of silently
      // dropping the tail of an append the user asked for.
      if (normalized.length > 20_000) {
        throw new Error('笔记超过 20000 字上限，未保存；请缩短内容或先精简原笔记')
      }
      const saved = await inbox.saveNote(args.id, normalized)
      const previousLength = current.trim().replace(/\r\n?/g, '\n').length
      return { ok: true, ...saved, previousLength }
    },
  })

  ctx.tools.register({
    name: 'reading_update',
    description:
      'Update a clip\'s reading status, tags or pinned state. Status values: unread, reading, read, archived. ' +
      'Tags replace the existing tag list.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        id: { type: 'string' },
        status: { type: 'string', enum: ['unread', 'reading', 'read', 'archived'] },
        tags: { type: 'array', items: { type: 'string' } },
        pinned: { type: 'boolean' },
      },
      required: ['id'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: metaProperties,
        required: metaRequired,
      },
      render: (_args, value) => text(renderMeta(value, []).join('\n')),
    },
    timeoutMs: 15_000,
    isConcurrencySafe: () => true,
    async execute(args) {
      if (typeof args?.id !== 'string' || args.id.trim() === '') throw new Error('reading_update requires `id`')
      const patch = {}
      if (args.status !== undefined) patch.status = args.status
      if (args.tags !== undefined) patch.tags = args.tags
      if (args.pinned !== undefined) patch.pinned = args.pinned
      return inbox.update(args.id, patch)
    },
  })

  ctx.tools.register({
    name: 'reading_trash',
    description:
      'Manage the trash. action list shows trashed clips; delete moves a clip to the trash (reversible); ' +
      'restore puts a trashed clip back in the inbox; purge permanently deletes one trashed clip; ' +
      'empty permanently deletes everything in the trash. Use this when the user asks to delete, restore, or empty deleted articles.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['list', 'delete', 'restore', 'purge', 'empty'] },
        id: { type: 'string', description: 'Clip id; required for delete, restore and purge.' },
      },
      required: ['action'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          count: { type: 'integer' },
          items: { type: 'array', items: trashItemSchema },
          id: { type: 'string' },
          title: { type: 'string' },
          deletedAt: { type: 'string' },
          urlConflict: { type: 'boolean' },
        },
        required: ['ok', 'count'],
      },
      render: (args, value) => {
        if (Array.isArray(value.items)) {
          const lines = [`回收站：${value.items.length} 篇`, '']
          for (const item of value.items) {
            lines.push(`- [${item.id}] ${item.title}（删除于 ${item.deletedAt.slice(0, 10)}）`)
          }
          if (value.items.length === 0) lines.push('（回收站是空的）')
          return text(lines.join('\n'))
        }
        if (args?.action === 'restore') {
          const suffix = value.urlConflict === true ? '；同 URL 已有其他条目，未覆盖' : ''
          return text(`已恢复《${value.title}》（${value.id}）${suffix}`)
        }
        if (args?.action === 'delete') return text(`已移入回收站：《${value.title}》（${value.id}）`)
        if (args?.action === 'purge') return text(`已彻底删除：${value.id}；回收站剩余 ${value.count} 篇`)
        if (args?.action === 'empty') return text(`已清空回收站，共删除 ${value.count} 篇`)
        return text(`操作完成；回收站剩余 ${value.count} 篇`)
      },
    },
    timeoutMs: 15_000,
    isConcurrencySafe: () => false,
    async execute(args) {
      const action = args?.action
      if (action === 'list') {
        const items = await inbox.listTrash()
        return { ok: true, items, count: items.length }
      }
      if (action === 'delete') {
        if (typeof args.id !== 'string' || args.id.trim() === '') throw new Error('reading_trash delete requires `id`')
        const result = await inbox.trashClip(args.id)
        return { ok: true, ...result, count: (await inbox.listTrash()).length }
      }
      if (action === 'restore') {
        if (typeof args.id !== 'string' || args.id.trim() === '') throw new Error('reading_trash restore requires `id`')
        const result = await inbox.restoreClip(args.id)
        return {
          ok: true,
          id: result.item.id,
          title: result.item.title,
          urlConflict: result.urlConflict,
          count: (await inbox.listTrash()).length,
        }
      }
      if (action === 'purge') {
        if (typeof args.id !== 'string' || args.id.trim() === '') throw new Error('reading_trash purge requires `id`')
        const result = await inbox.purgeTrashItem(args.id)
        return { ok: true, id: args.id, count: result.count }
      }
      if (action === 'empty') {
        const result = await inbox.emptyTrash()
        return { ok: true, count: result.count }
      }
      throw new Error(`未知 action：${action}`)
    },
  })

  ctx.tools.register({
    name: 'reading_bulk',
    description:
      'Update or trash multiple clips at once. action update applies status, addTags, removeTags, ' +
      'and/or collectionId to every id; action trash moves all ids to the trash (recoverable with reading_trash). ' +
      'Use this when the user asks to mark, tag, group, or delete several saved articles in one request.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['update', 'trash'] },
        ids: { type: 'array', items: { type: 'string' }, description: 'Clip ids, up to 200.' },
        status: { type: 'string', enum: ['unread', 'reading', 'read', 'archived'] },
        addTags: { type: 'array', items: { type: 'string' } },
        removeTags: { type: 'array', items: { type: 'string' } },
        pinned: { type: 'boolean' },
        collectionId: { type: 'string' },
        collectionAction: { type: 'string', enum: ['add', 'remove'] },
      },
      required: ['action', 'ids'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          requested: { type: 'integer' },
          updated: { type: 'integer' },
          count: { type: 'integer' },
          missing: { type: 'array', items: { type: 'string' } },
          warnings: { type: 'array', items: { type: 'string' } },
          trashed: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'string' },
                title: { type: 'string' },
                deletedAt: { type: 'string' },
              },
              required: ['id', 'title', 'deletedAt'],
            },
          },
          failed: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'string' },
                message: { type: 'string' },
              },
              required: ['id', 'message'],
            },
          },
        },
        required: ['ok'],
      },
      render: (args, value) => {
        const lines = []
        if (args?.action === 'trash') {
          lines.push(`批量移入回收站：${value.trashed?.length ?? 0} / ${value.requested ?? 0} 篇`)
          if (value.missing?.length) lines.push(`找不到：${value.missing.join(', ')}`)
          if (value.failed?.length) lines.push(`失败：${value.failed.map(item => item.id).join(', ')}`)
          lines.push(`回收站共 ${value.count ?? 0} 篇`)
          return text(lines.join('\n'))
        }
        lines.push(`批量更新：${value.updated ?? 0} / ${value.requested ?? 0} 篇`)
        if (value.missing?.length) lines.push(`找不到：${value.missing.join(', ')}`)
        if (value.warnings?.length) lines.push(`警告：${value.warnings.slice(0, 3).join('；')}`)
        return text(lines.join('\n'))
      },
    },
    timeoutMs: 30_000,
    isConcurrencySafe: () => false,
    async execute(args) {
      if (!Array.isArray(args?.ids) || args.ids.length === 0) throw new Error('reading_bulk requires non-empty `ids`')
      if (args.action === 'trash') {
        return { ok: true, ...await inbox.bulkTrash(args.ids) }
      }
      if (args.action === 'update') {
        const patch = {}
        if (args.status !== undefined) patch.status = args.status
        if (args.addTags !== undefined) patch.addTags = args.addTags
        if (args.removeTags !== undefined) patch.removeTags = args.removeTags
        if (args.pinned !== undefined) patch.pinned = args.pinned
        if (args.collectionId !== undefined) patch.collectionId = args.collectionId
        if (args.collectionAction !== undefined) patch.collectionAction = args.collectionAction
        return { ok: true, ...await inbox.bulkUpdate(args.ids, patch) }
      }
      throw new Error(`未知 action：${args.action}`)
    },
  })

  ctx.tools.register({
    name: 'reading_enrich',
    description:
      'Generate a concise Chinese summary and auto tags for a saved clip using the DSH default model. ' +
      'Use this when the user asks to summarize, abstract, or automatically tag an article. ' +
      'The result is stored in the clip and indexed, so later searches can match the summary. ' +
      'Requires a configured default model; without one the tool reports that AI is unavailable.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        id: { type: 'string', description: 'Clip id.' },
      },
      required: ['id'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ...metaProperties,
          provider: { type: 'string' },
          model: { type: 'string' },
        },
        required: [...metaRequired, 'provider', 'model'],
      },
      render: (_args, value) => {
        const lines = renderMeta(value, [])
        lines.push('', 'summary:', value.summary || '(none)')
        lines.push(`aiTags: ${value.aiTags.length > 0 ? value.aiTags.join(', ') : '(none)'}`)
        lines.push(`model: ${value.provider}/${value.model}`)
        return text(lines.join('\n'))
      },
    },
    timeoutMs: 120_000,
    isConcurrencySafe: () => false,
    async execute(args, exec) {
      if (typeof args?.id !== 'string' || args.id.trim() === '') throw new Error('reading_enrich requires `id`')
      return inbox.enrich(args.id, { signal: exec.signal })
    },
  })

  ctx.tools.register({
    name: 'reading_translate',
    description:
      'Translate a saved clip into Simplified Chinese Markdown using the DSH default model. ' +
      'Preserves headings, lists, links and code blocks; caches the result in the clip and returns the translated Markdown. ' +
      'Use this when the user asks to translate an article. Requires a configured default model.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        id: { type: 'string', description: 'Clip id.' },
      },
      required: ['id'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          markdown: { type: 'string' },
          html: { type: 'string' },
          provider: { type: 'string' },
          model: { type: 'string' },
          generatedAt: { type: 'string' },
        },
        required: ['markdown', 'html', 'provider', 'model', 'generatedAt'],
      },
      render: (_args, value) => text(value.markdown || '（译文为空）'),
    },
    timeoutMs: 120_000,
    isConcurrencySafe: () => false,
    async execute(args, exec) {
      if (typeof args?.id !== 'string' || args.id.trim() === '') throw new Error('reading_translate requires `id`')
      return inbox.translate(args.id, { signal: exec.signal })
    },
  })

  ctx.tools.register({
    name: 'reading_answer',
    description:
      'Answer a question from the local read-later library with evidence citations using the DSH default model. ' +
      'Retrieves passages with reading_evidence, asks the model to answer only from those passages, and returns ' +
      'answer plus citation deep links. Use this when the user wants a direct answer from their saved articles.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        question: { type: 'string', description: 'Question to answer from saved articles.' },
        limit: { type: 'integer', minimum: 1, maximum: 20 },
        maxChars: { type: 'integer', minimum: 500, maximum: 20_000 },
      },
      required: ['question'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          answer: { type: 'string' },
          citations: { type: 'array', items: { type: 'object', additionalProperties: true } },
          provider: { type: 'string' },
          model: { type: 'string' },
          evidenceCount: { type: 'integer' },
        },
        required: ['answer', 'citations', 'provider', 'model', 'evidenceCount'],
      },
      render: (_args, value) => {
        const lines = [value.answer, '']
        for (const citation of value.citations) {
          const heading = typeof citation.heading === 'string' && citation.heading.trim() !== ''
            ? ` — ${citation.heading.trim()}`
            : ''
          lines.push(`[${citation.number}] 《${citation.title}》${heading}`)
          const quote = typeof citation.quote === 'string' && citation.quote.trim() !== ''
            ? citation.quote.trim()
            : ''
          if (quote !== '') lines.push(`> ${quote.replace(/\r?\n/g, '\n> ')}`)
          if (citation.deepLink) lines.push(citation.deepLink)
        }
        lines.push('', `model: ${value.provider}/${value.model}`)
        return text(lines.join('\n'))
      },
    },
    timeoutMs: 120_000,
    isConcurrencySafe: () => false,
    async execute(args, exec) {
      if (typeof args?.question !== 'string' || args.question.trim() === '') {
        throw new Error('reading_answer requires `question`')
      }
      return inbox.answer(args.question, {
        limit: args.limit,
        maxChars: args.maxChars,
        signal: exec.signal,
      })
    },
  })

  ctx.tools.register({
    name: 'reading_repair',
    description:
      'Check and repair a clip\'s offline assets. Re-downloads missing local images from their recorded source URLs ' +
      'and localizes any remaining remote images in the article. Use dryRun to report what is missing without writing. ' +
      'Use this when an offline article shows broken images or after copying a data directory to another machine.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        id: { type: 'string', description: 'Clip id.' },
        dryRun: { type: 'boolean', description: 'Report missing assets without downloading or writing.' },
      },
      required: ['id'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          id: { type: 'string' },
          assets: { type: 'integer' },
          missing: { type: 'integer' },
          repaired: { type: 'integer' },
          remoteImages: { type: 'integer' },
          dryRun: { type: 'boolean' },
          warnings: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                url: { type: 'string' },
                message: { type: 'string' },
              },
              required: ['url', 'message'],
            },
          },
        },
        required: ['ok', 'id', 'assets', 'missing', 'repaired', 'remoteImages', 'dryRun', 'warnings'],
      },
      render: (_args, value) => {
        const lines = [
          `归档检查：${value.id}`,
          `本地图片 ${value.assets} 张，缺失 ${value.missing} 张，修复 ${value.repaired} 张，远程图片 ${value.remoteImages} 张`,
        ]
        if (value.dryRun) lines.push('（dryRun：未写入）')
        if (value.warnings.length > 0) lines.push(`警告 ${value.warnings.length} 条：${value.warnings[0].message}`)
        return text(lines.join('\n'))
      },
    },
    timeoutMs: 120_000,
    isConcurrencySafe: () => false,
    async execute(args, exec) {
      if (typeof args?.id !== 'string' || args.id.trim() === '') throw new Error('reading_repair requires `id`')
      return inbox.repairClip(args.id, { dryRun: args.dryRun === true, signal: exec.signal })
    },
  })

  ctx.tools.register({
    name: 'reading_audit',
    description:
      'Audit the local data directory for integrity problems: missing article Markdown or original HTML, ' +
      'original hash mismatches, annotation-count mismatches, orphan clip directories and missing trash directories. ' +
      'Use this when the user suspects lost data or before/after moving the data directory.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {},
      required: [],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          checked: { type: 'integer' },
          trashChecked: { type: 'integer' },
          issues: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                type: { type: 'string' },
                id: { type: 'string' },
                message: { type: 'string' },
              },
              required: ['type', 'id', 'message'],
            },
          },
        },
        required: ['ok', 'checked', 'trashChecked', 'issues'],
      },
      render: (_args, value) => {
        const lines = [
          value.ok ? `数据检查通过：${value.checked} 篇，回收站 ${value.trashChecked} 篇` : `发现 ${value.issues.length} 个问题（检查 ${value.checked} 篇）`,
        ]
        for (const issue of value.issues.slice(0, 10)) lines.push(`- [${issue.type}] ${issue.id || '-'}：${issue.message}`)
        if (value.issues.length > 10) lines.push(`…另有 ${value.issues.length - 10} 个问题`)
        return text(lines.join('\n'))
      },
    },
    timeoutMs: 60_000,
    isConcurrencySafe: () => true,
    async execute() {
      return inbox.audit()
    },
  })

  ctx.tools.register({
    name: 'reading_highlight',
    description:
      'Create, list, update, or delete highlights/annotations on a clipped article. ' +
      'For create, pass a quote copied from the article (plain text or Markdown; formatting is stripped if needed), ' +
      'or startOffset/endOffset; optional note and color. ' +
      'For list, omit quote. For update/delete, pass annotationId. ' +
      'Use this when the user asks to highlight, mark, annotate, or review key passages.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        id: { type: 'string', description: 'Clip id.' },
        action: { type: 'string', enum: ['create', 'list', 'update', 'delete'] },
        quote: { type: 'string', description: 'Selected text, max 2000 characters.' },
        startOffset: { type: 'integer', description: 'Code-point offset into the rendered article text.' },
        endOffset: { type: 'integer' },
        note: { type: 'string', description: 'Optional annotation note, max 2000 characters.' },
        color: { type: 'string', enum: ['yellow', 'green', 'blue', 'red'] },
        annotationId: { type: 'string' },
      },
      required: ['id', 'action'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          annotation: annotationSchema,
          annotations: { type: 'array', items: annotationSchema },
          count: { type: 'integer' },
        },
        required: ['ok', 'count'],
      },
      render: (_args, value) => {
        if (Array.isArray(value.annotations)) {
          const lines = [`批注：${value.annotations.length} 条`, '']
          for (const item of value.annotations) {
            lines.push(`- [${item.annotationId}] ${item.status === 'stale' ? '（已失效）' : ''}“${item.quote}”`)
            if (item.note) lines.push(`  note: ${item.note}`)
          }
          if (value.annotations.length === 0) lines.push('（还没有批注）')
          return text(lines.join('\n'))
        }
        if (value.annotation) {
          const item = value.annotation
          const lines = [
            `批注已保存：${item.annotationId}`,
            `quote: ${item.quote}`,
            `color: ${item.color}`,
            `status: ${item.status}`,
          ]
          if (item.note) lines.push(`note: ${item.note}`)
          lines.push(`剩余批注：${value.count}`)
          return text(lines.join('\n'))
        }
        return text(`操作完成；剩余批注：${value.count}`)
      },
    },
    timeoutMs: 15_000,
    isConcurrencySafe: () => false,
    async execute(args) {
      if (typeof args?.id !== 'string' || args.id.trim() === '') throw new Error('reading_highlight requires `id`')
      const action = args.action
      if (action === 'list') {
        const annotations = await inbox.listAnnotations(args.id)
        return { ok: true, annotations: annotations.map(toolAnnotation), count: annotations.length }
      }
      if (action === 'create') {
        const annotation = await inbox.addAnnotation(args.id, {
          quote: args.quote,
          startOffset: args.startOffset,
          endOffset: args.endOffset,
          note: args.note,
          color: args.color,
        })
        const annotations = await inbox.listAnnotations(args.id)
        return { ok: true, annotation: toolAnnotation(annotation), count: annotations.length }
      }
      if (action === 'update') {
        if (typeof args.annotationId !== 'string' || args.annotationId.trim() === '') {
          throw new Error('reading_highlight update requires `annotationId`')
        }
        const annotation = await inbox.updateAnnotation(args.id, args.annotationId, {
          note: args.note,
          color: args.color,
        })
        const annotations = await inbox.listAnnotations(args.id)
        return { ok: true, annotation: toolAnnotation(annotation), count: annotations.length }
      }
      if (action === 'delete') {
        if (typeof args.annotationId !== 'string' || args.annotationId.trim() === '') {
          throw new Error('reading_highlight delete requires `annotationId`')
        }
        const result = await inbox.deleteAnnotation(args.id, args.annotationId)
        return { ok: true, count: result.count }
      }
      throw new Error(`未知 action：${action}`)
    },
  })
  ctx.tools.register({
    name: 'reading_digest',
    description:
      'Generate an AI reading digest (Markdown) for unread clips or explicit ids. ' +
      'Requires the DSH default model; returns the Markdown brief and the article list used.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        ids: { type: 'array', items: { type: 'string' }, description: 'Optional clip ids; defaults to unread clips.' },
        limit: { type: 'integer', minimum: 1, maximum: 20 },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          markdown: { type: 'string' },
          articles: { type: 'array', items: { type: 'object', additionalProperties: true, properties: { id: { type: 'string' }, title: { type: 'string' } }, required: ['id', 'title'] } },
          provider: { type: 'string' },
          model: { type: 'string' },
        },
        required: ['markdown', 'articles', 'provider', 'model'],
      },
      render: (_args, value) => text(value.markdown || '（简报为空）'),
    },
    timeoutMs: 60_000,
    isConcurrencySafe: () => true,
    async execute(args = {}) {
      return inbox.digest({ ids: args.ids, limit: args.limit })
    },
  })

}
