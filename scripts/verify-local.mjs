import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const { version } = JSON.parse(await readFile(join(root, 'package.json')))
const tarball = join(root, 'dist', 'reading-inbox-local-' + version + '.tgz')
const work = await mkdtemp(join(tmpdir(), 'reading-inbox-install-'))
const windows = process.platform === 'win32'
const bin = join(work, 'node_modules', '.bin', windows ? 'reading-inbox.cmd' : 'reading-inbox')
const npm = (...args) => execFileSync(process.execPath, [process.env.npm_execpath, ...args,
  '--cache', join(work, 'cache'), '--offline', '--no-update-notifier', '--no-audit', '--no-fund', '--ignore-scripts'],
{ cwd: work, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] })

// Exercise the installed npm shim. Only this private pipe can see the codes.
// Never echo the launcher output or include bearer values in assertions.
async function runInstalled(check, launcher = 'node_modules\\.bin\\reading-inbox.cmd') {
  const args = ['--port', '0', '--data-dir', 'library', '--show-codes']
  const child = windows
    ? spawn('cmd.exe', ['/d', '/c', launcher, ...args], { cwd: work, windowsHide: true })
    : spawn(bin, args, { cwd: work })
  const exited = once(child, 'exit')
  const lines = createInterface({ input: child.stdout })
  const timeout = setTimeout(() => child.kill(), 60_000)
  try {
    let url, code, launchedVersion
    for await (const line of lines) {
      launchedVersion ??= line.match(/v(\d+\.\d+\.\d+)\s+http:/)?.[1]
      url ??= line.match(/http:\/\/127\.0\.0\.1:\d+\/dsh-reading-inbox\//)?.[0]
      code ??= line.match(/^Web code: ([a-zA-Z0-9_-]{43})$/)?.[1]
      if (url && code) break
    }
    if (!url || !code) throw new Error('安装后启动失败，未收到连接信息')
    assert.equal(launchedVersion, version)
    await check(url, code)
  } finally {
    lines.close()
    if (child.exitCode === null && !child.killed) child.stdin.end('q\n')
    const [status] = await exited
    clearTimeout(timeout)
    assert.equal(status, 0, '服务应正常退出')
    assert.ok(!existsSync(join(work, 'library', '.reading-inbox.lock')))
  }
}

const title = '实验记录 · 第七组'
const text = '我们记录了样品的颜色和密度。\n\n蓝铜矿的光谱数据保存在附录中，可用于校准仪器。'
const keyword = '蓝铜矿'
const auth = code => ({ authorization: 'Bearer ' + code })
try {
  let oldCode
  async function browserCheck(url, code) {
    const { exerciseBrowser } = await import('./verify-local-browser.mjs')
    await exerciseBrowser({ url, code, title, text, keyword, root, demo: process.argv.includes('--demo') })
  }
  const browser = process.argv.includes('--browser')
  if (windows) {
    const zip = join(root, 'dist', 'reading-inbox-windows-' + version + '.zip')
    assert.ok(existsSync(zip), 'Windows portable package missing')
    execFileSync('tar.exe', ['-xf', zip], { cwd: work, windowsHide: true })
    await runInstalled(async (url, code) => {
      const health = await (await fetch(url + 'api/health', { headers: auth(code) })).json()
      assert.equal(health.dir, join(work, 'library'))
      assert.equal(health.ai, false)
      assert.equal((await fetch(url + 'api/items')).status, 401)
      if (browser) await browserCheck(url, code)
    }, 'reading-inbox\\start-reading-inbox.cmd')
    console.log('PASS Windows ZIP extraction · .cmd launcher · authentication · clean stop')
  }
  await writeFile(join(work, 'package.json'), '{"private":true}')
  npm('install', tarball)
  assert.ok(existsSync(bin))
  assert.ok(existsSync(join(work, 'node_modules', 'dsh-reading-inbox', 'client', 'client.js')))
  console.log('PASS offline installation with empty cache · ' + version + ' · ' + process.platform + ' ' + process.version)
  await runInstalled(async (url, code) => {
    oldCode = code
    assert.equal((await fetch(url + 'api/health')).status, 401)
    const health = await (await fetch(url + 'api/health', { headers: auth(code) })).json()
    assert.equal(health.dir, join(work, 'library'))
    assert.equal(health.ai, false)
    if (browser && !windows) await browserCheck(url, code)
    if (!browser) {
      const res = await fetch(url + 'api/save-text', { method: 'POST', body: JSON.stringify({ title, text }),
        headers: { ...auth(code), origin: new URL(url).origin, 'content-type': 'application/json' } })
      assert.equal(res.status, 200)
    }
  })
  await runInstalled(async (url, code) => {
    assert.equal((await fetch(url + 'api/items', { headers: auth(oldCode) })).status, 401)
    const search = await fetch(url + 'api/items?q=' + encodeURIComponent(keyword), { headers: auth(code) })
    const result = await search.json()
    assert.equal(result.total, 1)
    assert.equal(result.items[0].title, title)
  })
  console.log('PASS CLI restart · old credential rejected · saved article searchable')
  npm('uninstall', 'dsh-reading-inbox')
  assert.ok(!existsSync(bin))
  assert.ok(!existsSync(join(work, 'node_modules', 'dsh-reading-inbox')))
  assert.ok(existsSync(join(work, 'library', 'index.json')))
  console.log('PASS uninstall preserves library')
} finally {
  await rm(work, { recursive: true, force: true, maxRetries: 5 })
  assert.ok(!existsSync(work))
  console.log('PASS temporary installation cleaned')
}
