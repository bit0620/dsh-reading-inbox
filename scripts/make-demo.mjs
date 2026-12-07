import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'
import gifenc from 'gifenc'

const { GIFEncoder, applyPalette, quantize } = gifenc

const root = fileURLToPath(new URL('..', import.meta.url))
const port = 4183
const baseUrl = `http://127.0.0.1:${port}/dsh-reading-inbox/`
const output = join(root, 'docs', 'demo.gif')
const width = 960
const height = 600
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))

async function waitForServer(url, attempts = 80) {
  for (let index = 0; index < attempts; index += 1) {
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch {
      // Server is still starting.
    }
    await delay(250)
  }
  throw new Error(`开发服务器没有在预期时间内启动：${url}`)
}

async function setCaption(page, text) {
  await page.evaluate(caption => {
    let element = document.getElementById('demo-caption')
    if (element === null) {
      const style = document.createElement('style')
      style.textContent = `
        #demo-caption {
          position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%);
          z-index: 10000; pointer-events: none;
          padding: 10px 18px; border-radius: 999px;
          background: rgba(15, 23, 42, .9); color: #fff;
          font: 14px/1.4 "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
          box-shadow: 0 10px 30px rgba(15, 23, 42, .25);
          white-space: nowrap;
        }
      `
      document.head.append(style)
      element = document.createElement('div')
      element.id = 'demo-caption'
      document.body.append(element)
    }
    element.textContent = caption
  }, text)
}

async function capture(page, frames, caption) {
  await setCaption(page, caption)
  await page.waitForTimeout(180)
  const png = PNG.sync.read(await page.screenshot({ type: 'png' }))
  frames.push({ data: png.data, width: png.width, height: png.height })
}

const demoDir = await mkdtemp(join(tmpdir(), 'dsh-demo-'))
const seed = spawn(process.execPath, ['scripts/seed-demo.mjs'], {
  cwd: root,
  env: {
    ...process.env,
    DSH_READING_INBOX_DIR: demoDir,
    DSH_READING_INBOX_ALLOW_PRIVATE: '1',
  },
  stdio: 'ignore',
})
await new Promise((resolve, reject) => {
  seed.once('error', reject)
  seed.once('exit', code => {
    if (code === 0) resolve()
    else reject(new Error(`seed-demo.mjs exited with ${code}`))
  })
})

const server = spawn(process.execPath, ['scripts/dev-server.mjs', String(port)], {
  cwd: root,
  env: {
    ...process.env,
    DSH_READING_INBOX_DIR: demoDir,
    DSH_READING_INBOX_ALLOW_PRIVATE: '1',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
})
let browser
try {
  await waitForServer(baseUrl)
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
  })
  const page = await context.newPage()
  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.waitForSelector('#list .item', { timeout: 15_000 })

  const frames = []
  await capture(page, frames, '本地阅读箱：剪藏、搜索、批注都在本机')

  await page.fill('#search', 'SSRF')
  await page.waitForTimeout(600)
  await capture(page, frames, '全文检索：标题、正文、标签、笔记')

  await page.fill('#search', '')
  await page.waitForTimeout(400)
  await page.click('#list .item')
  await page.waitForTimeout(700)
  await capture(page, frames, '干净 Markdown + 不可变原文快照')

  await page.click('#stats-toggle')
  await page.waitForTimeout(600)
  await capture(page, frames, '阅读统计、周报与每日目标')

  const gif = GIFEncoder()
  for (const frame of frames) {
    const palette = quantize(frame.data, 128)
    const index = applyPalette(frame.data, palette)
    gif.writeFrame(index, frame.width, frame.height, {
      palette,
      delay: 1200,
      repeat: 0,
    })
  }
  gif.finish()
  await writeFile(output, gif.bytes())
  console.log(`${output} · ${frames.length} frames · ${gif.bytes().length} bytes`)
} finally {
  await browser?.close().catch(() => {})
  server.kill()
  await new Promise(resolve => {
    server.once('exit', resolve)
    setTimeout(resolve, 2_000)
  })
  await rm(demoDir, { recursive: true, force: true }).catch(() => {})
}
