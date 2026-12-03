import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { buildClipUrl, buildImportHtmlUrl, normalizeBaseUrl, shouldUseRenderedDom } from '../extension/urls.js'

test('extension manifest is a module service worker with required permissions', async () => {
  const manifest = JSON.parse(await readFile(new URL('../extension/manifest.json', import.meta.url), 'utf8'))
  assert.equal(manifest.manifest_version, 3)
  assert.equal(manifest.background.type, 'module')
  assert.deepEqual(manifest.permissions, ['activeTab', 'contextMenus', 'scripting', 'storage'])
  assert.deepEqual(manifest.host_permissions, [
    'http://127.0.0.1/*',
    'http://localhost/*',
    'https://127.0.0.1/*',
    'https://localhost/*',
  ])
  assert.equal(manifest.options_page, 'options.html')
})

test('extension accepts only loopback inbox addresses', () => {
  assert.equal(normalizeBaseUrl('http://127.0.0.1:4191'), 'http://127.0.0.1:4191/dsh-reading-inbox/')
  assert.equal(normalizeBaseUrl('http://localhost:4191/dsh-reading-inbox'), 'http://localhost:4191/dsh-reading-inbox/')
  assert.equal(
    normalizeBaseUrl('https://127.0.0.1:8443/dsh-reading-inbox/?x=1#frag'),
    'https://127.0.0.1:8443/dsh-reading-inbox/',
  )
  assert.equal(normalizeBaseUrl('http://192.168.1.5:4191'), '')
  assert.equal(normalizeBaseUrl('https://example.com/dsh-reading-inbox/'), '')
  assert.equal(normalizeBaseUrl('not a url'), '')
})

test('extension builds the rendered-HTML import endpoint', () => {
  assert.equal(buildImportHtmlUrl('http://127.0.0.1:4191/'), 'http://127.0.0.1:4191/dsh-reading-inbox/api/import-html')
  assert.equal(buildImportHtmlUrl('https://example.com'), '')
})

test('extension routes PDF tabs through link clipping', () => {
  assert.equal(shouldUseRenderedDom('https://example.com/article'), true)
  assert.equal(shouldUseRenderedDom('https://example.com/paper.pdf'), false)
  assert.equal(shouldUseRenderedDom('https://example.com/paper.pdf?download=1'), false)
  assert.equal(shouldUseRenderedDom('chrome://extensions'), false)
})

test('extension builds bookmarklet-compatible clip URLs', () => {
  const href = buildClipUrl('http://127.0.0.1:4191/', {
    url: 'https://example.com/article?a=1',
    title: '示例 标题',
    selection: '选中的一句话',
  })
  const parsed = new URL(href)
  assert.equal(parsed.pathname, '/dsh-reading-inbox/')
  assert.equal(parsed.searchParams.get('clip'), 'https://example.com/article?a=1')
  assert.equal(parsed.searchParams.get('title'), '示例 标题')
  assert.equal(parsed.searchParams.get('selection'), '选中的一句话')
  assert.equal(buildClipUrl('http://127.0.0.1:4191/', { url: 'chrome://extensions' }), '')
})