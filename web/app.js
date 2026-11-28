const $ = (selector, root = document) => root.querySelector(selector)

const state = {
  q: '',
  status: 'all',
  tag: '',
  items: [],
  total: 0,
  selected: null,
  stats: null,
  listToken: 0,
}

const els = {
  layout: $('#layout'),
  list: $('#list'),
  detail: $('#detail'),
  search: $('#search'),
  tabs: $('#tabs'),
  stats: $('#stats'),
  clipForm: $('#clip-form'),
  clipUrl: $('#clip-url'),
  clipTags: $('#clip-tags'),
  clipSubmit: $('#clip-submit'),
  tagFilter: $('#tag-filter'),
  tagFilterName: $('#tag-filter-name'),
  tagClear: $('#tag-clear'),
  toast: $('#toast'),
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

function statusLabel(status) {
  return { unread: '未读', reading: '在读', read: '已读', archived: '归档' }[status] ?? status
}

let toastTimer
function toast(message, isError = false) {
  clearTimeout(toastTimer)
  els.toast.textContent = message
  els.toast.classList.toggle('error', isError)
  els.toast.hidden = false
  toastTimer = setTimeout(() => { els.toast.hidden = true }, 2800)
}

async function api(path, options = {}) {
  const response = await fetch(`./api${path}`, {
    credentials: 'same-origin',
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

function tagButton(tag) {
  return `<button type="button" class="tag" data-tag="${escapeAttr(tag)}">${escapeHtml(tag)}</button>`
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
    els.stats.textContent = `共 ${stats.all ?? 0} 篇 · 未读 ${stats.unread ?? 0} · 在读 ${stats.reading ?? 0} · 已读 ${stats.read ?? 0} · 归档 ${stats.archived ?? 0}`
  }
}

async function loadStats() {
  try {
    const data = await api('/stats')
    state.stats = data
    updateTabs()
    if (data.warnings?.length) toast(data.warnings[0], true)
  } catch (error) {
    toast(error.message, true)
  }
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
  if (state.status === 'unread') return '收件箱是空的。把网页链接粘贴到上方开始收藏。'
  if (state.status === 'reading') return '没有正在读的文章。'
  if (state.status === 'archived') return '还没有归档的文章。'
  return '还没有文章。粘贴一个网页链接开始。'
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
    article.className = 'item'
    if (state.selected?.id === item.id) article.classList.add('selected')
    article.dataset.id = item.id
    article.tabIndex = 0
    article.setAttribute('role', 'button')
    article.innerHTML = `
      <div class="item-top">
        <span class="site">${escapeHtml(item.site || item.url)}</span>
        <time>${fmtDate(item.clippedAt)}</time>
      </div>
      <h3>${escapeHtml(item.title)}</h3>
      <p class="excerpt">${escapeHtml(item.excerpt || '')}</p>
      <div class="item-bottom">
        <span class="status-dot ${escapeAttr(item.status)}"></span>
        <span>${statusLabel(item.status)}</span>
        <span>·</span>
        <span>${fmtWords(item.wordCount)}</span>
        ${item.tags.slice(0, 3).map(tagButton).join('')}
      </div>
    `
    fragment.append(article)
  }
  els.list.replaceChildren(fragment)
}

async function loadList() {
  const token = ++state.listToken
  renderListLoading()
  const params = new URLSearchParams({ status: state.status, limit: '100' })
  if (state.q !== '') params.set('q', state.q)
  if (state.tag !== '') params.set('tag', state.tag)

  try {
    const data = await api(`/items?${params.toString()}`)
    if (token !== state.listToken) return
    state.items = data.items
    state.total = data.total
    renderList()
  } catch (error) {
    if (token !== state.listToken) return
    const failed = document.createElement('div')
    failed.className = 'list-empty'
    failed.textContent = error.message
    els.list.replaceChildren(failed)
    toast(error.message, true)
  }
}

function updateSelectedInList() {
  for (const element of els.list.querySelectorAll('.item')) {
    element.classList.toggle('selected', element.dataset.id === state.selected?.id)
  }
}

function renderDetail() {
  const item = state.selected
  if (item === null) {
    els.detail.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon" aria-hidden="true">📄</div>
        <h2>选择一篇文章</h2>
        <p>从左侧打开，或把网页链接粘贴到上方保存。</p>
      </div>
    `
    return
  }

  const tags = item.tags.map(tagButton).join('')
  const author = item.author ? `<span>${escapeHtml(item.author)}</span><span>·</span>` : ''
  const published = item.published ? `<span>${escapeHtml(item.published.slice(0, 10))}</span><span>·</span>` : ''
  const truncated = item.truncated ? '<p class="article-note">原文较长，保存时已截断。</p>' : ''

  els.detail.innerHTML = `
    <div class="detail-head">
      <div class="detail-meta">
        <span>${escapeHtml(item.site || '未命名来源')}</span><span>·</span>
        <span>${fmtDate(item.clippedAt)}</span><span>·</span>
        <span>${fmtWords(item.wordCount)}</span><span>·</span>
        <span>${statusLabel(item.status)}</span>
      </div>
      <h2>${escapeHtml(item.title)}</h2>
      <div class="detail-sub">
        ${author}${published}
        <a href="${escapeAttr(item.url)}" target="_blank" rel="noopener noreferrer">打开原文</a>
      </div>
      <div class="actions">
        <button type="button" class="button ghost mobile-back" data-action="back">返回</button>
        <button type="button" class="button" data-action="status">${item.status === 'read' ? '标记未读' : '标记已读'}</button>
        <button type="button" class="button" data-action="archive">${item.status === 'archived' ? '移出归档' : '归档'}</button>
        <button type="button" class="button" data-action="copy">复制链接</button>
        <a class="button" href="./api/items/${encodeURIComponent(item.id)}/export" download="${escapeAttr(item.id)}.md">导出 Markdown</a>
      </div>
      <div class="detail-tags">
        ${tags}
        <input id="tag-edit" type="text" placeholder="编辑标签…" value="${escapeAttr(item.tags.join(', '))}" aria-label="编辑标签">
        <button type="button" class="button" data-action="save-tags">保存标签</button>
      </div>
    </div>
    <article class="article">${item.html}${truncated}</article>
  `
}

async function select(id) {
  try {
    const data = await api(`/items/${encodeURIComponent(id)}`)
    state.selected = data.item
    renderDetail()
    updateSelectedInList()
    els.layout.classList.add('detail-open')
  } catch (error) {
    toast(error.message, true)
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
    if (state.selected?.id === id) await select(id)
  } catch (error) {
    toast(error.message, true)
  }
}

function setTag(tag) {
  state.tag = tag
  state.tagFilterName.textContent = tag
  els.tagFilter.hidden = false
  if (state.status !== 'all') {
    state.status = 'all'
    updateTabs()
  }
  loadList()
}

function clearTag() {
  state.tag = ''
  els.tagFilter.hidden = true
  loadList()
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
      body: JSON.stringify({ url, tags }),
    })
    const clip = data.clip
    toast(clip.duplicate ? '这个链接已经在收件箱里了' : '已保存到阅读收件箱')
    els.clipUrl.value = ''
    els.clipTags.value = ''
    await loadStats()
    await loadList()
    await select(clip.id)
  } catch (error) {
    toast(error.message, true)
  } finally {
    els.clipSubmit.disabled = false
    els.clipSubmit.textContent = '保存'
  }
})

let searchTimer
els.search.addEventListener('input', () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    state.q = els.search.value.trim()
    loadList()
  }, 220)
})

els.tabs.addEventListener('click', event => {
  const tab = event.target.closest('[data-status]')
  if (tab === null) return
  state.status = tab.dataset.status
  updateTabs()
  loadList()
})

els.tagClear.addEventListener('click', clearTag)

els.list.addEventListener('click', event => {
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
  const item = event.target.closest('.item')
  if (item === null) return
  event.preventDefault()
  select(item.dataset.id)
})

els.detail.addEventListener('click', async event => {
  const tag = event.target.closest('[data-tag]')
  if (tag !== null) {
    setTag(tag.dataset.tag)
    return
  }
  const action = event.target.closest('[data-action]')?.dataset.action
  if (action === undefined) return
  const item = state.selected
  if (item === null) return

  if (action === 'back') {
    els.layout.classList.remove('detail-open')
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
  if (action === 'copy') {
    try {
      await navigator.clipboard.writeText(item.url)
      toast('已复制链接')
    } catch {
      toast('复制失败，请手动复制地址栏', true)
    }
    return
  }
  if (action === 'save-tags') {
    const input = $('#tag-edit')
    const tags = (input?.value ?? '').split(/[,，]/).map(value => value.trim()).filter(Boolean)
    await updateItem(item.id, { tags })
  }
})

document.addEventListener('keydown', event => {
  const target = event.target
  const typing = target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable)
  if (event.key === '/' && !typing) {
    event.preventDefault()
    els.search.focus()
    return
  }
  if (event.key === 'Escape') {
    if (document.activeElement === els.search) {
      els.search.value = ''
      state.q = ''
      loadList()
    } else {
      els.layout.classList.remove('detail-open')
    }
    return
  }
  if (typing) return
  if (event.key === 'j') {
    event.preventDefault()
    moveSelection(1)
  } else if (event.key === 'k') {
    event.preventDefault()
    moveSelection(-1)
  }
})

updateTabs()
loadStats()
loadList()
