const RULE_FIELDS = new Set(['all', 'title', 'url', 'site', 'content'])
const RULE_STATUSES = new Set(['unread', 'reading', 'read', 'archived'])
const MAX_RULES = 100
const MAX_KEYWORDS = 20
const MAX_KEYWORD_LENGTH = 80
const MAX_RULE_NAME = 80
const MAX_RULE_TAGS = 20

function cleanText(value, maxLength) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, maxLength)
}

function normalizeKeywords(input) {
  const values = Array.isArray(input)
    ? input
    : String(input ?? '').split(/[,，\n]/)
  const keywords = []
  const seen = new Set()
  for (const value of values) {
    const keyword = cleanText(value, MAX_KEYWORD_LENGTH).toLowerCase()
    if (keyword === '' || seen.has(keyword)) continue
    seen.add(keyword)
    keywords.push(keyword)
    if (keywords.length >= MAX_KEYWORDS) break
  }
  return keywords
}

function normalizeTags(input) {
  const values = Array.isArray(input) ? input : String(input ?? '').split(/[,，\n]/)
  const tags = []
  const seen = new Set()
  for (const value of values) {
    const tag = cleanText(value, 40)
    if (tag === '' || seen.has(tag.toLowerCase())) continue
    seen.add(tag.toLowerCase())
    tags.push(tag)
    if (tags.length >= MAX_RULE_TAGS) break
  }
  return tags
}

export function normalizeRule(input = {}, fallbackId = '') {
  const source = input !== null && typeof input === 'object' ? input : {}
  const name = cleanText(source.name, MAX_RULE_NAME) || '未命名规则'
  const field = RULE_FIELDS.has(source.field) ? source.field : 'all'
  const match = source.match === 'all' ? 'all' : 'any'
  const actions = source.actions !== null && typeof source.actions === 'object' ? source.actions : {}
  const status = RULE_STATUSES.has(actions.status) ? actions.status : ''
  return {
    id: typeof source.id === 'string' && /^rule-[A-Za-z0-9_-]{1,60}$/.test(source.id)
      ? source.id
      : fallbackId,
    name,
    enabled: source.enabled !== false,
    keywords: normalizeKeywords(source.keywords),
    field,
    match,
    actions: {
      addTags: normalizeTags(actions.addTags ?? actions.tags),
      status,
      pin: actions.pin === true,
      collectionId: cleanText(actions.collectionId, 80),
    },
  }
}

export function ruleMatches(rule, haystack) {
  if (rule.keywords.length === 0) return false
  const source = haystack !== null && typeof haystack === 'object' ? haystack : {}
  const text = rule.field === 'all'
    ? [source.title, source.url, source.site, source.content].join(' ')
    : String(source.fields?.[rule.field] ?? '')
  const normalized = String(text ?? '').toLowerCase()
  const hits = rule.keywords.map(keyword => normalized.includes(keyword))
  return rule.match === 'all' ? hits.every(Boolean) : hits.some(Boolean)
}

export function ruleHaystack({ title = '', url = '', site = '', content = '' } = {}) {
  return {
    title: String(title ?? ''),
    url: String(url ?? ''),
    site: String(site ?? ''),
    content: String(content ?? ''),
    fields: {
      title: String(title ?? ''),
      url: String(url ?? ''),
      site: String(site ?? ''),
      content: String(content ?? ''),
    },
  }
}

export { MAX_RULES, MAX_RULE_TAGS }
