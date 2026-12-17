import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { browserLaunchCandidates } from '../src/browser.js'
import { loadConfig } from '../src/config.js'
import { PREFIX, createRoutes } from '../src/routes.js'
import { ReadingInbox } from '../src/store.js'

const enabled = process.env.DSH_READING_INBOX_TEST_BROWSER === '1'

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve(server.address().port))
  })
}

async function launchBrowser() {
  const { chromium } = await import('playwright-core')
  let lastError
  for (const candidate of browserLaunchCandidates()) {
    try {
      return await chromium.launch({
        headless: true,
        timeout: 20_000,
        ...(candidate.executablePath === undefined
          ? { channel: candidate.channel }
          : { executablePath: candidate.executablePath }),
      })
    } catch (error) {
      lastError = error
    }
  }
  throw lastError ?? new Error('无法启动 Chrome/Edge')
}

test('browser UI: TTS, note draft and Escape survive same-article updates', { skip: !enabled }, async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reading-inbox-ui-browser-'))
  const inbox = new ReadingInbox(loadConfig({ DSH_READING_INBOX_DIR: dir }))
  const first = await inbox.saveText({
    title: '浏览器测试文章',
    text: '第一段用于验证朗读和笔记草稿。'.repeat(20),
  })
  await inbox.saveText({ title: '浏览器测试文章二', text: '第二篇文章的正文。'.repeat(20) })
  await inbox.ready()

  const [route] = createRoutes({
    inbox,
    webDir: fileURLToPath(new URL('../web/', import.meta.url)),
  })
  const server = createServer((req, res) => {
    Promise.resolve(route.handler(req, res)).catch(error => {
      if (!res.headersSent) {
        res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }))
      } else {
        res.destroy()
      }
    })
  })
  const port = await listen(server)
  t.after(async () => {
    server.closeAllConnections?.()
    await new Promise(resolve => server.close(resolve))
    // A debounced search-index write can still be in flight on Windows.
    for (let attempt = 0; attempt < 20; attempt += 1) {
      try {
        await rm(dir, { recursive: true, force: true })
        return
      } catch (error) {
        if (error?.code !== 'ENOTEMPTY' && error?.code !== 'EBUSY') throw error
        await new Promise(resolve => setTimeout(resolve, 100))
      }
    }
    await rm(dir, { recursive: true, force: true })
  })

  const browser = await launchBrowser()
  t.after(() => browser.close())

  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  await page.addInitScript(() => {
    const state = { cancel: 0, speak: 0 }
    window.__tts = state
    class FakeUtterance {
      constructor(text) {
        this.text = text
        this.onend = null
        this.onerror = null
      }
    }
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance })
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices() { return [{ voiceURI: 'fake-zh', name: 'Fake Chinese', lang: 'zh-CN' }] },
        speak(utterance) { state.speak += 1; state.last = utterance.text },
        cancel() { state.cancel += 1 },
        pause() {},
        resume() {},
      },
    })
  })

  await page.goto(`http://127.0.0.1:${port}${PREFIX}/`, { waitUntil: 'networkidle' })
  await page.waitForSelector(`.item[data-id="${first.id}"]`)
  await page.click(`.item[data-id="${first.id}"]`)
  await page.waitForSelector('[data-action="listen"]')

  // TTS starts; a same-article metadata update must not cancel or restart it.
  // renderDetail() calls cancel() defensively even before playback, so compare
  // against the count captured just before starting.
  const cancelBeforeStart = await page.evaluate(() => window.__tts.cancel)
  await page.click('[data-action="listen"]')
  await page.waitForTimeout(200)
  const started = await page.evaluate(() => ({ ...window.__tts }))
  assert.equal(started.speak, 1)
  assert.equal(started.cancel, cancelBeforeStart + 1)
  assert.equal(await page.evaluate(() => document.querySelector('#tts-bar')?.hidden === false), true)

  await page.fill('#article-note', '浏览器里的未保存草稿')
  const pin = page.waitForResponse(r => r.url().includes('/api/items/') && r.request().method() === 'PATCH')
  await page.click('[data-action="pin"]')
  await pin
  await page.waitForTimeout(700)
  assert.equal(await page.inputValue('#article-note'), '浏览器里的未保存草稿')
  assert.equal(await page.textContent('#note-status'), '未保存')
  const afterPin = await page.evaluate(() => ({ ...window.__tts }))
  assert.equal(afterPin.cancel, started.cancel)
  assert.equal(afterPin.speak, started.speak)
  assert.equal(await page.evaluate(() => document.querySelector('#tts-bar')?.hidden === false), true)
  assert.ok(await page.locator('.article .tts-active').count() > 0)
  assert.match(await page.textContent('#tts-status'), /第 1 \//)

  // Restore the pin state before leaving.
  const unpin = page.waitForResponse(r => r.url().includes('/api/items/') && r.request().method() === 'PATCH')
  await page.click('[data-action="pin"]')
  await unpin
  await page.waitForTimeout(500)

  // Escape inside article find keeps the article open on a narrow viewport.
  await page.setViewportSize({ width: 390, height: 800 })
  await page.fill('#article-find', '朗读')
  await page.focus('#article-find')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(150)
  assert.equal(
    await page.evaluate(() => document.querySelector('.layout')?.classList.contains('detail-open') === true),
    true,
  )
})
