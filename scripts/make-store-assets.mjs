import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const root = fileURLToPath(new URL('..', import.meta.url))
const iconDir = `${root}/extension/icons`
const storeDir = `${root}/store`
const port = 4182
const baseUrl = `http://127.0.0.1:${port}/dsh-reading-inbox/`
const svg = await readFile(`${root}/web/favicon.svg`, 'utf8')
const svgData = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`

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

async function icon(page, size) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<!doctype html><html><head><style>
    html, body { margin: 0; width: 100%; height: 100%; background: transparent; }
    img { display: block; width: ${size}px; height: ${size}px; }
  </style></head><body><img src="${svgData}" alt=""></body></html>`)
  await page.screenshot({
    path: `${iconDir}/icon${size}.png`,
    omitBackground: true,
  })
}

function promoHtml(width, height) {
  const scale = width / 440
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; }
    html, body { margin: 0; width: ${width}px; height: ${height}px; overflow: hidden; }
    body {
      font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
      color: #f8fafc;
      background:
        radial-gradient(circle at 78% 18%, rgba(96,165,250,.7), transparent 28%),
        linear-gradient(135deg, #0f172a 0%, #1d4ed8 55%, #2563eb 100%);
    }
    .wrap {
      display: flex; align-items: center; gap: ${34 * scale}px;
      height: 100%; padding: ${32 * scale}px ${40 * scale}px;
    }
    .icon {
      width: ${112 * scale}px; height: ${112 * scale}px; flex: 0 0 auto;
      border-radius: ${24 * scale}px; overflow: hidden;
      box-shadow: 0 ${14 * scale}px ${40 * scale}px rgba(15,23,42,.35);
    }
    .icon img { width: 100%; height: 100%; display: block; }
    h1 { margin: 0 0 ${10 * scale}px; font-size: ${38 * scale}px; letter-spacing: -.02em; }
    .tagline { margin: 0 0 ${18 * scale}px; font-size: ${18 * scale}px; color: #dbeafe; }
    .sub { margin: 0; font-size: ${14 * scale}px; color: #bfdbfe; }
    .chips { display: flex; gap: ${8 * scale}px; margin-top: ${18 * scale}px; flex-wrap: wrap; }
    .chip {
      padding: ${6 * scale}px ${10 * scale}px; border: 1px solid rgba(255,255,255,.3);
      border-radius: 999px; font-size: ${12 * scale}px; color: #eff6ff;
      background: rgba(255,255,255,.1);
    }
  </style></head><body><div class="wrap">
    <div class="icon"><img src="${svgData}" alt=""></div>
    <div>
      <h1>阅读箱</h1>
      <p class="tagline">网页剪藏 · 全文检索 · 划线批注</p>
      <p class="sub">数据留在本机 · DeepSeek Harness 插件</p>
      <div class="chips"><span class="chip">一键剪藏</span><span class="chip">本地优先</span><span class="chip">AI 可选</span></div>
    </div>
  </div></body></html>`
}

await mkdir(iconDir, { recursive: true })
await mkdir(storeDir, { recursive: true })
const demoDir = await mkdtemp(join(tmpdir(), 'dsh-store-demo-'))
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
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()

  await page.setViewportSize({ width: 440, height: 280 })
  await page.setContent(promoHtml(440, 280))
  await page.screenshot({ path: `${storeDir}/promo-440x280.png` })
  await page.setViewportSize({ width: 1400, height: 560 })
  await page.setContent(promoHtml(1400, 560))
  await page.screenshot({ path: `${storeDir}/promo-1400x560.png` })

  const iconPage = await context.newPage()
  for (const size of [16, 32, 48, 128]) await icon(iconPage, size)
  await iconPage.close()

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.waitForSelector('#list .item', { timeout: 15_000 })
  await page.screenshot({ path: `${storeDir}/screenshot-inbox-1280x800.png` })

  await page.click('#list .item')
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${storeDir}/screenshot-article-1280x800.png` })

  await page.click('#stats-toggle')
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${storeDir}/screenshot-stats-1280x800.png` })

  console.log('wrote extension icons and store assets')
} finally {
  await browser?.close().catch(() => {})
  server.kill()
  await new Promise(resolve => {
    server.once('exit', resolve)
    setTimeout(resolve, 2_000)
  })
  await rm(demoDir, { recursive: true, force: true }).catch(() => {})
}
