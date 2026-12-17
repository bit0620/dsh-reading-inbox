import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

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
