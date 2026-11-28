const metaProperties = {
  id: { type: 'string' },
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
}

const metaRequired = [
  'id', 'title', 'url', 'site', 'author', 'published', 'clippedAt',
  'tags', 'status', 'excerpt', 'wordCount', 'charCount', 'lang', 'images', 'truncated',
]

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
        properties: metaProperties,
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
      'Save a web page to the local reading inbox. Fetches the URL, extracts the main article, ' +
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
        signal: exec.signal,
      })
    },
  })

  ctx.tools.register({
    name: 'reading_search',
    description:
      'Search the local reading inbox by full-text query, status, and/or tag. ' +
      'Returns clip metadata (not full article bodies). Use reading_read to load an article.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        query: { type: 'string', description: 'Full-text query; empty means list by date.' },
        status: {
          type: 'string',
          enum: ['all', 'unread', 'reading', 'read', 'archived'],
          description: 'Filter by reading status.',
        },
        tag: { type: 'string', description: 'Filter by one tag (case-insensitive).' },
        limit: { type: 'integer', description: '1-200, default 20.' },
        offset: { type: 'integer', description: 'Pagination offset, default 0.' },
      },
      required: [],
    },
    output: {
      schema: clipListSchema,
      render: (_args, value) => {
        const lines = [`reading inbox: ${value.total} result(s)`, '']
        for (const item of value.items) {
          lines.push(`- [${item.id}] ${item.title}`)
          lines.push(`  ${item.site || item.url} · ${item.status} · ${item.clippedAt.slice(0, 10)} · ${item.tags.join(', ') || 'no tags'}`)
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
        status: args?.status ?? 'all',
        tag: args?.tag ?? '',
        limit: args?.limit ?? 20,
        offset: args?.offset ?? 0,
      })
    },
  })

  ctx.tools.register({
    name: 'reading_list',
    description:
      'List clips in the local reading inbox by status/tag, newest first. ' +
      'Use reading_search when you need full-text relevance.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        status: {
          type: 'string',
          enum: ['all', 'unread', 'reading', 'read', 'archived'],
        },
        tag: { type: 'string' },
        limit: { type: 'integer', description: '1-200, default 50.' },
        offset: { type: 'integer', description: 'Pagination offset, default 0.' },
      },
      required: [],
    },
    output: {
      schema: clipListSchema,
      render: (_args, value) => {
        const lines = [`reading inbox: ${value.total} clip(s)`, '']
        for (const item of value.items) {
          lines.push(`- [${item.id}] ${item.title} (${item.status}) — ${item.site || item.url}`)
        }
        return text(lines.join('\n'))
      },
    },
    timeoutMs: 15_000,
    isConcurrencySafe: () => true,
    async execute(args) {
      return inbox.list({
        status: args?.status ?? 'all',
        tag: args?.tag ?? '',
        limit: args?.limit ?? 50,
        offset: args?.offset ?? 0,
      })
    },
  })

  ctx.tools.register({
    name: 'reading_read',
    description:
      'Read a clipped article by id. Returns a bounded Markdown slice; use offset/nextOffset to page ' +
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
        },
        required: [...metaRequired, 'content', 'offset', 'totalChars', 'nextOffset', 'hasMore'],
      },
      render: (_args, value) => {
        const header = [
          `《${value.title}》`,
          `source: ${value.url}`,
          `chars: ${value.offset}-${value.offset + value.content.length} / ${value.totalChars}`,
          value.hasMore ? `nextOffset: ${value.nextOffset}` : 'complete: true',
          '',
        ].join('\n')
        return text(`${header}${value.content}`)
      },
    },
    timeoutMs: 15_000,
    isConcurrencySafe: () => true,
    async execute(args) {
      if (typeof args?.id !== 'string' || args.id.trim() === '') throw new Error('reading_read requires `id`')
      return inbox.read(args.id, { offset: args.offset ?? 0, limit: args.limit ?? 12_000 })
    },
  })

  ctx.tools.register({
    name: 'reading_update',
    description:
      'Update a clip\'s reading status or tags. Status values: unread, reading, read, archived. ' +
      'Tags replace the existing tag list.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        id: { type: 'string' },
        status: { type: 'string', enum: ['unread', 'reading', 'read', 'archived'] },
        tags: { type: 'array', items: { type: 'string' } },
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
      return inbox.update(args.id, patch)
    },
  })
}
