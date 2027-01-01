import { chunkSpeechText } from './tts.js'

const $ = (selector, root = document) => root.querySelector(selector)

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
}

function scrollIntoViewRespectingMotion(element, options) {
  element?.scrollIntoView({ ...options, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
}

const state = {
  q: '',
  status: 'all',
  tag: '',
  collection: '',
  feed: '',
  rulesOpen: false,
  rules: [],
  sort: 'recent',
  items: [],
  total: 0,
  selected: null,
  stats: null,
  listToken: 0,
  listLoadingMore: false,
  selection: null,
  selectionColor: 'yellow',
  views: [],
  collections: [],
  feeds: [],
  aiEnabled: false,
  trash: false,
  trashItems: [],
  bulk: false,
  bulkSelected: new Set(),
  highlightsOpen: false,
  highlights: [],
  highlightColor: 'all',
  highlightQuery: '',
  highlightReviewMode: false,
  highlightReviewItems: [],
  highlightReviewIndex: 0,
  highlightReviewLoading: false,
  showTranslation: false,
  statsOpen: false,
  reviewOpen: false,
  reviewSeed: 0,
  reviewItems: [],
  onboardingOpen: false,
  shortcutsOpen: false,
  backupOpen: false,
  backups: [],
  readerFont: storedNumber('dsh-reader-font', 16),
  readerLine: storedNumber('dsh-reader-line', 1.8),
  readerTheme: storedString('dsh-reader-theme', 'auto'),
  readerFontFamily: storedString('dsh-reader-font-family', 'system'),
  readerWidth: storedString('dsh-reader-width', 'normal'),
  readerSpacing: storedString('dsh-reader-spacing', 'normal'),
  readerIndent: storedString('dsh-reader-indent', '0') === '1',
}

const READER_FONT_STACKS = {
  system: '',
  serif: '"Noto Serif SC", "Songti SC", SimSun, serif',
  sans: '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif',
  kai: '"Kaiti SC", KaiTi, STKaiti, serif',
}
const READER_WIDTHS = { narrow: 640, normal: 780, wide: 920 }
const READER_PARAGRAPH_GAPS = { compact: '0.65em', normal: '1em', relaxed: '1.4em' }
const READER_THEMES = ['auto', 'light', 'sepia', 'dark']
const READER_THEME_LABELS = { auto: '跟随系统', light: '浅色', sepia: '护眼', dark: '深色' }
const READER_THEME_ICONS = { auto: '🌓', light: '☀️', sepia: '📜', dark: '🌙' }

const ANNOTATION_COLORS = ['yellow', 'green', 'blue', 'red']

const TTS_BLOCK_SELECTOR = 'p, div, section, li, blockquote, h1, h2, h3, h4, h5, h6, figcaption, td'

const tts = {
  clipId: '',
  segments: [],
  index: 0,
  block: null,
  utterance: null,
  playing: false,
  paused: false,
  finished: false,
  rate: storedNumber('dsh-tts-rate', 1),
  voiceURI: storedString('dsh-tts-voice', ''),
  voices: [],
  generation: 0,
}

let deferredPollTimer = null
let deferredPollToken = 0
const ONBOARDING_DISMISS_KEY = 'dsh-onboarding-dismissed'

function storedNumber(key, fallback) {
  try {
    const value = Number(localStorage.getItem(key))
    return Number.isFinite(value) && value > 0 ? value : fallback
  } catch {
    return fallback
  }
}

function storedString(key, fallback) {
  try {
    return localStorage.getItem(key) || fallback
  } catch {
    return fallback
  }
}

const els = {
  layout: $('#layout'),
  list: $('#list'),
  detail: $('#detail'),
  search: $('#search'),
  sort: $('#sort'),
  feedFilter: $('#feed-filter'),
  tabs: $('#tabs'),
  stats: $('#stats'),
  clipForm: $('#clip-form'),
  clipUrl: $('#clip-url'),
  clipTags: $('#clip-tags'),
  clipAssets: $('#clip-assets'),
  clipBrowser: $('#clip-browser'),
  clipSubmit: $('#clip-submit'),
  saveTextToggle: $('#save-text-toggle'),
  bulkUrlToggle: $('#bulk-url-toggle'),
  bulkUrlPanel: $('#bulk-url-panel'),
  bulkUrlBody: $('#bulk-url-body'),
  bulkUrlSubmit: $('#bulk-url-submit'),
  bulkUrlCancel: $('#bulk-url-cancel'),
  bookmarkletToggle: $('#bookmarklet-toggle'),
  bookmarkletPanel: $('#bookmarklet-panel'),
  bookmarkletLink: $('#bookmarklet-link'),
  bookmarkletSelectionLink: $('#bookmarklet-selection-link'),
  bookmarkletClose: $('#bookmarklet-close'),
  textPanel: $('#text-panel'),
  textForm: $('#text-form'),
  textTitle: $('#text-title'),
  textUrl: $('#text-url'),
  textTags: $('#text-tags'),
  textBody: $('#text-body'),
  textCancel: $('#text-cancel'),
  exportAll: $('#export-all'),
  exportEpub: $('#export-epub'),
  exportObsidian: $('#export-obsidian'),
  backupNow: $('#backup-now'),
  importToggle: $('#import-toggle'),
  importFile: $('#import-file'),
  feedToggle: $('#feed-toggle'),
  rulesToggle: $('#rules-toggle'),
  rulesPanel: $('#rules-panel'),
  rulesSummary: $('#rules-summary'),
  rulesList: $('#rules-list'),
  rulesClose: $('#rules-close'),
  rulesPreview: $('#rules-preview'),
  rulesApply: $('#rules-apply'),
  ruleNew: $('#rule-new'),
  ruleForm: $('#rule-form'),
  ruleId: $('#rule-id'),
  ruleName: $('#rule-name'),
  ruleKeywords: $('#rule-keywords'),
  ruleField: $('#rule-field'),
  ruleMatch: $('#rule-match'),
  ruleTags: $('#rule-tags'),
  ruleStatus: $('#rule-status'),
  ruleCollection: $('#rule-collection'),
  rulePin: $('#rule-pin'),
  ruleCancel: $('#rule-cancel'),
  ruleFormStatus: $('#rule-form-status'),
  tagFilter: $('#tag-filter'),
  tagFilterName: $('#tag-filter-name'),
  tagClear: $('#tag-clear'),
  tagRename: $('#tag-rename'),
  tagDelete: $('#tag-delete'),
  selectionToolbar: $('#selection-toolbar'),
  selectionQuote: $('#selection-quote'),
  selectionNote: $('#selection-note'),
  views: $('#views'),
  saveView: $('#save-view'),
  viewForm: $('#view-form'),
  viewName: $('#view-name'),
  viewCancel: $('#view-cancel'),
  collections: $('#collections'),
  createCollection: $('#create-collection'),
  feeds: $('#feeds'),
  fetchPending: $('#fetch-pending'),
  refreshFeeds: $('#refresh-feeds'),
  exportOpml: $('#export-opml'),
  collectionForm: $('#collection-form'),
  collectionName: $('#collection-name'),
  collectionCancel: $('#collection-cancel'),
  collectionFilter: $('#collection-filter'),
  collectionFilterName: $('#collection-filter-name'),
  collectionClear: $('#collection-clear'),
  trashToggle: $('#trash-toggle'),
  trashBar: $('#trash-bar'),
  trashCount: $('#trash-count'),
  trashEmpty: $('#trash-empty'),
  trashClose: $('#trash-close'),
  bulkToggle: $('#bulk-toggle'),
  bulkBar: $('#bulk-bar'),
  bulkCount: $('#bulk-count'),
  bulkSelectAll: $('#bulk-select-all'),
  bulkStatus: $('#bulk-status'),
  bulkPinned: $('#bulk-pinned'),
  bulkTags: $('#bulk-tags'),
  bulkRemoveTags: $('#bulk-remove-tags'),
  bulkRemoveTagsApply: $('#bulk-remove-tags-apply'),
  bulkCollection: $('#bulk-collection'),
  bulkApply: $('#bulk-apply'),
  bulkEnrich: $('#bulk-enrich'),
  bulkRemoveCollection: $('#bulk-remove-collection'),
  bulkExportFormat: $('#bulk-export-format'),
  bulkExport: $('#bulk-export'),
  bulkDelete: $('#bulk-delete'),
  bulkCancel: $('#bulk-cancel'),
  highlightsToggle: $('#highlights-toggle'),
  highlightsPanel: $('#highlights-panel'),
  highlightsSummary: $('#highlights-summary'),
  highlightSearch: $('#highlight-search'),
  highlightFilters: $('#highlight-filters'),
  highlightReview: $('#highlight-review'),
  highlightsList: $('#highlights-list'),
  highlightsExport: $('#highlights-export'),
  highlightsClose: $('#highlights-close'),
  onboardingToggle: $('#onboarding-toggle'),
  onboardingPanel: $('#onboarding-panel'),
  onboardingClose: $('#onboarding-close'),
  onboardingSample: $('#onboarding-sample'),
  onboardingBookmarklet: $('#onboarding-bookmarklet'),
  onboardingImport: $('#onboarding-import'),
  shortcutsToggle: $('#shortcuts-toggle'),
  shortcutsPanel: $('#shortcuts-panel'),
  shortcutsClose: $('#shortcuts-close'),
  reviewToggle: $('#review-toggle'),
  reviewPanel: $('#review-panel'),
  reviewSummary: $('#review-summary'),
  reviewList: $('#review-list'),
  reviewRefresh: $('#review-refresh'),
  reviewClose: $('#review-close'),
  statsToggle: $('#stats-toggle'),
  statsPanel: $('#stats-panel'),
  statsSummary: $('#stats-summary'),
  goalProgress: $('#goal-progress'),
  goalProgressFill: $('#goal-progress-fill'),
  linkCheck: $('#link-check'),
  statsGrid: $('#stats-grid'),
  statsActivity: $('#stats-activity'),
  statsTags: $('#stats-tags'),
  statsSites: $('#stats-sites'),
  statsClose: $('#stats-close'),
  digestGenerate: $('#digest-generate'),
  digestCopy: $('#digest-copy'),
  digestOutput: $('#digest-output'),
  weeklyReport: $('#weekly-report'),
  weeklyReportDays: $('#weekly-report-days'),
  weeklyReportCopy: $('#weekly-report-copy'),
  weeklyReportOutput: $('#weekly-report-output'),
  linkCheckResults: $('#link-check-results'),
  answerToggle: $('#answer-toggle'),
  answerPanel: $('#answer-panel'),
  answerClose: $('#answer-close'),
  answerForm: $('#answer-form'),
  answerQuestion: $('#answer-question'),
  answerSubmit: $('#answer-submit'),
  answerAi: $('#answer-ai'),
  answerPrivacy: $('#answer-privacy'),
  answerStatus: $('#answer-status'),
  answerResult: $('#answer-result'),
  answerText: $('#answer-text'),
  answerCitations: $('#answer-citations'),
  backupZip: $('#backup-zip'),
  backupRestore: $('#backup-restore'),
  backupPanel: $('#backup-panel'),
  backupSummary: $('#backup-summary'),
  backupList: $('#backup-list'),
  backupClose: $('#backup-close'),
  tagSuggestions: $('#tag-suggestions'),
  imagePreview: $('#image-preview'),
  imagePreviewImg: $('#image-preview-img'),
  imagePreviewClose: $('#image-preview-close'),
  toast: $('#toast'),
}

function codePointLength(value) {
  return Array.from(String(value ?? '')).length
}

function codePointSlice(value, start, end) {
  return Array.from(String(value ?? '')).slice(start, end).join('')
}

function codePointToUtf16(value, index) {
  let codePoints = 0
  let offset = 0
  while (offset < value.length && codePoints < index) {
    const code = value.charCodeAt(offset)
    if (code >= 0xd800 && code <= 0xdbff && offset + 1 < value.length) offset += 1
    offset += 1
    codePoints += 1
  }
  return offset
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll('`', '&#96;')
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function searchHighlightTerms() {
  const raw = state.q.trim()
  if (raw === '') return []
  const terms = []
  for (const token of raw.match(/(?:[^\s"]+|"[^"]*")+/g) ?? []) {
    if (/^(?:tag|is|collection|col|site|after|before|has):/i.test(token)) continue
    const value = token.replace(/^["']|["']$/g, '').trim()
    if (value !== '' && !terms.includes(value)) terms.push(value)
  }
  return terms
}

function highlightHtml(value) {
  const text = String(value ?? '')
  const terms = searchHighlightTerms()
  if (terms.length === 0) return escapeHtml(text)
  const pattern = new RegExp(`(${terms.map(escapeRegExp).join('|')})`, 'gi')
  return text
    .split(pattern)
    .map((part, index) => (index % 2 === 1 ? `<mark>${escapeHtml(part)}</mark>` : escapeHtml(part)))
    .join('')
}

function fmtDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

function fmtWords(value) {
  const number = Number(value) || 0
  return number >= 10_000 ? `${(number / 10_000).toFixed(1)} 万字` : `${number} 字`
}

function readingMinutes(value) {
  return Math.max(1, Math.round((Number(value) || 0) / 350))
}

function statusLabel(status) {
  return { unread: '未读', reading: '在读', read: '已读', archived: '归档' }[status] ?? status
}

let toastTimer
function toast(message, isError = false) {
  clearTimeout(toastTimer)
  els.toast.textContent = message
  els.toast.classList.toggle('error', isError)
  els.toast.setAttribute('role', isError ? 'alert' : 'status')
  els.toast.setAttribute('aria-live', isError ? 'assertive' : 'polite')
  els.toast.hidden = false
  toastTimer = setTimeout(() => { els.toast.hidden = true }, 2800)
}

const localSession = window.readingInboxLocal

function inboxFetch(path, options) {
  return localSession ? localSession.fetch(path, options) : fetch(path, options)
}

async function downloadFile(path, filename) {
  const response = await inboxFetch(path)
  if (!response.ok) throw new Error(`下载失败：HTTP ${response.status}`)
  // Original HTML is untrusted. Never give a navigable HTML Blob our origin.
  const blob = await response.blob()
  const url = URL.createObjectURL(blob.slice(0, blob.size, 'application/octet-stream'))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  try {
    link.click()
  } finally {
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1_000)
  }
}

// A normal download link cannot attach the standalone session header.
// Restrict this handler to application controls outside imported articles.
async function downloadLocalLink(event) {
  const link = event.target.closest('a[download][href^="./api/"]')
  if (!link || link.closest('.article')) return
  event.preventDefault()
  try {
    await downloadFile(link.getAttribute('href'), link.getAttribute('download'))
  } catch (error) {
    toast(error.message, true)
  }
}

if (localSession) {
  els.detail.addEventListener('click', downloadLocalLink)
  els.backupList.addEventListener('click', downloadLocalLink)
}

async function api(path, options = {}) {
  const response = await inboxFetch(`./api${path}`, {
    ...options,
    headers: {
      ...(options.body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(options.headers ?? {}),
    },
  })
  let body = null
  try {
    body = await response.json()
  } catch {
    body = null
  }
  if (!response.ok || body?.ok === false) {
    throw new Error(body?.error || `请求失败：HTTP ${response.status}`)
  }
  return body
}

const TAG_SOURCE_LABELS = {
  user: '手动添加',
  page: '自动提取',
  default: '默认标签',
  ai: 'AI 自动',
}

function tagButton(tag, source = '') {
  const label = TAG_SOURCE_LABELS[source]
  const title = label === undefined ? '' : ` title="标签来源：${label}"`
  const badge = source === 'ai' ? '<span class="tag-source">AI</span>' : ''
  return `<button type="button" class="tag" data-tag="${escapeAttr(tag)}"${title}>${escapeHtml(tag)}${badge}</button>`
}

function itemCollectionNames(item) {
  const ids = Array.isArray(item.collectionIds) ? item.collectionIds : []
  return state.collections.filter(collection => ids.includes(collection.id)).map(collection => collection.name)
}

function updateTabs() {
  for (const tab of els.tabs.querySelectorAll('[data-status]')) {
    tab.classList.toggle('active', tab.dataset.status === state.status)
  }
  const stats = state.stats
  if (stats !== null) {
    $('#count-all').textContent = String(stats.all ?? 0)
    $('#count-unread').textContent = String(stats.unread ?? 0)
    $('#count-reading').textContent = String(stats.reading ?? 0)
    $('#count-read').textContent = String(stats.read ?? 0)
    $('#count-archived').textContent = String(stats.archived ?? 0)
    const trash = Number(stats.trash) || 0
    const words = Number(stats.words) || 0
    const annotations = Number(stats.annotations) || 0
    els.stats.textContent = `共 ${stats.all ?? 0} 篇 · 未读 ${stats.unread ?? 0} · 在读 ${stats.reading ?? 0} · 已读 ${stats.read ?? 0} · 归档 ${stats.archived ?? 0} · ${fmtWords(words)} · ${annotations} 批注 · 今日 ${stats.readToday ?? 0}/${stats.dailyGoal ?? 3}${trash > 0 ? ` · 回收站 ${trash}` : ''}`
  }
}

function renderTagSuggestions() {
  if (!els.tagSuggestions) return
  const tags = Array.isArray(state.stats?.tags) ? state.stats.tags : []
  els.tagSuggestions.replaceChildren(...tags.map(tag => {
    const option = document.createElement('option')
    option.value = tag.name
    return option
  }))
}

async function loadStats() {
  try {
    const data = await api('/stats')
    state.stats = data
    updateTabs()
    renderTagSuggestions()
    if (state.selected === null) renderDetail()
    // Store warnings arrive once; surface them together as one neutral toast.
    if (Array.isArray(data.warnings) && data.warnings.length > 0) toast(data.warnings.join('；'))
    // A failed load while the panel was open must clear its error state as soon
    // as any later load succeeds (mark read, clip, note save, feed refresh...).
    if (state.statsOpen) renderStatsPanel()
  } catch (error) {
    if (els.stats) els.stats.textContent = '统计加载失败，点“统计”重试'
    toast(error.message, true)
  }
}

async function loadHealth() {
  try {
    const data = await api('/health')
    state.aiEnabled = data.ai === true
  } catch {
    state.aiEnabled = false
  }
  els.answerAi.disabled = !state.aiEnabled
  els.digestGenerate.disabled = !state.aiEnabled
  if (state.aiEnabled) {
    els.answerPrivacy.textContent = '点“AI 回答”会将问题、相关标题、来源与命中的正文或批注发送给 DSH 默认模型，可能由外部服务处理。'
  } else {
    els.digestGenerate.title = els.bulkEnrich.title = els.answerPrivacy.textContent
  }
}

function currentViewQuery() {
  const parts = []
  if (state.q.trim() !== '') parts.push(state.q.trim())
  if (state.status !== 'all') parts.push(`is:${state.status}`)
  if (state.tag !== '') parts.push(`tag:${state.tag}`)
  if (state.collection !== '') {
    const collection = state.collections.find(item => item.id === state.collection)
    if (collection !== undefined) parts.push(`collection:${collection.name}`)
  }
  if (state.feed !== '') {
    const feed = state.feeds.find(item => item.id === state.feed)
    if (feed !== undefined) parts.push(`feed:"${String(feed.title || feed.url).replaceAll('"', '')}"`)
  }
  return parts.join(' ')
}

function hideViewForm() {
  if (!els.viewForm) return
  els.viewForm.hidden = true
  els.viewName.value = ''
}

function showViewForm() {
  if (!els.viewForm) return
  els.viewForm.hidden = false
  els.viewName.value = ''
  els.viewName.focus()
}

function renderViews() {
  if (!els.views) return
  const fragment = document.createDocumentFragment()
  for (const view of state.views) {
    const chip = document.createElement('span')
    chip.className = 'view-chip'
    const apply = document.createElement('button')
    apply.type = 'button'
    apply.className = 'view-name'
    apply.textContent = view.name
    apply.title = view.query
    apply.dataset.viewQuery = view.query
    const rename = document.createElement('button')
    rename.type = 'button'
    rename.className = 'view-edit'
    rename.textContent = '✎'
    rename.title = '重命名视图'
    rename.dataset.renameView = view.id
    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'view-remove'
    remove.textContent = '×'
    remove.title = '删除视图'
    remove.dataset.removeView = view.id
    chip.append(apply, rename, remove)
    fragment.append(chip)
  }
  els.views.replaceChildren(fragment)
}

async function renameView(id) {
  const view = state.views.find(item => item.id === id)
  if (view === undefined) return
  const name = window.prompt(`重命名视图「${view.name}」：`, view.name)
  if (name === null) return
  const value = name.trim()
  if (value === '' || value === view.name) return
  try {
    await api('/views', {
      method: 'POST',
      body: JSON.stringify({ name: value, query: view.query }),
    })
    toast('视图已重命名')
    await loadViews()
  } catch (error) {
    toast(error.message, true)
  }
}

async function loadViews() {
  if (!els.views) return
  try {
    const data = await api('/views')
    state.views = Array.isArray(data.views) ? data.views : []
    renderViews()
  } catch (error) {
    toast(error.message, true)
  }
}

async function saveCurrentView() {
  const query = currentViewQuery()
  if (query === '') {
    toast('先输入搜索或选择筛选', true)
    return
  }
  const name = els.viewName.value.trim()
  if (name === '') {
    els.viewName.focus()
    return
  }
  try {
    await api('/views', { method: 'POST', body: JSON.stringify({ name, query }) })
    hideViewForm()
    await loadViews()
    toast('视图已保存')
  } catch (error) {
    toast(error.message, true)
  }
}

async function applyView(query) {
  els.search.value = query
  state.q = query.trim()
  state.status = 'all'
  state.tag = ''
  state.collection = ''
  state.feed = ''
  if (els.feedFilter) els.feedFilter.value = ''
  els.tagFilter.hidden = true
  els.collectionFilter.hidden = true
  await exitTrash(false)
  updateTabs()
  renderCollections()
  hideViewForm()
  await loadList()
}

async function removeView(id) {
  try {
    await api(`/views/${encodeURIComponent(id)}`, { method: 'DELETE' })
    await loadViews()
    toast('视图已删除')
  } catch (error) {
    toast(error.message, true)
  }
}

function hideCollectionForm() {
  if (!els.collectionForm) return
  els.collectionForm.hidden = true
  els.collectionName.value = ''
}

function showCollectionForm() {
  if (!els.collectionForm) return
  els.collectionForm.hidden = false
  els.collectionName.value = ''
  els.collectionName.focus()
}

function renderCollections() {
  if (!els.collections) return
  const fragment = document.createDocumentFragment()
  for (const collection of state.collections) {
    const chip = document.createElement('span')
    chip.className = 'view-chip collection-chip'
    if (state.collection === collection.id) chip.classList.add('active')
    const apply = document.createElement('button')
    apply.type = 'button'
    apply.className = 'view-name'
    apply.textContent = `${collection.name} ${collection.count}`
    apply.title = collection.description || `合集：${collection.name}`
    apply.dataset.collectionId = collection.id
    const rename = document.createElement('button')
    rename.type = 'button'
    rename.className = 'view-edit'
    rename.textContent = '✎'
    rename.title = '重命名合集'
    rename.dataset.renameCollection = collection.id
    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'view-remove'
    remove.textContent = '×'
    remove.title = '删除合集（不会删除文章）'
    remove.dataset.removeCollection = collection.id
    chip.append(apply, rename, remove)
    fragment.append(chip)
  }
  els.collections.replaceChildren(fragment)
}

async function loadCollections() {
  if (!els.collections) return
  try {
    const data = await api('/collections')
    state.collections = Array.isArray(data.collections) ? data.collections : []
    if (state.collection !== '' && !state.collections.some(item => item.id === state.collection)) {
      state.collection = ''
      els.collectionFilter.hidden = true
    }
    renderCollections()
    renderBulkCollections()
    if (state.items.length > 0) renderList()
  } catch (error) {
    toast(error.message, true)
  }
}

function renderFeeds() {
  if (!els.feeds) return
  const fragment = document.createDocumentFragment()
  for (const feed of state.feeds) {
    const chip = document.createElement('span')
    chip.className = 'view-chip'
    const refresh = document.createElement('button')
    refresh.type = 'button'
    refresh.className = 'view-name'
    const unread = Number(feed.unread) || 0
    const filterCount = (Array.isArray(feed.includeKeywords) ? feed.includeKeywords.length : 0)
      + (Array.isArray(feed.excludeKeywords) ? feed.excludeKeywords.length : 0)
    refresh.textContent = `${feed.title || feed.url} ${unread}/${feed.count}${filterCount > 0 ? ' · 过滤' : ''}`
    const schedule = Number(feed.refreshMinutes) > 0 ? `，每 ${feed.refreshMinutes} 分钟自动刷新` : ''
    refresh.title = `${feed.url}；${feed.count} 篇，${unread} 篇未读${schedule}；点击刷新`
    refresh.dataset.feedId = feed.id
    const filter = document.createElement('button')
    filter.type = 'button'
    filter.className = 'view-auto'
    filter.textContent = '过滤'
    filter.title = '设置订阅关键词过滤与自动刷新间隔'
    filter.dataset.feedFilter = feed.id
    const rename = document.createElement('button')
    rename.type = 'button'
    rename.className = 'view-auto'
    rename.textContent = '✎'
    rename.title = '重命名订阅'
    rename.dataset.feedRename = feed.id
    const markRead = document.createElement('button')
    markRead.type = 'button'
    markRead.className = 'view-auto'
    markRead.textContent = '已读'
    markRead.title = `把该订阅的 ${unread} 篇未读文章全部标为已读`
    markRead.dataset.feedMarkRead = feed.id
    if (unread <= 0) markRead.hidden = true
    const auto = document.createElement('button')
    auto.type = 'button'
    auto.className = `view-auto${feed.fullText === true ? ' is-on' : ''}`
    auto.textContent = '全文'
    auto.title = feed.fullText === true
      ? '自动抓取正文：已开启，点击关闭'
      : '自动抓取正文：已关闭，点击开启'
    auto.dataset.feedFullText = feed.id
    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'view-remove'
    remove.textContent = '×'
    remove.title = '退订（已导入文章保留）'
    remove.dataset.removeFeed = feed.id
    chip.append(refresh, filter, rename, markRead, auto, remove)
    fragment.append(chip)
  }
  els.feeds.replaceChildren(fragment)
}

function renderFeedFilter() {
  if (!els.feedFilter) return
  const options = ['<option value="">全部</option>', ...state.feeds.map(feed =>
    `<option value="${escapeAttr(feed.id)}">${escapeHtml(feed.title || feed.url)}</option>`,
  )]
  els.feedFilter.innerHTML = options.join('')
  if (state.feed !== '' && !state.feeds.some(feed => feed.id === state.feed)) state.feed = ''
  els.feedFilter.value = state.feed
}

async function loadFeeds() {
  if (!els.feeds) return
  try {
    const data = await api('/feeds')
    state.feeds = Array.isArray(data.feeds) ? data.feeds : []
    renderFeeds()
    renderFeedFilter()
  } catch (error) {
    toast(error.message, true)
  }
}

let feedsRefreshing = false
const feedToggles = new Set()

async function refreshFeeds(id = '') {
  if (feedsRefreshing) return
  feedsRefreshing = true
  try {
    const data = await api('/feeds/refresh', {
      method: 'POST',
      body: JSON.stringify(id === '' ? {} : { id }),
    })
    const failed = (data.results ?? []).filter(result => result.error !== '')
    const suffix = failed.length > 0 ? `，${failed.length} 个失败` : ''
    const auto = (data.fullTextFetched ?? 0) > 0 || (data.fullTextFailed ?? 0) > 0 || (data.fullTextDeferred ?? 0) > 0
      ? `，自动抓正文 ${data.fullTextFetched ?? 0} 条（失败 ${data.fullTextFailed ?? 0}，剩余 ${data.fullTextDeferred ?? 0}）`
      : ''
    toast(`刷新订阅：导入 ${data.imported ?? 0} 条，跳过 ${data.skipped ?? 0} 条${auto}${suffix}`)
    await loadStats()
    await loadFeeds()
    await loadList()
  } catch (error) {
    toast(error.message, true)
  } finally {
    feedsRefreshing = false
  }
}

async function fetchPendingArticles() {
  try {
    const data = await api('/feeds/fetch-pending', {
      method: 'POST',
      body: JSON.stringify({ limit: 20 }),
    })
    const remaining = data.remaining > 0 ? `，剩余 ${data.remaining} 篇` : ''
    if (data.requested === 0) toast('没有待抓取的占位文章')
    else toast(`抓取正文：成功 ${data.fetched} 篇，失败 ${data.failed} 篇${remaining}`)
    await loadStats()
    await loadFeeds()
    await loadList()
  } catch (error) {
    toast(error.message, true)
  }
}

async function renameFeed(id) {
  const feed = state.feeds.find(item => item.id === id)
  if (feed === undefined) return
  const name = window.prompt('重命名订阅：', feed.title || feed.url)
  if (name === null) return
  const value = name.trim()
  if (value === '' || value === feed.title) return
  try {
    const data = await api(`/feeds/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ title: value }),
    })
    if (data.feed !== undefined) {
      state.feeds = state.feeds.map(item => item.id === data.feed.id ? data.feed : item)
      renderFeeds()
      renderFeedFilter()
    }
    toast('订阅已重命名')
  } catch (error) {
    toast(error.message, true)
  }
}

async function removeFeed(id) {
  const feed = state.feeds.find(item => item.id === id)
  if (feed === undefined) return
  if (!window.confirm(`退订「${feed.title || feed.url}」？已导入的文章会保留。`)) return
  try {
    await api(`/feeds/${encodeURIComponent(id)}`, { method: 'DELETE' })
    toast('已退订')
    await loadFeeds()
  } catch (error) {
    toast(error.message, true)
  }
}

async function markFeedRead(id) {
  const feed = state.feeds.find(item => item.id === id)
  if (feed === undefined || !(feed.unread > 0)) return
  if (!window.confirm(`把「${feed.title || feed.url}」的 ${feed.unread} 篇未读文章全部标为已读？`)) return
  try {
    const data = await api(`/feeds/${encodeURIComponent(id)}/read`, { method: 'POST' })
    toast(`已标记 ${data.affected ?? 0} 篇为已读`)
    await loadFeeds()
    await loadList()
    await loadStats()
    if (state.selected !== null) await select(state.selected.id, { focus: false })
  } catch (error) {
    toast(error.message, true)
  }
}

async function toggleFeedFullText(id) {
  if (feedToggles.has(id)) return
  const feed = state.feeds.find(item => item.id === id)
  if (feed === undefined) return
  feedToggles.add(id)
  try {
    const data = await api(`/feeds/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ fullText: !(feed.fullText === true) }),
    })
    if (data.feed !== undefined) {
      state.feeds = state.feeds.map(item => item.id === data.feed.id ? data.feed : item)
      renderFeeds()
      els.feeds?.querySelector(`[data-feed-full-text="${id}"]`)?.focus()
    }
    toast(data.feed?.fullText === true
      ? `已开启「${data.feed.title || data.feed.url}」自动抓取正文，下次刷新生效`
      : `已关闭「${feed.title || feed.url}」自动抓取正文`)
  } catch (error) {
    toast(error.message, true)
  } finally {
    feedToggles.delete(id)
  }
}

async function editFeedFilters(id) {
  const feed = state.feeds.find(item => item.id === id)
  if (feed === undefined) return
  const include = window.prompt(
    '只导入标题/摘要包含这些关键词的条目（逗号分隔；留空表示全部）',
    (feed.includeKeywords ?? []).join(', '),
  )
  if (include === null) return
  const exclude = window.prompt(
    '跳过标题/摘要包含这些关键词的条目（逗号分隔）',
    (feed.excludeKeywords ?? []).join(', '),
  )
  if (exclude === null) return
  const schedule = window.prompt(
    '自动刷新间隔（分钟，0 表示不单独定时；最大 10080）',
    String(feed.refreshMinutes ?? 0),
  )
  if (schedule === null) return
  const refreshMinutes = Number(schedule)
  if (!Number.isInteger(refreshMinutes) || refreshMinutes < 0 || refreshMinutes > 10_080) {
    toast('刷新间隔需为 0–10080 的整数分钟', true)
    return
  }
  try {
    const data = await api(`/feeds/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        includeKeywords: include.split(/[,，\n]/).map(value => value.trim()).filter(Boolean),
        excludeKeywords: exclude.split(/[,，\n]/).map(value => value.trim()).filter(Boolean),
        refreshMinutes,
      }),
    })
    if (data.feed !== undefined) {
      state.feeds = state.feeds.map(item => item.id === data.feed.id ? data.feed : item)
      renderFeeds()
    }
    toast('订阅过滤已保存')
  } catch (error) {
    toast(error.message, true)
  }
}

async function createCollection() {
  const name = els.collectionName.value.trim()
  if (name === '') {
    els.collectionName.focus()
    return
  }
  try {
    await api('/collections', { method: 'POST', body: JSON.stringify({ name }) })
    hideCollectionForm()
    await loadCollections()
    toast('合集已创建')
  } catch (error) {
    toast(error.message, true)
  }
}

async function renameCollection(id) {
  const collection = state.collections.find(item => item.id === id)
  if (collection === undefined) return
  const name = window.prompt(`重命名合集「${collection.name}」：`, collection.name)
  if (name === null) return
  const value = name.trim()
  if (value === '' || value === collection.name) return
  try {
    await api(`/collections/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: value }),
    })
    toast('合集已重命名')
    await loadCollections()
    await loadList()
  } catch (error) {
    toast(error.message, true)
  }
}

async function deleteCollection(id) {
  const collection = state.collections.find(item => item.id === id)
  if (collection === undefined) return
  if (!window.confirm(`删除合集“${collection.name}”？文章不会被删除，只会移出这个合集。`)) return
  try {
    await api(`/collections/${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (state.collection === id) clearCollection()
    await loadCollections()
    await loadStats()
    await loadList()
    toast('合集已删除')
  } catch (error) {
    toast(error.message, true)
  }
}

function setCollection(id) {
  state.collection = id
  const collection = state.collections.find(item => item.id === id)
  els.collectionFilterName.textContent = collection?.name ?? ''
  els.collectionFilter.hidden = false
  if (state.status !== 'all') {
    state.status = 'all'
    updateTabs()
  }
  void exitTrash(false)
  renderCollections()
  loadList()
}

function clearCollection() {
  state.collection = ''
  els.collectionFilter.hidden = true
  void exitTrash(false)
  renderCollections()
  loadList()
}

function renderListLoading() {
  els.list.replaceChildren(...Array.from({ length: 4 }, () => {
    const skeleton = document.createElement('div')
    skeleton.className = 'skeleton'
    return skeleton
  }))
}

function emptyListMessage() {
  if (state.q !== '') return `没有找到包含“${state.q}”的文章。`
  if (state.tag !== '') return `没有标签为“${state.tag}”的文章。`
  if (state.collection !== '') {
    const collection = state.collections.find(item => item.id === state.collection)
    return `合集“${collection?.name ?? ''}”里还没有文章。打开一篇文章，在详情里加入合集。`
  }
  if (state.status === 'unread') return '阅读箱是空的。把网页链接粘贴到上方开始收藏。'
  if (state.status === 'reading') return '没有正在读的文章。'
  if (state.status === 'archived') return '还没有归档的文章。'
  return '还没有文章。点“粘贴文本”保存第一篇，或从“引导”加载示例。'
}

function renderList() {
  if (state.items.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'list-empty'
    empty.textContent = emptyListMessage()
    els.list.replaceChildren(empty)
    return
  }

  const fragment = document.createDocumentFragment()
  for (const item of state.items) {
    const article = document.createElement('article')
    article.className = `item${state.bulk ? ' bulk-mode' : ''}`
    if (state.selected?.id === item.id) article.classList.add('selected')
    if (state.bulkSelected.has(item.id)) article.classList.add('bulk-checked')
    article.dataset.id = item.id
    article.tabIndex = 0
    article.setAttribute('role', 'button')
    const percent = Math.max(0, Math.min(100, Math.round(Number(item.progress?.percent) || 0)))
    const collectionNames = itemCollectionNames(item)
    article.innerHTML = `
      ${state.bulk ? `<label class="item-check" title="选择文章"><input type="checkbox" data-bulk-select="${escapeAttr(item.id)}"${state.bulkSelected.has(item.id) ? ' checked' : ''}></label>` : ''}
      <div class="item-top">
        <span class="site">${escapeHtml(item.site || item.url)}</span>
        <time>${fmtDate(item.clippedAt)}</time>
      </div>
      <h3>${item.pinned ? '<span class="pin-mark" title="已置顶">📌</span>' : ''}${highlightHtml(item.title)}</h3>
      <p class="excerpt">${highlightHtml(item.snippet || item.excerpt || '')}</p>
      <div class="item-bottom">
        <span class="status-dot ${escapeAttr(item.status)}"></span>
        <span>${statusLabel(item.status)}</span>
        <span>·</span>
        <span>${fmtWords(item.wordCount)}</span>
        <span>·</span>
        <span>约 ${readingMinutes(item.wordCount)} 分钟</span>
        ${item.annotationCount > 0 ? `<span>·</span><span>${item.annotationCount} 批注</span>` : ''}
        ${percent > 0 ? `<span>·</span><span class="item-progress-label">${percent}%</span>` : ''}
        ${item.bookmark ? '<span class="bookmark-chip">待抓取</span>' : ''}
        ${collectionNames.length > 0 ? `<span class="collection-chip">📁 ${escapeHtml(collectionNames[0])}${collectionNames.length > 1 ? ` +${collectionNames.length - 1}` : ''}</span>` : ''}
        ${item.tags.slice(0, 3).map(tag => tagButton(
          tag,
          item.tagSources?.[tag] ?? (item.aiTags?.includes(tag) ? 'ai' : ''),
        )).join('')}
      </div>
      ${percent > 0 ? `<div class="item-progress" aria-hidden="true"><span class="item-progress-fill" style="width:${percent}%"></span></div>` : ''}
    `
    fragment.append(article)
  }
  els.list.replaceChildren(fragment)
  if (state.items.length < state.total) {
    const more = document.createElement('button')
    more.type = 'button'
    more.className = 'load-more'
    more.dataset.loadMore = ''
    more.textContent = `加载更多（已显示 ${state.items.length} / 共 ${state.total}）`
    els.list.append(more)
  }
  if (state.bulk) updateBulkBar()
}

function listParams(offset = 0) {
  const params = new URLSearchParams({ status: state.status, limit: '100', sort: state.sort })
  if (state.q !== '') params.set('q', state.q)
  if (state.tag !== '') params.set('tag', state.tag)
  if (state.collection !== '') params.set('collection', state.collection)
  if (state.feed !== '') params.set('feed', state.feed)
  if (offset > 0) params.set('offset', String(offset))
  return params
}

async function loadMore() {
  if (state.listLoadingMore || state.items.length >= state.total) return
  state.listLoadingMore = true
  const token = state.listToken
  try {
    const data = await api(`/items?${listParams(state.items.length).toString()}`)
    if (token !== state.listToken) return
    state.items = [...state.items, ...data.items]
    state.total = data.total
    renderList()
  } catch (error) {
    toast(error.message, true)
  } finally {
    state.listLoadingMore = false
  }
}

async function loadList() {
  const token = ++state.listToken
  renderListLoading()
  const params = listParams()

  try {
    const data = await api(`/items?${params.toString()}`)
    if (token !== state.listToken) return
    state.items = data.items
    state.total = data.total
    const visible = new Set(data.items.map(item => item.id))
    state.bulkSelected = new Set([...state.bulkSelected].filter(id => visible.has(id)))
    renderList()
    if (state.selected === null) renderDetail()
  } catch (error) {
    if (token !== state.listToken) return
    const failed = document.createElement('div')
    failed.className = 'list-empty'
    failed.textContent = error.message
    els.list.replaceChildren(failed)
    toast(error.message, true)
  }
}

function renderTrashList() {
  if (state.trashItems.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'list-empty'
    empty.textContent = '回收站是空的。删除的文章会先放在这里，可以随时恢复。'
    els.list.replaceChildren(empty)
    return
  }

  const fragment = document.createDocumentFragment()
  for (const item of state.trashItems) {
    const article = document.createElement('article')
    article.className = 'item trash-item'
    article.dataset.id = item.id
    article.innerHTML = `
      <div class="item-top">
        <span class="site">${escapeHtml(item.site || item.url || '未命名来源')}</span>
        <time>删除于 ${fmtDate(item.deletedAt)}</time>
      </div>
      <h3>${escapeHtml(item.title)}</h3>
      <p class="excerpt">${escapeHtml(item.excerpt || item.url || '')}</p>
      <div class="item-bottom">
        <span>${fmtWords(item.wordCount)}</span>
        ${item.tags.slice(0, 3).map(tag => `<span class="tag">${escapeHtml(tag)}</span>`).join('')}
      </div>
      <div class="trash-actions">
        <button type="button" class="button small" data-trash-action="restore" data-id="${escapeAttr(item.id)}">恢复</button>
        <button type="button" class="button small danger" data-trash-action="purge" data-id="${escapeAttr(item.id)}">彻底删除</button>
      </div>
    `
    fragment.append(article)
  }
  els.list.replaceChildren(fragment)
}

async function loadTrash() {
  const token = ++state.listToken
  renderListLoading()
  try {
    const data = await api('/trash')
    if (token !== state.listToken) return
    state.trashItems = data.items
    if (els.trashCount) els.trashCount.textContent = String(data.items.length)
    renderTrashList()
  } catch (error) {
    if (token !== state.listToken) return
    const failed = document.createElement('div')
    failed.className = 'list-empty'
    failed.textContent = error.message
    els.list.replaceChildren(failed)
    toast(error.message, true)
  }
}

async function enterTrash() {
  await flushProgress()
  if (state.bulk) setBulkMode(false)
  state.trash = true
  state.selected = null
  els.layout.classList.remove('detail-open')
  renderDetail()
  if (els.trashBar) els.trashBar.hidden = false
  if (els.trashToggle) els.trashToggle.classList.add('active')
  await loadTrash()
}

async function exitTrash(reload = true) {
  if (!state.trash) return
  state.trash = false
  state.trashItems = []
  if (els.trashBar) els.trashBar.hidden = true
  if (els.trashToggle) els.trashToggle.classList.remove('active')
  if (reload) await loadList()
}

async function restoreTrashItem(id) {
  try {
    const data = await api(`/trash/${encodeURIComponent(id)}/restore`, { method: 'POST' })
    toast(data.urlConflict ? '已恢复；同 URL 已有其他条目，未覆盖' : '已恢复到阅读箱')
    await loadStats()
    await loadTrash()
  } catch (error) {
    toast(error.message, true)
  }
}

async function purgeTrashItem(id) {
  if (!window.confirm('彻底删除这篇文章？此操作不可恢复。')) return
  try {
    await api(`/trash/${encodeURIComponent(id)}`, { method: 'DELETE' })
    toast('已彻底删除')
    await loadStats()
    await loadTrash()
  } catch (error) {
    toast(error.message, true)
  }
}

async function emptyTrash() {
  if (!window.confirm('清空回收站并彻底删除其中所有文章？此操作不可恢复。')) return
  try {
    const data = await api('/trash', { method: 'DELETE' })
    toast(`已清空回收站（${data.count} 篇）`)
    await loadStats()
    await loadTrash()
  } catch (error) {
    toast(error.message, true)
  }
}

function updateSelectedInList() {
  for (const element of els.list.querySelectorAll('.item')) {
    element.classList.toggle('selected', element.dataset.id === state.selected?.id)
  }
}

function renderBulkCollections() {
  if (!els.bulkCollection) return
  const current = els.bulkCollection.value
  els.bulkCollection.innerHTML = [
    '<option value="">加入合集…</option>',
    ...state.collections.map(collection =>
      `<option value="${escapeAttr(collection.id)}">${escapeHtml(collection.name)}</option>`),
  ].join('')
  if ([...els.bulkCollection.options].some(option => option.value === current)) {
    els.bulkCollection.value = current
  }
}

function updateBulkBar() {
  if (!els.bulkBar) return
  els.bulkBar.hidden = !state.bulk
  if (!state.bulk) return
  const count = state.bulkSelected.size
  els.bulkCount.textContent = `${count} 篇已选`
  els.bulkApply.disabled = count === 0
  els.bulkRemoveTagsApply.disabled = count === 0
  els.bulkEnrich.disabled = count === 0 || !state.aiEnabled
  els.bulkExport.disabled = count === 0
  els.bulkDelete.disabled = count === 0
  if (els.bulkSelectAll) {
    els.bulkSelectAll.textContent = state.items.length > 0
      && state.items.every(item => state.bulkSelected.has(item.id))
      ? '取消全选'
      : '全选'
  }
}

function toggleBulkSelectAll() {
  const allSelected = state.items.length > 0
    && state.items.every(item => state.bulkSelected.has(item.id))
  if (allSelected) state.bulkSelected.clear()
  else for (const item of state.items) state.bulkSelected.add(item.id)
  renderList()
  updateBulkBar()
}

function setBulkMode(enabled) {
  state.bulk = enabled
  if (!enabled) state.bulkSelected.clear()
  if (els.bulkToggle) {
    els.bulkToggle.classList.toggle('active', enabled)
    els.bulkToggle.textContent = enabled ? '退出批量' : '批量'
  }
  if (els.bulkBar) els.bulkBar.hidden = !enabled
  if (enabled) renderBulkCollections()
  renderList()
  updateBulkBar()
}

function toggleBulkItem(id, selected) {
  if (selected) state.bulkSelected.add(id)
  else state.bulkSelected.delete(id)
  const row = els.list.querySelector(`[data-id="${CSS.escape(id)}"]`)
  if (row !== null) {
    row.classList.toggle('bulk-checked', selected)
    const input = row.querySelector('[data-bulk-select]')
    if (input !== null) input.checked = selected
  }
  updateBulkBar()
}

async function bulkApply() {
  const ids = [...state.bulkSelected]
  if (ids.length === 0) {
    toast('先选择文章', true)
    return
  }
  const status = els.bulkStatus.value
  const pinned = els.bulkPinned.value === '' ? undefined : els.bulkPinned.value === 'true'
  const tags = els.bulkTags.value.split(/[,，]/).map(value => value.trim()).filter(Boolean)
  const collectionId = els.bulkCollection.value
  if (status === '' && pinned === undefined && tags.length === 0 && collectionId === '') {
    toast('选择状态、置顶、标签或合集后再应用', true)
    return
  }
  try {
    const data = await api('/items', {
      method: 'PATCH',
      body: JSON.stringify({
        ids,
        status: status === '' ? undefined : status,
        pinned,
        addTags: tags.length > 0 ? tags : undefined,
        collectionId: collectionId === '' ? undefined : collectionId,
      }),
    })
    const parts = [`已更新 ${data.updated} 篇`]
    if (data.missing?.length) parts.push(`找不到 ${data.missing.length} 篇`)
    if (data.warnings?.length) parts.push(data.warnings[0])
    toast(parts.join('；'))
    els.bulkStatus.value = ''
    els.bulkPinned.value = ''
    els.bulkTags.value = ''
    els.bulkCollection.value = ''
    state.bulkSelected.clear()
    await loadStats()
    await loadCollections()
    await loadList()
    if (state.selected !== null && ids.includes(state.selected.id)) await select(state.selected.id)
  } catch (error) {
    toast(error.message, true)
  }
}

async function bulkRemoveTags() {
  const ids = [...state.bulkSelected]
  if (ids.length === 0) {
    toast('先选择文章', true)
    return
  }
  const tags = els.bulkRemoveTags.value.split(/[,，]/).map(value => value.trim()).filter(Boolean)
  if (tags.length === 0) {
    toast('输入要移除的标签', true)
    return
  }
  try {
    const data = await api('/items', {
      method: 'PATCH',
      body: JSON.stringify({ ids, removeTags: tags }),
    })
    toast(`已从 ${data.updated} 篇移除标签`)
    els.bulkRemoveTags.value = ''
    state.bulkSelected.clear()
    await loadStats()
    await loadList()
    if (state.selected !== null && ids.includes(state.selected.id)) await select(state.selected.id)
  } catch (error) {
    toast(error.message, true)
  }
}

async function bulkEnrichArticles() {
  const ids = [...state.bulkSelected]
  if (ids.length === 0) {
    toast('先选择文章', true)
    return
  }
  if (!state.aiEnabled) {
    toast('AI 摘要不可用：当前 DSH profile 没有默认模型', true)
    return
  }
  if (!window.confirm(`为选中的 ${ids.length} 篇文章生成 AI 摘要？所选文章的标题、来源和正文片段会发送给 DSH 默认模型。`)) return
  try {
    const data = await api('/items/bulk-enrich', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    })
    toast(`AI 摘要：成功 ${data.enriched ?? 0} 篇，失败 ${data.failed ?? 0} 篇`)
    state.bulkSelected.clear()
    await loadStats()
    await loadList()
    if (state.selected !== null && ids.includes(state.selected.id)) await select(state.selected.id)
  } catch (error) {
    toast(error.message, true)
  }
}

async function bulkRemoveFromCollection() {
  const ids = [...state.bulkSelected]
  const collectionId = els.bulkCollection.value
  if (ids.length === 0) {
    toast('先选择文章', true)
    return
  }
  if (collectionId === '') {
    toast('先选择要移出的合集', true)
    return
  }
  try {
    const data = await api('/items', {
      method: 'PATCH',
      body: JSON.stringify({ ids, collectionId, collectionAction: 'remove' }),
    })
    toast(`已从合集移出 ${data.updated} 篇`)
    state.bulkSelected.clear()
    await loadStats()
    await loadCollections()
    await loadList()
  } catch (error) {
    toast(error.message, true)
  }
}

async function bulkExport() {
  const ids = [...state.bulkSelected]
  if (ids.length === 0) {
    toast('先选择文章', true)
    return
  }
  const format = els.bulkExportFormat.value || 'json'
  const extension = format === 'markdown' ? 'md' : (format === 'zip' ? 'zip' : format)
  try {
    await downloadFile(`./api/export?format=${encodeURIComponent(format)}&ids=${encodeURIComponent(ids.join(','))}`, `dsh-reading-inbox-selection.${extension}`)
    toast(`已导出选中 ${ids.length} 篇（${format}）`)
  } catch (error) {
    toast(error.message, true)
  }
}

async function bulkDelete() {
  const ids = [...state.bulkSelected]
  if (ids.length === 0) {
    toast('先选择文章', true)
    return
  }
  if (!window.confirm(`将选中的 ${ids.length} 篇移入回收站？可以稍后恢复。`)) return
  try {
    const data = await api('/items/bulk-trash', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    })
    toast(`已移入回收站：${data.trashed?.length ?? 0} 篇`)
    if (state.selected !== null && ids.includes(state.selected.id)) {
      state.selected = null
      els.layout.classList.remove('detail-open')
      renderDetail()
    }
    state.bulkSelected.clear()
    await loadStats()
    await loadList()
  } catch (error) {
    toast(error.message, true)
  }
}

function annotationColorButtons(current, annotationId) {
  return ANNOTATION_COLORS.map(color => `
    <button type="button" class="color-dot ${color}${color === current ? ' active' : ''}"
      data-action="annotation-color" data-color="${color}" data-annotation-id="${escapeAttr(annotationId)}"
      aria-label="${color}"></button>`).join('')
}

function renderAnnotationSection(annotations) {
  const list = Array.isArray(annotations) ? annotations : []
  const items = list.map(annotation => {
    const stale = annotation.status === 'stale'
    return `
      <article class="annotation-item${stale ? ' stale' : ''}" data-annotation-id="${escapeAttr(annotation.id)}">
        <div class="annotation-top">
          <span class="color-dot ${escapeAttr(annotation.color || 'yellow')}"></span>
          <span class="annotation-status">${stale ? '原文已变化，未能定位' : '已定位'}</span>
          <span class="annotation-spacer"></span>
          ${stale ? '' : '<button type="button" class="button small" data-action="jump-annotation">定位</button>'}
          <button type="button" class="button small danger" data-action="delete-annotation">删除</button>
        </div>
        <blockquote>${escapeHtml(annotation.quote)}</blockquote>
        <div class="annotation-note-row">
          <input class="annotation-note" data-annotation-id="${escapeAttr(annotation.id)}"
            value="${escapeAttr(annotation.note || '')}" placeholder="写批注…" maxlength="2000">
          <button type="button" class="button small" data-action="save-annotation-note">保存</button>
        </div>
        <div class="annotation-colors">${annotationColorButtons(annotation.color || 'yellow', annotation.id)}</div>
      </article>`
  }).join('')
  return `
    <section class="annotation-section" id="annotations">
      <div class="annotation-head">
        <h3>批注 <span>${list.length}</span></h3>
        <p>${list.length === 0 ? '选中正文文字即可高亮、写批注。' : '点击批注定位到原文；导出 Markdown 时会一起带上。'}</p>
      </div>
      ${items || '<div class="annotation-empty">还没有批注。</div>'}
    </section>`
}

const HIGHLIGHT_FILTERS = [
  { key: 'all', label: '全部' },
  { key: 'yellow', label: '黄' },
  { key: 'green', label: '绿' },
  { key: 'blue', label: '蓝' },
  { key: 'red', label: '红' },
]

function filteredHighlights() {
  const query = state.highlightQuery.trim().toLowerCase()
  return state.highlights.filter(highlight => {
    if (state.highlightColor !== 'all' && highlight.color !== state.highlightColor) return false
    if (query === '') return true
    const haystack = `${highlight.quote ?? ''}\n${highlight.note ?? ''}\n${highlight.clipTitle ?? ''}`.toLowerCase()
    return haystack.includes(query)
  })
}

function renderHighlightReview() {
  if (!els.highlightsList) return
  if (els.highlightsSummary) {
    els.highlightsSummary.textContent = state.highlightReviewLoading
      ? '正在挑选今日高亮…'
      : (state.highlightReviewItems.length === 0
          ? '今天没有需要回顾的高亮。'
          : (state.highlightReviewIndex >= state.highlightReviewItems.length
              ? '今天的回顾完成了。'
              : `今日高亮 ${state.highlightReviewIndex + 1} / ${state.highlightReviewItems.length}`))
  }
  if (state.highlightReviewLoading) {
    els.highlightsList.innerHTML = '<div class="highlight-empty">正在挑选今日高亮…</div>'
    return
  }
  if (state.highlightReviewItems.length === 0) {
    els.highlightsList.innerHTML = '<div class="highlight-empty">还没有可回顾的高亮。选中文章正文添加高亮后再来看看。</div>'
    return
  }
  if (state.highlightReviewIndex >= state.highlightReviewItems.length) {
    els.highlightsList.innerHTML = '<div class="highlight-empty">今天的回顾完成了。明天再来回顾几条旧高亮。</div>'
    return
  }
  const item = state.highlightReviewItems[state.highlightReviewIndex]
  const reviewed = Number(item.reviewCount) || 0
  els.highlightsList.innerHTML = `
    <article class="highlight-review-card" data-review-clip="${escapeAttr(item.clipId)}" data-review-id="${escapeAttr(item.id)}">
      <div class="highlight-review-meta">
        <span class="color-dot ${escapeAttr(item.color || 'yellow')}"></span>
        <span>${escapeHtml(item.clipTitle || '未命名')}</span>
        ${item.createdAt ? `<span>·</span><span>${fmtDate(item.createdAt)}</span>` : ''}
        ${reviewed > 0 ? `<span>·</span><span>已回顾 ${reviewed} 次</span>` : ''}
      </div>
      <blockquote>${escapeHtml(item.quote || '')}</blockquote>
      ${item.note ? `<p class="highlight-note">${escapeHtml(item.note)}</p>` : ''}
      <div class="highlight-review-actions">
        <button type="button" class="button primary" data-review-done>已掌握</button>
        <button type="button" class="button ghost" data-review-skip>跳过</button>
        <button type="button" class="button ghost" data-review-open>打开原文</button>
      </div>
    </article>`
}

async function startHighlightReview() {
  state.highlightReviewMode = true
  state.highlightReviewLoading = true
  state.highlightReviewItems = []
  state.highlightReviewIndex = 0
  renderHighlights()
  try {
    const data = await api('/highlights/review?limit=5')
    state.highlightReviewItems = Array.isArray(data.items) ? data.items : []
    state.highlightReviewIndex = 0
  } catch (error) {
    toast(error.message, true)
    state.highlightReviewMode = false
  } finally {
    state.highlightReviewLoading = false
    renderHighlights()
  }
}

function exitHighlightReview() {
  state.highlightReviewMode = false
  state.highlightReviewItems = []
  state.highlightReviewIndex = 0
  state.highlightReviewLoading = false
  renderHighlights()
}

function renderHighlights() {
  if (!els.highlightsList) return
  if (els.highlightReview) {
    els.highlightReview.textContent = state.highlightReviewMode ? '退出回顾' : '今日回顾'
    els.highlightReview.classList.toggle('active', state.highlightReviewMode)
  }
  if (state.highlightReviewMode) {
    renderHighlightReview()
    return
  }
  const filtered = filteredHighlights()
  if (els.highlightsSummary) {
    const query = state.highlightQuery.trim()
    const filteredText = state.highlightColor !== 'all' || query !== ''
      ? `，当前显示 ${filtered.length} 条`
      : ''
    els.highlightsSummary.textContent = state.highlights.length === 0
      ? '还没有高亮。选中文章正文后即可添加。'
      : `共 ${state.highlights.length} 条高亮${filteredText}`
  }
  if (els.highlightFilters) {
    els.highlightFilters.innerHTML = HIGHLIGHT_FILTERS.map(filter => {
      const active = filter.key === state.highlightColor ? ' active' : ''
      const dot = filter.key === 'all' ? '' : `<span class="color-dot ${filter.key}"></span>`
      return `<button type="button" class="highlight-filter${active}" data-highlight-color="${filter.key}">${dot}${filter.label}</button>`
    }).join('')
  }
  if (filtered.length === 0) {
    els.highlightsList.innerHTML = '<div class="highlight-empty">这个筛选下还没有高亮。</div>'
    return
  }
  els.highlightsList.innerHTML = filtered.map(highlight => {
    const stale = highlight.status === 'stale'
    return `
      <article class="highlight-card" role="button" tabindex="0"
        data-highlight-clip="${escapeAttr(highlight.clipId)}" data-highlight-id="${escapeAttr(highlight.id)}">
        <blockquote>${escapeHtml(highlight.quote || '')}</blockquote>
        ${highlight.note ? `<p class="highlight-note">${escapeHtml(highlight.note)}</p>` : ''}
        <footer>
          <span class="color-dot ${escapeAttr(highlight.color || 'yellow')}"></span>
          <span class="highlight-title">${escapeHtml(highlight.clipTitle || '未命名')}</span>
          ${highlight.createdAt ? `<span>·</span><span>${fmtDate(highlight.createdAt)}</span>` : ''}
          ${stale ? '<span>·</span><span>原文已变化</span>' : ''}
        </footer>
      </article>`
  }).join('')
}

// Render a failure block with a retry button using DOM APIs so error text is
// never treated as markup.
function renderPanelRetry(container, message, retry) {
  if (container === null || container === undefined) return
  const box = document.createElement('div')
  box.className = 'panel-retry'
  const text = document.createElement('span')
  text.className = 'panel-retry-message'
  text.textContent = message
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'button small'
  button.textContent = '重试'
  button.addEventListener('click', () => { void retry() })
  box.append(text, button)
  container.replaceChildren(box)
}

async function loadHighlights() {
  if (!els.highlightsList) return
  if (els.highlightsSummary) els.highlightsSummary.textContent = '加载中…'
  try {
    const data = await api('/highlights')
    state.highlights = Array.isArray(data.highlights) ? data.highlights : []
    renderHighlights()
  } catch (error) {
    toast(error.message, true)
    if (els.highlightsSummary) els.highlightsSummary.textContent = '加载失败'
    renderPanelRetry(els.highlightsList, error.message || '加载高亮失败，请重试', loadHighlights)
  }
}

function setHighlightsOpen(open) {
  state.highlightsOpen = open
  if (!open) {
    state.highlightReviewMode = false
    state.highlightReviewItems = []
    state.highlightReviewIndex = 0
    state.highlightReviewLoading = false
  }
  if (els.highlightsPanel) els.highlightsPanel.hidden = !open
  if (els.highlightsToggle) els.highlightsToggle.classList.toggle('active', open)
  if (open) {
    setAnswerOpen(false)
    void setStatsOpen(false)
    void setBackupPanelOpen(false)
    void setReviewOpen(false)
    void setOnboardingOpen(false)
    setShortcutsOpen(false)
    void loadHighlights()
  }
}

function exportHighlights() {
  const highlights = filteredHighlights()
  if (highlights.length === 0) {
    toast('没有可导出的高亮', true)
    return
  }
  const lines = ['# 阅读箱高亮', '']
  for (const highlight of highlights) {
    lines.push(`## ${highlight.clipTitle || '未命名'}`)
    lines.push('')
    lines.push(`> ${String(highlight.quote ?? '').replace(/\n/g, '\n> ')}`)
    if (highlight.note) {
      lines.push('')
      lines.push(highlight.note)
    }
    if (highlight.clipUrl) {
      lines.push('')
      lines.push(`[原文](${highlight.clipUrl})`)
    }
    lines.push('')
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' })
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  link.href = url
  link.download = 'dsh-reading-inbox-highlights.md'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1_000)
  toast(`已导出 ${highlights.length} 条高亮`)
}

async function openHighlight(clipId, annotationId) {
  setHighlightsOpen(false)
  await select(clipId)
  if (state.selected?.id === clipId) scrollToAnnotation(annotationId)
}

function renderStatsPanel() {
  if (!els.statsPanel) return
  // A failed /stats load leaves state.stats null; show a retry hint instead of
  // rendering zeros as though they were real data.
  if (state.stats === null) {
    if (els.statsSummary) els.statsSummary.textContent = '统计加载失败，请重试'
    if (els.statsGrid) {
      const retry = document.createElement('button')
      retry.type = 'button'
      retry.className = 'button small'
      retry.textContent = '重试'
      retry.addEventListener('click', async () => {
        await loadStats()
        renderStatsPanel()
      })
      els.statsGrid.replaceChildren(retry)
    }
    if (els.statsActivity) els.statsActivity.replaceChildren()
    if (els.statsTags) els.statsTags.replaceChildren()
    if (els.statsSites) els.statsSites.replaceChildren()
    return
  }
  const data = state.stats ?? {}
  if (els.statsSummary) {
    const goal = Number(data.dailyGoal) || 3
    const readToday = Number(data.readToday) || 0
    els.statsSummary.textContent = `共 ${data.all ?? 0} 篇 · ${fmtWords(data.words ?? 0)} · ${data.annotations ?? 0} 条批注 · 今日已读 ${readToday}/${goal} 篇 · 连续 ${data.readStreak ?? 0} 天`
    if (els.goalProgress) {
      els.goalProgress.hidden = goal <= 0
      els.goalProgress.setAttribute('aria-valuemax', String(goal))
      els.goalProgress.setAttribute('aria-valuenow', String(Math.min(readToday, goal)))
      if (els.goalProgressFill) {
        els.goalProgressFill.style.width = `${Math.min(100, Math.round(readToday / goal * 100))}%`
      }
    }
  }
  if (els.statsGrid) {
    const tiles = [
      ['全部', data.all ?? 0],
      ['未读', data.unread ?? 0],
      ['在读', data.reading ?? 0],
      ['已读', data.read ?? 0],
      ['归档', data.archived ?? 0],
      ['批注', data.annotations ?? 0],
      ['笔记', data.notes ?? 0],
      ['合集', data.collections ?? 0],
      ['回收站', data.trash ?? 0],
    ]
    els.statsGrid.innerHTML = tiles.map(([label, value]) => `
      <div class="stat-tile"><span>${label}</span><strong>${Number(value) || 0}</strong></div>`).join('')
  }
  if (els.statsActivity) {
    const activity = Array.isArray(data.activity) ? data.activity : []
    const max = Math.max(1, ...activity.map(day => Number(day.count) || 0))
    els.statsActivity.innerHTML = activity.map(day => {
      const count = Number(day.count) || 0
      const height = count === 0 ? 2 : Math.max(6, Math.round(count / max * 100))
      return `<div class="activity-bar" role="button" tabindex="0" data-activity-date="${escapeAttr(day.date)}" title="${escapeAttr(day.date)}：${count} 篇；点击筛选">
        <span class="activity-fill" style="height:${height}%"></span>
        <label>${escapeHtml(String(day.date ?? '').slice(5).replace('-', '/'))}</label>
      </div>`
    }).join('')
  }
  if (els.statsTags) {
    const tags = Array.isArray(data.tags) ? data.tags : []
    els.statsTags.innerHTML = tags.length === 0
      ? '<span class="stats-empty">还没有标签。</span>'
      : tags.map(tag => `<button type="button" class="stats-chip" data-stats-tag="${escapeAttr(tag.name)}">${escapeHtml(tag.name)}<span>${tag.count}</span></button>`).join('')
  }
  if (els.statsSites) {
    const sites = Array.isArray(data.sites) ? data.sites : []
    els.statsSites.innerHTML = sites.length === 0
      ? '<span class="stats-empty">还没有来源站点。</span>'
      : sites.map(site => `<button type="button" class="stats-site" data-stats-site="${escapeAttr(site.name)}"><span class="stats-site-name">${escapeHtml(site.name)}</span><span class="stats-site-count">${site.count}</span></button>`).join('')
  }
}

function onboardingDismissed() {
  try {
    return localStorage.getItem(ONBOARDING_DISMISS_KEY) === '1'
  } catch {
    return false
  }
}

function dismissOnboarding() {
  try {
    localStorage.setItem(ONBOARDING_DISMISS_KEY, '1')
  } catch {
    // Storage is optional.
  }
  void setOnboardingOpen(false)
}

function setOnboardingOpen(open) {
  state.onboardingOpen = open
  if (els.onboardingPanel) els.onboardingPanel.hidden = !open
  if (els.onboardingToggle) els.onboardingToggle.classList.toggle('active', open)
  if (open) {
    setAnswerOpen(false)
    void setReviewOpen(false)
    void setStatsOpen(false)
    setHighlightsOpen(false)
    void setBackupPanelOpen(false)
    setShortcutsOpen(false)
  }
}

function setShortcutsOpen(open) {
  state.shortcutsOpen = open
  if (els.shortcutsPanel) els.shortcutsPanel.hidden = !open
  if (els.shortcutsToggle) els.shortcutsToggle.classList.toggle('active', open)
  if (open) {
    setAnswerOpen(false)
    void setReviewOpen(false)
    void setStatsOpen(false)
    setHighlightsOpen(false)
    void setBackupPanelOpen(false)
    void setOnboardingOpen(false)
  }
}

function maybeShowOnboarding() {
  if (onboardingDismissed() || state.items.length > 0 || !els.textPanel.hidden) return
  if (state.selected !== null || deepLinkPending || clipDeepLinkPending) return
  const params = new URLSearchParams(window.location.search)
  if (params.has('clip') || params.has('text') || params.has('open')) return
  void setOnboardingOpen(true)
}

async function loadOnboardingSample() {
  if (els.onboardingSample !== null) {
    els.onboardingSample.disabled = true
    els.onboardingSample.textContent = '加载中…'
  }
  try {
    const data = await api('/save-text', {
      method: 'POST',
      body: JSON.stringify({
        title: '欢迎使用阅读箱',
        tags: ['示例'],
        markdown: `## 欢迎使用阅读箱

写文献综述时，可以先保存参考资料，再按研究主题检索。引用一段话之前，回到原文核对上下文，避免断章取义。

试一试：在搜索框输入“文献综述”，打开“查原文 / 问答”，点“查原文”，再点击段落回到这里。需要带走笔记时，点“导出 Markdown”。

你可以选中任意一句话添加高亮，或在详情页点“听文章”让系统语音读出来。

- 顶栏“粘贴文本”可以直接保存没有网址的笔记。
- 左侧“订阅”可以把 RSS 最新条目收进来。
- 搜索支持 \`tag:\`、\`is:unread\`、\`has:highlight\` 等语法。

读完这篇后，点顶栏“今日”可以从待读里挑几篇。祝阅读愉快。`,
      }),
    })
    dismissOnboarding()
    await loadStats()
    await loadList()
    if (data.clip?.id) await select(data.clip.id)
    toast('示例已保存，试试搜索“文献综述”')
  } catch (error) {
    toast(error.message, true)
  } finally {
    if (els.onboardingSample !== null) {
      els.onboardingSample.disabled = false
      els.onboardingSample.textContent = '加载示例'
    }
  }
}

async function setReviewOpen(open) {
  state.reviewOpen = open
  if (els.reviewPanel) els.reviewPanel.hidden = !open
  if (els.reviewToggle) els.reviewToggle.classList.toggle('active', open)
  if (open) {
    setAnswerOpen(false)
    void setStatsOpen(false)
    setHighlightsOpen(false)
    void setBackupPanelOpen(false)
    void setOnboardingOpen(false)
    setShortcutsOpen(false)
    await loadReview()
  }
}

async function loadReview(options = {}) {
  if (!els.reviewList) return
  if (options.resetSeed === true) state.reviewSeed = 0
  try {
    const data = await api(`/review?limit=5&seed=${state.reviewSeed}`)
    state.reviewItems = Array.isArray(data.items) ? data.items : []
    renderReview(data)
  } catch (error) {
    toast(error.message, true)
    if (els.reviewSummary) els.reviewSummary.textContent = '加载失败'
    renderPanelRetry(els.reviewList, error.message || '加载失败，请重试', loadReview)
  }
}

function renderReview(data) {
  if (!els.reviewList) return
  const items = Array.isArray(data.items) ? data.items : []
  const total = Number(data.total) || 0
  if (els.reviewSummary) {
    els.reviewSummary.textContent = total > 0
      ? `从 ${total} 篇待读里挑了 ${items.length} 篇`
      : '没有待回顾的文章'
  }
  if (items.length === 0) {
    els.reviewList.innerHTML = '<p class="review-empty">阅读箱已经清空，或剩下的都是已读、归档和占位文章。</p>'
    return
  }
  els.reviewList.innerHTML = items.map(item => `
    <button type="button" class="review-item" data-review-id="${escapeAttr(item.id)}">
      <span class="review-main">
        <span class="review-title">${escapeHtml(item.title)}</span>
        <span class="review-meta">${escapeHtml(item.site || '未命名来源')} · ${readingMinutes(item.wordCount)} 分钟 · ${escapeHtml(statusLabel(item.status))}</span>
      </span>
      <span class="review-reason">${escapeHtml(item.reason || '')}</span>
    </button>
  `).join('')
}

function ruleFieldLabel(field) {
  return { all: '全部字段', title: '标题', url: 'URL', site: '站点', content: '正文' }[field] ?? '全部字段'
}

function renderRules() {
  if (!els.rulesList) return
  if (els.rulesSummary) {
    els.rulesSummary.textContent = state.rules.length === 0
      ? '按关键词自动给新文章加标签、改状态、置顶或加入合集。'
      : `共 ${state.rules.length} 条规则；只对新剪藏生效。`
  }
  if (state.rules.length === 0) {
    els.rulesList.innerHTML = '<div class="rules-empty">还没有规则。点“新建规则”开始。</div>'
    return
  }
  els.rulesList.innerHTML = state.rules.map(rule => {
    const actions = []
    if (rule.actions.addTags.length > 0) actions.push(`标签：${rule.actions.addTags.join('、')}`)
    if (rule.actions.status !== '') actions.push(`状态：${rule.actions.status}`)
    if (rule.actions.pin) actions.push('置顶')
    if (rule.actions.collectionId !== '') {
      const collection = state.collections.find(item => item.id === rule.actions.collectionId)
      actions.push(`合集：${collection?.name ?? rule.actions.collectionId}`)
    }
    return `<article class="rule-card" data-rule-id="${escapeAttr(rule.id)}">
      <div class="rule-card-head">
        <label class="rule-check"><input type="checkbox" data-rule-enabled ${rule.enabled ? 'checked' : ''}> ${escapeHtml(rule.name)}</label>
        <div class="rule-card-actions">
          <button type="button" class="button small ghost" data-rule-edit>编辑</button>
          <button type="button" class="button small danger" data-rule-delete>删除</button>
        </div>
      </div>
      <p>${escapeHtml(ruleFieldLabel(rule.field))} · ${rule.match === 'all' ? '全部关键词' : '任一关键词'} · ${escapeHtml(rule.keywords.join('、'))}</p>
      <p class="rule-actions-text">${escapeHtml(actions.join(' · ') || '无动作')}</p>
    </article>`
  }).join('')
}

async function loadRules() {
  if (!els.rulesList) return
  try {
    const data = await api('/rules')
    state.rules = Array.isArray(data.rules) ? data.rules : []
    renderRules()
  } catch (error) {
    toast(error.message, true)
    els.rulesList.innerHTML = '<div class="rules-empty">规则加载失败。</div>'
  }
}

function fillRuleCollections() {
  if (!els.ruleCollection) return
  const current = els.ruleCollection.value
  els.ruleCollection.innerHTML = '<option value="">不加入</option>' + state.collections.map(collection =>
    `<option value="${escapeAttr(collection.id)}">${escapeHtml(collection.name)}</option>`).join('')
  if ([...els.ruleCollection.options].some(option => option.value === current)) els.ruleCollection.value = current
}

function showRuleForm(rule = null) {
  if (!els.ruleForm) return
  fillRuleCollections()
  els.ruleForm.hidden = false
  els.ruleId.value = rule?.id ?? ''
  els.ruleName.value = rule?.name ?? ''
  els.ruleKeywords.value = rule?.keywords?.join(', ') ?? ''
  els.ruleField.value = rule?.field ?? 'all'
  els.ruleMatch.value = rule?.match ?? 'any'
  els.ruleTags.value = rule?.actions?.addTags?.join(', ') ?? ''
  els.ruleStatus.value = rule?.actions?.status ?? ''
  els.ruleCollection.value = rule?.actions?.collectionId ?? ''
  els.rulePin.checked = rule?.actions?.pin === true
  if (els.ruleFormStatus) els.ruleFormStatus.textContent = rule === null ? '新规则' : `编辑 ${rule.name}`
  els.ruleName.focus()
}

function hideRuleForm() {
  if (els.ruleForm) els.ruleForm.hidden = true
  if (els.ruleFormStatus) els.ruleFormStatus.textContent = ''
}

async function saveRuleForm(event) {
  event.preventDefault()
  if (!els.ruleForm) return
  const payload = {
    name: els.ruleName.value.trim(),
    keywords: els.ruleKeywords.value.split(/[,，\n]/).map(value => value.trim()).filter(Boolean),
    field: els.ruleField.value,
    match: els.ruleMatch.value,
    actions: {
      addTags: els.ruleTags.value.split(/[,，\n]/).map(value => value.trim()).filter(Boolean),
      status: els.ruleStatus.value,
      pin: els.rulePin.checked,
      collectionId: els.ruleCollection.value,
    },
  }
  if (payload.name === '' || payload.keywords.length === 0) {
    if (els.ruleFormStatus) els.ruleFormStatus.textContent = '名称和关键词不能为空'
    return
  }
  try {
    const id = els.ruleId.value
    if (id === '') {
      await api('/rules', { method: 'POST', body: JSON.stringify(payload) })
    } else {
      await api(`/rules/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) })
    }
    toast('规则已保存')
    hideRuleForm()
    await loadRules()
  } catch (error) {
    if (els.ruleFormStatus) els.ruleFormStatus.textContent = error.message
  }
}

async function setRulesOpen(open) {
  state.rulesOpen = open
  if (els.rulesPanel) els.rulesPanel.hidden = !open
  if (els.rulesToggle) els.rulesToggle.classList.toggle('active', open)
  if (open) {
    setHighlightsOpen(false)
    await setStatsOpen(false)
    void setReviewOpen(false)
    void setBackupPanelOpen(false)
    void setOnboardingOpen(false)
    setShortcutsOpen(false)
    hideRuleForm()
    await loadRules()
  }
}

function setAnswerOpen(open) {
  if (els.answerPanel) els.answerPanel.hidden = !open
  if (els.answerToggle) els.answerToggle.classList.toggle('active', open)
  if (open) {
    void setStatsOpen(false)
    setHighlightsOpen(false)
    void setBackupPanelOpen(false)
    void setReviewOpen(false)
    void setOnboardingOpen(false)
    setShortcutsOpen(false)
    if (!els.answerQuestion.value.trim()) els.answerQuestion.value = els.search.value.trim()
    setTimeout(() => els.answerQuestion?.focus(), 0)
  }
}

async function setStatsOpen(open) {
  state.statsOpen = open
  if (els.statsPanel) els.statsPanel.hidden = !open
  if (els.statsToggle) els.statsToggle.classList.toggle('active', open)
  if (open) {
    setAnswerOpen(false)
    setHighlightsOpen(false)
    void setBackupPanelOpen(false)
    void setReviewOpen(false)
    void setOnboardingOpen(false)
    setShortcutsOpen(false)
    await loadStats()
    renderStatsPanel()
  }
}

async function openCitation(citation) {
  // Keep quotes out of the address bar and preserve unsaved notes in this tab.
  const id = citation.clipId
  if (!id) return
  state.showTranslation = false
  await select(id, { focus: false, skipRestore: true })
  if (state.selected?.id !== id) return
  setAnswerOpen(false)
  const annotation = citation.annotationId || new URLSearchParams(citation.deepLink?.split('?')[1]).get('annotation')
  if (annotation) scrollToAnnotation(annotation)
  else if (citation.quote) flashQuote(citation.quote)
  els.detail.focus({ preventScroll: true })
}

async function askLibrary(event) {
  event.preventDefault()
  if (!els.answerQuestion || !els.answerText || !els.answerCitations) return
  const question = els.answerQuestion.value.trim()
  if (question === '') {
    els.answerQuestion.focus()
    return
  }
  const generate = event.submitter === els.answerAi
  if ((generate && !state.aiEnabled) || els.answerSubmit.disabled) return
  els.answerSubmit.disabled = true
  els.answerAi.disabled = true
  if (els.answerResult) {
    els.answerResult.hidden = true
    if (els.answerText) els.answerText.textContent = ''
    if (els.answerCitations) els.answerCitations.replaceChildren()
  }
  els.answerStatus.textContent = generate ? '检索证据并请求模型…' : '正在查找原文…'
  try {
    const data = await api(generate ? '/answer' : '/evidence', {
      method: 'POST',
      body: JSON.stringify(generate ? { question } : { query: question }),
    })
    const citations = (generate ? data.citations : data.items) ?? []
    els.answerText.textContent = generate
      ? data.answer || '（模型返回为空）'
      : citations.length ? '点击下方内容，核对原文上下文。' : '没找到相关段落，请换用正文中出现的关键词。'
    for (const [index, citation] of citations.entries()) {
      const link = document.createElement('button')
      link.type = 'button'
      link.className = 'answer-citation'
      link.addEventListener('click', () => { void openCitation(citation) })
      const title = document.createElement('strong')
      title.textContent = `[${citation.number ?? index + 1}] 《${citation.title}》${citation.kind === 'annotation' ? ' · 批注' : ''}`
      const excerpt = document.createElement('span')
      excerpt.textContent = citation.text || ''
      link.append(title, excerpt)
      els.answerCitations.append(link)
    }
    els.answerResult.hidden = false
    els.answerStatus.textContent = generate
      ? `引用 ${citations.length} 条${data.provider ? ` · ${data.provider}/${data.model}` : ''}`
      : `本机检索 · ${citations.length} 条`
  } catch (error) {
    toast(error.message, true)
    if (els.answerStatus) els.answerStatus.textContent = ''
  } finally {
    els.answerSubmit.disabled = false
    els.answerAi.disabled = !state.aiEnabled
  }
}

async function generateDigest() {
  if (!state.aiEnabled || !els.digestOutput || !els.digestGenerate) return
  if (!window.confirm('将最多 10 篇未读文章的标题、来源、摘要或正文片段发送给 DSH 默认模型，生成简报？')) return
  els.digestGenerate.disabled = true
  els.digestGenerate.textContent = '生成中…'
  try {
    const data = await api('/digest', {
      method: 'POST',
      body: JSON.stringify({ limit: 10 }),
    })
    els.digestOutput.textContent = data.markdown || '（模型返回为空）'
    els.digestOutput.hidden = false
    if (els.digestCopy) els.digestCopy.disabled = false
  } catch (error) {
    toast(error.message, true)
  } finally {
    els.digestGenerate.disabled = false
    els.digestGenerate.textContent = 'AI 阅读简报'
  }
}

async function generateWeeklyReport() {
  if (!els.weeklyReport || !els.weeklyReportOutput) return
  els.weeklyReport.disabled = true
  els.weeklyReport.textContent = '统计中…'
  try {
    const days = Number(els.weeklyReportDays?.value) || 7
    const data = await api(`/reports/weekly?days=${days}`)
    els.weeklyReportOutput.textContent = data.markdown || '（这个时间段还没有阅读记录）'
    els.weeklyReportOutput.hidden = false
    if (els.weeklyReportCopy) els.weeklyReportCopy.disabled = false
  } catch (error) {
    toast(error.message, true)
  } finally {
    els.weeklyReport.disabled = false
    els.weeklyReport.textContent = '本周报告'
  }
}

function renderLinkCheckResults(results) {
  if (!els.linkCheckResults) return
  const broken = (Array.isArray(results) ? results : []).filter(result => result?.ok !== true)
  els.linkCheckResults.replaceChildren()
  if (broken.length === 0) {
    els.linkCheckResults.hidden = true
    return
  }
  const heading = document.createElement('p')
  heading.className = 'link-check-heading'
  heading.textContent = `异常链接 ${broken.length} 个`
  els.linkCheckResults.append(heading)
  for (const result of broken) {
    const link = document.createElement('a')
    link.className = 'link-check-item'
    link.href = result.url
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    const title = document.createElement('strong')
    title.textContent = result.title || result.url
    const meta = document.createElement('span')
    meta.textContent = [result.url, result.error || `HTTP ${result.status || '异常'}`].filter(Boolean).join(' · ')
    link.append(title, meta)
    els.linkCheckResults.append(link)
  }
  els.linkCheckResults.hidden = false
}

function filterByStatsSite(site) {
  setStatsOpen(false)
  els.search.value = `site:${site}`
  state.q = els.search.value
  state.status = 'all'
  updateTabs()
  void exitTrash(false)
  loadList()
}

function wrapCodePointRange(root, start, end, annotation) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes = []
  let position = 0
  let node
  while ((node = walker.nextNode()) !== null) {
    const length = codePointLength(node.data)
    nodes.push({ node, start: position, end: position + length })
    position += length
  }

  for (const entry of nodes) {
    if (entry.end <= start || entry.start >= end) continue
    const localStart = Math.max(0, start - entry.start)
    const localEnd = Math.min(entry.end - entry.start, end - entry.start)
    if (localEnd <= localStart) continue

    let target = entry.node
    const utf16Start = codePointToUtf16(target.data, localStart)
    const utf16End = codePointToUtf16(target.data, localEnd)
    if (utf16Start > 0) target = target.splitText(utf16Start)
    if (utf16End - utf16Start < target.data.length) target.splitText(utf16End - utf16Start)
    if (target.data === '') continue

    const mark = document.createElement('mark')
    mark.className = `hl hl-${annotation.color || 'yellow'}`
    mark.dataset.annotationId = annotation.id
    if (annotation.note) mark.title = annotation.note
    target.parentNode.insertBefore(mark, target)
    mark.append(target)
  }
}

function applyHighlights(root, annotations) {
  if (!root) return
  const active = (Array.isArray(annotations) ? annotations : [])
    .filter(annotation => annotation.status !== 'stale' && annotation.startOffset >= 0 && annotation.endOffset > annotation.startOffset)
    .sort((a, b) => a.startOffset - b.startOffset)
  for (const annotation of active) {
    wrapCodePointRange(root, annotation.startOffset, annotation.endOffset, annotation)
  }
}

function focusAnnotation(annotationId) {
  const target = els.detail.querySelector(`.annotation-item[data-annotation-id="${CSS.escape(annotationId)}"]`)
  if (target === null) return
  scrollIntoViewRespectingMotion(target, { block: 'nearest' })
  target.classList.add('pulse')
  setTimeout(() => target.classList.remove('pulse'), 1200)
}

function scrollToAnnotation(annotationId) {
  const mark = els.detail.querySelector(`.article mark[data-annotation-id="${CSS.escape(annotationId)}"]`)
  if (mark === null) {
    focusAnnotation(annotationId)
    return
  }
  scrollIntoViewRespectingMotion(mark, { block: 'center' })
  mark.classList.add('pulse')
  setTimeout(() => mark.classList.remove('pulse'), 1200)
}

function openImagePreview(src) {
  if (!els.imagePreview || !els.imagePreviewImg || src === '') return
  els.imagePreviewImg.src = src
  els.imagePreview.hidden = false
}

function closeImagePreview() {
  if (!els.imagePreview) return
  els.imagePreview.hidden = true
  if (els.imagePreviewImg) els.imagePreviewImg.src = ''
}

function hideSelectionToolbar() {
  if (!els.selectionToolbar) return
  els.selectionToolbar.hidden = true
  state.selection = null
  state.selectionColor = 'yellow'
  if (els.selectionNote) els.selectionNote.value = ''
}

function captureSelection() {
  if (state.showTranslation === true) return null
  const article = els.detail.querySelector('.article')
  if (!article) return null
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null
  const range = selection.getRangeAt(0)
  if (!article.contains(range.startContainer) || !article.contains(range.endContainer)) return null

  const fullText = article.textContent
  const before = document.createRange()
  before.selectNodeContents(article)
  before.setEnd(range.startContainer, range.startOffset)
  const after = document.createRange()
  after.selectNodeContents(article)
  after.setStart(range.endContainer, range.endOffset)

  let start = codePointLength(before.toString())
  let end = codePointLength(fullText) - codePointLength(after.toString())
  if (end <= start) return null

  while (start < end && /\s/.test(codePointSlice(fullText, start, start + 1))) start += 1
  while (end > start && /\s/.test(codePointSlice(fullText, end - 1, end))) end -= 1
  const quote = codePointSlice(fullText, start, end)
  if (quote.trim() === '') return null

  return {
    quote,
    startOffset: start,
    endOffset: end,
    prefix: codePointSlice(fullText, Math.max(0, start - 32), start),
    suffix: codePointSlice(fullText, end, end + 32),
    rect: range.getBoundingClientRect(),
  }
}

function showSelectionToolbar(selection) {
  if (!els.selectionToolbar) return
  state.selection = selection
  state.selectionColor = 'yellow'
  els.selectionQuote.textContent = `“${selection.quote.slice(0, 140)}${selection.quote.length > 140 ? '…' : ''}”`
  els.selectionNote.value = ''
  for (const dot of els.selectionToolbar.querySelectorAll('[data-color]')) {
    dot.classList.toggle('active', dot.dataset.color === 'yellow')
  }
  els.selectionToolbar.hidden = false
  const width = els.selectionToolbar.offsetWidth
  const height = els.selectionToolbar.offsetHeight
  const rect = selection.rect
  const left = Math.min(
    Math.max(8, rect.left + rect.width / 2 - width / 2),
    window.innerWidth - width - 8,
  )
  const top = rect.bottom + height + 12 > window.innerHeight
    ? Math.max(8, rect.top - height - 8)
    : rect.bottom + 8
  els.selectionToolbar.style.left = `${left}px`
  els.selectionToolbar.style.top = `${top}px`
}

function updateSelectionToolbar() {
  const selection = captureSelection()
  if (selection === null) {
    hideSelectionToolbar()
    return
  }
  showSelectionToolbar(selection)
}

async function saveSelectionAnnotation() {
  const item = state.selected
  const selection = state.selection
  if (item === null || selection === null) return
  const button = els.selectionToolbar?.querySelector('[data-action="save-highlight"]')
  if (button) button.disabled = true
  try {
    await api(`/items/${encodeURIComponent(item.id)}/annotations`, {
      method: 'POST',
      body: JSON.stringify({
        quote: selection.quote,
        startOffset: selection.startOffset,
        endOffset: selection.endOffset,
        prefix: selection.prefix,
        suffix: selection.suffix,
        color: state.selectionColor,
        note: els.selectionNote?.value ?? '',
      }),
    })
    window.getSelection()?.removeAllRanges()
    hideSelectionToolbar()
    toast('已添加批注')
    await select(item.id)
    await loadList()
  } catch (error) {
    toast(error.message, true)
  } finally {
    if (button) button.disabled = false
  }
}

function selectionCitation(item, selection) {
  const quote = String(selection?.quote ?? '').trim()
  if (quote === '') return ''
  const source = item.site ? `《${item.title}》 · ${item.site}` : `《${item.title}》`
  const deepLink = new URL(
    `/dsh-reading-inbox/?open=${encodeURIComponent(item.id)}&quote=${encodeURIComponent(quote)}`,
    window.location.href,
  ).href
  const note = String(els.selectionNote?.value ?? '').trim()
  const lines = [
    `> ${quote.replace(/\r?\n/g, '\n> ')}`,
    '>',
    `> — ${source}`,
  ]
  if (note !== '') lines.push(`> 批注：${note.replace(/\r?\n/g, ' ')}`)
  lines.push(`> 原文：${item.url || '（无原文链接）'}`)
  lines.push(`> 阅读箱：${deepLink}`)
  return lines.join('\n')
}

async function copySelectionCitation() {
  const item = state.selected
  const selection = state.selection
  if (item === null || selection === null) return
  const citation = selectionCitation(item, selection)
  if (citation === '') return
  try {
    await navigator.clipboard.writeText(citation)
    toast('已复制引用')
  } catch {
    toast('复制失败，请检查剪贴板权限', true)
  }
}

const imageUrls = new Set()

async function loadLocalImage(image, path) {
  try {
    const response = await inboxFetch(path)
    if (!response.ok) throw new Error('图片不可用')
    const blob = await response.blob()
    if (!image.isConnected) return
    const type = blob.type.split(';')[0]
    if (type === 'image/svg+xml') {
      // SVG must not become a navigable, same-origin Blob document.
      const reader = new FileReader()
      reader.onload = () => { if (image.isConnected) image.src = reader.result }
      reader.readAsDataURL(blob)
      return
    }
    if (!/^image\/(png|jpeg|gif|webp|avif|bmp|x-icon|vnd\.microsoft\.icon|tiff)$/.test(type)) {
      throw new Error('不支持的图片格式')
    }
    const url = URL.createObjectURL(blob)
    imageUrls.add(url)
    image.src = url
  } catch {
    image.replaceWith(image.alt || '（本地图片不可用）')
  }
}

function renderArticleBody(id, html) {
  // Keep image sources inert until validated. The standalone reader should
  // never contact a remote image host merely because a saved clip was opened.
  const template = document.createElement('template')
  template.innerHTML = html
  for (const image of template.content.querySelectorAll('img')) {
    const source = image.getAttribute('src') ?? ''
    if (!/^assets\/[a-f0-9]{64}\.[a-z0-9]+$/.test(source)) {
      if (localSession) image.replaceWith(image.alt || '（未下载图片）')
      continue
    }
    const path = `./asset/${encodeURIComponent(id)}/${source.slice('assets/'.length)}`
    if (localSession) {
      image.removeAttribute('src')
      void loadLocalImage(image, path)
    } else {
      image.src = path
    }
  }
  els.detail.querySelector('.article').append(template.content)
}

function dashboardGreeting() {
  const hour = new Date().getHours()
  if (hour < 6) return '夜深了，读一点再睡'
  if (hour < 12) return '早上好，今天读点什么'
  if (hour < 18) return '下午好，继续读一点'
  return '晚上好，收个尾'
}

function dashboardContinueItem() {
  const items = Array.isArray(state.items) ? state.items : []
  return items.find(item => item.status === 'reading' && (Number(item.progress?.percent) || 0) > 0)
    ?? items.find(item => item.status === 'reading')
    ?? items.find(item => item.status === 'unread')
    ?? items[0]
    ?? null
}

function dashboardHtml() {
  const stats = state.stats ?? {}
  const goal = Math.max(1, Number(stats.dailyGoal) || 3)
  const readToday = Math.max(0, Number(stats.readToday) || 0)
  const goalPercent = Math.min(100, Math.round(readToday / goal * 100))
  const item = dashboardContinueItem()
  const percent = item === null ? 0 : Math.max(0, Math.min(100, Math.round(Number(item.progress?.percent) || 0)))
  const continueBlock = item === null
    ? `<div class="dashboard-empty">
        <span>还没有收藏。粘贴一个网页链接，或导入浏览器书签。</span>
        <div>
          <button type="button" class="dashboard-action primary" data-dashboard-action="text">＋ 粘贴文本</button>
          <button type="button" class="dashboard-action" data-dashboard-action="import">导入书签或备份</button>
        </div>
      </div>`
    : `<button type="button" class="continue-card" data-dashboard-action="continue" data-dashboard-id="${escapeAttr(item.id)}">
        <span class="continue-mark" aria-hidden="true">${percent > 0 ? `${percent}%` : '读'}</span>
        <span class="continue-body">
          <span class="continue-site">${escapeHtml(item.site || item.url || '阅读箱')}</span>
          <strong>${escapeHtml(item.title || '未命名文章')}</strong>
          <span class="continue-meta">${statusLabel(item.status)} · ${fmtWords(item.wordCount)} · 约 ${readingMinutes(item.wordCount)} 分钟</span>
          <span class="continue-progress" aria-hidden="true"><span style="width:${percent}%"></span></span>
        </span>
        <span class="continue-arrow" aria-hidden="true">→</span>
      </button>`
  return `<div class="dashboard">
    <section class="dashboard-hero">
      <div class="dashboard-kicker">阅读箱 · ${escapeHtml(dashboardGreeting())}</div>
      <h2>今天，读一点真正想留下的。</h2>
      <p>把网页、文本或灵感存进来，需要时用一句话找回它。</p>
      <div class="dashboard-goal-row">
        <div class="goal-ring" style="--goal-progress:${goalPercent}%">
          <span><strong>${readToday}</strong><small>/${goal}</small></span>
        </div>
        <div class="goal-copy">
          <strong>今日阅读目标</strong>
          <span>连续 ${Number(stats.readStreak) || 0} 天 · 已读 ${Number(stats.read) || 0} 篇</span>
        </div>
      </div>
      <div class="dashboard-actions">
        <button type="button" class="dashboard-action primary" data-dashboard-action="text">＋ 粘贴文本</button>
        <button type="button" class="dashboard-action" data-dashboard-action="answer">查原文 / 问答</button>
        <button type="button" class="dashboard-action" data-dashboard-action="import">导入书签或备份</button>
      </div>
    </section>
    <div class="dashboard-stat-grid">
      <div class="dashboard-stat"><strong>${Number(stats.all) || 0}</strong><span>收藏</span></div>
      <div class="dashboard-stat"><strong>${Number(stats.unread) || 0}</strong><span>未读</span></div>
      <div class="dashboard-stat"><strong>${Number(stats.reading) || 0}</strong><span>在读</span></div>
      <div class="dashboard-stat"><strong>${Number(stats.annotations) || 0}</strong><span>批注</span></div>
    </div>
    <section class="dashboard-section">
      <div class="dashboard-section-head">
        <h3>${item === null ? '从第一篇开始' : '继续阅读'}</h3>
        <span>${item === null ? '把想留的东西放进来' : '接着上次的位置'}</span>
      </div>
      ${continueBlock}
    </section>
  </div>`
}

function updateReadingProgress() {
  const fill = els.detail.querySelector('#reading-progress > span')
  if (fill === null) return
  const max = Math.max(0, els.detail.scrollHeight - els.detail.clientHeight)
  const percent = max === 0 ? 0 : Math.min(100, Math.max(0, els.detail.scrollTop / max * 100))
  fill.style.width = `${percent}%`
}

function renderDetail(options = {}) {
  for (const url of imageUrls) URL.revokeObjectURL(url)
  imageUrls.clear()
  // Re-rendering the same article (mark read/pin/archive, tag or collection
  // changes, saving a highlight) must not cancel playback. The utterance lives
  // outside the replaced DOM, so only the bar and the sentence highlight need
  // to be reattached afterwards.
  const preserveTts = options.preserveTts === true
    && tts.clipId !== ''
    && (tts.playing || tts.paused)
  if (preserveTts) clearTtsHighlight()
  else stopTts(true)
  hideSelectionToolbar()
  const item = state.selected
  if (item === null) {
    if (preserveTts) stopTts(true)
    els.detail.innerHTML = dashboardHtml()
    return
  }

  const itemIndex = state.items.findIndex(row => row.id === item.id)
  const hasProgress = (Number(item.progress?.percent) || 0) > 0 || (Number(item.progress?.offset) || 0) > 0
  const tagSources = item.tagSources ?? {}
  const tags = item.tags
    .map(tag => tagButton(tag, tagSources[tag] ?? (item.aiTags?.includes(tag) ? 'ai' : '')))
    .join('')
  const author = item.author ? `<span>${escapeHtml(item.author)}</span><span>·</span>` : ''
  const published = item.published ? `<span>${escapeHtml(item.published.slice(0, 10))}</span><span>·</span>` : ''
  const truncated = item.truncated ? '<p class="article-note">原文较长，保存时已截断。</p>' : ''
  const sourceLink = item.url ? `<a href="${escapeAttr(item.url)}" target="_blank" rel="noopener noreferrer">打开原文</a>` : ''
  const originalHistory = Array.isArray(item.originalHistory) ? item.originalHistory : []
  const originalHistoryBlock = originalHistory.length <= 1
    ? ''
    : `<div class="original-history"><span>原文版本：</span>${originalHistory.map(version => {
        const label = version.kind === 'current' ? '当前' : (String(version.fetchedAt ?? '').slice(0, 10) || '历史')
        const href = `./api/items/${encodeURIComponent(item.id)}/original${version.version ? `?version=${encodeURIComponent(version.version)}` : ''}`
        return `<a href="${href}" download="${escapeAttr(item.id)}-${version.kind}.html">${escapeHtml(label)}</a>`
      }).join('')}</div>`
  const annotations = Array.isArray(item.annotations) ? item.annotations : []
  const annotationMeta = annotations.length > 0
    ? `<span>·</span><span>${annotations.length} 批注</span>`
    : ''
  const summary = typeof item.summary === 'string' ? item.summary.trim() : ''
  const summaryBlock = summary === ''
    ? ''
    : `<section class="ai-summary"><div class="ai-summary-head"><span class="ai-badge">AI</span><span>摘要</span></div><p>${escapeHtml(summary)}</p></section>`
  const enrichButton = state.aiEnabled
    ? `<button type="button" class="button" data-action="enrich">${summary === '' ? 'AI 摘要' : '重新摘要'}</button>`
    : ''
  const translation = typeof item.translation === 'string' ? item.translation.trim() : ''
  const translationHtml = typeof item.translationHtml === 'string' ? item.translationHtml : ''
  const showingTranslation = state.showTranslation === true && translationHtml !== ''
  const translationButton = state.aiEnabled
    ? `<button type="button" class="button" data-action="translate">${translation === '' ? 'AI 翻译' : (showingTranslation ? '查看原文' : '查看译文')}</button>`
    : ''
  const translationNote = showingTranslation
    ? `<p class="article-note translation-note">AI 译文${item.translationMeta?.provider ? ` · ${escapeHtml(item.translationMeta.provider)}` : ''}${item.translationMeta?.model ? ` / ${escapeHtml(item.translationMeta.model)}` : ''}</p>`
    : ''
  const fetching = item.fetching === true
  const fetchError = typeof item.fetchError === 'string' ? item.fetchError.trim() : ''
  const bodyMissing = item.bodyMissing === true
  const bookmarkNote = item.bookmark
    ? (fetching
        ? '<p class="article-note bookmark-note" role="status" aria-live="polite">正在后台抓取正文…</p>'
        : (fetchError !== ''
            ? `<p class="article-note bookmark-note" role="alert">正文抓取失败：${escapeHtml(fetchError)}</p>`
            : '<p class="article-note bookmark-note">这是占位条目，正文尚未抓取。稍等片刻，或点“抓取正文”重试。</p>'))
    : ''
  const bodyMissingNote = bodyMissing
    ? '<p class="article-note body-missing-note" role="alert">正文文件缺失，可能被同步工具或手动清理删除。可点“重新抓取正文”（有原文链接时）或删除这篇文章。</p>'
    : ''
  const fetchButton = (item.bookmark || bodyMissing) && item.url
    ? `<button type="button" class="button primary" data-action="fetch"${fetching ? ' aria-busy="true"' : ''}>${fetching ? '抓取中…' : (bodyMissing ? '重新抓取正文' : (fetchError !== '' ? '重试抓取' : '抓取正文'))}</button>`
    : ''
  const copyButton = typeof item.url === 'string' && item.url !== ''
    ? '<button type="button" class="button" data-action="copy">复制链接</button>'
    : ''
  const editContentButton = item.manual === true
    ? '<button type="button" class="button" data-action="edit-content">编辑正文</button>'
    : ''
  const contentEditor = item.manual === true
    ? `<div class="article-content-editor" id="content-editor" hidden>
        <label for="content-body">编辑正文（支持 Markdown）</label>
        <textarea id="content-body" rows="12" spellcheck="false"></textarea>
        <div class="article-note-actions">
          <button type="button" class="button small" data-action="save-content">保存正文</button>
          <button type="button" class="button small ghost" data-action="cancel-content">取消</button>
          <span id="content-status" class="note-status"></span>
        </div>
      </div>`
    : ''
  const itemCollectionIds = Array.isArray(item.collectionIds) ? item.collectionIds : []
  const itemCollections = state.collections.filter(collection => itemCollectionIds.includes(collection.id))
  const availableCollections = state.collections.filter(collection => !itemCollectionIds.includes(collection.id))
  const collectionChips = itemCollections.map(collection => `
    <span class="collection-chip">${escapeHtml(collection.name)}<button type="button" class="collection-remove" data-remove-from-collection="${escapeAttr(collection.id)}" title="移出合集">×</button></span>
  `).join('')
  const collectionPicker = availableCollections.length > 0
    ? `<select id="collection-select" aria-label="选择要加入的合集">${availableCollections.map(collection => `<option value="${escapeAttr(collection.id)}">${escapeHtml(collection.name)}</option>`).join('')}</select>
       <button type="button" class="button small" data-action="add-to-collection">加入</button>`
    : ''
  const ttsButton = ttsSupported()
    ? '<button type="button" class="button small" data-action="listen" aria-keyshortcuts="t">听文章</button>'
    : ''
  const ttsBar = ttsSupported()
    ? `<div class="tts-bar" id="tts-bar" hidden aria-label="语音朗读">
        <button type="button" class="button small" data-action="tts-toggle">播放</button>
        <button type="button" class="button small" data-action="tts-prev" aria-label="上一句">上一句</button>
        <button type="button" class="button small" data-action="tts-next" aria-label="下一句">下一句</button>
        <label class="tts-field">语速
          <select id="tts-rate" aria-label="朗读语速">
            <option value="0.8">0.8×</option>
            <option value="1">1×</option>
            <option value="1.2">1.2×</option>
            <option value="1.5">1.5×</option>
            <option value="2">2×</option>
          </select>
        </label>
        <label class="tts-field">音色<select id="tts-voice" aria-label="朗读音色"></select></label>
        <span id="tts-status" class="tts-status" aria-live="polite"></span>
        <button type="button" class="button small" data-action="tts-close">停止</button>
      </div>`
    : ''

  els.detail.innerHTML = `
    <div class="reading-progress" id="reading-progress" aria-hidden="true"><span></span></div>
    <div class="detail-head">
      <div class="detail-meta">
        <span>${escapeHtml(item.site || '未命名来源')}</span><span>·</span>
        <span>${fmtDate(item.clippedAt)}</span><span>·</span>
        <span>${fmtWords(item.wordCount)}</span><span>·</span>
        <span>约 ${readingMinutes(item.wordCount)} 分钟</span><span>·</span>
        <span>${statusLabel(item.status)}</span>${annotationMeta}
      </div>
      <h2>${escapeHtml(item.title)}</h2>
      <div class="detail-sub">
        ${author}${published}${sourceLink}
      </div>
      ${originalHistoryBlock}
      <div class="actions">
        <button type="button" class="button ghost mobile-back" data-action="back">返回</button>
        <button type="button" class="button ghost" data-action="prev-item"${itemIndex <= 0 ? ' disabled' : ''}>上一篇</button>
        <button type="button" class="button ghost" data-action="next-item"${itemIndex < 0 || itemIndex >= state.items.length - 1 ? ' disabled' : ''}>下一篇</button>
        ${fetchButton}
        <button type="button" class="button" data-action="status" aria-keyshortcuts="m">${item.status === 'read' ? '标记未读' : '标记已读'}</button>
        ${hasProgress ? '<button type="button" class="button" data-action="reset-progress">重置进度</button>' : ''}
        <button type="button" class="button" data-action="archive" aria-keyshortcuts="a">${item.status === 'archived' ? '移出归档' : '归档'}</button>
        <button type="button" class="button" data-action="pin" aria-keyshortcuts="p">${item.pinned ? '取消置顶' : '置顶'}</button>
        ${copyButton}
        <button type="button" class="button" data-action="copy-markdown">复制 Markdown</button>
        ${editContentButton}
        ${enrichButton}
        ${translationButton}
        <a class="button" href="./api/items/${encodeURIComponent(item.id)}/export" download="${escapeAttr(item.id)}.md">导出 Markdown</a>
        <a class="button" href="./api/items/${encodeURIComponent(item.id)}/epub" download="${escapeAttr(item.id)}.epub">导出 EPUB</a>
        <a class="button" href="./api/items/${encodeURIComponent(item.id)}/original" download="${escapeAttr(item.id)}.html">原始 HTML</a>
        <button type="button" class="button" data-action="print">打印</button>
        <button type="button" class="button danger" data-action="delete">删除</button>
      </div>
      ${contentEditor}
      <div class="article-note-editor">
        <label for="article-note">我的笔记</label>
        <textarea id="article-note" rows="3" maxlength="20000" placeholder="给这篇文章写点笔记，保存后会进入全文检索…">${escapeHtml(item.note || '')}</textarea>
        <div class="article-note-actions">
          <button type="button" class="button small" data-action="save-note">保存笔记</button>
          <span id="note-status" class="note-status"></span>
        </div>
      </div>
      <div class="reader-controls" aria-label="阅读设置">
        <span>阅读设置</span>
        ${ttsButton}
        <button type="button" class="button small" data-action="font-decrease" aria-label="缩小字号">A−</button>
        <button type="button" class="button small" data-action="font-reset" aria-label="重置字号">A</button>
        <button type="button" class="button small" data-action="font-increase" aria-label="放大字号">A+</button>
        <button type="button" class="button small" data-action="line-height">行距</button>
        <label class="reader-field">字体
          <select id="reader-font-family" aria-label="正文字体">
            <option value="system">系统</option>
            <option value="serif">宋体</option>
            <option value="sans">黑体</option>
            <option value="kai">楷体</option>
          </select>
        </label>
        <label class="reader-field">页宽
          <select id="reader-width" aria-label="阅读页宽">
            <option value="narrow">窄</option>
            <option value="normal">标准</option>
            <option value="wide">宽</option>
          </select>
        </label>
        <label class="reader-field">段距
          <select id="reader-spacing" aria-label="段落间距">
            <option value="compact">紧凑</option>
            <option value="normal">标准</option>
            <option value="relaxed">宽松</option>
          </select>
        </label>
        <label class="reader-field"><input id="reader-indent" type="checkbox"> 首行缩进</label>
        <select id="reader-theme" class="reader-theme" aria-label="阅读主题">
          <option value="auto">跟随系统</option>
          <option value="light">浅色</option>
          <option value="sepia">护眼</option>
          <option value="dark">深色</option>
        </select>
        <input id="article-find" type="search" placeholder="文内查找…" aria-label="文内查找">
        <span id="article-find-count" class="find-count"></span>
      </div>
      ${ttsBar}
      <div class="detail-tags">
        ${tags}
        <input id="tag-edit" type="text" placeholder="编辑标签…" value="${escapeAttr(item.tags.join(', '))}" aria-label="编辑标签" list="tag-suggestions">
        <button type="button" class="button" data-action="save-tags">保存标签</button>
      </div>
      <div class="detail-collections">
        <span class="detail-collections-label">合集：</span>
        ${collectionChips || '<span class="detail-collections-empty">尚未加入</span>'}
        ${collectionPicker}
      </div>
    </div>
    ${bookmarkNote}
    ${bodyMissingNote}
    ${summaryBlock}
    ${translationNote}
    <article class="article"></article>
    ${renderAnnotationSection(annotations)}
    <section id="related-section" class="related-section" hidden></section>
  `

  renderArticleBody(item.id, (showingTranslation ? translationHtml : item.html) + truncated)

  if (!showingTranslation) applyHighlights(els.detail.querySelector('.article'), annotations)
  renderArticleToc()
  applyReaderSettings()
  const findInput = els.detail.querySelector('#article-find')
  if (findInput !== null) findInput.addEventListener('input', () => applyArticleFind(findInput.value))
  const ttsRate = els.detail.querySelector('#tts-rate')
  if (ttsRate !== null) {
    ttsRate.addEventListener('change', () => {
      tts.rate = Math.max(0.5, Math.min(2, Number(ttsRate.value) || 1))
      saveReaderSetting('dsh-tts-rate', tts.rate)
      restartTtsForSettings()
    })
  }
  const ttsVoice = els.detail.querySelector('#tts-voice')
  if (ttsVoice !== null) {
    ttsVoice.addEventListener('change', () => {
      tts.voiceURI = ttsVoice.value
      saveReaderSetting('dsh-tts-voice', tts.voiceURI)
      restartTtsForSettings()
    })
  }
  const fontFamily = els.detail.querySelector('#reader-font-family')
  if (fontFamily !== null) {
    fontFamily.addEventListener('change', () => {
      state.readerFontFamily = fontFamily.value
      saveReaderSetting('dsh-reader-font-family', state.readerFontFamily)
      applyReaderSettings()
    })
  }
  const readerWidth = els.detail.querySelector('#reader-width')
  if (readerWidth !== null) {
    readerWidth.addEventListener('change', () => {
      state.readerWidth = readerWidth.value
      saveReaderSetting('dsh-reader-width', state.readerWidth)
      applyReaderSettings()
    })
  }
  const readerSpacing = els.detail.querySelector('#reader-spacing')
  if (readerSpacing !== null) {
    readerSpacing.addEventListener('change', () => {
      state.readerSpacing = readerSpacing.value
      saveReaderSetting('dsh-reader-spacing', state.readerSpacing)
      applyReaderSettings()
    })
  }
  const readerIndent = els.detail.querySelector('#reader-indent')
  if (readerIndent !== null) {
    readerIndent.addEventListener('change', () => {
      state.readerIndent = readerIndent.checked
      saveReaderSetting('dsh-reader-indent', state.readerIndent ? '1' : '0')
      applyReaderSettings()
    })
  }
  requestAnimationFrame(updateReadingProgress)
  if (preserveTts) restoreTtsAfterRender()
}

/**
 * Reattach the TTS bar and sentence highlight after the detail DOM was rebuilt
 * for the same article. The active utterance is intentionally left running;
 * segments are recollected from the new DOM and re-anchored by text.
 */
function restoreTtsAfterRender() {
  if (tts.clipId === '' || (!tts.playing && !tts.paused)) {
    stopTts(true)
    return
  }
  const article = els.detail.querySelector('.article')
  if (article === null) {
    stopTts(true)
    return
  }
  const segments = collectTtsSegments(article)
  if (segments.length === 0) {
    stopTts(true)
    return
  }
  const previousText = tts.segments[tts.index]?.text ?? ''
  let index = Math.min(tts.index, segments.length - 1)
  if (previousText !== '') {
    const from = Math.max(0, index - 10)
    const found = segments.findIndex((segment, i) => i >= from && segment.text === previousText)
    if (found >= 0) index = found
  }
  tts.segments = segments
  tts.index = index
  showTtsBar(true)
  refreshTtsVoices()
  renderTtsControls()
  highlightTtsBlock(segments[index]?.block)
}

function clearArticleFind() {
  for (const mark of Array.from(els.detail.querySelectorAll('mark.find-match'))) {
    const parent = mark.parentNode
    while (mark.firstChild !== null) parent.insertBefore(mark.firstChild, mark)
    mark.remove()
  }
}

function applyArticleFind(value) {
  clearArticleFind()
  const article = els.detail.querySelector('.article')
  const counter = els.detail.querySelector('#article-find-count')
  if (article === null || counter === null) return
  const needle = String(value ?? '').trim()
  if (needle === '') {
    counter.textContent = ''
    return
  }
  const needleLower = needle.toLowerCase()
  const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT)
  const nodes = []
  let node
  while ((node = walker.nextNode()) !== null) nodes.push(node)
  let total = 0
  for (const textNode of nodes.reverse()) {
    const text = textNode.data
    const haystack = text.toLowerCase()
    const ranges = []
    let offset = 0
    while (offset < haystack.length) {
      const found = haystack.indexOf(needleLower, offset)
      if (found === -1) break
      ranges.push([found, found + needle.length])
      offset = found + needle.length
    }
    for (const [start, end] of ranges.reverse()) {
      let target = textNode
      if (end < target.data.length) target.splitText(end)
      if (start > 0) target = target.splitText(start)
      const mark = document.createElement('mark')
      mark.className = 'find-match'
      target.parentNode.insertBefore(mark, target)
      mark.append(target)
      total += 1
    }
  }
  counter.textContent = total > 0 ? `${total} 处` : '无结果'
  scrollIntoViewRespectingMotion(article.querySelector('mark.find-match'), { block: 'center' })
}

function renderArticleToc() {
  const article = els.detail.querySelector('.article')
  if (article === null) return
  const headings = Array.from(article.querySelectorAll('h1, h2, h3'))
  if (headings.length < 2) return
  const nav = document.createElement('nav')
  nav.className = 'article-toc'
  nav.setAttribute('aria-label', '文章目录')
  const title = document.createElement('div')
  title.className = 'article-toc-title'
  title.textContent = '目录'
  const list = document.createElement('div')
  list.className = 'article-toc-list'
  headings.forEach((heading, index) => {
    const id = `article-section-${index}`
    heading.id = id
    const button = document.createElement('button')
    button.type = 'button'
    button.className = `toc-link toc-level-${heading.tagName.slice(1)}`
    button.dataset.tocTarget = id
    button.textContent = (heading.textContent ?? '').trim().slice(0, 80)
    list.append(button)
  })
  nav.append(title, list)
  article.before(nav)
}

function applyReaderTheme() {
  const theme = state.readerTheme === 'auto' ? '' : state.readerTheme
  if (theme === '') document.documentElement.removeAttribute('data-theme')
  else document.documentElement.dataset.theme = theme
  const button = document.querySelector('#theme-toggle')
  if (button !== null) {
    const label = READER_THEME_LABELS[state.readerTheme] ?? READER_THEME_LABELS.auto
    button.textContent = READER_THEME_ICONS[state.readerTheme] ?? READER_THEME_ICONS.auto
    button.title = `阅读主题：${label}（点击切换）`
    button.setAttribute('aria-label', `阅读主题：${label}，点击切换`)
  }
}

function cycleReaderTheme() {
  const index = READER_THEMES.indexOf(state.readerTheme)
  state.readerTheme = READER_THEMES[(index + 1) % READER_THEMES.length]
  saveReaderSetting('dsh-reader-theme', state.readerTheme)
  applyReaderTheme()
}

function applyReaderSettings() {
  const article = els.detail.querySelector('.article')
  if (article === null) return
  article.style.fontSize = `${state.readerFont}px`
  article.style.lineHeight = String(state.readerLine)
  article.style.fontFamily = READER_FONT_STACKS[state.readerFontFamily] ?? ''
  article.style.maxWidth = `${READER_WIDTHS[state.readerWidth] ?? 780}px`
  article.style.setProperty('--reader-paragraph-gap', READER_PARAGRAPH_GAPS[state.readerSpacing] ?? '1em')
  article.classList.toggle('article-indent', state.readerIndent === true)
  const themeSelect = els.detail.querySelector('#reader-theme')
  if (themeSelect !== null) themeSelect.value = state.readerTheme
  const fontSelect = els.detail.querySelector('#reader-font-family')
  if (fontSelect !== null) fontSelect.value = state.readerFontFamily
  const widthSelect = els.detail.querySelector('#reader-width')
  if (widthSelect !== null) widthSelect.value = state.readerWidth
  const spacingSelect = els.detail.querySelector('#reader-spacing')
  if (spacingSelect !== null) spacingSelect.value = state.readerSpacing
  const indentInput = els.detail.querySelector('#reader-indent')
  if (indentInput !== null) indentInput.checked = state.readerIndent === true
}

function saveReaderSetting(key, value) {
  try {
    localStorage.setItem(key, String(value))
  } catch {
    // Private browsing may reject storage; the setting still applies this session.
  }
}

function ttsSupported() {
  return typeof window.speechSynthesis !== 'undefined'
    && typeof window.SpeechSynthesisUtterance === 'function'
}

function ttsPositionKey(clipId) {
  return `dsh-tts-pos:${clipId}`
}

function readTtsPosition(clipId) {
  try {
    const raw = localStorage.getItem(ttsPositionKey(clipId))
    if (raw === null) return null
    const parsed = JSON.parse(raw)
    if (parsed === null || typeof parsed !== 'object') return null
    return {
      index: Number.isInteger(parsed.index) ? Math.max(0, parsed.index) : 0,
      text: typeof parsed.text === 'string' ? parsed.text : '',
    }
  } catch {
    return null
  }
}

function saveTtsPosition() {
  if (tts.clipId === '' || tts.segments.length === 0) return
  const segment = tts.segments[tts.index]
  try {
    localStorage.setItem(ttsPositionKey(tts.clipId), JSON.stringify({
      index: tts.index,
      text: segment?.text.slice(0, 60) ?? '',
    }))
  } catch {
    // Storage is optional; listening still works this session.
  }
}

function clearTtsPosition() {
  if (tts.clipId === '') return
  try {
    localStorage.removeItem(ttsPositionKey(tts.clipId))
  } catch {
    // Ignore storage failures.
  }
}

function collectTtsSegments(article) {
  const blocks = [...article.querySelectorAll(TTS_BLOCK_SELECTOR)]
    .filter(block => block.querySelector(TTS_BLOCK_SELECTOR) === null)
  const segments = []
  for (const block of blocks) {
    for (const text of chunkSpeechText(block.textContent ?? '')) {
      segments.push({ text, block })
    }
  }
  if (segments.length === 0) {
    for (const text of chunkSpeechText(article.textContent ?? '')) {
      segments.push({ text, block: article })
    }
  }
  return segments
}

function ttsVoiceList() {
  try {
    const all = window.speechSynthesis.getVoices()
    const chinese = all.filter(voice => /^zh(-|_|$)/i.test(voice.lang))
    return chinese.length > 0 ? chinese : all
  } catch {
    return []
  }
}

function currentTtsVoice() {
  const voices = tts.voices
  if (tts.voiceURI !== '') {
    const chosen = voices.find(voice => voice.voiceURI === tts.voiceURI)
    if (chosen !== undefined) return chosen
  }
  return voices.find(voice => /^zh/i.test(voice.lang)) ?? voices[0] ?? null
}

function refreshTtsVoices() {
  tts.voices = ttsVoiceList()
  const select = els.detail.querySelector('#tts-voice')
  if (select === null) return
  select.innerHTML = tts.voices.length === 0
    ? '<option value="">系统默认</option>'
    : tts.voices.map(voice => `<option value="${escapeAttr(voice.voiceURI)}">${escapeHtml(voice.name)} · ${escapeHtml(voice.lang)}</option>`).join('')
  const chosen = currentTtsVoice()
  if (chosen !== null) select.value = chosen.voiceURI
}

function renderTtsControls() {
  const toggle = els.detail.querySelector('[data-action="tts-toggle"]')
  if (toggle !== null) toggle.textContent = tts.paused ? '继续' : (tts.playing ? '暂停' : '播放')
  const status = els.detail.querySelector('#tts-status')
  if (status !== null) {
    status.textContent = tts.finished
      ? '已读完'
      : (tts.segments.length === 0 ? '' : `第 ${Math.min(tts.index + 1, tts.segments.length)} / ${tts.segments.length} 句`)
  }
  const previous = els.detail.querySelector('[data-action="tts-prev"]')
  const next = els.detail.querySelector('[data-action="tts-next"]')
  if (previous !== null) previous.disabled = tts.index <= 0
  if (next !== null) next.disabled = tts.segments.length === 0 || tts.index >= tts.segments.length - 1
  const rate = els.detail.querySelector('#tts-rate')
  if (rate !== null) rate.value = String(tts.rate)
  const voice = els.detail.querySelector('#tts-voice')
  if (voice !== null) {
    const chosen = currentTtsVoice()
    if (chosen !== null) voice.value = chosen.voiceURI
  }
}

function showTtsBar(show) {
  const bar = els.detail.querySelector('#tts-bar')
  if (bar !== null) bar.hidden = !show
}

function clearTtsHighlight() {
  if (tts.block === null) return
  tts.block.classList.remove('tts-active')
  tts.block = null
}

function highlightTtsBlock(block) {
  clearTtsHighlight()
  if (block === undefined || block === null) return
  tts.block = block
  block.classList.add('tts-active')
  const detailRect = els.detail.getBoundingClientRect()
  const blockRect = block.getBoundingClientRect()
  if (blockRect.top < detailRect.top + 80 || blockRect.bottom > detailRect.bottom - 40) {
    scrollIntoViewRespectingMotion(block, { block: 'center' })
  }
}

function speakTtsSegment() {
  if (!tts.playing || tts.segments.length === 0) return
  const segment = tts.segments[tts.index]
  if (segment === undefined) {
    finishTts()
    return
  }
  tts.finished = false
  highlightTtsBlock(segment.block)
  saveTtsPosition()
  renderTtsControls()
  const utterance = new SpeechSynthesisUtterance(segment.text)
  const voice = currentTtsVoice()
  utterance.lang = 'zh-CN'
  if (voice !== null) {
    try {
      utterance.voice = voice
      utterance.lang = voice.lang
    } catch {
      // Some browsers expose voice objects that cannot be assigned; the
      // utterance still speaks with the default voice and explicit language.
    }
  }
  utterance.rate = Math.max(0.5, Math.min(2, Number(tts.rate) || 1))
  const generation = tts.generation
  utterance.onend = () => {
    if (generation !== tts.generation || !tts.playing || tts.paused) return
    if (tts.index >= tts.segments.length - 1) {
      finishTts()
      return
    }
    tts.index += 1
    speakTtsSegment()
  }
  utterance.onerror = event => {
    if (generation !== tts.generation || !tts.playing) return
    if (event.error === 'interrupted' || event.error === 'canceled') return
    toast(`朗读失败：${event.error ?? '未知错误'}`, true)
    stopTts(false)
  }
  tts.utterance = utterance
  window.speechSynthesis.speak(utterance)
}

function startTts(item) {
  if (!ttsSupported()) {
    toast('当前浏览器不支持语音朗读', true)
    return
  }
  const article = els.detail.querySelector('.article')
  if (article === null) return
  const segments = collectTtsSegments(article)
  if (segments.length === 0) {
    toast('这篇文章没有可朗读的正文', true)
    return
  }
  const saved = readTtsPosition(item.id)
  let start = 0
  if (saved !== null) {
    if (saved.text !== '') {
      const from = Math.max(0, saved.index - 5)
      const found = segments.findIndex((segment, index) => index >= from
        && segment.text.startsWith(saved.text.slice(0, 20)))
      start = found >= 0 ? found : Math.min(saved.index, segments.length - 1)
    } else {
      start = Math.min(saved.index, segments.length - 1)
    }
  }
  window.speechSynthesis.cancel()
  tts.generation += 1
  tts.clipId = item.id
  tts.segments = segments
  tts.index = Math.max(0, Math.min(start, segments.length - 1))
  tts.playing = true
  tts.paused = false
  tts.finished = false
  showTtsBar(true)
  refreshTtsVoices()
  renderTtsControls()
  if (tts.index > 0) toast(`从第 ${tts.index + 1} 句继续`)
  speakTtsSegment()
}

function finishTts() {
  clearTtsHighlight()
  tts.playing = false
  tts.paused = false
  tts.finished = true
  tts.index = 0
  window.speechSynthesis.cancel()
  clearTtsPosition()
  renderTtsControls()
  toast('朗读完成')
}

function stopTts(hide = true) {
  if (tts.clipId !== '' && !tts.finished && tts.segments.length > 0) saveTtsPosition()
  tts.generation += 1
  tts.playing = false
  tts.paused = false
  tts.finished = false
  tts.utterance = null
  tts.segments = []
  tts.index = 0
  tts.clipId = ''
  clearTtsHighlight()
  if (ttsSupported()) window.speechSynthesis.cancel()
  if (hide) showTtsBar(false)
  renderTtsControls()
}

function toggleTtsPlayback(item) {
  if (tts.clipId !== item.id || tts.segments.length === 0) {
    startTts(item)
    return
  }
  if (tts.paused) {
    tts.paused = false
    tts.playing = true
    window.speechSynthesis.resume()
    renderTtsControls()
    return
  }
  if (tts.playing) {
    tts.paused = true
    window.speechSynthesis.pause()
    renderTtsControls()
    return
  }
  tts.index = 0
  tts.finished = false
  tts.playing = true
  tts.generation += 1
  speakTtsSegment()
}

function moveTts(delta) {
  if (tts.segments.length === 0) return
  const next = Math.max(0, Math.min(tts.segments.length - 1, tts.index + delta))
  if (next === tts.index) return
  tts.index = next
  tts.finished = false
  tts.generation += 1
  window.speechSynthesis.cancel()
  if (tts.playing || tts.paused) {
    tts.playing = true
    tts.paused = false
    speakTtsSegment()
  } else {
    highlightTtsBlock(tts.segments[tts.index].block)
    saveTtsPosition()
    renderTtsControls()
  }
}

function restartTtsForSettings() {
  if (tts.segments.length === 0 || (!tts.playing && !tts.paused)) return
  tts.generation += 1
  window.speechSynthesis.cancel()
  tts.playing = true
  tts.paused = false
  speakTtsSegment()
}

function stopDeferredPoll() {
  deferredPollToken += 1
  clearTimeout(deferredPollTimer)
  deferredPollTimer = null
}

function pollDeferredClip(id) {
  stopDeferredPoll()
  const token = deferredPollToken
  const started = Date.now()
  const tick = async () => {
    if (token !== deferredPollToken) return
    try {
      const status = await api(`/items/${encodeURIComponent(id)}/fetch-status`)
      if (token !== deferredPollToken) return
      if (status.pending === true) {
        if (Date.now() - started > 300_000) {
          toast('正文仍在后台抓取，稍后刷新列表查看')
          return
        }
        deferredPollTimer = setTimeout(() => { void tick() }, 1_500)
        return
      }
      if (status.bookmark === true) {
        toast(`正文抓取失败：${status.error || '未知错误'}`, true)
        await loadStats()
        await loadList()
        if (state.selected?.id === id) await select(id, { focus: false })
        return
      }
      await loadStats()
      await loadList()
      if (state.selected?.id === id) {
        await select(id, { focus: false })
        toast('正文已抓取')
      }
    } catch (error) {
      if (String(error?.message ?? '').includes('找不到文章')) return
      if (Date.now() - started < 300_000) {
        deferredPollTimer = setTimeout(() => { void tick() }, 2_000)
      }
    }
  }
  deferredPollTimer = setTimeout(() => { void tick() }, 1_200)
}

function noteIsDirty() {
  const editor = els.detail?.querySelector('#article-note')
  if (editor === null || editor === undefined || state.selected === null) return false
  return editor.value !== String(state.selected.note ?? '')
}

async function select(id, options = {}) {
  try {
    const previousId = state.selected?.id
    if (previousId !== undefined && previousId !== id && noteIsDirty()
      && !window.confirm('当前文章的笔记尚未保存，确定切换？')) return
    if (previousId !== id) {
      stopDeferredPoll()
      stopTts(true)
      await flushProgress()
    }
    const data = await api(`/items/${encodeURIComponent(id)}`)
    const changed = previousId !== data.item.id
    // Re-rendering the same article (mark read/archive/pin, list click, mobile
    // reopen) must not discard an unsaved note draft. Capture it only for the
    // same article, right before state.selected is replaced; switching to a
    // different article already confirmed above and never restores.
    const draftEditor = els.detail?.querySelector('#article-note')
    const keepDraft = previousId === id && noteIsDirty()
      ? draftEditor?.value ?? null
      : null
    state.selected = data.item
    renderDetail({ preserveTts: previousId !== undefined && previousId === data.item.id })
    if (keepDraft !== null) {
      const editor = els.detail.querySelector('#article-note')
      if (editor !== null) editor.value = keepDraft
      const status = els.detail.querySelector('#note-status')
      if (status !== null) status.textContent = '未保存'
    }
    updateSelectedInList()
    els.layout.classList.add('detail-open')
    void loadRelated(data.item.id)
    if (changed) {
      state.showTranslation = false
      if (options.skipRestore === true) {
        progressRestoring = false
        els.detail.scrollTop = 0
      } else {
        restoreProgress(data.item)
      }
      if (options.focus !== false) els.detail.focus({ preventScroll: true })
    }
  } catch (error) {
    toast(error.message, true)
  }
}

async function loadRelated(id) {
  const section = els.detail.querySelector('#related-section')
  if (section === null) return
  try {
    const data = await api(`/items/${encodeURIComponent(id)}/related`)
    if (state.selected?.id !== id) return
    const items = Array.isArray(data.items) ? data.items : []
    if (items.length === 0) {
      section.hidden = true
      return
    }
    section.innerHTML = `<h3>相关阅读</h3><div class="related-list">${items.map(item => `
      <button type="button" class="related-item" data-related-id="${escapeAttr(item.id)}">
        <span>${escapeHtml(item.title)}</span>
        ${item.site ? `<small>${escapeHtml(item.site)}</small>` : ''}
      </button>`).join('')}</div>`
    section.hidden = false
  } catch {
    section.hidden = true
  }
}

async function updateItem(id, patch) {
  try {
    await api(`/items/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
    toast('已更新')
    await loadStats()
    await loadList()
    if (state.selected?.id === id) {
      await select(id)
      els.detail.focus({ preventScroll: true })
    }
  } catch (error) {
    toast(error.message, true)
  }
}

function articleTextNodes(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes = []
  let node
  while ((node = walker.nextNode()) !== null) {
    if (node.nodeValue !== null && node.nodeValue !== '') nodes.push(node)
  }
  return nodes
}

function normalizeQuoteForMatch(value) {
  // Rendered articles and Markdown differ in whether an image, <br> or hard
  // break contributes whitespace. Ignoring all whitespace on both sides keeps
  // evidence quotes anchored even when the reader shows none.
  return String(value ?? '').replace(/\s+/g, '').trim().toLowerCase()
}

function findQuoteRange(root, quote) {
  const article = root.querySelector('.article')
  if (article === null) return null
  const wanted = normalizeQuoteForMatch(quote).slice(0, 200)
  if (wanted.length < 4) return null
  const nodes = articleTextNodes(article)
  const points = []
  let text = ''
  for (const node of nodes) {
    const value = node.nodeValue ?? ''
    for (let index = 0; index < value.length; index += 1) {
      const char = value[index]
      if (/\s/.test(char)) continue
      text += char.toLowerCase()
      points.push({ node, offset: index })
    }
  }
  const found = text.indexOf(wanted)
  if (found === -1) return null
  const start = points[found]
  const end = points[found + wanted.length - 1]
  if (start === undefined || end === undefined) return null
  return {
    startNode: start.node,
    startOffset: start.offset,
    endNode: end.node,
    endOffset: end.offset + 1,
  }
}

function unwrapQuoteFlash(mark) {
  const parent = mark.parentNode
  if (parent === null) return
  while (mark.firstChild !== null) parent.insertBefore(mark.firstChild, mark)
  parent.removeChild(mark)
  parent.normalize()
}

function wrapQuoteFlash(info) {
  const article = els.detail.querySelector('.article')
  if (article === null) return []
  const range = document.createRange()
  range.setStart(info.startNode, info.startOffset)
  range.setEnd(info.endNode, info.endOffset)
  const nodes = articleTextNodes(article).filter(node => range.intersectsNode(node))
  const marks = []
  for (const node of nodes) {
    const start = node === info.startNode ? info.startOffset : 0
    const end = node === info.endNode ? info.endOffset : node.nodeValue.length
    if (end <= start) continue
    let target = node
    if (start > 0) target = target.splitText(start)
    if (end - start < target.nodeValue.length) target.splitText(end - start)
    if (target.nodeValue === '' || /^\s*$/.test(target.nodeValue)) continue
    const mark = document.createElement('mark')
    mark.className = 'quote-flash'
    target.parentNode.insertBefore(mark, target)
    mark.append(target)
    marks.push(mark)
  }
  return marks
}

function flashQuote(quote) {
  const info = findQuoteRange(els.detail, quote)
  if (info === null) {
    toast('正文里没找到这段引文，已打开文章', true)
    els.detail.focus({ preventScroll: true })
    return
  }
  const marks = wrapQuoteFlash(info)
  if (marks.length === 0) {
    const range = document.createRange()
    range.setStart(info.startNode, info.startOffset)
    range.setEnd(info.endNode, info.endOffset)
    const detailRect = els.detail.getBoundingClientRect()
    const rect = range.getBoundingClientRect()
    if (rect.height > 0) {
      els.detail.scrollTop += rect.top - detailRect.top - Math.max(80, els.detail.clientHeight / 2)
    }
    els.detail.focus({ preventScroll: true })
    return
  }
  scrollIntoViewRespectingMotion(marks[0], { block: 'center' })
  els.detail.focus({ preventScroll: true })
  setTimeout(() => {
    for (const mark of marks) {
      if (mark.parentNode !== null) unwrapQuoteFlash(mark)
    }
  }, 2600)
}

function codePointLengthOf(value) {
  return Array.from(String(value ?? '')).length
}

function codePointOffsetOfNode(nodes, target, utf16Offset) {
  let total = 0
  for (const node of nodes) {
    if (node === target) return total + codePointLengthOf(node.nodeValue.slice(0, utf16Offset))
    total += codePointLengthOf(node.nodeValue)
  }
  return total
}

function progressAtScroll() {
  const article = els.detail.querySelector('.article')
  if (article === null) return null
  const detailRect = els.detail.getBoundingClientRect()
  const articleRect = article.getBoundingClientRect()
  const articleTop = articleRect.top - detailRect.top + els.detail.scrollTop
  const articleHeight = Math.max(1, articleRect.height)
  const readingLine = els.detail.scrollTop + Math.min(120, els.detail.clientHeight * 0.25)
  const percent = Math.max(0, Math.min(100, Math.round(((readingLine - articleTop) / articleHeight) * 100)))

  const nodes = articleTextNodes(article)
  let offset = 0
  let anchor = ''
  if (nodes.length > 0) {
    const viewportTop = detailRect.top + Math.min(120, els.detail.clientHeight * 0.25)
    let target = null
    for (const node of nodes) {
      const range = document.createRange()
      range.selectNodeContents(node)
      const rect = range.getBoundingClientRect()
      if (rect.height > 0 && rect.bottom > viewportTop) {
        target = { node, rect }
        break
      }
    }
    if (target !== null) {
      let utf16Offset = 0
      if (typeof document.caretRangeFromPoint === 'function') {
        const caret = document.caretRangeFromPoint(
          target.rect.left + Math.min(6, target.rect.width / 2),
          Math.max(target.rect.top + 2, viewportTop + 2),
        )
        if (caret !== null && caret.startContainer === target.node) utf16Offset = caret.startOffset
      }
      offset = codePointOffsetOfNode(nodes, target.node, utf16Offset)
    }
    const codePoints = Array.from(nodes.map(node => node.nodeValue).join(''))
    while (offset < codePoints.length && /\s/.test(codePoints[offset])) offset += 1
    anchor = codePoints.slice(offset, offset + 80).join('').trim()
    if (anchor === '') offset = 0
  }
  return { percent, offset, anchor }
}

function rangeForProgress(article, progress) {
  const nodes = articleTextNodes(article)
  if (nodes.length === 0) return null
  const fullText = nodes.map(node => node.nodeValue).join('')
  const codePoints = Array.from(fullText)
  const anchor = typeof progress.anchor === 'string' ? progress.anchor : ''
  if (anchor === '') return null
  let index = -1
  const offset = Number.isInteger(progress.offset) ? Math.max(0, progress.offset) : 0
  const probe = codePoints.slice(offset, offset + anchor.length).join('')
  if (probe.startsWith(anchor.slice(0, Math.min(16, anchor.length)))) {
    index = offset
  } else {
    const found = fullText.indexOf(anchor)
    if (found >= 0) index = codePointLengthOf(fullText.slice(0, found))
  }
  if (index < 0 || index >= codePoints.length) return null

  let remaining = index
  for (const node of nodes) {
    const length = codePointLengthOf(node.nodeValue)
    if (remaining < length) {
      let start = 0
      let count = 0
      while (start < node.nodeValue.length && count < remaining) {
        const code = node.nodeValue.codePointAt(start)
        start += code > 0xffff ? 2 : 1
        count += 1
      }
      let end = start
      let endCount = 0
      while (end < node.nodeValue.length && endCount < Math.max(1, Math.min(anchor.length, 80))) {
        const code = node.nodeValue.codePointAt(end)
        end += code > 0xffff ? 2 : 1
        endCount += 1
      }
      const range = document.createRange()
      range.setStart(node, start)
      range.setEnd(node, end)
      return range
    }
    remaining -= length
  }
  return null
}

let progressTimer = null
let progressRestoring = false

function restoreProgress(item) {
  const article = els.detail.querySelector('.article')
  if (article === null) return
  const progress = item.progress
  if (progress === undefined || (progress.percent <= 0 && progress.offset <= 0)) {
    els.detail.scrollTop = 0
    return
  }
  progressRestoring = true
  let firstTop = null
  const apply = () => {
    if (state.selected?.id !== item.id) return false
    const range = rangeForProgress(article, progress)
    if (range !== null) {
      const rect = range.getBoundingClientRect()
      const detailRect = els.detail.getBoundingClientRect()
      els.detail.scrollTop = Math.max(0, rect.top - detailRect.top + els.detail.scrollTop - 72)
    } else {
      const max = Math.max(0, els.detail.scrollHeight - els.detail.clientHeight)
      els.detail.scrollTop = max * (progress.percent / 100)
    }
    return true
  }
  if (!apply()) {
    progressRestoring = false
    return
  }
  firstTop = els.detail.scrollTop
  setTimeout(() => {
    if (state.selected?.id !== item.id) return
    if (firstTop !== null && Math.abs(els.detail.scrollTop - firstTop) > 24) return
    apply()
  }, 300)
  setTimeout(() => { progressRestoring = false }, 500)
}

function updateProgressBadges(item) {
  const percent = Math.max(0, Math.min(100, Math.round(Number(item.progress?.percent) || 0)))
  const row = els.list.querySelector(`[data-id="${CSS.escape(item.id)}"]`)
  if (row === null) return
  const fill = row.querySelector('.item-progress-fill')
  const label = row.querySelector('.item-progress-label')
  if ((percent > 0 && (fill === null || label === null)) || (percent === 0 && fill !== null)) {
    const scrollTop = els.list.scrollTop
    renderList()
    els.list.scrollTop = scrollTop
    return
  }
  if (fill !== null) fill.style.width = `${percent}%`
  if (label !== null) label.textContent = `${percent}%`
}

function scheduleSaveProgress() {
  if (state.selected === null || progressRestoring) return
  clearTimeout(progressTimer)
  progressTimer = setTimeout(() => { void saveProgressNow() }, 1_000)
}

async function saveProgressNow() {
  if (progressRestoring) return
  clearTimeout(progressTimer)
  progressTimer = null
  const item = state.selected
  if (item === null) return
  const progress = progressAtScroll()
  if (progress === null) return
  const current = item.progress ?? {}
  if (progress.percent === current.percent
    && progress.offset === current.offset
    && progress.anchor === current.anchor) return
  item.progress = { ...progress, updatedAt: new Date().toISOString() }
  const listItem = state.items.find(entry => entry.id === item.id)
  if (listItem !== undefined) listItem.progress = item.progress
  updateProgressBadges(item)
  try {
    await api(`/items/${encodeURIComponent(item.id)}/progress`, {
      method: 'PATCH',
      body: JSON.stringify(progress),
    })
  } catch {
    // Reading progress is best-effort; never interrupt reading with a toast.
  }
}

async function flushProgress() {
  if (progressTimer === null) return
  clearTimeout(progressTimer)
  progressTimer = null
  await saveProgressNow()
}

function setTag(tag) {
  state.tag = tag
  els.tagFilterName.textContent = tag
  els.tagFilter.hidden = false
  if (state.status !== 'all') {
    state.status = 'all'
    updateTabs()
  }
  void exitTrash(false)
  loadList()
}

function clearTag() {
  state.tag = ''
  els.tagFilter.hidden = true
  void exitTrash(false)
  loadList()
}

async function renameActiveTag() {
  if (state.tag === '') return
  const target = window.prompt(`将标签「${state.tag}」重命名为：`, state.tag)
  if (target === null) return
  const value = target.trim()
  if (value === '' || value === state.tag) return
  try {
    const data = await api('/tags/rename', {
      method: 'POST',
      body: JSON.stringify({ from: state.tag, to: value }),
    })
    toast(`已重命名为「${value}」，影响 ${data.affected} 篇`)
    state.tag = value
    els.tagFilterName.textContent = value
    await loadStats()
    await loadList()
    if (state.selected !== null) await select(state.selected.id)
  } catch (error) {
    toast(error.message, true)
  }
}

async function deleteActiveTag() {
  if (state.tag === '') return
  if (!window.confirm(`从所有文章中删除标签「${state.tag}」？`)) return
  try {
    const data = await api(`/tags/${encodeURIComponent(state.tag)}`, { method: 'DELETE' })
    toast(`已删除标签「${state.tag}」，影响 ${data.affected} 篇`)
    clearTag()
    await loadStats()
    if (state.selected !== null) await select(state.selected.id)
  } catch (error) {
    toast(error.message, true)
  }
}

function moveSelection(delta) {
  if (state.items.length === 0) return
  const current = state.items.findIndex(item => item.id === state.selected?.id)
  const next = Math.max(0, Math.min(state.items.length - 1, current === -1 ? 0 : current + delta))
  const item = state.items[next]
  if (item !== undefined) {
    select(item.id)
    els.list.querySelector(`[data-id="${CSS.escape(item.id)}"]`)?.scrollIntoView({ block: 'nearest' })
  }
}

els.clipForm.addEventListener('submit', async event => {
  event.preventDefault()
  let url = els.clipUrl.value.trim()
  if (url === '') {
    els.clipUrl.focus()
    return
  }
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`
  const tags = els.clipTags.value.split(/[,，]/).map(value => value.trim()).filter(Boolean)
  els.clipSubmit.disabled = true
  els.clipSubmit.textContent = '保存中…'
  try {
    const data = await api('/clip', {
      method: 'POST',
      body: JSON.stringify({
        url,
        tags,
        assets: els.clipAssets?.checked ? 'local' : undefined,
        render: els.clipBrowser?.checked ? 'browser' : undefined,
        background: true,
      }),
    })
    const clip = data.clip
    if (clip.pending === true) {
      toast(clip.duplicate ? '链接已在阅读箱，正在抓取正文…' : '已保存链接，正在抓取正文…')
    } else {
      toast(clip.duplicate ? '这个链接已经在阅读箱里了' : '已保存到阅读箱')
    }
    setOnboardingOpen(false)
    els.clipUrl.value = ''
    els.clipTags.value = ''
    await loadStats()
    await loadList()
    await select(clip.id, { focus: false })
    if (clip.pending === true) pollDeferredClip(clip.id)
  } catch (error) {
    toast(error.message, true)
  } finally {
    els.clipSubmit.disabled = false
    els.clipSubmit.textContent = '保存'
  }
})

let searchTimer
function showBulkUrlPanel() {
  if (!els.bulkUrlPanel) return
  els.bulkUrlPanel.hidden = false
  els.bulkUrlBody.focus()
}

function hideBulkUrlPanel() {
  if (!els.bulkUrlPanel) return
  els.bulkUrlPanel.hidden = true
  els.bulkUrlBody.value = ''
}

async function bulkImportUrls() {
  const urls = [...new Set(els.bulkUrlBody.value.split(/\r?\n/).map(value => value.trim()).filter(Boolean))]
  if (urls.length === 0) {
    toast('先输入至少一个网址', true)
    return
  }
  if (urls.length > 50) {
    toast('一次最多导入 50 个网址', true)
    return
  }
  els.bulkUrlSubmit.disabled = true
  els.bulkUrlSubmit.textContent = '保存中…'
  let imported = 0
  let duplicates = 0
  let failed = 0
  for (const raw of urls) {
    const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
    try {
      const data = await api('/clip', { method: 'POST', body: JSON.stringify({ url }) })
      if (data.clip?.duplicate === true) duplicates += 1
      else imported += 1
    } catch {
      failed += 1
    }
  }
  toast(`批量导入：成功 ${imported} 篇，重复 ${duplicates} 条，失败 ${failed} 条`)
  els.bulkUrlSubmit.disabled = false
  els.bulkUrlSubmit.textContent = '批量保存'
  hideBulkUrlPanel()
  await loadStats()
  await loadList()
}

function showTextPanel() {
  if (!els.textPanel) return
  setOnboardingOpen(false)
  if (!els.textPanel.hidden) return els.textBody.focus()
  els.textPanel.hidden = false
  els.textTitle.value = ''
  els.textUrl.value = ''
  els.textTags.value = ''
  els.textBody.value = ''
  els.textBody.focus()
}

function hideTextPanel() {
  if (!els.textPanel) return
  els.textPanel.hidden = true
}

if (els.saveTextToggle) els.saveTextToggle.addEventListener('click', showTextPanel)
if (els.bulkUrlToggle) els.bulkUrlToggle.addEventListener('click', showBulkUrlPanel)
if (els.bulkUrlCancel) els.bulkUrlCancel.addEventListener('click', hideBulkUrlPanel)
if (els.bulkUrlSubmit) els.bulkUrlSubmit.addEventListener('click', () => { void bulkImportUrls() })
if (els.textCancel) els.textCancel.addEventListener('click', hideTextPanel)
if (els.bookmarkletToggle) els.bookmarkletToggle.addEventListener('click', showBookmarkletPanel)
if (els.bookmarkletClose) els.bookmarkletClose.addEventListener('click', hideBookmarkletPanel)
if (els.highlightsToggle) {
  els.highlightsToggle.addEventListener('click', () => setHighlightsOpen(!state.highlightsOpen))
}
if (els.highlightsClose) els.highlightsClose.addEventListener('click', () => setHighlightsOpen(false))
if (els.highlightSearch) {
  els.highlightSearch.addEventListener('input', () => {
    state.highlightQuery = els.highlightSearch.value
    renderHighlights()
  })
}
if (els.highlightsExport) els.highlightsExport.addEventListener('click', exportHighlights)
if (els.highlightReview) {
  els.highlightReview.addEventListener('click', () => {
    if (state.highlightReviewMode) exitHighlightReview()
    else void startHighlightReview()
  })
}
if (els.highlightFilters) {
  els.highlightFilters.addEventListener('click', event => {
    const button = event.target.closest?.('[data-highlight-color]')
    if (button === null || button === undefined) return
    state.highlightColor = button.dataset.highlightColor || 'all'
    renderHighlights()
  })
}
if (els.highlightsList) {
  els.highlightsList.addEventListener('click', async event => {
    const card = event.target.closest?.('.highlight-card')
    if (card !== null && card !== undefined) {
      void openHighlight(card.dataset.highlightClip, card.dataset.highlightId)
      return
    }
    const reviewCard = event.target.closest?.('.highlight-review-card')
    if (reviewCard === null || reviewCard === undefined) return
    if (event.target.closest?.('[data-review-open]') !== null && event.target.closest?.('[data-review-open]') !== undefined) {
      void openHighlight(reviewCard.dataset.reviewClip, reviewCard.dataset.reviewId)
      return
    }
    if (event.target.closest?.('[data-review-skip]') !== null && event.target.closest?.('[data-review-skip]') !== undefined) {
      state.highlightReviewIndex += 1
      renderHighlights()
      return
    }
    const done = event.target.closest?.('[data-review-done]')
    if (done !== null && done !== undefined) {
      done.disabled = true
      try {
        await api(`/highlights/${encodeURIComponent(reviewCard.dataset.reviewClip)}/${encodeURIComponent(reviewCard.dataset.reviewId)}/review`, {
          method: 'POST',
          body: JSON.stringify({ result: 'kept' }),
        })
        state.highlightReviewIndex += 1
        renderHighlights()
      } catch (error) {
        done.disabled = false
        toast(error.message, true)
      }
    }
  })
  els.highlightsList.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    const card = event.target.closest?.('.highlight-card')
    if (card === null || card === undefined) return
    event.preventDefault()
    void openHighlight(card.dataset.highlightClip, card.dataset.highlightId)
  })
}
if (els.rulesToggle) els.rulesToggle.addEventListener('click', () => { void setRulesOpen(!state.rulesOpen) })
if (els.rulesClose) els.rulesClose.addEventListener('click', () => { void setRulesOpen(false) })
if (els.rulesPreview) {
  els.rulesPreview.addEventListener('click', async () => {
    try {
      const data = await api('/rules/preview')
      const parts = data.rules.filter(rule => rule.count > 0).map(rule => `${rule.name}: ${rule.count}`)
      toast(parts.length === 0 ? '没有现有文章命中规则' : `匹配：${parts.join('；')}`)
    } catch (error) {
      toast(error.message, true)
    }
  })
}
if (els.rulesApply) {
  els.rulesApply.addEventListener('click', async () => {
    if (!window.confirm('把当前启用的规则应用到所有现有文章？这会修改标签/状态/置顶/合集。')) return
    els.rulesApply.disabled = true
    try {
      const data = await api('/rules/apply', { method: 'POST', body: JSON.stringify({ dryRun: false }) })
      toast(`已应用规则：${data.matched} 篇匹配，${data.updated} 篇更新`)
      await loadStats()
      await loadList()
      await loadRules()
    } catch (error) {
      toast(error.message, true)
    } finally {
      els.rulesApply.disabled = false
    }
  })
}
if (els.ruleNew) els.ruleNew.addEventListener('click', () => showRuleForm())
if (els.ruleCancel) els.ruleCancel.addEventListener('click', hideRuleForm)
if (els.ruleForm) els.ruleForm.addEventListener('submit', saveRuleForm)
if (els.rulesList) {
  els.rulesList.addEventListener('click', async event => {
    const card = event.target.closest?.('.rule-card')
    if (card === null || card === undefined) return
    const rule = state.rules.find(item => item.id === card.dataset.ruleId)
    if (rule === undefined) return
    if (event.target.closest?.('[data-rule-edit]') !== null && event.target.closest?.('[data-rule-edit]') !== undefined) {
      showRuleForm(rule)
      return
    }
    if (event.target.closest?.('[data-rule-delete]') !== null && event.target.closest?.('[data-rule-delete]') !== undefined) {
      if (!window.confirm(`删除规则「${rule.name}」？`)) return
      try {
        await api(`/rules/${encodeURIComponent(rule.id)}`, { method: 'DELETE' })
        toast('规则已删除')
        await loadRules()
      } catch (error) {
        toast(error.message, true)
      }
    }
  })
  els.rulesList.addEventListener('change', async event => {
    const checkbox = event.target.closest?.('[data-rule-enabled]')
    if (checkbox === null || checkbox === undefined) return
    const card = checkbox.closest('.rule-card')
    const rule = state.rules.find(item => item.id === card?.dataset.ruleId)
    if (rule === undefined) return
    try {
      await api(`/rules/${encodeURIComponent(rule.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: checkbox.checked }),
      })
      rule.enabled = checkbox.checked
    } catch (error) {
      checkbox.checked = !checkbox.checked
      toast(error.message, true)
    }
  })
}
if (els.statsToggle) els.statsToggle.addEventListener('click', () => { void setStatsOpen(!state.statsOpen) })
if (els.reviewToggle) els.reviewToggle.addEventListener('click', () => { void setReviewOpen(!state.reviewOpen) })
if (els.onboardingToggle) {
  els.onboardingToggle.addEventListener('click', () => { void setOnboardingOpen(!state.onboardingOpen) })
}
if (els.onboardingClose) els.onboardingClose.addEventListener('click', () => dismissOnboarding())
if (els.shortcutsToggle) {
  els.shortcutsToggle.addEventListener('click', () => setShortcutsOpen(!state.shortcutsOpen))
}
const themeToggle = document.querySelector('#theme-toggle')
if (themeToggle !== null) themeToggle.addEventListener('click', cycleReaderTheme)
if (els.shortcutsClose) els.shortcutsClose.addEventListener('click', () => setShortcutsOpen(false))
$('#onboarding-text').addEventListener('click', showTextPanel)
$('#onboarding-evidence').addEventListener('click', () => setAnswerOpen(true))
if (els.onboardingSample) els.onboardingSample.addEventListener('click', () => { void loadOnboardingSample() })
if (els.onboardingBookmarklet) {
  els.onboardingBookmarklet.addEventListener('click', () => {
    dismissOnboarding()
    showBookmarkletPanel()
  })
}
if (els.onboardingImport) {
  els.onboardingImport.addEventListener('click', () => {
    dismissOnboarding()
    els.importFile?.click()
  })
}
if (els.reviewClose) els.reviewClose.addEventListener('click', () => { void setReviewOpen(false) })
if (els.reviewRefresh) {
  els.reviewRefresh.addEventListener('click', () => {
    state.reviewSeed += 1
    void loadReview()
  })
}
if (els.reviewList) {
  els.reviewList.addEventListener('click', event => {
    const item = event.target.closest('[data-review-id]')
    if (item === null) return
    void setReviewOpen(false)
    void select(item.dataset.reviewId)
  })
}
if (els.statsClose) els.statsClose.addEventListener('click', () => { void setStatsOpen(false) })
if (els.answerToggle) els.answerToggle.addEventListener('click', () => { setAnswerOpen(els.answerPanel?.hidden !== false) })
if (els.answerClose) els.answerClose.addEventListener('click', () => { setAnswerOpen(false) })
if (els.answerForm) els.answerForm.addEventListener('submit', event => { void askLibrary(event) })
if (els.linkCheck) {
  els.linkCheck.addEventListener('click', async () => {
    els.linkCheck.disabled = true
    els.linkCheck.textContent = '检查中…'
    try {
      const data = await api('/links/check', { method: 'POST', body: JSON.stringify({ limit: 100 }) })
      renderLinkCheckResults(data.results)
      toast(`链接检查：${data.checked} 个，${data.broken} 个异常`)
    } catch (error) {
      toast(error.message, true)
    } finally {
      els.linkCheck.disabled = false
      els.linkCheck.textContent = '检查链接'
    }
  })
}
if (els.digestGenerate) els.digestGenerate.addEventListener('click', () => { void generateDigest() })
if (els.weeklyReport) els.weeklyReport.addEventListener('click', () => { void generateWeeklyReport() })
if (els.weeklyReportCopy) {
  els.weeklyReportCopy.addEventListener('click', async () => {
    const text = els.weeklyReportOutput?.textContent || ''
    if (text.trim() === '') {
      toast('先生成本周报告', true)
      return
    }
    try {
      await navigator.clipboard.writeText(text)
      toast('已复制周报')
    } catch {
      toast('复制失败，请检查剪贴板权限', true)
    }
  })
}
if (els.digestCopy) {
  els.digestCopy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(els.digestOutput.textContent || '')
      toast('已复制简报')
    } catch {
      toast('复制失败，请检查剪贴板权限', true)
    }
  })
}
if (els.statsTags) {
  els.statsTags.addEventListener('click', event => {
    const chip = event.target.closest?.('[data-stats-tag]')
    if (chip === null || chip === undefined) return
    void setStatsOpen(false)
    setTag(chip.dataset.statsTag)
  })
}
if (els.statsSites) {
  els.statsSites.addEventListener('click', event => {
    const site = event.target.closest?.('[data-stats-site]')
    if (site === null || site === undefined) return
    filterByStatsSite(site.dataset.statsSite)
  })
}
if (els.statsActivity) {
  const filterByDay = target => {
    const day = target.closest?.('[data-activity-date]')?.dataset.activityDate
    if (day === undefined) return
    void applyView(`date:${day}`)
  }
  els.statsActivity.addEventListener('click', event => filterByDay(event.target))
  els.statsActivity.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    filterByDay(event.target)
  })
}
if (els.textForm) {
  els.textForm.addEventListener('submit', async event => {
    event.preventDefault()
    const text = els.textBody.value.trim()
    if (text === '') {
      els.textBody.focus()
      return
    }
    const submit = els.textForm.querySelector('button[type="submit"]')
    if (submit) submit.disabled = true
    try {
      const data = await api('/save-text', {
        method: 'POST',
        body: JSON.stringify({
          title: els.textTitle.value.trim(),
          url: els.textUrl.value.trim(),
          tags: els.textTags.value.split(/[,，]/).map(value => value.trim()).filter(Boolean),
          text,
        }),
      })
      const clip = data.clip
      if (clip.duplicate) {
        toast('来源链接已存在，新文本未保存。可清空来源链接，另存为笔记。', true)
        els.textUrl.focus()
        return
      }
      hideTextPanel()
      toast('已保存到阅读箱')
      await loadStats()
      await loadList()
      await select(clip.id)
    } catch (error) {
      toast(error.message, true)
    } finally {
      if (submit) submit.disabled = false
    }
  })
}

function bookmarkletHref(selectionMode = false) {
  const pluginUrl = new URL('./', location.href).toString()
  if (selectionMode) {
    return `javascript:(()=>{const u=encodeURIComponent(location.href);const t=encodeURIComponent(document.title);const s=encodeURIComponent(String(window.getSelection()||''));const w=window.open('${pluginUrl}?clip='+u+'&title='+t+'&selection='+s,'dsh-reading-inbox');if(!w)alert('请允许本站弹窗后重试');})()`
  }
  return `javascript:(()=>{const u=encodeURIComponent(location.href);const w=window.open('${pluginUrl}?clip='+u,'dsh-reading-inbox');if(!w)alert('请允许本站弹窗后重试');})()`
}

function showBookmarkletPanel() {
  if (!els.bookmarkletPanel) return
  els.bookmarkletLink.href = bookmarkletHref()
  if (els.bookmarkletSelectionLink) els.bookmarkletSelectionLink.href = bookmarkletHref(true)
  els.bookmarkletPanel.hidden = false
}

function hideBookmarkletPanel() {
  if (els.bookmarkletPanel) els.bookmarkletPanel.hidden = true
}

// Set when a ?clip= deep link is being consumed. consumeClipParam strips the
// query string before the async onboarding check runs, so maybeShowOnboarding
// needs this flag to know a clip is still in flight.
let clipDeepLinkPending = false

function consumeClipParam() {
  const params = new URLSearchParams(location.search)
  const clip = params.get('clip')
  if (clip === null || clip.trim() === '') return
  const title = params.get('title') ?? ''
  const selection = params.get('selection') ?? ''
  clipDeepLinkPending = true
  history.replaceState({}, '', location.pathname)
  if (selection.trim() !== '') {
    showTextPanel()
    els.textTitle.value = title.trim()
    els.textUrl.value = clip.trim()
    els.textTags.value = ''
    els.textBody.value = selection.trim()
    els.textBody.focus()
    toast('已填入选中文字，确认后保存')
    return
  }
  // Link parameters are untrusted. Only an explicit submit may trigger a fetch.
  els.clipUrl.value = clip.trim()
  els.clipUrl.focus()
  toast('请检查链接，点“保存”后联网抓取')
}

let deepLinkPending = false

async function consumeOpenParam() {
  const params = new URLSearchParams(location.search)
  if (params.has('clip') || params.has('text')) return
  const id = (params.get('open') ?? '').trim()
  if (id === '') return
  const quote = params.get('quote') ?? ''
  const annotationId = (params.get('annotation') ?? '').trim()
  const targeted = annotationId !== '' || quote.trim() !== ''
  deepLinkPending = true
  await select(id, { focus: false, skipRestore: targeted })
  if (state.selected?.id !== id) {
    deepLinkPending = false
    return
  }
  history.replaceState({}, '', location.pathname)
  deepLinkPending = false
  if (annotationId !== '') {
    scrollToAnnotation(annotationId)
    els.detail.focus({ preventScroll: true })
    return
  }
  if (quote.trim() !== '') {
    setTimeout(() => flashQuote(quote), 150)
    return
  }
  els.detail.focus({ preventScroll: true })
}

async function importFeed() {
  const input = window.prompt('输入 RSS / Atom 订阅地址')
  if (input === null) return
  const url = input.trim()
  if (url === '') return
  try {
    const data = await api('/feeds/import', {
      method: 'POST',
      body: JSON.stringify({ url, limit: 20 }),
    })
    const suffix = data.skipped > 0 ? `，跳过 ${data.skipped} 条` : ''
    const autoFetched = data.fullTextFetched ?? 0
    const autoFailed = data.fullTextFailed ?? 0
    const autoDeferred = data.fullTextDeferred ?? 0
    const auto = autoFetched > 0 || autoFailed > 0 || autoDeferred > 0
      ? `，自动抓正文 ${autoFetched} 条（失败 ${autoFailed}，剩余 ${autoDeferred}）`
      : (data.imported > 0 ? '；点订阅源的「全文」可自动抓正文' : '')
    toast(`已从「${data.feed.title}」导入 ${data.imported} 条${suffix}${auto}`)
    await loadStats()
    await loadFeeds()
    await loadList()
  } catch (error) {
    toast(error.message, true)
  }
}

async function exportEpub() {
  try {
    await downloadFile('./api/export?format=epub', 'dsh-reading-inbox.epub')
    toast('已导出 EPUB')
  } catch (error) {
    toast(error.message, true)
  }
}

async function exportObsidian() {
  try {
    await downloadFile('./api/export?format=obsidian', 'dsh-reading-inbox-obsidian.zip')
    toast('已导出 Obsidian 库 ZIP')
  } catch (error) {
    toast(error.message, true)
  }
}

async function backupNow() {
  try {
    const data = await api('/backup', {
      method: 'POST',
      body: JSON.stringify({ includeOriginal: false }),
    })
    const skipped = Number(data.skippedCount) || 0
    const incomplete = skipped > 0 ? `，但 ${skipped} 篇正文读取失败，备份不完整` : ''
    toast(`已备份 ${data.clips} 篇到 ${data.relativePath}${incomplete}`)
    if (state.backupOpen) await loadBackups()
  } catch (error) {
    toast(error.message, true)
  }
}

function fmtBytes(value) {
  const bytes = Number(value) || 0
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function renderBackups() {
  if (!els.backupList) return
  if (els.backupSummary) {
    els.backupSummary.textContent = state.backups.length === 0
      ? '还没有本地备份。点顶栏“备份”生成一份。'
      : `共 ${state.backups.length} 个备份，恢复时已存在的文章会跳过。`
  }
  if (state.backups.length === 0) {
    els.backupList.innerHTML = '<div class="backup-empty">没有找到 `exports/*.json` 备份。</div>'
    return
  }
  els.backupList.innerHTML = state.backups.map(backup => {
    const tooLarge = backup.tooLarge === true
    return `
    <div class="backup-item">
      <span class="backup-name" title="${escapeAttr(backup.name)}">${escapeHtml(backup.name)}</span>
      <span class="backup-meta">${fmtBytes(backup.bytes)} · ${fmtDate(backup.modifiedAt)}${tooLarge ? ' · 超过恢复上限' : ''}</span>
      <a class="button small" href="./api/backups/${encodeURIComponent(backup.name)}" download="${escapeAttr(backup.name)}">下载</a>
      <button type="button" class="button small" data-backup-restore="${escapeAttr(backup.name)}"${tooLarge ? ' disabled title="备份超过恢复上限，请按视图或选中文章分批导出"' : ''}>恢复</button>
      <button type="button" class="button small danger" data-backup-delete="${escapeAttr(backup.name)}">删除</button>
    </div>`
  }).join('')
}

async function loadBackups() {
  if (!els.backupList) return
  if (els.backupSummary) els.backupSummary.textContent = '加载中…'
  try {
    const data = await api('/backups')
    state.backups = Array.isArray(data.backups) ? data.backups : []
    renderBackups()
  } catch (error) {
    toast(error.message, true)
    if (els.backupSummary) els.backupSummary.textContent = '加载失败'
    renderPanelRetry(els.backupList, error.message || '加载失败，请重试', loadBackups)
  }
}

async function setBackupPanelOpen(open) {
  state.backupOpen = open
  if (els.backupPanel) els.backupPanel.hidden = !open
  if (els.backupRestore) els.backupRestore.classList.toggle('active', open)
  if (open) {
    setAnswerOpen(false)
    setStatsOpen(false)
    setHighlightsOpen(false)
    void setReviewOpen(false)
    void setOnboardingOpen(false)
    setShortcutsOpen(false)
    await loadBackups()
  }
}

async function restoreBackup(name) {
  if (!window.confirm(`从备份「${name}」恢复？已存在的文章会跳过。`)) return
  try {
    const data = await api('/backups/restore', {
      method: 'POST',
      body: JSON.stringify({ name }),
    })
    toast(`已恢复 ${data.imported ?? 0} 篇，跳过 ${data.skipped ?? 0} 篇`)
    await Promise.all([loadStats(), loadViews(), loadCollections(), loadFeeds(), loadList(), loadBackups()])
  } catch (error) {
    toast(error.message, true)
  }
}

async function deleteBackup(name) {
  if (!window.confirm(`删除备份「${name}」？此操作不可恢复。`)) return
  try {
    await api(`/backups/${encodeURIComponent(name)}`, { method: 'DELETE' })
    toast('备份已删除')
    await loadBackups()
  } catch (error) {
    toast(error.message, true)
  }
}

async function exportBackupZip() {
  try {
    await downloadFile('./api/export?format=zip', 'dsh-reading-inbox-backup.zip')
    toast('已导出完整备份（含原文和本地图片）')
  } catch (error) {
    toast(error.message, true)
  }
}

async function exportAll() {
  try {
    await downloadFile('./api/export?format=json', 'dsh-reading-inbox.json')
    toast('已导出全部')
  } catch (error) {
    toast(error.message, true)
  }
}

if (els.exportAll) els.exportAll.addEventListener('click', exportAll)
if (els.exportEpub) els.exportEpub.addEventListener('click', () => { void exportEpub() })
if (els.exportObsidian) els.exportObsidian.addEventListener('click', () => { void exportObsidian() })
if (els.backupNow) els.backupNow.addEventListener('click', () => { void backupNow() })
if (els.backupZip) els.backupZip.addEventListener('click', () => { void exportBackupZip() })
if (els.backupRestore) els.backupRestore.addEventListener('click', () => { void setBackupPanelOpen(!state.backupOpen) })
if (els.backupClose) els.backupClose.addEventListener('click', () => { void setBackupPanelOpen(false) })
if (els.backupList) {
  els.backupList.addEventListener('click', event => {
    const restore = event.target.closest?.('[data-backup-restore]')
    if (restore !== null && restore !== undefined) {
      void restoreBackup(restore.dataset.backupRestore)
      return
    }
    const remove = event.target.closest?.('[data-backup-delete]')
    if (remove !== null && remove !== undefined) void deleteBackup(remove.dataset.backupDelete)
  })
}
if (els.feedToggle) els.feedToggle.addEventListener('click', () => { void importFeed() })
if (els.bulkToggle) els.bulkToggle.addEventListener('click', () => { setBulkMode(!state.bulk) })
if (els.bulkSelectAll) els.bulkSelectAll.addEventListener('click', toggleBulkSelectAll)
if (els.bulkCancel) els.bulkCancel.addEventListener('click', () => { setBulkMode(false) })
if (els.bulkApply) els.bulkApply.addEventListener('click', () => { void bulkApply() })
if (els.bulkRemoveTagsApply) els.bulkRemoveTagsApply.addEventListener('click', () => { void bulkRemoveTags() })
if (els.bulkEnrich) els.bulkEnrich.addEventListener('click', () => { void bulkEnrichArticles() })
if (els.bulkRemoveCollection) els.bulkRemoveCollection.addEventListener('click', () => { void bulkRemoveFromCollection() })
if (els.bulkExport) els.bulkExport.addEventListener('click', () => { void bulkExport() })
if (els.bulkDelete) els.bulkDelete.addEventListener('click', () => { void bulkDelete() })
if (els.trashToggle) {
  els.trashToggle.addEventListener('click', () => {
    if (state.trash) void exitTrash()
    else void enterTrash()
  })
}
if (els.trashClose) els.trashClose.addEventListener('click', () => { void exitTrash() })
if (els.trashEmpty) els.trashEmpty.addEventListener('click', () => { void emptyTrash() })
if (els.importToggle && els.importFile) {
  els.importToggle.addEventListener('click', () => els.importFile.click())
  els.importFile.addEventListener('change', async () => {
    const files = Array.from(els.importFile.files ?? [])
    if (files.length === 0) return
    const markdownFiles = files.filter(file => /\.(md|markdown)$/i.test(file.name) || file.type === 'text/markdown')
    if (markdownFiles.length === files.length) {
      let imported = 0
      const errors = []
      for (const file of markdownFiles) {
        try {
          const markdown = await file.text()
          if (markdown.trim() === '') continue
          await api('/save-text', {
            method: 'POST',
            body: JSON.stringify({
              title: file.name.replace(/\.(md|markdown)$/i, ''),
              markdown,
            }),
          })
          imported += 1
        } catch (error) {
          errors.push({ name: file.name, message: error.message })
        }
      }
      const suffix = errors.length > 0 ? `，失败 ${errors.length} 个` : ''
      toast(`导入 ${imported} 篇 Markdown${suffix}`)
      await loadStats()
      await loadList()
      return
    }
    const file = files[0]
    try {
      if (/\.zip$/i.test(file.name) || file.type === 'application/zip') {
        const response = await inboxFetch('./api/import-backup', {
          method: 'POST',
          headers: { 'content-type': 'application/zip' },
          body: await file.arrayBuffer(),
        })
        const data = await response.json()
        if (!response.ok || data.ok !== true) throw new Error(data.error || `导入失败：HTTP ${response.status}`)
        const suffix = data.skipped > 0 ? `，跳过 ${data.skipped} 篇` : ''
        toast(`导入 ${data.imported} 篇${suffix}，恢复 ${data.assets ?? 0} 个图片`)
        await loadStats()
        await loadList()
        await loadViews()
        await loadCollections()
        await loadBackups()
        return
      }
      const text = await file.text()
      const trimmed = text.trimStart()
      if (/\.csv$/i.test(file.name) || file.type === 'text/csv') {
        const data = await api('/import-readlater', {
          method: 'POST',
          body: JSON.stringify({ text, filename: file.name }),
        })
        const suffix = data.skipped > 0 ? `，跳过 ${data.skipped} 条` : ''
        const truncated = data.truncated ? '（超过 1000 条，已截断）' : ''
        toast(`从 ${data.formatLabel} 导入 ${data.imported} 条${suffix}${truncated}`)
        await loadStats()
        await loadList()
        await loadViews()
        return
      }
      const isOpml = /\.opml$/i.test(file.name) || /<opml\b/i.test(trimmed)
      if (isOpml) {
        const data = await api('/feeds/opml', { method: 'POST', body: JSON.stringify({ xml: text }) })
        const suffix = data.skipped > 0 ? `，跳过 ${data.skipped} 个` : ''
        toast(`导入 ${data.imported} 个订阅${suffix}，可点“刷新订阅”抓取新条目`)
        await loadFeeds()
        return
      }
      const isBookmarks = /\.html?$/i.test(file.name)
        || /^<!doctype netscape-bookmark-file/i.test(trimmed)
      if (isBookmarks) {
        const data = await api('/import-bookmarks', { method: 'POST', body: JSON.stringify({ html: text }) })
        const errors = Array.isArray(data.errors) && data.errors.length > 0 ? `，${data.errors.length} 条错误` : ''
        // Older servers send no truncated metadata; only show the cap note when
        // the field is present and truthy.
        const limit = Number(data.limit) || (Number(data.imported) || 0) + (Number(data.skipped) || 0)
          + (Array.isArray(data.errors) ? data.errors.length : 0)
        const truncated = data.truncated ? `（共 ${data.total ?? limit} 条，只导入前 ${limit} 条）` : ''
        toast(`导入 ${data.imported} 个书签，跳过 ${data.skipped} 个${errors}${truncated}`)
        await loadStats()
        await loadList()
        await loadViews()
        return
      }
      let bundle
      try {
        bundle = JSON.parse(text)
      } catch {
        throw new Error('JSON 文件无法解析')
      }
      if (Array.isArray(bundle) || Array.isArray(bundle?._embedded?.items)) {
        const data = await api('/import-readlater', {
          method: 'POST',
          body: JSON.stringify({ text, filename: file.name }),
        })
        const suffix = data.skipped > 0 ? `，跳过 ${data.skipped} 条` : ''
        const truncated = data.truncated ? '（超过 1000 条，已截断）' : ''
        toast(`从 ${data.formatLabel} 导入 ${data.imported} 条${suffix}${truncated}`)
        await loadStats()
        await loadList()
        await loadViews()
        return
      }
      const data = await api('/import', { method: 'POST', body: JSON.stringify(bundle) })
      const errors = Array.isArray(data.errors) && data.errors.length > 0 ? `，${data.errors.length} 条错误` : ''
      toast(`导入 ${data.imported} 篇，跳过 ${data.skipped} 篇${errors}`)
      await loadStats()
      await loadList()
      await loadViews()
      await loadCollections()
    } catch (error) {
      toast(error.message, true)
    } finally {
      els.importFile.value = ''
    }
  })
}

if (els.sort) {
  els.sort.addEventListener('change', () => {
    state.sort = els.sort.value
    loadList()
  })
}

if (els.feedFilter) {
  els.feedFilter.addEventListener('change', () => {
    state.feed = els.feedFilter.value
    loadList()
  })
}

els.search.addEventListener('input', () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    state.q = els.search.value.trim()
    void exitTrash(false)
    loadList()
  }, 220)
})

if (els.saveView) els.saveView.addEventListener('click', showViewForm)
if (els.viewCancel) els.viewCancel.addEventListener('click', hideViewForm)
if (els.viewForm) {
  els.viewForm.addEventListener('submit', event => {
    event.preventDefault()
    saveCurrentView()
  })
}
if (els.views) {
  els.views.addEventListener('click', event => {
    const remove = event.target.closest('[data-remove-view]')
    if (remove !== null) {
      event.stopPropagation()
      removeView(remove.dataset.removeView)
      return
    }
    const rename = event.target.closest('[data-rename-view]')
    if (rename !== null) {
      event.stopPropagation()
      renameView(rename.dataset.renameView)
      return
    }
    const apply = event.target.closest('[data-view-query]')
    if (apply !== null) applyView(apply.dataset.viewQuery)
  })
}

if (els.createCollection) els.createCollection.addEventListener('click', showCollectionForm)
if (els.collectionCancel) els.collectionCancel.addEventListener('click', hideCollectionForm)
if (els.collectionForm) {
  els.collectionForm.addEventListener('submit', event => {
    event.preventDefault()
    createCollection()
  })
}
if (els.collections) {
  els.collections.addEventListener('click', event => {
    const remove = event.target.closest('[data-remove-collection]')
    if (remove !== null) {
      event.stopPropagation()
      deleteCollection(remove.dataset.removeCollection)
      return
    }
    const rename = event.target.closest('[data-rename-collection]')
    if (rename !== null) {
      event.stopPropagation()
      renameCollection(rename.dataset.renameCollection)
      return
    }
    const apply = event.target.closest('[data-collection-id]')
    if (apply !== null) setCollection(apply.dataset.collectionId)
  })
}
if (els.feeds) {
  els.feeds.addEventListener('click', event => {
    const remove = event.target.closest('[data-remove-feed]')
    if (remove !== null) {
      event.stopPropagation()
      void removeFeed(remove.dataset.removeFeed)
      return
    }
    const filter = event.target.closest('[data-feed-filter]')
    if (filter !== null) {
      event.stopPropagation()
      void editFeedFilters(filter.dataset.feedFilter)
      return
    }
    const rename = event.target.closest('[data-feed-rename]')
    if (rename !== null) {
      event.stopPropagation()
      void renameFeed(rename.dataset.feedRename)
      return
    }
    const markRead = event.target.closest('[data-feed-mark-read]')
    if (markRead !== null) {
      event.stopPropagation()
      void markFeedRead(markRead.dataset.feedMarkRead)
      return
    }
    const auto = event.target.closest('[data-feed-full-text]')
    if (auto !== null) {
      event.stopPropagation()
      void toggleFeedFullText(auto.dataset.feedFullText)
      return
    }
    const refresh = event.target.closest('[data-feed-id]')
    if (refresh !== null) void refreshFeeds(refresh.dataset.feedId)
  })
}
if (els.fetchPending) els.fetchPending.addEventListener('click', () => { void fetchPendingArticles() })
if (els.refreshFeeds) els.refreshFeeds.addEventListener('click', () => { void refreshFeeds() })
if (els.exportOpml) {
  els.exportOpml.addEventListener('click', async () => {
    try {
      await downloadFile('./api/feeds/opml', 'dsh-reading-inbox-subscriptions.opml')
      toast('已导出 OPML')
    } catch (error) {
      toast(error.message, true)
    }
  })
}
if (els.collectionClear) els.collectionClear.addEventListener('click', clearCollection)

els.tabs.addEventListener('click', async event => {
  const tab = event.target.closest('[data-status]')
  if (tab === null) return
  await exitTrash(false)
  state.status = tab.dataset.status
  updateTabs()
  loadList()
})

els.tagClear.addEventListener('click', clearTag)
if (els.tagRename) els.tagRename.addEventListener('click', () => { void renameActiveTag() })
if (els.tagDelete) els.tagDelete.addEventListener('click', () => { void deleteActiveTag() })

els.list.addEventListener('click', event => {
  const loadMoreButton = event.target.closest('[data-load-more]')
  if (loadMoreButton !== null) {
    void loadMore()
    return
  }
  const trashAction = event.target.closest('[data-trash-action]')
  if (trashAction !== null) {
    event.stopPropagation()
    const id = trashAction.dataset.id
    if (trashAction.dataset.trashAction === 'restore') void restoreTrashItem(id)
    if (trashAction.dataset.trashAction === 'purge') void purgeTrashItem(id)
    return
  }
  if (state.trash) return
  const bulkCheck = event.target.closest('[data-bulk-select]')
  if (bulkCheck !== null) {
    event.stopPropagation()
    toggleBulkItem(bulkCheck.dataset.bulkSelect, bulkCheck.checked)
    return
  }
  if (state.bulk) {
    const row = event.target.closest('.item')
    if (row !== null) toggleBulkItem(row.dataset.id, !state.bulkSelected.has(row.dataset.id))
    return
  }
  const tag = event.target.closest('[data-tag]')
  if (tag !== null) {
    event.stopPropagation()
    setTag(tag.dataset.tag)
    return
  }
  const item = event.target.closest('.item')
  if (item !== null) select(item.dataset.id)
})

els.list.addEventListener('keydown', event => {
  if (event.key !== 'Enter' && event.key !== ' ') return
  if (state.trash) return
  const item = event.target.closest('.item')
  if (item === null) return
  event.preventDefault()
  select(item.dataset.id)
})

els.detail.addEventListener('change', event => {
  if (event.target?.id !== 'reader-theme') return
  state.readerTheme = event.target.value || 'auto'
  saveReaderSetting('dsh-reader-theme', state.readerTheme)
  applyReaderTheme()
})

els.detail.addEventListener('input', event => {
  if (event.target?.id !== 'article-note') return
  const status = $('#note-status')
  if (status !== null) status.textContent = '未保存'
})

els.detail.addEventListener('click', async event => {
  const image = event.target.closest('.article img')
  if (image !== null) {
    event.preventDefault()
    openImagePreview(image.src)
    return
  }
  const related = event.target.closest('[data-related-id]')
  if (related !== null) {
    void select(related.dataset.relatedId)
    return
  }
  const toc = event.target.closest('[data-toc-target]')
  if (toc !== null) {
    const target = els.detail.querySelector(`#${CSS.escape(toc.dataset.tocTarget)}`)
    scrollIntoViewRespectingMotion(target, { block: 'start' })
    return
  }
  const removeFromCollection = event.target.closest('[data-remove-from-collection]')
  if (removeFromCollection !== null) {
    const item = state.selected
    if (item === null) return
    try {
      await api(`/collections/${encodeURIComponent(removeFromCollection.dataset.removeFromCollection)}/items/${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
      })
      toast('已移出合集')
      await loadCollections()
      await select(item.id)
      await loadList()
    } catch (error) {
      toast(error.message, true)
    }
    return
  }
  const tag = event.target.closest('[data-tag]')
  if (tag !== null) {
    setTag(tag.dataset.tag)
    return
  }
  const mark = event.target.closest('mark[data-annotation-id]')
  if (mark !== null) {
    focusAnnotation(mark.dataset.annotationId)
    return
  }
  const action = event.target.closest('[data-action]')?.dataset.action
  const dashboardAction = event.target.closest('[data-dashboard-action]')?.dataset.dashboardAction
  if (dashboardAction !== undefined) {
    if (dashboardAction === 'text') showTextPanel()
    else if (dashboardAction === 'answer') setAnswerOpen(true)
    else if (dashboardAction === 'import') els.importFile?.click()
    else if (dashboardAction === 'continue') {
      const id = event.target.closest('[data-dashboard-id]')?.dataset.dashboardId
      if (id) void select(id)
    }
    return
  }
  if (action === undefined) return
  const item = state.selected
  if (item === null) return
  const annotationItem = event.target.closest('.annotation-item')
  const annotationId = annotationItem?.dataset.annotationId

  if (action === 'back') {
    stopDeferredPoll()
    stopTts(true)
    els.layout.classList.remove('detail-open')
    return
  }
  if (action === 'listen') {
    if (tts.clipId === item.id && (tts.playing || tts.paused)) toggleTtsPlayback(item)
    else startTts(item)
    return
  }
  if (action === 'tts-toggle') {
    toggleTtsPlayback(item)
    return
  }
  if (action === 'tts-prev') {
    moveTts(-1)
    return
  }
  if (action === 'tts-next') {
    moveTts(1)
    return
  }
  if (action === 'tts-close') {
    stopTts(true)
    return
  }
  if (action === 'prev-item' || action === 'next-item') {
    const index = state.items.findIndex(row => row.id === item.id)
    const target = index < 0 ? null : state.items[index + (action === 'prev-item' ? -1 : 1)]
    if (target !== undefined && target !== null) void select(target.id)
    return
  }
  if (action === 'status') {
    await updateItem(item.id, { status: item.status === 'read' ? 'unread' : 'read' })
    return
  }
  if (action === 'archive') {
    await updateItem(item.id, { status: item.status === 'archived' ? 'read' : 'archived' })
    return
  }
  if (action === 'reset-progress') {
    try {
      await api(`/items/${encodeURIComponent(item.id)}/progress-reset`, { method: 'POST' })
      toast('已重置阅读进度')
      await loadStats()
      await loadList()
      await select(item.id)
    } catch (error) {
      toast(error.message, true)
    }
    return
  }
  if (action === 'pin') {
    await updateItem(item.id, { pinned: !item.pinned })
    toast(item.pinned ? '已取消置顶' : '已置顶')
    return
  }
  if (action === 'delete') {
    if (!window.confirm(`将《${item.title}》移入回收站？可以稍后恢复。`)) return
    stopDeferredPoll()
    try {
      await flushProgress()
      await api(`/items/${encodeURIComponent(item.id)}`, { method: 'DELETE' })
      state.selected = null
      els.layout.classList.remove('detail-open')
      renderDetail()
      toast('已移入回收站')
      await loadStats()
      await loadList()
    } catch (error) {
      toast(error.message, true)
    }
    return
  }
  if (action === 'font-decrease' || action === 'font-increase' || action === 'font-reset') {
    if (action === 'font-decrease') state.readerFont = Math.max(13, state.readerFont - 1)
    else if (action === 'font-increase') state.readerFont = Math.min(24, state.readerFont + 1)
    else state.readerFont = 16
    saveReaderSetting('dsh-reader-font', state.readerFont)
    applyReaderSettings()
    return
  }
  if (action === 'line-height') {
    const options = [1.6, 1.8, 2.0]
    const next = options[(options.indexOf(state.readerLine) + 1) % options.length]
    state.readerLine = next
    saveReaderSetting('dsh-reader-line', next)
    applyReaderSettings()
    toast(`行距：${next}`)
    return
  }
  if (action === 'print') {
    window.print()
    return
  }
  if (action === 'copy') {
    if (typeof item.url !== 'string' || item.url === '') {
      toast('该文章没有原文链接', true)
      return
    }
    try {
      await navigator.clipboard.writeText(item.url)
      toast('已复制链接')
    } catch {
      toast('复制失败，请手动复制地址栏', true)
    }
    return
  }
  if (action === 'copy-markdown') {
    try {
      await navigator.clipboard.writeText(`# ${item.title}

${item.content ?? ''}`.trim())
      toast('已复制 Markdown')
    } catch {
      toast('复制失败，请检查剪贴板权限', true)
    }
    return
  }
  if (action === 'fetch') {
    if (item.url === '') return
    const button = event.target.closest('[data-action="fetch"]')
    if (button !== null) {
      button.disabled = true
      button.textContent = '抓取中…'
    }
    try {
      // A missing article body needs the synchronous force path: the
      // background/deferred path only fetches bookmark placeholders, so it
      // would report success without restoring the body.
      const body = { url: item.url, force: true }
      if (item.bodyMissing !== true) body.background = true
      const data = await api('/clip', {
        method: 'POST',
        body: JSON.stringify(body),
      })
      if (data.clip?.pending === true) {
        toast('正在抓取正文…')
        if (state.selected?.id === item.id) await select(item.id)
        pollDeferredClip(item.id)
      } else {
        toast('正文已抓取')
        await loadStats()
        await loadList()
        // The refetch can take a while; if the user moved to another article,
        // do not pull the reader back or trigger its unsaved-note confirm.
        if (state.selected?.id === item.id) await select(item.id)
      }
    } catch (error) {
      toast(error.message, true)
      if (button !== null) {
        button.disabled = false
        button.textContent = item.bodyMissing === true ? '重新抓取正文' : '抓取正文'
      }
    }
    return
  }
  if (action === 'enrich') {
    if (!state.aiEnabled || !window.confirm('将标题、来源和正文片段发送给 DSH 默认模型，生成摘要？')) return
    const button = event.target.closest('[data-action="enrich"]')
    if (button !== null) {
      button.disabled = true
      button.textContent = '生成中…'
    }
    try {
      await api(`/items/${encodeURIComponent(item.id)}/enrich`, { method: 'POST' })
      toast('摘要已生成')
      await loadStats()
      await loadList()
      await select(item.id)
    } catch (error) {
      toast(error.message, true)
      if (button !== null) {
        button.disabled = false
        button.textContent = item.summary ? '重新摘要' : 'AI 摘要'
      }
    }
    return
  }
  if (action === 'translate') {
    if (item.translation && item.translationHtml) {
      state.showTranslation = !state.showTranslation
      renderDetail()
      return
    }
    if (!state.aiEnabled || !window.confirm('将文章正文分段发送给 DSH 默认模型进行翻译？')) return
    const button = event.target.closest('[data-action="translate"]')
    if (button !== null) {
      button.disabled = true
      button.textContent = '翻译中…'
    }
    try {
      const data = await api(`/items/${encodeURIComponent(item.id)}/translate`, { method: 'POST', body: '{}' })
      item.translation = data.markdown
      item.translationHtml = data.html
      item.translationMeta = { provider: data.provider, model: data.model, generatedAt: data.generatedAt }
      state.showTranslation = true
      renderDetail()
      toast('译文已生成')
    } catch (error) {
      toast(error.message, true)
      if (button !== null) {
        button.disabled = false
        button.textContent = 'AI 翻译'
      }
    }
    return
  }
  if (action === 'save-tags') {
    const input = $('#tag-edit')
    const tags = (input?.value ?? '').split(/[,，]/).map(value => value.trim()).filter(Boolean)
    await updateItem(item.id, { tags })
    return
  }
  if (action === 'edit-content') {
    const panel = $('#content-editor')
    const editor = $('#content-body')
    if (panel === null || editor === null) return
    editor.value = typeof item.content === 'string' ? item.content : ''
    panel.hidden = false
    const status = $('#content-status')
    if (status !== null) status.textContent = ''
    editor.focus()
    return
  }
  if (action === 'cancel-content') {
    const panel = $('#content-editor')
    if (panel !== null) panel.hidden = true
    return
  }
  if (action === 'save-content') {
    const editor = $('#content-body')
    const status = $('#content-status')
    const button = event.target.closest('[data-action="save-content"]')
    if (editor === null) return
    const submitted = editor.value
    if (submitted.trim() === '') {
      if (status !== null) status.textContent = '正文不能为空'
      return
    }
    if (button !== null) button.disabled = true
    try {
      await api(`/items/${encodeURIComponent(item.id)}/content`, {
        method: 'PATCH',
        body: JSON.stringify({ markdown: submitted }),
      })
      toast('正文已保存')
      await loadStats()
      await loadList()
      await select(item.id)
    } catch (error) {
      toast(error.message, true)
      if (status !== null) status.textContent = '未保存'
    } finally {
      if (button !== null && document.contains(button)) button.disabled = false
    }
    return
  }
  if (action === 'save-note') {
    const editor = $('#article-note')
    const status = $('#note-status')
    const button = event.target.closest('[data-action="save-note"]')
    if (editor === null) return
    const submitted = editor.value
    if (button !== null) button.disabled = true
    try {
      const data = await api(`/items/${encodeURIComponent(item.id)}/note`, {
        method: 'PATCH',
        body: JSON.stringify({ note: submitted }),
      })
      item.note = data.note ?? ''
      if (editor.value === submitted) {
        // The server trims the note; write the normalized value back so the
        // editor is no longer "dirty" and a later refresh does not restore it
        // as an unsaved draft.
        editor.value = item.note
        if (status !== null) status.textContent = '已保存'
      } else if (status !== null) {
        // The user typed while the request was in flight; keep their draft.
        status.textContent = '未保存'
      }
      toast(item.note === '' ? '笔记已清空' : '笔记已保存')
      await loadStats()
      await loadList()
    } catch (error) {
      toast(error.message, true)
    } finally {
      if (button !== null) button.disabled = false
    }
    return
  }
  if (action === 'add-to-collection') {
    const picker = $('#collection-select')
    const collectionId = picker?.value ?? ''
    if (collectionId === '') return
    try {
      await api(`/collections/${encodeURIComponent(collectionId)}/items`, {
        method: 'POST',
        body: JSON.stringify({ itemId: item.id }),
      })
      toast('已加入合集')
      await loadCollections()
      await select(item.id)
      await loadList()
    } catch (error) {
      toast(error.message, true)
    }
    return
  }
  if (action === 'jump-annotation') {
    if (annotationId !== undefined) scrollToAnnotation(annotationId)
    return
  }
  if (action === 'delete-annotation') {
    if (annotationId === undefined) return
    try {
      await api(`/items/${encodeURIComponent(item.id)}/annotations/${encodeURIComponent(annotationId)}`, {
        method: 'DELETE',
      })
      toast('已删除批注')
      await select(item.id)
      await loadList()
    } catch (error) {
      toast(error.message, true)
    }
    return
  }
  if (action === 'save-annotation-note') {
    if (annotationId === undefined) return
    const note = annotationItem.querySelector('.annotation-note')?.value ?? ''
    try {
      await api(`/items/${encodeURIComponent(item.id)}/annotations/${encodeURIComponent(annotationId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ note }),
      })
      toast('批注已保存')
      await select(item.id)
      await loadList()
    } catch (error) {
      toast(error.message, true)
    }
    return
  }
  if (action === 'annotation-color') {
    if (annotationId === undefined) return
    const color = event.target.closest('[data-color]')?.dataset.color
    if (color === undefined) return
    try {
      await api(`/items/${encodeURIComponent(item.id)}/annotations/${encodeURIComponent(annotationId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ color }),
      })
      toast('颜色已更新')
      await select(item.id)
      await loadList()
    } catch (error) {
      toast(error.message, true)
    }
  }
})

if (els.selectionToolbar !== null) {
  els.selectionToolbar.addEventListener('mousedown', event => {
    if (event.target.closest('button') !== null) event.preventDefault()
  })
  els.selectionToolbar.addEventListener('click', event => {
    const color = event.target.closest('[data-color]')?.dataset.color
    if (color !== undefined) {
      state.selectionColor = color
      for (const dot of els.selectionToolbar.querySelectorAll('[data-color]')) {
        dot.classList.toggle('active', dot.dataset.color === color)
      }
      return
    }
    const action = event.target.closest('[data-action]')?.dataset.action
    if (action === 'save-highlight') saveSelectionAnnotation()
    if (action === 'copy-citation') void copySelectionCitation()
  })
}

let selectionTimer
els.detail.addEventListener('mouseup', () => {
  clearTimeout(selectionTimer)
  selectionTimer = setTimeout(updateSelectionToolbar, 0)
})
els.detail.addEventListener('keyup', event => {
  if (!event.shiftKey) return
  clearTimeout(selectionTimer)
  selectionTimer = setTimeout(updateSelectionToolbar, 0)
})
els.detail.addEventListener('scroll', () => {
  hideSelectionToolbar()
  updateReadingProgress()
  scheduleSaveProgress()
}, { passive: true })
window.addEventListener('resize', hideSelectionToolbar)
if (ttsSupported()) {
  window.speechSynthesis.addEventListener?.('voiceschanged', () => refreshTtsVoices())
}
if (els.imagePreviewClose) els.imagePreviewClose.addEventListener('click', closeImagePreview)
if (els.imagePreview) {
  els.imagePreview.addEventListener('click', event => {
    if (event.target === els.imagePreview) closeImagePreview()
  })
}
els.detail.addEventListener('keydown', event => {
  if (event.key !== 'Enter') return
  const input = event.target.closest?.('.annotation-note')
  if (input === null || input === undefined) return
  event.preventDefault()
  input.closest('.annotation-item')?.querySelector('[data-action="save-annotation-note"]')?.click()
})

document.addEventListener('keydown', event => {
  const target = event.target
  const typing = target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable)
  // Escape in the global search clears the query first, even though the search
  // box counts as a typing target.
  if (event.key === 'Escape' && document.activeElement === els.search) {
    els.search.value = ''
    state.q = ''
    loadList()
    return
  }
  // Two transient editors used to be dismissed by the global Escape block.
  // Keep that behavior now that Escape no longer runs while typing.
  if (event.key === 'Escape' && target instanceof HTMLElement
    && (target.id === 'selection-note' || target.id === 'view-name')) {
    hideSelectionToolbar()
    hideViewForm()
    return
  }
  // Everything else waits while typing so Esc in the note editor, article find,
  // highlight search or answer textarea stays with the editor.
  if (typing) return
  if (event.key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault()
    setShortcutsOpen(!state.shortcutsOpen)
    return
  }
  if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault()
    els.search.focus()
    return
  }
  if (event.key === 'Escape') {
    if (els.imagePreview && !els.imagePreview.hidden) {
      closeImagePreview()
      return
    }
    hideSelectionToolbar()
    hideViewForm()
    if (els.answerPanel && !els.answerPanel.hidden) {
      setAnswerOpen(false)
      return
    }
    if (state.shortcutsOpen) {
      setShortcutsOpen(false)
      return
    }
    if (state.onboardingOpen) {
      dismissOnboarding()
      return
    }
    if (state.reviewOpen) {
      void setReviewOpen(false)
      return
    }
    if (state.backupOpen) {
      void setBackupPanelOpen(false)
      return
    }
    if (state.statsOpen) {
      void setStatsOpen(false)
      return
    }
    if (state.highlightsOpen) {
      setHighlightsOpen(false)
      return
    }
    if (state.bulk) {
      setBulkMode(false)
      return
    }
    stopDeferredPoll()
    stopTts(true)
    els.layout.classList.remove('detail-open')
    return
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return
  if (event.key === 'j') {
    event.preventDefault()
    moveSelection(1)
    return
  }
  if (event.key === 'k') {
    event.preventDefault()
    moveSelection(-1)
    return
  }
  if (event.key === 'm' || event.key === 'a' || event.key === 'p' || event.key === 't') {
    if (event.repeat) return
    const item = state.selected
    if (item === null || state.trash || !els.layout.classList.contains('detail-open')) return
    event.preventDefault()
    if (event.key === 'm') {
      void updateItem(item.id, { status: item.status === 'read' ? 'unread' : 'read' })
    } else if (event.key === 'a') {
      void updateItem(item.id, { status: item.status === 'archived' ? 'read' : 'archived' })
    } else if (event.key === 'p') {
      void updateItem(item.id, { pinned: !item.pinned })
    } else if (tts.clipId === item.id && (tts.playing || tts.paused)) {
      toggleTtsPlayback(item)
    } else {
      startTts(item)
    }
  }
})

applyReaderTheme()
updateTabs()
void loadStats()
void loadViews()
void loadFeeds()
void Promise.allSettled([loadList(), loadCollections(), loadHealth()]).then(() => {
  maybeShowOnboarding()
  void consumeOpenParam()
})
setTimeout(consumeClipParam, 0)
