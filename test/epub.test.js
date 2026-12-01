import assert from 'node:assert/strict'
import test from 'node:test'
import JSZip from 'jszip'
import { buildEpub } from '../src/epub.js'

test('buildEpub creates a valid EPUB container with articles and nav', async () => {
  const buffer = await buildEpub({
    title: '测试合集',
    items: [
      { title: '文章一', url: 'https://example.com/one', html: '<p>Hello<br>World</p><img src="assets/test.png"/>' },
      { title: '文章二', url: '', html: '<p>Second</p>' },
    ],
    assets: [{ path: 'assets/test.png', data: Buffer.from('png-data'), contentType: 'image/png' }],
  })
  assert.equal(buffer.subarray(0, 2).toString(), 'PK')
  const zip = await JSZip.loadAsync(buffer)
  assert.equal(await zip.file('mimetype').async('string'), 'application/epub+zip')
  const opf = await zip.file('OEBPS/content.opf').async('string')
  assert.match(opf, /测试合集/)
  assert.match(opf, /item-001\.xhtml/)
  const nav = await zip.file('OEBPS/nav.xhtml').async('string')
  assert.match(nav, /文章一/)
  const item = await zip.file('OEBPS/item-001.xhtml').async('string')
  assert.match(item, /Hello<br\/>World/)
  assert.equal(await zip.file('OEBPS/assets/test.png').async('string'), 'png-data')
  assert.match(opf, /assets\/test\.png/)
  assert.match(opf, /image\/png/)
})
