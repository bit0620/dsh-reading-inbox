import { execFileSync } from 'node:child_process'
import { copyFile, cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import JSZip from 'jszip'

async function addDirectory(zip, dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) await addDirectory(zip.folder(entry.name), path)
    else if (entry.isFile()) zip.file(entry.name, await readFile(path))
    else throw new Error('Unexpected link or special file: ' + entry.name)
  }
}

const root = fileURLToPath(new URL('../', import.meta.url))
const manifest = JSON.parse(await readFile(join(root, 'package.json')))
const { packages } = JSON.parse(await readFile(join(root, 'package-lock.json')))
const dist = join(root, 'dist')
const stage = await mkdtemp(join(tmpdir(), 'reading-inbox-pack-'))
try {
  // Bundle only locked production dependencies in this offline artifact.
  // Keep the normal plugin's npm manifest and installation flow unchanged.
  for (const name of manifest.files) {
    await cp(join(root, name), join(stage, name), { recursive: true })
  }
  for (const [name, item] of Object.entries(packages)) {
    if (!name || item.dev) continue
    if (!/^node_modules\//.test(name) || name.includes('..') || item.link) throw new Error('无效的依赖目录')
    const dir = join(root, name)
    const installed = JSON.parse(await readFile(join(dir, 'package.json')))
    if (installed.version !== item.version) throw new Error(name + ' 与锁文件不一致，请先运行 npm ci')
    await cp(dir, join(stage, name), {
      recursive: true, filter: path => basename(path) !== 'node_modules',
    })
  }
  delete manifest.devDependencies
  manifest.scripts = { start: manifest.scripts.start }
  manifest.bundleDependencies = true
  manifest.private = true
  await writeFile(join(stage, 'package.json'), JSON.stringify(manifest, null, 2))
  await mkdir(dist, { recursive: true })
  // Offer a second, directly extractable Windows package with the same files.
  const zip = new JSZip()
  const portable = zip.folder('reading-inbox')
  await addDirectory(portable, stage)
  portable.file('start-reading-inbox.cmd', [
    '@echo off',
    'setlocal',
    'node "%~dp0bin\\reading-inbox.js" %*',
    'set "exitCode=%ERRORLEVEL%"',
    'if not "%exitCode%"=="0" if "%~1"=="" (',
    '  echo Please check Node.js 22.12+ and the diagnostic above.',
    '  pause',
    ')',
    'exit /b %exitCode%',
    '',
  ].join('\r\n'))
  const windows = join(dist, 'reading-inbox-windows-' + manifest.version + '.zip')
  await writeFile(windows, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }))
  console.log(windows)
  const [result] = JSON.parse(execFileSync(process.execPath, [
    process.env.npm_execpath, 'pack', '--offline', '--json', '--ignore-scripts', '--pack-destination', stage,
  ], { cwd: stage, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }))
  const output = join(dist, 'reading-inbox-local-' + manifest.version + '.tgz')
  await copyFile(join(stage, result.filename), output)
  console.log(output)
  console.log(result.size + ' bytes · ' + result.bundled.length + ' bundled dependencies')
} finally {
  await rm(stage, { recursive: true, force: true, maxRetries: 5 })
}
