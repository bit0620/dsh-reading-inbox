import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { parseHTML } from 'linkedom'
import { chunkSpeechText } from '../web/tts.js'

test('selection toolbar exposes copy citation and the handler is wired', async () => {
  const html = await readFile(new URL('../web/index.html', import.meta.url), 'utf8')
  const app = await readFile(new URL('../web/app.js', import.meta.url), 'utf8')

  assert.match(html, /data-action="copy-citation"/)
  assert.match(html, /复制引用/)
  assert.match(app, /function selectionCitation\(item, selection\)/)
  assert.match(app, /async function copySelectionCitation\(\)/)
  assert.match(app, /原文：\$\{item\.url/)
  assert.match(app, /阅读箱：\$\{deepLink\}/)
  assert.match(app, /action === 'copy-citation'/)
  assert.match(app, /navigator\.clipboard\.writeText\(citation\)/)
})

test('manual notes expose an inline body editor', async () => {
  const app = await readFile(new URL('../web/app.js', import.meta.url), 'utf8')

  assert.match(app, /const editContentButton = item\.manual === true/)
  assert.match(app, /data-action="edit-content"/)
  assert.match(app, /id="content-body"/)
  assert.match(app, /action === 'save-content'/)
  assert.match(app, /action === 'cancel-content'/)
  assert.match(app, /\/content`, \{\s*method: 'PATCH'/)
})

test('0.149.0 fixes: unsaved note survives same-article re-render', async () => {
  const app = await readFile(new URL('../web/app.js', import.meta.url), 'utf8')

  assert.match(app, /const keepDraft = previousId === id && noteIsDirty\(\)/)
  assert.match(app, /draftEditor\?\.value \?\? null/)
  assert.match(app, /editor\.value = keepDraft/)
  assert.match(app, /status\.textContent = '未保存'/)
  // Switching to a different article still confirms and never restores.
  assert.match(app, /previousId !== id && noteIsDirty\(\)/)
  assert.match(app, /确定切换？/)
})

test('0.149.0 fixes: panel load failures render retry blocks', async () => {
  const app = await readFile(new URL('../web/app.js', import.meta.url), 'utf8')

  assert.match(app, /function renderPanelRetry\(container, message, retry\) \{/)
  assert.match(app, /button\.textContent = '重试'/)
  assert.match(app, /container\.replaceChildren\(box\)/)
  assert.match(app, /els\.highlightsSummary\.textContent = '加载失败'/)
  assert.match(app, /renderPanelRetry\(els\.highlightsList, error\.message \|\| '加载高亮失败，请重试', loadHighlights\)/)
  assert.match(app, /els\.reviewSummary\.textContent = '加载失败'/)
  assert.match(app, /renderPanelRetry\(els\.reviewList, error\.message \|\| '加载失败，请重试', loadReview\)/)
  assert.match(app, /els\.backupSummary\.textContent = '加载失败'/)
  assert.match(app, /renderPanelRetry\(els\.backupList, error\.message \|\| '加载失败，请重试', loadBackups\)/)
  assert.match(app, /统计加载失败，点“统计”重试/)
  assert.match(app, /统计加载失败，请重试/)
  assert.match(app, /if \(state\.stats === null\) \{/)
  assert.match(app, /retry\.textContent = '重试'/)
  assert.match(app, /els\.statsGrid\.replaceChildren\(retry\)/)
  assert.match(app, /els\.statsActivity\.replaceChildren\(\)/)
  assert.match(app, /els\.statsTags\.replaceChildren\(\)/)
  assert.match(app, /els\.statsSites\.replaceChildren\(\)/)
  // A successful load while the panel is open clears the stale error state.
  assert.match(app, /if \(state\.statsOpen\) renderStatsPanel\(\)/)
})

test('0.149.0 fixes: Escape in inputs stays with the editor', async () => {
  const app = await readFile(new URL('../web/app.js', import.meta.url), 'utf8')

  const searchEscape = app.indexOf("event.key === 'Escape' && document.activeElement === els.search")
  const typingReturn = app.indexOf('if (typing) return')
  const panelEscape = app.indexOf("if (event.key === 'Escape') {", searchEscape)
  assert.ok(searchEscape > -1, 'search Escape branch exists')
  assert.ok(typingReturn > searchEscape, 'typing guard comes after the search Escape branch')
  assert.ok(panelEscape > typingReturn, 'panel/detail Escape handling comes after the typing guard')
  const escapeBlock = app.slice(panelEscape, panelEscape + 1600)
  assert.doesNotMatch(escapeBlock, /document\.activeElement === els\.search/)
  assert.match(app, /event\.key === '\?'/)
  assert.match(app, /event\.key === '\/'/)
  // Escape in the two transient editors still dismisses them.
  assert.match(app, /target\.id === 'selection-note' \|\| target\.id === 'view-name'/)
  assert.match(app, /hideSelectionToolbar\(\)\s*\n\s*hideViewForm\(\)/)
})

test('0.149.0 fixes: copy link guards missing URLs', async () => {
  const app = await readFile(new URL('../web/app.js', import.meta.url), 'utf8')

  assert.match(app, /const copyButton = typeof item\.url === 'string' && item\.url !== ''/)
  assert.match(app, /\$\{copyButton\}/)
  assert.match(app, /toast\('该文章没有原文链接', true\)/)
  assert.match(app, /typeof item\.url !== 'string' \|\| item\.url === ''/)
})

test('0.149.0 fixes: clip deep link suppresses onboarding race', async () => {
  const app = await readFile(new URL('../web/app.js', import.meta.url), 'utf8')

  assert.match(app, /let clipDeepLinkPending = false/)
  assert.match(app, /clipDeepLinkPending = true/)
  assert.match(app, /deepLinkPending \|\| clipDeepLinkPending/)
})

test('0.149.0 fixes: backup, import and stats result messaging', async () => {
  const app = await readFile(new URL('../web/app.js', import.meta.url), 'utf8')

  assert.match(app, /data\.skippedCount/)
  assert.match(app, /正文读取失败，备份不完整/)
  assert.match(app, /data\.truncated/)
  assert.match(app, /只导入前 \$\{limit\} 条/)
  assert.match(app, /toast\(data\.warnings\.join\('；'\)\)/)
})

test('0.149.0 fixes: missing article body renders a banner and refetch button', async () => {
  const app = await readFile(new URL('../web/app.js', import.meta.url), 'utf8')

  assert.match(app, /const bodyMissing = item\.bodyMissing === true/)
  assert.match(app, /\(item\.bookmark \|\| bodyMissing\) && item\.url/)
  assert.match(app, /bodyMissing \? '重新抓取正文'/)
  assert.match(app, /role="alert">正文文件缺失，可能被同步工具或手动清理删除/)
  assert.match(app, /\$\{bodyMissingNote\}/)
  // A missing body must use the synchronous force path, not background:true.
  assert.match(app, /const body = \{ url: item\.url, force: true \}/)
  assert.match(app, /if \(item\.bodyMissing !== true\) body\.background = true/)
  // A slow refetch must not pull the reader back from another article.
  assert.match(app, /if \(state\.selected\?\.id === item\.id\) await select\(item\.id\)/)
})

test('0.150.0 fixes: TTS survives same-article renders and oversized backups are labelled', async () => {
  const app = await readFile(new URL('../web/app.js', import.meta.url), 'utf8')

  assert.match(app, /function renderDetail\(options = \{\}\)/)
  assert.match(app, /const preserveTts = options\.preserveTts === true/)
  assert.match(app, /renderDetail\(\{ preserveTts: previousId !== undefined && previousId === data\.item\.id \}\)/)
  assert.match(app, /if \(preserveTts\) restoreTtsAfterRender\(\)/)
  assert.match(app, /function restoreTtsAfterRender\(\)/)
  assert.match(app, /tts\.segments = segments/)
  assert.match(app, /const tooLarge = backup\.tooLarge === true/)
  assert.match(app, /超过恢复上限/)
  assert.match(app, /disabled title="备份超过恢复上限/)
})

test('0.149.0 fixes: saved notes sync the normalized server value', async () => {
  const app = await readFile(new URL('../web/app.js', import.meta.url), 'utf8')

  assert.match(app, /item\.note = data\.note \?\? ''/)
  assert.match(app, /const submitted = editor\.value/)
  assert.match(app, /if \(editor\.value === submitted\)/)
  assert.match(app, /editor\.value = item\.note/)
})

// Run the actual page handlers without opening a port or contacting a model.
async function openInbox({ search = '', local = true, ai = false } = {}) {
  const { document, Event } = parseHTML(await readFile(new URL('../web/index.html', import.meta.url), 'utf8'))
  const app = await readFile(new URL('../web/app.js', import.meta.url), 'utf8')
  const location = new URL('http://127.0.0.1:4173/dsh-reading-inbox/' + search)
  const requests = []
  const objectTypes = []
  class BrowserURL extends URL {
    static createObjectURL(blob) {
      objectTypes.push(blob.type)
      return URL.createObjectURL(blob)
    }
  }
  const request = via => async (path, options = {}) => {
    requests.push({ via, path, body: options.body })
    if (path === './api/items/sample') return Response.json({ ok: true, item: {
      id: 'sample', title: '示例', tags: [], status: 'unread',
      html: `<img src="assets/${'a'.repeat(64)}.png"><img src="assets/../api/health"><img src="https://example.invalid/img">`,
    } })
    if (path.endsWith('/original')) return new Response('<article>原始内容</article>', { headers: { 'content-type': 'text/html' } })
    if (path.startsWith('./asset/')) return new Response('fixture', { headers: { 'content-type': 'image/png' } })
    if (path.endsWith('/save-text')) return Response.json({ ok: true, clip: { id: 'sample', duplicate: true } })
    if (path.endsWith('/evidence')) return Response.json({ ok: true, items: [{
      clipId: 'sample', title: '示例', text: '中文检索', quote: '中文检索',
      deepLink: '/dsh-reading-inbox/?open=sample&quote=中文检索',
    }] })
    if (path.endsWith('/answer')) return Response.json({ ok: true, answer: '示例回答', citations: [] })
    return Response.json({ ok: true, items: [], total: 0, ai, views: [], feeds: [], collections: [] })
  }
  const window = {
    location, addEventListener() {},
    readingInboxLocal: local ? { fetch: request('session') } : undefined,
  }
  const $ = selector => document.querySelector(selector)
  $('#clip-form').requestSubmit = () => $('#clip-form').dispatchEvent(new Event('submit'))
  runInNewContext(app.replace(/^import .*from '\.\/tts\.js'/, ''), {
    document, window, location, history: { replaceState() { location.search = '' } },
    chunkSpeechText, fetch: request('native'), URL: BrowserURL, URLSearchParams,
    setTimeout: (callback, delay) => { if (!delay || delay === 1_000) callback() }, clearTimeout() {},
  })
  await new Promise(resolve => setImmediate(resolve))
  async function submit(button) {
    const event = new Event('submit')
    event.submitter = $(button)
    $('#answer-form').dispatchEvent(event)
    await new Promise(resolve => setImmediate(resolve))
  }
  return { $, requests, submit, objectTypes, Event }
}

test('incoming clip links only prefill, never save or fetch on page load', async () => {
  const { $, requests } = await openInbox({ search: '?clip=https%3A%2F%2Fexample.invalid%2Farticle' })
  assert.equal(requests.some(call => call.path === './api/clip'), false)
  assert.equal($('#clip-url').value, 'https://example.invalid/article')
  assert.equal($('#onboarding-panel').hidden, true)
})

test('prefilled text and titles require confirmation before writing', async () => {
  const params = new URLSearchParams({ clip: 'https://example.invalid', title: '示例标题', selection: '选中文本' })
  const { $, requests } = await openInbox({ search: '?' + params })
  assert.equal($('#text-panel').hidden, false)
  assert.equal($('#text-title').value, '示例标题')
  assert.equal($('#text-body').value, '选中文本')
  assert.equal(requests.some(call => call.body !== undefined), false)
})

test('a duplicate source keeps the user’s new passage editable instead of discarding it', async () => {
  const params = new URLSearchParams({ clip: 'https://example.invalid', title: '文章', selection: '新的选区' })
  const { $, requests, Event } = await openInbox({ search: '?' + params })
  $('#text-form').dispatchEvent(new Event('submit'))
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(requests.at(-1).path, './api/save-text')
  assert.equal($('#text-panel').hidden, false)
  assert.equal($('#text-body').value, '新的选区')
  assert.match($('#toast').textContent, /未保存.*清空来源/)
})

test('standalone search uses the session and can locate evidence without AI', async () => {
  const { $, requests, submit } = await openInbox()
  assert.equal($('#onboarding-panel').hidden, false)
  assert.equal($('#answer-ai')?.disabled, true)
  assert.equal($('#digest-generate').disabled, true)
  $('#answer-question').value = '中文检索'
  await submit('#answer-submit')
  assert.equal(requests.at(-1).path, './api/evidence')
  assert.deepEqual(JSON.parse(requests.at(-1).body), { query: '中文检索' })
  assert.ok(requests.every(call => call.via === 'session'))
  assert.match($('.answer-citation').textContent, /中文检索/)
  await submit('#answer-ai')
  assert.equal(requests.some(call => call.path === './api/answer'), false)
})

test('DSH uses host fetch and only the explicit generation button asks the model', async () => {
  const { $, requests, submit } = await openInbox({ local: false, ai: true })
  $('#answer-question').value = '中文检索'
  await submit('#answer-submit')
  assert.equal(requests.at(-1).path, './api/evidence')
  assert.equal($('#answer-ai').disabled, false)
  await submit('#answer-ai')
  assert.equal(requests.at(-1).path, './api/answer')
  assert.equal($('#answer-text').textContent, '示例回答')
  assert.ok(requests.every(call => call.via === 'native'))
})

test('only UI download links receive authenticated bytes, never article links', async () => {
  const { $, requests, objectTypes } = await openInbox()
  $('#detail').innerHTML = `<a download="demo.html" href="./api/items/id/original">导出</a>
    <article class="article">
      <a download="external" href="https://example.invalid/">外部</a>
      <a download="internal" href="./api/export">伪装的应用链接</a>
    </article>`
  const count = requests.length
  $('#detail a[download="external"]').click()
  $('#detail a[download="internal"]').click()
  assert.equal(requests.length, count)
  $('#detail a[download="demo.html"]').click()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(objectTypes, ['application/octet-stream'])
  assert.equal(requests.at(-1).path, './api/items/id/original')
  assert.equal(requests.at(-1).via, 'session')
})

test('first-run paste opens the existing form without losing an in-progress draft', async () => {
  const { $ } = await openInbox()
  $('#save-text-toggle').click()
  assert.equal($('#onboarding-panel').hidden, true)
  $('#text-body').value = '未保存的笔记'
  $('#save-text-toggle').click()
  assert.equal($('#text-body').value, '未保存的笔记')
})

test('standalone renders only the current clip’s local image using authorized bytes', async () => {
  const { $, requests } = await openInbox()
  $('#list').innerHTML = '<article class="item" data-id="sample"></article>'
  $('#list .item').click()
  await new Promise(resolve => setImmediate(resolve))
  const assets = requests.filter(call => call.path.startsWith('./asset/'))
  assert.deepEqual(assets.map(call => call.path), ['./asset/sample/' + 'a'.repeat(64) + '.png'])
  assert.equal(assets[0].via, 'session')
  assert.match($('.article img').src, /^blob:/)
  assert.equal($('.article img[src^="https:"]'), null)
  URL.revokeObjectURL($('.article img').src)
})

test('empty state shows the reading dashboard with quick actions', async () => {
  const app = await readFile(new URL('../web/app.js', import.meta.url), 'utf8')
  const css = await readFile(new URL('../web/style.css', import.meta.url), 'utf8')

  assert.match(app, /function dashboardHtml\(\) \{/)
  assert.match(app, /data-dashboard-action="text"/)
  assert.match(app, /data-dashboard-action="answer"/)
  assert.match(app, /data-dashboard-action="import"/)
  assert.match(app, /data-dashboard-action="continue"/)
  assert.match(app, /els\.detail\.innerHTML = dashboardHtml\(\)/)
  assert.match(app, /if \(state\.selected === null\) renderDetail\(\)/)
  assert.match(css, /\.dashboard-hero \{/)
  assert.match(css, /\.dashboard-stat-grid \{/)
  assert.match(css, /\.continue-card \{/)
})

test('topbar theme button cycles light, sepia and dark themes', async () => {
  const html = await readFile(new URL('../web/index.html', import.meta.url), 'utf8')
  const app = await readFile(new URL('../web/app.js', import.meta.url), 'utf8')

  assert.match(html, /id="theme-toggle"/)
  assert.match(app, /const READER_THEMES = \['auto', 'light', 'sepia', 'dark'\]/)
  assert.match(app, /function cycleReaderTheme\(\) \{/)
  assert.match(app, /document\.querySelector\('#theme-toggle'\)/)
  assert.match(app, /themeToggle\.addEventListener\('click', cycleReaderTheme\)/)
})

test('article view exposes a scroll-synced reading progress bar', async () => {
  const app = await readFile(new URL('../web/app.js', import.meta.url), 'utf8')
  const css = await readFile(new URL('../web/style.css', import.meta.url), 'utf8')

  assert.match(app, /id="reading-progress"/)
  assert.match(app, /function updateReadingProgress\(\) \{/)
  assert.match(app, /els\.detail\.addEventListener\('scroll', \(\) => \{[\s\S]*updateReadingProgress\(\)/)
  assert.match(css, /\.reading-progress \{/)
})

test('topbar exposes GitHub star and issue entry links', async () => {
  const html = await readFile(new URL('../web/index.html', import.meta.url), 'utf8')
  const css = await readFile(new URL('../web/style.css', import.meta.url), 'utf8')

  assert.match(html, /id="github-star"[^>]*href="https:\/\/github\.com\/bit0620\/dsh-reading-inbox"/)
  assert.match(html, /id="github-issue"[^>]*href="https:\/\/github\.com\/bit0620\/dsh-reading-inbox\/issues\/new"/)
  assert.match(html, /id="github-star"[^>]*target="_blank"[^>]*rel="noopener noreferrer"/)
  assert.match(html, /id="github-issue"[^>]*target="_blank"[^>]*rel="noopener noreferrer"/)
  assert.match(html, /★ Star/)
  assert.match(html, /✎ 提 Issue/)
  assert.match(css, /\.github-star \{/)
  assert.match(css, /\.github-issue \{/)
})
