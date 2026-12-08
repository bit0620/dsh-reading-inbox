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
