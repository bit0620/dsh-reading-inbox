import assert from 'node:assert/strict'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { loadConfig } from '../src/config.js'
import { extractPdfDocument } from '../src/pdf.js'
import { ReadingInbox } from '../src/store.js'

const fixture = await readFile(new URL('./fixtures/dummy.pdf', import.meta.url))

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve(server.address().port))
  })
}

test('extractPdfDocument reads page text and adds page headings', async () => {
  const result = await extractPdfDocument(fixture)
  assert.equal(result.pageCount, 1)
  assert.match(result.plain, /Dummy PDF file/)
  assert.match(result.markdown, /## 第 1 页/)
})

test('clip fetches a PDF and stores extracted article text', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-pdf-'))
  const server = createServer((req, res) => {
    if (req.url === '/paper.pdf') {
      res.writeHead(200, { 'content-type': 'application/pdf', 'content-length': fixture.length })
      res.end(fixture)
      return
    }
    res.writeHead(404)
    res.end('not found')
  })
  const port = await listen(server)
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    await rm(dir, { recursive: true, force: true })
  })
  const inbox = new ReadingInbox(loadConfig({
    DSH_READING_INBOX_DIR: dir,
    DSH_READING_INBOX_ALLOW_PRIVATE: '1',
  }))
  const clip = await inbox.clip(`http://127.0.0.1:${port}/paper.pdf`)
  assert.equal(clip.title, 'paper')
  const body = await inbox.readBody(clip.id)
  assert.match(body, /Dummy PDF file/)
  assert.match(body, /## 第 1 页/)
  assert.equal((await inbox.readOriginal(clip.id)).includes('Dummy PDF file'), true)
})
